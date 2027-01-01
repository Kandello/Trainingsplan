var newPlanCtx = null;

function openNewPlan(home){
  if(window.MinMaxStudio){ StudioUI.open(home===true); return; }
  openLegacyNewPlan();
}

function openLegacyNewPlan(){
  newPlanCtx = { step:"name", name:"", dayCount:4, dayNames:[], slotCount:5, error:null };
  renderNewPlan();
  var dlg = document.getElementById("newplan-dialog");
  if(typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
}

function closeNewPlan(){
  var dlg = document.getElementById("newplan-dialog");
  if(typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open");
  newPlanCtx = null;
}

/** Vierstufiger Assistent in EINEM Dialog (Name -> Tage/Woche -> Tagesnamen
    -> Übungen je Tag) — jeder Schritt baut .dlg-body neu, wie renderSwap()
    es für den Übungstausch schon macht. */
function renderNewPlan(){
  if(!newPlanCtx) return;
  var body = document.getElementById("newplan-dlg-body");
  var lead = document.getElementById("newplan-dlg-lead");
  while(body.firstChild) body.removeChild(body.firstChild);
  var c = newPlanCtx;
  var focusEl = null;

  if(c.error) body.appendChild(h("p", { class:"dlg-err", text:c.error }));

  function numField(labelText, value){
    var wrap = h("label", { class:"spec-f" });
    wrap.appendChild(h("span", { text:labelText }));
    var inp = h("input", { type:"text", inputmode:"numeric", autocomplete:"off",
      enterkeyhint:"done", maxlength:"2", "aria-label":labelText });
    inp.value = value != null ? String(value) : "";
    inp.addEventListener("input", function(){ inp.value = inp.value.replace(/[^0-9]/g, "").slice(0, 2); });
    inp.addEventListener("focus", function(){ inp.select(); });
    wrap.appendChild(inp);
    return { wrap:wrap, inp:inp };
  }

  function addActions(back, go, goLabel){
    var row = h("div", { class:"dlg-actions" });
    var backBtn = h("button", { class:"btn-line", type:"button", text: back ? "Zurück" : "Abbrechen" });
    backBtn.addEventListener("click", back || closeNewPlan);
    row.appendChild(backBtn);
    var goBtn = h("button", { class:"btn-line primary", type:"button", text:goLabel });
    goBtn.addEventListener("click", go);
    row.appendChild(goBtn);
    body.appendChild(row);
  }

  if(c.step === "name"){
    lead.textContent = "Wie soll der neue Trainingsplan heissen?";
    body.appendChild(h("label", { class:"swap-label", for:"newplan-name", text:"Name" }));
    var nameInp = h("input", { class:"swap-input", id:"newplan-name", type:"text",
      autocomplete:"off", enterkeyhint:"next", maxlength:"40", placeholder:"z. B. Push Pull Legs" });
    nameInp.value = c.name;
    body.appendChild(nameInp);
    focusEl = nameInp;

    function goName(){
      var name = nameInp.value.trim().replace(/\s+/g, " ");
      if(!name){ c.error = "Bitte einen Namen eingeben."; renderNewPlan(); return; }
      if(name.length > 40){ c.error = "Der Name ist zu lang (maximal 40 Zeichen)."; renderNewPlan(); return; }
      if(PLANS.some(function(p){ return p.name.trim().toLowerCase() === name.toLowerCase(); })){
        c.error = "„" + name + "“ gibt es schon."; renderNewPlan(); return;
      }
      c.name = name; c.error = null; c.step = "days"; renderNewPlan();
    }
    nameInp.addEventListener("keydown", function(e){ if(e.key === "Enter"){ e.preventDefault(); goName(); } });
    addActions(null, goName, "Weiter");

  } else if(c.step === "days"){
    lead.textContent = "Wie viele Trainingstage pro Woche hat „" + c.name + "“?";
    var f = numField("Trainingstage", c.dayCount);
    body.appendChild(h("div", { class:"spec-fields" }, [ f.wrap ]));
    focusEl = f.inp;

    function goDays(){
      var n = parseInt(f.inp.value, 10);
      if(!isFinite(n) || n < 1 || n > 5){ c.error = "Bitte eine Zahl zwischen 1 und 5 eingeben."; renderNewPlan(); return; }
      var old = c.dayNames;
      c.dayNames = [];
      for(var i=0;i<n;i++) c.dayNames.push(old[i] || "");
      c.dayCount = n; c.error = null; c.step = "daynames"; renderNewPlan();
    }
    f.inp.addEventListener("keydown", function(e){ if(e.key === "Enter"){ e.preventDefault(); goDays(); } });
    addActions(function(){ c.step = "name"; renderNewPlan(); }, goDays, "Weiter");

  } else if(c.step === "daynames"){
    lead.textContent = "Wie heissen die Trainingstage?";
    var inputs = [];
    c.dayNames.forEach(function(val, i){
      body.appendChild(h("label", { class:"swap-label", text:"Tag " + (i+1) }));
      var inp = h("input", { class:"swap-input", type:"text", autocomplete:"off",
        enterkeyhint: i === c.dayNames.length - 1 ? "done" : "next", maxlength:"30", placeholder:"z. B. Push" });
      inp.value = val;
      body.appendChild(inp);
      inputs.push(inp);
    });
    focusEl = inputs[0];

    function goNames(){
      var names = inputs.map(function(inp){ return inp.value.trim().replace(/\s+/g, " "); });
      if(names.some(function(n){ return !n; })){ c.error = "Bitte für jeden Tag einen Namen eingeben."; renderNewPlan(); return; }
      c.dayNames = names; c.error = null; c.step = "slots"; renderNewPlan();
    }
    inputs.forEach(function(inp, i){
      inp.addEventListener("keydown", function(e){
        if(e.key !== "Enter") return;
        e.preventDefault();
        if(i < inputs.length - 1) inputs[i+1].focus(); else goNames();
      });
    });
    /* Getipptes sichern, auch wenn "Zurück" statt "Weiter" gedrückt wird —
       sonst gehen bereits eingegebene Tagesnamen beim Ändern der Tageszahl
       verloren, weil nur goNames() (also "Weiter") sie sonst übernimmt. */
    addActions(function(){
      c.dayNames = inputs.map(function(inp){ return inp.value; });
      c.step = "days"; renderNewPlan();
    }, goNames, "Weiter");

  } else if(c.step === "slots"){
    lead.textContent = "Wie viele Übungen soll jeder Tag anfangs haben?";
    var f2 = numField("Übungen pro Tag", c.slotCount);
    body.appendChild(h("div", { class:"spec-fields" }, [ f2.wrap ]));
    body.appendChild(h("p", { class:"dlg-note",
      text:"Lässt sich jederzeit erweitern — jede Übung wird einzeln über das Plus in der leeren Box ausgefüllt." }));
    focusEl = f2.inp;

    function createPlan(){
      var n = parseInt(f2.inp.value, 10);
      if(!isFinite(n) || n < 1 || n > 20){ c.error = "Bitte eine Zahl zwischen 1 und 20 eingeben."; renderNewPlan(); return; }
      c.slotCount = n; c.error = null;
      commitNewPlan(c);
    }
    f2.inp.addEventListener("keydown", function(e){ if(e.key === "Enter"){ e.preventDefault(); createPlan(); } });
    addActions(function(){ c.step = "daynames"; renderNewPlan(); }, createPlan, "Trainingsplan erstellen");
  }

  if(focusEl) setTimeout(function(){ focusEl.focus(); if(focusEl.select) focusEl.select(); }, 60);
}

function commitNewPlan(c){
  var planId = "plan-" + Math.random().toString(36).slice(2, 8);
  while(planById(planId)) planId = "plan-" + Math.random().toString(36).slice(2, 8);

  var usedDaySlugs = {};
  var days = c.dayNames.map(function(dayName){
    var base = slugText(dayName), slug = base, n = 2;
    while(usedDaySlugs[slug]) slug = base + "-" + (n++);
    usedDaySlugs[slug] = true;
    var dayId = planId + "-" + slug;

    var slotIds = [];
    for(var i=0;i<c.slotCount;i++){
      var sid = dayId + "-s" + (i+1);
      slotIds.push(sid);
      customEx[sid] = { id:sid, empty:true, dayId:dayId, planId:planId };
    }
    return { id:dayId, name:dayName, base:slotIds };
  });

  userPlans.push({ id:planId, name:c.name, days:days });
  savePlan();

  activePlanId = planId;
  ui.activePlanId = planId;
  ui.tab='overview';
  rebuildPlanRegistry();
  ui.metric = "day:" + DAYS[0].id;
  saveUi();

  closeNewPlan();
  renderPlanBar();
  buildTabs();
  rebuildAll();
  window.scrollTo({ top:0, behavior:"auto" });
  toast("„" + c.name + "“ angelegt");
}

function wireNewPlanUi(){
  document.getElementById("newplan-dialog").addEventListener("close", function(){ newPlanCtx = null; });
}
