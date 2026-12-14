#!/bin/bash
# Double-click on a Mac to start Reel Studio. It installs what's missing the first time,
# starts the app and opens it in your browser. Close this window to stop it.
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Get the LTS version from https://nodejs.org, then double-click this again."
  read -r -p "Press Enter to close." ; exit 1
fi
# the placeholder password from older versions shows a login box: clear it
[ -f .env ] && sed -i.bak 's/^STUDIO_PASSWORD=change-me$/STUDIO_PASSWORD=/' .env
[ -f .env ] || { cp .env.example .env; echo "Created .env: add ANTHROPIC_API_KEY and ELEVENLABS_API_KEY there for AI scripts + your voice."; }
if [ ! -d node_modules ]; then
  echo "First run: installing (a few minutes)..."
  npm install && npm run setup || { read -r -p "Install failed. Press Enter to close."; exit 1; }
fi
PORT=$(grep -E '^PORT=' .env | cut -d= -f2); PORT=${PORT:-3000}
(for i in $(seq 1 60); do curl -s "http://localhost:$PORT/health" >/dev/null && break; sleep 1; done; open "http://localhost:$PORT/reels") &
npm start
