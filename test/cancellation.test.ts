import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { pool } from "../src/db.ts";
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
  organizerB,
  participant,
  SLOW_APPROVED,
  SLOW_DECLINED,
  start,
  stop,
  ticketStatuses,
} from "./helpers.ts";

before(start);
after(stop);

const cancel = (client: Client, id: string) => client.post(`/organizador/eventos/${id}/cancelar`);

/** Espera o gateway entregar todas as respostas do evento, inclusive as que serão ignoradas. */
const allDelivered = (id: string) =>
  eventually(
    async () => {
      const { rows } = await pool.query<{ waiting: number }>(
        `SELECT count(*) AS waiting FROM charges c JOIN tickets t ON t.id = c.ticket_id
          WHERE t.event_id = $1 AND c.delivered_at IS NULL`,
        [id],
      );
      return rows[0]?.waiting;
    },
    (waiting) => waiting === 0,
  );

async function eventStatus(id: string): Promise<string> {
  const { rows } = await pool.query("SELECT status FROM events WHERE id = $1", [id]);
  return rows[0].status;
}

test("X-F05-F02: o banco recusa mudar evento cancelado, cancelar rascunho e despublicar", async () => {
  const organizer = await organizerA();
  const update = (id: string, change: string) =>
    pool.query(`UPDATE events SET ${change} WHERE id = $1`, [id]);

  const draft = await createEvent(organizer);
  await assert.rejects(update(draft, "status = 'cancelled'"), /transição de evento inválida/);

  const id = await createPublished(organizer);
  await assert.rejects(update(id, "status = 'draft'"), /transição de evento inválida/);
  await update(id, "status = 'cancelled'");
  for (const change of [
    "status = 'published'",
    "status = 'draft'",
    "name = 'x'",
    "starts_at = now()",
    "venue = 'x'",
    "capacity = 50",
    "price_cents = 1",
  ]) {
    await assert.rejects(update(id, change), /evento cancelado não muda/, change);
  }
  await update(id, "occupied = 1");
});

test("F05-C1: só o dono cancela, e só evento publicado", async () => {
  const owner = await organizerA();
  const id = await createPublished(owner);
  assert.equal((await cancel(await organizerB(), id)).status, 404);
  assert.equal((await cancel(await participant(), id)).status, 403);
  assert.equal((await cancel(new Client(), id)).location, "/entrar");
  assert.equal(await eventStatus(id), "published");

  const draft = await createEvent(owner);
  const refused = await cancel(owner, draft);
  assert.equal(refused.status, 422);
  assert.match(refused.text, /Só um evento publicado pode ser cancelado/);
  assert.equal(await eventStatus(draft), "draft");

  assert.equal((await cancel(owner, id)).location, `/organizador/eventos/${id}`);
  assert.equal(await eventStatus(id), "cancelled");
});

test("X-F05-F03a e F05-C1: estorna, cancela e libera as vagas; repetir não tem efeito", async () => {
  const organizer = await organizerA();
  const buyer = await newParticipant();
  const id = await createPublished(organizer, { capacity: "5" });
  await buy(buyer, id, APPROVED);
  await buy(buyer, id, DECLINED);
  await eventually(
    () => ticketStatuses(id),
    (s) => !s.includes("pending"),
  );
  await buy(buyer, id, SLOW_APPROVED);
  assert.deepEqual(await ticketStatuses(id), ["confirmed", "declined", "pending"]);

  const replies = await Promise.all(Array.from({ length: 5 }, () => cancel(organizer, id)));
  assert.ok(replies.every((r) => r.status === 303));
  assert.equal((await cancel(organizer, id)).status, 303);
  assert.deepEqual(await ticketStatuses(id), ["refunded", "declined", "cancelled"]);
  assert.equal((await occupancy(id)).occupied, 0);
  const mine = (await buyer.get("/meus-ingressos")).text;
  assert.ok(mine.includes("estornado") && mine.includes("cancelado"));
});

test("X-F05-F02: cancelado sai da vitrine, não vende, não edita e não republica", async () => {
  const organizer = await organizerA();
  const buyer = await newParticipant();
  const name = `Cancelado ${Date.now()}`;
  const id = await createEvent(organizer, { name });
  const path = `/organizador/eventos/${id}`;
  assert.doesNotMatch((await organizer.get(path)).text, /Cancelar evento/);
  await organizer.post(`${path}/publicar`);
  assert.match((await organizer.get(path)).text, /Cancelar evento/);
  assert.ok((await buyer.get("/")).text.includes(name));
  await cancel(organizer, id);

  assert.ok(!(await buyer.get("/")).text.includes(name));
  assert.equal((await buyer.get(`/eventos/${id}`)).status, 404);
  assert.equal((await buy(buyer, id)).status, 404);
  assert.deepEqual(await ticketStatuses(id), []);

  const edit = await organizer.post(`${path}/editar`, eventFields({ name: "Outro nome" }));
  assert.equal(edit.status, 422);
  assert.match(edit.text, /não pode ser editado/);
  const publish = await organizer.post(`${path}/publicar`);
  assert.equal(publish.status, 422);
  assert.match(publish.text, /não pode ser publicado/);

  const page = (await organizer.get(path)).text;
  assert.ok(page.includes("Evento cancelado") && page.includes(name));
  assert.doesNotMatch(page, /\/(editar|publicar|cancelar)"/);
});

test("X-F05-F03b: a resposta que chega depois do cancelamento não muda ingresso", async () => {
  const organizer = await organizerA();
  const buyer = await newParticipant();
  const id = await createPublished(organizer, { capacity: "5" });
  await buy(buyer, id, APPROVED);
  await allDelivered(id);
  await buy(buyer, id, SLOW_APPROVED);
  await buy(buyer, id, SLOW_DECLINED);
  await cancel(organizer, id);
  const expected = ["refunded", "cancelled", "cancelled"];
  assert.deepEqual(await ticketStatuses(id), expected);

  await allDelivered(id);
  assert.deepEqual(await ticketStatuses(id), expected);
  assert.equal((await occupancy(id)).occupied, 0);
});

test("X-F05-F03c: cancelamento junto com compras e respostas não deixa ingresso ativo", async () => {
  const organizer = await organizerA();
  const buyers = await Promise.all(Array.from({ length: 4 }, newParticipant));
  // Do cancelamento no meio das compras até o meio das respostas do gateway (100 a 300 ms).
  for (const delay of [0, 0, 10, 20, 40, 100, 150, 200, 250, 300, 400]) {
    const id = await createPublished(organizer, { capacity: "20" });
    const purchases = Array.from({ length: 20 }, (_, i) => buy(buyers[i % 4] as Client, id));
    await sleep(delay);
    assert.equal((await cancel(organizer, id)).status, 303);
    for (const reply of await Promise.all(purchases)) {
      assert.ok([303, 404].includes(reply.status), `compra respondeu ${reply.status}`);
    }
    await allDelivered(id);
    const statuses = await ticketStatuses(id);
    assert.ok(
      statuses.every((s) => s === "refunded" || s === "cancelled"),
      `${delay} ms: ${statuses}`,
    );
    assert.equal((await occupancy(id)).occupied, 0);
  }
});
