#!/bin/sh
# Antes de editar: bloqueia mudanças em migrações que já foram commitadas.
# Saída 2 cancela a edição e devolve a mensagem para o Claude.

. "$CLAUDE_PROJECT_DIR/.claude/hooks/_comum.sh"

arquivo=$(caminho_editado)
[ -n "$arquivo" ] || exit 0
rel=$(relativo "$arquivo")

case "$rel" in
  db/migrations/*.sql)
    if git -C "$CLAUDE_PROJECT_DIR" cat-file -e "HEAD:$rel" 2>/dev/null; then
      echo "A migração $rel já foi commitada e não pode mudar." >&2
      echo "Crie uma nova migração em db/migrations com o próximo número." >&2
      exit 2
    fi
    ;;
esac

exit 0
