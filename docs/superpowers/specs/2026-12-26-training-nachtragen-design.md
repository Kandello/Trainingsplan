# Training nachtragen: Entwurf

## Ziel
Ein Training, das nicht in der App protokolliert wurde, später für seinen Tag
speichern, damit Kalender, Verlauf und Vorschläge stimmen.

## Ablauf
1. Hauptbildschirm: neuer kleiner Button nur mit Icon (Kalender mit Plus) neben
   "Fortschritt".
2. Fenster: Datum (vorbelegt: gestern, keine Zukunft) und Trainingstag des
   aktiven Plans.
3. Zwei Wege:
   - "Wie letztes Mal": speichert sofort Gewichte und Tendenzen des letzten
     Trainings dieses Tages vor dem gewählten Datum.
   - "Gewichte eintragen": Liste der Übungen mit denselben Werten
     vorausgefüllt, Gewicht und Tendenz änderbar, dann speichern. Ein leeres
     Feld wird nicht gespeichert.

## Regeln (Vorschlag von Claude)
- Gibt es für Datum und Trainingstag schon eine Einheit, wird nichts
  überschrieben; Hinweis: im Trainings-Log korrigieren.
- Ohne früheres Training ist "Wie letztes Mal" gesperrt.
- Ein laufendes Training und seine Eingaben bleiben unberührt.
- Gespeichert und synchronisiert wird wie jede normale Einheit.
- Auffällige Gewichte lösen dieselbe Rückfrage aus wie beim normalen Speichern.

## Nicht enthalten
Neue Eintragsart "nur trainiert", Ändern oder Löschen (bleibt im Trainings-Log).

## Ansätze
- Eigenes Fenster (gewählt nach Vorgabe "extra Button, Auswahl"): einfach,
  laufendes Training unberührt.
- Trainingsbildschirm im Nachtrag-Modus: vertraut, aber gemeinsame
  Zwischenspeicher mit dem laufenden Training.
- Knopf im Trainings-Log: kleinster Aufwand, aber nicht auf dem Hauptbildschirm.

## Dem Bau überlassen
Aufbau des Fensters im bestehenden Stil, Tests nach dem Muster in tools/.
