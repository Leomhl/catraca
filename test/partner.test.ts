import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { config } from "../src/config.ts";
import { pool } from "../src/db.ts";
import {
  APPROVED,
  buy,
  createEvent,
  createPublished,
  eventFields,
  eventually,
  newParticipant,
  occupancy,
  organizerA,
  partner,
  partnerBuy,
  SLOW_DECLINED,
  start,
  stop,
  ticketStatuses,
} from "./helpers.ts";

before(start);
after(stop);

/** O evento como aparece na listagem da API, se aparecer. */
async function listed(eventId: string) {
  const { status, body } = await partner("/events");
  assert.equal(status, 200);
  return body.find((event: { id: string }) => event.id === eventId);
}

const UNAUTHORIZED = { status: 401, body: { error: "unauthorized" } };
const INVALID = { status: 422, body: { error: "invalid_request" } };
const NOT_AVAILABLE = { status: 404, body: { error: "event_not_available" } };
const SOLD_OUT = { status: 409, body: { error: "sold_out" } };

test("F04-C1: sem chave válida, 401 antes de qualquer outra verificação", async () => {
  const { cookie } = await organizerA();
  const purchase = JSON.stringify({ buyerEmail: "ana@example.com", cardNumber: APPROVED });
  const calls: [string, RequestInit][] = [
    ["/events", {}],
    ["/tickets/tkt_inexistente", {}],
    ["/tickets/%E0", {}],
    ["/rota-inexistente", {}],
    ...[purchase, "{}", "{quebrado"].map((body): [string, RequestInit] => [
      "/events/evt_inexistente/purchases",
      { method: "POST", body },
    ]),
  ];
  const badHeaders: Record<string, string>[] = [
    {},
    { "x-api-key": "" },
    { "x-api-key": "errada" },
    { cookie },
  ];
  for (const [path, init] of calls) {
    for (const headers of badHeaders) {
      const reply = await partner(path, {
        ...init,
        headers: { "content-type": "application/json", ...headers },
      });
      assert.deepEqual(reply, UNAUTHORIZED, `${path} ${JSON.stringify(headers)}`);
    }
  }
});

test("rota desconhecida com chave válida responde 404 em JSON", async () => {
  for (const path of ["/rota-inexistente", "/%E0"]) {
    assert.deepEqual(await partner(path), { status: 404, body: { error: "not_found" } });
  }
});

test("X-F04-F02: a listagem acompanha publicação e edição", async () => {
  const organizer = await organizerA();
  const fields = eventFields({ name: "Jazz no Porão", startsAt: "2090-12-05T21:00" });
  const id = await createEvent(organizer, fields);
  const path = `/organizador/eventos/${id}`;
  assert.equal(await listed(id), undefined);

  await organizer.post(`${path}/publicar`);
  const published = {
    id,
    name: "Jazz no Porão",
    startsAt: "2090-12-05T21:00:00-03:00",
    priceCents: 10000,
    availableSeats: 2,
  };
  assert.deepEqual(await listed(id), published);

  const changes = { name: "Jazz na Praça", price: "150,50", capacity: "3" };
  await organizer.post(`${path}/editar`, { ...fields, ...changes });
  assert.deepEqual(await listed(id), {
    ...published,
    name: "Jazz na Praça",
    priceCents: 15050,
    availableSeats: 3,
  });
});

test("F04-C2: corpo inválido responde 422 e não cria ingresso", async () => {
  const id = await createPublished(await organizerA());
  const buyerEmail = "ana@example.com";
  const valid = { buyerEmail, cardNumber: APPROVED };
  const json = "application/json";
  const bodies = [
    {},
    { buyerEmail },
    { cardNumber: APPROVED },
    ...["", "ana", "ana@", 1, null].map((value) => ({ ...valid, buyerEmail: value })),
    ...["", "123", `${APPROVED}0`, "400000000000000a", Number(APPROVED), [APPROVED]].map(
      (value) => ({ ...valid, cardNumber: value }),
    ),
    { ...valid, extra: "x".repeat(200_000) },
    null,
    [],
    "texto",
  ];
  const invalid: [string | undefined, string][] = [
    ...bodies.map((body): [string, string] => [json, JSON.stringify(body)]),
    [json, ""],
    [json, "{quebrado"],
    [`${json}; charset=desconhecido`, JSON.stringify(valid)],
    ["text/plain", JSON.stringify(valid)],
    [undefined, JSON.stringify(valid)],
  ];
  for (const [type, body] of invalid) {
    const reply = await partner(`/events/${id}/purchases`, {
      method: "POST",
      headers: { "x-api-key": config.partnerApiKey, ...(type && { "content-type": type }) },
      // Em bytes, para o fetch não inventar um Content-Type.
      body: new TextEncoder().encode(body),
    });
    assert.deepEqual(reply, INVALID, `${type} ${body.slice(0, 80)}`);
  }
  assert.deepEqual(await ticketStatuses(id), []);
});

test("F04-C2: corpo, evento e vaga são verificados nesta ordem", async () => {
  const organizer = await organizerA();
  const draft = await createEvent(organizer);
  for (const id of ["evt_inexistente", draft]) {
    assert.deepEqual(await partnerBuy(id, "123"), INVALID);
    assert.deepEqual(await partnerBuy(id), NOT_AVAILABLE);
  }
  assert.deepEqual(await ticketStatuses(draft), []);

  const full = await createPublished(organizer, { capacity: "1" });
  assert.equal((await partnerBuy(full)).status, 202);
  assert.deepEqual(await partnerBuy(full, "123"), INVALID);
  assert.deepEqual(await partnerBuy(full), SOLD_OUT);
});

test("X-F04-F03a: a compra nasce pendente, ocupa vaga e recebe a resposta do gateway", async () => {
  const id = await createPublished(await organizerA());
  const { status, body } = await partnerBuy(id);
  assert.equal(status, 202);
  const { rows } = await pool.query("SELECT * FROM tickets WHERE event_id = $1", [id]);
  assert.deepEqual(body, { ticketId: rows[0].id, code: rows[0].code, status: "pending" });
  assert.equal(rows[0].buyer_email, "ana@example.com");
  assert.equal(rows[0].user_id, null);

  assert.equal((await partnerBuy(id, SLOW_DECLINED)).status, 202);
  assert.equal((await listed(id)).availableSeats, 0);
  await eventually(
    () => ticketStatuses(id),
    (statuses) => statuses.join() === "confirmed,declined",
  );
  assert.equal((await listed(id)).availableSeats, 1);
  assert.deepEqual(await occupancy(id), { occupied: 1, capacity: 2 });
});

test("F04-C3 e X-F04-F03a: a consulta mostra ingressos dos dois canais", async () => {
  assert.deepEqual(await partner("/tickets/tkt_inexistente"), {
    status: 404,
    body: { error: "ticket_not_found" },
  });

  const id = await createPublished(await organizerA());
  const buyer = await newParticipant();
  await buy(buyer, id);
  await partnerBuy(id);
  const { rows } = await pool.query("SELECT id, code FROM tickets WHERE event_id = $1", [id]);
  assert.equal(rows.length, 2);
  for (const { id: ticketId, code } of rows) {
    const reply = await eventually(
      () => partner(`/tickets/${ticketId}`),
      ({ body }) => body.status !== "pending",
    );
    const ticket = { ticketId, code, eventId: id, status: "confirmed", checkedIn: false };
    assert.deepEqual(reply, { status: 200, body: ticket });
  }

  await pool.query("UPDATE tickets SET checked_in_at = now() WHERE id = $1", [rows[0].id]);
  assert.equal((await partner(`/tickets/${rows[0].id}`)).body.checkedIn, true);
});

test("X-F04-F03b: rajada de 30 compras em lotação 5 vende cinco, em rodadas repetidas", async () => {
  const organizer = await organizerA();
  for (let round = 0; round < 5; round++) {
    const id = await createPublished(organizer, { capacity: "5" });
    const replies = await Promise.all(Array.from({ length: 30 }, () => partnerBuy(id)));
    assert.equal(replies.filter((r) => r.status === 202).length, 5);
    const refused = replies.filter((r) => r.status !== 202);
    assert.equal(refused.length, 25);
    for (const reply of refused) assert.deepEqual(reply, SOLD_OUT);
    assert.deepEqual(await occupancy(id), { occupied: 5, capacity: 5 });
  }
});

test("X-F04-F03b: API e vitrine disputam a mesma última vaga", async () => {
  const organizer = await organizerA();
  const buyer = await newParticipant();
  for (let round = 0; round < 5; round++) {
    const id = await createPublished(organizer, { capacity: "1" });
    const attempts = Array.from({ length: 10 }, () => [partnerBuy(id), buy(buyer, id)]).flat();
    const statuses = (await Promise.all(attempts)).map((r) => r.status);
    assert.equal(statuses.filter((s) => s === 202 || s === 303).length, 1);
    assert.equal(statuses.filter((s) => s === 409).length, 19);
    assert.equal((await ticketStatuses(id)).length, 1);
    assert.deepEqual(await occupancy(id), { occupied: 1, capacity: 1 });
  }
});
