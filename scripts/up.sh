#!/usr/bin/env bash
# Sobe a Catraca inteira (banco, migrações, seed e aplicação).
set -euo pipefail
cd "$(dirname "$0")/.."

port="${CATRACA_PORT:-4310}"

if ! docker info >/dev/null 2>&1; then
  echo "ERRO: o Docker não está respondendo. Inicie o Docker e rode de novo." >&2
  exit 1
fi

listening() { (exec 3<>"/dev/tcp/$1/$port") 2>/dev/null; }

# Em 127.0.0.1 a porta pode ser da própria Catraca: subir de novo é permitido. Em ::1 é sempre de
# outro processo, que responderia por "localhost" no lugar dela.
own_port="$(docker compose port app 4310 2>/dev/null || true)"
if listening ::1 || { [[ "$own_port" != *":$port" ]] && listening 127.0.0.1; }; then
  echo "ERRO: a porta $port já está em uso por outro processo." >&2
  echo "Libere a porta ou escolha outra: CATRACA_PORT=$((port + 1)) ./scripts/up.sh" >&2
  exit 1
fi

if ! docker compose up --detach --build --wait --remove-orphans; then
  echo "ERRO: a Catraca não subiu. Últimas linhas do log:" >&2
  docker compose logs --tail 40 >&2
  exit 1
fi

echo
echo "Catraca no ar."
echo "  WEB: http://localhost:$port"
echo "  API: http://localhost:$port"
