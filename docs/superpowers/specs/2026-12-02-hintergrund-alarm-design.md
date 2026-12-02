# Pausen-Alarm im Hintergrund – Design

Stand: 2026-12-02. Ersetzt die Zielschilderung gleichen Namens auf dem Branch
`ccr-41642cdb-e7ujav`. Hebt den Abschnitt „Grenzen“ (kein Hintergrund-Alarm) in
`2026-11-26-pausentimer-design.md` auf.

## Anlass und Ziel

Endet eine Pause, während die App nicht sichtbar ist (Bildschirm aus, andere App
offen, App minimiert), kommen weder Ton noch Vibration. Android legt Webseiten im
Hintergrund schlafen; erst beim Zurückkehren holt `RestTimer.resume()` das Signal
nach. Roman (einziger Nutzer, Motorola Edge 60 Pro, Android 16) will das Signal
zur Endzeit, egal wo das Handy gerade ist.

Lösung: Die Web-App läuft auf dem Handy künftig in einer kleinen Android-App
(Hülle). Die Hülle stellt einen Systemwecker, der zur Endzeit Ton und Vibration
selbst abspielt.

## Ziele

- Pausenende auf dem Handy pünktlich mit Ton und Vibration, auch bei gesperrtem
  Bildschirm, anderer App im Vordergrund oder minimierter App.
- Handy lautlos: kein Ton, aber Vibration. „Bitte nicht stören“: Vibration
  trotzdem (Romans Wunsch; Ton folgt dem Lautlos-Schalter).
- Abbrechen und Neustart der Pause nehmen den Wecker sauber zurück bzw. setzen
  ihn neu. Genau ein Signal pro Pause, auch im Vordergrund und nach dem
  Zurückkehren.
- Browser und PC verhalten sich unverändert.
- Web-Änderungen kommen weiter per `deploy.bat` an, ohne neue APK.

## Nicht-Ziele

- Neue Timer-Funktionen (Vorwarnung, Satzzähler, Benachrichtigung in der Leiste).
- Umbau von Datenhaltung oder Sync.
- iOS, Play Store.
- Animationen und ein möglicher Neubau mit React: eigenes Vorhaben danach.

## Anti-Ziele

- Der Alarm bleibt aus, sobald die App minimiert ist.
- Roman kann sich in der App nicht anmelden oder verliert Daten.
- Doppeltes Signal (Hülle und Web-Seite gleichzeitig).
- Dauerhafte Hinweise in der Statusleiste oder spürbarer Akkuverbrauch.

## Ergebnisse des Probebaus (am Gerät, 2026-12-02)

Wegwerf-APK (Capacitor 9, lädt `https://kandello.github.io/Trainingsplan/`,
Testfeld per eingefügtem Skript). Die entscheidenden Quellen liegen ohne
Passwörter in `2026-12-02-hintergrund-alarm-probebau/`:
`RestAlarmReceiver.java` (Ton über `MediaPlayer` mit `USAGE_ALARM` nur bei
Klingelmodus normal, Vibration über `VibratorManager` mit
`VibrationAttributes.USAGE_ALARM`, `goAsync()` und 2,5 s Haltezeit),
`RestAlarmPlugin.java` (Wecker setzen/löschen, Diagnose), `MainActivity.java`,
Manifest, Gradle-Datei, Capacitor-Konfiguration und das Testfeld. Diese
Umsetzung des Empfängers ist am Gerät bestätigt und soll übernommen werden.

| Prüfung | Ergebnis |
|---|---|
| Android-Funktionen auf der entfernten Seite erreichbar | ja |
| Systemwecker bei gesperrtem Bildschirm | pünktlich auf die Sekunde |
| Weg 1: fertiger Baustein `@capacitor/local-notifications` | Benachrichtigung kam, aber stumm, weil das Handy lautlos + „Bitte nicht stören“ war |
| Weg 2: eigener Direkt-Alarm, Handy normal | Ton und Vibration |
| Weg 2: Handy lautlos + „Bitte nicht stören“, Akku-Optimierung an | nur Vibration, wie gewünscht |
| Google-Anmeldung über `@capacitor-firebase/authentication` + `signInWithCredential` (JS-SDK) | Erfolg |
| Start ohne Internet (Service Worker in der Hülle) | App startet |
| Abbrechen/Neustart des Direkt-Alarms | **nicht getestet** |

Gerät laut Diagnose: Android 16, motorola edge 60 pro. Auffällig: Roman hielt das
Handy für laut; tatsächlich standen Klingelton und Benachrichtigung auf 0 und
„Bitte nicht stören“ war an (vermutlich ein Zeitplan am Abend). Genau dieser Fall
spricht für Weg 2.

## Betrachtete Ansätze

| | Ansatz | Ergebnis |
|---|---|---|
| A | Nur Web (Audio wachhalten, Benachrichtigung über Service Worker) | von Roman verworfen, unzuverlässig |
| B | Web-Push (Firebase Functions, eigener Push-Server, ntfy) | von Roman verworfen (Server, Kosten, zweite App) |
| C | Hülle + fertiger Benachrichtigungs-Baustein | zuerst gewählt, nach Probebau verworfen: bei lautlos oder „Bitte nicht stören“ keine Vibration, nur an/aus-Vibration, Lautstärke = Benachrichtigungslautstärke |
| **D** | **Hülle + eigener Direkt-Alarm (wie die Uhr-App)** | **gewählt**: erfüllt den Lautlos-Wunsch, unabhängig von Benachrichtigungsregeln, rund 100 Zeilen Java, am Gerät bestätigt |

Web-Dateien: Laden von GitHub Pages (`server.url`) gewählt statt Bündeln in der
APK. Capacitor nennt `server.url` „nicht für den Echtbetrieb“; im Probebau liefen
Brücke, Anmeldung und Offline-Start trotzdem. Vorteil: Web-Änderungen ohne neue
APK, der Hinweis „Neue Version · Neu laden“ bleibt gültig. Bekannter Preis: Jedes
Skript auf `kandello.github.io` erreicht die Android-Funktionen (nur Romans eigene
Seiten). Rückfallweg, falls es später hakt: Web-Dateien bündeln, Wecker-Teil bleibt
gleich.

## Festlegungen

### Von Roman entschieden
- Android-App als Hülle, Web-App als Inhalt; Seiten von GitHub Pages.
- Direkt-Alarm statt Benachrichtigung.
- Ton folgt dem Lautlos-Schalter, Vibration kommt immer.
- Verteilung als APK zur Installation von Hand; keine Zusatz-App (kein Obtainium).

### Vom Umsetzer festgelegt (korrigierbar)
- **App-ID** `de.kandello.minmax`, Name „MinMax“. Bereits in Firebase als
  Android-App „MinMax Android“ eingetragen (mit Fingerabdruck des Test-Schlüssels).
- **Wecker:** `AlarmManager.setExactAndAllowWhileIdle(RTC_WAKEUP, endAt, …)` mit
  `USE_EXACT_ALARM` (bei eigener Installation automatisch erteilt). Laut AOSP sind
  damit 72 Wecker pro Stunde im Ruhezustand erlaubt; Pausen alle 1–3 min liegen
  darunter. Eine Pause = ein Wecker mit fester Kennung; Neustart überschreibt,
  Abbrechen löscht.
- **Signal im Empfänger:** Klingelmodus normal → kurzer Ton (derselbe
  Zwei-Ton-Klang wie in der Web-App, als Datei) über den Wecker-Kanal
  (`USAGE_ALARM`, folgt der Wecker-Lautstärke); lautlos oder Vibration → kein Ton.
  Vibration immer, `USAGE_ALARM`, 1 s wie bisher.
- **Kein doppeltes Signal:** In der Hülle übernimmt ausschließlich der native
  Wecker Ton und Vibration, auch im Vordergrund. Die Web-Seite zeichnet weiter die
  Linie und blendet sie aus, ruft aber in der Hülle weder `chime()` noch
  `navigator.vibrate()` zur Endzeit auf, und `resume()` meldet in der Hülle nichts
  nach. Begründung: Ein Signalgeber, keine Absprache zwischen zwei Uhren nötig.
- **Verbindung Web ↔ Hülle:** Nur dort, wo die Hülle läuft (Erkennung über das von
  Capacitor eingefügte `window.Capacitor` mit Plattform `android`), ruft
  `RestTimer.start` den Wecker auf, `stop` löscht ihn. Kein neues Paket in der
  Web-App nötig; der Aufruf geht direkt über die eingefügte Brücke. Browser/PC:
  unverändert.
- **Laufende Pause nach Neuladen:** Der Wecker lebt in Android weiter, auch wenn
  die Seite neu lädt; die Seite muss ihn nicht neu setzen. Ist er beim Laden schon
  abgelaufen, hat Android bereits signalisiert.
- **Anmeldung:** In der Hülle ersetzt der Anmelde-Knopf das Popup durch
  `FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true })` und dann
  `signInWithCredential(auth, GoogleAuthProvider.credential(idToken))` im
  vorhandenen Firebase-SDK. Browser/PC behalten das Popup. `tools/firebase-entry.js`
  exportiert `signInWithCredential` bereits; `GoogleAuthProvider.credential` ist
  vorhanden. Abmelden meldet auch nativ ab.
- **Signaturschlüssel:** neuer, dauerhafter Schlüssel für die echte App. Der
  Umsetzer erzeugt ihn in seiner Sitzung, hinterlegt ihn verschlüsselt als
  GitHub-Actions-Geheimnis (per `gh api`) und trägt seinen Fingerabdruck in Firebase
  ein (Firebase-Zugang über das Firebase-Werkzeug, Roman meldet sich dafür einmal
  an); der Fingerabdruck des Test-Schlüssels wird danach entfernt. Ohne Schlüssel
  keine Updates, nur Neuinstallation plus einmal Anmelden (abgeglichene Daten
kommen zurück). Deshalb keine Sicherungskopie bei Roman; der Schlüssel liegt nur
bei GitHub. Roman gibt den Schlüssel nirgends ein.
- **Testen am Gerät:** Während der Umsetzung baut der Umsetzer Test-APKs in seiner
  Sitzung und schickt sie Roman als Datei in den Chat (hat im Probebau
  funktioniert). Höchstens zwei Testrunden mit kurzer Ja/Nein-Liste: 1) Wecker
  setzen, abbrechen, neu starten, lautlos; 2) fertige App mit Anmeldung und
  echtem Training. Roman prüft und meldet; Fragen in einfacher Sprache, ohne
  Bildschirm-Ablesen schneller Meldungen.
- **Bauen und Verteilen:** Das Android-Projekt liegt im Repo im Ordner
  `android-app/` (Schlüssel nie im Repo; Bau-Ausgaben in `.gitignore`, weil
  `deploy.bat` `git add -A` ausführt). Ein GitHub-Actions-Ablauf baut auf Knopfdruck
  die signierte APK und hängt sie an ein Release. Neue APK nur bei Änderungen an der
  Hülle; Version wird hochgezählt, Daten bleiben bei Updates erhalten.
- **Umstieg von der Web-App:** Vor dem Wechsel in der Chrome-Web-App prüfen, dass
  alles abgeglichen ist (grüner Sync-Punkt); sonst Datensicherung herunterladen und
  in der App einspielen. Die Web-App in Chrome kann danach bleiben oder weg.
- **Akku:** Im Probebau lief der Wecker mit eingeschalteter Akku-Optimierung. Nur
  falls Alarme im Alltag ausbleiben: App auf „Nicht eingeschränkt“ stellen.

## Einschränkungen und Risiken

- `server.url` ist von Capacitor nicht für den Echtbetrieb vorgesehen; künftige
  Capacitor-Versionen könnten es einschränken. Rückfallweg siehe oben.
- Motorola beendet Hintergrund-Apps überdurchschnittlich oft; ein „Stoppen
  erzwingen“ löscht Wecker. Im Probebau kein Problem.
- Entwicklerverifizierung für privat installierte Apps: in Deutschland frühestens
  2027. Installation per Kabel bleibt ausgenommen; ein kostenloses Hobby-Konto ist
  verfügbar. Vor 2027 erneut prüfen.
- Capacitor 9 braucht zum Bauen Node 24 und JDK 21.

## Für den Umsetzer offen

- Genaue Lautstärke/Länge des Tons in der Datei (Web-Klang ist leise; auf dem
  Wecker-Kanal am Gerät abstimmen).
- Ob der Empfänger zusätzlich kurz das Display einschaltet: nein, nicht gewünscht
  (kein Ziel).
- Testabdeckung: bestehende `tools/test-rest-timer.cjs` um den Hüllen-Fall
  erweitern (Brücke simulieren: Wecker setzen/löschen, kein Web-Signal in der
  Hülle, Browser unverändert). Abbrechen/Neustart am Gerät prüfen.
- Splash-Bildschirm und Icon der App aus `icon.svg` ableiten.
