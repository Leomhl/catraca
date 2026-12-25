// Passos 2 a 16 do Fluxo do avaliador, com navegador de verdade contra o produto no ar.
// Os passos 1 e 17 (subir, gates, derrubar) são os comandos do README.
// Uso: npm ci && npx playwright install chromium && npm start
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const WEB = process.env.WEB ?? "http://localhost:4310";
const API = process.env.API ?? WEB;
const KEY = process.env.KEY ?? "catraca-parceiro-teste";
const PASSWORD = "catraca123";
const run = Date.now().toString(36);
const names = Object.fromEntries(["E1", "E2", "E3", "E4", "E5"].map((n) => [n, `${n}-${run}`]));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const at = (start, seconds) => sleep(Math.max(0, start + seconds * 1000 - Date.now()));
const ok = (step, text) => console.log(`[passo ${step}] ok: ${text}`);

async function api(method, path, body, headers = { "X-Api-Key": KEY }) {
  const response = await fetch(`${API}/api/partner${path}`, {
    method,
    headers: { ...headers, ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}
const listed = async (name) => (await api("GET", "/events")).body.find((e) => e.name === name);
const buyApi = (event, card, email = "api@example.com") =>
  api("POST", `/events/${event}/purchases`, { buyerEmail: email, cardNumber: card });
const status = async (ticket) => (await api("GET", `/tickets/${ticket}`)).body.status;

async function waitStatus(ticket, expected, seconds) {
  const start = Date.now();
  while ((await status(ticket)) !== expected) {
    assert.ok(
      Date.now() - start < seconds * 1000,
      `${ticket} não ficou ${expected} em ${seconds}s`,
    );
    await sleep(250);
  }
  return ((Date.now() - start) / 1000).toFixed(1);
}

const browser = await chromium.launch();
const newPage = async () => (await browser.newContext()).newPage();
mkdirSync("output", { recursive: true });
const shot = (page, name) => page.screenshot({ path: `output/${name}.png`, fullPage: true });

async function login(email) {
  const page = await newPage();
  await page.goto(`${WEB}/entrar`);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: "Sair" }).waitFor();
  return page;
}

const day = (offset) => {
  const date = new Date(Date.now() + offset * 86_400_000);
  return `${date.toISOString().slice(0, 10)}T21:00`;
};

async function submitEvent(page, { name, capacity, price, date = day(31) }) {
  await page.goto(`${WEB}/organizador/eventos/novo`);
  await page.getByLabel("Nome").fill(name);
  await page.getByLabel("Data e hora de início").fill(date);
  await page.getByLabel("Local").fill("Porão");
  await page.getByLabel("Lotação").fill(capacity);
  await page.getByLabel("Preço").fill(price);
  await page.getByRole("button", { name: "Criar evento" }).click();
}
async function publish(page) {
  await page.getByRole("button", { name: "Publicar" }).click();
  await page.getByText("publicado", { exact: true }).waitFor();
}
async function dashboard(page) {
  const terms = await page.locator("#painel dt").allTextContents();
  const values = await page.locator("#painel dd").allTextContents();
  return Object.fromEntries(terms.map((t, i) => [t, values[i]]));
}
async function checkIn(page, code) {
  await page.getByLabel("Código do ingresso").fill(code);
  await page.getByRole("button", { name: "Fazer check-in" }).click();
  return (await page.locator("#resultado-checkin").textContent()).trim();
}
const showcase = async (page) => {
  await page.goto(WEB);
  return page.locator("main").innerText();
};

const visitor = await newPage();
const a = await login("organizador.a@catraca.test");

// Passo 2
await submitEvent(a, { name: names.E1, capacity: "2", price: "100,00" });
assert.ok(!(await showcase(visitor)).includes(names.E1));
const curl = execFileSync("curl", ["-s", "-H", `X-Api-Key: ${KEY}`, `${API}/api/partner/events`]);
assert.ok(!curl.toString().includes(names.E1));
const manageE1 = await (async () => {
  await a.goto(`${WEB}/organizador`);
  await a.getByRole("link", { name: names.E1 }).click();
  return a.url();
})();
ok(2, "rascunho fora da vitrine e da API");

// Passo 3
await submitEvent(a, { name: `ontem-${run}`, capacity: "2", price: "100,00", date: day(-1) });
assert.match(await a.getByRole("alert").innerText(), /futuro/);
await a.goto(`${WEB}/organizador`);
assert.ok(!(await a.locator("main").innerText()).includes(`ontem-${run}`));
ok(3, "data de ontem rejeitada");

// Passo 4
await a.goto(manageE1);
await publish(a);
assert.ok((await showcase(visitor)).includes(names.E1));
const e1 = await listed(names.E1);
assert.deepEqual([e1.availableSeats, e1.priceCents], [2, 10000]);
ok(4, JSON.stringify(e1));

// Passo 5
const p = await newPage();
await p.goto(`${WEB}/cadastro`);
await p.getByLabel("Nome").fill("Ana Nova");
await p.getByLabel("E-mail").fill(`ana-${run}@example.com`);
await p.getByLabel("Senha").fill("segredo1");
await p.getByRole("button", { name: "Criar conta" }).click();
await p.getByRole("link", { name: names.E1 }).click();
await p.getByLabel("Número do cartão").fill("4000000000000001");
const t1Start = Date.now();
await p.getByRole("button", { name: "Comprar" }).click();
await p.waitForURL("**/meus-ingressos");
const row = p.locator("tr", { hasText: names.E1 });
assert.match(await row.innerText(), /pendente/);
while (!(await row.innerText()).includes("confirmado")) {
  assert.ok(Date.now() - t1Start < 5000, "não confirmou em 5 segundos");
  await sleep(200);
  await p.reload();
}
const c1 = await row.locator("code").innerText();
await shot(p, "05-meus-ingressos");
ok(5, `pendente, depois confirmado em ${(Date.now() - t1Start) / 1000}s, C1=${c1}`);

// Passo 6
const t2Start = Date.now();
const t2 = await buyApi(e1.id, "4000000000000004", "t2@example.com");
assert.deepEqual([t2.status, t2.body.status], [202, "pending"]);
assert.equal((await listed(names.E1)).availableSeats, 0);
ok(6, JSON.stringify(t2.body));

// Passo 7
const refused = await buyApi(e1.id, "4000000000000001");
assert.deepEqual(refused, { status: 409, body: { error: "sold_out" } });
assert.match(await showcase(p), new RegExp(`${names.E1}[^]*?Ingressos esgotados`));
assert.ok(Date.now() - t2Start < 30_000);
await shot(p, "07-esgotado");
ok(7, "sold_out e Ingressos esgotados");

// Passo 8
await at(t2Start, 45);
assert.equal(await status(t2.body.ticketId), "declined");
assert.equal((await listed(names.E1)).availableSeats, 1);
const t3 = await buyApi(e1.id, "4000000000000001");
ok(
  8,
  `T2 declined, vaga de volta, T3 confirmed em ${await waitStatus(t3.body.ticketId, "confirmed", 5)}s`,
);

// Passo 9
await a.goto(manageE1);
await a.getByLabel("Lotação").fill("1");
await a.getByRole("button", { name: "Salvar" }).click();
assert.match(await a.getByRole("alert").innerText(), /vagas ocupadas/);
await a.goto(manageE1);
await a.getByLabel("Preço").fill("150,00");
await a.getByLabel("Lotação").fill("3");
await a.getByRole("button", { name: "Salvar" }).click();
await a.waitForURL(manageE1);
const t4 = await buyApi(e1.id, "4000000000000001");
await waitStatus(t4.body.ticketId, "confirmed", 5);
await a.goto(manageE1);
assert.deepEqual(await dashboard(a), {
  Confirmados: "3",
  Pendentes: "0",
  "Check-ins": "0",
  "Vagas disponíveis": "0",
  Receita: "R$ 350,00",
  Estornados: "0",
});
await shot(a, "09-painel-e1");
ok(9, "lotação 1 rejeitada, preço e lotação novos aceitos, receita R$ 350,00");

// Passo 10
assert.equal(await checkIn(a, c1), "Entrada liberada");
assert.equal(await checkIn(a, c1), "Ingresso já utilizado");
assert.equal(await checkIn(a, t2.body.code), "Ingresso não confirmado");
assert.equal(await checkIn(a, "ZZZZZZZZ"), "Ingresso inválido para este evento");
await a.goto(manageE1);
assert.equal((await dashboard(a))["Check-ins"], "1");
ok(10, "quatro mensagens de check-in, painel com 1 check-in");

// Passo 11
const b = await login("organizador.b@catraca.test");
await b.goto(`${WEB}/organizador`);
assert.ok(!(await b.locator("body").innerText()).includes(names.E1));
const leaks = async (page) => {
  await page.goto(manageE1);
  const content = await page.content();
  const secrets = [names.E1, "350,00", c1, t2.body.code, "Porão"];
  return secrets.some((s) => content.includes(s)) || (await page.locator("#painel").count()) > 0;
};
assert.equal(await leaks(b), false);
await submitEvent(b, { name: names.E2, capacity: "1", price: "20,00" });
await publish(b);
const t7 = await buyApi((await listed(names.E2)).id, "4000000000000001");
const c3 = t7.body.code;
assert.equal(await leaks(await login("participante@catraca.test")), false);
assert.equal(await leaks(await newPage()), false);
await a.goto(manageE1);
assert.equal(await checkIn(a, c3), "Ingresso inválido para este evento");
ok(11, "isolamento entre organizadores, participante e visitante");

// Passo 12
await submitEvent(a, { name: names.E3, capacity: "5", price: "50,00" });
await publish(a);
const manageE3 = a.url();
const e3 = (await listed(names.E3)).id;
const t5Start = Date.now();
const t5 = (await buyApi(e3, "4000000000000003")).body;
const t6 = (await buyApi(e3, "4000000000000001")).body;
await waitStatus(t6.ticketId, "confirmed", 5);
await a.getByRole("button", { name: "Cancelar evento" }).click();
await a.getByText("cancelado", { exact: true }).waitFor();
assert.ok(Date.now() - t5Start < 30_000);
ok(12, "E3 cancelado com T5 pendente e T6 confirmed");

// Passo 13
await waitStatus(t6.ticketId, "refunded", 10);
await waitStatus(t5.ticketId, "cancelled", 10);
assert.ok(!(await showcase(visitor)).includes(names.E3));
assert.equal(await listed(names.E3), undefined);
assert.deepEqual(await buyApi(e3, "4000000000000001"), {
  status: 404,
  body: { error: "event_not_available" },
});
await a.goto(manageE3);
assert.equal(await a.getByRole("button", { name: "Salvar" }).count(), 0);
ok(13, "E3 fora de venda, T6 refunded, T5 cancelled, sem edição");

// Passo 14
await at(t5Start, 45);
assert.equal(await status(t5.ticketId), "cancelled");
assert.equal(await checkIn(a, t6.code), "Evento cancelado");
assert.deepEqual(await dashboard(a), {
  Confirmados: "0",
  Pendentes: "0",
  "Check-ins": "0",
  "Vagas disponíveis": "0",
  Receita: "R$ 0,00",
  Estornados: "1",
});
await shot(a, "14-painel-e3");
ok(14, "T5 continua cancelled, check-in Evento cancelado, painel zerado com 1 estorno");

// Passo 15
for (const name of [names.E4, names.E5]) {
  await submitEvent(a, { name, capacity: "5", price: "10,00" });
  await publish(a);
  const event = (await listed(name)).id;
  const burst = `seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\\n" \
    -X POST "${API}/api/partner/events/${event}/purchases" \
    -H "X-Api-Key: ${KEY}" -H "Content-Type: application/json" \
    -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c`;
  const output = execFileSync("bash", ["-c", burst]).toString().trim().replace(/\s+/g, " ");
  assert.equal(output, "5 202 25 409");
  const start = Date.now();
  let panel;
  do {
    await a.reload();
    panel = await dashboard(a);
    assert.ok(Date.now() - start < 10_000, JSON.stringify(panel));
  } while (panel.Confirmados !== "5");
  assert.equal(panel["Vagas disponíveis"], "0");
  ok(15, `${name}: ${output}; painel com 5 confirmados e 0 vagas`);
}

// Passo 16
for (const headers of [{}, { "X-Api-Key": "errada" }]) {
  for (const [method, path, body] of [
    ["GET", "/events"],
    ["POST", `/events/${e1.id}/purchases`, { buyerEmail: "a@b.co", cardNumber: "123" }],
    ["GET", `/tickets/${t6.ticketId}`],
  ]) {
    const reply = await api(method, path, body, headers);
    assert.deepEqual(reply, { status: 401, body: { error: "unauthorized" } });
  }
}
assert.deepEqual(await buyApi(e1.id, "123"), { status: 422, body: { error: "invalid_request" } });
assert.deepEqual(await api("GET", "/tickets/tkt_inexistente"), {
  status: 404,
  body: { error: "ticket_not_found" },
});
ok(16, "401, 422 e 404 conforme o contrato");

await browser.close();
console.log("Fluxo do avaliador, passos 2 a 16: ok");
