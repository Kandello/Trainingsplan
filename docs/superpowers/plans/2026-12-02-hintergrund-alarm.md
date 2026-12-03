# Pausen-Alarm im Hintergrund – Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Auf Romans Android-Handy kommen am Pausenende Ton und Vibration, auch bei gesperrtem Bildschirm oder anderer App; Browser und PC bleiben unverändert.

**Architecture:** Eine Capacitor-Hülle (`android-app/`) lädt die Live-Seite von GitHub Pages. Ein kleiner eigener Android-Teil (`RestAlarm`) setzt einen exakten Systemwecker und spielt zur Endzeit selbst Ton und Vibration ab. Die Web-App erkennt die Hülle über die eingefügte Capacitor-Brücke, meldet Start/Abbruch an den Wecker, verzichtet in der Hülle auf ihr eigenes Signal und meldet sich dort über das Handy-Konto an.

**Tech Stack:** Vanilla JS in `index.html`, jsdom-Tests (`tools/*.cjs`), Capacitor 9 (Node 24, JDK 21, Android SDK 37), `@capacitor-firebase/authentication` 8.7.0, Firebase JS SDK 12.19.0, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-02-hintergrund-alarm-design.md` (mit Probebau-Quellen in `docs/superpowers/specs/2026-12-02-hintergrund-alarm-probebau/`)

## Global Constraints

- App-ID `de.kandello.minmax`, App-Name „MinMax“; Firebase-Android-App `1:833112401239:android:e71a4c0e35b5a223f7ca12` existiert bereits.
- Hülle lädt `https://kandello.github.io/Trainingsplan/` (`server.url`), `allowNavigation: ["kandello.github.io"]`.
- Wecker: `setExactAndAllowWhileIdle(RTC_WAKEUP, endAt, …)`, Berechtigung `USE_EXACT_ALARM`; genau eine Pause = Wecker-Kennung `1`.
- Signal: Klingelmodus normal → Ton (`USAGE_ALARM`); lautlos/Vibration → kein Ton. Vibration immer, `USAGE_ALARM`, **1000 ms**.
- In der Hülle signalisiert nur der native Wecker; die Web-Seite ruft dort zur Endzeit weder `chime()` noch `navigator.vibrate()` auf.
- Browser/PC: Verhalten byte-gleich zu heute; alle bestehenden Tests bleiben grün.
- Kein neues Paket in der Web-App; Aufrufe gehen über `window.Capacitor.nativePromise(plugin, method, options)`.
- Signaturschlüssel nie im Repo; nur als GitHub-Actions-Geheimnis. Roman gibt nirgends einen Schlüssel ein.
- **Nichts pushen ohne Romans ausdrückliche Freigabe** (Task 4 und Task 8 sind die Freigabepunkte). Rückfragen an Roman in einfacher Sprache, Ja/Nein-Listen, keine schnell verschwindenden Meldungen ablesen lassen.
- Bauumgebung: Capacitor-CLI braucht Node ≥ 24 (`/opt/node24/bin`), Gradle braucht JDK 21 und `ANDROID_HOME`.

## Review Focus

1. Pause starten, sofort eine andere Übung starten (Ersetzen) → genau ein Wecker zur neuen Endzeit, kein Signal zur alten.
2. Seite lädt neu, während eine Pause läuft (Service-Worker-Update „Neu laden“) → Wecker bleibt/ist gesetzt, genau ein Signal.
3. App kommt nach dem Pausenende zurück in den Vordergrund → in der Hülle kein zweites Signal (heute vibriert es beim Zurückkehren).
4. Nutzer bricht die Konto-Auswahl beim Anmelden ab → kein Fehlerzustand, weiter „Anmelden“.
5. Brücke liefert Fehler (Plugin fehlt in einer alten APK) → Timer läuft trotzdem wie im Browser, mit Web-Signal als Rückfall.

---

### Task 1: Brücke zur Hülle (`NativeShell`)

**Files:**
- Modify: `index.html` (neuer Block direkt vor `var RestTimer = (function(){`, ca. Zeile 2157)
- Create: `tools/test-native-shell.cjs`

**Interfaces:**
- Produces:
  - `NativeShell.active(): boolean` – true nur, wenn `window.Capacitor`, `Capacitor.getPlatform() === "android"` und `typeof Capacitor.nativePromise === "function"`.
  - `NativeShell.call(plugin: string, method: string, options?: object): Promise<any>` – leitet an `Capacitor.nativePromise` weiter; ist die Hülle nicht aktiv, lehnt das Promise mit `Error("no-shell")` ab.
  - `NativeShell.has(plugin: string): boolean` – true, wenn `Capacitor.PluginHeaders` einen Eintrag mit `name === plugin` hat (für Rückfall bei alten APKs).

- [ ] **Step 1: Write the failing test** `tools/test-native-shell.cjs`, Abschnitt „bridge“:
  - `run({setup:w=>{}})` (ohne Capacitor): `a.get('NativeShell.active()') === false`; `a.get('NativeShell.call("RestAlarm","schedule",{}).then(()=>1,e=>e.message)')` ergibt `"no-shell"`.
  - Mit `setup` eines Fakes `w.Capacitor={getPlatform:()=>'android',PluginHeaders:[{name:'RestAlarm'},{name:'FirebaseAuthentication'}],nativePromise:(p,m,o)=>{w.__native.push([p,m,o]);return Promise.resolve(w.__answers[p+'.'+m]||{});}}` und `w.__native=[]`, `w.__answers={}`: `active() === true`; `has('RestAlarm') === true`, `has('Nope') === false`; `call('RestAlarm','cancel',{id:1})` landet als `['RestAlarm','cancel',{id:1}]` in `w.__native`.
  - Mit `getPlatform:()=>'web'`: `active() === false`.
- [ ] **Step 2: Run test to verify it fails** – aus der Repo-Wurzel `node tools/test-native-shell.cjs` (die Tests lesen `index.html` relativ zum Arbeitsverzeichnis; jsdom liegt in `tools/node_modules`, ggf. vorher `cd tools && npm ci`). Expected: FAIL, `NativeShell is not defined`.
- [ ] **Step 3: Implement `NativeShell`** im genannten Block (IIFE wie `RestTimer`, kurzer deutscher Kommentar wie im Umfeld).
- [ ] **Step 4: Run test to verify it passes** – `node tools/test-native-shell.cjs` → `PASS`; außerdem `node tools/test.cjs` und `node tools/test-rest-timer.cjs` → PASS.
- [ ] **Step 5: Commit** – `git add index.html tools/test-native-shell.cjs && git commit -m "Brücke zur Android-Hülle (NativeShell)"`

### Task 2: Pausentimer nutzt den Wecker der Hülle

**Files:**
- Modify: `index.html` (`RestTimer`: `start`, `stop`, `finish`, `resume`, ca. Zeilen 2327–2368; Kopfkommentar ca. 2148)
- Modify: `tools/test-native-shell.cjs` (Abschnitt „rest timer“)

**Interfaces:**
- Consumes: `NativeShell.active()`, `NativeShell.has()`, `NativeShell.call()` aus Task 1.
- Produces: native Aufrufe `RestAlarm.schedule({ id: 1, at: <endAt ms> })` und `RestAlarm.cancel({ id: 1 })` (Task 6 implementiert sie).

- [ ] **Step 1: Write the failing tests** (Fake aus Task 1, `Date.now` und `navigator.vibrate` wie in `tools/test-rest-timer.cjs` gestubbt; Übung `exercise` aus `test.cjs`, Pause 90 s):
  - Start: `w.__native` endet mit `['RestAlarm','schedule',{id:1,at:now+90000}]`.
  - Abbrechen (Uhrsymbol erneut tippen): letzter Aufruf `['RestAlarm','cancel',{id:1}]`.
  - Ersetzen: zweite Übung starten → letzter Aufruf `schedule` mit deren Endzeit, Kennung weiter `1`.
  - Ende per `RestTimer.tick()` nach Ablauf: `vib` bleibt `[]`, `ui.restTimer === null`, Linie bekommt `is-done`.
  - Zurückkehren nach Ende (`resume()` mit `Date.now = endAt + 200000`): `vib` bleibt `[]`, `ui.restTimer === null`.
  - Neuladen während laufender Pause (`snapshot` → neues `run`, `resume()`): erneuter `schedule`-Aufruf mit unveränderter `at`.
  - Rückfall: Fake ohne `RestAlarm` in `PluginHeaders` → Ende vibriert `[1000]` wie im Browser, kein `schedule`-Aufruf.
  - Browser (kein Fake): `node tools/test-rest-timer.cjs` unverändert grün.
- [ ] **Step 2: Run test to verify it fails** – `node tools/test-native-shell.cjs` → FAIL beim ersten `schedule`-Vergleich.
- [ ] **Step 3: Implement** in `RestTimer`: Hilfsfunktion `alarmed(): boolean` = `NativeShell.active() && NativeShell.has("RestAlarm")`; Konstante `REST_ALARM_ID = 1`. `start` → `schedule` mit `ui.restTimer.endAt`; `stop` → `cancel`; `finish` → `signal()` nur wenn `!alarmed()`; `resume` → bei laufender Pause in der Hülle erneut `schedule` (gleiche `at`). Fehler der Brücke nur `console.warn`, nie den Timer stoppen. Kopfkommentar um einen Satz zur Hülle ergänzen.
- [ ] **Step 4: Run tests** – `node tools/test-native-shell.cjs`, `node tools/test-rest-timer.cjs`, `node tools/test.cjs` → alle PASS.
- [ ] **Step 5: Commit** – `git commit -am "Pausentimer: Wecker der Android-Hülle, dort kein doppeltes Signal"` (neue Testdatei mit `git add`).

### Task 3: Anmeldung über das Handy-Konto in der Hülle

**Files:**
- Modify: `index.html` (`Sync.signIn` ca. Zeile 5454, `Sync.signOut` ca. Zeile 5472)
- Modify: `tools/test-native-shell.cjs` (Abschnitt „sign-in“)

**Interfaces:**
- Consumes: `NativeShell` (Task 1); vorhandene `M.F.signInWithCredential`, `M.F.GoogleAuthProvider.credential(idToken)` aus `vendor/firebase.js`.
- Produces: native Aufrufe `FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true })` → `{ credential: { idToken } }` und `FirebaseAuthentication.signOut()`.

- [ ] **Step 1: Write the failing tests** (`run({signedOut:true, setup})` mit Fake; im Test `a.w.MockFirebase.GoogleAuthProvider.credential = t => ({token:t})` und `a.w.MockFirebase.signInWithCredential = async (auth, c) => {…}` ergänzen, das wie `signInWithPopup` im Mock den Nutzer setzt und `c` festhält):
  - Antwort `w.__answers['FirebaseAuthentication.signInWithGoogle'] = {credential:{idToken:'tok'}}`; `Sync.signIn()` → `calls.popups === 0`, `signInWithCredential` mit `{token:'tok'}` aufgerufen, danach `Sync.state.status === 'ready'`.
  - Abbruch: `nativePromise` lehnt für `signInWithGoogle` mit `{message:'activity is cancelled by the user.'}` ab → `Sync.state.status` bleibt `'signed-out'` (kein `'error'`).
  - Anderer Fehler (`{message:'network'}`) → `'error'`.
  - `Sync.signOut()` in der Hülle → `['FirebaseAuthentication','signOut',…]` in `w.__native`.
  - Ohne Fake: bestehender Popup-Weg unverändert (`node tools/test-accounts.cjs`, `node tools/test.cjs` grün).
- [ ] **Step 2: Run test to verify it fails** – `node tools/test-native-shell.cjs` → FAIL (`calls.popups === 1`).
- [ ] **Step 3: Implement** in `Sync.signIn`: wenn `NativeShell.active() && NativeShell.has("FirebaseAuthentication")` → nativer Weg; Abbruch erkannt an `/cancel/i` in `message` oder `code` → still zurück; sonst `set("error", { error: describe(e) })`. `Sync.signOut`: in der Hülle zusätzlich nativ abmelden (Fehler ignorieren). Popup-Weg sonst unverändert.
- [ ] **Step 4: Run tests** – alle `node tools/test*.cjs`, die Sync/Anmeldung berühren (`test.cjs`, `test-accounts.cjs`, `test-new-users.cjs`, `test-native-shell.cjs`) → PASS.
- [ ] **Step 5: Commit** – `git commit -am "Anmeldung in der Android-Hülle über das Handy-Konto"`

### Task 4: Freigabepunkt 1 – Web-Teil veröffentlichen

Die Hülle lädt die Live-Seite; Tasks 1–3 müssen live sein, bevor das Handy sie testen kann. Im Browser sind sie wirkungslos.

- [ ] **Step 1:** Volle Testsuite: `for f in tools/test*.cjs; do node "$f" || echo "FAIL $f"; done` → keine `FAIL`-Zeile.
- [ ] **Step 2:** Roman fragen (einfach): „Die Änderungen an der Web-App sind fertig und getestet. Im Browser und am PC ändert sich nichts. Darf ich sie hochladen und veröffentlichen?“ Ohne Ja: anhalten.
- [ ] **Step 3:** Nach Ja: `git push -u origin claude/clever-cannon-ztk5ur`, Entwurfs-PR gegen `claude/training-documentation-app-pl65iu` (Standard- und Pages-Branch) anlegen; Roman führt zusammen oder gibt das Zusammenführen ausdrücklich frei.
- [ ] **Step 4:** Prüfen, dass die Live-Seite die Änderung hat: `curl -s https://kandello.github.io/Trainingsplan/ | grep -c "NativeShell"` → ≥ 1.

### Task 5: Dauerhafter App-Schlüssel und Firebase-Eintrag

**Files:**
- Create (nur Arbeitsverzeichnis der Sitzung, nie Repo): `minmax-release.jks`
- Create: `android-app/android/app/google-services.json` (in Task 6 eingecheckt)

**Interfaces:**
- Produces: GitHub-Actions-Geheimnisse `ANDROID_KEYSTORE_B64` (Base64 der JKS-Datei) und `ANDROID_KEYSTORE_PASSWORD`; Schlüssel-Alias `minmax`; Umgebungsvariablen für Gradle (Task 6/8): `MINMAX_KEYSTORE` (Pfad), `MINMAX_KEYSTORE_PASSWORD`.

- [ ] **Step 1:** Schlüssel erzeugen: `keytool -genkeypair -keystore minmax-release.jks -alias minmax -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=MinMax"` mit zufälligem Passwort (`openssl rand -hex 24`), Datei `chmod 600`.
- [ ] **Step 2:** SHA-1 und SHA-256 per `keytool -list -v` auslesen; mit dem Firebase-Werkzeug (`firebase_create_android_sha`) zur App `1:833112401239:android:e71a4c0e35b5a223f7ca12` hinzufügen. Ist das Werkzeug nicht angemeldet: Roman einmal per Link/Code anmelden lassen (wie im Probebau).
- [ ] **Step 3:** `firebase_get_sdk_config` für diese App → Inhalt als `google-services.json` speichern. Prüfen: enthält einen `oauth_client` mit dem neuen SHA-1 und einen mit `client_type: 3`.
- [ ] **Step 4:** Geheimnisse setzen über `gh api` (Repo-Public-Key `GET repos/Kandello/Trainingsplan/actions/secrets/public-key`, Werte mit libsodium Sealed Box verschlüsseln, z. B. `pip install pynacl`, dann `PUT repos/Kandello/Trainingsplan/actions/secrets/<NAME>`). Das ist ein Schreibzugriff auf das Repo: vorher Roman kurz um Erlaubnis fragen. Prüfen: `gh api repos/Kandello/Trainingsplan/actions/secrets --jq '.secrets[].name'` listet beide Namen.
- [ ] **Step 5:** Roman Bescheid geben, dass der alte Test-Fingerabdruck in Firebase entfernt werden kann; das Werkzeug kann nur hinzufügen. Optional, ohne Eile.

### Task 6: Android-Hülle mit Direkt-Alarm

**Files:**
- Create: `android-app/package.json`, `android-app/package-lock.json`, `android-app/capacitor.config.json`, `android-app/www/index.html` (Platzhalter „MinMax lädt …“), `android-app/scripts/make-chime.cjs`, `android-app/README.md` (Bauen in 5 Zeilen)
- Create (per `npx cap add android`): `android-app/android/**`
- Create: `android-app/android/app/src/main/java/de/kandello/minmax/RestAlarmPlugin.java`, `RestAlarmReceiver.java`; Modify: `MainActivity.java`, `AndroidManifest.xml`, `variables.gradle`, `app/build.gradle`
- Create: `android-app/android/app/src/main/res/raw/rest_chime.wav`
- Modify: `.gitignore`

**Interfaces:**
- Consumes: Aufrufnamen aus Task 2/3; `google-services.json` und Schlüssel aus Task 5.
- Produces: Capacitor-Plugin `RestAlarm` mit `schedule({id:int, at:long ms})` und `cancel({id:int})`; Gradle-Signatur aus `MINMAX_KEYSTORE`/`MINMAX_KEYSTORE_PASSWORD` (Alias `minmax`) für `debug` und `release`, wenn gesetzt; `versionCode` aus Umgebungsvariable `MINMAX_VERSION_CODE` (Standard 10), `versionName` „1.0.<versionCode>“.

- [ ] **Step 1:** `android-app/package.json` mit exakt: `@capacitor/core` 9.0.0, `@capacitor/android` 9.0.0, `@capacitor-firebase/authentication` 8.7.0, `firebase` 12.19.0; dev `@capacitor/cli` 9.0.0. `capacitor.config.json` wie im Probebau (`2026-12-02-hintergrund-alarm-probebau/capacitor.config.json`), Name „MinMax“. `PATH=/opt/node24/bin:$PATH npm install && npx cap add android`.
- [ ] **Step 2:** Aus dem Probebau übernehmen und anpassen: `RestAlarmReceiver.java` (Vibration `VibrationEffect.createOneShot(1000, VibrationEffect.DEFAULT_AMPLITUDE)` statt Muster; Protokoll in SharedPreferences entfernen), `RestAlarmPlugin.java` (nur `schedule` und `cancel`; `diag`/`nativeLog` weg), `MainActivity.java` (nur `registerPlugin(RestAlarmPlugin.class)` vor `super.onCreate`, `EdgeToEdge`; **kein** Testfeld). Manifest: `USE_EXACT_ALARM`, `VIBRATE`, `<receiver android:name=".RestAlarmReceiver" android:exported="false" />`. `variables.gradle`: `rgcfaIncludeGoogle = true`. `app/build.gradle`: Signatur/Version wie unter Interfaces, `minifyEnabled false`.
- [ ] **Step 3:** `make-chime.cjs` erzeugt `rest_chime.wav` (44,1 kHz, 16 bit mono) aus denselben Tönen wie `chime()` in `index.html`: 784 Hz ab 0 s und 1047 Hz ab 0,16 s, je 0,45 s, 20 ms Anschwellen, dann abklingend; Spitzenpegel als Parameter, Start 0,45. Skript ausführen, Datei einchecken.
- [ ] **Step 4:** App-Symbol: `icon.svg` per Playwright als 1024-px-PNG rendern und die Launcher-Icons in `android/app/src/main/res/mipmap-*` ersetzen (Werkzeug nach Wahl, kein neues Laufzeitpaket).
- [ ] **Step 5:** `.gitignore`: `android-app/node_modules/`, `android-app/android/.gradle/`, `android-app/android/**/build/`, `android-app/android/local.properties`, `*.jks`, `*.keystore`.
- [ ] **Step 6: Build** – `cd android-app && PATH=/opt/node24/bin:$PATH npx cap sync android && cd android && MINMAX_KEYSTORE=… MINMAX_KEYSTORE_PASSWORD=… MINMAX_VERSION_CODE=10 ./gradlew assembleDebug`. Expected: `BUILD SUCCESSFUL`.
- [ ] **Step 7: Verify** – `apksigner verify --print-certs` zeigt den SHA-1 aus Task 5; `aapt2 dump permissions` enthält `USE_EXACT_ALARM` und `VIBRATE`; `aapt2 dump badging` zeigt `package: name='de.kandello.minmax' versionCode='10'`; `git status` zeigt keine Bau-Ausgaben, keine `.jks`.
- [ ] **Step 8: Commit** – `git add android-app .gitignore && git commit -m "Android-Hülle mit Direkt-Alarm für das Pausenende"`

### Task 7: Testrunde 1 am Handy

- [ ] **Step 1:** APK aus Task 6 als Datei in den Chat schicken (`MinMax-Test-1.apk`). Hinweis an Roman: Probe-App vorher deinstallieren (andere Signatur).
- [ ] **Step 2:** Roman diese Liste geben, Antwort je Punkt Ja/Nein:
  1. App öffnen, oben rechts anmelden: Kommen deine Daten und dein MinMax-Plan?
  2. Pause starten, Bildschirm sperren: Ton und Vibration zur Endzeit?
  3. Pause starten, WhatsApp öffnen: Ton und Vibration zur Endzeit?
  4. Pause starten und gleich wieder antippen (abbrechen): bleibt es still?
  5. Pause bei Übung A starten, dann bei Übung B: genau **ein** Signal, zur Endzeit von B?
  6. Pause starten, App offen lassen: genau **ein** Signal (nicht doppelt)?
  7. Pause starten, Bildschirm sperren, nach dem Ende die App öffnen: kein zweites Vibrieren?
  8. Handy lautlos: nur Vibration, kein Ton?
  9. Ist der Ton angenehm laut? (zu leise / passt / zu laut)
- [ ] **Step 3:** Abweichungen beheben (Lautstärke über `make-chime.cjs`-Pegel), neu bauen, nur betroffene Punkte erneut fragen.

### Task 8: Freigabepunkt 2 – Bauen bei GitHub und Release

**Files:**
- Create: `.github/workflows/android-apk.yml`
- Modify: `README.md` (Abschnitt „Android-App“: installieren, aktualisieren, Umstieg)
- Modify: `docs/superpowers/specs/2026-11-26-pausentimer-design.md` (Abschnitt „Grenzen“: Verweis auf das neue Design)

**Interfaces:**
- Consumes: Geheimnisse aus Task 5; Gradle-Variablen aus Task 6.

- [ ] **Step 1:** Workflow: Auslöser `workflow_dispatch`; `permissions: contents: write`; Node 24, Temurin 21; `npm ci` und `npx cap sync android` in `android-app`; Schlüssel aus `ANDROID_KEYSTORE_B64` nach `$RUNNER_TEMP/minmax.jks`; `MINMAX_VERSION_CODE = 100 + github.run_number`; `./gradlew assembleRelease`; Release `android-v<versionCode>` mit APK `MinMax-<versionCode>.apk` per `gh release create`.
- [ ] **Step 2:** README-Abschnitt in einfacher Sprache (wo die APK liegt, Update = neue APK installieren, Daten bleiben; Umstieg: vorher grüner Sync-Punkt in der Web-App, sonst Datensicherung).
- [ ] **Step 3:** Roman fragen: „Darf ich den Bau-Ablauf und die Android-App hochladen und eine erste fertige Version bei GitHub bauen lassen?“ Ohne Ja: anhalten.
- [ ] **Step 4:** Nach Ja: pushen, PR aktualisieren, nach Zusammenführen in den Standard-Branch den Workflow starten (`gh api -X POST repos/Kandello/Trainingsplan/actions/workflows/android-apk.yml/dispatches -f ref=claude/training-documentation-app-pl65iu`). Expected: Release `android-v1xx` mit APK; `apksigner` auf der heruntergeladenen APK zeigt den SHA-1 aus Task 5.
- [ ] **Step 5: Testrunde 2:** Roman installiert die Release-APK über die Test-APK (Daten bleiben) und trainiert einmal echt damit. Fragen: Alles wie gewohnt? Signale zuverlässig? Danach Abschluss melden, inklusive der optionalen Aufräumpunkte (Test-Fingerabdruck in Firebase entfernen, Web-App in Chrome behalten oder löschen).
