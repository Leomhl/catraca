import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { pool } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { Client, login, organizerA, participant, start, stop, uniqueEmail } from "./helpers.ts";

before(start);
after(stop);

test("F01-C2: cadastro, saída e nova entrada", async () => {
  const client = new Client();
  const email = uniqueEmail();
  const created = await client.post("/cadastro", { name: "Ana <b>", email, password: "segredo1" });
  assert.equal(created.status, 303);
  assert.match((await client.get("/")).text, /Ana &lt;b&gt;/);

  const oldCookie = client.cookie;
  await client.post("/sair");
  assert.match((await client.get("/")).text, /Criar conta/);
  client.cookie = oldCookie;
  assert.match((await client.get("/")).text, /Criar conta/, "a sessão encerrada não volta a valer");

  const wrong = await client.post("/entrar", { email, password: "errada1" });
  assert.equal(wrong.status, 401);
  const again = await client.post("/entrar", { email: email.toUpperCase(), password: "segredo1" });
  assert.equal(again.status, 303);
});

test("F01-C2: dados inválidos são rejeitados", async () => {
  const valid = { name: "Ana", email: uniqueEmail(), password: "segredo1" };
  for (const bad of [{ name: "  " }, { email: "ana" }, { email: "a@b" }, { password: "123" }]) {
    assert.equal((await new Client().post("/cadastro", { ...valid, ...bad })).status, 422);
  }
  assert.equal((await new Client().post("/cadastro")).status, 422);
});

test("F01-C2: cadastros simultâneos do mesmo e-mail criam uma conta", async () => {
  const email = uniqueEmail();
  const form = { name: "Ana", email, password: "segredo1" };
  const replies = await Promise.all(
    Array.from({ length: 6 }, () => new Client().post("/cadastro", form)),
  );
  assert.deepEqual(replies.map((r) => r.status).sort(), [303, 422, 422, 422, 422, 422]);
});

test("F01-C3: a seed roda de novo sem erro nem duplicação, e o cadastro não cria organizador", async () => {
  await seed();
  const { rows } = await pool.query(
    "SELECT role, count(*) FROM users WHERE email LIKE '%@catraca.test' GROUP BY role ORDER BY role",
  );
  assert.deepEqual(rows, [
    { role: "organizer", count: 2 },
    { role: "participant", count: 1 },
  ]);
  await login("organizador.b@catraca.test");

  const client = new Client();
  await client.post("/cadastro", {
    name: "Eva",
    email: uniqueEmail(),
    password: "segredo1",
    role: "organizer",
  });
  assert.equal((await client.get("/organizador")).status, 403);
});

test("F01-C4: só organizador entra na área de organizador", async () => {
  const visitor = await new Client().get("/organizador");
  assert.equal(visitor.status, 303);
  assert.equal(visitor.location, "/entrar");
  assert.equal((await (await participant()).get("/organizador")).status, 403);
  assert.equal((await (await organizerA()).get("/organizador")).status, 200);
});
