// Horário de Brasília, UTC-3 fixo (sem horário de verão desde 2019).
const OFFSET = "-03:00";
const OFFSET_MS = 3 * 3_600_000;

const wallClock = (date: Date) => new Date(date.getTime() - OFFSET_MS).toISOString();

/** 2026-12-05T21:00:00-03:00 */
export const toBrasiliaIso = (date: Date) => wallClock(date).slice(0, 19) + OFFSET;

/** 2026-12-05T21:00, formato do campo datetime-local. */
export const toInputDateTime = (date: Date) => wallClock(date).slice(0, 16);

/** 05/12/2026 21:00 */
export function formatDateTime(date: Date): string {
  const [day = "", time = ""] = toInputDateTime(date).split("T");
  return `${day.split("-").reverse().join("/")} ${time}`;
}

export function parseDateTime(text: string): Date | null {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(text)) return null;
  const date = new Date(text + OFFSET);
  // new Date aceita 30 de fevereiro e avança para março; a volta denuncia.
  if (Number.isNaN(date.getTime()) || toInputDateTime(date) !== text.slice(0, 16)) return null;
  return date;
}

/** R$ 1.234,50 */
export function formatPrice(cents: number): string {
  const reais = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+$)/g, ".");
  return `R$ ${reais},${String(cents % 100).padStart(2, "0")}`;
}

/** 1234,50, formato do campo de preço. */
export const toInputPrice = (cents: number) =>
  `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, "0")}`;

/** Lê "100", "100,00", "100.50" ou "1.000,50" e devolve centavos. */
export function parsePrice(text: string): number | null {
  const thousands = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(text);
  if (!thousands && !/^\d{1,9}([.,]\d{1,2})?$/.test(text)) return null;
  const [reais = "", cents = ""] = (thousands ? text.replaceAll(".", "") : text).split(/[.,]/);
  return Number(reais) * 100 + Number(cents.padEnd(2, "0"));
}
