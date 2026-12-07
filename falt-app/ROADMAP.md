# Falt-App – Meilensteine

Ziel: Android-Tablet-App, die Origami-Modelle (Tiere) automatisch entwirft,
das Crease Pattern (CP) erzeugt, prüft und in 3D faltet.
Technik: PWA (offline, installierbar), später optional APK. Three.js (3D), rabbit-ear (Geometrie), FOLD-Format.

## M1 – Grundgerüst
- PWA-Projekt in `falt-app/`, Querformat-Layout fürs Tablet, Touch-Gesten
- Datenmodell auf Basis FOLD (Punkte, Kanten, Berg/Tal)
- **Fertig wenn:** App installierbar, leere Arbeitsfläche + 3D-Ansicht

## M2 – Faltsimulator
- CP laden (FOLD/SVG) und in 3D falten, Regler 0–100 %, Drehen/Zoomen
- Feder-Modell wie Origami Simulator, flüssig auf dem Tablet
- **Fertig wenn:** klassischer Kranich-CP faltet sich korrekt zur Vogelbasis

## M3 – Faltbarkeits-Prüfung
- Maekawa/Kawasaki je Knoten, Fehler im CP markieren
- **Fertig wenn:** bekannte gültige/ungültige CPs richtig erkannt

## M4 – Körperbau-Editor (Baum)
- Tier-Vorlagen (Vierbeiner, Vogel, Insekt …) als Strichfigur
- Regler für Längen/Anzahl der Spitzen, optional Foto als Hintergrund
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
- Bessere Generatoren (mehr Spitzen, Effizienz), APK-Build
