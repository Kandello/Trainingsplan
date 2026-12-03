# Animationen – Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Die in Probe Runde 6 abgenommenen Bewegungen kommen in die App. Dazu gehört der neue Check-Knopf zum Einloggen. Alle anderen Funktionen bleiben unverändert.

**Architecture:**
- Alles Sichtbare kommt als CSS und kleine Funktionen in `index.html` (ein Inline-Skript im ES5-Stil, `var`/`function`, wie im Umfeld).
- Zwei neue Dateien werden per `<script defer>` geladen und erst beim Aufruf abgefragt; fehlen sie, läuft die App ohne den Effekt:
  - `glitter.js`: eigener Code; Partikel in einem Web Worker.
  - `vendor/number-flow.js`: gebündelte Bibliothek.
- Die jsdom-Tests laden diese Dateien nicht. Sie prüfen deshalb den Rückfall ohne Effekt, dort bleiben die Texte gleich.

**Tech Stack:**
- Vanilla JS/CSS in `index.html`
- Web Animations API, View Transitions
- Canvas2D + OffscreenCanvas im Worker
- NumberFlow 0.6.2, gebündelt mit esbuild 0.25.12 (in `tools/` vorhanden)
- Tests: jsdom (`tools/*.cjs`), Playwright für `tools/test-transition.cjs`

**Spec:** `docs/superpowers/specs/2026-12-03-animationen-design.md`. Die Probe-Quellen als Vorlage liegen in `docs/superpowers/specs/2026-12-03-animationen-probe/` (`flip.js`, `glitter-engine.js`, `glitter.js`, `app3.js`, `probe3.css`).

## Global Constraints

- **Funktionen bleiben unberührt:** `sessions`, Sync (`Sync.push`, `Sync.pushPlan`), Pläne, Tauschen (`swapExercise`), Vorschläge, Verwerfen, Pausentimer (`RestTimer`) und Ausreißer-Nachfrage ändern ihr Verhalten nicht.
  - Einzige gewollte Änderung: Einloggen nur über den Check-Knopf (Task 1).
- `reducedMotion()` true → keine neue Bewegung, Zustände wechseln sofort (wie heute).
- Ohne `Element.prototype.animate`, ohne `window.Glitter`, ohne `customElements.get("number-flow")`: sofortiger Zustandswechsel bzw. reiner Text, kein Fehler.
- Keine weiteren Bibliotheken: kein Motion, kein AutoAnimate, kein canvas-confetti.
- Kurven: GLIDE `cubic-bezier(.32,.72,0,1)`, SOFT `cubic-bezier(.65,0,.35,1)`, Feder-Pop `cubic-bezier(.34,1.56,.64,1)`.
- Kommentare kurz und deutsch, wie im Umfeld. Kein `console.log` im Endstand.
- Bestehende Tests bleiben grün. Wo ein Test heute per Tendenz-Tippen einloggt, folgt künftig ein Klick auf `.ex-confirm`. Das ist die gewollte Verhaltensänderung. Keine Prüfung wird abgeschwächt oder entfernt.
- Tests laufen aus der Repo-Wurzel: `node tools/<datei>.cjs` (einmalig vorher `cd tools && npm ci`).
- **Nichts pushen ohne Romans ausdrückliche Freigabe.** Rückfragen an Roman in einfacher Sprache, als Ja/Nein-Fragen.

## Review Focus

1. **Laufendes Training beim Update:** Ein Entwurf aus der alten Version hat Gewicht und Tendenz, aber kein `ok`. Er muss nach dem Update eingeloggt bleiben und darf nicht als „unvollständig“ nachgefragt werden. → Test in Task 1.
2. **Check während des Goldrahmens erneut antippen** (also zurücknehmen): Der Goldrahmen bricht ab, die Karte bleibt offen und klappt nicht verspätet zu. → Test in Task 1.
3. **Kopf antippen, während das Zuklappen läuft:** Die Karte springt sauber in den neuen Zustand. Keine hängenden Verschiebungen an den Karten darunter. → Test in Task 3.
4. **Android-Zurück im Training:** Das Zurück läuft über `stepBack()` → `goTo("overview")` und nutzt deshalb „Schieben zurück“, nicht den alten Übergang. → Test in Task 8.
5. **Speichern mit einer Körpergewichts-Übung:** Das Gesamtgewicht zählt sie mit 0 kg. Die Anzeige zeigt keine `NaN`. → Test in Task 6.

---

### Task 1: Check-Knopf und Einlog-Regel

**Files:**
- Modify: `index.html`
  - `buildExercise` (ca. 2502–2760): Haken-Span `.ex-check` → Knopf `.ex-confirm`; Tendenz-Klick; Enter
  - `isLogged` (2944)
  - `saveDay` (3215–3246)
  - `commitDay` Reset (3305–3326)
  - Laden der Entwürfe (1759–1790)
  - CSS um Zeile 878 (`span.ex-check`)
- Create: `tools/test-confirm-button.cjs`
- Modify (Tests, nur Klick auf `.ex-confirm` nach dem Tendenz-Klick ergänzen):
  - `tools/test.cjs`
  - `tools/test-training-view.cjs`
  - `tools/test-gold-frame.cjs` (Helfer `confirm`)
  - `tools/test-motion.cjs`
  - `tools/test-stale-instance.cjs`
  - `tools/test-training-resume.cjs`
  - `tools/preview.cjs`
  - `tools/preview-navigation.cjs`

**Interfaces:**
- Produces:
  - Entwurfsfeld `drafts[exId].ok === true` = vom Nutzer bestätigt. Andere Werte fehlen; nicht bestätigt heißt: Schlüssel gelöscht.
  - `isLogged(exId)`: wie heute **und** `d.ok === true`.
  - Knopf `button.ex-confirm` als letztes Kind von `.ex-body` (nach `.seg`), Klasse `is-on` = eingeloggt, `aria-pressed` `"true"`/`"false"`, `aria-label` „Eintragen — <Name>“. Inhalt: dasselbe Haken-SVG, `path` mit `pathLength="1"`.
  - `migrateDraftsOk()`: setzt einmalig `ok = true` bei Entwürfen, die nach alter Regel eingeloggt waren (`t` gesetzt und (Gewicht parsebar oder `only` oder Übung mit Körpergewicht)). Merker: `store` unter `K_DRAFTS_OK = "trainingsplan.v1.draftsOk"`.
    - Wird überall aufgerufen, wo `drafts` aus `store` gelesen wird (Start und Neuladen einer eingefrorenen Instanz).

- [ ] **Step 1: Write the failing test** `tools/test-confirm-button.cjs` (Aufbau wie `test-gold-frame.cjs`; `run({local:[record]})`, `showTab("total")`, Helfer `type(id, v)` per `input`-Event):
  - Gewicht `50` tippen, Tendenz ▲ → `isLogged(exercise) === false`, Karte ohne `is-done`, `#summary-title-total` → `"0 von 7 bestätigt"`.
  - `.ex-confirm` klicken → `isLogged === true`, `drafts[exercise].t === "up"`, Titel `"1 von 7 bestätigt"`, `.ex-confirm` hat `is-on`.
  - Zweite Übung: Gewicht `12,5`, ohne Tendenz `.ex-confirm` → `drafts[secondExercise].t === "hold"`, `isLogged === true`.
  - Übung mit Verlauf, Feld leer: `.ex-confirm` → `drafts[id].w === placeholderOf(id)` (graue Vorschlagszahl = `suggestionOf`), `drafts[id].auto` fehlt, `isLogged === true`.
  - Normale Übung **ohne** Verlauf (`suggestionOf(id) === null`), Feld leer: `.ex-confirm` → `isLogged === false` und `document.activeElement` ist ihr Gewichtsfeld.
  - Übung mit Körpergewicht (wie `pull` in `test-training-view.cjs`) ohne Gewicht: `.ex-confirm` → `confirmedEntry(pull).w === 0`.
  - Eingeloggte Übung: `.ex-confirm` erneut → `isLogged === false`, keine Klasse `is-collapsed`, `is-celebrating` false. Nach 1900 ms weiter nicht `is-collapsed` (Review Focus 2).
  - Eingeloggte Übung, dieselbe Tendenz erneut tippen (abwählen) → `drafts[id].ok === undefined`.
  - Enter (`keydown` `key:"Enter"`) im Feld mit Gewicht und Tendenz → `isLogged === false`.
  - `run({drafts:{[exercise]:{w:"50",t:"up"}}})` (alte Version) → `isLogged(exercise) === true`, `openEntriesOf(dayById("total")).length === 0` (Review Focus 1).
  - Gewicht + Tendenz ohne Check, dann `saveDay(dayById("total"))` → `#confirm-dialog` offen. Bestätigen → `sessions[0].entries[exercise].t === "up"`.
- [ ] **Step 2: Run test to verify it fails** – `node tools/test-confirm-button.cjs` → FAIL: kein `.ex-confirm`.
- [ ] **Step 3: Implement in `index.html`**
  - **Knopf statt Span:** `.ex-check` entfällt, `.ex-confirm` wie oben. Klick:
    1. Eingeloggt → `ok` löschen, `openCards[id] = true`, laufenden Goldrahmen abbrechen (`stopCelebration`).
    2. Sonst Feld leer: gibt es `suggestionOf(id)`, wird `fmtKg(s.w)` als Gewicht übernommen (`input.value` und `entry.w`, `auto`/`sug`/`only` löschen). Gibt es keinen Vorschlag und ist es keine Körpergewichts-Übung → `input.focus()`, Ende.
    3. Sonst `t` fehlt → `t = "hold"` und Leiste nachziehen. Dann `ok = true`, `confirmed()`.
    4. Danach jeweils `saveDrafts()`, `syncCheck()`, `updateSaveBar(dayId)`.
  - **Tendenz-Klick:** ruft `confirmed()` nicht mehr auf. Wird die Tendenz abgewählt (`next === null`), `ok` löschen.
  - **`syncCheck`:** schaltet `is-on`/`aria-pressed` des Knopfs statt `check.hidden`. `pop(check, …)` in `syncCollapse` zielt auf den Knopf; `buzz(12)` bleibt.
  - **`saveDay`:**
    - Listen-Text: kein Gewicht und keine Körpergewichts-Übung → „ohne Gewicht“; sonst mit Tendenz → Glyphe + Bezeichnung aus `TRENDS`; sonst „● Halten“.
    - Nach „Speichern“ zusätzlich `d.ok = true`.
  - **`commitDay`-Reset:** Knopf zurücksetzen (`is-on` weg, `aria-pressed="false"`).
  - **CSS:** Knopf 48 px rund, Kontur/Füllung laut Spec Abschnitt 1. Die Füll-Animation folgt in Task 4, hier nur der Endzustand.
- [ ] **Step 4: Bestehende Tests anpassen** – In den oben genannten Dateien nach jedem Tendenz-Klick, der heute einloggen soll, `.ex-confirm` klicken. `test-stale-instance.cjs` klickt heute `.ex-check`: durch `.ex-confirm` ersetzen. Erwartete Werte bleiben gleich.
- [ ] **Step 5: Run tests** – `node tools/test-confirm-button.cjs`, `node tools/test.cjs`, `node tools/test-training-view.cjs`, `node tools/test-gold-frame.cjs`, `node tools/test-motion.cjs`, `node tools/test-stale-instance.cjs`, `node tools/test-training-resume.cjs` → alle `PASS`.
- [ ] **Step 6: Commit** – `git add index.html tools/*.cjs && git commit -m "Check-Knopf: Einloggen nur per Haken, Tendenz wählt nur aus"`

### Task 2: Kartenaufbau

**Files:**
- Modify: `index.html`
  - `buildExercise` (Kopf ca. 2546–2551, Tag-Zeile 2566–2569)
  - CSS-Blöcke `.ex-tags`/`.tag-col`/`.tag-lbl`, `.ex-body`/`.ex-line`/`.seg`/`.wfield` (am Ende der CSS-Überschreibungen anfügen)
- Test: `tools/test-training-view.cjs` (neuer Abschnitt am Ende)

**Interfaces:**
- Produces: `span.ex-head-reps` im Kopf direkt nach `.ex-name`, Text = Text von `specBtn` (z. B. `2×6–8`). Sichtbar nur bei `.ex.is-collapsed`.

- [ ] **Step 1: Write the failing test** (Abschnitt in `test-training-view.cjs`): `.ex-head-reps` der ersten Übung existiert, sein Text ist gleich dem Text von `.ex-tags .spec-chip`. Nach Ändern der Sätze über den Spec-Dialog (wie im bestehenden Abschnitt „combined sets/reps“) stimmt er wieder überein.
- [ ] **Step 2: Run** `node tools/test-training-view.cjs` → FAIL.
- [ ] **Step 3: Implement** – Span erzeugen. CSS laut Spec Abschnitt 1 und 2:
  - Zeile nicht umbrechen; `.seg` mit `flex:0 0 auto`, Knöpfe 46 px; `.ex-confirm` mit `margin-left:auto`; Gewichtsfeld 116 px bzw. 104 px unter 400 px.
  - `.ex-tags`: `margin:4px 0 6px 32px`, `gap:12px`, `.tag-col` in einer Reihe; Chips `min-height:30px`, `::before` mit `inset:1px 0`.
  - `.ex-head-reps`: 12 px, 600, `var(--muted)`, `margin-left:6px`.
  - `.ex.is-done .tag-col:has(.suggest)`: ausgeblendet.
- [ ] **Step 4: Run** `node tools/test-training-view.cjs`, `node tools/test.cjs` → PASS. Außerdem Sichtprüfung bei 360 px und 412 px Breite (`node tools/preview.cjs`): alles in einer Zeile, nichts überlappt.
- [ ] **Step 5: Commit** – `git commit -am "Übungskarte: schmale Whlg./Gewicht-Zeile, Wiederholungen im zugeklappten Kopf"`

### Task 3: Ruckelfreies Auf- und Zuklappen (`CardFold`)

**Files:**
- Modify: `index.html`
  - neuer Block vor `function buildExercise`
  - `syncCollapse`/`startCelebration` (2642–2677)
  - CSS 821–844 (`.ex-more` mit `grid-template-rows`-Übergang und `.ex.is-closing`-Polster entfernen bzw. ersetzen)
  - `showTab` (5708) für das Vorwärmen
- Test: `tools/test-gold-frame.cjs` (erweitern), `tools/test-card-fold.cjs` (neu, Playwright wie `test-transition.cjs`)

**Interfaces:**
- Produces:
  - `var CardFold = { run: function(card, collapse, ms, easing) → { settle: function() }, settleAll: function(), warmUp: function(list) }` – Verfahren 1:1 aus Probe `flip.js`:
    - Beschneiden `inset(-40px 0 Δpx 0 round 16px)`; Geschwister per `translateY`; Inhalt `.ex-more-in` ein- bzw. ausblenden.
    - Kopf-Elemente gleiten an den neuen Platz, nur einseitig vorhandene werden eingeblendet bzw. ausgeblendet (auch `.ex-head-reps`).
    - Klasse `is-collapsed`: beim Aufklappen sofort, beim Zuklappen erst in `settle()`.
  - `var EASE_GLIDE`, `var EASE_SOFT` (Werte aus Global Constraints).
- Consumes: `reducedMotion()`.

- [ ] **Step 1: Write the failing test** `tools/test-card-fold.cjs` (Playwright, 390×844, Server wie `test-transition.cjs`), Training „total“ offen:
  - Kopf der 2. Übung antippen → sofort danach `getAnimations().length > 0` an der Karte, nach 600 ms `is-collapsed` und `getAnimations().length === 0` an Karte und Geschwistern.
  - Erneut antippen, nach 100 ms nochmal antippen (Review Focus 3) → nach 700 ms Zustand „offen“, keine laufenden Animationen, alle Geschwister ohne `transform`.
  - Dauer manuelles Zuklappen 430–700 ms (gemessen bis `is-collapsed`).
- [ ] **Step 2: Run** `MINMAX_BROWSER=<Chromium-Pfad> node tools/test-card-fold.cjs` → FAIL (heute läuft das Klappen per CSS-Übergang, `getAnimations()` an der Karte ist leer).
- [ ] **Step 3: Implement**
  - `syncCollapse` merkt sich den alten Zustand. Wechselt `collapsed`, und gilt `!reducedMotion() && card.animate && card.offsetParent`, dann läuft `CardFold.run(card, collapsed, 480, EASE_GLIDE)`. Sonst wird die Klasse direkt gesetzt (jsdom, reduzierte Bewegung).
  - `startCelebration`: Ablauf und Klassen bleiben wie heute (`is-celebrating` 1 s, dann `is-closing`). Das Zuklappen läuft jetzt über `CardFold.run(card, true, 600, EASE_SOFT)`; am Ende wird `is-closing` entfernt.
  - `CardFold.settleAll()` vor `rebuildAll()` und vor dem Tauschen.
  - `showTab`: beim ersten Anzeigen eines Trainingstags `CardFold.warmUp(list)` über `requestIdleCallback` (Rückfall `setTimeout` 200 ms). Nur einmal pro Liste.
  - CSS: `.ex-list > .ex{will-change:transform}`, `.ex-list .ex .ex-head{will-change:auto}`. Der alte `grid-template-rows`-Übergang entfällt; der zugeklappte Endzustand bleibt.
- [ ] **Step 4: Run** `node tools/test-card-fold.cjs`, `node tools/test-gold-frame.cjs`, `node tools/test-training-view.cjs`, `node tools/test-motion.cjs` → PASS. `test-gold-frame.cjs` muss unverändert grün sein: Zeiten 1 s + 0,6 s, Abbruch per Kopf und Fokus, sofort bei reduzierter Bewegung.
- [ ] **Step 5: Commit** – `git commit -am "Karten klappen ruckelfrei (Beschneiden + Verschieben statt Layout pro Bild)"`

### Task 4: Glitzer und Check-Füllung

**Files:**
- Create: `glitter.js`
  - klassisches Skript, IIFE
  - Inhalt: Engine aus Probe `glitter-engine.js` (Rand-Glitzer und Funken, ohne `rain`/`burst`) plus Worker-Start aus Probe `glitter.js`
  - Worker-Code als Text der Engine-Funktion über `Blob`, kein Build-Schritt
- Modify: `index.html`
  - `<script src="glitter.js?v=<hash>" defer>` nach `studio-data.js`
  - `startCelebration`, CSS für `.ex-confirm`
- Test: `tools/test-glitter.cjs` (neu, jsdom: lädt `glitter.js` per `w.eval`)

**Interfaces:**
- Produces:
  - `window.Glitter.card(el: Element, ms: number = 1000): void` – Partikel entlang des Rands (Radius 15).
  - `window.Glitter.sparks(button: Element): void` – Funkenflug (Task 6).
  - `window.Glitter.mode: "worker" | "page" | "off"` – `"off"`, wenn kein Canvas-Kontext.
  - Ebene `canvas.glitter-layer`: fest über der ganzen Seite, `pointer-events:none`, `z-index:65`.

- [ ] **Step 1: Write the failing test** `tools/test-glitter.cjs`:
  - `glitter.js` in jsdom laden. `typeof Glitter.card === "function"`, `Glitter.card(div)` und `Glitter.sparks(btn)` werfen nicht.
  - In jsdom ist `Glitter.mode === "off"` (kein Canvas), und es wird keine Ebene ins DOM gehängt.
- [ ] **Step 2: Run** `node tools/test-glitter.cjs` → FAIL (Datei fehlt).
- [ ] **Step 3: Implement**
  - `glitter.js` wie beschrieben. Die Ebene wird erst beim ersten Aufruf erzeugt.
  - `startCelebration`: `if(window.Glitter && !reducedMotion()) Glitter.card(card)`.
  - CSS `.ex-confirm`: `::before` grüner Kreis `transform:scale(0)` → `.is-on` `scale(1)` mit `transition: transform .38s cubic-bezier(.34,1.56,.64,1)`. In `syncCollapse` beim Wechsel auf eingeloggt den `path` mit `stroke-dashoffset` 1→0 animieren (380 ms, 90 ms Verzögerung, EASE_SOFT) und den Knopf über `pop(btn, [{transform:"scale(.82)"},{transform:"none"}])` federn lassen.
  - `sw.js`: `"./glitter.js?v=<hash>"` in `ASSETS`. `<hash>` = erste 12 Hex-Zeichen von SHA-256 der Datei. `CACHE` auf `"trainingsplan-v52"`.
- [ ] **Step 4: Run** `node tools/test-glitter.cjs`, `node tools/test-gold-frame.cjs`, `node tools/test-offline-studio.cjs` → PASS.
- [ ] **Step 5: Commit** – `git add glitter.js index.html sw.js tools/test-glitter.cjs && git commit -m "Goldrahmen mit Glitzer, Check füllt sich grün"`

### Task 5: Rollende Zahl im Zähler

**Files:**
- Create: `tools/build-number-flow.cjs` (esbuild-Bündel), `vendor/number-flow.js` (Ergebnis, eingecheckt)
- Modify: `tools/package.json` (devDependency `"number-flow": "0.6.2"`), `index.html` (`updateTrainingSummary` 3006–3028, Skript-Tag, CSS `seg-pop`), `sw.js`
- Test: `tools/test-motion.cjs` (erweitern)

**Interfaces:**
- Produces: `rollNumber(host: Element, value: number, opts?: {duration?: number}): void`
  - Ist `customElements.get("number-flow")` vorhanden, wird ein `<number-flow>` in `host` angelegt bzw. wiederverwendet (`locales "de-DE"`, `respectMotionPreference=false` außer bei `reducedMotion()`) und `update(value)` aufgerufen.
  - Sonst `host.textContent = String(value)`.
- `#summary-title-<day>`: `<span class="summary-n">` (Zahl über `rollNumber`) + Text „ von N bestätigt“. `aria-label` = voller Text, damit der Text bei Vorlesefunktionen gleich bleibt.

- [ ] **Step 1: Write the failing test** (in `test-motion.cjs`): Nach dem Einloggen enthält `#summary-title-total` ein `.summary-n` mit Text `"1"`. `textContent` ist weiterhin `"1 von 7 bestätigt"`, `aria-label` ebenfalls.
- [ ] **Step 2: Run** `node tools/test-motion.cjs` → FAIL.
- [ ] **Step 3: Implement**
  - `build-number-flow.cjs`: bündelt `number-flow` als IIFE, minifiziert, nach `vendor/number-flow.js`.
  - Skript-Tag `<script src="vendor/number-flow.js?v=<hash>" defer>`.
  - `updateTrainingSummary` baut den Titel wie oben. Der Vergleich `title.textContent!==text` bleibt.
  - CSS: `.summary-segment.is-new{animation:seg-pop .6s cubic-bezier(.34,1.56,.64,1)}`, Keyframes wie Probe `probe3.css`.
  - `sw.js`: Asset ergänzen (Hash wie Task 4).
- [ ] **Step 4: Run** `node tools/build-number-flow.cjs`, dann `node tools/test-motion.cjs`, `node tools/test.cjs` → PASS.
- [ ] **Step 5: Commit** – `git add tools/build-number-flow.cjs tools/package.json tools/package-lock.json vendor/number-flow.js index.html sw.js tools/test-motion.cjs && git commit -m "Zähler: Zahl rollt, neues Segment federt"`

### Task 6: Einheit speichern – Funken und Gesamtgewicht

**Files:**
- Modify: `index.html`
  - `commitDay` (3330–3333: `toast(...)` ersetzen)
  - Speicher-Knopf-Klick (3127)
  - neues Element `#save-window` im HTML neben `#toast` (1367)
  - CSS
- Test: `tools/test-save-window.cjs` (neu, jsdom)

**Interfaces:**
- Consumes:
  - `rollNumber` (Task 5)
  - `Glitter.sparks` (Task 4)
  - `POOL[id].sets`, `.rmin`, `.rmax`
- Produces:
  - `totalMovedKg(entries: {[exId]: {w:number|null}}) → number`: Summe `w × sets × (rmin+rmax)/2`, gerundet auf ganze kg.
    - Ohne `rmax` gilt `rmin`; ohne `sets` gilt 1.
    - `w` null oder Körpergewicht zählt 0.
  - `showSaveWindow(info: {date: string, kg: number, count: number, total: number}): void`.

- [ ] **Step 1: Write the failing test** `tools/test-save-window.cjs`:
  - `totalMovedKg({[exercise]:{w:50}})` mit Sätzen 2 und 6–8 Wiederholungen ergibt `700`.
  - Eintrag einer Körpergewichts-Übung mit `w:0` ändert die Summe nicht und erzeugt kein `NaN` (Review Focus 5).
  - Nach `saveDay` mit einer eingeloggten Übung ist `#save-window` sichtbar und enthält:
    - „Training gespeichert · “ + Datum `TT.MM.JJJJ`
    - `.save-kg` mit `"700"`
    - „1 von 7 Übungen“
  - Ein Klick auf das Fenster schließt es. `#toast` zeigt keine Meldung „gespeichert“.
- [ ] **Step 2: Run** `node tools/test-save-window.cjs` → FAIL.
- [ ] **Step 3: Implement**
  - **Speicher-Knopf:** vor `saveDay` merken, dass gespeichert wird. Erst in `commitDay` (nach erfolgreichem Speichern, also auch nach Nachfragen) `if(window.Glitter && !reducedMotion()) Glitter.sparks(saveBtn)` und `showSaveWindow(...)`.
  - **Fenster:** Aussehen, Texte und Zeiten exakt laut Spec Abschnitt 4. Erscheinen nach 350 ms (sofort bei reduzierter Bewegung), schließen per Antippen oder nach 6 s.
  - Datum im Format `TT.MM.JJJJ` über `Intl.DateTimeFormat("de-DE",{day:"2-digit",month:"2-digit",year:"numeric"})` (nicht `DF_LONG`).
  - **Funken:** Engine-Teil `sparks` aus der Probe. Bei 120 Funken Startpunkt in der Mitte der Knopf-Oberkante, Breite 0,7 × Knopfbreite. Normal gemalt (`source-over`), Farben laut Spec.
  - `buzz(20)` bleibt.
- [ ] **Step 4: Run** `node tools/test-save-window.cjs`, `node tools/test.cjs`, `node tools/test-motion.cjs` → PASS.
- [ ] **Step 5: Commit** – `git commit -am "Speichern: Funkenflug und Fenster mit bewegtem Gesamtgewicht"`

### Task 7: Tauschen – sanfter Wechsel der Karte

**Files:**
- Modify: `index.html` (die Stelle im Tausch-Dialog, an der `swapExercise(...)` aufgerufen wird, ca. ab 4235)
- Test: `tools/test-training-view.cjs` oder vorhandener Tausch-Test (per `grep -l swapExercise tools/*.cjs` finden; Abschnitt ergänzen)

**Interfaces:**
- Consumes: `CardFold.settleAll()` (Task 3).
- Produces: Wechsel-Ablauf:
  1. Die alte Karte blendet aus (180 ms, `ease-in`, Deckkraft 1→0, `scale(1)`→`scale(.98)`).
  2. Dann wie heute `swapExercise(...)` → `applyPlan()`.
  3. Danach blendet die neue Karte (`[data-ex="<neueId>"]`) ein (320 ms, EASE_GLIDE, 0→1, `.98`→`1`).
  - Ohne `animate` bzw. bei reduzierter Bewegung wird ohne Verzögerung getauscht.

- [ ] **Step 1: Write the test** (sichert die Funktion beim Rückfall):
  - In jsdom (kein `animate`) Tausch-Dialog mit neuem Namen bestätigen → `planOrder.total` enthält sofort die neue ID, der Dialog ist zu.
  - Mit leerem Namen → Fehlermeldung im Dialog wie heute, die alte Karte ist unverändert im DOM.
- [ ] **Step 2: Run** → PASS schon vor der Änderung (der Test hält das heutige Verhalten fest).
- [ ] **Step 3: Implement**
  - Zuerst ausblenden, dann `swapExercise(...)` unverändert aufrufen.
  - Liefert es einen Fehler, die alte Karte sofort wieder einblenden und den Fehler wie heute zeigen. So bleibt `swapExercise` unberührt.
- [ ] **Step 4: Run** den Tausch-Test und `node tools/test.cjs` → PASS.
- [ ] **Step 5: Commit** – `git commit -am "Tauschen: alte Karte blendet aus, neue ein"`

### Task 8: Bildschirmwechsel – Schieben und deutlicher

**Files:**
- Modify: `index.html` (`goTo` 2055–2081, CSS 995–1022)
- Modify: `tools/test-transition.cjs` (Erwartungen)

**Interfaces:**
- Produces: `document.documentElement.dataset.vt` während des Wechsels:
  - Übersicht → Trainingstag: `"push"`
  - Trainingstag → Übersicht: `"push-back"`
  - sonst `"fwd"`/`"back"` wie heute (Reihenfolge Übersicht → Trainingstage → Fortschritt)
  - Bei `push`/`push-back` wird kein `day-title` markiert.

- [ ] **Step 1: Write the failing test** – `test-transition.cjs`, Liste der Erwartungen:
  - `[['total','push'],['upper','fwd'],['total','back'],['overview','push-back'],['progress','fwd'],['overview','back']]`
  - Dauer-Fenster: bei `push*` 400–900 ms, sonst wie heute 550–1200 ms.
  - Zusatz (Review Focus 4): aus „total“ `history.back()` auslösen → beobachtetes `vt === "push-back"`.
- [ ] **Step 2: Run** `MINMAX_BROWSER=<Chromium-Pfad> node tools/test-transition.cjs` → FAIL (`fwd` statt `push`).
- [ ] **Step 3: Implement**
  - `goTo` setzt `data-vt` wie oben.
  - CSS aus Probe `probe3.css`:
    - Abschnitt „Training öffnen/schließen“ mit nur `push`/`push-back`, inklusive `view-transition-name:none!important` für alle Elemente und `mix-blend-mode:normal`.
    - Die bisherigen `vt-out-*`/`vt-in-*` werden durch die Werte „deutlicher“ aus Spec Abschnitt 5 ersetzt (Keyframes `vt2-*`).
  - Die Reduziert-Regel (1041ff.) gilt weiter für alle Gruppen.
- [ ] **Step 4: Run** `node tools/test-transition.cjs`, `node tools/test-motion.cjs`, `node tools/test-back-button.cjs` → PASS.
- [ ] **Step 5: Commit** – `git commit -am "Bildschirmwechsel: Training schiebt sich herein, übrige Wechsel deutlicher"`

### Task 9: Abschlussprüfung und Freigabe

**Files:** keine neuen. `README.md`: einen Absatz „Bewegungen“ ergänzen (Check-Knopf, Schieben, Funken, Gesamtgewicht), im Stil der bestehenden Absätze.

- [ ] **Step 1:** Alle Tests ausführen: `for f in tools/test*.cjs; do node "$f" || echo "FAIL $f"; done` → keine `FAIL`-Zeile. Die Playwright-Tests laufen mit `MINMAX_BROWSER`.
- [ ] **Step 2:** Messung in Chromium (390×844, CPU vierfach gedrosselt): je 6 manuelle Klappvorgänge. Weniger als 2 Bilder über 25 ms insgesamt. Ergebnis in die Commit-Nachricht.
- [ ] **Step 3:** Commit `README.md`.
- [ ] **Step 4:** Roman fragen, in einfacher Sprache als Ja/Nein: „Darf ich das hochladen? Danach ist es nach etwa einer Minute auf deinem Handy (App einmal schließen und neu öffnen).“ Erst nach „Ja“ pushen. Danach bittet man ihn um eine Prüfung am Handy mit genau diesen Punkten:
  - Gewicht eintragen, Check: füllt sich grün, Gold, klappt zu.
  - Check ohne Tendenz: Halten ist ausgewählt.
  - Karte von Hand auf und zu: ruckelt nicht.
  - Training öffnen und schließen: schiebt.
  - Speichern: Funken, Fenster oben.
