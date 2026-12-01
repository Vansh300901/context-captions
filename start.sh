#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"

if [ ! -d "$BACKEND_DIR/.venv" ]; then
  echo "Backend .venv missing. Run: cd $BACKEND_DIR && uv venv --python 3.11 && uv pip install -e '.[dev]'"
  exit 1
fi

if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
  echo "Frontend node_modules missing. Run: cd $FRONTEND_DIR && npm install"
  exit 1
fi

cleanup() {
  echo ""
  echo "Shutting down ContextCaptions..."
  kill "${BACKEND_PID:-0}" "${FRONTEND_PID:-0}" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "Starting ContextCaptions backend on http://127.0.0.1:8000 ..."
(
  cd "$BACKEND_DIR"
  HF_HUB_DISABLE_XET="${HF_HUB_DISABLE_XET:-1}" .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
) &
BACKEND_PID=$!

echo "Starting ContextCaptions frontend on http://localhost:5173 ..."
(
  cd "$FRONTEND_DIR"
  npm run dev -- --port 5173
) &
FRONTEND_PID=$!

echo ""
echo "ContextCaptions is starting up:"
echo "  UI:      http://localhost:5173"
echo "  Health:  http://127.0.0.1:8000/health"
echo "Press Ctrl+C to stop both servers."

wait
