# Grafik-Probe „Kofferraum-Stand“ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein begehbarer Windows-Build einer kleinen Godot-Szene – Ego-Perspektive vor der Start-Schrottkarre mit offenem Kofferraum und einem improvisierten Stand voller verranzter Billigware – plus Screenshots fürs Tablet, damit der Projektinhaber entscheidet: weiter / nachbessern / Ausweichweg.

**Architecture:** Alle Modelle und Texturen entstehen per Python-Skript in Blender (`bpy` als Modul, headless), werden als glTF (`.glb`) exportiert und in einem Godot-4-Projekt zu einer Szene zusammengesetzt, deren Aufbau (welche Ware wo, welcher Preis) in einer JSON-Datei steht. Ein Screenshot-Rundgang rendert feste Kamerapositionen in der Cloud (Xvfb + Software-Vulkan); GitHub Actions baut bei jedem Push die Windows-Version.

**Tech Stack:** Python 3.13 · `bpy` 5.x (PyPI) · Pillow · pytest · Godot 4.5.1-stable (GDScript, Renderer Forward+) · GitHub Actions · Schrift „Oswald“ (SIL OFL, aus `github.com/google/fonts`)

**Spec:** `docs/superpowers/specs/2026-11-29-headshop-tycoon-design.md` (v. a. 6.2, 6.3, 7.3, 8.2)

## Global Constraints

- **Weg A:** Formen, Fasen, Abnutzung, Flecken, Farbverläufe per Blender-Code, in Texturen gebrannt; Verpackungsgrafiken als eigene Grafik. **Keine Foto-Texturen, keine gekauften Pakete, keine KI-Bilder/-Modelle.**
- **Look = Referenzbild 1:** klobige, stark gefaste Formen, dicke Rahmen; warmes Licht, dunkler Vordergrund; begrenzte Palette **Grün, Creme, Gelb-Orange, rote Akzente**; Warnstreifen, Schilder, trockener Spruch an der Wand.
- **Ware = Referenzbild 2:** viel Ware dicht in Reihen, kräftig bunt, **gelbe Preisschilder an allem**, sofort als Laden lesbar.
- **Die Ware ist der Star:** geknickte Packungen, Flecken, verblasste Billig-Logos, handgeschriebene Preisschilder – muss **aus der Nähe** überzeugen.
- **Abendstimmung** auf dem Ghetto-Parkplatz, **Pfützen mit Spiegelungen**.
- **Kein Kunde, keine Figur.** Hände kommen erst mit der Figuren-Probe.
- Ego-Perspektive, begehbarer Bereich nur wenige Meter um Karre und Stand.
- Karre: **erfundenes Modell, keine echte Marke**; auch alle Warenmarken erfunden.
- Renderer **Forward+**, Ziel Mittelklasse-PC, **60 fps bei 1920×1080**.
- Ton: witzig, überzeichnet; Witze über Typen und Situationen, nie über Herkunft.
- Alle Zahlen/Layouts in Datendateien (`game/data/…`), nicht im Code.

**Entscheidungen von Claude für diesen Plan (korrigierbar):**
- **Ort:** Gebaut wird im Wurzelverzeichnis dieses Branches (das README hält es genau dafür frei). Ein eigenes Repo kann Claude nicht anlegen; sobald der Projektinhaber eines anlegt, zieht `art/`, `game/`, `tools/`, `.github/` unverändert um. Das weicht von 7.3 („eigenes Repo vor dem ersten Code“) ab.
- **Sprache:** Schilder/Verpackungen in der Spielwelt Englisch (Schauplatz USA), Benutzeroberfläche Deutsch (wie Referenzbild 1). Preise in `$`.
- **Ware auf dem Stand:** Longpapers, Filtertips, Billig-Feuerzeuge, Plastik-Grinder.
- **Testrahmen Godot:** eigener kleiner Runner (`SceneTree`-Skript), kein Zusatz-Plugin.

## Review Focus

1. **Windows-Build zeigt rosa/fehlende Texturen**, weil der Import im CI nicht lief → Erwartung: Build sieht aus wie die Cloud-Screenshots. Test in Task 8 (Import-Schritt + Ressourcen-Check vor Export).
2. **Spieler läuft durch Karre/Tisch oder fällt aus der Welt** → Erwartung: Kollision an allem, unsichtbare Grenze um den Bereich. Test in Task 6 (`test_player_bounds`).
3. **Ware wirkt aus der Nähe matschig** (zu kleine Texturen bei kleinen Teilen) → Erwartung: Etikett lesbar bei 40 cm Abstand. Test in Task 3 (Mindest-Texeldichte) + Nahaufnahme im Rundgang (Task 7).
4. **Cloud-Screenshot (Software-Rendering) weicht vom echten GPU-Bild ab** → Erwartung: gleiche Einstellungen, keine Effekte, die nur auf llvmpipe gut aussehen. Abnahme in Task 9 ausdrücklich am PC, nicht nur per Screenshot.
5. **Ruckeln auf dem Mittelklasse-PC** → Erwartung: 60 fps. FPS-Anzeige per `F3` im Build (Task 6), Dreiecks-Budget pro Modell (Task 3–5 Tests).

---

## Dateistruktur

```
tools/setup.sh                    installiert bpy, pytest, Pillow, Godot 4.5.1 + Export-Templates, Mesa-Vulkan, Oswald
tools/shots.sh                    startet den Screenshot-Rundgang unter xvfb-run
art/pipeline/geo.py               Grundformen mit Fasen, Verformen (knicken, eindellen)
art/pipeline/wear.py              prozedurale Masken: Kantenabrieb, Flecken, Schmutz, Rost, Verblassen
art/pipeline/bake.py              prozedurales Material → Basecolor/Roughness/Normal-PNG, glTF-Export, Vorschaubild
art/pipeline/palette.py           feste Farbpalette (einzige Quelle für Farben)
art/labels/make_labels.py         Etiketten, Preisschilder, Wandschild als PNG (Pillow + Oswald)
art/models/<name>.py              je Modell eine Datei mit build() -> bpy Object
art/build_all.py                  baut alles, exportiert nach game/assets/, Vorschaubilder nach art/previews/
art/tests/                        pytest
game/project.godot
game/data/probe_layout.json       Platzierung + Preise der Ware, Kamerapunkte für den Rundgang
game/scenes/probe.tscn            Hauptszene (Umgebung, Licht, Spieler, HUD) – lädt Layout per Skript
game/scripts/probe_builder.gd     setzt Ware/Preisschilder aus JSON
game/scripts/player.gd            Ego-Steuerung (WASD, Maus, Kollision), F3 = FPS
game/scripts/hud.gd               Guthaben-Kasten im Referenz-1-Stil
game/scripts/shot_tour.gd         Rundgang: Kamerapunkte anfahren, PNGs speichern, beenden
game/tests/run_tests.gd           Mini-Testrunner
game/export_presets.cfg           Windows Desktop
.github/workflows/probe-windows.yml
```

---

### Task 1: Werkzeugkette und Rauchtest

**Files:**
- Create: `tools/setup.sh`, `tools/shots.sh`, `art/pipeline/bake.py` (nur `export_glb`), `art/tests/test_smoke.py`, `game/project.godot`, `game/tests/run_tests.gd`, `game/scripts/shot_tour.gd`, `.gitignore` (`game/.godot/`, `art/previews/*.blend1`, `tools/bin/`)

**Interfaces:**
- Produces: `export_glb(obj, path: str) -> None`; `tools/shots.sh <scene> <outdir>`; Testrunner-Aufruf `godot --headless --path game -s res://tests/run_tests.gd` (Exit 0 = alles grün); `shot_tour.gd` liest Kamerapunkte aus `res://data/probe_layout.json` → Schlüssel `"shots": [{"name": str, "pos": [x,y,z], "look_at": [x,y,z]}]`.

- [ ] **Step 1:** `tools/setup.sh` schreiben (idempotent): `pip install bpy pytest pillow`, Godot `4.5.1-stable` Linux + `export_templates.tpz` nach `tools/bin/` bzw. `~/.local/share/godot/export_templates/4.5.1.stable/`, `apt-get install -y mesa-vulkan-drivers`, Oswald-Variable-TTF nach `art/fonts/` (mit `OFL.txt`). Ausführen.
- [ ] **Step 2: Failing tests**
```python
# art/tests/test_smoke.py
def test_cube_exports_glb(tmp_path):
    import bpy; from pipeline.bake import export_glb
    bpy.ops.mesh.primitive_cube_add(); out = tmp_path / "c.glb"
    export_glb(bpy.context.active_object, str(out))
    assert out.exists() and out.stat().st_size > 500
```
  Plus `game/tests/run_tests.gd` mit Test `test_runner_alive` (assert true) und Shot-Test: `tools/shots.sh res://scenes/smoke.tscn /tmp/s` erzeugt `≥1` PNG, dessen Pixel nicht alle gleich sind.
- [ ] **Step 3:** `pytest art/tests -q` → FAIL (Modul fehlt).
- [ ] **Step 4:** `export_glb` (nur ausgewähltes Objekt, `export_format='GLB'`, `+Y up`) und `shot_tour.gd` (pro Shot: Kamera setzen, 30 Frames warten, `get_viewport().get_texture().get_image().save_png`) implementieren; `smoke.tscn` = Würfel + Licht.
- [ ] **Step 5:** `pytest art/tests -q` → PASS; `godot --headless --path game -s res://tests/run_tests.gd` → Exit 0; Shot-PNG nicht einfarbig.
- [ ] **Step 6:** Commit `Werkzeugkette: Blender-Export, Godot-Testrunner, Screenshot-Rundgang`.

### Task 2: Pipeline-Grundlagen – Fasen, Abnutzung, Backen

**Files:**
- Create: `art/pipeline/geo.py`, `art/pipeline/wear.py`, `art/pipeline/palette.py`; Modify: `art/pipeline/bake.py`; Test: `art/tests/test_pipeline.py`

**Interfaces:**
- Produces:
  - `palette.COLORS: dict[str, tuple[float,float,float]]` mit mindestens `green, cream, orange_yellow, red, asphalt, rust, paper_white, tag_yellow`
  - `geo.rounded_box(size: tuple[float,float,float], bevel: float, segments: int = 3) -> Object`
  - `geo.crumple(obj, strength: float, seed: int) -> None` (Knicke/Dellen per Displace + Noise)
  - `wear.apply(obj, base: str, *, edge_wear: float, grime: float, stains: float, fade: float, rust: float = 0.0, seed: int) -> None` – baut prozedurales Material (Pointiness/AO-Kantenmaske, Noise-Flecken, Verblassen ins Grau)
  - `bake.bake_textures(obj, res: int, out_dir: str) -> dict[str,str]` (Keys `basecolor`, `roughness`, `normal`; ersetzt Material durch Bildtexturen)
  - `bake.preview(obj, path: str) -> None` (Eevee, 3-Punkt-Licht, 768 px)

- [ ] **Step 1: Failing tests**
```python
def test_rounded_box_has_bevel():      # mehr als 8 Vertices, Maße ±1 %
def test_wear_changes_color():         # gebackene Basecolor: Std-Abweichung > 0.02 bei edge_wear=0.6, grime=0.5
def test_no_wear_is_flat():            # alle Wear-Parameter 0 → Std-Abweichung < 0.01
def test_bake_writes_three_maps(tmp_path):  # 3 PNGs, Größe == res
def test_palette_only_source():        # grep: keine RGB-Tupel-Literale in art/models/*.py
```
- [ ] **Step 2:** `pytest art/tests/test_pipeline.py -q` → FAIL.
- [ ] **Step 3:** Implementieren. Backen mit Cycles (CPU, 32 Samples), Smart-UV-Projekt vor dem Backen.
- [ ] **Step 4:** Tests → PASS. Vorschaubild eines abgenutzten `rounded_box` nach `art/previews/_pipeline.png` und ansehen: Kantenabrieb sichtbar, nicht verrauscht.
- [ ] **Step 5:** Commit `Pipeline: Fasen, Abnutzung, Texturen backen`.

### Task 3: Etiketten und Ware

**Files:**
- Create: `art/labels/make_labels.py`, `art/models/longpapers.py`, `art/models/filtertips.py`, `art/models/lighter.py`, `art/models/grinder.py`, `art/models/price_tag.py`, `art/build_all.py`; Test: `art/tests/test_goods.py`

**Interfaces:**
- Consumes: alles aus Task 2.
- Produces: `make_labels.render(kind: str, brand: str, out: str, *, wear: float) -> str` (kind ∈ `papers, tips, lighter, grinder, price`); jedes Modell: `build(variant: int, seed: int) -> Object`; `build_all.py --only <name>` exportiert `game/assets/goods/<name>_<variant>.glb` + `art/previews/<name>_<variant>.png`.

Inhalt (Entscheidung Claude, korrigierbar): je Ware **3 erfundene Billigmarken** als Varianten, z. B. Papers „KING SLIM-ISH“, „ROLL MODEL“, „PAPE DADDY“; Tips „FILTA“; Feuerzeug „FLAMEZ 4 LESS“. Etiketten: kräftige Palette-Farben, Oswald fett, Druckfehler/Versatz, verblasst, Fettfleck. Preisschild: gelber Karton, **handgeschriebener** Preis (Oswald + Wackel-Verzerrung, schwarzer Filzstift-Look), z. B. „$1“, „2 FOR $3“, „$0.50“.

- [ ] **Step 1: Failing tests**
```python
def test_goods_real_world_size():     # Papers-Heftchen ~ 11×4.5×0.8 cm ±20 %, Feuerzeug ~ 8×2.5×1.2 cm, Grinder Ø ~ 5 cm
def test_goods_triangle_budget():     # jedes Ware-Modell ≤ 2 000 Dreiecke
def test_texel_density_close_up():    # Etikett-Textur ≥ 1 024 px pro 10 cm Etikettbreite (lesbar bei 40 cm)
def test_variants_differ():           # 3 Varianten → 3 unterschiedliche Basecolor-Hashes
def test_price_tag_is_yellow():       # Mittelwert Basecolor nahe palette tag_yellow (ΔE < 15)
```
- [ ] **Step 2:** Tests → FAIL.
- [ ] **Step 3:** Etiketten + Modelle implementieren; Papers mit `geo.crumple` (Ecken umgeknickt), Tips mit Fleck/Schmutz, Feuerzeuge in Neonfarben mit Kratzern, Grinder Plastik mit Kerben.
- [ ] **Step 4:** Tests → PASS. `python art/build_all.py --only goods`; Vorschaubilder ansehen. **Zwischenabnahme:** Kontaktbogen aller Waren (`art/previews/goods_sheet.png`) an den Projektinhaber schicken.
- [ ] **Step 5:** Commit `Ware: Longpapers, Filter, Feuerzeuge, Grinder, Preisschilder`.

### Task 4: Karre und Stand

**Files:**
- Create: `art/models/car.py`, `art/models/stand.py`; Test: `art/tests/test_car_stand.py`

**Interfaces:**
- Produces: `car.build(seed) -> Object` (eine Hierarchie; Kofferraumdeckel offen ~70°, Kofferraum-Innenraum begehbar sichtbar; Kollisionshülle als Kind-Objekt mit Suffix `-col`, das Godot als Kollision importiert); `stand.build(seed) -> list[Object]`: Klapptisch, karierte Decke, 2 Getränkekisten, Pappschild „OPEN“; Ablageflächen als Empties `slot_*` mit Größe, die Task 6 befüllt.

Karre (Entscheidung Claude): klobige US-Limousine der 80er, erfunden, Grün-Lack verblasst mit Rost, eine Tür in anderer Farbe (Creme), Klebeband am Rücklicht, Delle hinten, kein Markenlogo (stattdessen erfundenes „DUKE“-Schriftzug-Rest).

- [ ] **Step 1: Failing tests**
```python
def test_car_size():                  # ~ 5.2 × 1.9 × 1.4 m ±10 %
def test_car_has_collision():         # Kind-Objekt endet auf "-col"
def test_car_triangle_budget():       # ≤ 40 000
def test_stand_has_slots():           # ≥ 24 Empties "slot_*" (Tisch + Kofferraum)
def test_trunk_open():                # Deckel-Rotation 60–80°
```
- [ ] **Step 2:** FAIL → **Step 3:** implementieren → **Step 4:** PASS, Vorschaubilder ansehen.
- [ ] **Step 5:** Commit `Karre und Stand`.

### Task 5: Parkplatz-Umgebung

**Files:**
- Create: `art/models/lot.py`; Modify: `art/labels/make_labels.py` (Wandschild, Spruch); Test: `art/tests/test_lot.py`

**Interfaces:**
- Produces: `lot.build(seed) -> list[Object]`: Asphaltfläche 14 × 14 m mit Rissen, Ölflecken, Markierungsresten und **Pfützen-Maske** (separates Material `puddle`, das Godot ersetzt, siehe Task 6); Bordstein; Backsteinwand mit Wandschild + Spruch (z. B. „NO LOITERING. LOITERING $5“ – Entscheidung Claude); Straßenlaterne mit Lampen-Empty `light_street`; Müllcontainer mit **Warnstreifen**, gelb-schwarz markierter Pfosten; Maschendrahtzaun als Begrenzung. Export `game/assets/env/lot.glb`.

- [ ] **Step 1: Failing tests** `test_lot_size`, `test_lot_has_puddle_material`, `test_lot_has_light_empty`, `test_lot_triangle_budget (≤ 60 000)`, `test_boundary_closed` (Zaun/Wand/Karre umschließen Spielbereich: Polygon ohne Lücke > 0.5 m).
- [ ] **Step 2:** FAIL → **Step 3:** implementieren → **Step 4:** PASS, Vorschau.
- [ ] **Step 5:** Commit `Parkplatz-Umgebung`.

### Task 6: Godot-Szene, Licht, Spieler, HUD

**Files:**
- Create: `game/data/probe_layout.json`, `game/scenes/probe.tscn`, `game/scripts/probe_builder.gd`, `game/scripts/player.gd`, `game/scripts/hud.gd`, `game/materials/puddle.tres`; Modify: `game/tests/run_tests.gd`, `game/project.godot` (Hauptszene, Forward+, Eingaben)

**Interfaces:**
- Consumes: `.glb` aus Task 3–5; Slots `slot_*`, Empty `light_street`, Material `puddle`.
- Produces: `probe_layout.json`: `{"goods": [{"slot": "slot_03", "model": "longpapers_1", "count": 6, "price": "$1"}], "shots": [...], "money": 12.5}`; `ProbeBuilder.build(layout: Dictionary) -> void`; Spieler-Knoten `Player` (CharacterBody3D) mit Kamera auf 1,65 m.

Licht/Umgebung (Werte = Startwerte, Entscheidung Claude): Abendhimmel dunkelblau-violett, Sonne tief und schwach (Energie 0,3, orange); Straßenlaterne warm (2 700 K, Energie 6, Schatten an); Kofferraum-Glühbirne an Kabel (warm, klein); `WorldEnvironment`: Tonemap ACES, SSAO an, SSR an (für Pfützen), Glow schwach, leichter Nebel. Pfützen: Roughness 0,05, dunkle Basisfarbe. Ware dicht: jeder Slot mit `count` Exemplaren in Reihe, leicht zufällig verdreht (fester Seed), **jeder Stapel mit Preisschild**. HUD: Kasten oben links im Referenz-1-Stil (weiß umrandet, Ecke abgeschrägt, Oswald fett Großbuchstaben) „GUTHABEN: 12,50 $“. `F3` blendet FPS ein.

- [ ] **Step 1: Failing tests** in `run_tests.gd`:
  - `test_scene_loads_without_missing_resources` (keine Fehler im Log, alle `goods[].model` existieren)
  - `test_every_goods_stack_has_price_tag`
  - `test_player_bounds`: 600 Physik-Frames Vollgas in 8 Richtungen → Spieler bleibt innerhalb 7 m vom Stand und `y > -0.5`
  - `test_player_spawn_view`: Spawnpunkt schaut auf Kofferraum (Winkel < 15°)
- [ ] **Step 2:** Testrunner → FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Testrunner → Exit 0.
- [ ] **Step 5:** Commit `Godot-Szene: Kofferraum-Stand begehbar`.

### Task 7: Screenshot-Rundgang und Vorschau fürs Tablet

**Files:**
- Modify: `game/data/probe_layout.json` (`shots`), `tools/shots.sh`; Create: `art/previews/probe/` (Ausgabe, committet)

Kamerapunkte (Entscheidung Claude): `start` (Spawn-Blick auf Karre + Stand), `nah_ware` (40 cm über den Papers, Etiketten lesbar), `kofferraum` (Blick in den offenen Kofferraum), `pfuetze` (tief, Spiegelung von Laterne und Karre), `totale` (von der Wand zurück).

- [ ] **Step 1:** `tools/shots.sh res://scenes/probe.tscn art/previews/probe` → 5 PNGs in 1920×1080.
- [ ] **Step 2:** Prüfen: kein PNG einfarbig; `nah_ware` – Etikettentext von Auge lesbar; `pfuetze` – Spiegelung sichtbar. Wenn nicht: Licht/Material nachstellen, wiederholen.
- [ ] **Step 3:** Commit `Probe: Screenshots`. Screenshots an den Projektinhaber schicken (Tablet).

### Task 8: Windows-Build per GitHub Actions

**Files:**
- Create: `game/export_presets.cfg` (Preset „Windows Desktop“, `export_path="build/windows/Kofferraum-Probe.exe"`, embed PCK an), `.github/workflows/probe-windows.yml`

**Interfaces:**
- Produces: Artefakt `kofferraum-probe-windows.zip` bei jedem Push auf den Branch; bei Tag `probe-*` zusätzlich GitHub Release mit dem ZIP (fester Link).

- [ ] **Step 1:** Workflow: Ubuntu-Runner, Godot 4.5.1 + Templates laden, **`godot --headless --path game --import`**, Testrunner (muss Exit 0), dann `godot --headless --path game --export-release "Windows Desktop"`, ZIP hochladen.
- [ ] **Step 2:** Lokal dieselben Befehle ausführen → `build/windows/Kofferraum-Probe.exe` existiert, > 50 MB.
- [ ] **Step 3:** Commit + Push; Actions-Lauf grün; Artefakt vorhanden.
- [ ] **Step 4:** Tag `probe-1` pushen → Release mit ZIP.

### Task 9: Abnahme durch den Projektinhaber

- [ ] **Step 1:** Release-Link + Kurzanleitung (ZIP entpacken, `.exe` starten, WASD/Maus, `F3` = FPS, `Esc` = Ende) schicken.
- [ ] **Step 2:** Projektinhaber spielt am PC und vergleicht mit Referenzbild 1. Fragen: Sieht es nach was aus? Ware verranzt genug? FPS?
- [ ] **Step 3:** Ergebnis in Spec 6.4 („Grafik-Probe vom …“) eintragen: weiter / nachbessern (Liste) / Ausweichweg. Commit.
