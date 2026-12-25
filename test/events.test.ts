import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { formatPrice, parseDateTime, parsePrice, toBrasiliaIso } from "../src/events/format.ts";
import {
  Client,
  createEvent,
  eventFields,
  inDays,
  organizerA,
  organizerB,
  participant,
  start,
  stop,
} from "./helpers.ts";

before(start);
after(stop);

test("preço e data são lidos sem perda", () => {
  assert.equal(parsePrice("100"), 10000);
  assert.equal(parsePrice("100,5"), 10050);
  assert.equal(parsePrice("0.29"), 29);
  assert.equal(parsePrice("1.000"), 100000);
  assert.equal(parsePrice("1.234,56"), 123456);
  for (const bad of ["", "-1", "abc", "1,234", "1e3", "10,"]) assert.equal(parsePrice(bad), null);
  assert.equal(formatPrice(123456789), "R$ 1.234.567,89");
  assert.equal(formatPrice(0), "R$ 0,00");

  assert.equal(parseDateTime("2026-02-30T10:00"), null);
  assert.equal(parseDateTime("2026-13-01T10:00"), null);
  assert.equal(parseDateTime("2026-12-05"), null);
  const date = parseDateTime("2026-12-05T21:00") as Date;
  assert.equal(date.toISOString(), "2026-12-06T00:00:00.000Z");
  assert.equal(toBrasiliaIso(date), "2026-12-05T21:00:00-03:00");
});

test("F02-C1: valores inválidos são rejeitados com mensagem", async () => {
  const organizer = await organizerA();
  const invalid: Record<string, string>[] = [
    { name: " " },
    { venue: "" },
    { capacity: "0" },
    { capacity: "-1" },
    { capacity: "1.5" },
    { capacity: "9999999999" },
    { price: "0" },
    { price: "0,00" },
    { price: "-10" },
    { price: "abc" },
    { startsAt: "" },
    { startsAt: "2030-02-30T10:00" },
  ];
  for (const overrides of invalid) {
    const reply = await organizer.post("/organizador/eventos", eventFields(overrides));
    assert.equal(reply.status, 422, JSON.stringify(overrides));
    assert.match(reply.text, /role="alert"/);
  }
});

test("F02-C2: data no passado é rejeitada ao criar e ao editar", async () => {
  const organizer = await organizerA();
  const yesterday = eventFields({ startsAt: inDays(-1) });
  assert.equal((await organizer.post("/organizador/eventos", yesterday)).status, 422);
  const id = await createEvent(organizer);
  const edit = await organizer.post(`/organizador/eventos/${id}/editar`, yesterday);
  assert.equal(edit.status, 422);
  assert.match(edit.text, /precisa estar no futuro/);
  assert.doesNotMatch(
    (await organizer.get(`/organizador/eventos/${id}`)).text,
    new RegExp(yesterday.name),
  );
});

test("F02-C3 e F02-C4: rascunho fora da vitrine, publicado aparece, edição vale", async () => {
  const organizer = await organizerA();
  const visitor = new Client();
  const name = `Jazz <i>${Date.now()}</i>`;
  const escaped = name.replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const id = await createEvent(organizer, { name });
  const path = `/organizador/eventos/${id}`;
  assert.match((await organizer.get(path)).text, /rascunho/);
  assert.ok(!(await visitor.get("/")).text.includes(escaped));

  for (let i = 0; i < 2; i++) {
    assert.equal((await organizer.post(`${path}/publicar`)).status, 303);
  }
  assert.ok((await visitor.get("/")).text.includes(escaped));

  const fields = eventFields({ name: `Novo ${id}`, price: "150,00", capacity: "3" });
  assert.equal((await organizer.post(`${path}/editar`, fields)).status, 303);
  const showcase = (await visitor.get("/")).text;
  assert.ok(showcase.includes(`Novo ${id}`) && showcase.includes("R$ 150,00"));
});

test("X-F02-F01: ninguém além do dono vê ou opera o evento", async () => {
  const owner = await organizerA();
  const name = `Secreto ${Date.now()}`;
  const id = await createEvent(owner, { name });
  const path = `/organizador/eventos/${id}`;
  const other = await organizerB();
  assert.ok(!(await other.get("/organizador")).text.includes(name));

  const intruders = [
    { client: other, status: 404 },
    { client: await participant(), status: 403 },
    { client: new Client(), status: 303 },
  ];
  for (const { client, status } of intruders) {
    const replies = [
      await client.get(path),
      await client.post(`${path}/editar`, eventFields({ name: "Invadido" })),
      await client.post(`${path}/publicar`),
    ];
    for (const reply of replies) {
      assert.equal(reply.status, status);
      assert.ok(!reply.text.includes(name));
    }
  }
  const page = (await owner.get(path)).text;
  assert.ok(page.includes(name) && page.includes("rascunho"));
});
