import type { Request } from "express";

/** Campo de texto do formulário; ausente ou repetido vira texto vazio. */
export function field(req: Request, name: string): string {
  const value: unknown = req.body?.[name];
  return typeof value === "string" ? value.replaceAll("\0", "") : "";
}
