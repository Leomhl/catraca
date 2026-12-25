import { pool, type Tx, transaction, violates } from "../db.ts";
import { newId } from "../ids.ts";
import { parseDateTime, parsePrice } from "./format.ts";

export type Event = {
  id: string;
  organizer_id: string;
  name: string;
  starts_at: Date;
  venue: string;
  capacity: number;
  price_cents: number;
  status: "draft" | "published" | "cancelled";
  occupied: number;
};

/** O que veio do formulário, como texto. */
export type EventForm = Record<"name" | "startsAt" | "venue" | "capacity" | "price", string>;
type EventData = { name: string; startsAt: Date; venue: string; capacity: number; price: number };

const MAX_CAPACITY = 1_000_000;
const MAX_PRICE_CENTS = 99_999_999;
const PAST_DATE = "A data de início precisa estar no futuro";

/** R05: em evento cancelado, nenhuma vaga está disponível. */
export function availableSeats(event: Event): number {
  return event.status === "cancelled" ? 0 : event.capacity - event.occupied;
}

function parseForm(form: EventForm): EventData | { error: string } {
  const name = form.name.trim();
  const venue = form.venue.trim();
  const startsAt = parseDateTime(form.startsAt.trim());
  const capacityText = form.capacity.trim();
  const capacity = /^\d{1,9}$/.test(capacityText) ? Number(capacityText) : 0;
  const price = parsePrice(form.price.trim()) ?? 0;
  if (!name || name.length > 200) return { error: "Informe o nome do evento (até 200 caracteres)" };
  if (!startsAt) return { error: "Informe uma data e hora de início válidas" };
  if (!venue || venue.length > 200) return { error: "Informe o local (até 200 caracteres)" };
  if (capacity < 1 || capacity > MAX_CAPACITY) {
    return { error: "A lotação precisa ser um número inteiro de 1 a 1.000.000" };
  }
  if (price < 1 || price > MAX_PRICE_CENTS) {
    return { error: "O preço precisa ser maior que zero e de até R$ 999.999,99" };
  }
  return { name, startsAt, venue, capacity, price };
}

export async function createEvent(
  organizerId: string,
  form: EventForm,
): Promise<{ id: string } | { error: string }> {
  const data = parseForm(form);
  if ("error" in data) return data;
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO events (id, organizer_id, name, starts_at, venue, capacity, price_cents)
     SELECT $1, $2, $3, $4, $5, $6, $7 WHERE $4::timestamptz > now()
     RETURNING id`,
    [newId("evt"), organizerId, data.name, data.startsAt, data.venue, data.capacity, data.price],
  );
  return rows[0] ?? { error: PAST_DATE };
}

/** Trava o evento até o fim da transação. Toda operação que muda ingresso passa por aqui antes. */
export async function lockEvent(tx: Tx, id: string): Promise<Event | null> {
  const { rows } = await tx.query<Event>("SELECT * FROM events WHERE id = $1 FOR UPDATE", [id]);
  return rows[0] ?? null;
}

export async function findOwnedEvent(id: string, organizerId: string): Promise<Event | null> {
  const { rows } = await pool.query<Event>(
    "SELECT * FROM events WHERE id = $1 AND organizer_id = $2",
    [id, organizerId],
  );
  return rows[0] ?? null;
}

export async function listOwnedEvents(organizerId: string): Promise<Event[]> {
  const { rows } = await pool.query<Event>(
    "SELECT * FROM events WHERE organizer_id = $1 ORDER BY starts_at, id",
    [organizerId],
  );
  return rows;
}

export async function listOnSale(): Promise<Event[]> {
  const { rows } = await pool.query<Event>(
    "SELECT * FROM events WHERE status = 'published' ORDER BY starts_at, id",
  );
  return rows;
}

export async function findOnSale(id: string): Promise<Event | null> {
  const { rows } = await pool.query<Event>(
    "SELECT * FROM events WHERE id = $1 AND status = 'published'",
    [id],
  );
  return rows[0] ?? null;
}

/** Edita um evento que já se sabe ser do organizador. Devolve a mensagem de erro, se houver. */
export async function editEvent(id: string, form: EventForm): Promise<string | undefined> {
  const data = parseForm(form);
  if ("error" in data) return data.error;
  try {
    return await transaction(async (tx) => {
      const event = await lockEvent(tx, id);
      if (event?.status === "cancelled") return "Evento cancelado não pode ser editado";
      const { rowCount } = await tx.query(
        `UPDATE events SET name = $2, starts_at = $3, venue = $4, capacity = $5, price_cents = $6
          WHERE id = $1 AND $3::timestamptz > now()`,
        [id, data.name, data.startsAt, data.venue, data.capacity, data.price],
      );
      return rowCount === 0 ? PAST_DATE : undefined;
    });
  } catch (error) {
    if (violates(error, "events_occupied_within_capacity")) {
      return "A lotação não pode ficar menor que as vagas ocupadas";
    }
    throw error;
  }
}

export async function publishEvent(id: string): Promise<string | undefined> {
  return transaction(async (tx) => {
    const event = await lockEvent(tx, id);
    if (event?.status === "cancelled") return "Evento cancelado não pode ser publicado";
    await tx.query("UPDATE events SET status = 'published' WHERE id = $1", [id]);
    return undefined;
  });
}
