import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { pool } from "../src/db.ts";
import {
  APPROVED,
  type Client,
  createPublished,
  DECLINED,
  eventFields,
  eventually,
  organizerA,
  organizerB,
  partner,
  partnerBuy,
  type Reply,
  SLOW_APPROVED,
  start,
  stop,
  ticketStatuses,
} from "./helpers.ts";

before(start);
after(stop);

const path = (event: string) => `/organizador/eventos/${event}`;
const messageOf = (reply: Reply) => /id="resultado-checkin"[^>]*>([^<]*)</.exec(reply.text)?.[1];
const checkIn = async (client: Client, event: string, code: string) =>
  messageOf(await client.post(`${path(event)}/checkin`, { code }));

function dashboard(reply: Reply): Record<string, string> {
  const pairs = [...reply.text.matchAll(/<dt>([^<]*)<\/dt><dd>([^<]*)<\/dd>/g)];
  return Object.fromEntries(pairs.map((m) => [m[1], m[2]]));
}

/** Compra pela API e espera o gateway responder. */
async function bought(event: string, card = APPROVED): Promise<{ id: string; code: string }> {
  const { body } = await partnerBuy(event, card);
  await eventually(
    async () => (await partner(`/tickets/${body.ticketId}`)).body.status,
    (status) => status !== "pending",
  );
  return { id: body.ticketId, code: body.code };
}

test("F06-C1: cada situação de R10 tem a sua mensagem, na ordem", async () => {
  const organizer = await organizerA();
  const event = await createPublished(organizer, { capacity: "10" });
  const other = await createPublished(organizer);
  const confirmed = await bought(event);
  const declined = await bought(event, DECLINED);
  const foreign = await bought(other);
  const pending = (await partnerBuy(event, SLOW_APPROVED)).body;

  const invalid = "Ingresso inválido para este evento";
  for (const code of ["ZZZZZZZZ", "", foreign.code]) {
    assert.equal(await checkIn(organizer, event, code), invalid);
  }
  assert.equal(await checkIn(organizer, event, declined.code), "Ingresso não confirmado");
  assert.equal(await checkIn(organizer, event, pending.code), "Ingresso não confirmado");
  const typed = ` ${confirmed.code.toLowerCase()} `;
  assert.equal(await checkIn(organizer, event, typed), "Entrada liberada");
  assert.equal(await checkIn(organizer, event, confirmed.code), "Ingresso já utilizado");
  assert.equal((await partner(`/tickets/${confirmed.id}`)).body.checkedIn, true);

  await organizer.post(`${path(event)}/cancelar`);
  assert.equal(await checkIn(organizer, event, foreign.code), invalid);
  for (const code of [confirmed.code, declined.code, pending.code]) {
    assert.equal(await checkIn(organizer, event, code), "Evento cancelado");
  }
});

test("F06-C2: o mesmo código em chamadas simultâneas entra uma vez, e o banco não o reabre", async () => {
  const organizer = await organizerA();
  const event = await createPublished(organizer);
  const { id, code } = await bought(event);
  const results = await Promise.all(
    Array.from({ length: 20 }, () => checkIn(organizer, event, code)),
  );
  assert.equal(results.filter((r) => r === "Entrada liberada").length, 1);
  assert.equal(results.filter((r) => r === "Ingresso já utilizado").length, 19);
  await assert.rejects(
    pool.query("UPDATE tickets SET checked_in_at = NULL WHERE id = $1", [id]),
    /check-in já registrado/,
  );
});

test("X-F06-F02: outro organizador não faz check-in nem vê o painel", async () => {
  const organizer = await organizerA();
  const event = await createPublished(organizer);
  const { id, code } = await bought(event);
  const intruder = await organizerB();
  const reply = await intruder.post(`${path(event)}/checkin`, { code });
  assert.equal(reply.status, 404);
  assert.ok(!reply.text.includes("resultado-checkin") && !reply.text.includes("Receita"));
  assert.equal((await partner(`/tickets/${id}`)).body.checkedIn, false);
});

test("X-F06-F03, X-F06-F04 e X-F06-F05b: o painel bate com os ingressos até o cancelamento", async () => {
  const organizer = await organizerA();
  const event = await createPublished(organizer, { capacity: "5", price: "100,00" });
  const read = async () => dashboard(await organizer.get(path(event)));
  const first = await bought(event);
  await organizer.post(`${path(event)}/editar`, eventFields({ capacity: "6", price: "150,00" }));
  await bought(event);
  await bought(event, DECLINED);
  await partnerBuy(event, SLOW_APPROVED);
  await checkIn(organizer, event, first.code);
  assert.deepEqual(await read(), {
    Confirmados: "2",
    Pendentes: "1",
    "Check-ins": "1",
    "Vagas disponíveis": "3",
    Receita: "R$ 250,00",
    Estornados: "0",
  });

  await organizer.post(`${path(event)}/cancelar`);
  assert.deepEqual(await read(), {
    Confirmados: "0",
    Pendentes: "0",
    "Check-ins": "0",
    "Vagas disponíveis": "0",
    Receita: "R$ 0,00",
    Estornados: "2",
  });
});

test("X-F06-F05a: check-in junto com cancelamento nunca libera entrada depois dele", async () => {
  const organizer = await organizerA();
  for (let round = 0; round < 4; round++) {
    const event = await createPublished(organizer, { capacity: "10" });
    const sales = await Promise.all(Array.from({ length: 10 }, () => partnerBuy(event)));
    await eventually(
      () => ticketStatuses(event),
      (all) => all.every((s) => s === "confirmed"),
    );
    const codes = sales.map((s) => s.body.code as string);
    const [, ...results] = await Promise.all([
      organizer.post(`${path(event)}/cancelar`),
      ...codes.map((code) => checkIn(organizer, event, code)),
    ]);
    const released = results.filter((r) => r === "Entrada liberada").length;
    assert.equal(results.filter((r) => r === "Evento cancelado").length, 10 - released);
    const { rows } = await pool.query(
      "SELECT count(checked_in_at) AS entered FROM tickets WHERE event_id = $1",
      [event],
    );
    assert.equal(rows[0].entered, released);
    assert.equal(await checkIn(organizer, event, codes[0] as string), "Evento cancelado");
  }
});
