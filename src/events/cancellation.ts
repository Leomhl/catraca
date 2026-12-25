import { transaction } from "../db.ts";
import { lockEvent } from "./service.ts";

/**
 * Cancela um evento publicado e, na mesma transação, estorna os confirmados e cancela os pendentes.
 * Cancelar de novo não tem efeito. Devolve a mensagem de erro, se houver.
 */
export async function cancelEvent(id: string): Promise<string | undefined> {
  return transaction(async (tx) => {
    const event = await lockEvent(tx, id);
    if (event?.status === "cancelled") return undefined;
    if (event?.status !== "published") return "Só um evento publicado pode ser cancelado";
    await tx.query("UPDATE events SET status = 'cancelled' WHERE id = $1", [id]);
    await tx.query(
      `UPDATE tickets SET status = CASE status WHEN 'confirmed' THEN 'refunded' ELSE 'cancelled' END
        WHERE event_id = $1 AND status IN ('confirmed', 'pending')`,
      [id],
    );
    return undefined;
  });
}
