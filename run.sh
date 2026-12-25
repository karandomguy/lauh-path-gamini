#!/bin/bash
# Sets everything up the first time, then starts the server and opens the page.
set -e
cd "$(dirname "$0")"

py=""
for p in python3.13 python3.12 python3.11 python3.10 python3; do
  if command -v $p >/dev/null && $p -c 'import sys; sys.exit(sys.version_info < (3, 10))'; then py=$p; break; fi
done
[ -n "$py" ] || { echo "This needs Python 3.10 or newer. Install it from python.org and run this again."; exit 1; }

[ -d .venv ] || $py -m venv .venv
.venv/bin/python -m pip install -q --disable-pip-version-check -r requirements.txt

if ! grep -q '^SARVAM_API_KEY=..*' .env 2>/dev/null; then
  echo "Paste your Sarvam API key and press Enter. It stays in .env on this computer and is never committed."
  read -rs key; echo
  printf 'SARVAM_API_KEY=%s\n' "$key" > .env
  chmod 600 .env
fi

export KEEP_DIARY=yes # notes about each ride in recordings/diary.jsonl, text only
port="${PORT:-8000}"
page="http://localhost:$port"
if curl -s -o /dev/null "$page"; then
  echo "Something already runs on port $port. Stop it with Ctrl+C in its own window and try again, or use another port: PORT=8001 bash run.sh"
  exit 1
fi
(sleep 2; open -a "Google Chrome" "$page" 2>/dev/null || open "$page" 2>/dev/null || echo "Open $page in Chrome") &
exec .venv/bin/python -m uvicorn server.main:app --host 127.0.0.1 --port "$port" --reload --reload-dir server
