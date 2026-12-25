import { pool } from "../db.ts";
import type { Event } from "./service.ts";

export type Dashboard = Event & {
  confirmed: number;
  pending: number;
  check_ins: number;
  revenue_cents: number;
  refunded: number;
};

/** Evento e números de R12, contados dos próprios ingressos no mesmo instante. */
export async function loadDashboard(eventId: string): Promise<Dashboard> {
  const { rows } = await pool.query<Dashboard>(
    `SELECT e.*,
            count(*) FILTER (WHERE t.status = 'confirmed') AS confirmed,
            count(*) FILTER (WHERE t.status = 'pending') AS pending,
            count(t.checked_in_at) FILTER (WHERE t.status = 'confirmed') AS check_ins,
            coalesce(sum(t.price_cents) FILTER (WHERE t.status = 'confirmed'), 0) AS revenue_cents,
            count(*) FILTER (WHERE t.status = 'refunded') AS refunded
       FROM events e LEFT JOIN tickets t ON t.event_id = e.id
      WHERE e.id = $1 GROUP BY e.id`,
    [eventId],
  );
  return rows[0] as Dashboard;
}
