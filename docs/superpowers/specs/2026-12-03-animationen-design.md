# Animationen – Design (abgenommen nach Probe Runde 6)

Stand 03.12.2026. Roman hat die Probeseite in sechs Runden geprüft. Dieses Dokument hält fest, was davon in die App kommt.
Die Quellen der Probe liegen in `docs/superpowers/specs/2026-12-03-animationen-probe/`. Werte in diesem Dokument haben Vorrang vor den Quellen.

## Grundsätze

- **Funktionen bleiben unberührt.** Daten, Speichern, Sync, Pläne, Pausentimer, Tauschen, Vorschläge und Verwerfen arbeiten wie heute.
  - Einzige gewollte Verhaltensänderung: **eingeloggt wird mit dem Check-Knopf** (Abschnitt 1). Roman hat das ausdrücklich so festgelegt.
- Je häufiger etwas passiert, desto dezenter ist der Effekt.
- „Bewegung reduzieren“ im System schaltet alle neuen Bewegungen ab, wie heute bei `reducedMotion()`.
- Keine neue Bibliothek außer **NumberFlow 0.6.2** für rollende Zahlen. Motion, AutoAnimate und canvas-confetti kommen **nicht** in die App.

## 1. Übungskarte: Check-Knopf

- **Reihe unten in der Karte:** Gewichtsfeld, direkt daneben ▼ ● ▲ als kompakte Leiste (jeder Knopf 46 px breit, 48 px hoch), ganz rechts der Check-Knopf.
  - Alles steht in einer Zeile, auch bei 360 px Breite.
  - Gewichtsfeld: 116 px breit, unter 400 px Breite 104 px.
- **Check-Knopf:** Kreis mit 48 px Durchmesser.
  - Anfangs nur Kontur: Rahmen 1,5 px `var(--border)`, Hintergrund `var(--surface-1)`, Haken `var(--muted)`.
  - Eingeloggt: grün gefüllt (`var(--good)`), Haken weiß.
- **▼ ● ▲ antippen:** wählt nur die Tendenz aus. Die Karte bleibt offen, es wird nichts eingeloggt. Nochmal auf dieselbe Tendenz tippen hebt die Auswahl auf, wie heute.
- **Check antippen:**
  - Ohne gewählte Tendenz wird „Halten“ still ausgewählt, ohne Aufleuchten und ohne Wackeln.
  - Bei einer Übung mit Körpergewicht reicht die Tendenz, wie heute.
  - Ist das Gewichtsfeld leer, wird die graue Vorschlagszahl übernommen und eingeloggt (Entscheidung Roman, Variante A). Die Vorschlagszahl ist das letzte Gewicht, nach ▲ um eine Stufe erhöht, nach ▼ um eine Stufe gesenkt.
  - Gibt es keinen Vorschlag (Übung noch nie trainiert) und ist es keine Körpergewichts-Übung, wird nichts eingeloggt. Das Gewichtsfeld bekommt den Fokus.
  - Sonst: eingeloggt. Dann laufen Füllung, Goldrahmen mit Glitzer und das Zuklappen (Abschnitt 3).
- **Check auf eine eingeloggte Übung:** nimmt das Einloggen zurück, die Karte bleibt offen.
- **Enter im Gewichtsfeld:** schließt nur die Eingabe ab, wie heute. Es wird nichts eingeloggt.
- **„Einheit speichern“ mit unbestätigten Einträgen:** Die heutige Nachfrage „Übung unvollständig“ bleibt.
  - Sie zählt jetzt auch Übungen mit Gewicht und Tendenz, aber ohne Check.
  - „Speichern“ loggt diese Übungen ein, fehlende Tendenz wird „Halten“.
- **Unberührt bleiben** gespeicherte Einheiten (`sessions`), Sync und „Vorschläge übernehmen“. Übernommene Vorschläge bleiben unbestätigt (blau).
- **Entwürfe aus der alten Version:** Was dort als eingeloggt galt (Gewicht und Tendenz), gilt nach dem Update weiter als eingeloggt.

## 2. Übungskarte: Aufbau

- **Whlg. und Gewicht:** eine schmale Zeile, die Beschriftung steht links neben dem Wert. Die Chips sind 30 px hoch.
- **Zugeklappte Karte:** zwischen Name und Gewicht stehen klein die Sätze × Wiederholungen, z. B. „2×6–8“ (12 px, halbfett, `var(--muted)`).
- **Eingeloggte Karte:** Eine Beschriftung ohne Wert („Gewicht“ allein) wird ausgeblendet.

## 3. Bewegungen in der Karte

- **Auf- und Zuklappen:** ohne Ruckeln, nach dem Verfahren der Probe (`flip.js`).
  - Die Karte wird von unten beschnitten, die Karten darunter rücken per Verschiebung nach. Die Inhalte blenden aus bzw. ein, die Kopf-Elemente gleiten an ihren neuen Platz.
  - Das Layout wird nur am Anfang bzw. am Ende umgestellt.
  - Von Hand (Kopf antippen): 480 ms, Kurve `cubic-bezier(.32,.72,0,1)`.
  - Nach dem Einloggen: Goldrahmen 1 s wie heute, danach Zuklappen in 600 ms mit `cubic-bezier(.65,0,.35,1)`.
  - Vorwärmen erst, wenn die Trainingsseite zum ersten Mal sichtbar ist. Auf unsichtbaren Seiten bringt es nichts, das war die Ursache des Ruckelns in Probe Runde 4.
- **Check-Füllung:**
  - Der grüne Kreis wächst von 0 auf volle Größe: 380 ms, `cubic-bezier(.34,1.56,.64,1)`.
  - Der Haken wird neu gezogen: 380 ms, 90 ms verzögert, `cubic-bezier(.65,0,.35,1)`.
  - Der Knopf federt von 0,82 auf 1.
- **Glitzer:** Während des Goldrahmens laufen Partikel entlang des Kartenrands, 1 s. Sie werden in einem eigenen Rechenstrang (Web Worker, OffscreenCanvas) gezeichnet. Geht das nicht, laufen sie im normalen Ablauf.
- **Zähler „x von N bestätigt“:** Die Zahl rollt (NumberFlow). Das neue Segment federt kurz auf: `seg-pop` 0,6 s.
- **Tauschen:**
  - Die alte Karte blendet aus (180 ms, Deckkraft auf 0, Größe auf 0,98).
  - Die neue Karte blendet ein (320 ms, `cubic-bezier(.32,.72,0,1)`, von 0,98 auf 1).

## 4. Einheit speichern

- **Funkenflug aus dem Knopf:**
  - 120 Funken als kurze Striche, normal gemalt (nicht leuchtend addiert), damit sie auf hellen Karten sichtbar bleiben.
  - Farbe kühlt von Hellgold `rgb(255,206,64)` nach Orange `rgb(222,96,14)` ab.
  - Schwerkraft und Luftwiderstand, Lebensdauer 0,45–1,15 s.
- **Fenster „Gesamtgewicht“:** ersetzt die heutige kurze Meldung „x Übungen gespeichert — Datum“.
  - Weiß, oben am Bildschirm, 340 px breit (höchstens Bildschirm minus 32 px).
  - Erscheint 350 ms nach dem Speichern und gleitet von oben herein.
  - Antippen schließt es, sonst verschwindet es nach 6 s.
  - Zeile 1 (14 px): „Training gespeichert · TT.MM.JJJJ“.
  - Zeile 2 (32 px, fett): „<Zahl> kg bewegt“. Die Zahl zählt von 0 hoch (1,2 s).
  - Zeile 3 (14 px): „<n> von <N> Übungen“.
  - Keine Erklärzeile.
  - Rechnung: Summe über die gespeicherten Übungen von Gewicht × Sätze × mittlere Wiederholungszahl, gerundet auf ganze kg. Körpergewicht zählt mit 0 kg Zusatzgewicht.

## 5. Bildschirmwechsel

- **Übersicht ↔ Trainingstag: „Schieben“.**
  - Hin: Das Training kommt von rechts herein, die Übersicht weicht 30 % nach links und dunkelt ab (Helligkeit 0,6). 0,5 s, `cubic-bezier(.32,.72,0,1)`.
  - Zurück: genau umgekehrt, 0,46 s.
  - Die ganze Seite bewegt sich als ein Stück: kein Einzel-Morph des Titels, Kopf- und Tableiste fahren mit.
- **Alle anderen Wechsel** (z. B. Übersicht ↔ Fortschritt, Trainingstag ↔ Trainingstag): seitlich deutlicher als heute.
  - Der alte Bildschirm weicht 24 % zur Seite und wird kleiner (0,94). Er ist nach 70 % der Zeit ausgeblendet, insgesamt 0,34 s.
  - Der neue gleitet aus 30 % herein (Größe 0,98 auf 1), 0,56 s, 60 ms verzögert.

## Bewusst nicht enthalten

- **Rollende Ziffern in der Pausenuhr.** Die Zeitanzeige bleibt wie heute.
- **Zahlenzeile im Fortschritt** (Bestwert, Veränderung, Einheiten). Die Probe zeigte sie nur mit Beispielwerten; sie wäre eine neue Funktion.
- **Konfetti, Goldregen, Kachel-Morph, Umblättern, „Feld grün“:** in der Probe verworfen.
