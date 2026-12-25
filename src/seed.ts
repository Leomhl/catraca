import { hashPassword, type Role } from "./accounts/service.ts";
import { pool } from "./db.ts";
import { newId } from "./ids.ts";
import { migrate } from "./migrate.ts";

// Contas de teste, documentadas no README.
export const SEED_PASSWORD = "catraca123";
export const SEED_USERS: { name: string; email: string; role: Role }[] = [
  { name: "Organizador A", email: "organizador.a@catraca.test", role: "organizer" },
  { name: "Organizador B", email: "organizador.b@catraca.test", role: "organizer" },
  { name: "Participante", email: "participante@catraca.test", role: "participant" },
];

export async function seed(): Promise<void> {
  for (const user of SEED_USERS) {
    await pool.query(
      `INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (email) DO UPDATE
         SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash, role = EXCLUDED.role`,
      [newId("usr"), user.name, user.email, await hashPassword(SEED_PASSWORD), user.role],
    );
  }
  console.log(`seed: ${SEED_USERS.length} contas garantidas`);
}

if (import.meta.main) {
  await migrate();
  await seed();
  await pool.end();
}
