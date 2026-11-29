#!/usr/bin/env bash
# Richtet die Werkzeugkette ein (idempotent): Blender als Python-Modul, Godot 4.5.1, Mesa-Vulkan, Schrift Oswald.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
GV=4.5.1
BIN="$ROOT/tools/bin"; mkdir -p "$BIN"
python3 -m pip install -q bpy pytest pillow
if ! command -v vulkaninfo >/dev/null && [ ! -f /usr/share/vulkan/icd.d/lvp_icd.json ]; then
  (apt-get install -y -q mesa-vulkan-drivers || (apt-get update -q && apt-get install -y -q mesa-vulkan-drivers)) >/dev/null
fi
command -v xvfb-run >/dev/null || apt-get install -y -q xvfb >/dev/null
if [ ! -x "$BIN/godot" ]; then
  curl -sSL -o /tmp/godot.zip "https://github.com/godotengine/godot/releases/download/${GV}-stable/Godot_v${GV}-stable_linux.x86_64.zip"
  unzip -oq /tmp/godot.zip -d "$BIN" && mv "$BIN/Godot_v${GV}-stable_linux.x86_64" "$BIN/godot" && rm /tmp/godot.zip
fi
TPL="$HOME/.local/share/godot/export_templates/${GV}.stable"
if [ ! -f "$TPL/windows_release_x86_64.exe" ]; then
  mkdir -p "$TPL"
  curl -sSL -o /tmp/tpl.tpz "https://github.com/godotengine/godot/releases/download/${GV}-stable/Godot_v${GV}-stable_export_templates.tpz"
  unzip -oq /tmp/tpl.tpz -d /tmp/tpl && mv /tmp/tpl/templates/* "$TPL/" && rm -rf /tmp/tpl /tmp/tpl.tpz
fi
FONT="$ROOT/art/fonts/Oswald.ttf"
if [ ! -f "$FONT" ]; then
  curl -sSL -o "$FONT" "https://raw.githubusercontent.com/google/fonts/main/ofl/oswald/Oswald%5Bwght%5D.ttf"
  curl -sSL -o "$ROOT/art/fonts/OFL.txt" "https://raw.githubusercontent.com/google/fonts/main/ofl/oswald/OFL.txt"
fi
echo "setup ok: $("$BIN/godot" --version)"
