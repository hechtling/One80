#!/usr/bin/env bash
# Alle Tests: Blender-Pipeline (pytest) + Godot-Testrunner.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
(cd "$ROOT/art" && python3 -m pytest -q "$@")
"$ROOT/tools/bin/godot" --path "$ROOT/game" --headless --import >/dev/null 2>&1 || true
"$ROOT/tools/bin/godot" --path "$ROOT/game" --headless --fixed-fps 60 -s res://tests/run_tests.gd 2>&1 | grep -E "^(PASS|FAIL|RESULT)|SCRIPT ERROR"
test "${PIPESTATUS[0]}" -eq 0
