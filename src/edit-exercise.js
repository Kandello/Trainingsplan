/* ============================================================
   9c. Sätze und Wiederholungen ändern
   ------------------------------------------------------------
   Enter übernimmt, Tippen daneben oder Escape bricht ab. Die
   Änderung gilt nur für diese Übung und wird wie der Tausch im
   Plan gespeichert.
   ============================================================ */
var specCtx = null;

function openSpec(exId, which){
  var ex = POOL[exId];
  if(!ex) return;
  specCtx = { exId:exId, which:which };

  var dlg    = document.getElementById("spec-dialog");
  var fields = document.getElementById("spec-fields");
  while(fields.firstChild) fields.removeChild(fields.firstChild);

  document.getElementById("spec-dlg-title").textContent =
    which === "sets" ? "Sätze" : which === "reps" ? "Wiederholungen" : "Sätze & Wiederholungen";
  document.getElementById("spec-dlg-lead").textContent = ex.n;
  document.getElementById("spec-hint").textContent =
    which === "sets" ? "Enter übernimmt, daneben tippen bricht ab."
                     : "Feste Zahl: beide Felder gleich. Enter übernimmt.";

  function numField(label, value, ref){
    var wrap = h("label", { class:"spec-f" });
    wrap.appendChild(h("span", { text:label }));
    var inp = h("input", { type:"text", inputmode:"numeric", autocomplete:"off",
      enterkeyhint:"done", maxlength:"2", "aria-label":label });
    inp.value = value != null ? String(value) : "";
    inp.addEventListener("input", function(){ inp.value = inp.value.replace(/[^0-9]/g, "").slice(0, 2); });
    inp.addEventListener("focus", function(){ inp.select(); });
    wrap.appendChild(inp);
    fields.appendChild(wrap);
    ref.push(inp);
    return inp;
  }

  var inputs = [];
  if(which === "sets"){
    numField("Anzahl", ex.sets, inputs);
  } else if(which === "both"){
    numField("Sätze", ex.sets, inputs);
    fields.appendChild(h("span", { class:"spec-dash", text:"×" }));
    numField("Whlg. von", ex.rmin, inputs);
    fields.appendChild(h("span", { class:"spec-dash", text:"–" }));
    numField("bis", ex.rmax != null ? ex.rmax : ex.rmin, inputs);
  } else {
    numField("von", ex.rmin, inputs);
    fields.appendChild(h("span", { class:"spec-dash", text:"–" }));
    numField("bis", ex.rmax != null ? ex.rmax : ex.rmin, inputs);
  }

  function commit(){
    var vals = inputs.map(function(i){ return parseInt(i.value, 10); });
    if(vals.some(function(v){ return !isFinite(v) || v < 1 || v > 99; })){
      toast("Bitte eine Zahl zwischen 1 und 99 eingeben");
      return;
    }
    if(which === "sets") setSpec(exId, { sets:vals[0] });
    else if(which === "both"){
      var lo2 = Math.min(vals[1], vals[2]), hi2 = Math.max(vals[1], vals[2]);
      setSpec(exId, { sets:vals[0], rmin:lo2, rmax:hi2 > lo2 ? hi2 : null });
    }
    else {
      var lo = Math.min(vals[0], vals[1]), hi = Math.max(vals[0], vals[1]);
      setSpec(exId, { rmin:lo, rmax:hi > lo ? hi : null });
    }
    specCtx = null;
    if(typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open");
    rebuildAll();
  }

  inputs.forEach(function(inp){
    inp.addEventListener("keydown", function(e){
      if(e.key === "Enter"){ e.preventDefault(); commit(); }
    });
  });

  if(typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
  setTimeout(function(){ inputs[0].focus(); inputs[0].select(); }, 60);
}

function setSpec(exId, patch){
  var cur = exSpec[exId] || {};
  var ex  = POOL[exId] || {};
  var next = {
    sets: patch.sets != null ? patch.sets : (cur.sets != null ? cur.sets : ex.sets),
    rmin: patch.rmin != null ? patch.rmin : (cur.rmin != null ? cur.rmin : ex.rmin),
    rmax: ("rmax" in patch) ? patch.rmax : (("rmax" in cur) ? cur.rmax : ex.rmax)
  };
  var rest = patch.rest != null ? patch.rest : cur.rest;
  if(rest != null) next.rest = rest;
  exSpec[exId] = next;
  savePlan();
  applyPlan();
}

/** Klick auf den Hintergrund des Dialogs bricht ab — wie Escape. */
function wireSpecUi(){
  var dlg = document.getElementById("spec-dialog");
  dlg.addEventListener("click", function(e){
    if(e.target === dlg){
      specCtx = null;
      if(typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open");
    }
  });
  dlg.addEventListener("close", function(){ specCtx = null; });
}

/* ============================================================
   10b. Übung tauschen
   ------------------------------------------------------------
   Der Slot im Trainingstag zeigt danach auf eine andere Übung.
   Die ersetzte Übung bleibt mit ihrem Verlauf im POOL und ist im
   Fortschritt unter "Ersetzte Übungen" weiter auswählbar. Ein
   bereits bekannter Name wird wiederverwendet, damit beim
   Zurücktauschen die alte Historie wieder zusammenfindet.
   ============================================================ */
function slugId(name){
  var base = "cx-" + name.toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);
  if(base === "cx-") base = "cx-uebung";
  var id = base, n = 2;
  while(POOL[id]) id = base + "-" + (n++);
  return id;
}

/** Nur innerhalb des aktiven Plans — sonst könnte ein Tausch versehentlich
    die Historie einer gleichnamigen Übung aus einem ANDEREN Trainingsplan
    übernehmen. */
function findByName(name){
  var key = name.trim().toLowerCase();
  var ids = Object.keys(POOL);
  for(var i=0;i<ids.length;i++){
    var e = POOL[ids[i]];
    if(e.planId === activePlanId && !e.empty && e.n && e.n.trim().toLowerCase() === key) return e;
  }
  return null;
}

/** Prüft den Tausch ohne Nebenwirkung; liefert die Fehlermeldung oder null. */
function swapError(dayId, oldId, rawName){
  var name = String(rawName || "").trim().replace(/\s+/g, " ");
  if(!name) return "Bitte einen Namen für die neue Übung eingeben.";
  if(name.length > 40) return "Der Name ist zu lang (maximal 40 Zeichen).";

  var day = dayById(dayId);
  if(!day) return "Trainingstag nicht gefunden.";
  var idx = day.ex.map(function(e){ return e.id; }).indexOf(oldId);
  if(idx < 0) return "Übung nicht gefunden.";

  var old = POOL[oldId];
  if(name.toLowerCase() === old.n.trim().toLowerCase()) return "Das ist bereits die aktuelle Übung.";

  for(var i=0;i<day.ex.length;i++){
    if(i !== idx && day.ex[i].n.trim().toLowerCase() === name.toLowerCase()){
      return "\u201E" + name + "\u201C steht schon in diesem Trainingstag.";
    }
  }
  return null;
}

/** Ersetzt die Übung im Slot. Gibt bei Problemen eine Meldung zurück, sonst null. */
function swapExercise(dayId, oldId, rawName){
  CardFold.settleAll();
  var err = swapError(dayId, oldId, rawName);
  if(err) return err;
  var name = String(rawName || "").trim().replace(/\s+/g, " ");
  var day = dayById(dayId);
  var idx = day.ex.map(function(e){ return e.id; }).indexOf(oldId);
  var old = POOL[oldId];

  var existing = findByName(name);
  var newId;
  if(existing){
    newId = existing.id;
    existing.dayId = dayId;
    if(POOL[newId].sets == null) POOL[newId].sets = old.sets;
    if(POOL[newId].rmin == null) POOL[newId].rmin = old.rmin;
    customEx[newId] = POOL[newId];
  } else {
    newId = slugId(name);
    POOL[newId] = { id:newId, n:name, sets:old.sets, rmin:old.rmin, rmax:old.rmax,
                    p:"", planTrend:null, dayId:dayId, planId:old.planId, bodyweight: !!old.bodyweight };
    customEx[newId] = POOL[newId];
  }

  var ids = day.ex.map(function(e){ return e.id; });
  ids[idx] = newId;
  planOrder[dayId] = ids;
  savePlan();
  applyPlan();
  return null;
}

/** Setzt den Slot auf die Übung aus dem Originalplan zurück. */
function restoreSlot(dayId, idx){
  var day = dayById(dayId);
  if(!day || !day.base[idx]) return "Kein Originaleintrag vorhanden.";
  var ids = day.ex.map(function(e){ return e.id; });
  ids[idx] = day.base[idx];
  planOrder[dayId] = ids;
  savePlan();
  applyPlan();
  return null;
}

var swapCtx = null;
var swapBusy = false; // Wechsel läuft (Ausblenden), kein zweites Tauschen

function openSwap(dayId, exId){
  swapCtx = { dayId:dayId, exId:exId, error:null };
  renderSwap();
  var dlg = document.getElementById("swap-dialog");
  if(typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
  var inp = document.getElementById("swap-input");
  if(inp) setTimeout(function(){ inp.focus(); }, 60);
}

function closeSwap(){
  var dlg = document.getElementById("swap-dialog");
  if(typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open");
  swapCtx = null;
}

function renderSwap(){
  if(!swapCtx) return;
  var body = document.getElementById("swap-dlg-body");
  var lead = document.getElementById("swap-dlg-lead");
  while(body.firstChild) body.removeChild(body.firstChild);

  var day = dayById(swapCtx.dayId);
  var ex  = POOL[swapCtx.exId];
  if(!day || !ex){ closeSwap(); return; }
  var idx = day.ex.map(function(e){ return e.id; }).indexOf(ex.id);

  lead.textContent = "\u201E" + ex.n + "\u201C in " + day.name
    + " ersetzen. Der bisherige Verlauf bleibt erhalten und ist im Fortschritt weiter abrufbar.";
  if(window.MinMaxStudio){
    var library=h('button',{class:'studio-secondary studio-pick-library',type:'button',text:'Aus Übungsbibliothek wählen'});
    library.addEventListener('click',function(){var id=ex.id;closeSwap();StudioUI.openPicker(id);});body.appendChild(library);
  }

  if(swapCtx.error) body.appendChild(h("p", { class:"dlg-err", text:swapCtx.error }));

  var label = h("label", { class:"swap-label", for:"swap-input", text:"Neue Übung" });
  body.appendChild(label);

  var inp = h("input", { class:"swap-input", id:"swap-input", type:"text", list:"swap-known",
    autocomplete:"off", enterkeyhint:"done", maxlength:"40", placeholder:"Name der neuen Übung" });
  body.appendChild(inp);

  /* Bereits bekannte Übungen DES AKTIVEN PLANS vorschlagen — die Auswahl
     einer davon führt ihre vorhandene Historie wieder mit dem Slot
     zusammen. Planübergreifend würde das versehentlich Historie aus
     einem anderen Trainingsplan in diesen Slot ziehen. */
  var dl = h("datalist", { id:"swap-known" });
  var seen = {};
  day.ex.forEach(function(e){ seen[e.id] = true; });
  Object.keys(POOL).forEach(function(id){
    if(seen[id] || POOL[id].planId !== activePlanId || POOL[id].empty) return;
    dl.appendChild(h("option", { value:POOL[id].n }));
  });
  body.appendChild(dl);

  body.appendChild(h("p", { class:"dlg-note",
    text:"Sätze und Wiederholungen (" + specText(ex) + ") werden übernommen." }));

  function submit(){
    if(swapBusy) return;
    var dayId = swapCtx.dayId, oldId = swapCtx.exId, raw = inp.value;
    var name = raw.trim().replace(/\s+/g, " ");
    var day = dayById(dayId);
    var idx = day ? day.ex.map(function(e){ return e.id; }).indexOf(oldId) : -1;
    /* Sanft nur mit Bewegung und gefüllter Eingabe; sonst sofort wie bisher. */
    var card = (!swapError(dayId, oldId, raw) && !reducedMotion() && Element.prototype.animate)
      ? document.querySelector('.ex[data-ex="' + CSS.escape(oldId) + '"]') : null;
    var fade = null;
    function run(){
      swapBusy = false;
      var err = swapExercise(dayId, oldId, raw);
      if(err){
        if(!swapCtx) openSwap(dayId, oldId);
        swapCtx.error = err; renderSwap();
        if(fade){ /* alte Karte sofort zurück */
          fade.cancel();
          card.animate([{ opacity:0, transform:"scale(.98)" }, { opacity:1, transform:"scale(1)" }],
            { duration:180, easing:"ease-out" });
        }
        return;
      }
      if(swapCtx) closeSwap();
      rebuildAll();
      toast("Getauscht: \u201E" + name + "\u201C");
      if(!fade) return;
      var ids = planOrder[dayId], fresh = ids && idx >= 0
        ? document.querySelector('.ex[data-ex="' + CSS.escape(ids[idx]) + '"]') : null;
      if(fresh) fresh.animate([{ opacity:0, transform:"scale(.98)" }, { opacity:1, transform:"scale(1)" }],
        { duration:320, easing:EASE_GLIDE });
    }
    if(!card){ run(); return; }
    CardFold.settleAll();
    swapBusy = true;
    closeSwap();
    fade = card.animate([{ opacity:1, transform:"scale(1)" }, { opacity:0, transform:"scale(.98)" }],
      { duration:180, easing:"ease-in", fill:"forwards" });
    fade.onfinish = run;
  }
  inp.addEventListener("keydown", function(e){ if(e.key === "Enter"){ e.preventDefault(); submit(); } });

  var go = h("button", { class:"btn-line primary", type:"button", text:"Tauschen" });
  go.addEventListener("click", submit);
  body.appendChild(go);

  var baseEx = POOL[day.base[idx]];
  if(baseEx && baseEx.id !== ex.id){
    var back = h("button", { class:"btn-line", type:"button",
      text:"Original wiederherstellen: " + baseEx.n });
    back.addEventListener("click", function(){
      var err = restoreSlot(swapCtx.dayId, idx);
      if(err){ swapCtx.error = err; renderSwap(); return; }
      closeSwap();
      rebuildAll();
      toast("Wiederhergestellt: \u201E" + baseEx.n + "\u201C");
    });
    body.appendChild(back);
  }
}

function wireSwapUi(){
  document.getElementById("swap-cancel").addEventListener("click", closeSwap);
  document.getElementById("swap-dialog").addEventListener("close", function(){ swapCtx = null; });
}

/* ============================================================
   10c. Übung zu einem selbst angelegten Plan hinzufügen
   ============================================================ */
function buildAddSlotRow(day){
  var row = h("button", { class:"ex-add-slot", type:"button",
    "aria-label":"Neue Übung zu " + day.name + " hinzufügen" });
  var pi = svg("svg", { viewBox:"0 0 24 24", fill:"none", stroke:"currentColor",
    "stroke-width":"2.2", "stroke-linecap":"round", "aria-hidden":"true" });
  svg("path", { d:"M12 5v14M5 12h14" }, pi);
  row.appendChild(pi);
  row.appendChild(document.createTextNode("Übung hinzufügen"));
  row.addEventListener("click", function(){ addSlotToDay(day); });
  return row;
}

/** Fügt einen neuen leeren Slot an — persistiert nur in userPlans/customEx,
    PLANS/POOL/DAYS werden danach komplett neu aus dieser Quelle gebaut. */
function addSlotToDay(day){
  var up = userPlans.filter(function(p){ return p.id === day.planId; })[0];
  if(!up) return;
  var ud = up.days.filter(function(d){ return d.id === day.id; })[0];
  if(!ud) return;

  var id = day.id + "-s" + (ud.base.length + 1);
  while(POOL[id]) id = day.id + "-s" + Math.random().toString(36).slice(2, 6);
  customEx[id] = { id:id, empty:true, dayId:day.id, planId:day.planId };
  ud.base.push(id);
  if(Array.isArray(planOrder[day.id])) planOrder[day.id].push(id);

  savePlan();
  rebuildPlanRegistry();
  rebuildAll();
  openFillSlot(id);
}

var fillSlotCtx = null;

function openFillSlot(exId){
  if(!POOL[exId]) return;
  fillSlotCtx = { exId:exId, error:null };
  renderFillSlot();
  var dlg = document.getElementById("fillslot-dialog");
  if(typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
  var inp = document.getElementById("fillslot-name");
  if(inp) setTimeout(function(){ inp.focus(); }, 60);
}

function closeFillSlot(){
  var dlg = document.getElementById("fillslot-dialog");
  if(typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open");
  fillSlotCtx = null;
}

function renderFillSlot(){
  if(!fillSlotCtx) return;
  var body = document.getElementById("fillslot-dlg-body");
  var lead = document.getElementById("fillslot-dlg-lead");
  while(body.firstChild) body.removeChild(body.firstChild);

  var ex  = POOL[fillSlotCtx.exId];
  var day = ex ? dayById(ex.dayId) : null;
  if(!ex || !day){ closeFillSlot(); return; }

  lead.textContent = "Neue Übung in " + day.name + ".";
  if(window.MinMaxStudio){
    var library=h('button',{class:'studio-secondary studio-pick-library',type:'button',text:'Aus Übungsbibliothek wählen'});
    library.addEventListener('click',function(){var id=ex.id;closeFillSlot();StudioUI.openPicker(id);});body.appendChild(library);
  }
  if(fillSlotCtx.error) body.appendChild(h("p", { class:"dlg-err", text:fillSlotCtx.error }));

  body.appendChild(h("label", { class:"swap-label", for:"fillslot-name", text:"Name" }));
  var nameInp = h("input", { class:"swap-input", id:"fillslot-name", type:"text",
    autocomplete:"off", enterkeyhint:"next", maxlength:"40", placeholder:"Name der Übung" });
  body.appendChild(nameInp);

  var fields = h("div", { class:"spec-fields" });
  function numField(label, ref){
    var wrap = h("label", { class:"spec-f" });
    wrap.appendChild(h("span", { text:label }));
    var inp = h("input", { type:"text", inputmode:"numeric", autocomplete:"off",
      enterkeyhint:"done", maxlength:"2", "aria-label":label });
    inp.addEventListener("input", function(){ inp.value = inp.value.replace(/[^0-9]/g, "").slice(0, 2); });
    inp.addEventListener("focus", function(){ inp.select(); });
    wrap.appendChild(inp);
    fields.appendChild(wrap);
    ref.push(inp);
  }
  var inputs = [];
  numField("Sätze", inputs);
  numField("Wdh. von", inputs);
  fields.appendChild(h("span", { class:"spec-dash", text:"–" }));
  numField("bis", inputs);
  body.appendChild(fields);
  body.appendChild(h("p", { class:"dlg-note", text:"Für eine feste Wiederholungszahl beide Felder gleich setzen." }));

  function submit(){
    var name = nameInp.value.trim().replace(/\s+/g, " ");
    if(!name){ fillSlotCtx.error = "Bitte einen Namen eingeben."; renderFillSlot(); return; }
    if(name.length > 40){ fillSlotCtx.error = "Der Name ist zu lang (maximal 40 Zeichen)."; renderFillSlot(); return; }
    var dup = day.ex.some(function(e){ return e.id !== ex.id && !e.empty && e.n && e.n.trim().toLowerCase() === name.toLowerCase(); });
    if(dup){ fillSlotCtx.error = "„" + name + "“ steht schon in diesem Trainingstag."; renderFillSlot(); return; }
    var vals = inputs.map(function(i){ return parseInt(i.value, 10); });
    if(vals.some(function(v){ return !isFinite(v) || v < 1 || v > 99; })){
      fillSlotCtx.error = "Bitte Sätze und Wiederholungen zwischen 1 und 99 eingeben.";
      renderFillSlot();
      return;
    }
    var lo = Math.min(vals[1], vals[2]), hi = Math.max(vals[1], vals[2]);
    var e = customEx[ex.id];
    if(!e){ closeFillSlot(); return; }
    delete e.empty;
    e.n = name; e.sets = vals[0]; e.rmin = lo; e.rmax = hi > lo ? hi : null; e.p = "";
    savePlan();
    closeFillSlot();
    rebuildPlanRegistry();
    rebuildAll();
    toast("„" + name + "“ hinzugefügt");
  }
  nameInp.addEventListener("keydown", function(e){ if(e.key === "Enter"){ e.preventDefault(); inputs[0].focus(); inputs[0].select(); } });
  inputs.forEach(function(inp){
    inp.addEventListener("keydown", function(e){ if(e.key === "Enter"){ e.preventDefault(); submit(); } });
  });

  var go = h("button", { class:"btn-line primary", type:"button", text:"Fertig" });
  go.addEventListener("click", submit);
  body.appendChild(go);
  var cancel = h("button", { class:"btn-line", type:"button", text:"Abbrechen" });
  cancel.addEventListener("click", closeFillSlot);
  body.appendChild(cancel);
}

function wireFillSlotUi(){
  document.getElementById("fillslot-dialog").addEventListener("close", function(){ fillSlotCtx = null; });
}
