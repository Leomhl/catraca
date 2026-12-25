import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { pool, violates } from "../db.ts";
import { newId } from "../ids.ts";

export type Role = "participant" | "organizer";
export type User = { id: string; name: string; email: string; role: Role };

const scryptAsync = promisify<string, string, number, Buffer>(scrypt);
export const SESSION_DAYS = 7;

const EMAIL = /^[^\s\p{Cc}@<>"]+@[^\s\p{Cc}@<>".]+(\.[^\s\p{Cc}@<>".]+)+$/u;
export function isEmail(value: string): boolean {
  return value.length <= 254 && EMAIL.test(value);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await scryptAsync(password, salt, 32)).toString("hex")}`;
}

async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [salt = "", hash = ""] = stored.split(":");
  return timingSafeEqual(await scryptAsync(password, salt, 32), Buffer.from(hash, "hex"));
}

const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export type Registration = { name: string; email: string; password: string };

export async function registerParticipant(
  input: Registration,
): Promise<{ userId: string } | { error: string }> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name || name.length > 120) return { error: "Informe o nome (até 120 caracteres)" };
  if (!isEmail(email)) return { error: "Informe um e-mail válido" };
  if (input.password.length < 6 || input.password.length > 200) {
    return { error: "A senha precisa ter de 6 a 200 caracteres" };
  }
  const id = newId("usr");
  try {
    await pool.query(
      `INSERT INTO users (id, name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, 'participant')`,
      [id, name, email, await hashPassword(input.password)],
    );
  } catch (error) {
    if (violates(error, "users_email_unique")) return { error: "Este e-mail já tem conta" };
    throw error;
  }
  return { userId: id };
}

export async function authenticate(email: string, password: string): Promise<User | null> {
  const { rows } = await pool.query<User & { password_hash: string }>(
    "SELECT id, name, email, role, password_hash FROM users WHERE email = $1",
    [email.trim().toLowerCase()],
  );
  const found = rows[0];
  if (!found || !(await passwordMatches(password, found.password_hash))) return null;
  const { password_hash: _, ...user } = found;
  return user;
}

export async function openSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await pool.query("DELETE FROM sessions WHERE expires_at < now()");
  await pool.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + make_interval(days => $3))`,
    [tokenHash(token), userId, SESSION_DAYS],
  );
  return token;
}

export async function closeSession(token: string): Promise<void> {
  await pool.query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash(token)]);
}

export async function userBySession(token: string): Promise<User | null> {
  const { rows } = await pool.query<User>(
    `SELECT u.id, u.name, u.email, u.role
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash(token)],
  );
  return rows[0] ?? null;
}
