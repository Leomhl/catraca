import express, { type ErrorRequestHandler, type Express } from "express";
import { accountRoutes } from "./accounts/routes.ts";
import { pool } from "./db.ts";
import { html } from "./http/html.ts";
import { page } from "./http/layout.ts";
import { currentUser, loadUser, requireRole } from "./http/session.ts";

const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  // Erros do Express e do leitor de corpo trazem o status 4xx adequado.
  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error(error);
  const title = status === 500 ? "Erro interno" : "Requisição inválida";
  res.status(status).send(page(title, currentUser(res), html`<p>Tente de novo.</p>`));
};

export function createApp(): Express {
  const app = express();
  app.disable("x-powered-by");

  app.get("/saude", async (_req, res) => {
    await pool.query("SELECT 1");
    res.send("ok");
  });

  app.use(loadUser, express.urlencoded({ extended: false }));
  app.use("/organizador", requireRole("organizer"));
  app.use(accountRoutes);

  app.get("/", (_req, res) => {
    res.send(page("Vitrine", currentUser(res), html`<p>Nenhum evento à venda.</p>`));
  });
  app.get("/organizador", (_req, res) => {
    res.send(page("Meus eventos", currentUser(res), html`<p>Nenhum evento.</p>`));
  });

  app.use((_req, res) => {
    const body = html`<p>O endereço não existe ou você não tem acesso a ele.</p>`;
    res.status(404).send(page("Página não encontrada", currentUser(res), body));
  });
  app.use(handleError);
  return app;
}
