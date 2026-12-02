# Pausentimer: Alarm auch im Hintergrund – Zielschilderung und Ideen

Stand: 2026-12-02. Entstanden im Gespräch mit Roman (Nutzer und einziger Anwender
der App bisher). Dieses Dokument ist **eine Zielschilderung mit Ideen, keine Vorgabe**. Wer es
übernimmt, soll es prüfen und darf jeden Punkt ändern, ersetzen oder verwerfen,
auch die Grundentscheidung, wenn sich etwas Besseres findet. Begründe Abweichungen
kurz gegenüber Roman. Es gibt keine Vorgaben zu Technik, Hosting oder Umfang.

Die Festlegung „Hintergrund-Alarm bewusst nicht vorgesehen" in
`2026-11-26-pausentimer-design.md` (Abschnitt „Grenzen") ist ausdrücklich
aufgehoben. Roman hat sie nicht wissentlich so entschieden.

## Anlass

Läuft die Pausenzeit einer Übung ab, während die App nicht im Vordergrund ist,
gibt es weder Ton noch Vibration. Roman will beides auch dann, wenn

- der Bildschirm aus ist und das Handy in der Hosentasche steckt,
- eine andere App offen ist (Nachrichten lesen, WhatsApp usw.),
- die App minimiert ist.

Ziel: Ton und Vibration kommen zur Endzeit zuverlässig, ohne dass die App sichtbar
sein muss.

## Ausgangslage im Code (geprüft)

- `RestTimer` in `index.html` (ab ca. Zeile 2157). Zeitbasis ist der Endzeitpunkt
  `ui.restTimer.endAt` (lokal gesichert). `tick()` läuft über `setInterval`
  (250 ms) und ruft bei Ablauf `finish()` auf, das `signal()` auslöst:
  `chime()` (Web Audio) und `navigator.vibrate(1000)`.
- Im Hintergrund drosselt oder pausiert Android Webseiten, der Intervall läuft nicht
  oder viel zu spät. Zusätzlich blockiert Chrome `navigator.vibrate` für
  nicht sichtbare Seiten. Beim Zurückkehren holt `resume()` das Signal nach, wenn das
  Ende weniger als 10 Minuten zurückliegt.
- `WakeLock` hält den Bildschirm nur im Vordergrund an und hilft nicht.
- Hosting: GitHub Pages (`https://kandello.github.io/Trainingsplan/`), Auslieferung
  per `deploy.bat` (Git-Push). Installierte PWA (`manifest.webmanifest`,
  `sw.js`, network-first). Das Firebase-Projekt `minmax-workouttracker` dient nur für
  Firestore-Sync und Anmeldung, es gibt keinen eigenen Server-Code.
- Anmeldung: Google per `signInWithPopup`, Rückfall `signInWithRedirect`
  (`index.html` ca. Zeile 5447 bis 5470). `tools/firebase-entry.js` exportiert
  `signInWithCredential` bereits.
- Tests: `node tools/test-rest-timer.cjs` (zusammen mit `tools/test.cjs`) prüft Timer,
  Vibration und Fortsetzen mit simulierter Zeit.
- Gerät laut Roman: Motorola („60 Pro", genaues Modell [fehlt]), Chrome für Android,
  Android 16 (Systemstand vom 27.10.2026). Die App läuft dort bisher als installierte
  Web-App. Roman bevorzugt eine echte App (APK) und will die Web-App auf dem Handy
  damit ersetzen. Die Akkuoptimierung kann er für die App selbst ausschalten.

## Ziele

- Ton und Vibration zur Endzeit, auch bei ausgeschaltetem Bildschirm und anderer App.
- Bestehendes Verhalten im Vordergrund und im Browser/PC bleibt erhalten.
- Kein doppeltes Signal, wenn die App im Vordergrund ist.
- Abbrechen und Neustart der Pause müssen den Hintergrund-Alarm sauber zurücknehmen.

## Nicht-Ziele

- Keine neuen Funktionen am Timer selbst (Vorwarnung, Satzzähler usw.).
- Kein Umbau der Datenhaltung oder des Syncs.
- iOS: nicht gefragt, Roman nutzt Android.
- Play-Store-Veröffentlichung: laut Roman nur ein Gedankenspiel, kein Ziel. Die
  Lösung muss nur auf Romans Handy laufen.

## Anti-Ziele

- Der Alarm bleibt wieder aus, wenn die App minimiert ist.
- Roman kann sich nach der Umstellung nicht mehr anmelden oder verliert Daten.
- Dauerhafte Hinweise oder hoher Akkuverbrauch ohne Grund.

## Betrachtete Ansätze

| | Ansatz | Zuverlässigkeit | Aufwand | Hauptnachteil |
|---|---|---|---|---|
| A | Nur Web: Audio-Datei bis zum Ende abspielen (hält die Seite wach) plus Benachrichtigung mit Vibration über den Service Worker | mittel, Browser-abhängig | klein | Medienanzeige in der Leiste, Akku, Android kann die Seite trotzdem beenden |
| B | Web-Push über Firebase (Cloud Functions + Cloud Tasks) | hoch | mittel bis hoch | Tarif Blaze mit Kreditkarte, neuer Server-Code, Firebase-CLI-Deployment |
| C | ntfy (fertiger Dienst, zeitversetzte Nachricht, bei Abbruch löschen) | hoch bis mittel | klein | zweite App auf dem Handy, Thema ist das Passwort, Internet beim Start nötig, ohne „Sofortzustellung" evtl. verzögert |
| D | Eigener Web-Push-Server (z. B. Cloudflare Worker + Durable Object, Gratis-Tarif) | hoch (ungeprüft) | mittel | eigener Code und Konto, Chrome-Verhalten im Ruhezustand ungeprüft |
| E | **Android-App als Hülle (Capacitor) mit Systemwecker** | sehr hoch | hoch | Anmeldung muss nativ werden, App muss verteilt werden |

Roman hat A und B abgelehnt und C (zweite App) nicht gewählt. Er will E. Die Möglichkeit
einer Store-Veröffentlichung war für ihn nur ein Nebengedanke.

## Ideen (nicht verbindlich)

Alles hier sind Gedanken aus dem Gespräch, keine Vorgaben. Roman hat A und B abgelehnt
und C (zweite App) nicht gewählt. Sein Wunsch ist eine echte Android-App (APK) mit
Systemwecker, also etwa E. Der Übernehmende soll prüfen, ob das die beste Lösung ist,
und darf auf C, D oder etwas anderes wechseln, wenn die Prüfung etwas ergibt, das Roman
nicht kannte.

### Ideen zur Umsetzung von E (Capacitor)

- **Alarm:** `@capacitor/local-notifications`. Beim Start der Pause eine
  Benachrichtigung zum Zeitpunkt `endAt` planen, bei Abbruch oder Neustart abbrechen.
  Eigener Benachrichtigungskanal mit Ton und Vibration (ab Android 8 am Kanal
  festgelegt). Eine Brücke nur dort, wo die Hülle läuft (`window.Capacitor`), in
  `RestTimer.start/stop/finish/resume`. Browser und PC bleiben unverändert. Im
  Vordergrund darf nichts doppelt kommen. Die Planung muss nach `resume()` und
  Neuladen stimmen (Endzeit liegt in `ui.restTimer`).
- **Exakte Wecker:** `SCHEDULE_EXACT_ALARM` oder `USE_EXACT_ALARM`. Ohne exakte Erlaubnis
  fällt das Plugin auf ungenaue Wecker zurück. Bei privater Installation ist
  `USE_EXACT_ALARM` (bei Installation erteilt) vermutlich einfacher. Die Plugin-Doku
  nennt für `allowWhileIdle` eine Begrenzung auf einmal alle 9 Minuten im Ruhemodus.
  **Ungeprüft**, am Gerät testen.
- **Anmeldung:** Google sperrt Anmeldungen in eingebetteten Ansichten (Fehler
  `403: disallowed_useragent`), das Popup geht in der App also nicht. Idee:
  `@capawesome/capacitor-firebase-authentication`, nur auf Android nativ
  (`signInWithGoogle`, dann `GoogleAuthProvider.credential(idToken)` und das vorhandene
  `signInWithCredential`). Browser und PC behalten das Popup. Einmalig: Android-App im
  Firebase-Projekt anlegen und SHA-Fingerabdruck eintragen (nur mit Zugriff auf
  Romans Firebase-Konto möglich). Das gilt auch, wenn die Seite von GitHub Pages geladen wird.
- **Web-Dateien und Updates, zwei Wege:**
  1. *Seite von GitHub Pages laden (`server.url`).* Roman bevorzugt das tendenziell:
     Web-Änderungen kommen wie bisher per `deploy.bat` sofort an, eine neue APK braucht es nur
     bei nativen Änderungen. Capacitor nennt `server.url` allerdings nur für Live-Reload
     in der Entwicklung gedacht, nicht für Produktion
     (https://capacitorjs.com/docs/config). Zu prüfen: ob die Plugin-Brücke und die
     Anmeldung mit entfernter Seite zuverlässig laufen, Offline-Betrieb über den
     Service Worker, Verhalten beim Wechsel der Seiten.
  2. *Gebündelte Web-Dateien.* Offline robust, aber jede Web-Änderung braucht eine neue
     APK. Der bestehende Service Worker und die Anzeige „Neue Version · Neu laden"
     passen dann nicht und müssten angepasst werden.
  Es gibt auch Live-Update-Plugins für Web-Änderungen ohne neue APK, **ungeprüft**.
- **APK-Verteilung:** z. B. GitHub Actions baut die signierte APK und legt sie als
  Release ab (Schlüssel als Secret). Eine neue APK mit gleicher Signatur und höherer
  `versionCode` ersetzt die alte, die Daten bleiben erhalten, Roman bestätigt nur eine
  Installationsaufforderung. Obtainium (Open-Source-App, die GitHub-Releases
  beobachtet) würde das erleichtern, Roman möchte **keine zusätzliche App** dafür.
  Dann bleibt die manuelle Installation aus dem Release. Der Signaturschlüssel muss
  sicher aufbewahrt werden: geht er verloren, ist kein Update mehr möglich, nur
  Neuinstallation (nicht synchronisierte lokale Daten nur über Export).
- **Lokale Daten:** Die App hat einen eigenen Speicher. Nicht synchronisierte Daten aus
  dem Browser müssten per Export und Import übertragen werden.
- Eine TWA (Web-App im Chrome-Gewand) hätte kein Anmeldeproblem, kann aber keinen
  Systemwecker setzen und bringt für den Alarm nichts.

### Play Store

Für Roman nur ein Gedankenspiel. Falls er später wichtig wird: geschlossener Test mit
mindestens 12 Testern über 14 Tage (private Entwicklerkonten), Datenschutzerklärung,
Datensicherheit, und offen, ob ein Pausentimer unter die Play-Ausnahme für
`USE_EXACT_ALARM` fällt.

### Risiko: Entwicklerverifizierung bei privater Installation

Google führt eine Entwicklerverifizierung für Apps auf zertifizierten Geräten ein. Start
am 30.09.2026 in Brasilien, Indonesien, Singapur und Thailand, der Rest laut Google 2027
(für Deutschland keinen Termin gefunden). Vorgesehen: ein Hobby-Konto für bis zu 20
Geräte ohne Ausweis und Gebühr sowie ein „Advanced Flow" (Entwicklermodus, Warnung,
„Trotzdem installieren"). Die Quellen widersprechen sich teils bei den Terminen. Aktuelle
Lage prüfen: https://developer.android.com/developer-verification.

## Offene Punkte

- **Motorola:** Akku-Optimierung kann Apps im Hintergrund beenden. Roman nimmt die App
  bei Bedarf selbst aus der Optimierung aus. Am Gerät testen. **Ungeprüft.**
- **Technisch:** App-ID, Ton (eigene kurze Tondatei oder Standardton), Verhalten bei
  lautlosem Handy, Zusammenspiel mit dem bestehenden Service Worker.
- Es konnte hier **nichts auf einem Handy** geprüft werden. Aussagen zum
  Android-Verhalten stammen aus Dokumentation, nicht aus eigenem Test.

## Zweites Thema: Animationen und Tech-Stack

Roman berichtet, dass die Animationen der App noch etwas ruckeln. Er wünscht sich
maximal flüssige, schicke Animationen. Die Ursache ist **nicht untersucht**. Laut
README gibt es View Transitions beim Seitenwechsel, Bottom-Sheets, Einfedern bei
Einloggen, Speichern und Hinweisen, eine Randlinie beim Pausentimer und die
Einstellung „Bewegung reduzieren" (Test: `tools/test-motion.cjs`).

Bitte prüfen und vorschlagen:

- Wo und warum es ruckelt (am Gerät messen, nicht raten), und was sich mit dem
  bestehenden Aufbau verbessern lässt.
- Ob eine Änderung oder Erweiterung des Tech-Stacks sinnvoll ist, um flüssige
  Animationen sicher zu erreichen (z. B. eine Animationsbibliothek, ein anderer
  Umgang mit der Oberfläche, oder die native App-Hülle selbst, die ohnehin entsteht).
  Das ist eine offene Frage, keine Vorgabe. Aufwand und Nutzen abwägen und Roman die
  Wahl lassen.

Das ist ein eigenes Teilprojekt, unabhängig vom Alarm. Reihenfolge und Zuschnitt
bitte mit Roman abstimmen. Falls die Wahl der App-Hülle die Animationen beeinflusst,
beides zusammen betrachten.

## Überprüfen und ändern

Der übernehmende Chat soll vor Beginn die Annahmen am Code und an der aktuellen
Dokumentation prüfen (besonders Anmeldung im WebView, exakte Wecker, Ruhemodus,
`server.url`), schauen, ob es eine einfachere oder zuverlässigere Lösung gibt,
Abweichungen mit Begründung an Roman melden und dann einen Plan schreiben.

Fest steht nur das Ziel (Alarm im Hintergrund) und Romans Szenarien. Alles andere ist
verhandelbar.
