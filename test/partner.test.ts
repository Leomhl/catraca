import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { APPROVED, organizerA, partner, start, stop } from "./helpers.ts";

before(start);
after(stop);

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
