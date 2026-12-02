# Headshop-Tycoon – Spickzettel für Claude

Stylized Ego-3D-Tycoon: vom Kofferraum-Verkauf (Papers, Filter, Feuerzeuge, Grinder) hoch bis zum Laborbedarf. Godot 4.5.1, später Steam (5–10 €). Kein „AI slop“, keine KI-Bilder/-Modelle im Spiel.
Konzept: `docs/superpowers/specs/2026-11-29-headshop-tycoon-design.md` – **nur gezielt lesen** (grep nach Abschnitt), nie komplett.

## Arbeitsweise (WICHTIG: Tokens sparen)
- User baut nicht selbst, spielt nur Windows-Builds am PC und schaut Bilder am Tablet. Er spricht Deutsch.
- Kurz antworten: was gemacht + Link. Keine langen Berichte, keine Specs/Pläne ohne Nachfrage.
- Dateien nur ausschnittweise lesen (grep/sed -n), große Ausgaben mit `tail`/`grep` filtern.
- Pro Änderung höchstens 1–2 Screenshots ansehen/schicken.
- Keine Superpowers-Skills, keine Subagents.
- Branch: `claude/superpowers-headshop-tycoon-1ywq1x`. Nicht nach main mergen, kein PR ohne Auftrag.

## Stand
- Grafik-Probe (02.12.2026) als gut bewertet. Nächster Schritt laut Fahrplan: **Inhaltskatalog** für Abschnitt 1 (Kofferraum → Kiosk): Produkte, Skills, Zahlen; Claude schlägt vor, User streicht/ergänzt. Danach Balancing-Modell, dann spielbarer Kern.
- Bekannte Grafik-Schwächen (später): Karre kastig, Kofferraum leer, Pfützen schwach, OPEN-Schild, Filterseiten gestreift, Grinder-Aufkleber.

## Aufbau
- `tools/setup.sh` – einmal pro neuem Container (bpy, Pillow, Godot nach `tools/bin/`, Vulkan-Treiber, Font).
- `art/` – Blender-Python-Pipeline: `pipeline/` (palette, geo, wear, bake), `labels/make_labels.py`, `models/*.py`, `build_all.py --only goods|car|stand|lot|<name>` → `.glb` in `game/assets/`.
- `game/` – Godot-Projekt. Szene `scenes/probe.tscn`, Aufbau in `scripts/probe.gd` + `probe_builder.gd`, Layout in `data/probe_layout.json`. Zahlen gehören in Datendateien, nicht in Code.
- Koordinaten Blender (x,y,z) → Godot (x, z, -y).
- Tests: `tools/test.sh` (pytest-Rauchtest + Godot-Tests in `game/tests/`).
- Screenshots: `tools/shots.sh res://scenes/probe.tscn <outdir> res://data/probe_layout.json`.
- Windows-Build: GitHub Action bei Push nach `game/**` → Release https://github.com/hechtling/One80/releases/tag/probe-latest
- `one80/` – altes, geparktes Projekt, nicht anfassen.
