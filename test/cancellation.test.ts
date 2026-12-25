import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { pool } from "../src/db.ts";
import {
  APPROVED,
  buy,
  Client,
  createEvent,
  createPublished,
  DECLINED,
  eventually,
  newParticipant,
  occupancy,
  organizerA,
  organizerB,
  participant,
  SLOW_APPROVED,
  start,
  stop,
  ticketStatuses,
} from "./helpers.ts";

before(start);
after(stop);

const cancel = (client: Client, id: string) => client.post(`/organizador/eventos/${id}/cancelar`);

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
