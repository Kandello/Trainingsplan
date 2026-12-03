/* Glitzer-Partikel: echte kleine Physik (Schwung nach außen, Luftwiderstand,
   Schwerkraft), Funkeln (Helligkeit flackert), Leuchten (Licht addiert sich).
   Läuft in einem eigenen Rechenstrang (Worker), wenn möglich – dann stört es
   die App nicht. Die Datei funktioniert auch ohne Worker. */

function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (t) => ((ax * t + bx) * t + cx) * t, Y = (t) => ((ay * t + by) * t + cy) * t;
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 18; i++) { if (X(t) < x) lo = t; else hi = t; t = (lo + hi) / 2; }
    return Y(t);
  };
}
const ease = bezier(0.45, 0.05, 0.3, 1);
const rnd = (a, b) => a + Math.random() * (b - a);

/* Rand eines abgerundeten Rechtecks: Punkt und Richtung nach außen. */
function perimeter(w, h, r) {
  const sw = w - 2 * r, sh = h - 2 * r, arc = (Math.PI / 2) * r;
  const segs = [sw, arc, sh, arc, sw, arc, sh, arc];
  const total = segs.reduce((a, b) => a + b, 0);
  return (f) => {
    let d = Math.min(1, Math.max(0, f)) * total, i = 0;
    while (i < 7 && d > segs[i]) { d -= segs[i]; i++; }
    const a = d / r;
    switch (i) {
      case 0: return [r + d, 0, 0, -1];
      case 1: return [w - r + r * Math.sin(a), r - r * Math.cos(a), Math.sin(a), -Math.cos(a)];
      case 2: return [w, r + d, 1, 0];
      case 3: return [w - r + r * Math.cos(a), h - r + r * Math.sin(a), Math.cos(a), Math.sin(a)];
      case 4: return [w - r - d, h, 0, 1];
      case 5: return [r - r * Math.sin(a), h - r + r * Math.cos(a), -Math.sin(a), Math.cos(a)];
      case 6: return [0, h - r - d, -1, 0];
      default: return [r - r * Math.cos(a), r - r * Math.sin(a), -Math.cos(a), -Math.sin(a)];
    }
  };
}

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas"); c.width = w; c.height = h; return c;
}

/* Leuchtpunkt in einer Farbe (vorab gemalt, danach nur noch kopiert). */
function glowSprite(rgb) {
  const S = 64, c = makeCanvas(S, S), g = c.getContext("2d");
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.12, `rgba(${rgb},1)`);
  grad.addColorStop(0.3, `rgba(${rgb},.45)`);
  grad.addColorStop(0.6, `rgba(${rgb},.12)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad; g.fillRect(0, 0, S, S);
  return c;
}
/* Funkelstern: dünne Lichtstrahlen in Kreuzform um einen hellen Kern. */
function starSprite(rgb) {
  const S = 96, c = makeCanvas(S, S), g = c.getContext("2d"), m = S / 2;
  g.globalCompositeOperation = "lighter";
  const ray = (angle, len, wid) => {
    g.save(); g.translate(m, m); g.rotate(angle);
    const lg = g.createLinearGradient(-len, 0, len, 0);
    lg.addColorStop(0, `rgba(${rgb},0)`); lg.addColorStop(0.5, "rgba(255,255,255,1)"); lg.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = lg; g.beginPath(); g.ellipse(0, 0, len, wid, 0, 0, Math.PI * 2); g.fill(); g.restore();
  };
  ray(0, m, 1.6); ray(Math.PI / 2, m, 1.6); ray(Math.PI / 4, m * 0.5, 1.1); ray(-Math.PI / 4, m * 0.5, 1.1);
  const grad = g.createRadialGradient(m, m, 0, m, m, m * 0.45);
  grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(0.3, `rgba(${rgb},.6)`); grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad; g.fillRect(0, 0, S, S);
  return c;
}

export function makeEngine(canvas, raf, now) {
  const ctx = canvas.getContext("2d");
  const TINTS = ["255,214,110", "255,232,160", "246,196,82", "255,246,215"];
  const glows = TINTS.map(glowSprite), stars = TINTS.map(starSprite);
  const head = glowSprite("255,226,140");
  let W = 0, H = 0, dpr = 1, parts = [], runs = [], looping = false, last = 0;

  function resize(w, h, d) {
    W = w; H = h; dpr = d;
    canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
  }

  function spawn(x, y, nx, ny, tx, ty, kind) {
    if (parts.length > 700) return;
    const out = rnd(18, 120), back = rnd(0, 60);
    parts.push({
      x, y,
      vx: nx * out - tx * back + rnd(-22, 22),
      vy: ny * out - ty * back + rnd(-22, 22) - rnd(0, 30),
      age: 0, life: rnd(0.45, 1.15),
      size: kind === 1 ? rnd(7, 14) : rnd(2.2, 6.5),
      tint: (Math.random() * TINTS.length) | 0,
      kind, f: rnd(14, 34), ph: rnd(0, 6.28),
    });
  }

  function run(o) {
    runs.push({ ...o, at: perimeter(o.w, o.h, o.r), prog: 0, trail: [], finale: false });
    if (!looping) { looping = true; last = now(); raf(frame); }
  }

  function frame() {
    const t = now(), dt = Math.min(0.05, (t - last) / 1000); last = t;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";

    /* Spitze der Goldlinie: Funken entlang des zurückgelegten Wegstücks. */
    runs = runs.filter((R) => {
      const k = (t - R.start) / R.duration;
      if (k < 0) return true;
      const p = ease(Math.min(1, k));
      const steps = Math.max(1, Math.ceil((p - R.prog) * 160));
      for (let i = 1; i <= steps; i++) {
        const f = R.prog + ((p - R.prog) * i) / steps;
        const [x, y, nx, ny] = R.at(f), [x2, y2] = R.at(f + 0.002);
        let tx = x2 - x, ty = y2 - y; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        if (Math.random() < 0.9 * (k < 1 ? 1 : 0)) spawn(R.x + x, R.y + y, nx, ny, tx, ty, Math.random() < 0.12 ? 1 : 0);
      }
      R.prog = p;
      if (k < 1) {
        const [x, y] = R.at(p);
        R.trail.unshift([R.x + x, R.y + y]); R.trail.length = Math.min(R.trail.length, 9);
        R.trail.forEach(([hx, hy], i) => {
          const s = 46 * (1 - i / 11), a = 0.85 * (1 - i / 9);
          ctx.globalAlpha = a; ctx.drawImage(head, hx - s / 2, hy - s / 2, s, s);
        });
      }
      /* Schluss: der ganze Rahmen funkelt kurz auf. */
      if (!R.finale && k >= 0.8) {
        R.finale = true;
        for (let i = 0; i < 46; i++) {
          const [x, y, nx, ny] = R.at(Math.random());
          parts.push({ x: R.x + x, y: R.y + y, vx: nx * rnd(4, 30), vy: ny * rnd(4, 30) - rnd(0, 12),
            age: -rnd(0, 0.25), life: rnd(0.45, 0.9), size: Math.random() < 0.35 ? rnd(8, 15) : rnd(2.5, 5),
            tint: (Math.random() * TINTS.length) | 0, kind: Math.random() < 0.35 ? 1 : 0, f: rnd(16, 30), ph: rnd(0, 6.28) });
        }
      }
      return k < 1.05;
    });

    /* Partikel bewegen und zeichnen. */
    const g = 210;
    parts = parts.filter((P) => {
      P.age += dt;
      if (P.age < 0) return true;
      if (P.age >= P.life) return false;
      const drag = Math.exp(-2.4 * (P.dk || 1) * dt);
      P.vx *= drag; P.vy = P.vy * drag + g * (P.gk === undefined ? 1 : P.gk) * dt;
      if (P.sway) P.vx += Math.sin(P.ph + P.age * 2.2) * P.sway * dt;
      P.x += P.vx * dt; P.y += P.vy * dt;
      const k = P.age / P.life, fade = (1 - k) * (1 - k);
      const tw = 0.3 + 0.7 * Math.pow(Math.max(0, Math.sin(P.ph + P.age * P.f)), 2);
      ctx.globalAlpha = Math.min(1, fade * (0.35 + tw)) * Math.min(1, P.age / 0.12);
      if (P.kind === 2) {
        /* Funke: kurzer Strich entlang der Flugrichtung, normal gemalt (nicht additiv),
           damit er auch auf hellen Karten sichtbar bleibt. Kühlt von Hellgold nach Orange ab. */
        const sp = Math.hypot(P.vx, P.vy), len = Math.min(30, 3 + sp * 0.028);
        const ux = sp ? P.vx / sp : 0, uy = sp ? P.vy / sp : 1;
        const heat = 1 - k;
        const rC = Math.round(222 + 33 * heat), gC = Math.round(96 + 110 * heat), bC = Math.round(14 + 50 * heat);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = Math.min(1, (1 - k * k) * (0.7 + 0.3 * tw)) * Math.min(1, P.age / 0.03);
        ctx.strokeStyle = `rgb(${rC},${gC},${bC})`;
        ctx.lineWidth = P.size;
        ctx.beginPath(); ctx.moveTo(P.x - ux * len, P.y - uy * len); ctx.lineTo(P.x, P.y); ctx.stroke();
        ctx.fillStyle = "rgb(255,236,170)";
        ctx.beginPath(); ctx.arc(P.x, P.y, P.size * 0.55, 0, 6.283); ctx.fill();
        ctx.globalCompositeOperation = "lighter";
      } else if (P.kind === 3) {
        /* Kurzer Lichtblitz am Ursprung. */
        const s = P.size * (0.6 + 0.8 * k);
        ctx.globalAlpha = (1 - k) * (1 - k) * 0.9;
        ctx.drawImage(head, P.x - s / 2, P.y - s * 0.3, s, s * 0.6);
      } else if (P.kind === 1) {
        const s = P.size * 2.4 * (0.45 + 0.75 * tw);
        ctx.drawImage(stars[P.tint], P.x - s / 2, P.y - s / 2, s, s);
      } else {
        const s = P.size * 2.2;
        ctx.drawImage(glows[P.tint], P.x - s / 2, P.y - s / 2, s, s);
      }
      return true;
    });
    ctx.globalAlpha = 1;

    if (parts.length || runs.length) raf(frame);
    else { looping = false; ctx.clearRect(0, 0, W, H); }
  }

  /* Goldfunken-Regen über die ganze Breite und eine Fontäne aus einem Punkt. */
  function fx(o) {
    const delay0 = Math.max(0, (now() - o.start) / 1000) * -1;
    if (o.kind === "rain") {
      for (let i = 0; i < o.count; i++) {
        parts.push({ x: rnd(0, W), y: rnd(-30, H * 0.25), vx: rnd(-12, 12), vy: rnd(25, 80),
          age: -rnd(0, o.spread || 1) - delay0 * 0, life: rnd(2.0, 3.4), size: Math.random() < 0.35 ? rnd(11, 19) : rnd(3.5, 7.5),
          tint: (Math.random() * TINTS.length) | 0, kind: Math.random() < 0.35 ? 1 : 0, f: rnd(10, 26), ph: rnd(0, 6.28),
          gk: 0.18, dk: 0.35, sway: rnd(8, 22) });
      }
    } else if (o.kind === "sparks") {
      /* Funkenflug aus der Oberkante eines Knopfs: schnell, starker Luftwiderstand, fällt dann zurück. */
      for (let i = 0; i < o.count; i++) {
        const a = -Math.PI / 2 + rnd(-1.15, 1.15), sp = rnd(380, 1150) * (0.6 + 0.4 * Math.cos(a + Math.PI / 2));
        parts.push({ x: o.x + rnd(-o.w / 2, o.w / 2), y: o.y + rnd(-2, 4), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          age: -rnd(0, 0.22) * Math.random(), life: rnd(0.45, 1.15), size: rnd(1.4, 2.6),
          tint: (Math.random() * TINTS.length) | 0, kind: 2, f: rnd(18, 40), ph: rnd(0, 6.28), gk: 3.2, dk: 1.25 });
      }
    } else if (o.kind === "burst") {
      for (let i = 0; i < o.count; i++) {
        const a = -Math.PI / 2 + rnd(-0.75, 0.75), sp = rnd(260, 620);
        parts.push({ x: o.x + rnd(-o.w / 2, o.w / 2), y: o.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          age: -rnd(0, 0.18), life: rnd(1.2, 2.0), size: Math.random() < 0.3 ? rnd(11, 17) : rnd(3, 6.5),
          tint: (Math.random() * TINTS.length) | 0, kind: Math.random() < 0.3 ? 1 : 0, f: rnd(14, 30), ph: rnd(0, 6.28), gk: 1.1, dk: 1 });
      }
    }
    if (!looping) { looping = true; last = now(); raf(frame); }
  }

  return { resize, run, fx };
}
