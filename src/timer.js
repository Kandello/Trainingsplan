/* ============================================================
   5b. Pausentimer
   ------------------------------------------------------------
   Pausendauer je Übung (exSpec[id].rest, mit dem Konto synchronisiert).
   Uhrsymbol antippen startet, gedrückt halten stellt ein (speichert nur, startet
   nicht). Läuft die Pause,
   wächst eine schmale Linie von oben Mitte im Uhrzeigersinn am Bildschirm-
   rand entlang; ist das Rechteck geschlossen, folgen ein leiser Ton und
   1 s Vibration. Zeitbasis ist der Endzeitpunkt (ui.restTimer), damit
   Sperren, App-Wechsel und Neuladen nichts verschieben. In der Android-Hülle
   stellt Start einen Systemwecker (RestAlarm), der Ton und Vibration selbst
   abspielt; die Seite gibt dort kein eigenes Signal.
   ============================================================ */
const REST_PRESETS = [90, 120, 150, 180];
const REST_MIN = 15, REST_MAX = 600;
function fmtRest(sec){ sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"); }

/* Brücke zur Android-Hülle (MinMax-App). Capacitor fügt window.Capacitor nur
   dort ein; im Browser und am PC ist active() false und nichts ändert sich. */
var NativeShell = (function(){
  function cap(){ return window.Capacitor; }
  function active(){
    var c = cap();
    return !!(c && typeof c.getPlatform === "function" && c.getPlatform() === "android" && typeof c.nativePromise === "function");
  }
  function has(plugin){
    var c = cap();
    return !!(active() && Array.isArray(c.PluginHeaders) && c.PluginHeaders.some(function(p){ return p && p.name === plugin; }));
  }
  function call(plugin, method, options){
    if(!active()) return Promise.reject(new Error("no-shell"));
    try{ return Promise.resolve(cap().nativePromise(plugin, method, options || {})); }
    catch(e){ return Promise.reject(e); }
  }
  return { active:active, has:has, call:call };
})();

var RestTimer = (function(){
  var tickId = null, overlay = null, audio = null, sheetEx = null, sheetValue = 90;
  var REST_ALARM_ID = 1, failedAt = null;

  /* ---- Wecker der Android-Hülle ---- */
  function alarmed(){ return NativeShell.active() && NativeShell.has("RestAlarm"); }
  function alarm(method, options){
    if(!alarmed()) return;
    if(method === "schedule") failedAt = null;
    NativeShell.call("RestAlarm", method, options).catch(function(e){
      // Wecker nicht gesetzt: Die Seite signalisiert dann selbst (Rückfall).
      if(method === "schedule") failedAt = options.at;
      console.warn("RestAlarm." + method, e);
    });
  }
  /** Signalisiert der Wecker der Hülle dieses Pausenende? */
  function nativeSignals(endAt){ return alarmed() && failedAt !== endAt; }

  function state(){ var t = ui.restTimer; return t && t.exId && t.endAt ? t : null; }
  function restOf(exId){ var e = POOL[exId]; return e && e.rest ? e.rest : null; }

  function clockIcon(){
    var ic = svg("svg", { viewBox:"0 0 24 24", fill:"none", stroke:"currentColor", "stroke-width":"2",
      "stroke-linecap":"round", "stroke-linejoin":"round", "aria-hidden":"true" });
    svg("circle", { cx:12, cy:13, r:8 }, ic);
    svg("path", { d:"M12 9v4l2.5 2M10 2h4" }, ic);
    return ic;
  }
  function label(exId){
    var t = state();
    if(t && t.exId === exId) return fmtRest((t.endAt - Date.now()) / 1000);
    var r = restOf(exId);
    return r ? fmtRest(r) : "";
  }
  function paint(b){
    var exId = b.getAttribute("data-rest-ex"), t = state(), running = !!(t && t.exId === exId);
    var txt = b.querySelector(".rest-txt"), l = label(exId);
    if(txt.textContent !== l) txt.textContent = l;
    b.classList.toggle("is-running", running);
    b.classList.toggle("has-time", !!l);
    var name = (POOL[exId] || {}).n || "";
    b.setAttribute("aria-label", running ? "Pause " + l + " läuft — antippen zum Abbrechen"
      : restOf(exId) ? "Pause " + l + " starten — " + name + ". Gedrückt halten zum Einstellen."
      : "Pausenzeit einstellen — " + name);
  }
  function paintAll(){ document.querySelectorAll("[data-rest-ex]").forEach(paint); }

  function button(exId){
    var b = h("button", { type:"button", class:"rest-btn", "data-rest-ex":exId });
    b.appendChild(clockIcon());
    b.appendChild(h("span", { class:"rest-txt" }));
    var pressTimer = null, longPressed = false;
    b.addEventListener("pointerdown", function(){
      longPressed = false;
      clearTimeout(pressTimer);
      pressTimer = setTimeout(function(){ longPressed = true; openSheet(exId); }, 500);
    });
    ["pointerup","pointerleave","pointercancel"].forEach(function(ev){
      b.addEventListener(ev, function(){ clearTimeout(pressTimer); });
    });
    b.addEventListener("contextmenu", function(e){ e.preventDefault(); });
    b.addEventListener("click", function(){
      if(longPressed){ longPressed = false; return; }
      var t = state();
      if(t && t.exId === exId){ stop(); return; }
      var r = restOf(exId);
      if(r) start(exId, r); else openSheet(exId);
    });
    paint(b);
    return b;
  }

  /* ---- Einstellung ---- */
  function showValue(){ document.getElementById("rest-value").textContent = fmtRest(sheetValue); }
  function openSheet(exId){
    sheetEx = exId;
    sheetValue = restOf(exId) || 90;
    document.getElementById("rest-dlg-lead").textContent = (POOL[exId] || {}).n || "";
    var box = document.getElementById("rest-presets");
    box.replaceChildren();
    REST_PRESETS.forEach(function(sec){
      var p = h("button", { type:"button", class:"rest-preset" + (sec === restOf(exId) ? " is-current" : ""), text:fmtRest(sec),
        "aria-label":fmtRest(sec) + " Minuten speichern" });
      p.addEventListener("click", function(){ choose(sec); });
      box.appendChild(p);
    });
    showValue();
    var dlg = document.getElementById("rest-dialog");
    if(typeof dlg.showModal === "function"){ if(!dlg.open) dlg.showModal(); } else dlg.setAttribute("open", "");
  }
  function closeSheet(){
    var dlg = document.getElementById("rest-dialog");
    if(typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open");
  }
  function choose(sec){
    var exId = sheetEx;
    if(!exId) return;
    sec = Math.min(REST_MAX, Math.max(REST_MIN, sec));
    setSpec(exId, { rest:sec });
    closeSheet();
    paintAll();
  }
  function wire(){
    var dlg = document.getElementById("rest-dialog");
    dlg.addEventListener("click", function(e){ if(e.target === dlg) closeSheet(); });
    document.getElementById("rest-minus").addEventListener("click", function(){ sheetValue = Math.max(REST_MIN, sheetValue - 15); showValue(); });
    document.getElementById("rest-plus").addEventListener("click", function(){ sheetValue = Math.min(REST_MAX, sheetValue + 15); showValue(); });
    document.getElementById("rest-start").addEventListener("click", function(){ choose(sheetValue); });
  }

  /* ---- Randlinie ---- */
  function edgePath(w, hgt){
    var i = 2.5, r = Math.min(30, w / 6), cx = w / 2;
    var L = i, T = i, R = w - i, B = hgt - i;
    return "M" + cx + " " + T + " H" + (R - r) + " A" + r + " " + r + " 0 0 1 " + R + " " + (T + r)
      + " V" + (B - r) + " A" + r + " " + r + " 0 0 1 " + (R - r) + " " + B
      + " H" + (L + r) + " A" + r + " " + r + " 0 0 1 " + L + " " + (B - r)
      + " V" + (T + r) + " A" + r + " " + r + " 0 0 1 " + (L + r) + " " + T + " Z";
  }
  function ensureOverlay(){
    if(overlay) return overlay;
    overlay = svg("svg", { class:"rest-edge", "aria-hidden":"true" });
    var defs = svg("defs", {}, overlay);
    var g = svg("linearGradient", { id:"rest-grad", x1:"0", y1:"0", x2:"0.35", y2:"1" }, defs);
    svg("stop", { offset:"0", "stop-color":"#cfe3f7" }, g);
    svg("stop", { offset:"0.55", "stop-color":"#7fb0e3" }, g);
    svg("stop", { offset:"1", "stop-color":"#3f78b8" }, g);
    svg("path", { class:"rest-edge-line", pathLength:"1000", stroke:"url(#rest-grad)" }, overlay);
    document.body.appendChild(overlay);
    window.addEventListener("resize", layout);
    return overlay;
  }
  function layout(){
    if(!overlay) return;
    var w = window.innerWidth, hgt = window.innerHeight;
    overlay.setAttribute("viewBox", "0 0 " + w + " " + hgt);
    overlay.querySelector("path").setAttribute("d", edgePath(w, hgt));
  }
  function showLine(t){
    ensureOverlay(); layout();
    var line = overlay.querySelector("path"), total = t.total * 1000, elapsed = Math.max(0, total - (t.endAt - Date.now()));
    line.style.animation = "none";
    void line.getBoundingClientRect();
    line.style.animation = "rest-draw " + total + "ms linear " + (-elapsed) + "ms forwards";
    overlay.classList.remove("is-done");
    overlay.classList.add("is-on");
  }
  function hideLine(done){
    if(!overlay) return;
    if(done){
      overlay.classList.add("is-done");
      setTimeout(function(){ if(overlay && !state()) overlay.classList.remove("is-on", "is-done"); }, 900);
    } else overlay.classList.remove("is-on", "is-done");
  }

  /* ---- Signal ---- */
  function unlockAudio(){
    try{
      var AC = window.AudioContext || window.webkitAudioContext;
      if(!AC) return;
      if(!audio) audio = new AC();
      if(audio.state === "suspended") audio.resume();
    }catch(e){}
  }
  function chime(){
    try{
      if(!audio) return;
      var now = audio.currentTime;
      [[784, 0], [1047, 0.16]].forEach(function(n){
        var o = audio.createOscillator(), g = audio.createGain();
        o.type = "sine"; o.frequency.value = n[0];
        g.gain.setValueAtTime(0.0001, now + n[1]);
        g.gain.exponentialRampToValueAtTime(0.09, now + n[1] + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + n[1] + 0.42);
        o.connect(g); g.connect(audio.destination);
        o.start(now + n[1]); o.stop(now + n[1] + 0.45);
      });
    }catch(e){}
  }
  function signal(){
    chime();
    if(navigator.vibrate) try{ navigator.vibrate(1000); }catch(e){}
  }

  /* ---- Ablauf ---- */
  function persist(){ try{ saveUi(); }catch(e){} }
  function start(exId, sec){
    unlockAudio();
    ui.restTimer = { exId:exId, endAt:Date.now() + sec * 1000, total:sec };
    persist();
    alarm("schedule", { id:REST_ALARM_ID, at:ui.restTimer.endAt });
    showLine(ui.restTimer);
    run();
    paintAll();
    WakeLock.update();
  }
  function detach(){
    if(!state() && !tickId)return;
    alarm("cancel", { id:REST_ALARM_ID });
    clearInterval(tickId); tickId = null;
    hideLine(false);
  }
  function stop(){detach();ui.restTimer=null;persist();paintAll();WakeLock.update();}
  function finish(){
    var endAt = ui.restTimer && ui.restTimer.endAt;
    ui.restTimer = null; persist();
    clearInterval(tickId); tickId = null;
    hideLine(true);
    if(!nativeSignals(endAt)) signal();
    paintAll();
    WakeLock.update();
  }
  function tick(){
    var t = state();
    if(!t){ clearInterval(tickId); tickId = null; return; }
    if(Date.now() >= t.endAt){ finish(); return; }
    paintAll();
  }
  function run(){ clearInterval(tickId); tickId = setInterval(tick, 250); }
  /** Nach Neuladen oder Rückkehr: weiterlaufen lassen oder verspätet melden. */
  function resume(){
    var t = state();
    if(!t){ hideLine(false); return; }
    if(Date.now() >= t.endAt){
      // Nur melden, wenn das Ende nicht schon lange zurückliegt.
      if(Date.now() - t.endAt < 10 * 60 * 1000) finish(); else stop();
      return;
    }
    alarm("schedule", { id:REST_ALARM_ID, at:t.endAt });
    showLine(t); run(); paintAll();
  }
  return { detach:detach, button:button, start:start, stop:stop, tick:tick, resume:resume, wire:wire, openSheet:openSheet,
    get running(){ return !!state(); } };
})();

/* Bildschirm bleibt an, solange ein Trainingstag offen ist oder eine Pause läuft. */
var WakeLock = (function(){
  var lock = null;
  function wanted(){ return document.visibilityState === "visible" && (document.body.classList.contains("is-training") || RestTimer.running); }
  function update(){
    if(!("wakeLock" in navigator)) return;
    if(wanted()){
      if(lock) return;
      navigator.wakeLock.request("screen").then(function(l){
        lock = l;
        l.addEventListener("release", function(){ if(lock === l) lock = null; });
        if(!wanted()) release();
      }).catch(function(){});
    } else release();
  }
  function release(){ if(lock){ var l = lock; lock = null; l.release().catch(function(){}); } }
  document.addEventListener("visibilitychange", update);
  return { update:update };
})();
