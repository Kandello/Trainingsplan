/* Gemeinsame Teile für alle drei Varianten. */
export const CALM = "cubic-bezier(.22,1,.36,1)";
export const SOFT = "cubic-bezier(.65,0,.35,1)";
export const TRENDS = { down: "▼", hold: "●", up: "▲" };

/* Goldener Rahmen wie in der App (gleiche Farben und Laufzeit). */
export function makeGold(card, id) {
  const NS = "http://www.w3.org/2000/svg";
  const r = parseFloat(getComputedStyle(card).borderTopLeftRadius) || 16;
  const gold = document.createElementNS(NS, "svg");
  gold.setAttribute("class", "ex-gold");
  gold.setAttribute("aria-hidden", "true");
  const gid = "gold-" + id + "-" + Math.random().toString(36).slice(2, 7);
  const defs = document.createElementNS(NS, "defs");
  const grad = document.createElementNS(NS, "linearGradient");
  grad.setAttribute("id", gid);
  grad.setAttribute("x1", "0"); grad.setAttribute("y1", "0"); grad.setAttribute("x2", "1"); grad.setAttribute("y2", "1");
  [["0", "#7a5a14"], [".18", "#c9a13b"], [".32", "#fff4c2"], [".46", "#b8862a"], [".62", "#8c6418"], [".78", "#f3dc8a"], ["1", "#9a7220"]].forEach(([o, c]) => {
    const s = document.createElementNS(NS, "stop"); s.setAttribute("offset", o); s.setAttribute("stop-color", c); grad.appendChild(s);
  });
  defs.appendChild(grad); gold.appendChild(defs);
  ["ex-gold-glow", "ex-gold-line"].forEach((cls) => {
    const rect = document.createElementNS(NS, "rect");
    rect.setAttribute("class", cls); rect.setAttribute("width", "100%"); rect.setAttribute("height", "100%");
    rect.setAttribute("rx", String(Math.max(0, r - 1))); rect.setAttribute("pathLength", "100");
    if (cls === "ex-gold-line") rect.setAttribute("stroke", "url(#" + gid + ")");
    gold.appendChild(rect);
  });
  card.appendChild(gold);
  return gold;
}

/* Goldrahmen ohne CSS-Klasse abspielen (für Varianten, die Klassen selbst steuern). */
export function runGoldInline(card, id) {
  let gold = card.querySelector(":scope > .ex-gold");
  if (!gold) gold = makeGold(card, id);
  gold.style.opacity = "1";
  gold.querySelectorAll("rect").forEach((r) =>
    r.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: 1000, easing: "cubic-bezier(.45,.05,.3,1)", fill: "forwards" })
  );
  return {
    fade(ms) {
      const a = gold.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, delay: 100, easing: "ease", fill: "forwards" });
      a.finished.then(() => { gold.remove(); }).catch(() => {});
    },
  };
}

/* Eintrag "bestätigen": Gewicht (Vorschlag) einsetzen, Tendenz markieren, Haken, Zusammenfassung.
   o.anim: kleine Auftauch-Effekte; o.vibrate: kurzes Summen; o.sum(sum, kg, t): eigene Darstellung. */
export function markDone(card, t, o = {}) {
  const anim = o.anim !== false, vib = o.vibrate !== false;
  const input = card.querySelector(".wfield input");
  if (input && !input.value) input.value = input.placeholder || "0";
  const field = card.querySelector(".wfield");
  if (field) field.classList.add("has-val", "is-done");
  card.querySelectorAll(".seg button").forEach((b) => b.setAttribute("aria-checked", b.dataset.t === t ? "true" : "false"));
  const check = card.querySelector(".ex-check");
  let checkNew = false, sumNew = false;
  if (check) {
    checkNew = check.hidden;
    check.hidden = false;
    if (checkNew && anim) check.animate([{ transform: "scale(.5)" }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.34,1.56,.64,1)" });
  }
  const sum = card.querySelector(".ex-sum");
  if (sum) {
    sumNew = sum.hidden;
    const kg = input ? input.value : "";
    if (o.sum) o.sum(sum, kg, t);
    else sum.textContent = kg + " kg " + (TRENDS[t] || "");
    sum.className = "ex-sum " + t;
    sum.hidden = false;
    if (sumNew && anim) sum.animate([{ transform: "scale(.6)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 380, easing: "cubic-bezier(.34,1.56,.64,1)" });
  }
  if (vib && navigator.vibrate) try { navigator.vibrate(12); } catch (e) {}
  return { check, sum, checkNew, sumNew };
}

/* Was wurde angetippt? "toggle" (Kopf/Zusammenfassung), "trend" (Tendenz) oder nichts. */
export function hitKind(target) {
  const trend = target.closest(".seg button[data-t]");
  if (trend) return { kind: "trend", t: trend.dataset.t };
  if (target.closest(".ex-sum")) return { kind: "toggle" };
  if (target.closest(".rest-btn")) return { kind: "rest" };
  if (target.closest(".ex-swap")) return { kind: "swap" };
  if (target.closest(".ex-idx-hit")) return { kind: "up" };
  if (target.closest(".wfield, .suggest, .spec-chip")) return null;
  if (target.closest(".ex-head")) return { kind: "toggle" };
  const card = target.closest(".ex");
  if (card && card.classList.contains("is-collapsed")) return { kind: "toggle" };
  return null;
}
