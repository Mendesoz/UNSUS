#!/bin/sh
# Depois de editar: valida automaticamente o que foi mexido.
#   - migração ou teste do banco: roda "make db-test" num banco descartável
#   - código TypeScript: roda o lint do pacote, quando existir
# Saída 2 devolve o erro para o Claude corrigir antes de seguir.

. "$CLAUDE_PROJECT_DIR/.claude/hooks/_comum.sh"

arquivo=$(caminho_editado)
[ -n "$arquivo" ] || exit 0
rel=$(relativo "$arquivo")
cd "$CLAUDE_PROJECT_DIR" || exit 0

case "$rel" in
  db/migrations/*.sql|db/tests/*.sql|db/seed/*.sql)
    # Sem o banco no ar não há como testar; não bloqueia.
    if ! docker compose ps --status running --services 2>/dev/null | grep -qx db; then
      exit 0
    fi
    if ! saida=$(make -s db-test 2>&1); then
      echo "make db-test falhou depois da edição de $rel:" >&2
      printf '%s\n' "$saida" | tail -n 30 >&2
      exit 2
    fi
    ;;

  *.ts|*.tsx)
    # Só roda depois que o ESLint estiver instalado no projeto
    if [ -x node_modules/.bin/eslint ] && command -v pnpm >/dev/null 2>&1; then
      if ! saida=$(pnpm -s exec eslint --no-warn-ignored "$arquivo" 2>&1); then
        echo "Lint falhou em $rel:" >&2
        printf '%s\n' "$saida" | tail -n 30 >&2
        exit 2
      fi
    fi
    ;;
esac

exit 0
