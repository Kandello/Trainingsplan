/* Glitzer-Ebene: Partikel am Kartenrand (Goldrahmen) und Funkenflug aus einem Knopf.
   Gezeichnet wird auf einem festen Canvas über der Seite, wenn möglich in einem
   eigenen Rechenstrang (Worker + OffscreenCanvas), sonst im normalen Seitenablauf.
   Ohne Canvas bleibt alles still (mode "off"). Bewegung reduzieren prüft der Aufrufer. */
(function(root){
"use strict";

/* Die Engine ist in sich geschlossen: ihr Quelltext wird auch als Worker-Code verwendet. */
function makeEngine(canvas, raf, now){
  function bezier(x1, y1, x2, y2){
    var cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    var cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    function X(t){ return ((ax * t + bx) * t + cx) * t; }
    function Y(t){ return ((ay * t + by) * t + cy) * t; }
    return function(x){
      if(x <= 0) return 0; if(x >= 1) return 1;
      var lo = 0, hi = 1, t = x;
      for(var i = 0; i < 18; i++){ if(X(t) < x) lo = t; else hi = t; t = (lo + hi) / 2; }
      return Y(t);
    };
  }
  var ease = bezier(0.45, 0.05, 0.3, 1);
  function rnd(a, b){ return a + Math.random() * (b - a); }

  /* Rand eines abgerundeten Rechtecks: Punkt und Richtung nach außen. */
  function perimeter(w, h, r){
    var sw = w - 2 * r, sh = h - 2 * r, arc = (Math.PI / 2) * r;
    var segs = [sw, arc, sh, arc, sw, arc, sh, arc], total = 0, k;
    for(k = 0; k < 8; k++) total += segs[k];
    return function(f){
      var d = Math.min(1, Math.max(0, f)) * total, i = 0;
      while(i < 7 && d > segs[i]){ d -= segs[i]; i++; }
      var a = d / r;
      switch(i){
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

  function makeCanvas(w, h){
    if(typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
    var c = document.createElement("canvas"); c.width = w; c.height = h; return c;
  }

  /* Leuchtpunkt in einer Farbe (vorab gemalt, danach nur noch kopiert). */
  function glowSprite(rgb){
    var S = 64, c = makeCanvas(S, S), g = c.getContext("2d");
    var grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.12, "rgba(" + rgb + ",1)");
    grad.addColorStop(0.3, "rgba(" + rgb + ",.45)");
    grad.addColorStop(0.6, "rgba(" + rgb + ",.12)");
    grad.addColorStop(1, "rgba(" + rgb + ",0)");
    g.fillStyle = grad; g.fillRect(0, 0, S, S);
    return c;
  }
  /* Funkelstern: dünne Lichtstrahlen in Kreuzform um einen hellen Kern. */
  function starSprite(rgb){
    var S = 96, c = makeCanvas(S, S), g = c.getContext("2d"), m = S / 2;
    g.globalCompositeOperation = "lighter";
    function ray(angle, len, wid){
      g.save(); g.translate(m, m); g.rotate(angle);
      var lg = g.createLinearGradient(-len, 0, len, 0);
      lg.addColorStop(0, "rgba(" + rgb + ",0)"); lg.addColorStop(0.5, "rgba(255,255,255,1)"); lg.addColorStop(1, "rgba(" + rgb + ",0)");
      g.fillStyle = lg; g.beginPath(); g.ellipse(0, 0, len, wid, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
    ray(0, m, 1.6); ray(Math.PI / 2, m, 1.6); ray(Math.PI / 4, m * 0.5, 1.1); ray(-Math.PI / 4, m * 0.5, 1.1);
    var grad = g.createRadialGradient(m, m, 0, m, m, m * 0.45);
    grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(0.3, "rgba(" + rgb + ",.6)"); grad.addColorStop(1, "rgba(" + rgb + ",0)");
    g.fillStyle = grad; g.fillRect(0, 0, S, S);
    return c;
  }

  var ctx = canvas.getContext("2d");
  if(!ctx) throw new Error("kein Canvas");
  var TINTS = ["255,214,110", "255,232,160", "246,196,82", "255,246,215"];
  var glows = TINTS.map(glowSprite), stars = TINTS.map(starSprite);
  var head = glowSprite("255,226,140");
  var W = 0, H = 0, dpr = 1, parts = [], runs = [], looping = false, last = 0;

  function resize(w, h, d){
    W = w; H = h; dpr = d;
    canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
  }

  function spawn(x, y, nx, ny, tx, ty, kind){
    if(parts.length > 700) return;
    var out = rnd(18, 120), back = rnd(0, 60);
    parts.push({
      x: x, y: y,
      vx: nx * out - tx * back + rnd(-22, 22),
      vy: ny * out - ty * back + rnd(-22, 22) - rnd(0, 30),
      age: 0, life: rnd(0.45, 1.15),
      size: kind === 1 ? rnd(7, 14) : rnd(2.2, 6.5),
      tint: (Math.random() * TINTS.length) | 0,
      kind: kind, f: rnd(14, 34), ph: rnd(0, 6.28)
    });
  }

  function start(){
    if(!looping){ looping = true; last = now(); raf(frame); }
  }

  function run(o){
    runs.push({ x: o.x, y: o.y, start: o.start, duration: o.duration,
      at: perimeter(o.w, o.h, o.r), prog: 0, trail: [], finale: false });
    start();
  }

  function frame(){
    var t = now(), dt = Math.min(0.05, (t - last) / 1000); last = t;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";

    /* Spitze der Goldlinie: Funken entlang des zurückgelegten Wegstücks. */
    runs = runs.filter(function(R){
      var k = (t - R.start) / R.duration;
      if(k < 0) return true;
      var p = ease(Math.min(1, k));
      var steps = Math.max(1, Math.ceil((p - R.prog) * 160));
      for(var i = 1; i <= steps; i++){
        var f = R.prog + ((p - R.prog) * i) / steps;
        var a = R.at(f), b = R.at(f + 0.002);
        var tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        if(Math.random() < 0.9 * (k < 1 ? 1 : 0)) spawn(R.x + a[0], R.y + a[1], a[2], a[3], tx, ty, Math.random() < 0.12 ? 1 : 0);
      }
      R.prog = p;
      if(k < 1){
        var hp = R.at(p);
        R.trail.unshift([R.x + hp[0], R.y + hp[1]]); R.trail.length = Math.min(R.trail.length, 9);
        R.trail.forEach(function(h, i){
          var s = 46 * (1 - i / 11);
          ctx.globalAlpha = 0.85 * (1 - i / 9); ctx.drawImage(head, h[0] - s / 2, h[1] - s / 2, s, s);
        });
      }
      /* Schluss: der ganze Rahmen funkelt kurz auf. */
      if(!R.finale && k >= 0.8){
        R.finale = true;
        for(var n = 0; n < 46; n++){
          var q = R.at(Math.random());
          parts.push({ x: R.x + q[0], y: R.y + q[1], vx: q[2] * rnd(4, 30), vy: q[3] * rnd(4, 30) - rnd(0, 12),
            age: -rnd(0, 0.25), life: rnd(0.45, 0.9), size: Math.random() < 0.35 ? rnd(8, 15) : rnd(2.5, 5),
            tint: (Math.random() * TINTS.length) | 0, kind: Math.random() < 0.35 ? 1 : 0, f: rnd(16, 30), ph: rnd(0, 6.28) });
        }
      }
      return k < 1.05;
    });

    /* Partikel bewegen und zeichnen. */
    var g = 210;
    parts = parts.filter(function(P){
      P.age += dt;
      if(P.age < 0) return true;
      if(P.age >= P.life) return false;
      var drag = Math.exp(-2.4 * (P.dk || 1) * dt);
      P.vx *= drag; P.vy = P.vy * drag + g * (P.gk === undefined ? 1 : P.gk) * dt;
      P.x += P.vx * dt; P.y += P.vy * dt;
      var k = P.age / P.life, fade = (1 - k) * (1 - k);
      var tw = 0.3 + 0.7 * Math.pow(Math.max(0, Math.sin(P.ph + P.age * P.f)), 2);
      ctx.globalAlpha = Math.min(1, fade * (0.35 + tw)) * Math.min(1, P.age / 0.12);
      if(P.kind === 2){
        /* Funke: kurzer Strich entlang der Flugrichtung, normal gemalt (nicht additiv),
           damit er auch auf hellen Karten sichtbar bleibt. Kühlt von Hellgold nach Orange ab. */
        var sp = Math.hypot(P.vx, P.vy), len = Math.min(30, 3 + sp * 0.028);
        var ux = sp ? P.vx / sp : 0, uy = sp ? P.vy / sp : 1, heat = 1 - k;
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = Math.min(1, (1 - k * k) * (0.7 + 0.3 * tw)) * Math.min(1, P.age / 0.03);
        ctx.strokeStyle = "rgb(" + Math.round(222 + 33 * heat) + "," + Math.round(96 + 110 * heat) + "," + Math.round(14 + 50 * heat) + ")";
        ctx.lineWidth = P.size;
        ctx.beginPath(); ctx.moveTo(P.x - ux * len, P.y - uy * len); ctx.lineTo(P.x, P.y); ctx.stroke();
        ctx.fillStyle = "rgb(255,236,170)";
        ctx.beginPath(); ctx.arc(P.x, P.y, P.size * 0.55, 0, 6.283); ctx.fill();
        ctx.globalCompositeOperation = "lighter";
      } else if(P.kind === 3){
        /* Kurzer Lichtblitz am Ursprung. */
        var fs = P.size * (0.6 + 0.8 * k);
        ctx.globalAlpha = (1 - k) * (1 - k) * 0.9;
        ctx.drawImage(head, P.x - fs / 2, P.y - fs * 0.3, fs, fs * 0.6);
      } else if(P.kind === 1){
        var ss = P.size * 2.4 * (0.45 + 0.75 * tw);
        ctx.drawImage(stars[P.tint], P.x - ss / 2, P.y - ss / 2, ss, ss);
      } else {
        var gs = P.size * 2.2;
        ctx.drawImage(glows[P.tint], P.x - gs / 2, P.y - gs / 2, gs, gs);
      }
      return true;
    });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    /* Nichts mehr am Leben: Schleife anhalten und Fläche leeren. */
    if(parts.length || runs.length) raf(frame);
    else { looping = false; ctx.clearRect(0, 0, W, H); }
  }

  /* Funkenflug aus der Oberkante eines Knopfs: schnell, starker Luftwiderstand, fällt dann zurück. */
  function fx(o){
    if(o.kind !== "sparks") return;
    for(var i = 0; i < o.count; i++){
      var a = -Math.PI / 2 + rnd(-1.15, 1.15), sp = rnd(380, 1150) * (0.6 + 0.4 * Math.cos(a + Math.PI / 2));
      parts.push({ x: o.x + rnd(-o.w / 2, o.w / 2), y: o.y + rnd(-2, 4), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        age: -rnd(0, 0.22) * Math.random(), life: rnd(0.45, 1.15), size: rnd(1.4, 2.6),
        tint: (Math.random() * TINTS.length) | 0, kind: 2, f: rnd(18, 40), ph: rnd(0, 6.28), gk: 3.2, dk: 1.25 });
    }
    parts.push({ x: o.x, y: o.y, vx: 0, vy: 0, age: 0, life: 0.28, size: o.w * 1.6,
      tint: 0, kind: 3, f: 20, ph: 0, gk: 0, dk: 1 });
    start();
  }

  return { resize: resize, run: run, fx: fx };
}

/* Worker-Rumpf: bekommt die Engine als Argument, Quelltext siehe Blob unten. */
function workerMain(makeEngine){
  var engine = null;
  var now = function(){ return performance.timeOrigin + performance.now(); };
  var raf = self.requestAnimationFrame ? function(f){ return self.requestAnimationFrame(f); } : function(f){ return setTimeout(f, 16); };
  self.onmessage = function(e){
    var m = e.data;
    if(m.type === "init"){ engine = makeEngine(m.canvas, raf, now); engine.resize(m.w, m.h, m.dpr); }
    else if(!engine) return;
    else if(m.type === "resize") engine.resize(m.w, m.h, m.dpr);
    else if(m.type === "run") engine.run(m.run);
    else if(m.type === "fx") engine.fx(m.fx);
  };
}

var api = null, failed = false;
var Glitter = { mode: "off", card: card, sparks: sparks };

function now(){ return performance.timeOrigin + performance.now(); }
function size(){ return { w: root.innerWidth, h: root.innerHeight, dpr: Math.min(2, root.devicePixelRatio || 1) }; }

function newCanvas(){
  var c = root.document.createElement("canvas");
  c.className = "glitter-layer";
  c.setAttribute("aria-hidden", "true");
  c.style.cssText = "position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:65";
  root.document.body.appendChild(c);
  return c;
}

function mainThread(canvas){
  var eng = makeEngine(canvas, function(f){ return root.requestAnimationFrame(f); }, now);
  function fit(){ var s = size(); eng.resize(s.w, s.h, s.dpr); }
  fit();
  return { run: eng.run, fx: eng.fx, resize: fit };
}

/* Die Ebene entsteht erst beim ersten Aufruf. */
function init(){
  if(api) return api;
  if(failed || !root.document || !root.document.body) return null;
  /* jsdom hat keinen Canvas; gar nicht erst versuchen (sonst Meldung in der Konsole). */
  if(/jsdom/i.test((root.navigator && root.navigator.userAgent) || "")){ failed = true; return null; }
  var canvas = newCanvas();
  try{
    if(!canvas.transferControlToOffscreen || !root.Worker || !root.Blob || !root.URL || !root.URL.createObjectURL) throw new Error("kein Worker");
    var src = "(" + workerMain.toString() + ")(" + makeEngine.toString() + ")";
    var worker = new root.Worker(root.URL.createObjectURL(new root.Blob([src], { type: "text/javascript" })));
    var off = canvas.transferControlToOffscreen(), s = size();
    worker.postMessage({ type: "init", canvas: off, w: s.w, h: s.h, dpr: s.dpr }, [off]);
    api = {
      run: function(r){ worker.postMessage({ type: "run", run: r }); },
      fx: function(f){ worker.postMessage({ type: "fx", fx: f }); },
      resize: function(){ var z = size(); worker.postMessage({ type: "resize", w: z.w, h: z.h, dpr: z.dpr }); }
    };
    Glitter.mode = "worker";
    /* Startet der Worker nicht (z. B. gesperrt), auf den Seitenablauf ausweichen. */
    worker.onerror = function(){
      canvas.remove(); canvas = newCanvas();
      try{
        var m = mainThread(canvas);
        api.run = m.run; api.fx = m.fx; api.resize = m.resize; Glitter.mode = "page";
      }catch(e){ canvas.remove(); api = null; failed = true; Glitter.mode = "off"; }
    };
  }catch(e){
    canvas.remove(); canvas = newCanvas();
    try{ api = mainThread(canvas); Glitter.mode = "page"; }
    catch(e2){ canvas.remove(); api = null; failed = true; Glitter.mode = "off"; return null; }
  }
  root.addEventListener("resize", function(){ if(api) api.resize(); });
  return api;
}

/* Glitzer um eine Karte, passend zur Goldlinie (Ecken Radius 15). */
function card(el, ms){
  try{
    if(!el || !el.getBoundingClientRect) return;
    var g = init();
    if(!g) return;
    var b = el.getBoundingClientRect();
    g.run({ x: b.left + 1, y: b.top + 1, w: b.width - 2, h: b.height - 2, r: 15, duration: ms || 1000, start: now() });
  }catch(e){}
}

/* Funkenflug aus der Mitte der Oberkante des Knopfs. */
function sparks(button){
  try{
    if(!button || !button.getBoundingClientRect) return;
    var g = init();
    if(!g) return;
    var b = button.getBoundingClientRect();
    g.fx({ kind: "sparks", count: 120, x: b.left + b.width / 2, y: b.top + 2, w: b.width * 0.7, start: now() });
  }catch(e){}
}

root.Glitter = Glitter;
})(typeof window !== "undefined" ? window : globalThis);
