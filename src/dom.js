/* ============================================================
   5. DOM-Helfer
   ============================================================ */
const SVGNS = "http://www.w3.org/2000/svg";
function h(tag, attrs, kids){
  var n = document.createElement(tag);
  if(attrs) for(var k in attrs){
    if(k === "text") n.textContent = attrs[k];
    else if(k === "class") n.className = attrs[k];
    else n.setAttribute(k, attrs[k]);
  }
  if(GLASS_TILE.test(n.className)) n.appendChild(glassLight());
  if(kids) kids.forEach(function(c){ if(c) n.appendChild(c); });
  return n;
}
/** Kacheln, über deren Glas beim Scrollen das Licht wandert (siehe .glass-light). */
var GLASS_TILE = /^(ex|day-tile|training-summary|prefill|save-bar|bf-row|train-cal|card progress-card)( |$)/;
function glassLight(){
  var n = document.createElement("span");
  n.className = "glass-light";
  n.appendChild(document.createElement("b"));
  n.appendChild(document.createElement("i"));
  n.setAttribute("aria-hidden", "true");
  return n;
}
/** Glide: Licht auf den Kacheln nur zeigen, solange jemand selbst scrollt, auch beim Ausrollen.
    Sprünge durch die App (Seitenwechsel, Zurück) lösen es nicht aus. */
(function(){
  var root = document.documentElement, touched = -1e9, timer = 0;
  function touch(){ touched = performance.now(); }
  document.addEventListener("touchmove", touch, {passive:true, capture:true});
  document.addEventListener("wheel", touch, {passive:true, capture:true});
  document.addEventListener("scroll", function(){
    if(!timer){
      if(performance.now() - touched > 400) return;
      root.classList.add("is-gliding");
    }
    clearTimeout(timer);
    timer = setTimeout(function(){ timer = 0; root.classList.remove("is-gliding"); }, 160);
  }, {passive:true, capture:true});
})();
function svg(tag, attrs, parent){
  var n = document.createElementNS(SVGNS, tag);
  if(attrs) for(var k in attrs) n.setAttribute(k, attrs[k]);
  if(parent) parent.appendChild(n);
  return n;
}

/** Modaler Ja/Nein-Dialog. Liefert ein Promise mit true (bestätigt) oder false. */
function askConfirm(opts){
  return new Promise(function(resolve){
    var dlg  = document.getElementById("confirm-dialog");
    var body = document.getElementById("confirm-dlg-body");
    document.getElementById("confirm-dlg-title").textContent = opts.title || "Sicher?";
    document.getElementById("confirm-dlg-lead").textContent  = opts.lead  || "";
    while(body.firstChild) body.removeChild(body.firstChild);
    if(opts.node) body.appendChild(opts.node);

    var yes = document.getElementById("confirm-yes");
    var no  = document.getElementById("confirm-no");
    yes.textContent = opts.okLabel || "OK";
    no.textContent  = opts.cancelLabel || "Abbrechen";
    yes.className = "btn-line " + (opts.danger ? "danger" : "primary");

    var done = false;
    function finish(v){
      if(done) return;
      done = true;
      yes.removeEventListener("click", onYes);
      no.removeEventListener("click", onNo);
      dlg.removeEventListener("close", onClose);
      if(dlg.open){ if(typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open"); }
      resolve(v);
    }
    function onYes(){ finish(true); }
    function onNo(){ finish(false); }
    function onClose(){ finish(false); }

    yes.addEventListener("click", onYes);
    no.addEventListener("click", onNo);
    dlg.addEventListener("close", onClose);

    if(typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    setTimeout(function(){ no.focus(); }, 60);
  });
}

var toastTimer = null;
function toast(msg, action, ms){
  var el = document.getElementById("toast");
  el.textContent = msg;
  if(action){
    var b = h("button", { type:"button", class:"toast-action", text:action.label });
    b.addEventListener("click", function(){
      clearTimeout(toastTimer);
      el.classList.remove("on", "has-action");
      action.run();
    });
    el.appendChild(b);
  }
  el.classList.toggle("has-action", !!action);
  el.classList.add("on");
  clearTimeout(toastTimer);
  if(ms === 0) return; // bleibt stehen, bis die Aktion gewählt wird
  toastTimer = setTimeout(function(){ el.classList.remove("on", "has-action"); }, ms || (action ? 5000 : 2600));
}
