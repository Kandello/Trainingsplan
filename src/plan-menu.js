/* ============================================================
   10d. Trainingsplan wechseln / neu anlegen
   ============================================================ */
function renderPlanBar(){
  var bar = document.getElementById("plan-bar");
  while(bar.firstChild) bar.removeChild(bar.firstChild);
  if(!PLANS.length){var start=h('button',{class:'plan-btn is-active',type:'button',text:'MinMax Studio'});start.addEventListener('click',function(){openNewPlan(true);});bar.appendChild(start);}
  PLANS.forEach(function(plan){
    var b = h("button", { class:"plan-btn" + (plan.id === activePlanId ? " is-active" : ""),
      type:"button", title:plan.name, "aria-pressed": plan.id === activePlanId ? "true" : "false",
      text:plan.name });
    b.addEventListener("click", function(){ if(plan.id !== activePlanId) switchPlan(plan.id); });
    bar.appendChild(b);
  });
  var add = h("button", { class:"plan-btn-new", type:"button", "aria-label":"Neuen Trainingsplan anlegen" });
  var pi = svg("svg", { viewBox:"0 0 24 24", fill:"none", stroke:"currentColor",
    "stroke-width":"2.2", "stroke-linecap":"round", "aria-hidden":"true" });
  svg("path", { d:"M12 5v14M5 12h14" }, pi);
  add.appendChild(pi);
  add.appendChild(h("span", { text:"Neuer Plan" }));
  add.addEventListener("click", openNewPlan);
  bar.appendChild(add);

  var activeBtn = bar.querySelector(".plan-btn.is-active");
  if(activeBtn) activeBtn.scrollIntoView({ inline:"nearest", block:"nearest" });
}

/** Ein ausdrücklich gewählter Plan öffnet seine Übersichtskachel.
    Trainingsentwürfe anderer Pläne bleiben unabhängig erhalten. */
function switchPlan(planId){
  if(!planById(planId)) return;
  activePlanId = planId;
  ui.activePlanId = planId;
  ui.tab='overview';
  DAYS = daysForActivePlan();
  applyPlan();
  hiddenSeries = {};
  ui.metric = "day:" + DAYS[0].id;
  saveUi();
  renderPlanBar();
  buildTabs();
  rebuildAll();
  window.scrollTo({ top:0, behavior:"auto" });
}

function slugText(s){
  return String(s).toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 20) || "tag";
}
