import { randomInt } from "node:crypto";
import { config } from "../config.ts";

export type Charge = { outcome: "confirmed" | "declined"; delayMs: number };

const RULES: Record<string, { outcome: Charge["outcome"]; slow: boolean }> = {
  "0001": { outcome: "confirmed", slow: false },
  "0002": { outcome: "declined", slow: false },
  "0003": { outcome: "confirmed", slow: true },
  "0004": { outcome: "declined", slow: true },
};

export const isCardNumber = (value: string) => /^\d{16}$/.test(value);

/** Gateway simulado: decide pelo final do cartão o que vai responder e quando. */
export function simulateCharge(cardNumber: string): Charge {
  const rule = RULES[cardNumber.slice(-4)] ?? { outcome: "declined", slow: false };
  const [min, max] = rule.slow ? config.gatewaySlowMs : config.gatewayFastMs;
  return { outcome: rule.outcome, delayMs: randomInt(min, max + 1) };
}
