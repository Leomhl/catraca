import { readdir, readFile } from "node:fs/promises";
import { transaction } from "./db.ts";

const directory = new URL("../migrations/", import.meta.url);

export async function migrate(): Promise<void> {
  const files = (await readdir(directory)).filter((f) => f.endsWith(".sql")).sort();
  await transaction(async (tx) => {
    // Evita corrida entre dois processos migrando o mesmo banco.
    await tx.query("SELECT pg_advisory_xact_lock(4310)");
    await tx.query("CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY)");
    const { rows } = await tx.query<{ name: string }>("SELECT name FROM migrations");
    const applied = new Set(rows.map((r) => r.name));
    for (const file of files) {
      if (applied.has(file)) continue;
      await tx.query(await readFile(new URL(file, directory), "utf8"));
      await tx.query("INSERT INTO migrations (name) VALUES ($1)", [file]);
      console.log(`migração aplicada: ${file}`);
    }
  });
}
