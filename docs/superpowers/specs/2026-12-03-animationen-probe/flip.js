/* Variante 2 "Korrigiert": gleiche Karten, aber die Bewegung läuft nur über
   Verschieben, Ausblenden und Beschneiden. Das Layout wird nur einmal am
   Anfang bzw. Ende umgestellt, nicht in jedem Bild. */


export const SOFT = "cubic-bezier(.65,0,.35,1)";
/* Gleichmäßig auslaufend, ohne den sehr schnellen Start der alten Kurve. */
export const GLIDE = "cubic-bezier(.32,.72,0,1)";

const running = new Set();

export function settleAll() {
  for (const r of [...running]) r.settle();
}

function clip(px) { return `inset(-40px 0 ${px}px 0 round 16px)`; }

/* Positionen der Kopf-Elemente (Nummer, Name, Knöpfe). Beim Zuklappen
   verschwindet die Pausenuhr, dadurch rutschen die anderen Knöpfe: das
   soll gleiten statt springen. */
function headSpots(card) {
  const m = new Map();
  card.querySelectorAll(".ex-head > *").forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width || r.height) m.set(el, { x: r.left, y: r.top });
  });
  return m;
}

export function flip(card, collapse, duration, easing) {
  settleAll();
  const below = [];
  for (let el = card.nextElementSibling; el; el = el.nextElementSibling) below.push(el);
  const inner = card.querySelector(".ex-more-in");
  const more = card.querySelector(".ex-more");
  const opts = { duration, easing, fill: "forwards" };
  const anims = [];

  const h0 = card.offsetHeight, s0 = headSpots(card);
  card.classList.toggle("is-collapsed", collapse);
  const h1 = card.offsetHeight, s1 = headSpots(card);
  const d = Math.abs(h1 - h0);
  if (collapse) card.classList.remove("is-collapsed"); /* nur zum Messen umgeschaltet */

  /* Kopf-Elemente: offen = Lage A, zu = Lage B. */
  const open = collapse ? s0 : s1, shut = collapse ? s1 : s0;
  open.forEach((a, el) => {
    const b = shut.get(el);
    if (b) {
      const dx = b.x - a.x, dy = b.y - a.y;
      if (!dx && !dy) return;
      const moved = `translate(${dx}px, ${dy}px)`;
      anims.push(el.animate(collapse ? [{ transform: "none" }, { transform: moved }] : [{ transform: moved }, { transform: "none" }], opts));
    } else {
      /* Nur im offenen Zustand sichtbar (Pausenuhr): aus- bzw. einblenden. */
      anims.push(el.animate(collapse ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }], { ...opts, duration: duration * 0.5, easing: "ease" }));
    }
  });

  if (!collapse) {
    more.inert = false;
    anims.unshift(card.animate([{ clipPath: clip(d) }, { clipPath: clip(0) }], opts));
    below.forEach((el) => anims.push(el.animate([{ transform: `translateY(${-d}px)` }, { transform: "none" }], opts)));
    anims.push(inner.animate([{ opacity: 0, transform: "translateY(-10px)" }, { opacity: 1, transform: "none" }], { ...opts, duration: duration * 0.9 }));
  } else {
    more.inert = true;
    anims.unshift(card.animate([{ clipPath: clip(0) }, { clipPath: clip(d) }], opts));
    below.forEach((el) => anims.push(el.animate([{ transform: "none" }, { transform: `translateY(${-d}px)` }], opts)));
    /* Inhalt bleibt länger sichtbar und blendet gleichmäßig aus, statt sofort zu verschwinden. */
    anims.push(inner.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-6px)" }], { ...opts, duration: duration * 0.8, easing: "cubic-bezier(.4,0,.6,1)" }));
  }

  const r = {
    settle() {
      if (!running.has(r)) return;
      running.delete(r);
      if (collapse) card.classList.add("is-collapsed");
      anims.forEach((a) => a.cancel());
    },
  };
  running.add(r);
  anims[0].onfinish = () => r.settle();
  return r;
}

/* Vorwärmen: Karten einmal zugeklappt berechnen und dieselben Bewegungsarten
   unsichtbar abspielen, damit das erste echte Antippen nicht stockt. */
export function warmUp(list) {
  list.querySelectorAll(".ex").forEach((c) => { c.classList.add("is-collapsed"); void c.offsetHeight; c.classList.remove("is-collapsed"); });
  void list.offsetHeight;
  const warm = () => {
    if (!list.isConnected) return;
    list.querySelectorAll(".ex").forEach((c) => {
      const o = { duration: 120, easing: "linear" };
      c.animate([{ clipPath: clip(0) }, { clipPath: clip(0.5) }], o);
      c.animate([{ transform: "translateY(0)" }, { transform: "translateY(.01px)" }], o);
      const inner = c.querySelector(".ex-more-in");
      if (inner) inner.animate([{ opacity: 1 }, { opacity: 0.999 }], o);
      c.querySelectorAll(".ex-head > *").forEach((el) => el.animate([{ transform: "none" }, { transform: "translate(.01px,0)" }], o));
    });
  };
  (window.requestIdleCallback || ((f) => setTimeout(f, 200)))(warm, { timeout: 600 });
}
