import { createHash, timingSafeEqual } from "node:crypto";
import { type ErrorRequestHandler, type RequestHandler, Router } from "express";
import { config } from "../config.ts";
import { toBrasiliaIso } from "../events/format.ts";
import { availableSeats, listOnSale } from "../events/service.ts";

const sha256 = (text: string) => createHash("sha256").update(text).digest();
const expectedKey = sha256(config.partnerApiKey);

const requireKey: RequestHandler = (req, res, next) => {
  if (timingSafeEqual(sha256(req.get("X-Api-Key") ?? ""), expectedKey)) return next();
  res.status(401).json({ error: "unauthorized" });
};

const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  // Endereço com codificação quebrada, como /tickets/%E0.
  if (error instanceof URIError) return res.status(404).json({ error: "not_found" });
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

partnerRoutes.use((_req, res) => {
  res.status(404).json({ error: "not_found" });
});
partnerRoutes.use(handleError);
