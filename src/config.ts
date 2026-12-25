function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variável de ambiente ausente: ${name}`);
  return value;
}

/** Faixa "min-max" em milissegundos. */
function range(name: string, min: number, max: number): [number, number] {
  const value = process.env[name];
  if (!value) return [min, max];
  const match = /^(\d+)-(\d+)$/.exec(value);
  if (!match || Number(match[1]) > Number(match[2])) throw new Error(`${name} inválida: ${value}`);
  return [Number(match[1]), Number(match[2])];
}

export const config = {
  databaseUrl: required("DATABASE_URL"),
  port: Number(process.env.PORT || 4310),
  partnerApiKey: required("PARTNER_API_KEY"),
  // Dentro das faixas do brief (2 a 5 s e 30 a 40 s), com folga para a entrega da resposta.
  gatewayFastMs: range("GATEWAY_FAST_MS", 2_100, 4_300),
  gatewaySlowMs: range("GATEWAY_SLOW_MS", 30_500, 38_500),
};
