#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"

echo "=== Installing Python dependencies ==="
cd "$BACKEND"
pip install -q -r requirements.txt

echo "=== Installing frontend dependencies ==="
cd "$FRONTEND"
npm install --silent

echo "=== Building frontend ==="
npm run build

echo "=== Starting server on http://localhost:8000 ==="
cd "$BACKEND"
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
