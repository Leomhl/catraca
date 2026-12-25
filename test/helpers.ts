import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app.ts";
import { pool } from "../src/db.ts";
import { migrate } from "../src/migrate.ts";
import { SEED_PASSWORD, seed } from "../src/seed.ts";

let server: Server;
let base = "";

export async function start(): Promise<void> {
  await migrate();
  await seed();
  server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

export async function stop(): Promise<void> {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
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
