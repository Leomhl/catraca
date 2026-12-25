import type { User } from "../accounts/service.ts";
import { type Html, html } from "./html.ts";

const STYLE = html`
  body { font: 16px/1.5 system-ui, sans-serif; max-width: 56rem; margin: 0 auto; padding: 1rem; }
  nav, .row { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; }
  nav { border-bottom: 1px solid #ccc; padding-bottom: .75rem; }
  form.stack { display: grid; gap: .75rem; max-width: 24rem; }
  label { display: grid; }
  input, button { font: inherit; padding: .4rem .6rem; }
  table { border-collapse: collapse; } th, td { border: 1px solid #ccc; padding: .4rem .7rem; text-align: left; }
  dl { display: grid; grid-template-columns: max-content auto; gap: .25rem 1rem; } dd { margin: 0; font-weight: 600; }
  .notice { border-left: 4px solid #555; background: #f2f2f2; padding: .5rem .75rem; }
  .error { border-color: #b00020; }
`;

export function page(title: string, user: User | null, body: Html): string {
  const account = user
    ? html`<span>${user.name}</span>
        <form method="post" action="/sair"><button>Sair</button></form>`
    : html`<a href="/entrar">Entrar</a> <a href="/cadastro">Criar conta</a>`;
  return html`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Catraca</title>
<style>${STYLE}</style>
</head>
<body>
<nav>
<a href="/">Vitrine</a>
${user?.role === "organizer" && html`<a href="/organizador">Área do organizador</a>`}
${user?.role === "participant" && html`<a href="/meus-ingressos">Meus ingressos</a>`}
${account}
</nav>
<main>
<h1>${title}</h1>
${body}
</main>
</body>
</html>`.toString();
}

export function errorNotice(message: string | undefined): Html | false {
  return message !== undefined && html`<p class="notice error" role="alert">${message}</p>`;
}
