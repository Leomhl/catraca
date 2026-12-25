import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { config } from "../src/config.ts";
import { pool } from "../src/db.ts";
import { startGatewayDelivery } from "../src/tickets/delivery.ts";
import { isCardNumber, simulateCharge } from "../src/tickets/gateway.ts";
import { purchaseTicket } from "../src/tickets/service.ts";
import {
  APPROVED,
  buy,
  Client,
  createEvent,
  createPublished,
  DECLINED,
  eventFields,
  eventually,
  newParticipant,
  occupancy,
  organizerA,
  SLOW_APPROVED,
  SLOW_DECLINED,
  start,
  stop,
  ticketStatuses,
} from "./helpers.ts";

before(start);
after(stop);

const count = (statuses: number[], status: number) => statuses.filter((s) => s === status).length;

test("F03-C2: o final do cartão define resposta e faixa de tempo", () => {
  const expected: [string, string, [number, number]][] = [
    [APPROVED, "confirmed", config.gatewayFastMs],
    [DECLINED, "declined", config.gatewayFastMs],
    [SLOW_APPROVED, "confirmed", config.gatewaySlowMs],
    [SLOW_DECLINED, "declined", config.gatewaySlowMs],
    ["4000000000009999", "declined", config.gatewayFastMs],
  ];
  for (const [card, outcome, [min, max]] of expected) {
    const charge = simulateCharge(card);
    assert.equal(charge.outcome, outcome);
    assert.ok(charge.delayMs >= min && charge.delayMs <= max);
  }
  for (const bad of ["", "123", "40000000000000011", "400000000000000a", "4000 0000 0000 0001"]) {
    assert.equal(isCardNumber(bad), false);
  }
});

test("F03-C1 e X-F03-F01: a compra nasce pendente, confirma e aparece só para o comprador", async () => {
  const id = await createPublished(await organizerA(), { name: `Show ${Date.now()}` });
  const buyer = await newParticipant();
  assert.equal((await buy(buyer, id, "123")).status, 422);
  assert.deepEqual(await ticketStatuses(id), []);

  assert.equal((await buy(buyer, id)).location, "/meus-ingressos");
  assert.deepEqual(await ticketStatuses(id), ["pending"]);
  const mine = await eventually(
    () => buyer.get("/meus-ingressos"),
    (reply) => reply.text.includes("confirmado"),
  );
  const { rows } = await pool.query("SELECT code FROM tickets WHERE event_id = $1", [id]);
  assert.ok(mine.text.includes(rows[0].code));
  const stranger = await newParticipant();
  assert.ok(!(await stranger.get("/meus-ingressos")).text.includes(rows[0].code));
});

test("X-F03-F01 e X-F03-F02a: visitante e organizador não compram; rascunho não vende", async () => {
  const organizer = await organizerA();
  const id = await createPublished(organizer);
  assert.equal((await buy(new Client(), id)).location, "/entrar");
  assert.equal((await buy(organizer, id)).status, 403);
  assert.deepEqual(await ticketStatuses(id), []);

  const draft = await createEvent(organizer);
  const buyer = await newParticipant();
  assert.equal((await buyer.get(`/eventos/${draft}`)).status, 404);
  assert.equal((await buy(buyer, draft)).status, 404);
  assert.deepEqual(await ticketStatuses(draft), []);
});

test("F03-C3 e F03-C4: pendente ocupa a vaga, recusa libera, esgotado aparece", async () => {
  const id = await createPublished(await organizerA(), { capacity: "1" });
  const buyer = await newParticipant();
  await buy(buyer, id, SLOW_DECLINED);
  assert.match((await buyer.get(`/eventos/${id}`)).text, /Ingressos esgotados/);
  const refused = await buy(buyer, id);
  assert.equal(refused.status, 409);
  assert.match(refused.text, /Ingressos esgotados/);

  await eventually(
    () => ticketStatuses(id),
    (s) => s[0] === "declined",
  );
  assert.deepEqual(await occupancy(id), { occupied: 0, capacity: 1 });
  assert.equal((await buy(buyer, id)).status, 303);
});

test("F03-C4: a última vaga disputada é vendida uma vez, em rodadas repetidas", async () => {
  const organizer = await organizerA();
  const buyers = await Promise.all(Array.from({ length: 4 }, newParticipant));
  for (let round = 0; round < 5; round++) {
    const id = await createPublished(organizer, { capacity: "3" });
    const attempts = Array.from({ length: 24 }, (_, i) => buy(buyers[i % 4] as Client, id));
    const statuses = (await Promise.all(attempts)).map((r) => r.status);
    assert.equal(count(statuses, 303), 3);
    assert.equal(count(statuses, 409), 21);
    assert.deepEqual(await occupancy(id), { occupied: 3, capacity: 3 });
  }
});

test("F03-C4: o banco recusa excesso e transição inválida sem ajuda da aplicação", async () => {
  const id = await createPublished(await organizerA(), { capacity: "1" });
  await buy(await newParticipant(), id, DECLINED);
  await assert.rejects(
    pool.query("UPDATE events SET occupied = capacity + 1 WHERE id = $1", [id]),
    /events_occupied_within_capacity/,
  );
  await eventually(
    () => ticketStatuses(id),
    (s) => s[0] === "declined",
  );
  await assert.rejects(
    pool.query("UPDATE tickets SET status = 'confirmed' WHERE event_id = $1", [id]),
    /transição de ingresso inválida/,
  );
  const insert = (code: string) =>
    pool.query(
      `INSERT INTO tickets (id, event_id, code, buyer_email, price_cents)
       VALUES ($1, $2, $1, 'x@example.com', 100)`,
      [`${code}_${id}`, id],
    );
  await insert("um");
  await assert.rejects(insert("dois"), /events_occupied_within_capacity/);
});

test("F03-C5: o mesmo envio repetido ao mesmo tempo cria um ingresso", async () => {
  const id = await createPublished(await organizerA(), { capacity: "10" });
  const buyer = await newParticipant();
  const replies = await Promise.all(
    Array.from({ length: 6 }, () => buy(buyer, id, APPROVED, "envio-1")),
  );
  assert.ok(replies.every((r) => r.status === 303));
  assert.equal(
    count(
      replies.map((r) => (r.location?.includes("repetida") ? 1 : 0)),
      0,
    ),
    1,
  );
  assert.equal((await ticketStatuses(id)).length, 1);
  await buy(buyer, id, APPROVED, "envio-2");
  assert.equal((await ticketStatuses(id)).length, 2);
});

test("X-F03-F02b: lotação não desce abaixo das vagas ocupadas, nem com compras simultâneas", async () => {
  const organizer = await organizerA();
  const buyer = await newParticipant();
  const id = await createPublished(organizer, { capacity: "3" });
  const edit = (event: string, capacity: string) =>
    organizer.post(`/organizador/eventos/${event}/editar`, eventFields({ capacity }));
  await buy(buyer, id);
  await buy(buyer, id, SLOW_APPROVED);
  const refused = await edit(id, "1");
  assert.equal(refused.status, 422);
  assert.match(refused.text, /menor que as vagas ocupadas/);
  assert.equal((await edit(id, "2")).status, 303);
  assert.equal((await buy(buyer, id)).status, 409);
  assert.equal((await edit(id, "4")).status, 303);
  assert.equal((await buy(buyer, id)).status, 303);

  for (let round = 0; round < 5; round++) {
    const raced = await createPublished(organizer, { capacity: "10" });
    const replies = await Promise.all([
      ...Array.from({ length: 5 }, () => buy(buyer, raced)),
      edit(raced, "3"),
      ...Array.from({ length: 5 }, () => buy(buyer, raced)),
    ]);
    assert.ok(replies.every((r) => r.status < 500));
    await occupancy(raced);
  }
});

test("X-F03-F02c: cada ingresso guarda o preço vigente na compra", async () => {
  const organizer = await organizerA();
  const buyer = await newParticipant();
  const id = await createPublished(organizer, { price: "100,00" });
  await buy(buyer, id);
  await organizer.post(`/organizador/eventos/${id}/editar`, eventFields({ price: "150,00" }));
  await buy(buyer, id);
  const { rows } = await pool.query(
    "SELECT price_cents FROM tickets WHERE event_id = $1 ORDER BY created_at",
    [id],
  );
  assert.deepEqual(
    rows.map((r) => r.price_cents),
    [10000, 15000],
  );
});

test("F03-C2: resposta vencida é entregue uma vez, mesmo com dois laços rodando", async () => {
  const id = await createPublished(await organizerA(), { capacity: "20" });
  const stopSecond = startGatewayDelivery();
  await Promise.all(
    Array.from({ length: 20 }, () =>
      purchaseTicket({ eventId: id, buyerEmail: "x@example.com", cardNumber: APPROVED }),
    ),
  );
  await eventually(
    () => ticketStatuses(id),
    (s) => s.every((status) => status === "confirmed"),
  );
  await stopSecond();
  assert.deepEqual(await occupancy(id), { occupied: 20, capacity: 20 });
});
