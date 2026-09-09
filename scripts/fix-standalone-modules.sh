#!/usr/bin/env bash
# electron-builder's extraResources copy often skips node_modules — restore them.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/.next/standalone/node_modules"

APP_ARM="$ROOT/dist-desktop/mac-arm64/wholechain AI.app/Contents/Resources/standalone"
APP_X64="$ROOT/dist-desktop/mac/wholechain AI.app/Contents/Resources/standalone"

if [[ ! -d "$SRC" ]]; then
  echo "Missing $SRC" >&2
  exit 1
fi

copy_into() {
  local dest="$1"
  if [[ -d "$dest" ]]; then
    echo "Copying node_modules into $dest"
    rm -rf "$dest/node_modules"
    ditto "$SRC" "$dest/node_modules"
  fi
}

copy_into "$APP_ARM"
copy_into "$APP_X64"
echo "Standalone node_modules restored."
