import { type Response, Router } from "express";
import { findOnSale } from "../events/service.ts";
import { field } from "../http/form.ts";
import { html } from "../http/html.ts";
import { page } from "../http/layout.ts";
import { currentUser, requireRole, signedUser } from "../http/session.ts";
import { isCardNumber } from "./gateway.ts";
import { listUserTickets, purchaseTicket } from "./service.ts";
import { eventView, SOLD_OUT, ticketsView } from "./views.ts";

export const ticketRoutes = Router();

async function sendEventPage(res: Response, id: string, status = 200, error?: string) {
  const user = currentUser(res);
  const event = await findOnSale(id);
  if (!event) {
    const body = html`<p>Este evento não está à venda.</p>`;
    res.status(404).send(page("Evento indisponível", user, body));
    return;
  }
  res.status(status).send(page(event.name, user, eventView(event, user, error)));
}

ticketRoutes.get("/eventos/:id", (req, res) => sendEventPage(res, req.params.id));

ticketRoutes.post("/eventos/:id/comprar", requireRole("participant"), async (req, res) => {
  const eventId = req.params.id as string;
  const cardNumber = field(req, "cardNumber").trim();
  if (!isCardNumber(cardNumber)) {
    return sendEventPage(res, eventId, 422, "O número do cartão precisa ter 16 dígitos");
  }
  const user = signedUser(res);
  const result = await purchaseTicket({
    eventId,
    cardNumber,
    buyerEmail: user.email,
    userId: user.id,
    requestId: field(req, "requestId").slice(0, 100) || undefined,
  });
  if ("error" in result) return sendEventPage(res, eventId, 409, SOLD_OUT);
  res.redirect(303, result.repeated ? "/meus-ingressos?repetida=1" : "/meus-ingressos");
});

ticketRoutes.get("/meus-ingressos", requireRole("participant"), async (req, res) => {
  const user = signedUser(res);
  const tickets = await listUserTickets(user.id);
  const repeated = req.query.repetida === "1";
  res.send(page("Meus ingressos", user, ticketsView(tickets, repeated)));
});
