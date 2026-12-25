#!/usr/bin/env bash
# Roda os gates: relatórios imutáveis, lint, tipos, artefatos e testes automatizados.
# Usa um projeto Compose próprio, com banco descartável, e não interfere na Catraca que estiver no ar.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== Relatórios de avaliação imutáveis"
while IFS= read -r report; do
  commits="$(git log --format=%h -- "$report" | wc -l | tr -d ' ')"
  if [[ "$commits" != 1 ]] || ! git diff --quiet HEAD -- "$report"; then
    echo "ERRO: $report foi alterado depois de commitado." >&2
    exit 1
  fi
done < <(git ls-files 'docs/features/*/evaluations/*.md')
echo "ok"

# -p explícito: COMPOSE_PROJECT_NAME no ambiente venceria o nome declarado no arquivo.
compose=(docker compose -p "${COMPOSE_PROJECT_NAME:-catraca}-gates" -f compose.gates.yaml)
cleanup() { "${compose[@]}" down --volumes --remove-orphans >/dev/null 2>&1 || true; }
trap cleanup EXIT

echo "== Lint, tipos, artefatos e testes"
"${compose[@]}" build --quiet gates
"${compose[@]}" run --rm gates
echo "GATES: ok"
