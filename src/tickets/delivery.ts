import { setTimeout as sleep } from "node:timers/promises";
import { pool, transaction } from "../db.ts";
import { lockEvent } from "../events/service.ts";

const POLL_MS = 200;

/** Aplica as respostas do gateway que já venceram. Resposta para ingresso não pendente é ignorada. */
async function deliverDue(): Promise<void> {
  const { rows } = await pool.query<{ event_id: string }>(
    `SELECT DISTINCT t.event_id FROM charges c JOIN tickets t ON t.id = c.ticket_id
      WHERE c.delivered_at IS NULL AND c.respond_at <= now()`,
  );
  for (const { event_id } of rows) {
    await transaction(async (tx) => {
      await lockEvent(tx, event_id);
      await tx.query(
        `WITH due AS (
           UPDATE charges c SET delivered_at = now() FROM tickets t
            WHERE t.id = c.ticket_id AND t.event_id = $1
              AND c.delivered_at IS NULL AND c.respond_at <= now()
           RETURNING c.ticket_id, c.outcome)
         UPDATE tickets SET status = due.outcome FROM due
          WHERE id = due.ticket_id AND status = 'pending'`,
        [event_id],
      );
    }).catch((error) => console.error(`resposta do gateway, evento ${event_id}:`, error));
  }
}

/** Inicia o laço de entrega e devolve a função que o encerra. */
export function startGatewayDelivery(): () => Promise<void> {
  let running = true;
  const loop = (async () => {
    while (running) {
      await deliverDue().catch((error) => console.error("entrega do gateway:", error));
      await sleep(POLL_MS);
    }
  })();
  return () => {
    running = false;
    return loop;
  };
}
