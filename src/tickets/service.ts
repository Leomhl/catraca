import { pool, transaction, violates } from "../db.ts";
import { availableSeats, lockEvent } from "../events/service.ts";
import { newId, newTicketCode } from "../ids.ts";
import { simulateCharge } from "./gateway.ts";

export type TicketStatus = "pending" | "confirmed" | "declined" | "cancelled" | "refunded";

export type Ticket = {
  id: string;
  event_id: string;
  code: string;
  price_cents: number;
  status: TicketStatus;
  checked_in_at: Date | null;
};

export const STATUS_LABEL: Record<TicketStatus, string> = {
  pending: "pendente",
  confirmed: "confirmado",
  declined: "recusado",
  cancelled: "cancelado",
  refunded: "estornado",
};

export type Purchase = {
  eventId: string;
  buyerEmail: string;
  /** Já validado com isCardNumber. Decide a resposta simulada e não é gravado. */
  cardNumber: string;
  userId?: string;
  requestId?: string;
};

export type PurchaseResult =
  { ticket: Ticket; repeated: boolean } | { error: "event_not_available" | "sold_out" };

/** Única porta de compra, para todos os canais de venda. */
export async function purchaseTicket(purchase: Purchase): Promise<PurchaseResult> {
  for (;;) {
    try {
      return await tryPurchase(purchase);
    } catch (error) {
      if (violates(error, "tickets_code_unique")) continue; // sorteia outro código
      if (violates(error, "events_occupied_within_capacity")) return { error: "sold_out" };
      throw error;
    }
  }
}

function tryPurchase(purchase: Purchase): Promise<PurchaseResult> {
  const { eventId, buyerEmail, cardNumber, userId, requestId } = purchase;
  return transaction(async (tx) => {
    const event = await lockEvent(tx, eventId);

    if (userId && requestId) {
      const { rows } = await tx.query<Ticket>(
        "SELECT * FROM tickets WHERE user_id = $1 AND event_id = $2 AND request_id = $3",
        [userId, eventId, requestId],
      );
      if (rows[0]) return { ticket: rows[0], repeated: true };
    }

    if (event?.status !== "published") return { error: "event_not_available" };
    if (availableSeats(event) < 1) return { error: "sold_out" };

    const { rows } = await tx.query<Ticket>(
      `INSERT INTO tickets (id, event_id, code, user_id, buyer_email, price_cents, request_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        newId("tkt"),
        eventId,
        newTicketCode(),
        userId ?? null,
        buyerEmail,
        event.price_cents,
        requestId ?? null,
      ],
    );
    const ticket = rows[0] as Ticket;
    const charge = simulateCharge(cardNumber);
    // clock_timestamp: a espera pela trava do evento não conta no prazo do gateway.
    await tx.query(
      `INSERT INTO charges (ticket_id, outcome, respond_at)
       VALUES ($1, $2, clock_timestamp() + $3 * interval '1 millisecond')`,
      [ticket.id, charge.outcome, charge.delayMs],
    );
    return { ticket, repeated: false };
  });
}

export async function findTicket(id: string): Promise<Ticket | null> {
  const { rows } = await pool.query<Ticket>("SELECT * FROM tickets WHERE id = $1", [id]);
  return rows[0] ?? null;
}

export type OwnedTicket = Ticket & { event_name: string; starts_at: Date };

export async function listUserTickets(userId: string): Promise<OwnedTicket[]> {
  const { rows } = await pool.query<OwnedTicket>(
    `SELECT t.*, e.name AS event_name, e.starts_at
       FROM tickets t JOIN events e ON e.id = t.event_id
      WHERE t.user_id = $1 ORDER BY t.created_at DESC, t.id`,
    [userId],
  );
  return rows;
}
