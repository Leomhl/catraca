import { Router } from "express";
import { field } from "../http/form.ts";
import { html } from "../http/html.ts";
import { errorNotice, page } from "../http/layout.ts";
import { currentUser, signIn, signOut } from "../http/session.ts";
import { authenticate, registerParticipant } from "./service.ts";

export const accountRoutes = Router();

const registerForm = (values: { name: string; email: string }, error?: string) => html`
${errorNotice(error)}
<form class="stack" method="post" action="/cadastro">
<label>Nome <input name="name" value="${values.name}" required maxlength="120" autocomplete="name"></label>
<label>E-mail <input name="email" type="email" value="${values.email}" required autocomplete="email"></label>
<label>Senha <input name="password" type="password" required minlength="6" autocomplete="new-password"></label>
<button>Criar conta</button>
</form>`;

accountRoutes.get("/cadastro", (_req, res) => {
  res.send(page("Criar conta", currentUser(res), registerForm({ name: "", email: "" })));
});

accountRoutes.post("/cadastro", async (req, res) => {
  const input = {
    name: field(req, "name"),
    email: field(req, "email"),
    password: field(req, "password"),
  };
  const result = await registerParticipant(input);
  if ("error" in result) {
    const form = registerForm(input, result.error);
    res.status(422).send(page("Criar conta", currentUser(res), form));
    return;
  }
  await signIn(req, res, result.userId);
  res.redirect(303, "/");
});

const loginForm = (email: string, error?: string) => html`
${errorNotice(error)}
<form class="stack" method="post" action="/entrar">
<label>E-mail <input name="email" type="email" value="${email}" required autocomplete="email"></label>
<label>Senha <input name="password" type="password" required autocomplete="current-password"></label>
<button>Entrar</button>
</form>`;

accountRoutes.get("/entrar", (_req, res) => {
  res.send(page("Entrar", currentUser(res), loginForm("")));
});

accountRoutes.post("/entrar", async (req, res) => {
  const email = field(req, "email");
  const user = await authenticate(email, field(req, "password"));
  if (!user) {
    const form = loginForm(email, "E-mail ou senha incorretos");
    res.status(401).send(page("Entrar", currentUser(res), form));
    return;
  }
  await signIn(req, res, user.id);
  res.redirect(303, user.role === "organizer" ? "/organizador" : "/");
});

accountRoutes.post("/sair", async (req, res) => {
  await signOut(req, res);
  res.redirect(303, "/");
});
