import { randomInt } from "node:crypto";

// Sem 0, 1, I, L, O (fáceis de confundir) e sem Z.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXY";

function random(length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

export function newId(prefix: "usr" | "evt" | "tkt"): string {
  return `${prefix}_${random(16).toLowerCase()}`;
}

export function newTicketCode(): string {
  return random(8);
}
