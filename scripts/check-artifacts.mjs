// Confere se PRD, contratos, relatórios e arquivo de estado contam a mesma história.
import { existsSync, readdirSync, readFileSync } from "node:fs";

const problems = [];
const prd = readFileSync("docs/PRD.md", "utf8");
const state = JSON.parse(readFileSync("docs/state.json", "utf8"));

const criteria = [...prd.matchAll(/^\| ((?:F\d\d-C\d+|X-[\w-]+)) \|(.*)\|$/gm)].map((m) => ({
  id: m[1],
  text: m[2],
}));
const features = [...prd.matchAll(/^### (F\d\d):/gm)].map((m) => m[1]);

for (let n = 1; n <= 13; n++) {
  const rule = `R${String(n).padStart(2, "0")}`;
  if (!criteria.some((c) => c.text.includes(rule))) problems.push(`${rule} sem critério no PRD`);
}
for (const [, provider, consumer] of prd.matchAll(/(F\d\d)(?:\[[^\]]*\])? --> (F\d\d)/g)) {
  if (!criteria.some((c) => c.id.startsWith(`X-${consumer}-${provider}`))) {
    problems.push(`dependência ${consumer} de ${provider} sem critério cross-feature`);
  }
}

const mapped = new Set();
for (const id of features) {
  const entry = state.features.find((f) => f.id === id);
  if (!entry) {
    problems.push(`${id} não está no arquivo de estado`);
    continue;
  }
  if (entry.status === "pendente") continue;
  for (const file of ["spec.md", "plan.md", "contract.md"]) {
    if (!existsSync(`${entry.folder}/${file}`)) problems.push(`${entry.folder}/${file} não existe`);
  }
  const contract = readFileSync(`${entry.folder}/contract.md`, "utf8");
  const items = new Set([...contract.matchAll(/^### (F\d\d-I\d+)/gm)].map((m) => m[1]));
  const own = new Set();
  for (const [, criterion, refs] of contract.matchAll(/^\| ([FX][\w-]+) \| (F\d\d-I[^|]*)\|$/gm)) {
    own.add(criterion);
    mapped.add(criterion);
    if (!criteria.some((c) => c.id === criterion))
      problems.push(`${id}: ${criterion} não é do PRD`);
    for (const ref of refs.split(",").map((r) => r.trim())) {
      if (!items.has(ref)) problems.push(`${id}: item ${ref} não existe no contrato`);
    }
  }
  for (const c of criteria.filter(
    (c) => c.id.startsWith(`${id}-`) || c.id.startsWith(`X-${id}-`),
  )) {
    if (!own.has(c.id)) problems.push(`${id}: critério ${c.id} sem item no contrato`);
  }

  const reports = readdirSync(`${entry.folder}/evaluations`)
    .filter((f) => f.endsWith(".md"))
    .sort();
  const latest = reports.length ? `${entry.folder}/evaluations/${reports.at(-1)}` : null;
  if ((entry.latestReport ?? null) !== latest) {
    problems.push(`${id}: estado aponta ${entry.latestReport}, mas o mais recente é ${latest}`);
  }
  if (entry.status === "concluida") {
    if (!latest) problems.push(`${id} concluída sem relatório`);
    else if (!/^Veredito geral: APROVADA$/m.test(readFileSync(latest, "utf8"))) {
      problems.push(`${id} concluída, mas ${latest} não aprova`);
    }
  }
}
if (state.features.every((f) => f.status !== "pendente")) {
  for (const c of criteria)
    if (!mapped.has(c.id)) problems.push(`${c.id} fora de todos os contratos`);
}

if (problems.length) {
  console.error(problems.map((p) => `ERRO: ${p}`).join("\n"));
  process.exit(1);
}
console.log(`artefatos: ok (${features.length} features, ${criteria.length} critérios)`);
