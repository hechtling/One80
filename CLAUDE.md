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
- Grafik-Probe (02.12.2026) als gut bewertet.
- Inhaltskatalog Abschnitt 1 als Entwurf in `game/data/catalog_s1.json` (User hat ihn grob abgenickt, Feinschliff jederzeit).
- Balancing (03.12.): `tools/balance_sim.py` + Annahmen in `game/data/balance_s1.json`. Kiosk jetzt 500 € / 350 Verkäufe (statt 1500/300), 5 Kunden/Std., 80 Verkäufe pro Skill-Level → Kiosk im Median an Tag 10 (9–11).
- Verkaufen (03.12.): Hauptszene jetzt `scenes/stand.tscn` (`stand.gd`, Logik in `core/shop.gd`, Daten `data/stand_s1.json`). Spieler steht hinterm Tisch, Platzhalter-Kunden (Kapseln) stellen sich an, Linksklick auf passende Ware = verkaufen; Tag 10–18 Uhr in 5 Min., Startware vom Startgeld bezahlt.
- Einkauf (03.12.): Tag 1 startet mit leerem Tisch. [E] = Einkaufsfahrt (Menü `scripts/wholesale.gd`, „Ramsch-Ronny“; Sprit 2 €, tagsüber 60 Spielmin.; nach Feierabend kostet sie keine Zeit, Ware für morgen). Ware landet im Kofferraum (60 Stk. inkl. Tisch, sichtbar in `slot_trunk_*`), [R]/Klick auf Kofferraum legt sie auf den Tisch (`refill_table` in `stand.gd`).
- Tagesende (03.12.): [F] beendet den Tag (vor 18 Uhr nur mit zweitem [F]) → Abrechnung `scripts/day_report.gd` (Umsatz, Ware, Sprit, Ergebnis, verpasste Kunden, Renner, Spruch nach Stimmung aus `stand_s1.json` → `report`); „Nächster Tag“ ruft `Shop.end_day()`.

## Schritte (je Schritt ein neuer Chat; erledigte abhaken, Stand oben kurz nachtragen)
- [x] 1. Inhaltskatalog Abschnitt 1 → `game/data/catalog_s1.json`
- [x] 2. Balancing-Modell: Python-Sim liest den Katalog, prüft Kiosk an Tag 8–10, Zahlen ggf. anpassen
- [x] 3. Kern: Verkaufen + Kunden am Stand (Godot, liest Katalog)
- [x] 4. Kern: Einkaufsfahrt mit der Karre + Lager/Kofferraum
- [x] 5. Kern: Tagesende + witzige Tagesabrechnung
- [ ] 6. Kern: Upgrades + Skills
- [ ] 7. Kern: Starter-Tütchen packen (Handgriff)
- [ ] 8. Kiosk-Freischaltung + Atze/Rivale-Szenen, dann Windows-Build zum Anspielen
- Bekannte Grafik-Schwächen (später): Karre kastig, Kofferraum leer, Pfützen schwach, OPEN-Schild, Filterseiten gestreift, Grinder-Aufkleber.

## Aufbau
- `tools/setup.sh` – einmal pro neuem Container (bpy, Pillow, Godot nach `tools/bin/`, Vulkan-Treiber, Font).
- `art/` – Blender-Python-Pipeline: `pipeline/` (palette, geo, wear, bake), `labels/make_labels.py`, `models/*.py`, `build_all.py --only goods|car|stand|lot|<name>` → `.glb` in `game/assets/`.
- `game/` – Godot-Projekt. Hauptszene `scenes/stand.tscn` (erbt Aufbau von `probe.gd`), Grafik-Probe `scenes/probe.tscn`, Aufbau in `scripts/probe.gd` + `probe_builder.gd`, Layout in `data/probe_layout.json`. Zahlen gehören in Datendateien, nicht in Code.
- Koordinaten Blender (x,y,z) → Godot (x, z, -y).
- Balancing: `python3 tools/balance_sim.py [--trace] [--check]` nach jeder Zahlenänderung laufen lassen.
- Tests: `tools/test.sh` (pytest-Rauchtest + Godot-Tests in `game/tests/`).
- Screenshots: `tools/shots.sh res://scenes/probe.tscn <outdir> res://data/probe_layout.json`.
- Preisschilder: `cd art && python3 build_all.py --only prices` (Probe- + Stand-Preise).
- Windows-Build: GitHub Action bei Push nach `game/**` (Branch claude/superpowers-… oder `ccr-*`) → Release https://github.com/hechtling/One80/releases/tag/probe-latest
- `one80/` – altes, geparktes Projekt, nicht anfassen.
