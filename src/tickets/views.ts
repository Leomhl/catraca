import { randomUUID } from "node:crypto";
import type { User } from "../accounts/service.ts";
import { formatDateTime, formatPrice } from "../events/format.ts";
import { availableSeats, type Event } from "../events/service.ts";
import { type Html, html } from "../http/html.ts";
import { errorNotice } from "../http/layout.ts";
import { type OwnedTicket, STATUS_LABEL } from "./service.ts";

export const SOLD_OUT = "Ingressos esgotados";

function purchaseArea(event: Event, user: User | null, error?: string): Html {
  if (error === SOLD_OUT || availableSeats(event) === 0) return errorNotice(SOLD_OUT) as Html;
  if (!user)
    return html`<p><a href="/entrar">Entre</a> ou <a href="/cadastro">crie uma conta</a> para comprar.</p>`;
  if (user.role !== "participant")
    return html`<p>A compra é feita com uma conta de participante.</p>`;
  return html`
${errorNotice(error)}
<form class="stack" method="post" action="/eventos/${event.id}/comprar">
<input type="hidden" name="requestId" value="${randomUUID()}">
<label>Número do cartão (16 dígitos)
<input name="cardNumber" inputmode="numeric" autocomplete="off" required></label>
<button>Comprar</button>
</form>`;
}

export function eventView(event: Event, user: User | null, error?: string): Html {
  return html`
<p>${formatDateTime(event.starts_at)} | ${event.venue} | ${formatPrice(event.price_cents)}</p>
<p>Vagas disponíveis: ${availableSeats(event)}</p>
${purchaseArea(event, user, error)}`;
}

export function ticketsView(tickets: OwnedTicket[], repeated: boolean): Html {
  return html`
${repeated && html`<p class="notice">Este envio já tinha virado um ingresso; nada foi cobrado de novo. Para comprar outro, abra a página do evento.</p>`}
${
  tickets.length === 0
    ? html`<p>Você ainda não comprou ingressos.</p>`
    : html`<table>
<tr><th>Evento</th><th>Início</th><th>Status</th><th>Código</th><th>Preço pago</th></tr>
${tickets.map(
  (ticket) => html`<tr>
<td>${ticket.event_name}</td>
<td>${formatDateTime(ticket.starts_at)}</td>
<td>${STATUS_LABEL[ticket.status]}</td>
<td><code>${ticket.code}</code></td>
<td>${formatPrice(ticket.price_cents)}</td>
</tr>`,
)}
</table>`
}`;
}
