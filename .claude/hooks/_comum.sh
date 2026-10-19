#!/bin/sh
# Funções compartilhadas pelos hooks do Claude Code.

# Lê o JSON do evento (stdin) e devolve o caminho do arquivo editado.
caminho_editado() {
  if command -v jq >/dev/null 2>&1; then
    jq -r '.tool_input.file_path // empty'
  else
    sed -n 's/.*"file_path"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1
  fi
}

# Caminho relativo à raiz do projeto.
relativo() {
  case "$1" in
    "$CLAUDE_PROJECT_DIR"/*) printf '%s\n' "${1#"$CLAUDE_PROJECT_DIR"/}" ;;
    *) printf '%s\n' "$1" ;;
  esac
}
