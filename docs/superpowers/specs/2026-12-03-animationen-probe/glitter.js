/* Glitzer-Ebene über der ganzen Seite. Startet den eigenen Rechenstrang;
   klappt das nicht, läuft derselbe Code im normalen Seitenablauf. */
import { makeEngine } from "./glitter-engine.js";

const now = () => performance.timeOrigin + performance.now();
let api = null;

function size() { return { w: innerWidth, h: innerHeight, dpr: Math.min(2, devicePixelRatio || 1) }; }

function newCanvas() {
  const c = document.createElement("canvas");
  c.className = "glitter-layer";
  document.body.appendChild(c);
  return c;
}

function mainThread(canvas) {
  const eng = makeEngine(canvas, (f) => requestAnimationFrame(f), now);
  const s = size(); eng.resize(s.w, s.h, s.dpr);
  return { mode: "Seite", run: (r) => eng.run(r), fx: (f) => eng.fx(f), resize: () => { const s = size(); eng.resize(s.w, s.h, s.dpr); } };
}

export function glitter() {
  if (api) return api;
  let canvas = newCanvas();
  try {
    if (!canvas.transferControlToOffscreen || typeof __GLITTER_WORKER__ === "undefined") throw new Error("kein Worker");
    const url = URL.createObjectURL(new Blob([__GLITTER_WORKER__], { type: "text/javascript" }));
    const worker = new Worker(url);
    const off = canvas.transferControlToOffscreen();
    const s = size();
    worker.postMessage({ type: "init", canvas: off, ...s }, [off]);
    api = {
      mode: "eigener Rechenstrang",
      run: (r) => worker.postMessage({ type: "run", run: r }),
      fx: (f) => worker.postMessage({ type: "fx", fx: f }),
      resize: () => worker.postMessage({ type: "resize", ...size() }),
    };
    worker.onerror = () => {
      canvas.remove(); canvas = newCanvas();
      const m = mainThread(canvas); api.mode = m.mode; api.run = m.run; api.fx = m.fx; api.resize = m.resize;
    };
  } catch (e) {
    api = mainThread(canvas);
  }
  addEventListener("resize", () => api.resize());
  return api;
}

/* Glitzer um eine Karte, passend zur Goldlinie (1 s, Ecken Radius 15). */
export function glitterCard(card, duration = 1000) {
  const g = glitter();
  const b = card.getBoundingClientRect();
  g.run({ x: b.left + 1, y: b.top + 1, w: b.width - 2, h: b.height - 2, r: 15, duration, start: now() });
}

/* Abschluss: Funkenflug aus dem Knopf. */
export function glitterCelebrate(button) {
  const g = glitter();
  if (!button) return;
  const b = button.getBoundingClientRect();
  g.fx({ kind: "sparks", count: 120, x: b.left + b.width / 2, y: b.top + 2, w: b.width * 0.7, start: now() });
}
