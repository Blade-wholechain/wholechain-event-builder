#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC_ARM="$ROOT/dist-desktop/mac-arm64/wholechain AI.app"
SRC_X64="$ROOT/dist-desktop/mac/wholechain AI.app"
DEST="/Applications/wholechain AI.app"

if [[ -d "$SRC_ARM" ]]; then
  SRC="$SRC_ARM"
elif [[ -d "$SRC_X64" ]]; then
  SRC="$SRC_X64"
else
  echo "No built app found. Run npm run desktop:build first." >&2
  exit 1
fi

rm -rf "$DEST"
ditto "$SRC" "$DEST"
echo "Installed to $DEST"
open -R "$DEST"
