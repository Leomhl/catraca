import { transaction } from "../db.ts";
import { lockEvent } from "../events/service.ts";
import type { Ticket } from "../tickets/service.ts";

export type CheckInResult =
  | "Ingresso inválido para este evento"
  | "Evento cancelado"
  | "Ingresso não confirmado"
  | "Ingresso já utilizado"
  | "Entrada liberada";

/** Aplica a primeira situação verdadeira da lista de R10, na ordem. */
export async function checkIn(eventId: string, typedCode: string): Promise<CheckInResult> {
  const code = typedCode.trim().toUpperCase();
  return transaction(async (tx) => {
    // A trava do evento ordena este check-in em relação a outros e ao cancelamento.
    const event = await lockEvent(tx, eventId);
    const { rows } = await tx.query<Ticket>(
      "SELECT * FROM tickets WHERE code = $1 AND event_id = $2",
      [code, eventId],
    );
    const ticket = rows[0];
    if (!ticket) return "Ingresso inválido para este evento";
    if (event?.status === "cancelled") return "Evento cancelado";
    if (ticket.status !== "confirmed") return "Ingresso não confirmado";
    if (ticket.checked_in_at) return "Ingresso já utilizado";
    await tx.query("UPDATE tickets SET checked_in_at = now() WHERE id = $1", [ticket.id]);
    return "Entrada liberada";
  });
}
