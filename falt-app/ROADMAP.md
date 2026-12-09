# Falt-App – Meilensteine

Ziel: Android-Tablet-App, die Origami-Modelle (Tiere) automatisch entwirft,
das Crease Pattern (CP) erzeugt, prüft und in 3D faltet.
Stand: M1–M7 umgesetzt, M5 mit allgemeinem Generator nach der Baum-Methode (M5b), Ausformen auch für Baum-Methode-CPs (A2), gerader Körper (A2b), Ausformen-Richtungen bei Extremwerten (A2c), Regler-Simulation robust (A3), Raster-Generator Reihen-Layout + Skorpion (B1a), Quadrat-Packing auf dem Raster (B1b1), Raster-Muster mit verschieden langen Klappen per Plissee-Fortsetzung (B1b2a), Schlupf-Prüfung für Raster-Layouts (B1b2b1), straffes Skorpion-Layout „Beinblock“ mit gültigem Raster-CP (B1b2b2) (Dez. 2026). APK-Installation am Tablet noch selbst prüfen.

Technik: Web-App, als APK verpackt mit Capacitor + GitHub-Actions-Build (wie One80). Three.js (3D, in `vendor/`), FOLD-Format. Geometrie bisher eigener Code (rabbit-ear erst bei Bedarf).

## M1 – Grundgerüst ✅
- [x] Web-App in `falt-app/`, Querformat-Layout fürs Tablet, Touch-Gesten
- [x] APK-Build per GitHub Actions + Capacitor (`.github/workflows/build-falt-apk.yml`, Release-Tag `falt-apk`)
- [x] Datenmodell auf Basis FOLD (Punkte, Kanten, Berg/Tal) – `js/fold.js`
- **Fertig wenn:** APK auf dem Tablet installierbar, leere Arbeitsfläche + 3D-Ansicht

## M2 – Faltsimulator ✅
- [x] CP laden (FOLD/SVG) und in 3D falten, Regler 0–100 %, Drehen/Zoomen
- [x] Feder-Modell wie Origami Simulator, flüssig auf dem Tablet – `js/sim.js` (Zeitbudget je Bild)
- Test: `npm test` (Vogelbasis faltet bei 100 % mit <1 % Dehnung)
- **Fertig wenn:** klassischer Kranich-CP faltet sich korrekt zur Vogelbasis

## M3 – Faltbarkeits-Prüfung ✅
- [x] Maekawa/Kawasaki (+ Groß-klein-groß) je Knoten, Fehler im CP rot markieren, Antippen zeigt Grund – `js/check.js`
- [x] Kranich-Vorlage korrigiert (eine Diagonale flach, sonst Maekawa-Fehler in der Mitte); faltet jetzt ganz flach
- Test: `test/check.test.js` (Wasserbombe/Vogelbasis gültig; Maekawa-, Kawasaki-, Groß-klein-groß-Fehler erkannt)
- Grenzen: nur lokal je Knoten, keine globale Schichtung
- Kawasaki-Toleranz: 1e-6 rad je Falte plus Lagegenauigkeit 1e-7 (relativ zur Papiergröße) je Kante, also mehr Spielraum bei sehr kurzen Kanten (A2b; vorher scheiterten ausgeformte CPs an 0,0002° Rundungsfehler)
- **Fertig wenn:** bekannte gültige/ungültige CPs richtig erkannt

## M4 – Körperbau-Editor (Baum) ✅
- [x] Tier-Vorlagen (Vierbeiner, Vogel, Insekt) als Strichfigur – `js/tree.js`, Ansicht `js/treeview.js`, Reiter „Körperbau“
- [x] Regler für Längen/Anzahl der Spitzen, optional Foto als Hintergrund (verschiebbar, Größe/Deckkraft)
- [x] Automatisch gespeichert (lokal), Export/Import als `.falt`-Datei
- **Fertig wenn:** Baum für einen Vierbeiner einstellbar und gespeichert

## M5 – Automatischer CP-Generator ✅
- Baum → Kreis-/Flusspacking (Optimierung) → Box-Pleating-CP → Prüfung (M3) → Simulation (M2)
- [x] `js/generate.js`: Klappenlängen aus dem Baum (Beine, Schwanz, Hals+Kopf/Ohren, Körper) → Maßstab (größter, bei dem alles passt) → Box-Pleating-CP (45°/90°) → `checkFoldability`
- [x] Festes Vierbeiner-Layout: Beine in den Ecken, Schwanz/Kopf Kantenmitte, zwei Rechteck-Moleküle; Klappen = ¼ Papierbreite, Körper = Rest. Quadrat (Körper = ½) oder Rechteck (Körper frei)
- [x] Körperbau-Reiter: „Muster erzeugen“ (+ Häkchen „Quadrat“) lädt den CP in Muster-Reiter und 3D; zu lange Klappen werden als „Überschuss (einfalten)“ angezeigt
- Test: `test/generate.test.js` (CP gültig, faltet mit <2 % Dehnung, Spitzen/Hüfte/Schulter an der richtigen Stelle)
- Fehlt noch: Moleküle für beliebige Polygone ohne Stubs; Spitzen zeigen in der Grundform noch alle zur Mitte (Ausklappen → M7)

### M5b – Allgemeiner Generator nach der Baum-Methode ✅ (`js/treemaker.js`, Standard in der Oberfläche)
- [x] Schritt 1: Baum → Pfadlängen zwischen allen Knoten, Klappen = Blatt bis Verzweigung (Ohren eigene Klappen)
- [x] Schritt 2: Packing: alle Blätter in Baumreihenfolge (DFS) auf dem Papierrand (`packBoundary`, Soft-Min auf dem Randparameter, Ecken bevorzugt). Danach Ketten-Layout (`chainSolve`): Nachbarn auf derselben Seite sind exakt aktiv, Schlupf nur an den Ecken. Freie Ecken/Seiten bekommen Rand-Stubs (Ansatz nie innerhalb einer Klappe, bevorzugt nur an Verzweigungsknoten, siehe A2b). Grober Maßstab-Scan + Koordinatensuche + Bisektion; schließt eine Seite fast genau, wird der Maßstab exakt gemacht (keine Mini-Stubs). Mehrere Kandidaten, der größte Maßstab gewinnt. Zufall deterministisch (gleich in Node und Browser).
- [x] Schritt 3: aktive Pfade = Polygonseiten; alle Höhenlinien der Grundform sind offen
- [x] Schritt 4: Universal-Molekül nach Lang: Polygon gleichmäßig einrücken (Ecken auf Winkelhalbierenden = Grate), wird ein Paar aktiv → Gusset teilt das Polygon (gleichzeitiges Schrumpfen einer Seite hat Vorrang). Scharniere = Höhenlinien je Seitenfläche. Kollineare Teilstücke werden zusammengefasst (weniger Mini-Kanten, Simulation 3–8× schneller).
- [x] Berg/Tal aus der Schichtung (Euler-Tour des flach gefalteten Baums): Grate Tal, Scharniere Berg außer an der „Rückseite“ je Knoten; Grate jenseits des Medians folgen dem Scharnier. Gussets weich. Passt es lokal nicht, werden erst die weichen Falten freigegeben, zuletzt Suche (Propagation + Höhenlinien-Ringe). In allen Tests reicht Stufe 0 (feste Zuordnung).
- [x] Netz: CP wird mit `check.js` geprüft; scheitert er, werden bis zu 4 Layouts mit anderem Startwert probiert
- [x] Simulation robuster: Triangulierung mit bester Dreiecksqualität statt Ear-Clipping, Teilschritte nach Steifigkeit, dt-unabhängige Dämpfung, Rücksprung bei Explosion; `foldFlat` probiert mehrere Faltabläufe
- [x] Oberfläche: „Muster erzeugen“ nutzt die Baum-Methode für alle Vorlagen (Info: Klappen, Maßstab, Zusatzklappen). Beim Vierbeiner Häkchen „Einfach“ = altes festes Layout (mit „Ausformen“, M7); scheitert die Baum-Methode, Rückfall auf das alte Layout. „Ausformen“ für Baum-Methode-CPs: siehe A2 (`js/shapetree.js`).
- Test: `test/treemaker.test.js` (Packing, Sterne) und `test/generate.test.js` (Vierbeiner, Vogel, Insekt, Zufallsbaum: Abstände, CP gültig, Dehnung < 2 %, Klappenlängen in der Grundform ±5 %). Zusätzlich lokal geprüft: 140 Zufallsbäume/zufällige Vorlagen-Parameter alle gültig.
- Grenzen:
  - Alle Blätter liegen am Rand (keine Mittelklappen) → Maßstab kleiner als optimal (Vierbeiner 0,34, Vogel 0,35, Insekt 0,26 der Papierbreite je Baumlänge)
  - Ungenutzter Papierrest wird zu Zusatzklappen (Stubs), die man einfalten muss; mit A2b manchmal eine Zusatzklappe mehr (Ecken-Stub + Lücken-Stub am selben Knoten)
  - Die Feder-Simulation konnte je nach Regler-Tempo im falschen lokalen Minimum landen; seit A3 fährt sie das Ziel mit Rampe an und faltet bei Dehnung > 2 % selbst neu.
  - Ausformen: M7 für das einfache Layout, A2 für Baum-Methode-CPs
  - Rechenzeit 0,2–0,8 s je Muster (Insekt am längsten; A2b rechnet die Rand-Kette zweimal)

- **Fertig wenn:** jeder Baum (Vierbeiner, Vogel, Insekt, freie Bäume) ergibt einen gültigen CP, der sich zur Grundform mit richtigen Klappenlängen faltet ✅

## M6 – Ausdruck & Sammlung ✅
- [x] „Drucken…“: CP als PDF (eigener kleiner PDF-Writer) oder SVG – `js/export.js`. Berg = Strich-Punkt (rot), Tal = gestrichelt (blau), Rand durchgezogen; Titel, Papiergröße in cm, Kontrollstrecke 5 cm, Legende; Seite A4/A3/Letter, Papier 15–35 cm oder Seite füllen; Rechteck-Papier im richtigen Seitenverhältnis (Querformat automatisch)
- [x] In der APK: Datei in den Cache + Teilen-Dialog (Drucken, Drive, Dateien) über `@capacitor/filesystem` + `@capacitor/share` (`js/share.js`); im Browser Download. Gilt jetzt auch für FOLD-/.falt-Speichern
- [x] „Sammlung“: Modelle (Körperbau + CP + Name + Vorschaubild) lokal speichern, überschreiben, auflisten, laden, umbenennen, löschen; Export/Import als `.faltsammlung` (alle oder einzeln) – `js/collection.js`
- [x] Exportiertes SVG lässt sich wieder öffnen (Legende/Text als `data-deko` übersprungen)
- Test: `test/export.test.js` (SVG: alle Kanten mit Zuordnung + Strichart; Seitenlayout/Maßstab/Seitenverhältnis; PDF-Aufbau; Sammlung-Rundreise)
- Am Tablet noch selbst prüfen: Teilen-Dialog → Drucken in Originalgröße (Kontrollstrecke nachmessen)
- **Fertig wenn:** generiertes Modell auf Papier nachfaltbar

## M7 – Ausformen ✅
- [x] „Ausformen“ (3D-Bereich, erscheint bei Vierbeiner-CPs): 5 Schritte nacheinander, je Schritt Regler, „Weiter ▶“, „◀“, „Ablauf“ (alle), „Grundform“ zurück – `js/shape.js`
  1. Klappen verdünnen (Rücken + Klappenwurzeln auf halbe Höhe, alle Lagen) 2. Kopf & Schwanz herausklappen 3. Umstülpen Kopf & Schwanz (nach oben) 4. Beine nach unten (Körperhälften öffnen, Beine um ihr Scharnier) 5. Füße umstülpen (nach vorn)
- [x] Weg: eigene Starrkörper-Faltung statt Feder-Simulation. Die Grundform faltet exakt flach (Spiegelung je Fläche); jeder Schritt dreht Flächengruppen um eine Gerade durch alle gemeinsamen Punkte ⇒ keine Dehnung, kein Einschwingen, auf dem Tablet sofort. Schwanz/Kopf-Spitze beim Öffnen per geschlossener Lösung (Mittellinie bleibt in der Symmetrieebene)
- [x] Neue Falzlinien (Urbilder der Achsen) kommen in den CP, Berg/Tal aus der Drehrichtung; erweiterter CP wird mit `check.js` geprüft, gedruckt/gespeichert. Neue Falten haben Faltwinkel 0, die Feder-Simulation faltet also weiter die Grundform
- Test: `test/shape.test.js` (erweiterter CP gültig + wiedererkannt; alle Schritte Dehnung < 1e-6; Beinspitzen unter dem Körper, links/rechts getrennt, Kopf vorn oben, Schwanz hinten oben; Simulation des erweiterten CP < 2 % Dehnung)
- Grenzen: Umstülpen als Drehung des Lagenstapels animiert (Endlage gleich, Lagenreihenfolge nicht modelliert); Körper oben offen (V-Form); Ohren/Kopfform fehlen; nur einfaches Vierbeiner-Layout aus M5 (Häkchen „Einfach“); Baum-Methode-CPs siehe A2
- **Fertig wenn:** aus der Grundform entsteht ein erkennbares Tier in 3D

## Übergabe
- **Letzter Stand:** Branch `claude/skill-roadmap-task-86a9qg` (B1b2b2: `bpScorpionBlock` – Skorpion-Beinblock 20 × 26 straff mit 7 Zusatzklappen, gültiger Raster-CP; Simulator faltet ihn vom flachen Blatt noch nicht → B1b2b4). Neue Sitzung: diesen Branch holen (`git fetch origin <branch> && git merge FETCH_HEAD`), dann weiter mit der ersten offenen Aufgabe unten.
- Arbeitsweise: Skill `.claude/skills/weiter/SKILL.md` (Befehl `/weiter`)
- Tests: `cd falt-app && npm test` (≈ 80 s, alle müssen grün sein)

## Nächste Aufgaben
Reihenfolge = Priorität. 👤 = nur am Tablet/von Hand möglich (überspringen, nur erinnern).

- [ ] **A1 👤 Tablet-Test:** APK bauen lassen (Workflow `build-falt-apk.yml`), installieren; Baum-Methode-Muster (Vogel) erzeugen, drucken (Kontrollstrecke 5 cm nachmessen), von Hand falten. Rückmeldung: nachfaltbar? Zusatzklappen störend?
- [x] **A2 Ausformen für Baum-Methode-CPs** – `js/shapetree.js`, Knopf „Ausformen“ jetzt auch bei Baum-Methode-CPs (auch nach Laden aus Sammlung/Neustart: Muster wird aus dem Körperbau neu erzeugt und verglichen)
  - Starrkörper wie M7: flache Grundform per Spiegelung (Spannbaum über lange Kanten, genauer), jede Fläche über die Molekül-Seitenflächen einem Baumpunkt → Klappe/Körper zugeordnet. Rolle aus dem Namen (Bein, Kopf/Schnabel, Schwanz, Hinterleib, Flügel, Ohr/Fühler, Zusatzklappe; freie Bäume: Beine). 3 Schritte: 1. Verdünnen (Ziehharmonika über alle Lagen auf Streifenhöhe w, ≤ 9 Falten) 2. Ausrichten (Umstülpen je Klappe; Vierbeiner-Hals: erst Kopf/Ohren am Halsende umstülpen, dann ganzen Hals nach vorn oben) 3. Spreizen (links/rechts aus der Ebene). Neue Falten im CP, Berg/Tal aus der Drehrichtung, Kamera passt sich an
  - Test: `test/shapetree.test.js` (Vierbeiner/Vogel/Insekt: erweiterter CP gültig, keine Dehnung in allen Zwischenlagen, Beine unten + richtige Seite, Flügel/Fühler oben, Kopf vorn oben, Schwanz hinten, Vierbeiner-Kopf höchster Punkt; 12 Zufallsbäume/-parameter gültig + starr). Lokal: 118/120 Zufallsfälle alle Richtungen ok (Rest: Klappen < 0,01 zu kurz zum Umstülpen, bleiben liegen)
  - Nebenbei: `check.js` Groß-klein-groß vergleicht Sektoren mit 1e-5 rad Toleranz (gleich große Sektoren waren durch Rechenrauschen „strikt kleiner“)
  - Grenzen: In der Grundform zeigen an jedem Verzweigungsknoten alle Äste in dieselbe Richtung ⇒ Bein-Ansätze (Insekt, Teil der Vorlage) liegen im Zickzack; Zusatzklappen-Ansätze auf dem Körper vermeidet jetzt A2b. Umstülpen als Drehung animiert, Lagenreihenfolge/Durchdringung nicht modelliert; Zusatzklappen bleiben längs des Körpers. Erweiterter CP hat 250–480 Punkte ⇒ Feder-Simulation nach „Grundform“ langsam (faltet aber, Vogel 0,04 % Dehnung nach ~30 s im Test)
- [x] **A2b Körper gestreckt** – im Generator: Zusatzklappen setzen nur an Verzweigungsknoten an (`nodeStubs`), nicht mehr über „Ansatz“-Knoten mitten auf Hüfte–Schulter
  - Seiten-Stubs: Ansatz nur an Knoten mit Grad ≥ 3. Ecken-Stubs: am nächsten solchen Knoten, nur zu einem Nachbarn aktiv; die Lücke zum anderen schließt ein zweiter Stub am selben Knoten. Rand-Kette wird mit und ohne diese Regel gelöst, frei nur bei > 12 % mehr Maßstab (`nodeStubLoss`); scheitert alles, Rückfall auf freie Ansätze. Vierbeiner-Standard: Maßstab 0,340 (vorher 0,339), Körper 100 % statt 45 %.
  - Nebenbei: Ausformen bestimmt „vorn“ über den Knoten, an dem der Kopf-Ast am Körper hängt (langer Hals lag sonst verkehrt herum); bei ungültigem erweitertem CP neuer Versuch mit anderer Streifenhöhe; Kawasaki-Toleranz berücksichtigt kurze Kanten (siehe M3). `nodePos()` liefert die 3D-Lage eines Baumknotens.
  - Test: `test/shapetree.test.js` (Standard-Vierbeiner ohne Körper-Ansatz; 10 Parametersätze: Hüfte–Schulter ≥ 80 % und Schulter vorn, CP gültig). Lokal: 160 zufällige Vierbeiner alle ≥ 80 %; 120 Zufallsfälle (alle Vorlagen + freie Bäume) alt → neu: Fehler 1 → 0, alle Richtungen ok 73 → 91, Ø Maßstab 0,318 → 0,321.
  - Grenzen: Kostet die Knoten-Regel > 12 % Maßstab, bleibt ein Ansatz auf dem Körper (in den Stichproben trotzdem ≥ 97 % Körperlänge, Ansatz dann nahe der Hüfte). Insekt: Bein-Ansätze gehören zur Vorlage und liegen weiter im Zickzack.
- [x] **A2c Ausformen-Richtungen bei Extremwerten** – `js/shapetree.js`; Stichprobe `node tools/stichprobe.mjs`: 107 → **115/120** (Gründe vorher: Bein unten 14, Flügel oben 6, Kopf 2, Schwanz 1; jetzt Bein unten 4, Flügel oben 6 – alles Klappen in denselben 5 Fällen)
  - Ursachen und Abhilfe: (1) Kurze Beine (Länge ≈ 2 w) reichten mit der Geraden unter θ/2 nur knapp 30 % nach unten ⇒ `bestAngle`: reicht die Spitze < 60 % in Zielrichtung, wird die Gerade (Kreuzung bis 95 % der Klappe, Richtungsfehler ≤ 45°) gewählt, mit der sie am weitesten reicht. (2) Sehr kurzer Hals: Kopf wurde für den Hals-Weg reserviert, der Hals ließ sich aber nur steil umstülpen ⇒ Hals-Weg nur, wenn die Hals-Gerade ≤ 60° steil ist, sonst Kopf direkt. (3) Vogel ohne Schwanz: vorn/hinten hing am Schwanz ⇒ ohne Schwanz gilt der Wurzelknoten (Hüfte) als hinten. (4) Nullpunkt der 3D-Lage war die Mitte der flachen Grundform (langer Schnabel liegt dort weit hinten) ⇒ jetzt Mitte des Körpers.
  - Test: `test/shapetree.test.js` „A2c“ (6 vorher falsche Fälle: CP gültig, starr, alle Richtungen mit Schwelle 30 %; schlägt mit altem Code fehl). In der App angesehen (Vogel ohne Schwanz, Vierbeiner mit kurzem Hals, Insekt mit kurzen Beinen).
  - Grenzen: Die 5 übrigen Fälle haben Klappen kürzer als die Streifenhöhe w (Beine 0,01/0,05, Flügel 0,01–0,07 ⇒ 0,003–0,017 Papierbreite); die bleiben längs des Körpers liegen. Ginge nur mit feinerem Verdünnen (mehr als ~9 Ziehharmonika-Falten), von Hand ohnehin kaum faltbar.
- [x] **A3 Faltsimulation am Regler robust** – `js/sim.js`, in der App an
  - Ursache: Regler-Sprung 0 → 100 % setzte alle Zielwinkel auf einmal ⇒ falsches Minimum (vorher Insekt 18,6 %, Zufallsbaum 2 bis 300 % Dehnung, auch nach langem Weiterrechnen). Abhilfe: (1) Rampe – das Reglerziel wird mit höchstens 1/600 je Lauf-Schritt angefahren (auch rückwärts), ein Sprung wirkt wie langsames Ziehen. (2) Wächter – nur bei 100 % (Zwischenstufen sind von Natur aus gedehnt): in Ruhe, nach 1500 Schritten mit < 1 % oder spätestens nach 4000 Schritten Dehnung prüfen; über 2 % flach neu falten mit halber Rampe (+ kleine Störung ab Versuch 3), höchstens 3 Neuversuche, bester Stand bleibt. Status im 3D-Kopf („faltet neu (Versuch 2)“, „in Ruhe“, „Dehnung x %“).
  - Test: `test/regler.test.js` (Vogelbasis + 3 Vorlagen + 10 Zufallsbäume bei schnellem und langsamem Regler < 2 %; ohne Rampe landen Insekt/Zufallsbaum 2 im falschen Minimum und der Wächter rettet sie). Messskript `node tools/simprobe.mjs` (auch „Stopp bei 50 %“ und „zurück auf 0 und wieder 100 %“: alle < 1,1 %, dort griff der Wächter 3× mit Versuch 2). In der App angesehen (Insekt, Regler-Sprung → Grundform, „in Ruhe“).
  - Grenzen: volle Faltung braucht jetzt mind. 600 Lauf-Schritte (am Tablet je nach Muster ~0,5–2 s); Neuversuche dauern länger. Geprüft wird nur bei 100 %; „Grundform aus A2 als Ziel“ nicht nötig gewesen. `npm test` dauert jetzt ≈ 60 s (→ A5).
- [ ] **B1 Raster-Generator (Box-Pleating):** Muster, deren Falten alle auf einem Raster liegen (0°/45°/90°, Punkte auf Rasterpunkten), damit sie sich von Hand genau vorfalten lassen. Heute liegen bei der Baum-Methode nur 25 % (Vierbeiner), 36 % (Insekt), 61 % (Vogel) der Faltlänge auf 45°-Richtungen. Ziel ist das Niveau von Box-Pleating-Modellen (z. B. Skorpion mit 8 Beinen, Scheren, Schwanz).
  - [x] **B1a Reihen-Layout** – `js/bpgrid.js`, Häkchen „Raster“ im Körperbau-Reiter; neue Vorlage „Skorpion“ (Körper, Schwanz, Kopf, Scheren, Beine, 1–4 Beinpaare) in `js/tree.js`
    - Längsachse Schwanz/Hinterleib → Kopf/Schnabel senkrecht in der Papiermitte; je Seitenast-Paar (links/rechts, sonst je zwei; Ast mit eigenem Paar wie Insekt-Ansatz = eine Reihe) eine Reihe mit Klappen am linken/rechten Rand und Mittelklappe auf der Mittellinie. Je Reihenabstand zwei Rechteck-Moleküle wie M5. Alle Klappen ¼ Papierbreite (= längste Seitenklappe), kürzere mit Überschuss. Ist Schwanz/Hals weiter als eine Klappe von der ersten/letzten Reihe weg, eigene Reihe mit Zusatzklappen. Begründung (warum nur 45°/90°, keine schrägen Gussets) im Kopf von `bpgrid.js`.
    - Raster: Reihenabstände auf 1/N gerundet, N = gröbstes aus 8…32 (Vielfaches von 4) mit Abweichung ≤ 1/64 Papierbreite je Körperabschnitt; Punkte exakt auf das Raster gelegt. Berg/Tal: M5-Muster je Reihe (nicht gewendet; „abwechselnd gewendet“ faltet beim Insekt nicht), Reihenlinien und Reihen ohne Körperabschnitt per Suche.
    - Test: `test/bpgrid.test.js` (Skorpion-Reihen; 4 Vorlagen × 6 Parametersätze: CP gültig, alle Punkte auf dem Raster, alle Falten 0°/45°/90°; 6 Fälle gefaltet: Dehnung < 2 %, je Reihe drei Klappen Länge ¼ zum gemeinsamen Achsenpunkt, Körperabschnitte = Baumlänge · Maßstab). Lokal 28 Zufallsfälle alle gültig, Dehnung ≤ 0,05 %. In der App angesehen (Skorpion: Raster 16 × 46, Papier 1 : 2,88, faltet „in Ruhe“).
    - Nebenbei: Muster-Ansicht zeigt das ganze Blatt (auch lange Rechtecke), 3D-Kamera bei langem Papier auf das Blatt ausgerichtet; „Ausformen“ bei Raster-CPs ausgeblendet (B1c).
    - Grenzen: Rechteck-Papier, je Reihe ½ Papierbreite Höhe ⇒ Skorpion 1 : 2,9, Vierbeiner mit Ohren 1 : 1,6. Alle Klappen gleich lang (Skorpion: Beine +0,2 Überschuss, Kopf +0,65). Zusatzklappen: Mittelklappe je innerer Reihe, Zusatzreihe auf langem Schwanz/Hals (Skorpion 6). Klappen mit Unterästen (Ohren am Kopf …) zählen als eine Klappe. Maßstab je Papierbreite (Skorpion 0,31), wegen des Seitenverhältnisses nicht direkt mit der Baum-Methode auf dem Quadrat vergleichbar.
  - [ ] **B1b Quadratisches Papier und verschiedene Klappenlängen:** lange Klappen (Scheren, Schwanz) länger als Beine, ohne alles auf die längste Klappe auszulegen; viele Klappen aufs Quadrat
    - Fertig wenn (angepasst, siehe Messung unter B1b1): Skorpion auf Quadrat, Maßstab ≥ 0,18 (≥ 80 % der Baum-Methode 0,220; heute Reihen-Layout auf dem Quadrat 0,109), weiter 100 % auf dem Raster
    - Warum nicht mehr „≥ Baum-Methode“: Mit nur 0°/45°/90°-Falten werden Klappen zu Quadraten (Maximum-Norm statt Kreis). Selbst ohne Raster und Symmetrie schafft das beste gefundene Quadrat-Packing für den Skorpion nur ≈ 0,198 < 0,220. Auch mehr Spalten im Reihen-Layout helfen nicht: Ein Rechteck-Molekül mit lauter aktiven Seiten verlangt an allen vier Ecken gleich lange Klappen (halbe Zellbreite), sonst wird eine Diagonale zu kurz.
    - [x] **B1b1 Quadrat-Packing auf dem Raster** – `squarePack`/`squarePackAuto` in `js/bpgrid.js`
      - Spitzen auf Rasterpunkten k/N des Quadrats, Bedingung max(|dx|, |dy|) ≥ s · Baumabstand, jede Klappe in eigener Länge; spiegelsymmetrisch (links/rechts-Paare, unpaarige auf der Mittellinie), freie Bäume ohne Paare frei. Suche in ganzen Rasterschritten (Zufallsstarts, fester Startwert); `squarePackAuto` nimmt das gröbste N aus 8…32 mit ≤ 3 % Verlust.
      - Messung Standardvorlagen: Skorpion 0,196 (N = 12), Vierbeiner 0,313 (16), Vogel 0,263 (8), Insekt 0,217 (8); Baum-Methode 0,220/0,340/0,345/0,260. Rechenzeit 0,6–1,8 s (für die Oberfläche später ggf. weniger Starts).
      - Test: `test/bpgrid.test.js` „Quadrat-Packing“ (Skorpion ≥ 0,19 auf dem Raster, Bedingung für alle Paare unabhängig nachgerechnet, Spiegelung, Klappenlängen 0,8/0,6/1,2, gleiches Ergebnis bei jedem Lauf; alle Vorlagen × 3 Parametersätze; Stern ohne Paare).
      - Grenzen: nur das Packing, noch kein Muster. Anordnung anatomisch frei (Skorpion: Beine nicht in Reihenfolge, Kopf innen). Keine Randbedingung gegen „abgeschnittenes“ Papier wie bei der Baum-Methode.
    - [ ] **B1b2 Muster aus dem Quadrat-Packing:** Scharniere = Höhenlinien (achsparallele Ringe um die Klappen-Quadrate, Flüsse für die inneren Baumkanten), Grate = 45°-Skelett dazwischen; wo zwei Quadrate sich nur teilweise berühren oder Lücken bleiben, Zusatzklappen bzw. Einsätze (wie „Gadgets“ in BP Studio). Ggf. Packing um Bedingungen ergänzen, die das Muster einfach halten (Spitzen auf Rand/Ecken, Paare bündig).
      - Fertig wenn: Skorpion-CP auf dem Quadrat gültig (`check.js`), 100 % auf dem Raster, faltet mit < 2 % Dehnung, Klappenlängen ±5 %
      - [x] **B1b2a Plissee-Fortsetzung (verschieden lange Klappen)** – `bpPattern` in `js/bpfold.js`
        - Eingabe: Baum in ganzen Rasterschritten, Spitzen auf Rasterpunkten eines W × H-Papiers. Grundfalten: Knicke von z = max_i(Baumabstand(Wurzel, i) − L∞-Abstand zur Spitze i) (Grate 45° + Trennlinien), Höhenlinien je Verzweigungsknoten und Ast (Rand der Vereinigung der Quadrate = Scharniere und Flussufer), bündige aktive Paare als Achsen. Dann Plissee-Fortsetzung: verletzt ein Knoten Kawasaki, wird ein Strahl in einer der 8 Rasterrichtungen ergänzt (bevorzugt geradeaus, sonst zwei), bis zur nächsten Falte, bis alle Knoten passen. Die Scharniere einer kurzen Klappe laufen so als geschlossene Schleife durch die angrenzende lange Klappe (an deren Graten gespiegelt). Berg/Tal per Suche, Prüfung `check.js`. Ergebnis hängt nicht von der Wahl der Wurzel ab.
        - Warum nicht das Universal-Molekül: mit Kreisen entstehen schräge Gussets (Skorpion: nur ≈ 20 % der Faltlänge auf 45°-Richtungen, gemessen); Rechteck-Moleküle (B1a) erzwingen gleich lange Klappen; eine reine „Höhe + Abstand zum Feldrand“-Konstruktion ohne Fortsetzung ist schon beim kleinsten gemischten Beispiel nicht faltbar (gerechnet).
        - Test: `test/bpfold.test.js` (Reihen wie B1a; kurz/lang 1:2; kurz/dreifach 1:3; drei Bänder kurz–lang–kurz mit zwei Flüssen: gültig, Punkte auf dem halben Raster, nur 0°/45°/90°, Dehnung < 2 %, jede Klappe von der Spitze zu ihren Ansatzpunkten ±5 %; gleiche Faltenzahl bei jeder Wurzel; lockerer Rand und zu nahe Spitzen werden abgelehnt). Muster angesehen: Schleife wie von Hand hergeleitet.
        - Grenzen: Nur für straffe Layouts (Rand lückenlos aus aktiven bündigen Paaren); bei lockerem Papier oder unbündigen Paaren läuft die Fortsetzung aus dem Ruder (Abbruch nach 400 Strahlen, Fehlermeldung). Die Fortsetzung ist eine Heuristik (erste passende Richtung), Gültigkeit wird danach geprüft, nicht vorher garantiert. Noch keine Oberfläche.
      - [ ] **B1b2b Straffes Layout für den Skorpion:** Baum auf ganze Rasterschritte runden (z. B. 5 Schritte je Baumlänge: Bein 3, Körperabschnitt 1, Schere 4, Kopf 1, Schwanz 6), Spitzen in Baumreihenfolge auf dem Rand (Schwanz unten Mitte, Beine links/rechts, Scheren + Kopf oben), Lücken am Rand und lockeres Papier im Inneren mit Zusatzklappen schließen (Ansatz an Verzweigungsknoten wie A2b), dann `bpPattern`.
        - Messung dazu (Dez. 2026): Mit Rasterlängen wie oben schafft das Quadrat-Packing (B1b1) N = 24 (Maßstab 0,208), aber diese Packings sind nicht straff (Beine im Inneren, lockerer Rand) ⇒ Fortsetzung endet nicht. Alle Spitzen auf dem Rand, spiegelsymmetrisch, N = 26 (0,192): 235 zulässige Lagen, die 15 mit den meisten bündigen Paaren scheitern ebenfalls (Rand nicht straff, Mitte des Blatts weit weg von allen Spitzen). Der Maßstab aus B1b1 berücksichtigt lockeres Papier nicht – realistisch wird er mit Zusatzklappen kleiner.
        - Fertig wenn: wie B1b2 (Skorpion-CP gültig, Raster, < 2 % Dehnung, Klappenlängen ±5 %), Maßstab und Zahl der Zusatzklappen gemessen und eingetragen
        - [x] **B1b2b1 Schlupf-Prüfung + Messungen** – `bpSlack` in `js/bpfold.js`, `bpLayoutErrors` meldet „Papier im Inneren locker bei (x, y)“
          - Schlupf eines Punkts = min über Spitzenpaare von d∞(p, i) + d∞(p, j) − Baumabstand(i, j) (halbes Raster). > 0 heißt: Papier dort nicht festgelegt. Die Fortsetzung füllt das mit dichten Plissees im 1/8-Raster oder endet nicht ⇒ solche Layouts werden jetzt sofort abgelehnt (vorher: 400 Strahlen, dann „endet nicht“).
          - Test: `test/bpfold.test.js` „B1b2b1“ (alle Beispiele Schlupf 0; Skorpion mit straffem Rand, Mitte locker → klare Meldung in < 2 s).
          - Messungen (Dez. 2026, Rasterlängen Bein 3, Schere 4, Schwanz 6, Kopf 1–2, Körperabschnitte 1–2 – Körperabschnitte sind Flüsse, ihre Länge ist frei, die Klappenlängen nicht):
            - Alle Spitzen am Rand, spiegelsymmetrisch, Zusatzklappen an Verzweigungsknoten (Tiefensuche): straffer Rand erst ab N = 26 mit Kopf 2 (2 Zusatzklappen, z. B. Kopf oben Mitte, B1 oben, B2 Ecke, Schere links, B3, B4 Ecke unten, Schwanz unten Mitte); N ≤ 24 keiner. Aber innen nie straff (Mitte Schlupf bis 14). Mit Strahlgrenze 5000 endet die Fortsetzung zwar (881 Strahlen, 2000 Kanten, Raster 1/8), die Berg/Tal-Suche gibt auf – unbrauchbar.
            - Gegenprobe: 214 000 zufällige kleine Layouts (ohne Randprüfung): lockere ergeben trotzdem fast immer lokal flach faltbare Muster – Schlupf ist also kein Gültigkeits-, sondern ein Qualitätskriterium (sauberes Raster, richtige Grundform).
            - Volles Gitter (alle Kreuzungen Spitzen): für den Skorpion unmöglich, der Schwanz braucht über sich ≥ 7 + Abstand, die Beinreihen liegen 7 auseinander.
            - Vielversprechend: **Beinblock** – je Seite zwei Spalten im Zickzack (außen B3, B1; innen B4, B2: B3l (0,10), B1l (0,18), B4l (7,9), B2l (7,17), Spiegelung bei W = 20), Schwanz unten Mitte (10,0), Scheren oben in den Ecken, Kopf oben Mitte. Die Mitte ist damit straff. Mit Kopf 2, Zusatzklappe Länge 5 an der Schwanzwurzel (1 vom Hüftknoten) in den unteren Ecken, Zusatzklappe (Brust, 2) bei (6,26) und (Brust, 1) bei (10,23) bleibt nur ein Streifen über dem B2-Paar mit Schlupf 1–2 (Summe 185 statt 2507). Papier dabei 20 × 26 (Rechteck).
            - Gierig auffüllen bzw. simuliertes Abkühlen auf N = 24–26 bleibt bei Schlupf 36–600 hängen und streut viele kleine Zusatzklappen.
        - [x] **B1b2b2 Beinblock-Layout fertig straff** – `bpScorpionBlock` + `bpFillSlack` in `js/bpfold.js`
          - `bpScorpionBlock(Baum)`: Skorpion-Vorlage (4 Beinpaare) auf 5 Rasterschritte je Baumlänge gerundet, Beinblock aus den Längen (W = 6b + 2a = 20, H = t + 4b + 4a + c = 26), Schwanzkante 1 Schritt hinter der Hüfte geteilt (Schwanzwurzel), Eckklappen unten dort angesetzt (Länge 5). `bpFillSlack`: Strahlsuche (Breite 6, Tiefe 5) nach spiegelsymmetrischen Zusatzklappen an Brust/Ansatz 1/Ansatz 2, Länge jeweils größtmöglich; bewertet nur die bisher lockeren Punkte (Schlupf kann nur sinken) ⇒ 0,2 s. Reicht es nicht, wird der Kopf verlängert (hier 1 → 2; mit Kopf 1 bleibt Schlupf 28 übrig).
          - Ergebnis: 20 × 26, Schlupf 0, **7 Zusatzklappen** (2 Ecken unten an der Schwanzwurzel, Länge 5; Ansatz 2 bei (7, 21)/(13, 21), Länge 1; Brust bei (6, 26)/(14, 26), Länge 2; Ansatz 1 bei (10, 22), Länge 1). Muster: 709 Kanten, 276 Fortsetzungs-Strahlen, alle Punkte auf ganzen Rasterpunkten, nur 0°/45°/90°, `check.js` gültig. Maßstab 5/20 = 0,25 Papierbreite je Baumlänge (bezogen auf die lange Seite 0,19).
          - Test: `test/bpfold.test.js` „B1b2b2“ (Schlupf 0, Rasterlängen, Muster gültig, ganze Rasterpunkte, 0°/45°/90°; flache Grundform per Spiegelung eindeutig, jede Klappe von der Spitze zum Ansatz ±5 % (tatsächlich exakt); Simulator in der Grundform gestartet bleibt flach < 2 %; ohne die Kopf-Zusatzklappen wird „locker“ gemeldet). Varianten gemessen: 20 × 27 (Fluss Brust–A1 = 2, 7 Zusatzkl.) und 20 × 28 (Fluss 3, 6 Zusatzkl.) ebenfalls gültig.
          - Grenze (Fertig-Kriterium „< 2 % Dehnung“ nur teilweise): Vom flachen Blatt aus faltet der Federsimulator das Muster **nicht** (28,8 % Dehnung, auch mit 5× langsamerem Regler und anderen Berg/Tal-Seeds; schon bei 25 % Faltung 8 %). Die Grundform selbst existiert und ist stabil (siehe Test) ⇒ Problem ist der Faltweg (Box-Pleating ist nicht starr faltbar) bzw. eine nur lokal gültige Berg/Tal-Zuordnung, → B1b2b4.
        - [ ] **B1b2b3 Auf das Quadrat:** Breite mit Zusatzklappen-Reihen/-Spalten (straff) auf die Höhe bringen oder Block enger packen; Maßstab messen (Ziel ≥ 0,18 aus B1b)
        - [ ] **B1b2b4 Faltweg im Simulator für große Raster-CPs:** Beinblock-CP faltet vom flachen Blatt nur bis 28,8 % Dehnung. Ansätze: Berg/Tal global aus der Grundform ableiten (Lagenordnung statt nur lokaler Suche), stufenweise falten (erst Scharniere/Flüsse, dann Grate), oder für die 3D-Ansicht die per Spiegelung berechnete Grundform als Ziel nehmen (Rampe zwischen flachem Blatt und Grundform, Federn nur zum Glätten)
          - Fertig wenn: Beinblock-CP faltet in der App vom flachen Blatt mit < 2 % Dehnung in die Grundform (Test wie B1b2a mit `foldFlat` oder Regler)
    - [ ] **B1b3 Oberfläche:** Häkchen „Raster“ + „Quadrat“ nutzt B1b2, Info zeigt Raster N × N und Maßstab
  - [ ] **B1c Ausformen für Raster-CPs** (wie A2, Starrkörper)
  - [ ] **B1d Raster im Ausdruck:** Rasterlinien dünn mitdrucken (bzw. Rastergröße und Reihenhöhen in Rasterfeldern angeben), damit man das Papier vorab in N Teile falten kann
    - Fertig wenn: PDF/SVG eines Raster-CPs zeigt N × M Raster, Test prüft Linienanzahl
- [ ] **B2 Segmente und Plissees:** quer laufende Zusatzfalten über eine Klappe legen (Schwanzsegmente, gestufte Rückenplatten), im CP und in der 3D-Ansicht
  - Fertig wenn: Skorpion-Schwanz mit wählbarer Segmentzahl, CP gültig, Klappenlängen bleiben stimmig
- [ ] **B3 Ausformen mit Gelenken:** Beine/Scheren an wählbaren Stellen knicken (Knie, Fuß), Körper schließen statt V-Form, Scheren mit zwei Spitzen
  - Fertig wenn: Skorpion steht in 3D auf seinen Beinen, Scheren vorn, Schwanz nach oben über den Rücken
- [ ] **A4 Spitzen im Inneren (bessere Effizienz):** Packing erlaubt innere Blätter (nicht nur Rand), Einrücken für Polygone mit inneren Spitzen; weniger Zusatzklappen.
  - Fertig wenn: Maßstab Vierbeiner/Vogel/Insekt ≥ 20 % besser als jetzt (0,34/0,35/0,26), alle M5-Tests weiter grün
- [ ] **A5 Kleinigkeiten:** Simulationstests getrennt (`npm test` schnell, `npm run test:sim` langsam); Zusatzklappen im CP farbig markieren
- [ ] **A6 Foto → Strichfigur-Vorschlag** (optional)

## Später (optional)
- Bessere Generatoren (mehr Spitzen, Effizienz)
