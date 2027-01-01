/* ============================================================
   5a. Bewegung
   ------------------------------------------------------------
   Federkurve für kleine Rückmeldungen, View Transitions für Seiten-
   wechsel (Tageskachel wächst zur Tagesansicht), Bottom-Sheets mit
   Wischen zum Schliessen. „Bewegung reduzieren“ schaltet alles ab.
   ============================================================ */
const SPRING = "linear(0, 0.006, 0.025 2.8%, 0.101 6.1%, 0.539 18.9%, 0.721 25.3%, 0.849 31.5%, 0.937 38.1%, 0.968 41.8%, 0.991 45.7%, 1.006 50.1%, 1.015 55%, 1.017 63.9%, 1.001)";
function reducedMotion(){ return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
/** Rollende Zahl per <number-flow>; ohne die Komponente (noch nicht geladen) reiner Text. */
function rollNumber(host, value, opts){
  var NF = window.customElements && customElements.get("number-flow");
  var nf = host.firstElementChild && host.firstElementChild.localName === "number-flow" ? host.firstElementChild : null;
  if(!NF){ if(nf || host.textContent !== String(value)) host.textContent = String(value); return; }
  try {
    if(!nf){
      nf = document.createElement("number-flow");
      nf.locales = "de-DE";
      nf.format = { maximumFractionDigits: 0 };
      nf.respectMotionPreference = false;
      nf.update(value);
      host.replaceChildren(nf);
      return;
    }
    nf.animated = !reducedMotion();
    if(opts && opts.duration) nf.transformTiming = nf.spinTiming = { duration: opts.duration, easing: "cubic-bezier(.32,.72,0,1)" };
    nf.update(value);
  } catch(e){ host.textContent = String(value); }
}
/* number-flow.js lädt verzögert: Zähler, die vorher als Text entstanden sind,
   still auf die Komponente umstellen, damit schon die nächste Änderung rollt. */
if(window.customElements && customElements.whenDefined) customElements.whenDefined("number-flow").then(function(){
  document.querySelectorAll(".summary-n").forEach(function(host){
    var v = parseInt(host.textContent, 10);
    if(!host.firstElementChild && isFinite(v)) rollNumber(host, v);
  });
}, function(){});
/** Kleine Federbewegung per Web Animations API; still ohne Unterstützung. */
function pop(el, frames, ms){
  if(!el || !el.animate || reducedMotion()) return;
  try{ el.animate(frames, { duration:ms || 380, easing:SPRING }); }
  catch(e){ try{ el.animate(frames, { duration:ms || 380, easing:"cubic-bezier(.2,.8,.2,1)" }); }catch(ignore){} }
}
function buzz(ms){ if(navigator.vibrate) try{ navigator.vibrate(ms); }catch(e){} }
/** Seitenwechsel durch den Nutzer – mit Übergang, wenn der Browser ihn kann. */
if(document.startViewTransition) document.documentElement.classList.add("has-vt");
function goTo(id, opts){
  opts = opts || {};
  function apply(){ showTab(id, opts); window.scrollTo({ top:0, behavior:"auto" }); }
  if(!document.startViewTransition || reducedMotion() || ui.tab === id){ apply(); return; }
  var from = ui.tab, root = document.documentElement;
  /* Übersicht ↔ Trainingstag schiebt die ganze Seite, ohne Titel-Morph. */
  var push = (from === "overview" && dayById(id)) ? "push" : (id === "overview" && dayById(from)) ? "push-back" : "";
  /* Vorwärts = weiter rechts in Übersicht → Trainingstage → Fortschritt. */
  var order = ["overview"].concat(DAYS.map(function(d){ return d.id; }), ["progress"]);
  root.dataset.vt = push || (order.indexOf(id) >= order.indexOf(from) ? "fwd" : "back");
  var vt;
  try{
    vt = document.startViewTransition(apply);
  }catch(e){ delete root.dataset.vt; apply(); return; }
  vt.finished.catch(function(){}).then(function(){
    delete root.dataset.vt;
  });
}
/** Bottom-Sheets: nach unten ziehen schliesst. Mit dem Finger von überall
    (sobald nichts mehr nach oben zu scrollen ist), mit der Maus am Griff.
    Finger laufen über Touch-Ereignisse: Zeiger-Ereignisse bricht der Browser
    beim ersten Zug mit pointercancel ab, weil er selbst scrollen will. */
function wireSheets(){
  document.querySelectorAll("dialog.sheet").forEach(function(dlg){
    if(dlg.querySelector(".sheet-grip")) return;
    dlg.insertBefore(h("div", { class:"sheet-grip", "aria-hidden":"true" }), dlg.firstChild);
    var start = null, dy = 0;
    function begin(x, y, target){ start = { x:x, y:y, t:Date.now(), target:target, live:false }; dy = 0; }
    function drag(y){
      start.live = true;
      dy = Math.max(0, y - start.y);
      dlg.classList.add("is-dragging");
      dlg.style.transform = "translateY(" + dy + "px)";
    }
    function end(cancelled){
      if(!start) return;
      var live = start.live, fast = dy > 30 && dy / Math.max(1, Date.now() - start.t) > 0.6;
      start = null;
      dlg.classList.remove("is-dragging");
      if(live && !cancelled && (dy > 90 || fast)) closeSheetDialog(dlg);
      dlg.style.transform = "";
    }
    function scrolled(el){
      for(; el; el = el.parentElement){
        if(el.scrollTop > 0) return true;
        if(el === dlg) return false;
      }
      return false;
    }
    dlg.addEventListener("touchstart", function(e){
      start = null;
      if(e.touches.length !== 1 || e.target === dlg && e.touches[0].clientY < dlg.getBoundingClientRect().top) return;
      if(e.target.closest("input,select,textarea")) return;
      begin(e.touches[0].clientX, e.touches[0].clientY, e.target);
    }, { passive:true });
    dlg.addEventListener("touchmove", function(e){
      if(!start) return;
      var t = e.touches[0];
      if(!start.live){
        var mx = t.clientX - start.x, my = t.clientY - start.y;
        if(!mx && !my) return;
        /* Nur ein Zug nach unten gehört dem Fenster; sonst scrollt der Browser. */
        if(my <= Math.abs(mx) || scrolled(start.target)){ start = null; return; }
      }
      if(e.cancelable) e.preventDefault();
      drag(t.clientY);
    }, { passive:false });
    dlg.addEventListener("touchend", function(){ end(false); });
    dlg.addEventListener("touchcancel", function(){ end(true); });
    dlg.addEventListener("pointerdown", function(e){
      if(e.pointerType === "touch") return;
      if(e.clientY - dlg.getBoundingClientRect().top > 48 || e.target.closest("input,select,textarea")) return;
      begin(e.clientX, e.clientY, e.target);
      try{ dlg.setPointerCapture(e.pointerId); }catch(ignore){}
    });
    dlg.addEventListener("pointermove", function(e){ if(start && e.pointerType !== "touch") drag(e.clientY); });
    dlg.addEventListener("pointerup", function(e){ if(e.pointerType !== "touch") end(false); });
    dlg.addEventListener("pointercancel", function(e){ if(e.pointerType !== "touch") end(true); });
  });
  /* Der Verlauf ist nur zum Ansehen: Tippen daneben schliesst ihn. */
  var hist = document.getElementById("dayhist-dialog");
  hist.addEventListener("click", function(e){
    if(e.target === hist && e.clientY < hist.getBoundingClientRect().top) closeSheetDialog(hist);
  });
}
function closeSheetDialog(dlg){
  if(!dlg.dispatchEvent(new Event("cancel", { cancelable:true }))) return;
  if(typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open");
}

/* Menü: Pläne, Farben, Sync, Daten. Jeder Eintrag schliesst das Menü. */
function openMenu(){
  var dlg=document.getElementById('menu-dialog');
  if(typeof dlg.showModal==='function'){if(!dlg.open)dlg.showModal();}else dlg.setAttribute('open','');
}
function closeMenu(){
  var dlg=document.getElementById('menu-dialog');
  if(!dlg.open)return;
  if(typeof dlg.close==='function')dlg.close();else dlg.removeAttribute('open');
}
function wireMenu(){
  var dlg=document.getElementById('menu-dialog');
  document.getElementById('menu-btn').addEventListener('click',openMenu);
  var data=document.getElementById('data-dialog');
  function closeData(){if(data.open){if(typeof data.close==='function')data.close();else data.removeAttribute('open');}}
  document.getElementById('menu-data').addEventListener('click',function(){
    if(typeof data.showModal==='function'){if(!data.open)data.showModal();}else data.setAttribute('open','');
  });
  document.getElementById('menu-export').addEventListener('click',function(){closeData();exportData();});
  document.getElementById('menu-import').addEventListener('click',function(){closeData();importData();});
  data.addEventListener('click',function(e){if(e.target===data)closeData();});
  dlg.addEventListener('click',function(e){
    if(e.target===dlg||e.target.closest('button'))closeMenu();
  });
}
