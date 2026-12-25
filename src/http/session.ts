import type { NextFunction, Request, RequestHandler, Response } from "express";
import {
  closeSession,
  openSession,
  type Role,
  SESSION_DAYS,
  type User,
  userBySession,
} from "../accounts/service.ts";
import { html } from "./html.ts";
import { page } from "./layout.ts";

const COOKIE = "catraca_session";

function sessionToken(req: Request): string | undefined {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [name, value] = part.trim().split("=");
    if (name === COOKIE) return value;
  }
  return undefined;
}

export async function loadUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = sessionToken(req);
  res.locals.user = token ? await userBySession(token) : null;
  next();
}

export function currentUser(res: Response): User | null {
  return res.locals.user ?? null;
}

/** Usuário logado, em rota já protegida por requireRole. */
export function signedUser(res: Response): User {
  const user = currentUser(res);
  if (!user) throw new Error("rota sem requireRole");
  return user;
}

export async function signIn(req: Request, res: Response, userId: string): Promise<void> {
  const previous = sessionToken(req);
  if (previous) await closeSession(previous);
  res.cookie(COOKIE, await openSession(userId), {
    httpOnly: true,
    sameSite: "lax",
    maxAge: SESSION_DAYS * 86_400_000,
  });
}

export async function signOut(req: Request, res: Response): Promise<void> {
  const token = sessionToken(req);
  if (token) await closeSession(token);
  res.clearCookie(COOKIE);
}

export function requireRole(role: Role): RequestHandler {
  return (_req, res, next) => {
    const user = currentUser(res);
    if (!user) return res.redirect(303, "/entrar");
    if (user.role !== role) {
      const message = html`<p>Sua conta não tem acesso a esta página.</p>`;
      return res.status(403).send(page("Acesso negado", user, message));
    }
    next();
  };
}
