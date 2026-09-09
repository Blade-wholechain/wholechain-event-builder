#!/usr/bin/env bash
# Copy Next.js standalone output + static assets into a folder electron-builder can ship.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STANDALONE="$ROOT/.next/standalone"
STATIC_SRC="$ROOT/.next/static"
PUBLIC_SRC="$ROOT/public"

if [[ ! -f "$STANDALONE/server.js" ]]; then
  echo "Missing $STANDALONE/server.js — run next build first." >&2
  exit 1
fi

mkdir -p "$STANDALONE/.next"
rm -rf "$STANDALONE/.next/static"
cp -R "$STATIC_SRC" "$STANDALONE/.next/static"

if [[ -d "$PUBLIC_SRC" ]]; then
  # Merge public assets next to server.js (Next standalone expects them at cwd)
  cp -R "$PUBLIC_SRC"/. "$STANDALONE"/
fi

# Ensure desktop icon travels with resources
mkdir -p "$ROOT/build"
if [[ -f "$ROOT/build/icon.png" ]]; then
  mkdir -p "$STANDALONE/build"
  cp "$ROOT/build/icon.png" "$STANDALONE/build/icon.png"
  [[ -f "$ROOT/build/icon.icns" ]] && cp "$ROOT/build/icon.icns" "$STANDALONE/build/icon.icns"
fi

echo "Standalone app prepared at $STANDALONE"
