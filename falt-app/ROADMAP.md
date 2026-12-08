# Falt-App – Meilensteine

Ziel: Android-Tablet-App, die Origami-Modelle (Tiere) automatisch entwirft,
das Crease Pattern (CP) erzeugt, prüft und in 3D faltet.
Stand: M1–M7 umgesetzt (M5 als einfache Variante; allgemeiner Generator M5b in Arbeit) (Dez. 2026). APK-Installation am Tablet noch selbst prüfen.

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

## M5 – Automatischer CP-Generator ✅ (einfache Variante)
- Baum → Kreis-/Flusspacking (Optimierung) → Box-Pleating-CP → Prüfung (M3) → Simulation (M2)
- [x] `js/generate.js`: Klappenlängen aus dem Baum (Beine, Schwanz, Hals+Kopf/Ohren, Körper) → Maßstab (größter, bei dem alles passt) → Box-Pleating-CP (45°/90°) → `checkFoldability`
- [x] Festes Vierbeiner-Layout: Beine in den Ecken, Schwanz/Kopf Kantenmitte, zwei Rechteck-Moleküle; Klappen = ¼ Papierbreite, Körper = Rest. Quadrat (Körper = ½) oder Rechteck (Körper frei)
- [x] Körperbau-Reiter: „Muster erzeugen“ (+ Häkchen „Quadrat“) lädt den CP in Muster-Reiter und 3D; zu lange Klappen werden als „Überschuss (einfalten)“ angezeigt
- Test: `test/generate.test.js` (CP gültig, faltet mit <2 % Dehnung, Spitzen/Hüfte/Schulter an der richtigen Stelle)
- Fehlt noch: Moleküle für beliebige Polygone ohne Stubs; Spitzen zeigen in der Grundform noch alle zur Mitte (Ausklappen → M7)

### M5b – Allgemeiner Generator nach der Baum-Methode 🟡 (in Arbeit, `js/treemaker.js`, noch nicht in der Oberfläche)
- [x] Schritt 1: Baum → Pfadlängen zwischen allen Knoten, Klappen = Blatt bis Verzweigung (Ohren eigene Klappen)
- [x] Schritt 2: Packing im Einheitsquadrat: Straf-Gradienten-Verfahren (Soft-Min) mit 24 Startpunkten, Randvorliebe, Ecken bevorzugt; danach Gauß-Newton, bis die aktiven Paare exakt gleich sind. Zusätzlich Spiegel-Bedingungen an den Papierkanten (sonst wird Papier „abgeschnitten“). Flüsse stecken in den Baumpfaden.
- [x] Schritt 3 (neu): Rand-Layout – alle Blätter in Baumreihenfolge auf dem Papierrand (`packBoundary`, Soft-Min auf dem Randparameter, Ecken bevorzugt); Ecken und Randlücken bekommen Rand-Stubs (zu beiden Nachbarn aktiv, Ansatz nie mitten in einer Klappe). Damit sind alle Höhenlinien der Grundform offen.
- [x] Schritt 4 (neu): Universal-Molekül nach Lang: Polygon gleichmäßig einrücken (Ecken auf Winkelhalbierenden = Grate), Seiten verkürzen sich, wird ein Paar aktiv → Gusset-Falte teilt das Polygon. Scharniere = Höhenlinien des Baums je Seitenfläche. Keine inneren Stubs mehr.
- [x] Berg/Tal: Constraint-Propagation (lokal flach faltbar je Knoten) + Ring-Bedingung (jede Höhenlinie ist ein flach gefalteter Ring: #Tal − #Berg = ±2); Vorzugsrichtung aus der Baumtiefe (Klappen zeigen je Tiefe abwechselnd nach links/rechts)
- [x] Test `test/treemaker.test.js`: Packing (2D und Rand) hält alle Abstände ein (3 Vorlagen + 2 Zufallsbäume); Sterne [1,1,1,1], [1,0.8,1,0.8] (Gussets), [1,1,0.5], [1,1,1] (Rand-Stubs): CP gültig, Simulation < 2 % Dehnung, Klappenlängen ±5 %
- Grenzen: Vorlagen (Vierbeiner/Insekt) scheitern noch beim Schließen von Randlücken; Vogel ergibt einen gültigen CP (Maekawa/Kawasaki/Groß-klein-groß), die Simulation faltet ihn aber nicht (ebenso Sterne ab 6 Klappen). Vermutung: die gewählte Berg/Tal-Zuordnung ist lokal gültig, aber nicht global schichtbar. „Muster erzeugen“ nutzt daher weiter das feste Vierbeiner-Layout.
- Nächste Schritte: (a) Randlücken schon im Packing schließen (Nachbarn am Rand exakt aktiv, Schlupf nur an Ecken); (b) Berg/Tal aus einer echten Schichtung (Lagenreihenfolge je Höhenlinie) berechnen statt suchen; (c) danach Oberfläche umstellen (alter Generator als Rückfall), Vogel/Insekt freigeben

- **Fertig wenn:** einfacher Vierbeiner-Baum ergibt gültigen CP, der sich zur Grundform faltet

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
- Grenzen: Umstülpen als Drehung des Lagenstapels animiert (Endlage gleich, Lagenreihenfolge nicht modelliert); Körper oben offen (V-Form); Ohren/Kopfform fehlen; nur Vierbeiner-Layout aus M5
- **Fertig wenn:** aus der Grundform entsteht ein erkennbares Tier in 3D

## Später (optional)
- Foto → Strichfigur-Vorschlag
- Bessere Generatoren (mehr Spitzen, Effizienz)
