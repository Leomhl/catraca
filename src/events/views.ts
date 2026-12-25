import { type Html, html } from "../http/html.ts";
import { errorNotice } from "../http/layout.ts";
import { formatDateTime, formatPrice, toInputDateTime, toInputPrice } from "./format.ts";
import { availableSeats, type Event, type EventForm } from "./service.ts";

const STATUS_LABEL = { draft: "rascunho", published: "publicado", cancelled: "cancelado" };

export const emptyForm: EventForm = { name: "", startsAt: "", venue: "", capacity: "", price: "" };

export function formOf(event: Event): EventForm {
  return {
    name: event.name,
    startsAt: toInputDateTime(event.starts_at),
    venue: event.venue,
    capacity: String(event.capacity),
    price: toInputPrice(event.price_cents),
  };
}

export function eventForm(action: string, button: string, form: EventForm, error?: string): Html {
  return html`
${errorNotice(error)}
<form class="stack" method="post" action="${action}">
<label>Nome <input name="name" value="${form.name}" required maxlength="200"></label>
<label>Data e hora de início <input name="startsAt" type="datetime-local" value="${form.startsAt}" required></label>
<label>Local <input name="venue" value="${form.venue}" required maxlength="200"></label>
<label>Lotação <input name="capacity" type="number" min="1" step="1" value="${form.capacity}" required></label>
<label>Preço (R$) <input name="price" inputmode="decimal" value="${form.price}" placeholder="100,00" required></label>
<button>${button}</button>
</form>`;
}

export function showcaseView(events: Event[]): Html {
  if (events.length === 0) return html`<p>Nenhum evento à venda.</p>`;
  return html`${events.map(
    (event) => html`
<article>
<h2><a href="/eventos/${event.id}">${event.name}</a></h2>
<p>${formatDateTime(event.starts_at)} | ${event.venue} | ${formatPrice(event.price_cents)}</p>
${
  availableSeats(event) === 0
    ? html`<p><strong>Ingressos esgotados</strong></p>`
    : html`<p>Vagas disponíveis: ${availableSeats(event)} | <a href="/eventos/${event.id}">Comprar</a></p>`
}
</article>`,
  )}`;
}

export function ownedEventsView(events: Event[]): Html {
  return html`
<p><a href="/organizador/eventos/novo">Criar evento</a></p>
${
  events.length === 0
    ? html`<p>Nenhum evento.</p>`
    : html`<table>
<tr><th>Evento</th><th>Início</th><th>Situação</th></tr>
${events.map(
  (event) => html`<tr>
<td><a href="/organizador/eventos/${event.id}">${event.name}</a></td>
<td>${formatDateTime(event.starts_at)}</td>
<td>${STATUS_LABEL[event.status]}</td>
</tr>`,
)}
</table>`
}`;
}

export type ManageState = { form?: EventForm; error?: string };

export function manageView(event: Event, state: ManageState): Html {
  const path = `/organizador/eventos/${event.id}`;
  const summary = html`
<p>Situação: <strong>${STATUS_LABEL[event.status]}</strong></p>
<p>${formatDateTime(event.starts_at)} | ${event.venue} | lotação ${event.capacity} | ${formatPrice(event.price_cents)}</p>`;
  if (event.status === "cancelled") {
    return html`${errorNotice(state.error)}<p class="notice">Evento cancelado</p>${summary}`;
  }
  return html`${summary}
${event.status === "draft" && html`<form method="post" action="${path}/publicar"><button>Publicar</button></form>`}
<h2>Editar</h2>
${eventForm(`${path}/editar`, "Salvar", state.form ?? formOf(event), state.error)}
${
  event.status === "published" &&
  html`<h2>Cancelar</h2>
<p>O cancelamento não tem volta: o evento sai de venda, os ingressos confirmados são estornados e os pendentes, cancelados.</p>
<form method="post" action="${path}/cancelar"><button>Cancelar evento</button></form>`
}`;
}
