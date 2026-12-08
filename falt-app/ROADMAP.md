# Falt-App – Meilensteine

Ziel: Android-Tablet-App, die Origami-Modelle (Tiere) automatisch entwirft,
das Crease Pattern (CP) erzeugt, prüft und in 3D faltet.
Stand: M1–M7 umgesetzt, M5 mit allgemeinem Generator nach der Baum-Methode (M5b) (Dez. 2026). APK-Installation am Tablet noch selbst prüfen.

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
- [x] Schritt 2: Packing: alle Blätter in Baumreihenfolge (DFS) auf dem Papierrand (`packBoundary`, Soft-Min auf dem Randparameter, Ecken bevorzugt). Danach Ketten-Layout (`chainSolve`): Nachbarn auf derselben Seite sind exakt aktiv, Schlupf nur an den Ecken. Freie Ecken/Seiten bekommen Rand-Stubs (zu beiden Nachbarn aktiv, Ansatz nie innerhalb einer Klappe). Grober Maßstab-Scan + Koordinatensuche + Bisektion; schließt eine Seite fast genau, wird der Maßstab exakt gemacht (keine Mini-Stubs). Mehrere Kandidaten, der größte Maßstab gewinnt. Zufall deterministisch (gleich in Node und Browser).
- [x] Schritt 3: aktive Pfade = Polygonseiten; alle Höhenlinien der Grundform sind offen
- [x] Schritt 4: Universal-Molekül nach Lang: Polygon gleichmäßig einrücken (Ecken auf Winkelhalbierenden = Grate), wird ein Paar aktiv → Gusset teilt das Polygon (gleichzeitiges Schrumpfen einer Seite hat Vorrang). Scharniere = Höhenlinien je Seitenfläche. Kollineare Teilstücke werden zusammengefasst (weniger Mini-Kanten, Simulation 3–8× schneller).
- [x] Berg/Tal aus der Schichtung (Euler-Tour des flach gefalteten Baums): Grate Tal, Scharniere Berg außer an der „Rückseite“ je Knoten; Grate jenseits des Medians folgen dem Scharnier. Gussets weich. Passt es lokal nicht, werden erst die weichen Falten freigegeben, zuletzt Suche (Propagation + Höhenlinien-Ringe). In allen Tests reicht Stufe 0 (feste Zuordnung).
- [x] Netz: CP wird mit `check.js` geprüft; scheitert er, werden bis zu 4 Layouts mit anderem Startwert probiert
- [x] Simulation robuster: Triangulierung mit bester Dreiecksqualität statt Ear-Clipping, Teilschritte nach Steifigkeit, dt-unabhängige Dämpfung, Rücksprung bei Explosion; `foldFlat` probiert mehrere Faltabläufe
- [x] Oberfläche: „Muster erzeugen“ nutzt die Baum-Methode für alle Vorlagen (Info: Klappen, Maßstab, Zusatzklappen). Beim Vierbeiner Häkchen „Einfach“ = altes festes Layout (mit „Ausformen“, M7); scheitert die Baum-Methode, Rückfall auf das alte Layout. „Ausformen“ blendet sich bei Baum-Methode-CPs aus.
- Test: `test/treemaker.test.js` (Packing, Sterne) und `test/generate.test.js` (Vierbeiner, Vogel, Insekt, Zufallsbaum: Abstände, CP gültig, Dehnung < 2 %, Klappenlängen in der Grundform ±5 %). Zusätzlich lokal geprüft: 140 Zufallsbäume/zufällige Vorlagen-Parameter alle gültig.
- Grenzen:
  - Alle Blätter liegen am Rand (keine Mittelklappen) → Maßstab kleiner als optimal (Vierbeiner 0,34, Vogel 0,35, Insekt 0,26 der Papierbreite je Baumlänge)
  - Ungenutzter Papierrest wird zu Zusatzklappen (Stubs), die man einfalten muss
  - Die Feder-Simulation kann je nach Faltablauf (Regler-Tempo) im falschen lokalen Minimum landen (sichtbar als Dehnung); dann mit „Flach“ zurück und in anderem Tempo falten. Der CP selbst ist gültig.
  - Ausformen (M7) nur für das einfache Vierbeiner-Layout
  - Rechenzeit 0,2–0,6 s je Muster (Insekt am längsten)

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
- Grenzen: Umstülpen als Drehung des Lagenstapels animiert (Endlage gleich, Lagenreihenfolge nicht modelliert); Körper oben offen (V-Form); Ohren/Kopfform fehlen; nur einfaches Vierbeiner-Layout aus M5 (Häkchen „Einfach“), bei Baum-Methode-CPs ausgeblendet
- **Fertig wenn:** aus der Grundform entsteht ein erkennbares Tier in 3D

## Übergabe
- **Letzter Stand:** Branch `ccr-b3a837bb-yxqruz` (Commit nach M5b). Neue Sitzung: diesen Branch holen (`git fetch origin <branch> && git merge FETCH_HEAD`), dann weiter mit der ersten offenen Aufgabe unten.
- Arbeitsweise: Skill `.claude/skills/weiter/SKILL.md` (Befehl `/weiter`)
- Tests: `cd falt-app && npm test` (≈ 40 s, alle müssen grün sein)

## Nächste Aufgaben
Reihenfolge = Priorität. 👤 = nur am Tablet/von Hand möglich (überspringen, nur erinnern).

- [ ] **A1 👤 Tablet-Test:** APK bauen lassen (Workflow `build-falt-apk.yml`), installieren; Baum-Methode-Muster (Vogel) erzeugen, drucken (Kontrollstrecke 5 cm nachmessen), von Hand falten. Rückmeldung: nachfaltbar? Zusatzklappen störend?
- [ ] **A2 Ausformen für Baum-Methode-CPs:** M7 verallgemeinern. Klappen der Grundform aus Baum + Layout erkennen (Spitze, Scharnier am Verzweigungsknoten), je Klappe Starrkörper-Drehung um ihr Scharnier (Beine nach unten, Kopf/Schwanz/Flügel nach außen, Zusatzklappen eingeklappt). Grundform dafür starr flach berechnen (Spiegelung je Fläche wie in `shape.js`).
  - Fertig wenn: Vierbeiner, Vogel, Insekt ergeben ein erkennbares Tier in 3D; Test: keine Dehnung, alle Spitzen in der erwarteten Richtung; „Ausformen“-Knopf auch bei Baum-Methode-CPs
- [ ] **A3 Faltsimulation am Regler robust:** Dehnung beim Falten überwachen; landet die Simulation im falschen Minimum, automatisch mit anderem Ablauf neu (wie `foldFlat`) oder Grundform aus A2 als Ziel nutzen.
  - Fertig wenn: alle Vorlagen + 10 Zufallsbäume bei schnellem und langsamem Regler < 2 % Dehnung
- [ ] **A4 Spitzen im Inneren (bessere Effizienz):** Packing erlaubt innere Blätter (nicht nur Rand), Einrücken für Polygone mit inneren Spitzen; weniger Zusatzklappen.
  - Fertig wenn: Maßstab Vierbeiner/Vogel/Insekt ≥ 20 % besser als jetzt (0,34/0,35/0,26), alle M5-Tests weiter grün
- [ ] **A5 Kleinigkeiten:** Simulationstests getrennt (`npm test` schnell, `npm run test:sim` langsam); Zusatzklappen im CP farbig markieren
- [ ] **A6 Foto → Strichfigur-Vorschlag** (optional)

## Später (optional)
- Bessere Generatoren (mehr Spitzen, Effizienz)
