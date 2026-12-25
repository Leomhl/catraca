import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { pool } from "../src/db.ts";
import { createEvent, createPublished, organizerA, start, stop } from "./helpers.ts";

before(start);
after(stop);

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
