#!/bin/sh
# Preparação inicial do projeto. Pode rodar de novo sem estragar nada.
set -eu

cd "$(dirname "$0")/.."

# 1. Ferramentas necessárias
for ferramenta in git docker; do
  if ! command -v "$ferramenta" >/dev/null 2>&1; then
    echo "  falta instalar: $ferramenta" >&2
    exit 1
  fi
done
docker compose version >/dev/null 2>&1 || { echo "  falta o Docker Compose v2" >&2; exit 1; }
command -v jq >/dev/null 2>&1 || echo "  recomendado: instale o jq (os hooks do Claude Code ficam mais robustos)"

# 2. .env com senhas aleatórias
if [ -f .env ]; then
  echo "  .env já existe, mantido"
else
  while IFS= read -r linha || [ -n "$linha" ]; do
    case "$linha" in
      *=__GERAR__)
        senha=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
        printf '%s=%s\n' "${linha%%=*}" "$senha" ;;
      *)
        printf '%s\n' "$linha" ;;
    esac
  done < .env.example > .env
  chmod 600 .env
  echo "  .env criado com senhas aleatórias"
fi

# 3. Hooks do git e do Claude Code
[ -d .git ] || git init -q
git config core.hooksPath .githooks
chmod +x .githooks/* .claude/hooks/*.sh db/*.sh scripts/*.sh 2>/dev/null || true
echo "  hooks do git ativados"

# 4. Dependências do código
if command -v pnpm >/dev/null 2>&1; then
  pnpm install --frozen-lockfile
  echo "  dependências instaladas"
else
  echo "  falta o pnpm (Node 22 + corepack enable; veja o LEIA-ME)" >&2
  exit 1
fi

# 5. Imagens
docker compose pull -q
echo "  pronto. Agora rode: make dev"
