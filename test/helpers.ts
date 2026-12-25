import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app.ts";
import { config } from "../src/config.ts";
import { pool } from "../src/db.ts";
import { migrate } from "../src/migrate.ts";
import { SEED_PASSWORD, seed } from "../src/seed.ts";
import { startGatewayDelivery } from "../src/tickets/delivery.ts";

let server: Server;
let base = "";
let stopDelivery: () => Promise<void>;

export async function start(): Promise<void> {
  await migrate();
  await seed();
  stopDelivery = startGatewayDelivery();
  server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

export async function stop(): Promise<void> {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await stopDelivery();
  await pool.end();
}

export type Reply = { status: number; text: string; location: string | null };

/** Navegador mínimo: guarda o cookie de sessão e não segue redirecionamentos. */
export class Client {
  cookie = "";

  async request(path: string, init: RequestInit = {}): Promise<Reply> {
    const response = await fetch(base + path, {
      ...init,
      redirect: "manual",
      headers: { ...init.headers, cookie: this.cookie },
    });
    const set = response.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0] ?? "";
    return {
      status: response.status,
      text: await response.text(),
      location: response.headers.get("location"),
    };
  }

  get(path: string): Promise<Reply> {
    return this.request(path);
  }

  post(path: string, form: Record<string, string> = {}): Promise<Reply> {
    return this.request(path, { method: "POST", body: new URLSearchParams(form) });
  }
}

export async function login(email: string): Promise<Client> {
  const client = new Client();
  const reply = await client.post("/entrar", { email, password: SEED_PASSWORD });
  if (reply.status !== 303) throw new Error(`login de ${email} falhou: ${reply.status}`);
  return client;
}

export const organizerA = () => login("organizador.a@catraca.test");
export const organizerB = () => login("organizador.b@catraca.test");
export const participant = () => login("participante@catraca.test");

let sequence = 0;
export const uniqueEmail = () => `teste.${process.pid}.${Date.now()}.${sequence++}@example.com`;

const DAY = 86_400_000;
export const inDays = (days: number) =>
  new Date(Date.now() + days * DAY).toISOString().slice(0, 16);

export const eventFields = (overrides: Record<string, string> = {}) => ({
  name: `Show ${sequence++}`,
  startsAt: inDays(30),
  venue: "Bar do Zé",
  capacity: "2",
  price: "100,00",
  ...overrides,
});

/** Cria um evento e devolve o id. */
export async function createEvent(
  organizer: Client,
  overrides: Record<string, string> = {},
): Promise<string> {
  const reply = await organizer.post("/organizador/eventos", eventFields(overrides));
  if (reply.status !== 303 || !reply.location) throw new Error(`evento não criado: ${reply.text}`);
  return reply.location.split("/").at(-1) as string;
}

export async function createPublished(
  organizer: Client,
  overrides: Record<string, string> = {},
): Promise<string> {
  const id = await createEvent(organizer, overrides);
  await organizer.post(`/organizador/eventos/${id}/publicar`);
  return id;
}

export const APPROVED = "4000000000000001";
export const DECLINED = "4000000000000002";
export const SLOW_APPROVED = "4000000000000003";
export const SLOW_DECLINED = "4000000000000004";

export function buy(client: Client, eventId: string, cardNumber = APPROVED, requestId = "") {
  return client.post(`/eventos/${eventId}/comprar`, { cardNumber, requestId });
}

/** Chamada à API de parceiros, com a chave válida se os cabeçalhos não forem informados. */
export async function partner(
  path: string,
  init: RequestInit = {},
  // biome-ignore lint/suspicious/noExplicitAny: cada teste confere o formato que espera.
): Promise<{ status: number; body: any }> {
  const response = await fetch(`${base}/api/partner${path}`, {
    headers: { "x-api-key": config.partnerApiKey },
    ...init,
  });
  return { status: response.status, body: await response.json() };
}

export function partnerBuy(eventId: string, cardNumber = APPROVED) {
  return partner(`/events/${eventId}/purchases`, {
    method: "POST",
    headers: { "x-api-key": config.partnerApiKey, "content-type": "application/json" },
    body: JSON.stringify({ buyerEmail: "ana@example.com", cardNumber }),
  });
}

export async function newParticipant(): Promise<Client> {
  const client = new Client();
  await client.post("/cadastro", { name: "Ana", email: uniqueEmail(), password: "segredo1" });
  return client;
}

/** Repete a consulta até a condição valer; falha depois do prazo. */
export async function eventually<T>(
  read: () => Promise<T>,
  done: (value: T) => boolean,
  timeoutMs = 15_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (done(value)) return value;
    if (Date.now() > deadline) throw new Error(`prazo esgotado, último valor: ${value}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** Status dos ingressos do evento, em ordem de compra. */
export async function ticketStatuses(eventId: string): Promise<string[]> {
  const { rows } = await pool.query<{ status: string }>(
    "SELECT status FROM tickets WHERE event_id = $1 ORDER BY created_at, id",
    [eventId],
  );
  return rows.map((r) => r.status);
}

/** Confere que o contador do evento bate com os ingressos e cabe na lotação. */
export async function occupancy(eventId: string): Promise<{ occupied: number; capacity: number }> {
  const { rows } = await pool.query(
    `SELECT e.occupied, e.capacity, (SELECT count(*) FROM tickets t
        WHERE t.event_id = e.id AND t.status IN ('pending', 'confirmed')) AS counted
       FROM events e WHERE e.id = $1`,
    [eventId],
  );
  const { occupied, capacity, counted } = rows[0];
  if (occupied !== counted || occupied > capacity) {
    throw new Error(`vagas incoerentes: ${JSON.stringify(rows[0])}`);
  }
  return { occupied, capacity };
}
