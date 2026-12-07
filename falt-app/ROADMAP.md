# Falt-App – Meilensteine

Ziel: Android-Tablet-App, die Origami-Modelle (Tiere) automatisch entwirft,
das Crease Pattern (CP) erzeugt, prüft und in 3D faltet.
Stand: M1–M4 umgesetzt (Dez. 2026). APK-Installation am Tablet noch selbst prüfen.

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

## M5 – Automatischer CP-Generator
- Baum → Kreis-/Flusspacking (Optimierung) → Box-Pleating-CP → Prüfung (M3) → Simulation (M2)
- **Fertig wenn:** einfacher Vierbeiner-Baum ergibt gültigen CP, der sich zur Grundform faltet

## M6 – Ausdruck & Sammlung
- CP als PDF/SVG zum Ausdrucken, eigene Modelle speichern/laden
- **Fertig wenn:** generiertes Modell auf Papier nachfaltbar

## M7 – Ausformen
- Automatische Standardschritte: Spitzen verdünnen, umstülpen (Kopf, Füße)
- **Fertig wenn:** aus der Grundform entsteht ein erkennbares Tier in 3D

## Später (optional)
- Foto → Strichfigur-Vorschlag
- Bessere Generatoren (mehr Spitzen, Effizienz)
