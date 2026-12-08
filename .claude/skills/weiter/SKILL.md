---
name: weiter
description: Arbeitet in einem Projekt die nächste offene Aufgabe aus der ROADMAP.md ab (Stand der letzten Sitzung holen, umsetzen, testen, committen, Roadmap + Übergabe aktualisieren, pushen) und gibt am Ende den Prompt für den nächsten Chat aus. Auch zum Einrichten dieser Arbeitsweise in einem neuen Projekt. Aufruf "/weiter", "/weiter <Projektordner>" oder "/weiter <Aufgabe, z. B. A3>".
---

# /weiter – nächste Aufgabe abarbeiten

Jede Chat-Sitzung erledigt die nächste offene Aufgabe eines Projekts und hinterlässt alles so,
dass die nächste Sitzung mit demselben Befehl weitermachen kann. Die Roadmap ist das Gedächtnis.

Argumente (optional): ein Projektordner (z. B. `falt-app`) und/oder eine Aufgaben-ID (z. B. `A3`).
Ohne Argument: das Projekt, dessen `ROADMAP.md` im Repo liegt; gibt es mehrere, das mit dem
jüngsten Commit.

## 0. Projekt ohne Roadmap? Erst einrichten
Fehlt im Projekt eine `ROADMAP.md` mit den Abschnitten unten, lege sie an (Ziel, Meilensteine
aus dem Gespräch/Code ableiten). Danach nicht weiterarbeiten, sondern Roadmap zeigen und den
Prompt aus Schritt 6 ausgeben. Pflicht-Abschnitte:

```markdown
## Übergabe
- **Letzter Stand:** Branch `<branch>` (<kurz was zuletzt passiert ist>)
- Arbeitsweise: Skill `.claude/skills/weiter/SKILL.md` (Befehl `/weiter`)
- Tests: `<Testbefehl>`

## Nächste Aufgaben
Reihenfolge = Priorität. 👤 = nur von Hand möglich (überspringen, nur erinnern).
- [ ] **A1 Titel:** was genau zu tun ist
  - Fertig wenn: prüfbares Kriterium (Test, Messwert, sichtbares Ergebnis)
```

## 1. Stand holen
1. `ROADMAP.md` lesen, besonders **Übergabe** und **Nächste Aufgaben**.
2. Steht unter „Letzter Stand“ ein anderer Branch als der aktuelle: `git fetch origin <branch>` und
   `git merge --no-edit FETCH_HEAD` in den eigenen Arbeitsbranch. Liegt der Projektordner noch gar
   nicht vor, ebenso holen. Konflikte nicht raten, sondern nachfragen.
3. Tests laufen lassen. Sind sie schon vorher rot: erst das klären (Ursache finden), nicht
   darüber hinweg bauen.

## 2. Aufgabe wählen
- Die angegebene Aufgabe, sonst die erste `- [ ]`-Aufgabe ohne 👤.
- 👤-Aufgaben davor kurz als Erinnerung nennen („Bei dir offen: …“), nicht ausführen.
- Ist die Aufgabe zu groß für eine Sitzung: in Teilschritte zerlegen, diese als Unterpunkte in
  die Roadmap schreiben und den ersten Teilschritt ganz fertig machen.
- Nur nachfragen, wenn eine echte Entscheidung des Nutzers fehlt; sonst sinnvoll selbst entscheiden
  und die Entscheidung im Abschluss nennen.

## 3. Umsetzen
- In kleinen Schritten, jeder einzeln lauffähig und getestet; nach jedem fertigen Schritt committen.
- Tests zur Aufgabe schreiben oder erweitern („Fertig wenn“ wird zum Test, wo möglich).
- Bei Oberflächen-Änderungen die App wirklich starten und ansehen (Playwright/Screenshot), nicht nur
  Unit-Tests.
- Nie Tests abschwächen oder überspringen, um grün zu werden. Grenzen ehrlich festhalten.
- Kurze Zwischenstände an den Nutzer, wenn etwas länger dauert.

## 4. Roadmap pflegen
- Erledigte Aufgabe abhaken (`- [x]`), darunter in 1–3 Zeilen: was geht, Test, Grenzen. Ist ein
  Meilenstein damit fertig, auch dort eintragen.
- Neu entdeckte Arbeit oder Folgeprobleme als neue `- [ ]`-Aufgaben mit „Fertig wenn“ an
  passender Stelle einsortieren.
- **Übergabe → Letzter Stand** auf den eigenen Branch und eine Zeile Zusammenfassung setzen.
- Stand-Zeile oben in der Roadmap aktualisieren, falls vorhanden.

## 5. Abschließen
1. Alle Tests grün (Ausgabe prüfen, nicht annehmen).
2. Committen (aussagekräftige Nachricht auf Deutsch) und auf den eigenen Arbeitsbranch pushen.
   Kein Pull Request, kein Push auf andere Branches ohne ausdrückliche Erlaubnis.

## 6. Ausgabe an den Nutzer
Kurz auf Deutsch:
- Was erledigt ist und wie es geprüft wurde; Grenzen/offene Punkte ehrlich.
- Was als Nächstes dran ist (nächste offene Aufgabe) und was beim Nutzer offen ist (👤).
- Zum Schluss der Prompt für den nächsten Chat in einem Codeblock, mit dem *eigenen* Branch:

```
Hol dir den Stand aus Branch origin/<eigener-branch> in deinen Arbeitsbranch
(git fetch origin <eigener-branch> && git merge --no-edit FETCH_HEAD).
Dann lies .claude/skills/weiter/SKILL.md und arbeite danach die nächste offene
Aufgabe aus <projekt>/ROADMAP.md ab (/weiter).
```
