#!/bin/bash
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo; echo "  Node.js is not installed yet. It is free."; echo "  Install it from the page that opens, then double-click start.command again."; echo
  open https://nodejs.org/en/download 2>/dev/null; read -r -p "  Press Enter to close."; exit 1
fi
node server/index.js
