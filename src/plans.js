/* ============================================================
   1. Trainingsplan — Reihenfolge exakt wie im Plan
   ============================================================ */
const BASE_DAYS = [
  { id:"total", name:"Total Body", short:"Total", ex:[
    { id:"tb-lying-leg-curl",       n:"LyingLegCurl",         sets:2, rmin:6, rmax:8,  p:"55 kg" },
    { id:"tb-any-squat",            n:"AnySquat",             sets:2, rmin:6, rmax:8,  p:"2×13,75 kg" },
    { id:"tb-barbell-incline-press",n:"BarbellInclinePress",  sets:2, rmin:6, rmax:8,  p:"2×23,75 kg" },
    { id:"tb-incline-db-y-raise",   n:"InclineDB Y-Raise",    sets:1, rmin:8, rmax:10, p:"9 kg" },
    { id:"tb-pullups",              n:"PullUps",              sets:2, rmin:6, rmax:8,  p:"Körpergewicht", bodyweight:true },
    { id:"tb-standing-calf-raise",  n:"StandingCalfRaise",    sets:1, rmin:6, rmax:8,  p:"2×70 kg" },
    /* Id bleibt "ub-..." (von Upper Body hierher verschoben) — die id ist
       der Schlüssel, unter dem der bisherige Verlauf in sessions/Firestore
       liegt; ein neuer Name hätte diesen Verlauf abgeschnitten. */
    { id:"ub-crunch-machine",       n:"CrunchMachine",        sets:2, rmin:6, rmax:8,  p:"60 kg" }
  ]},
  { id:"upper", name:"Upper Body", short:"Upper", ex:[
    { id:"ub-close-grip-latzug",    n:"CloseGripLatzug",      sets:2, rmin:8, rmax:10, p:"90 kg" },
    { id:"ub-smith-machine-shrug",  n:"SmithMachineShrug",    sets:2, rmin:6, rmax:8,  p:"100 kg" },
    { id:"ub-chest-supported-tbar", n:"ChestSupported TbarRow",sets:2, rmin:8, rmax:10,p:"55 kg" },
    { id:"ub-machine-chest-press",  n:"MachineChestPress",    sets:2, rmin:8, rmax:10, p:"95 kg" },
    { id:"ub-high-cable-lat-raise", n:"HighCableLateralRaise",sets:2, rmin:8, rmax:10, p:"37 kg" },
    { id:"ub-face-pulls",           n:"FacePulls",            sets:2, rmin:8, rmax:10, p:"" },
    { id:"ub-1arm-reverse-pec-deck",n:"1ArmReversePecDeck",   sets:1, rmin:8, rmax:10, p:"50 kg" }
  ]},
  { id:"lower", name:"Lower Body", short:"Lower", ex:[
    { id:"lb-kniebeugen",           n:"Kniebeugen",           sets:3, rmin:10, rmax:null,   p:"110 kg" },
    { id:"lb-barbell-dl",           n:"Barbell DL",           sets:2, rmin:8, rmax:10, p:"100 kg" },
    { id:"lb-hip-thrust",           n:"HipThrust",            sets:2, rmin:6, rmax:8,  p:"110 kg", planTrend:"up" },
    { id:"lb-standing-calf-raise",  n:"StandingCalfRaise",    sets:2, rmin:8, rmax:10, p:"2×65 kg" },
    { id:"lb-leg-extensions",       n:"LegExtensions",        sets:2, rmin:8, rmax:10, p:"90 kg" },
    { id:"lb-leg-press",            n:"LegPress",             sets:1, rmin:6, rmax:8,  p:"189 kg", retired:true }
  ]},
  { id:"arms", name:"Arms & Delts", short:"Arms", ex:[
    { id:"ad-bayesian-cable-curls", n:"BayesianCableCurls",   sets:2, rmin:6, rmax:8,  p:"109 kg" },
    { id:"ad-oh-triceps",           n:"OH Triceps",           sets:2, rmin:8, rmax:10, p:"149 kg" },
    { id:"ad-mod-zottman-curl",     n:"ModZottmanCurl",       sets:1, rmin:8, rmax:10, p:"22 kg" },
    { id:"ad-db-wrist-curl",        n:"DBWristCurl",          sets:2, rmin:8, rmax:10, p:"12 kg", retired:true },
    { id:"ad-db-wrist-extension",   n:"DBWristExtension",     sets:2, rmin:8, rmax:10, p:"9 kg", retired:true },
    { id:"ad-cable-triceps-kickbk", n:"CableTricepsKickback", sets:2, rmin:8, rmax:10, p:"53 kg" },
    { id:"ad-alternating-db-curl",  n:"AlternatingDBCurl",    sets:1, rmin:6, rmax:8,  p:"20 kg" },
    { id:"ad-machine-lateral-raise",n:"MachineLateralRaise",  sets:2, rmin:8, rmax:10, p:"50 kg" }
  ]}
];

const MINMAX_PLAN_ID = "minmax";

/* POOL enthält jede je verwendete Übung über ALLE Trainingspläne hinweg —
   auch getauschte und noch leere (nicht ausgefüllte) Slots —, damit ihr
   Verlauf im Fortschritt erhalten bleibt. PLANS enthält jeden Plan mit
   seinen Tagen (nur Name + Übungs-id-Reihenfolge, "base"); DAYS ist immer
   nur der gerade AKTIVE Plan und wird bei jedem Planwechsel neu gesetzt.
   Andere Pläne liegen in userPlans (Abschnitt 2); ihre Übungen selbst
   liegen in customEx — genau wie bei getauschten MinMax-Übungen. Dadurch
   funktionieren Tausch, Sätze/Wiederholungen ändern, Ziehen-Umordnen usw.
   für jeden Plan automatisch mit, ohne eigenen Code je Feature. */
var POOL = {};
var PLANS = [];
var DAYS = [];
var activePlanId = MINMAX_PLAN_ID;
var DAY_OF_EX = {};

function mergeIntoPool(e, dayId, planId){
  if(e.empty){ POOL[e.id] = { id:e.id, empty:true, dayId:dayId, planId:planId }; return; }
  POOL[e.id] = { id:e.id, n:e.n, sets:e.sets, rmin:e.rmin, rmax:e.rmax,
                 p:e.p, planTrend:e.planTrend || null, dayId:dayId, planId:planId,
                 bodyweight: !!e.bodyweight, retired: !!e.retired };
}

/** Baut PLANS (MinMax + alle userPlans) und POOL für alle fest im Code
    stehenden MinMax-Übungen neu. mergeCustomEx() mischt danach die
    getauschten/eigenen/leeren Übungen aller Pläne dazu. */
function buildPlansAndPool(){
  POOL = {};
  BASE_DAYS.forEach(function(d){
    d.ex.forEach(function(e){ mergeIntoPool(e, d.id, MINMAX_PLAN_ID); });
  });
  PLANS = hasBuiltInPlan() ? [{ id:MINMAX_PLAN_ID, name:"MinMax Workout", builtin:true, days:BASE_DAYS.map(function(d){
    /* retired = aus dem Plan genommen. Die Übung bleibt im POOL, damit ihr
       bisheriger Verlauf lesbar und im Fortschritt abrufbar bleibt — sie
       steht nur nicht mehr im Trainingstag. */
    return { id:d.id, name:d.name, short:d.short, base: d.ex.filter(function(e){ return !e.retired; }).map(function(e){ return e.id; }) };
  }) }] : [];
  userPlans.forEach(function(p){
    PLANS.push({ id:p.id, name:p.name, builtin:false, days:p.days.map(function(d){
      return { id:d.id, name:d.name, short:d.name.slice(0, 6), base:d.base.slice() };
    }) });
  });
}

/** Mischt customEx (getauschte, eigene und leere Slot-Übungen, plan-
    übergreifend) in POOL — dieselbe Stelle, die auch der MinMax-
    Übungstausch seit je nutzt. */
function mergeCustomEx(){
  Object.keys(customEx).forEach(function(id){
    var e = customEx[id];
    if(e && (e.empty || (typeof e.n === "string" && e.n))) POOL[id] = e;
  });
}

function planById(id){
  for(var i=0;i<PLANS.length;i++) if(PLANS[i].id === id) return PLANS[i];
  return null;
}

/** DAYS = die Tage des aktiven Plans, als eigene mutierbare Kopien — base
    bleibt die ursprüngliche Slot-Zuordnung des Plans, ex wird von
    applyPlan() aus base + planOrder gebildet. */
function daysForActivePlan(){
  var plan = planById(activePlanId) || PLANS[0];
  if(!plan){activePlanId=null;return [];}
  activePlanId = plan.id;
  return plan.days.map(function(d){
    return { id:d.id, name:d.name, short:d.short, ex:[], base:d.base.slice(), planId:plan.id };
  });
}

/** Baut PLANS/POOL/DAYS komplett neu — beim Start und immer, wenn sich
    userPlans/customEx strukturell ändern (neuer Plan, neuer Slot,
    eintreffender Sync, Planwechsel). */
function rebuildPlanRegistry(){
  if(hasBuiltInPlan()&&ui.minMaxPlanEnabled!==true){ui.minMaxPlanEnabled=true;saveUi();}
  buildPlansAndPool();
  mergeCustomEx();
  DAYS = daysForActivePlan();
  applyPlan();
}

// Keep the original plan for its existing owners. New profiles choose a plan
// explicitly in Studio; the public template never carries training records.
function hasBuiltInPlan(){
  var ids=BASE_DAYS.map(function(d){return d.id;});
  return store.owner==='legacy'||ui.minMaxPlanEnabled===true||
    sessions.some(function(s){return ids.includes(s.dayId);})||
    Object.keys(customEx).some(function(id){return customEx[id]&&(customEx[id].planId===MINMAX_PLAN_ID||ids.includes(customEx[id].dayId));})||
    ids.some(function(id){return Array.isArray(planOrder[id])&&planOrder[id].length>0;})||
    BASE_DAYS.some(function(d){return d.ex.some(function(e){return drafts[e.id]||exSpec[e.id];});});
}

function showStartScreen(){
  var studio=document.getElementById('studio-dialog');
  if(PLANS.length){
    if(studio.open&&StudioUI.state&&StudioUI.state.screen==='home'&&!StudioUI.state.origin)StudioUI.close();
    return;
  }
  if(!['guest','legacy'].includes(store.owner)&&['unconfigured','loading','syncing'].includes(Sync.state.status))return;
  if(!studio.open&&!document.getElementById('sync-dialog').open)openNewPlan(true);
}

var pendingTrainingScroll=null;
function hasTrainingInput(dayId){
  var day=dayById(dayId);return !!day&&day.ex.some(function(e){var d=drafts[e.id];return d&&!!(d.w||d.t);});
}
function markTraining(dayId){
  if(!dayById(dayId))return;
  if(!ui.activeTraining||ui.activeTraining.planId!==activePlanId||ui.activeTraining.dayId!==dayId)ui.activeTraining={planId:activePlanId,dayId:dayId,scrollY:window.scrollY||0};
}
function restoreStartView(){
  if(!DAYS.length)return;
  var running=ui.activeTraining;
  // Upgrade an older unfinished draft without rewriting the draft or its owner.
  if(!Object.prototype.hasOwnProperty.call(ui,'activeTraining')&&hasTrainingInput(ui.lastTrainingTab)){
    running=ui.activeTraining={planId:activePlanId,dayId:ui.lastTrainingTab,scrollY:0};ui.tab=running.dayId;
  }
  // Nur ein Training mit ungespeicherten Eingaben öffnet sich beim Start wieder;
  // bloß geöffnet (oder gespeichert) startet die App auf dem Startbildschirm.
  if(running&&running.planId===activePlanId&&dayById(running.dayId)&&hasTrainingInput(running.dayId)&&ui.tab!=='overview'){ui.tab=running.dayId;pendingTrainingScroll=running.scrollY||0;return;}
  ui.tab='overview';
}
function rememberTrainingPosition(){
  if(store.isStale())return;
  if(!ui.activeTraining||ui.activeTraining.planId!==activePlanId||ui.activeTraining.dayId!==ui.tab)return;
  var meta=store.read(store.metaKey,null);
  if(!store.available||!meta||meta.active!==store.owner)return;
  ui.activeTraining.scrollY=window.scrollY||0;
  try{saveUi();}catch(e){toast(e.message);}
}

function dayById(id){
  for(var i=0;i<DAYS.length;i++) if(DAYS[i].id === id) return DAYS[i];
  return null;
}

/** Baut DAYS.ex aus dem gespeicherten Plan; fällt je Tag auf den Basisplan zurück. */
function applyPlan(){
  Object.keys(exSpec).forEach(function(id){
    var o = exSpec[id], e = POOL[id];
    if(!e || !o) return;
    if(o.sets != null) e.sets = o.sets;
    if(o.rmin != null) e.rmin = o.rmin;
    e.rmax = o.rmax != null ? o.rmax : null;
    if(o.rest != null) e.rest = o.rest;
  });
  DAY_OF_EX = {};
  Object.keys(POOL).forEach(function(id){
    var d = dayById(POOL[id].dayId);
    if(d) DAY_OF_EX[id] = d;
  });
  DAYS.forEach(function(d){
    var stored = Array.isArray(planOrder[d.id]) ? planOrder[d.id] : null;
    var ids;
    if(stored && stored.length){
      /* Eine gespeicherte Reihenfolge zählt nur für Übungen, die laut POOL
         aktuell wirklich zu diesem Tag gehören — das gilt genauso für
         getauschte/eigene Übungen (per POOL[id].dayId), nicht nur für
         Basis-Übungen. Verschiebt sich eine Basis-Übung im Code in einen
         anderen Tag oder in den Ruhestand, darf eine ältere gespeicherte
         Reihenfolge sie nicht mehr hier zeigen. Fehlende Plätze gegenüber
         dem aktuellen Basisplan werden nur dann mit den fehlenden Basis-
         Übungen aufgefüllt, wenn wirklich welche fehlen (Längenvergleich) —
         sonst würde eine getauschte Übung neben ihrem eigenen, per Tausch
         ersetzten Original auftauchen, weil das Original ja nicht mehr in
         der gespeicherten Reihenfolge steht. */
      ids = stored.filter(function(id){
        var e = POOL[id];
        return e && e.dayId === d.id && !e.retired;
      });
      if(ids.length < d.base.length){
        d.base.forEach(function(id){ if(ids.indexOf(id) < 0) ids.push(id); });
      }
    } else {
      ids = d.base;
    }
    d.ex = ids.map(function(id){ return POOL[id]; }).filter(Boolean);
    d.ex.forEach(function(e){ DAY_OF_EX[e.id] = d; });
  });
}

/** "6–8" bzw. "10" — Wiederholungsbereich als Text. */
function repsText(ex){
  if(ex.rmin == null) return "–";
  return ex.rmax != null && ex.rmax !== ex.rmin ? ex.rmin + "–" + ex.rmax : String(ex.rmin);
}
/** "2×6–8" — kompakte Gesamtangabe, z. B. für Dialogtexte. */
function specText(ex){
  return (ex.sets != null ? ex.sets : "–") + "×" + repsText(ex);
}

/** Übungen mit Historie oder aus dem Basisplan des AKTIVEN Plans, die
    aktuell in keinem seiner Tage stehen. Planübergreifend gefiltert —
    sonst würden Übungen aus ganz anderen Trainingsplänen hier auftauchen. */
function replacedExercises(){
  var current = {};
  DAYS.forEach(function(d){ d.ex.forEach(function(e){ current[e.id] = true; }); });
  return Object.keys(POOL)
    .filter(function(id){ return POOL[id].planId === activePlanId && !POOL[id].empty && !current[id]; })
    .map(function(id){ return POOL[id]; })
    .sort(function(a,b){ return a.n.localeCompare(b.n, "de"); });
}

/** Von Hand auf- (true) oder zugeklappte (false) Übungskarten (nur Ansicht).
    Ohne Eintrag gilt: bestätigte Übungen zu, alle anderen offen. */
var openCards = {};

const TRENDS = [
  { t:"down", label:"Senken",   gly:"▼" },
  { t:"hold", label:"Halten",   gly:"●" },
  { t:"up",   label:"Steigern", gly:"▲" }
];
