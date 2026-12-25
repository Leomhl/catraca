import { type Request, type Response, Router } from "express";
import { checkIn } from "../checkin/service.ts";
import { field } from "../http/form.ts";
import { page } from "../http/layout.ts";
import { currentUser, signedUser } from "../http/session.ts";
import { cancelEvent } from "./cancellation.ts";
import { loadDashboard } from "./dashboard.ts";
import {
  createEvent,
  type Event,
  type EventForm,
  editEvent,
  findOwnedEvent,
  listOnSale,
  listOwnedEvents,
  publishEvent,
} from "./service.ts";
import {
  emptyForm,
  eventForm,
  type ManageState,
  manageView,
  ownedEventsView,
  showcaseView,
} from "./views.ts";

export const showcaseRoutes = Router();

showcaseRoutes.get("/", async (_req, res) => {
  res.send(page("Vitrine", currentUser(res), showcaseView(await listOnSale())));
});

/** Montado sob /organizador, já protegido por requireRole. */
export const organizerRoutes = Router();

const readForm = (req: Request): EventForm => ({
  name: field(req, "name"),
  startsAt: field(req, "startsAt"),
  venue: field(req, "venue"),
  capacity: field(req, "capacity"),
  price: field(req, "price"),
});

function sendCreateForm(res: Response, form: EventForm, error?: string): void {
  const body = eventForm("/organizador/eventos", "Criar evento", form, error);
  res.status(error ? 422 : 200).send(page("Criar evento", signedUser(res), body));
}

organizerRoutes.get("/", async (_req, res) => {
  const user = signedUser(res);
  res.send(page("Meus eventos", user, ownedEventsView(await listOwnedEvents(user.id))));
});

organizerRoutes.get("/eventos/novo", (_req, res) => sendCreateForm(res, emptyForm));

organizerRoutes.post("/eventos", async (req, res) => {
  const form = readForm(req);
  const result = await createEvent(signedUser(res).id, form);
  if ("error" in result) return sendCreateForm(res, form, result.error);
  res.redirect(303, `/organizador/eventos/${result.id}`);
});

// R13: evento alheio e inexistente caem no mesmo 404, antes de qualquer rota de gestão.
organizerRoutes.use("/eventos/:id", async (req, res, next) => {
  const event = await findOwnedEvent(req.params.id, signedUser(res).id);
  if (!event) return next("router");
  res.locals.event = event;
  next();
});

const managedEvent = (res: Response): Event => res.locals.event;

async function sendManagePage(res: Response, state: ManageState = {}): Promise<void> {
  // Relê o evento: a operação que acabou de rodar, ou outra simultânea, pode tê-lo mudado.
  const event = await loadDashboard(managedEvent(res).id);
  const body = page(event.name, signedUser(res), manageView(event, state));
  res.status(state.error ? 422 : 200).send(body);
}

const managePath = (res: Response) => `/organizador/eventos/${managedEvent(res).id}`;

organizerRoutes.get("/eventos/:id", (_req, res) => sendManagePage(res));

organizerRoutes.post("/eventos/:id/editar", async (req, res) => {
  const form = readForm(req);
  const error = await editEvent(managedEvent(res).id, form);
  if (error) return sendManagePage(res, { form, error });
  res.redirect(303, managePath(res));
});

organizerRoutes.post("/eventos/:id/publicar", async (_req, res) => {
  const error = await publishEvent(managedEvent(res).id);
  if (error) return sendManagePage(res, { error });
  res.redirect(303, managePath(res));
});

organizerRoutes.post("/eventos/:id/cancelar", async (_req, res) => {
  const error = await cancelEvent(managedEvent(res).id);
  if (error) return sendManagePage(res, { error });
  res.redirect(303, managePath(res));
});

organizerRoutes.post("/eventos/:id/checkin", async (req, res) => {
  const result = await checkIn(managedEvent(res).id, field(req, "code"));
  await sendManagePage(res, { checkIn: result });
});
