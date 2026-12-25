import { createHash, timingSafeEqual } from "node:crypto";
import express, { type ErrorRequestHandler, type RequestHandler, Router } from "express";
import { isEmail } from "../accounts/service.ts";
import { config } from "../config.ts";
import { toBrasiliaIso } from "../events/format.ts";
import { availableSeats, listOnSale } from "../events/service.ts";
import { isCardNumber } from "../tickets/gateway.ts";
import { findTicket, purchaseTicket } from "../tickets/service.ts";

const sha256 = (text: string) => createHash("sha256").update(text).digest();
const expectedKey = sha256(config.partnerApiKey);

const requireKey: RequestHandler = (req, res, next) => {
  if (timingSafeEqual(sha256(req.get("X-Api-Key") ?? ""), expectedKey)) return next();
  res.status(401).json({ error: "unauthorized" });
};

const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  // Endereço com codificação quebrada, como /tickets/%E0.
  if (error instanceof URIError) return res.status(404).json({ error: "not_found" });
  // Erros do leitor de corpo: JSON quebrado, grande demais, codificação desconhecida.
  if (error.status >= 400 && error.status < 500) {
    return res.status(422).json({ error: "invalid_request" });
  }
  console.error(error);
  res.status(500).json({ error: "internal_error" });
};

export const partnerRoutes = Router();

// Antes de tudo, inclusive da leitura do corpo.
partnerRoutes.use(requireKey);

partnerRoutes.get("/events", async (_req, res) => {
  const events = await listOnSale();
  res.json(
    events.map((event) => ({
      id: event.id,
      name: event.name,
      startsAt: toBrasiliaIso(event.starts_at),
      priceCents: event.price_cents,
      availableSeats: availableSeats(event),
    })),
  );
});

partnerRoutes.post("/events/:id/purchases", express.json(), async (req, res) => {
  // Sem Content-Type JSON o corpo não é lido e req.body fica indefinido.
  const { buyerEmail, cardNumber }: Record<string, unknown> = req.body ?? {};
  if (
    typeof buyerEmail !== "string" ||
    typeof cardNumber !== "string" ||
    !isEmail(buyerEmail) ||
    !isCardNumber(cardNumber)
  ) {
    return res.status(422).json({ error: "invalid_request" });
  }
  const eventId = req.params.id as string;
  const result = await purchaseTicket({ eventId, buyerEmail, cardNumber });
  if ("error" in result) {
    return res.status(result.error === "sold_out" ? 409 : 404).json({ error: result.error });
  }
  const { id, code, status } = result.ticket;
  res.status(202).json({ ticketId: id, code, status });
});

partnerRoutes.get("/tickets/:id", async (req, res) => {
  const ticket = await findTicket(req.params.id);
  if (!ticket) return res.status(404).json({ error: "ticket_not_found" });
  res.json({
    ticketId: ticket.id,
    code: ticket.code,
    eventId: ticket.event_id,
    status: ticket.status,
    checkedIn: ticket.checked_in_at !== null,
  });
});

partnerRoutes.use((_req, res) => {
  res.status(404).json({ error: "not_found" });
});
partnerRoutes.use(handleError);
