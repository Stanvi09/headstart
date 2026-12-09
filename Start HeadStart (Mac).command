#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Opening nodejs.org - install the LTS version, then double-click this file again."
  open https://nodejs.org; read -p "Press Enter to close"; exit 1
fi
[ -d node_modules ] || { echo "Installing HeadStart - the first run takes 1-2 minutes..."; npm install; }
echo "Starting HeadStart at http://localhost:3000 - keep this window open."
npm run dev
