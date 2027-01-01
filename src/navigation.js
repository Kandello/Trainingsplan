/* ============================================================
   12. Navigation & Bootstrap
   ============================================================ */
const TAB_ICONS = {
  overview:["M4 4h6v6H4Z","M14 4h6v6h-6Z","M4 14h6v6H4Z","M14 14h6v6h-6Z"],
  total:   ["M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"],
  upper:   ["M8 4 3 7l2 5 3-1v10h8V11l3 1 2-5-5-3","M8 4a4 4 0 0 0 8 0"],
  lower:   ["M7 3h10l2 18h-5l-2-10-2 10H5L7 3Z","M7 7h10"],
  arms:    ["M6 6a3 3 0 0 1 3 3v3a3 3 0 0 1-6 0V9","M18 6a3 3 0 0 0-3 3v3a3 3 0 0 0 6 0V9","M9 12h6"],
  progress:["M4 19h16","M6 15l4-5 3 3 5-7"],
  /* Tage selbst angelegter Pläne haben keinen eigenen Icon-Eintrag. */
  default: ["M4 12h16","M7 8v8","M17 8v8"]
};

function buildTabs(){
  var bar = document.querySelector(".tabbar");
  while(bar.firstChild) bar.removeChild(bar.firstChild);
  var items = DAYS.map(function(d){ return { id:d.id, label:d.short }; });
  if(PLANS.length)items.unshift({id:'overview',label:'Übersicht'});
  items.push({ id:"progress", label:"Fortschritt" });

  items.forEach(function(it){
    var b = h("button", { type:"button", role:"tab", id:"tab-"+it.id, "aria-controls":"panel-"+it.id, "aria-selected":"false" });
    var ic = svg("svg", { viewBox:"0 0 24 24", fill:"none", stroke:"currentColor", "stroke-linecap":"round", "stroke-linejoin":"round", "aria-hidden":"true" });
    (TAB_ICONS[it.id] || TAB_ICONS.default).forEach(function(d){ svg("path", { d:d }, ic); });
    b.appendChild(ic);
    b.appendChild(h("span", { text:it.label }));
    b.addEventListener("click", function(){
      goTo(it.id);
    });
    bar.appendChild(b);
  });
}

function showTab(id,options){
  options=options||{};
  if(options.startTraining!==false&&dayById(id))markTraining(id);
  document.body.classList.toggle('has-carbon',PLANS.length>0);
  document.body.classList.toggle('is-overview',id==='overview'&&PLANS.length>0);
  // Im Training zählen nur die Übungen: keine Kopfleiste, keine Tableiste.
  document.body.classList.toggle('is-training',!!dayById(id));
  WakeLock.update();
  document.querySelectorAll(".view").forEach(function(v){ v.classList.toggle("is-active", v.getAttribute("data-view") === id); });
  document.querySelectorAll(".tabbar button").forEach(function(b){ b.setAttribute("aria-selected", b.id === "tab-"+id ? "true" : "false"); });
  ui.tab = id;if(DAYS.some(function(d){return d.id===id;}))ui.lastTrainingTab=id;saveUi();
  if(options.history!==false)updateNavigation(id);
  if(id === "progress" && progressKey() !== renderedProgress){ renderProgress(); renderLog(); renderedProgress = progressKey(); }
  if(dayById(id)) warmFold(id);
}
/* Klappen vorwärmen, wenn ein Trainingstag zum ersten Mal sichtbar ist (unsichtbar bringt es nichts). Einmal je Liste. */
var warmedLists = new WeakSet();
function warmFold(id){
  var list = document.querySelector('.view[data-view="' + CSS.escape(id) + '"] .ex-list');
  if(!list || warmedLists.has(list)) return;
  warmedLists.add(list);
  function warm(){ if(ui.tab !== id || !CardFold.warmUp(list)) warmedLists.delete(list); }
  if(window.requestIdleCallback) window.requestIdleCallback(warm, { timeout:600 });
  else setTimeout(warm, 200);
}
/* Fortschritt nur neu zeichnen, wenn Daten, Auswahl, Breite, Farben oder Konto anders sind:
   spart beim Bereichswechsel den teuersten Aufbau und damit das Stocken am Anfang. */
var renderedProgress = null;
function progressKey(){
  var view = {}; Object.keys(ui).forEach(function(k){ if(["tab","lastTrainingTab","activeTraining"].indexOf(k) < 0) view[k] = ui[k]; });
  return [dataVersion, todayISO(), store.owner, window.innerWidth, document.documentElement.className, document.documentElement.getAttribute("data-theme"), JSON.stringify(view)].join("|");
}

var navigationReady=false;
/* Zurück-Taste (Android) bleibt in der App. Über dem Starteintrag liegen bis zu
   NAV_DEPTH Wachen (Tiefe 1..NAV_DEPTH). Jedes Zurück landet eine Wache tiefer;
   die App geht dann einen Schritt zurück (Fenster schliessen, zur Übersicht).
   Chromium-Browser (Chrome, Samsung Internet) überspringen bei der Zurück-Taste
   Einträge, die eine Seite ohne Antippen angelegt hat. Darum werden Wachen nur
   beim Antippen nachgelegt (und einmal beim Start), nie im popstate. So bleiben
   mehrere Zurück hintereinander in der App, auch ohne Tippen dazwischen. */
var NAV_DEPTH = 3, navDepth = 0, navFloor = 0;
function navigationState(depth){return {minmax:{owner:store.owner,depth:depth}};}
function currentNavigation(state){var s=state&&state.minmax;return s&&s.owner===store.owner&&typeof s.depth==='number'?s:null;}
/* navFloor: unterste Wache, die sicher erreichbar ist. Ohne Antippen angelegte
   Einträge darunter überspringt der Browser womöglich. */
function fillNavigation(){
  var s=currentNavigation(window.history.state);
  if(!s){window.history.replaceState(navigationState(0),'');s={depth:0};navFloor=0;}
  navDepth=s.depth;
  var ua=navigator.userActivation, trusted=!ua||ua.isActive;
  if(trusted){while(navDepth-navFloor<NAV_DEPTH){navDepth++;window.history.pushState(navigationState(navDepth),'');}return;}
  // Ohne Antippen: Wachen trotzdem anlegen (Browser ohne diese Regel nutzen sie),
  // als sicher gilt aber nur die oberste.
  while(navDepth<NAV_DEPTH){navDepth++;window.history.pushState(navigationState(navDepth),'');}
  navFloor=navDepth;
}
function initNavigation(){navigationReady=true;fillNavigation();}
function tappedNavigation(){
  if(!navigationReady)return;
  var ua=navigator.userActivation;if(ua&&!ua.isActive)return;
  if(navDepth-navFloor<NAV_DEPTH||!currentNavigation(window.history.state))fillNavigation();
}
function updateNavigation(){tappedNavigation();}
['pointerup','keydown','click'].forEach(function(type){document.addEventListener(type,tappedNavigation,true);});
/** Ein Schritt zurück: oberstes Fenster schliessen (im Studio einen
    Bildschirm zurück), sonst vom Training/Fortschritt zur Übersicht. */
function stepBack(){
  var dialogs=document.querySelectorAll('dialog[open]');
  if(dialogs.length){
    var focused=document.activeElement&&document.activeElement.closest('dialog[open]');
    var dialog=focused||dialogs[dialogs.length-1];
    if(dialog.id==='studio-dialog'){
      var back=document.getElementById('studio-back');
      if(back&&!back.disabled){back.click();return true;}
      if(!PLANS.length)return true; // Startbildschirm ohne Plan bleibt offen
    }
    var cancel=new Event('cancel',{cancelable:true});
    if(dialog.dispatchEvent(cancel)){if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');}
    return true;
  }
  if(PLANS.length&&ui.tab!=='overview'){goTo('overview',{history:false});return true;}
  return false;
}
/* Android-Hülle: Zurück-Taste und Randwischen rufen das direkt auf, statt über
   den Verlauf zu gehen. Chromium zählt Verlaufseinträge, die ohne Antippen
   angelegt wurden, nicht als "zurück möglich" — direkt nach dem Start gäbe es
   sonst kein Zurück. true = einen Schritt zurückgegangen, false = nichts mehr. */
window.minmaxBack=function(){return stepBack();};
/** Ziel für "vorwärts" vom Startbildschirm: das laufende Training (mit
    ungespeicherten Eingaben), sonst das zuletzt geöffnete. */
function forwardTrainingId(){
  var a=ui.activeTraining;
  if(a&&a.planId===activePlanId&&dayById(a.dayId)&&hasTrainingInput(a.dayId))return a.dayId;
  var running=DAYS.filter(function(d){return hasTrainingInput(d.id);})[0];
  if(running)return running.id;
  return dayById(ui.lastTrainingTab)?ui.lastTrainingTab:null;
}
/* Startbildschirm: Wischen von rechts nach links öffnet dieses Training.
   Überall auf dem Startbildschirm (nicht nur am Rand: dort liegt bei
   Gestensteuerung Androids eigenes Zurück), deutlich waagerecht, weit genug. */
(function(){
  var START = 10, TRIGGER = 80, swipe = null, cue = null;
  function scrollsSideways(el){
    for(; el && el !== document.body; el = el.parentElement){
      if(el.scrollWidth > el.clientWidth + 1){ var o = getComputedStyle(el).overflowX; if(o === "auto" || o === "scroll") return true; }
    }
    return false;
  }
  function show(dx, y){
    if(!cue){
      cue = h("div", { class:"swipe-forward", "aria-hidden":"true" });
      var ic = svg("svg", { viewBox:"0 0 24 24", fill:"none", stroke:"currentColor", "stroke-width":"2.6", "stroke-linecap":"round", "stroke-linejoin":"round" });
      svg("path", { d:"M9 5l7 7-7 7" }, ic);
      cue.appendChild(ic);
      document.body.appendChild(cue);
    }
    var p = Math.min(1, dx / TRIGGER);
    cue.style.top = y + "px";
    cue.style.transform = "translate(" + Math.round(44 - p * 52) + "px,-50%)";
    if(p >= 1 && !cue.classList.contains("is-ready")) buzz(10);
    cue.classList.add("is-on");
    cue.classList.toggle("is-ready", p >= 1);
  }
  function hide(){ if(cue){ cue.classList.remove("is-on", "is-ready"); cue.style.transform = ""; } }
  function point(e){ var t = e.changedTouches && e.changedTouches[0]; return t ? { x:t.clientX, y:t.clientY } : null; }
  document.addEventListener("touchstart", function(e){
    swipe = null;
    if(ui.tab !== "overview" || !PLANS.length || !e.touches || e.touches.length !== 1) return;
    if(document.querySelector("dialog[open]")) return;
    var t = e.target;
    if(t && t.closest && t.closest('input,textarea,select')) return;
    if(scrollsSideways(t)) return;
    if(!forwardTrainingId()) return;
    swipe = { x:e.touches[0].clientX, y:e.touches[0].clientY, dx:0, live:false };
  }, { passive:true });
  document.addEventListener("touchmove", function(e){
    if(!swipe) return;
    var pt = point(e);
    if(!pt) return;
    var dx = swipe.x - pt.x, dy = pt.y - swipe.y;
    if(!swipe.live){
      if(Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)){ swipe = null; hide(); return; }
      if(dx < START) return;
      swipe.live = true;
    }
    swipe.dx = dx;
    if(e.cancelable) e.preventDefault();
    show(Math.max(0, dx), pt.y);
  }, { passive:false });
  document.addEventListener("touchend", function(e){
    if(!swipe) return;
    var s = swipe, pt = point(e);
    swipe = null;
    hide();
    if(pt) s.dx = s.x - pt.x;
    if(!s.live || s.dx < TRIGGER) return;
    var id = forwardTrainingId();
    if(id && ui.tab === "overview") goTo(id);
  });
  document.addEventListener("touchcancel", function(){ swipe = null; hide(); });
})();
window.addEventListener('popstate',function(event){
  var s=currentNavigation(event.state);
  if(s&&s.depth>=navDepth){navDepth=s.depth;return;} // vorwärts: nichts tun
  navDepth=s?s.depth:0;navFloor=Math.min(navFloor,navDepth);
  if(!s)window.history.replaceState(navigationState(0),'');
  stepBack();
});
window.addEventListener('pagehide',rememberTrainingPosition);
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')rememberTrainingPosition();});

/** Aktualisiert die Ansicht aus den Daten, ohne das DOM neu zu bauen —
    damit ein eintreffender Sync keine laufende Eingabe zerstört. */
function refreshFromData(){
  if(hasBuiltInPlan()!==!!planById(MINMAX_PLAN_ID)){
    rebuildPlanRegistry();restoreStartView();renderPlanBar();buildTabs();rebuildAll();showStartScreen();return;
  }
  DAYS.forEach(function(day){
    var view = document.querySelector('.view[data-view="' + day.id + '"]');
    if(!view) return;
    var lastS = lastSessionOf(day.id);
    var meta = view.querySelector(".day-meta");
    if(meta){
      meta.textContent = lastS ? "Zuletzt " + DF_LONG.format(isoToDate(lastS.date)) : "Noch kein Training erfasst";
    }
    day.ex.forEach(function(e){
      refreshHistory(e.id);
      refreshTrendHint(view, e.id);
      var inp = view.querySelector('.ex[data-ex="' + CSS.escape(e.id) + '"] input');
      if(inp && document.activeElement !== inp){
        inp.placeholder = placeholderOf(e.id);
        if(inp._fitNumbers) inp._fitNumbers();
      }
    });
    updateSaveBar(day.id);
  });
  refreshOverview();renderProgress();
}

function buildOverviewView(){
  var view=h('section',{class:'view',id:'panel-overview','data-view':'overview',role:'tabpanel','aria-labelledby':'tab-overview'});
  var head=h('div',{class:'overview-head'}),plan=planById(activePlanId);
  var eyebrow=h('button',{type:'button',class:'overview-eyebrow',text:plan?plan.name:'MinMax','aria-label':'Trainingsplan wechseln — aktuell '+(plan?plan.name:'MinMax')});
  eyebrow.addEventListener('click',openMenu);head.appendChild(eyebrow);
  head.appendChild(h('h2',{text:'Dein Training'}));
  var actions=h('div',{class:'overview-actions'},[h('p',{text:'Wähle deinen Trainingstag.'})]);
  var progress=h('button',{class:'overview-progress',type:'button',text:'Fortschritt'}),ic=svg('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'});
  svg('path',{d:'M4 19h16M6 15l4-5 3 3 5-7'},ic);progress.prepend(ic);progress.addEventListener('click',function(){goTo('progress');});var past=h('button',{class:'overview-progress overview-backfill',type:'button','aria-label':'Training nachtragen',title:'Training nachtragen'}),pi=svg('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'});
  svg('path',{d:'M8 2v4M16 2v4M3 10h18M21 12V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h7M18 15v6M15 18h6'},pi);past.appendChild(pi);past.addEventListener('click',openBackfill);
  actions.appendChild(h('div',{class:'overview-buttons'},[past,progress]));head.appendChild(actions);view.appendChild(head);
  view.appendChild(h('div',{class:'day-overview-grid',id:'day-overview-grid'}));
  view.appendChild(h('div',{class:'train-cal',id:'train-cal'}));return view;
}

function overviewFingerprint(){
  return JSON.stringify(DAYS.map(function(day){var last=lastSessionOf(day.id);return [day.id,day.name,last?last.date:null,hasTrainingInput(day.id)];}));
}
function syncOverviewRunning(){
  var grid=document.getElementById('day-overview-grid');if(!grid||!grid.children.length)return;
  DAYS.forEach(function(day){
    var tile=grid.querySelector('[data-overview-day="'+CSS.escape(day.id)+'"]');if(!tile)return;
    var running=hasTrainingInput(day.id),last=lastSessionOf(day.id),date=last?DF_LONG.format(isoToDate(last.date)):null;
    tile.classList.toggle('is-running',running);
    tile.setAttribute('aria-label',day.name+(running?', im Gange':'')+(date?', zuletzt am '+date:''));
    var badge=tile.querySelector('.day-tile-running');
    if(running&&!badge)tile.appendChild(h('span',{class:'day-tile-running',text:'im Gange'}));
    else if(!running&&badge)badge.remove();
  });
  grid.dataset.overviewFingerprint=overviewFingerprint();
}
/** „Heute“, „Gestern“, „Vor 5 Tagen“, ab 2 Wochen „Vor 3 Wochen“. */
function relDay(iso){
  var t=new Date();t.setHours(0,0,0,0);
  var d=Math.round((t-isoToDate(iso))/864e5);
  if(d<=0)return 'Heute';if(d===1)return 'Gestern';if(d<14)return 'Vor '+d+' Tagen';
  var w=Math.round(d/7);return w<9?'Vor '+w+' Wochen':'Vor '+Math.round(d/30)+' Monaten';
}
var calShown=null;
/** Kalenderleiste: die letzten 6 Wochen (Mo–So), trainierte Tage gefüllt. */
function renderTrainingCalendar(){
  var box=document.getElementById('train-cal');if(!box)return;
  var trained={};
  sessions.forEach(function(s){if(s.entries&&Object.keys(s.entries).length){var d=dayById(s.dayId)||BASE_DAYS.find(function(b){return b.id===s.dayId;});(trained[s.date]=trained[s.date]||[]).push(d?d.name:s.dayId);}});
  var today=new Date();today.setHours(0,0,0,0);
  var start=new Date(today);start.setDate(start.getDate()-((start.getDay()+6)%7)-35);
  var iso=function(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
  var count=0,grid=h('div',{class:'cal-grid',role:'img'});
  var wd=h('div',{class:'cal-wds','aria-hidden':'true'});
  ['M','D','M','D','F','S','S'].forEach(function(l,j){wd.appendChild(h('span',{class:'cal-wd'+(j>4?' is-weekend':''),text:l}));});
  for(var i=0;i<42;i++){
    var d=new Date(start);d.setDate(start.getDate()+i);var k=iso(d),names=trained[k];
    if(names)count++;
    var cell=h('span',{class:'cal-day'+(names?' is-trained':'')+(k===iso(today)?' is-today':'')+(d>today?' is-future':'')+(i%7>4?' is-weekend':'')});
    if(names)cell.appendChild(h('i'));
    cell.title=DF_LONG.format(d)+(names?': '+names.join(', '):'');
    grid.appendChild(cell);
  }
  grid.setAttribute('aria-label',count+' Trainings in den letzten 6 Wochen');
  var num=h('strong',{text:String(count)});
  box.replaceChildren(glassLight(),h('div',{class:'cal-head'},[num,h('span',{text:count===1?' Training · 6 Wochen':' Trainings · 6 Wochen'})]),h('div',{class:'cal-body'},[wd,grid]));
  // Beim ersten Anzeigen zählt die Zahl kurz hoch.
  if(calShown===null&&count>0&&!reducedMotion()&&window.requestAnimationFrame){
    var t0=null;num.textContent='0';
    (function step(t){t0=t0||t;var k=Math.min(1,(t-t0)/650),e=1-Math.pow(1-k,3);num.textContent=String(Math.round(count*e));if(k<1)requestAnimationFrame(step);})(performance.now());
  }
  calShown=count;
}
function refreshOverview(){
  renderTrainingCalendar();
  var grid=document.getElementById('day-overview-grid');if(!grid)return;
  var fingerprint=overviewFingerprint();
  if(grid.dataset.overviewFingerprint===fingerprint)return;
  grid.dataset.overviewFingerprint=fingerprint;
  var focus=document.activeElement&&document.activeElement.getAttribute('data-overview-day');
  grid.replaceChildren();
  DAYS.forEach(function(day,i){
    var last=lastSessionOf(day.id),date=last?DF_LONG.format(isoToDate(last.date)):null,running=hasTrainingInput(day.id);
    var tile=h('button',{type:'button',class:'day-tile'+(running?' is-running':''),'data-overview-day':day.id,'aria-label':day.name+(running?', im Gange':'')+(date?', zuletzt am '+date:'')});
    var arrow=svg('svg',{class:'day-tile-arrow',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'});svg('path',{d:'M5 12h14m-6-6 6 6-6 6'},arrow);tile.appendChild(arrow);
    tile.appendChild(h('strong',{class:'day-tile-name',text:day.name}));
    if(date){var line=h('span',{class:'day-tile-last'});line.appendChild(h('span',{class:'day-tile-rel',text:relDay(last.date)}));line.appendChild(h('time',{datetime:last.date,text:date}));tile.appendChild(line);}
    else{var none=h('span',{class:'day-tile-last is-none'});none.appendChild(h('span',{class:'day-tile-rel',text:'Noch nie'}));none.appendChild(h('span',{class:'day-tile-date',text:'–'}));tile.appendChild(none);}
    if(running)tile.appendChild(h('span',{class:'day-tile-running',text:'im Gange'}));
    tile.addEventListener('click',function(){goTo(day.id);});grid.appendChild(tile);
  });
  if(focus)Array.from(grid.children).some(function(tile){if(tile.getAttribute('data-overview-day')===focus){tile.focus({preventScroll:true});return true;}return false;});
}

function rebuildAll(){
  resetCardMotion(document.getElementById("main"));
  CardFold.settleAll();
  var main = document.getElementById("main");
  while(main.firstChild) main.removeChild(main.firstChild);
  if(PLANS.length)main.appendChild(buildOverviewView());
  if(!PLANS.length){
    var welcome=h('section',{class:'card'});welcome.appendChild(h('h2',{text:'Dein erster Trainingsplan'}));
    welcome.appendChild(h('p',{class:'dlg-lead',text:'Lass dir einen Plan empfehlen, passe eine Vorlage an oder stelle ihn selbst zusammen.'}));
    var create=h('button',{class:'btn-line primary',type:'button',text:'Baukasten öffnen'});create.addEventListener('click',function(){openNewPlan(true);});welcome.appendChild(create);main.appendChild(welcome);
  }
  DAYS.forEach(function(d){ main.appendChild(buildDayView(d)); });
  main.appendChild(buildProgressView());
  DAYS.forEach(function(d){ updateSaveBar(d.id); });
  renderLog();
  refreshOverview();
  showTab(ui.tab && (DAYS.some(function(d){ return d.id === ui.tab; }) || ui.tab === "progress" || (PLANS.length&&ui.tab==='overview')) ? ui.tab : PLANS.length?'overview':"progress",{history:false,startTraining:false});
  if(navigationReady&&!currentNavigation(window.history.state))fillNavigation();
  if(pendingTrainingScroll!==null){var position=pendingTrainingScroll,owner=store.owner,day=ui.tab;pendingTrainingScroll=null;requestAnimationFrame(function(){if(store.owner===owner&&ui.tab===day)window.scrollTo({top:position,behavior:'auto'});});}
  renderProgress();
}

/* Die Plan-Vorgabe "+" (z. B. HipThrust 110 kg +) steht als Hinweis in der
   Karte, wird aber NICHT in den Schalter vorbelegt: eine Vorauswahl würde
   sonst als Eingabe zählen und die Übung in jede gespeicherte Einheit
   schreiben, auch wenn sie gar nicht trainiert wurde. */

/* rebuildPlanRegistry() beim Laden von userPlans (Abschnitt 2) hat DAYS
   bereits samt applyPlan() aufgebaut — hier nur noch die Oberfläche. */
renderPlanBar();
restoreStartView();
buildTabs();
wireSyncUi();
wireSwapUi();
wireSpecUi();
wireMenu();
wireSheets();
RestTimer.wire();
RestTimer.resume();
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')RestTimer.resume();});
wireFillSlotUi();
wireNewPlanUi();
wireColorUi();
renderChip();
rebuildAll();
initNavigation();
showStartScreen();
Sync.init();

window.addEventListener('storage',function(e){if(e.key===store.metaKey){try{var m=JSON.parse(e.newValue||'null');if(m&&m.active!==store.owner)Sync.storageChanged();}catch(ignore){}}});
/* Ein eingefrorenes Fenster der installierten App (oder ein zweiter Tab)
   hält seinen alten Stand im Arbeitsspeicher. Beim Zurückkehren und bei
   Änderungen aus einem anderen Fenster wird der gespeicherte Stand neu
   geladen — sonst würden bereits gespeicherte Einheiten als offene Entwürfe
   wieder auftauchen und beim nächsten Antippen zurückgeschrieben. */
function refreshFromStore(){
  if(!store.available||!store.isStale())return false;
  var meta=store.read(store.metaKey,null);
  if(meta&&meta.active!==store.owner){Sync.storageChanged();return true;}
  var tab=ui.tab;
  try{store.quietly(function(){
    activateAccount(store.owner,{deferStart:true});Sync.reloadOutbox();RestTimer.resume();
    // Stay on the page this window showed; only the data is refreshed.
    if(tab&&tab!==ui.tab&&(dayById(tab)||tab==='progress'||(tab==='overview'&&PLANS.length)))showTab(tab,{history:false,startTraining:false});
  });}catch(e){toast(e.message);}
  return true;
}
store.onStale=function(e){refreshFromStore();toast(e.message);};
window.addEventListener('storage',function(e){if(e.key&&e.key!==store.metaKey&&e.key.indexOf(store.metaKey.replace(/meta$/,'profile.'))===0)refreshFromStore();});
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')refreshFromStore();});
window.addEventListener('pageshow',function(){refreshFromStore();});
window.addEventListener('focus',function(){refreshFromStore();});

if(!store.available) toast("Speicher nicht verfügbar — Daten gehen beim Schließen verloren");

var resizeTimer = null;
window.addEventListener("resize", function(){
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(function(){
    if(ui.tab === "progress") renderProgress();
  }, 150);
});

/* Neue Version: Der Service Worker übernimmt sofort (skipWaiting). Ein
   länger offenes Fenster läuft aber noch mit dem alten Code weiter – dann
   ein dauerhafter Hinweis mit „Neu laden“. Eingaben und eine laufende Pause
   sind gespeichert und überstehen das Neuladen. */
function showUpdateNotice(){
  if(showUpdateNotice.shown) return;
  showUpdateNotice.shown = true;
  toast("Neue Version", { label:"Neu laden", run:function(){
    try{ rememberTrainingPosition(); }catch(e){}
    location.reload();
  }}, 0);
}
if("serviceWorker" in navigator && location.protocol.indexOf("http") === 0){
  var hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", function(){
    if(hadController) showUpdateNotice();
    hadController = true;
  });
  window.addEventListener("load", function(){
    navigator.serviceWorker.register("sw.js").then(function(reg){
      function check(){ reg.update().catch(function(){}); }
      document.addEventListener("visibilitychange", function(){ if(document.visibilityState === "visible") check(); });
      setInterval(check, 60 * 60 * 1000);
    }).catch(function(){});
  });
}
