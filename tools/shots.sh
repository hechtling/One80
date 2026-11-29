#!/usr/bin/env bash
# Screenshot-Rundgang in der Cloud: tools/shots.sh <res://szene.tscn> <ausgabeordner> [res://layout.json]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$(mkdir -p "$2" && cd "$2" && pwd)"
"$ROOT/tools/bin/godot" --path "$ROOT/game" --headless --import >/dev/null 2>&1 || true
xvfb-run -a -s "-screen 0 1920x1080x24" "$ROOT/tools/bin/godot" --path "$ROOT/game" --resolution 1920x1080 \
  -s res://scripts/shot_tour.gd -- "$1" "$OUT" "${3:-res://data/probe_layout.json}" 2>&1 | grep -E "SHOT|SCRIPT ERROR|^ERROR" | grep -v ALSA || true
