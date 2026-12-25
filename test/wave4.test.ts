import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import {
  createPublished,
  eventually,
  organizerA,
  partner,
  partnerBuy,
  SLOW_APPROVED,
  start,
  stop,
} from "./helpers.ts";

before(start);
after(stop);

test("X-W4: evento cancelado sai da API, não vende e mostra estorno e cancelamento", async () => {
  const organizer = await organizerA();
  const id = await createPublished(organizer, { capacity: "5" });
  const listed = async () =>
    (await partner("/events")).body.some((e: { id: string }) => e.id === id) as boolean;
  const status = async (ticket: string) =>
    (await partner(`/tickets/${ticket}`)).body.status as string;
  assert.equal(await listed(), true);

  const slow = (await partnerBuy(id, SLOW_APPROVED)).body.ticketId;
  const fast = (await partnerBuy(id)).body.ticketId;
  await eventually(
    () => status(fast),
    (s) => s === "confirmed",
  );
  await organizer.post(`/organizador/eventos/${id}/cancelar`);

  assert.equal(await listed(), false);
  assert.deepEqual(await partnerBuy(id), { status: 404, body: { error: "event_not_available" } });
  assert.equal(await status(fast), "refunded");
  assert.equal(await status(slow), "cancelled");
  // O gateway encurtado dos gates responde ao cartão lento em até 3,5 segundos.
  await new Promise((resolve) => setTimeout(resolve, 4_000));
  assert.equal(await status(slow), "cancelled");
});
