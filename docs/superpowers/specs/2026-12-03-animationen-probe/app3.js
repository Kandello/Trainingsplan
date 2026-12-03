/* Probeseite Runde 3: genau die besprochenen Punkte, eingebaut in einen
   Nachbau der App (Übersicht, Trainingstag, Fortschritt). */
import "number-flow";
import { animate } from "motion/mini";
import { spring } from "motion";
import { hitKind, markDone, runGoldInline, TRENDS } from "./common.js";
import { flip, settleAll, warmUp, SOFT, GLIDE } from "./flip.js";
import { glitter, glitterCard, glitterCelebrate } from "./glitter.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const SPRING = { type: spring, bounce: 0.45, visualDuration: 0.38 };
const buzz = (p) => { if (navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} };
const fmtRest = (sec) => Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
const kgNum = (v) => parseFloat(String(v || "").replace(",", ".")) || 0;

function flowNumber(format, extra = {}) {
  const nf = document.createElement("number-flow");
  nf.locales = "de-DE";
  nf.format = format || { maximumFractionDigits: 2 };
  nf.respectMotionPreference = false;
  Object.assign(nf, extra);
  return nf;
}

/* ---------- Einstellungen der Probe ---------- */
const opts = { vt: "push", finish: "sparks" };
document.documentElement.classList.add("vt-strong");

/* ---------- Bildschirme und Wechsel ---------- */
const ORDER = ["overview", "total", "progress"];
const BODY = { overview: "has-carbon is-overview", total: "has-carbon is-training", progress: "has-carbon" };
let tab = "overview", warmed = false;

function apply(id) {
  $$("#main > .view").forEach((v) => v.classList.toggle("is-active", v.dataset.view === id));
  document.body.className = BODY[id];
  $$(".tabbar [role=tab]").forEach((b) => b.setAttribute("aria-selected", String(b.id === "tab-" + id)));
  tab = id;
  const t = $(".save-toast");
  if (t) t.classList.remove("is-on");
  window.scrollTo(0, 0);
}

function goTo(id) {
  if (id === tab) return;
  if (!document.startViewTransition) { apply(id); return; }
  const from = tab, root = document.documentElement;
  const tile = $('[data-overview-day="total"]'), tileName = tile && tile.querySelector(".day-tile-name");
  const dayPair = (from === "overview" && id === "total") || (from === "total" && id === "overview");
  const fwd = ORDER.indexOf(id) >= ORDER.indexOf(from);
  if (dayPair && opts.vt !== "today") root.dataset.vt = opts.vt + (fwd ? "" : "-back");
  else root.dataset.vt = fwd ? "fwd" : "back";
  /* Nur "Heute": der Name der Kachel wandert in die Überschrift, wie in der App. */
  const morph = opts.vt === "today" && dayPair && tileName;
  if (morph && from === "overview") tileName.style.viewTransitionName = "day-title";
  const vt = document.startViewTransition(() => {
    if (tileName) tileName.style.viewTransitionName = "";
    apply(id);
    if (morph && id === "overview") tileName.style.viewTransitionName = "day-title";
  });
  vt.finished.catch(() => {}).then(() => {
    if (tileName) tileName.style.viewTransitionName = "";
    delete root.dataset.vt;
    /* Klapp-Animation vorwärmen, sobald die Trainingsseite sichtbar ist (unsichtbar bringt es nichts). */
    if (id === "total" && !warmed) { warmed = true; warmUp(list); }
  });
}

/* ---------- Trainingstag ---------- */
const list = $("#panel-total .ex-list");
/* Neue Anordnung: Gewicht, daneben ▼ ● ▲, rechts der Check-Knopf (anfangs nur Kontur). */
const CHECK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5l5.5 5.5L20 7" pathLength="1"></path></svg>';
function rearrange(card) {
  const body = card.querySelector(".ex-body"), seg = body && body.querySelector(".seg");
  if (!seg || body.querySelector(".ex-confirm")) return;
  const chip = card.querySelector(".ex-tags .spec-chip"), name = card.querySelector(".ex-name");
  if (chip && name && !card.querySelector(".ex-head-reps")) {
    const reps = document.createElement("span");
    reps.className = "ex-head-reps"; reps.textContent = chip.textContent.trim();
    name.after(reps);
  }
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "ex-confirm"; btn.setAttribute("aria-label", "Eintragen");
  btn.innerHTML = CHECK_SVG;
  body.appendChild(btn);
}
$$(":scope > .ex", list).forEach(rearrange);
const TEMPLATES = $$(":scope > .ex", list).map((c) => c.outerHTML);
const total = () => $$(":scope > .ex", list).length;
let confirmed = 0;

/* Zähler oben: "3 von 7 bestätigt" – die Zahl rollt, das Segment füllt sich. */
const sumTitle = $("#summary-title-total"), sumBar = $("#summary-progress-total");
const countFlow = flowNumber({ maximumFractionDigits: 0 });
sumTitle.textContent = "";
sumTitle.append(countFlow, document.createTextNode(" von "), document.createElement("span"), document.createTextNode(" bestätigt"));
function paintCount() {
  const n = total(), done = $$(":scope > .ex.is-done", list).length, before = confirmed;
  confirmed = done;
  countFlow.update(done);
  sumTitle.children[1].textContent = String(n);
  sumBar.replaceChildren(...Array.from({ length: n }, (_, i) => {
    const s = document.createElement("span");
    s.className = "summary-segment" + (i < done ? " is-filled" : "") + (i >= before && i < done ? " is-new" : "");
    return s;
  }));
  $("#save-total").disabled = done === 0;
  $("#discard-total").disabled = done === 0;
}

/* Check-Knopf füllt sich grün, der Haken wird neu gezogen. */
function showCheck(card) {
  const btn = card.querySelector(".ex-confirm");
  if (!btn) return;
  btn.classList.add("is-on");
  animate(btn, { transform: ["scale(.82)", "scale(1)"] }, { type: spring, bounce: 0.5, visualDuration: 0.35 });
  btn.querySelector("path").animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 380, delay: 90, easing: "cubic-bezier(.65,0,.35,1)", fill: "both" });
}

const timers = new WeakMap();
function stopCelebration(card) {
  const t = timers.get(card);
  if (t) { clearTimeout(t.id); if (t.gold) t.gold.fade(200); }
  timers.delete(card);
}

function logEntry(card, t) {
  stopCelebration(card);
  const r = markDone(card, t, { anim: false });
  if (r.sumNew) animate(r.sum, { opacity: [0, 1], transform: ["scale(.6)", "scale(1)"] }, SPRING);
  card.querySelector(".wfield").classList.remove("is-sug");
  showCheck(card);
  card.classList.add("is-done");
  paintCount();
  const gold = runGoldInline(card, card.dataset.ex);
  glitterCard(card);
  const tm = { gold };
  tm.id = setTimeout(() => {
    timers.delete(card);
    gold.fade(450);
    flip(card, true, 600, SOFT);
  }, 1000);
  timers.set(card, tm);
}

/* Enter schließt nur die Eingabe ab (wie in der App), eingeloggt wird mit dem Check-Knopf. */
list.addEventListener("keydown", (e) => {
  const input = e.target.closest(".wfield input");
  if (!input || e.key !== "Enter") return;
  e.preventDefault();
  input.blur();
});

/* Check ohne gewählte Tendenz: "Halten" wird still vorausgewählt. */
function confirmCard(card) {
  const chosen = card.querySelector('.seg button[aria-checked="true"]');
  const t = chosen ? chosen.dataset.t : "hold";
  const input = card.querySelector(".wfield input");
  if (document.activeElement === input) input.blur();
  logEntry(card, t);
}

function selectTrend(card, t) {
  card.querySelectorAll(".seg button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.t === t)));
}

list.addEventListener("input", (e) => {
  const input = e.target.closest(".wfield input");
  if (!input) return;
  const card = input.closest(".ex");
  if (!card.classList.contains("is-done")) input.closest(".wfield").classList.toggle("is-sug", !!input.value);
});

list.addEventListener("click", (e) => {
  const card = e.target.closest(".ex");
  if (card && e.target.closest(".ex-confirm")) { confirmCard(card); return; }
  const hit = card && hitKind(e.target);
  if (!hit) return;
  if (hit.kind === "rest") { restTap(card); return; }
  if (hit.kind === "swap") { openSwap(card); return; }
  if (hit.kind === "up") return;
  if (hit.kind === "toggle") { stopCelebration(card); flip(card, !card.classList.contains("is-collapsed"), 480, GLIDE); return; }
  if (hit.kind === "trend") selectTrend(card, hit.t);
});

/* ---------- Pausenuhr wie in der App: kurz = Start/Abbruch, lang = Einstellen ---------- */
const REST_PRESETS = [90, 120, 150, 180];
const restOf = {};
let running = null, sheetCard = null, sheetValue = 90;

function paintRest(btn, sec) {
  const txt = btn.querySelector(".rest-txt");
  txt.textContent = sec ? fmtRest(sec) : "";
  btn.classList.toggle("has-time", !!sec);
}

function startRest(card, sec) {
  stopRest();
  const btn = card.querySelector(".rest-btn"), txt = btn.querySelector(".rest-txt");
  btn.classList.add("is-running", "has-time");
  const endAt = Date.now() + sec * 1000;
  const show = () => {
    const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
    txt.textContent = fmtRest(left);
    return left;
  };
  show();
  running = { card, btn, id: setInterval(() => {
    if (show() > 0) return;
    const b = btn;
    stopRest();
    buzz([200, 120, 200]);
    animate(b, { transform: ["scale(1.25)", "scale(1)"] }, { type: spring, bounce: 0.6, visualDuration: 0.45 });
  }, 250) };
}

function stopRest() {
  if (!running) return;
  clearInterval(running.id);
  running.btn.classList.remove("is-running");
  paintRest(running.btn, restOf[running.card.dataset.ex]);
  running = null;
}

function restTap(card) {
  if (longPressed) { longPressed = false; return; }
  if (running && running.card === card) { stopRest(); return; }
  const r = restOf[card.dataset.ex];
  if (r) startRest(card, r); else openRestSheet(card);
}

let pressTimer = null, longPressed = false;
list.addEventListener("pointerdown", (e) => {
  const btn = e.target.closest(".rest-btn");
  if (!btn) return;
  longPressed = false;
  clearTimeout(pressTimer);
  pressTimer = setTimeout(() => { longPressed = true; openRestSheet(btn.closest(".ex")); }, 500);
});
["pointerup", "pointercancel", "pointerleave"].forEach((ev) => list.addEventListener(ev, () => clearTimeout(pressTimer), true));
list.addEventListener("contextmenu", (e) => { if (e.target.closest(".rest-btn")) e.preventDefault(); });

function openRestSheet(card) {
  sheetCard = card;
  sheetValue = restOf[card.dataset.ex] || 90;
  $("#rest-dlg-lead").textContent = card.querySelector(".ex-name").textContent;
  const box = $("#rest-presets");
  box.replaceChildren(...REST_PRESETS.map((sec) => {
    const p = document.createElement("button");
    p.type = "button"; p.className = "rest-preset" + (sec === restOf[card.dataset.ex] ? " is-current" : ""); p.textContent = fmtRest(sec);
    p.addEventListener("click", () => chooseRest(sec));
    return p;
  }));
  $("#rest-value").textContent = fmtRest(sheetValue);
  const dlg = $("#rest-dialog");
  if (!dlg.open) dlg.showModal();
}
function chooseRest(sec) {
  const card = sheetCard;
  $("#rest-dialog").close();
  if (!card) return;
  restOf[card.dataset.ex] = sec;
  startRest(card, sec);
}
$("#rest-dialog").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$("#rest-minus").addEventListener("click", () => { sheetValue = Math.max(15, sheetValue - 15); $("#rest-value").textContent = fmtRest(sheetValue); });
$("#rest-plus").addEventListener("click", () => { sheetValue = Math.min(600, sheetValue + 15); $("#rest-value").textContent = fmtRest(sheetValue); });
$("#rest-start").addEventListener("click", () => chooseRest(sheetValue));

/* ---------- Übung tauschen: erst die Liste, dann gleitet die neue Karte herein ---------- */
const KNOWN = ["Beinbeuger sitzend", "Nordic Curl", "Bulgarian Split Squat", "Hip Thrust", "Schrägbankdrücken KH", "Face Pull", "Rudern am Kabel", "Wadenheben sitzend"];
let swapCard = null;
function openSwap(card) {
  swapCard = card;
  const name = card.querySelector(".ex-name").textContent;
  $("#swap-dlg-lead").textContent = "„" + name + "“ in Total Body ersetzen. Der bisherige Verlauf bleibt erhalten und ist im Fortschritt weiter abrufbar.";
  const body = $("#swap-dlg-body");
  body.innerHTML = '<label class="swap-label" for="swap-input">Neue Übung</label>' +
    '<input class="swap-input" id="swap-input" type="text" autocomplete="off" enterkeyhint="done" maxlength="40" placeholder="Name der neuen Übung">' +
    '<p class="swap-known-lbl">Bekannte Übungen</p><div class="swap-known"></div>' +
    '<button class="btn-primary swap-ok" type="button">Tauschen</button>';
  const box = body.querySelector(".swap-known"), inp = body.querySelector("#swap-input");
  KNOWN.filter((n) => n !== name).forEach((n) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "swap-pick"; b.textContent = n;
    b.addEventListener("click", () => doSwap(n));
    box.appendChild(b);
  });
  body.querySelector(".swap-ok").addEventListener("click", () => inp.value.trim() && doSwap(inp.value.trim()));
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter" && inp.value.trim()) { e.preventDefault(); doSwap(inp.value.trim()); } });
  $("#swap-dialog").showModal();
}
function doSwap(name) {
  const card = swapCard;
  $("#swap-dialog").close();
  if (!card) return;
  stopCelebration(card); settleAll();
  if (running && running.card === card) stopRest();
  const tpl = document.createElement("template");
  tpl.innerHTML = TEMPLATES[$$(":scope > .ex", list).indexOf(card) % TEMPLATES.length];
  const fresh = tpl.content.firstElementChild;
  fresh.querySelector(".ex-name").textContent = name;
  const fc = fresh.querySelector(".ex-confirm");
  if (fc) fc.classList.remove("is-on");
  fresh.dataset.ex = "neu-" + Date.now();
  fresh.querySelector(".idx-dot").textContent = card.querySelector(".idx-dot").textContent;
  const hist = fresh.querySelector(".hist");
  if (hist) hist.outerHTML = '<div class="hist is-empty"><span class="hist-empty">Noch kein Training erfasst</span></div>';
  const fade = card.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(.98)" }], { duration: 180, easing: "ease-in", fill: "forwards" });
  fade.finished.then(() => {
    list.replaceChild(fresh, card);
    fresh.animate([{ opacity: 0, transform: "scale(.98)" }, { opacity: 1, transform: "scale(1)" }], { duration: 320, easing: "cubic-bezier(.32,.72,0,1)" });
    paintCount();
  });
}
$("#swap-cancel").addEventListener("click", () => $("#swap-dialog").close());
$("#swap-dialog").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

/* ---------- Einheit speichern: Goldfunken und kleine Zusammenfassung ---------- */
function totalKg() {
  let sum = 0;
  $$(":scope > .ex.is-done", list).forEach((c) => {
    const kg = kgNum(c.querySelector(".wfield input").value);
    const m = ((c.querySelector(".spec-chip") || {}).textContent || "").match(/(\d+)\s*×\s*(\d+)(?:[–-](\d+))?/);
    const sets = m ? +m[1] : 1, reps = m ? (m[3] ? (+m[2] + +m[3]) / 2 : +m[2]) : 1;
    sum += kg * sets * reps;
  });
  return Math.round(sum);
}
let toastTimer = null;
$("#save-total").addEventListener("click", (e) => {
  const btn = e.currentTarget;
  if (opts.finish === "sparks") glitterCelebrate(btn);
  buzz([30, 60, 30]);
  let t = $(".save-toast");
  if (!t) {
    t = document.createElement("div");
    t.className = "save-toast";
    t.addEventListener("click", () => { clearTimeout(toastTimer); t.classList.remove("is-on"); });
    t.innerHTML = '<strong>Training gespeichert · ' + new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) + '</strong><span class="save-big"><span class="save-kg"></span> kg bewegt</span><span class="save-sub"><span class="save-n"></span> von <span class="save-of"></span> Übungen</span>';
    document.body.appendChild(t);
  }
  const nf = flowNumber({ maximumFractionDigits: 0 });
  nf.transformTiming = { duration: 1200, easing: "cubic-bezier(.22,1,.36,1)" };
  nf.spinTiming = { duration: 1200, easing: "cubic-bezier(.22,1,.36,1)" };
  nf.update(0);
  t.querySelector(".save-kg").replaceChildren(nf);
  t.querySelector(".save-n").textContent = String(confirmed);
  t.querySelector(".save-of").textContent = String(total());
  const show = () => {
  t.classList.add("is-on");
  animate(t, { opacity: [0, 1], transform: ["translate(-50%, -24px)", "translate(-50%, 0)"] }, SPRING);
  setTimeout(() => nf.update(totalKg()), 200);
  };
  /* Erst die Funken, dann das Fenster. */
  setTimeout(show, opts.finish === "sparks" ? 350 : 0);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    animate(t, { opacity: [1, 0], transform: ["translate(-50%, 0)", "translate(-50%, -16px)"] }, { duration: 0.25 }).then(() => t.classList.remove("is-on"));
  }, 6000);
});

/* ---------- Fortschritt: Zeitraum wechseln, Zahlen rollen (Beispielwerte) ---------- */
const STATS = { "3m": [52.5, 2.5, 6], "6m": [55, 5, 14], "1y": [55, 12.5, 31], all: [57.5, 22.5, 48] };
const statRow = document.createElement("div");
statRow.className = "probe-stats";
const statFlows = [flowNumber(), flowNumber(), flowNumber({ maximumFractionDigits: 0 })];
[["Bestwert", " kg"], ["Veränderung", " kg"], ["Einheiten", ""]].forEach(([lbl, unit], i) => {
  const box = document.createElement("div");
  box.innerHTML = `<small>${lbl}</small><b></b>`;
  const b = box.querySelector("b");
  if (i === 1) statFlows[i].numberPrefix = "+";
  b.append(statFlows[i], document.createTextNode(unit));
  statRow.appendChild(box);
});
$("#chart-head").after(statRow);
const note = document.createElement("p");
note.className = "probe-note";
note.textContent = "Beispielwerte – nur für die Probe";
statRow.after(note);
function paintStats(range) {
  STATS[range].forEach((v, i) => statFlows[i].update(v));
}
paintStats("all");
$$(".range-chip").forEach((chip) => chip.addEventListener("click", () => {
  $$(".range-chip").forEach((c) => c.setAttribute("aria-checked", String(c === chip)));
  paintStats(chip.dataset.range);
}));

/* ---------- Navigation ---------- */
$('[data-overview-day="total"]').addEventListener("click", () => goTo("total"));
$(".overview-progress").addEventListener("click", () => goTo("progress"));
const home = $("#panel-total .btn-home");
home.hidden = false;
home.addEventListener("click", () => goTo("overview"));
$$(".tabbar [role=tab]").forEach((b) => b.addEventListener("click", () => {
  const id = b.id.replace("tab-", "");
  if (ORDER.includes(id)) goTo(id);
}));

/* ---------- Federnde Knöpfe (dezent) ---------- */
const PRESS = ".seg button, .rest-btn, .ex-swap, .ex-sum, .btn-primary, .btn-home, .day-tile, .overview-progress, .range-chip, .rest-preset, .rest-step, .swap-pick, .tabbar [role=tab]";
document.addEventListener("pointerdown", (e) => {
  const el = e.target.closest(PRESS);
  if (!el || el.disabled) return;
  el.__pressed = true;
  animate(el, { scale: el.classList.contains("day-tile") ? 0.97 : 0.93 }, { duration: 0.1, ease: "easeOut" });
});
const release = () => $$(PRESS).forEach((el) => {
  if (!el.__pressed) return;
  el.__pressed = false;
  animate(el, { scale: 1 }, { type: spring, bounce: 0.5, visualDuration: 0.3 });
});
document.addEventListener("pointerup", release);
document.addEventListener("pointercancel", release);

/* ---------- Probe-Einstellungen ---------- */
const sheet = $("#probe-sheet");
$("#probe-btn").addEventListener("click", () => sheet.showModal());
sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close(); });
$("#probe-close").addEventListener("click", () => sheet.close());
$$("#probe-sheet [data-opt]").forEach((b) => b.addEventListener("click", () => {
  opts[b.dataset.opt] = b.dataset.val;
  $$(`#probe-sheet [data-opt="${b.dataset.opt}"]`).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
}));
$("#probe-reset").addEventListener("click", () => location.reload());

/* ---------- Start ---------- */
apply("overview");
paintCount();
(window.requestIdleCallback || ((f) => setTimeout(f, 200)))(() => glitter(), { timeout: 800 });
window.__probe = { goTo, opts, glitterMode: () => glitter().mode };
