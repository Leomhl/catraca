#!/usr/bin/env bash
# Derruba tudo que o up.sh iniciou. Os dados ficam no volume; use --volumes para apagá-los.
set -euo pipefail
cd "$(dirname "$0")/.."

case "${1:-}" in
  "") docker compose down --remove-orphans ;;
  --volumes) docker compose down --remove-orphans --volumes ;;
  *) echo "Uso: ./scripts/down.sh [--volumes]" >&2; exit 2 ;;
esac
echo "Catraca encerrada."
