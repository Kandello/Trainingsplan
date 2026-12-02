# Pausentimer: Alarm auch im Hintergrund – Übergabe und Empfehlung

Stand: 2026-12-02. Entstanden im Gespräch mit Roman (Nutzer und einziger Anwender
der App bisher). Dieses Dokument ist **eine Empfehlung, keine Vorgabe**. Wer es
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

## Empfehlung

**E als privat installierte App.** Der übernehmende Chat soll zuerst prüfen, ob E tatsächlich
die beste Lösung ist, und darf auf C, D oder etwas anderes wechseln, wenn die
Prüfung etwas ergibt, das Roman nicht kannte.

### Umsetzung: Privat installierbare App mit Systemwecker

1. **Hülle:** Capacitor (Android) mit **gebündelten Web-Dateien**. Capacitor
   beschreibt `server.url` (Seite von GitHub Pages laden) als nur für Live-Reload in
   der Entwicklung gedacht, nicht für Produktion, deshalb nicht empfohlen. Der
   bestehende Service Worker und die Anzeige „Neue Version · Neu laden" passen nicht
   zu einer gebündelten App und müssen dort abgeschaltet oder angepasst werden (prüfen).
2. **Alarm:** `@capacitor/local-notifications`. Beim Start der Pause eine
   Benachrichtigung zum Zeitpunkt `endAt` planen, bei Abbruch oder Neustart
   abbrechen. Eigener Benachrichtigungskanal mit Ton und Vibration (auf Android ab
   8 werden diese am Kanal festgelegt).
3. **Brücke:** Nur dort, wo die native Hülle läuft (`window.Capacitor` vorhanden),
   in `RestTimer.start/stop/finish/resume` die native Planung aufrufen. Im Browser
   und am PC bleibt alles wie heute. Im Vordergrund nimmt `finish()` die geplante
   Benachrichtigung zurück oder unterdrückt sie, damit nichts doppelt kommt. Die
   Planung muss auch nach `resume()` und Neuladen stimmen (Endzeit liegt in
   `ui.restTimer`).
4. **Exakte Wecker:** Die Erlaubnis `SCHEDULE_EXACT_ALARM` setzen. Ohne sie fällt
   das Plugin auf ungenaue Wecker zurück. Beim App-Start den Zustand prüfen
   (`checkExactNotificationSetting()`) und Roman bei Bedarf in die Einstellung
   führen. Die Plugin-Doku nennt für `allowWhileIdle` eine Begrenzung auf einmal
   alle 9 Minuten im Ruhemodus. Bei normalem Training ist das Handy in Bewegung,
   der Ruhemodus tritt dann nicht ein. **Ungeprüft**, auf dem Handy testen.
5. **Anmeldung:** Google sperrt Anmeldungen in eingebetteten Ansichten
   (Fehler `403: disallowed_useragent`), das Popup funktioniert in der App also nicht.
   Vorschlag: Plugin `@capawesome/capacitor-firebase-authentication`, nur auf
   Android nativ anmelden (`signInWithGoogle`, danach
   `GoogleAuthProvider.credential(idToken)` und das vorhandene
   `signInWithCredential`). Browser und PC behalten das Popup. Einmalig nötig: Android-App im
   Firebase-Projekt anlegen und den SHA-Fingerabdruck der Signatur eintragen. Das
   kann nur Roman oder jemand mit Zugriff auf sein Firebase-Konto.
6. **Verteilung und Updates:** GitHub Actions baut bei jedem Push die signierte APK
   und hängt sie an ein GitHub-Release (Schlüssel als Secret, nicht im Repo). Die Web-Version
   für den PC bleibt auf GitHub Pages. Auf dem Handy installiert Roman die APK einmal
   selbst. Für Updates empfohlen: die App Obtainium (Open Source), die GitHub-Releases
   beobachtet und neue APKs installiert, mit einer Bestätigung. Alternativ lädt
   Roman die APK manuell aus dem Release. Eine neue APK mit gleicher Signatur und
   höherer `versionCode` ersetzt die alte, die Daten bleiben erhalten. **Der Signaturschlüssel
   muss sicher aufbewahrt werden:** geht er verloren, geht kein Update mehr über die
   alte App (Neuinstallation, lokale Daten nur über Konto-Sync oder Export). Alternativen
   für Updates ohne neue APK (Live-Update-Plugins) sind **ungeprüft**, der Übernehmende
   darf sie bewerten. Eine TWA wäre die Alternative
   ohne Anmeldeproblem, kann aber keine Systemwecker setzen und bringt für den
   Alarm nichts.
7. **Lokale Daten:** Die App hat einen eigenen Speicher, nicht synchronisierte
   Daten aus dem Browser müssen per Export und Import übertragen werden. Das Konto
   hält den Rest per Sync.

### Play Store: entfällt

Roman sieht ihn nur als Gedankenspiel. Falls er später doch wichtig wird, wären nötig:
ein geschlossener Test mit mindestens 12 Testern über 14 Tage am Stück (private
Entwicklerkonten), Datenschutzerklärung, Angaben zur Datensicherheit, und die Frage,
ob ein Pausentimer unter die Play-Ausnahme für `USE_EXACT_ALARM` fällt. Für die
private Installation spielt das keine Rolle. Dann ist `USE_EXACT_ALARM` (bei
Installation erteilt, keine Rückfrage an Roman) vermutlich die einfachere Wahl als
`SCHEDULE_EXACT_ALARM`. **Am Gerät prüfen.**

### Risiko: Entwicklerverifizierung bei privater Installation

Google führt eine Entwicklerverifizierung für Apps auf zertifizierten Android-Geräten
ein. Der Start war am 30.09.2026 in Brasilien, Indonesien, Singapur und Thailand, der
Rest folgt laut Google 2027 (für Deutschland keinen Termin gefunden). Vorgesehen sind
ein Hobby-Konto für bis zu 20 Geräte ohne Ausweis und Gebühr sowie ein „Advanced Flow"
(Entwicklermodus, Warnung, „Trotzdem installieren"). Die Angaben der Quellen
widersprechen sich teils bei den Terminen. Der Übernehmende soll die aktuelle Lage
prüfen und einplanen, ob und wann Roman die App registrieren muss, siehe
https://developer.android.com/developer-verification.

## Offene Fragen

- **Motorola:** Herstellerseitige Akku-Optimierung kann Apps im Hintergrund
  beenden. Roman nimmt die App bei Bedarf selbst von der Optimierung aus. Auf dem Gerät
  testen. **Ungeprüft.**
- **Technisch, vom Übernehmenden zu klären:** `server.url` oder gebündelt, App-ID,
  Ton (eigener kurzer Ton als Datei oder Standard-Benachrichtigungston), Verhalten
  bei lautlosem Handy, Zusammenspiel mit dem bestehenden Service Worker.
- Es konnte hier **nichts auf einem Handy** geprüft werden. Alle Aussagen zu
  Android-Verhalten stammen aus Dokumentation, nicht aus eigenem Test.

## Überprüfen und ändern

Der übernehmende Chat soll vor Beginn

1. diese Annahmen am Code und an der aktuellen Dokumentation prüfen (insbesondere
   Anmeldung im WebView, exakte Wecker, Ruhemodus),
2. prüfen, ob eine einfachere oder zuverlässigere Lösung existiert,
3. Abweichungen mit Begründung an Roman melden und dann einen Plan schreiben.

Was feststeht: das Ziel (Alarm im Hintergrund) und Romans Szenarien. Alles andere
ist verhandelbar.
