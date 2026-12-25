import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { APPROVED, createEvent, eventFields, organizerA, partner, start, stop } from "./helpers.ts";

before(start);
after(stop);

/** O evento como aparece na listagem da API, se aparecer. */
async function listed(eventId: string) {
  const { status, body } = await partner("/events");
  assert.equal(status, 200);
  return body.find((event: { id: string }) => event.id === eventId);
}

const UNAUTHORIZED = { status: 401, body: { error: "unauthorized" } };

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
