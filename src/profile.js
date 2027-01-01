const store = createAccountStore();
var dataVersion=0;
/** sessions: [{date:"2026-08-11", dayId:"total", entries:{exId:{w:Number|null, t:"up"|"hold"|"down"|null, s?:[Number]|null}}}]
    w: Gewicht von Satz 1. s: Gewicht je Satz, nur wenn mindestens ein Satz von w abweicht. */
var sessions = loadSessions();
/** drafts: {exId:{w:"55", t:"up"}} — jede Tastatureingabe wird sofort gesichert */
var drafts   = store.read(K_DRAFTS, {});
var ui       = store.read(K_UI, {});
/** planOrder: {dayId:[exId,…]} — nur belegt, wo getauscht wurde */
var planOrder = store.read(K_PLAN, {});
/** customEx: {exId:{id,n,s,p,dayId,planId}} — selbst eingetragene und
    leere (noch nicht ausgefüllte) Übungen, plan- und tagübergreifend */
var customEx  = store.read(K_CUSTOMEX, {});
/** exSpec: {exId:{sets,rmin,rmax}} — geänderte Sätze/Wiederholungen */
var exSpec    = store.read(K_EXSPEC, {});
/** userPlans: [{id,name,days:[{id,name,base:[exId,…]}]}] — zusätzliche,
    komplett in der App angelegte Trainingspläne neben MinMax Workout */
var userPlans = store.read(K_PLANS, []);
var userTemplates = store.read(K_TEMPLATES, []);
/** theme: {bg, box} — eigene Hex-Farben für Hintergrund und Übungs-Boxen,
    rein lokal auf diesem Gerät (kein Sync, wie ui/activePlanId). */
var theme = store.read(K_THEME, {});
// Keep an immutable recovery copy before any cloud callback.
const K_RECOVERY = "trainingsplan.v2.recovery";
if(store.available && !store.read(K_RECOVERY, null)){
  store.write(K_RECOVERY, { sessions:sessions, drafts:drafts,
    plan:{order:planOrder,exercises:customEx,spec:exSpec,plans:userPlans,templates:userTemplates}, savedAt:new Date().toISOString() });
}

if(!Array.isArray(sessions)) sessions = [];
if(!drafts || typeof drafts !== "object") drafts = {};
if(!ui || typeof ui !== "object") ui = {};
if(!planOrder || typeof planOrder !== "object") planOrder = {};
if(!customEx || typeof customEx !== "object") customEx = {};
if(!exSpec || typeof exSpec !== "object") exSpec = {};
if(!Array.isArray(userPlans)) userPlans = [];
userPlans = userPlans.filter(function(p){
  return p && typeof p.id === "string" && typeof p.name === "string" && Array.isArray(p.days);
});
if(!theme || typeof theme !== "object") theme = {};
if(typeof theme.bg  !== "string" || !/^#[0-9a-fA-F]{6}$/.test(theme.bg))  delete theme.bg;
if(typeof theme.box !== "string" || !/^#[0-9a-fA-F]{6}$/.test(theme.box)) delete theme.box;
// Remove the retired pattern settings; keep individually chosen solid colors.
delete theme.pattern; delete theme.carbon;
if(theme.bg === '#f9f9f7') delete theme.bg;
if(theme.box === '#fcfcfb') delete theme.box;

activePlanId = (typeof ui.activePlanId === "string" && ui.activePlanId) ? ui.activePlanId : MINMAX_PLAN_ID;
rebuildPlanRegistry();
migrateDraftsOk();
applyTheme();

function saveSessions(){ sessions.sort(function(a,b){ return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }); store.write(K_SESSIONS, sessions);refreshOverview(); }
/** Einmalig: Entwürfe, die nach der alten Regel (Gewicht + Tendenz) eingeloggt
    waren, gelten weiter als bestätigt (ok). */
function migrateDraftsOk(){
  if(store.read(K_DRAFTS_OK, false) === true || !drafts || typeof drafts !== "object") return;
  var any = false;
  Object.keys(drafts).forEach(function(id){
    var d = drafts[id], e = POOL[id];
    if(!d || !d.t || d.ok) return;
    if(parseKg(d.w) != null || d.only || (e && e.bodyweight)){ d.ok = true; any = true; }
  });
  try{ if(any) store.write(K_DRAFTS, drafts); store.write(K_DRAFTS_OK, true); }catch(err){}
}
function saveDrafts(){
  const fields={[K_DRAFTS]:drafts};
  if(hasTrainingInput(ui.tab)){markTraining(ui.tab);fields[K_UI]=ui;}
  try{store.patch(fields);}catch(e){if(!e.stale)toast(e.message);}
}
function saveUi(){ store.write(K_UI, ui); }
function savePlan(){
  try{Sync.pushPlan();}
  catch(e){
    // The failed edit may have changed a nested object in POOL.
    if(!e.stale){
      usePlan({order:store.read(K_PLAN,{}),exercises:store.read(K_CUSTOMEX,{}),
        spec:store.read(K_EXSPEC,{}),plans:store.read(K_PLANS,[]),templates:store.read(K_TEMPLATES,[])});
      store.quietly(()=>{rebuildPlanRegistry();renderPlanBar();buildTabs();rebuildAll();});
    }
    throw e;
  }
}
function saveTheme(){ store.write(K_THEME, theme); }

/** Mischt eine zu dunkle Hex-Farbe so weit mit Weiss, bis ihre wahrgenommene
    Helligkeit mindestens minLum (0..1) erreicht — der Farbton bleibt dabei
    erhalten, nur "zu dunkel" wird verhindert. Dadurch bleibt der feste
    (dunkle) Text der App überall lesbar, ohne dass Text/Rahmen irgendwo
    umgeschaltet werden müssten — Dialoge, Chips & Co. sitzen ohnehin auf
    ihrer eigenen, unveränderten hellen Fläche (--surface-1/--sunken) und
    dürften mit umgeschaltetem Text sonst selbst unlesbar werden. */
function ensureLight(hex, minLum){
  var r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
  var lum = (0.299*r + 0.587*g + 0.114*b) / 255;
  if(lum >= minLum) return hex;
  var t = (minLum - lum) / (1 - lum);
  function mix(c){ return Math.ceil(c + (255-c)*t).toString(16).padStart(2,"0"); }
  return "#" + mix(r) + mix(g) + mix(b);
}

/** Dunkler Ton derselben Farbe mit fester Helligkeit (relative Leuchtdichte): So bleibt
    weisse Schrift auf jedem getönten Glas gleich gut lesbar, ob Gelb oder Violett. */
function deepTone(hex, target){
  var c = hexToHsl(hex), lo = 0, hi = 100, out = hex;
  /* Zarte Farben bleiben zart: HSL gibt auch fast weissen Tönen eine hohe Sättigung. */
  var rgb = [1,3,5].map(function(i){ return parseInt(hex.slice(i, i + 2), 16) / 255; });
  var soft = Math.min(c.s, 60, 22 + 150 * (Math.max.apply(null, rgb) - Math.min.apply(null, rgb)));
  function lum(v){
    return [1,3,5].reduce(function(sum, at, i){
      var x = parseInt(v.slice(at, at + 2), 16) / 255;
      return sum + (x <= .04045 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4)) * [.2126,.7152,.0722][i];
    }, 0);
  }
  for(var i = 0; i < 12; i++){
    var mid = (lo + hi) / 2;
    out = hslToHex({ h:c.h, s:soft, l:mid });
    if(lum(out) > target) hi = mid; else lo = mid;
  }
  return out;
}

/** Kräftigerer Ton, wie ihn Glas vor dem Hintergrund zeigt (entspricht saturate(170%) brightness(1.05)). */
function vivid(hex){
  var c = [1, 3, 5].map(function(i){ return parseInt(hex.substr(i, 2), 16); });
  var l = .213 * c[0] + .715 * c[1] + .072 * c[2];
  return "#" + c.map(function(v){ return Math.max(0, Math.min(255, Math.round((l + (v - l) * 1.7) * 1.05))).toString(16).padStart(2, "0"); }).join("");
}

/** Setzt die eigenen Farben (falls gewählt) als Inline-Overrides auf :root —
    fehlt eine, gilt wieder der Standard aus dem Stylesheet. */
function applyTheme(){
  var root = document.documentElement.style;
  if(theme.bg)  root.setProperty("--plane", theme.bg);  else root.removeProperty("--plane");
  if(theme.box) root.setProperty("--ex-bg", theme.box); else root.removeProperty("--ex-bg");
  /* Im Training bleibt der Glas-Look: Die Kartenfarbe tönt das Glas, die Hintergrundfarbe
     das Carbon. Die Standardfarben gelten als nicht gewählt. */
  var box = theme.box && theme.box !== COLOR_DEFAULT.box ? theme.box : null;
  var bg = theme.bg && theme.bg !== COLOR_DEFAULT.bg ? theme.bg : null;
  var tones = { "--glass-tint": box && deepTone(box, .075) + "b3",
    "--glass-solid": box && deepTone(box, .065), "--glass-deep": box && deepTone(box, .016),
    "--carbon-base": bg && deepTone(bg, .06), "--carbon-light": bg && deepTone(bg, .1) + "9e",
    "--carbon-dark": bg && deepTone(bg, .011) + "e8", "--carbon-blend": bg && "luminosity",
    "--pane-base": bg && vivid(deepTone(bg, .06)), "--pane-light": bg && vivid(deepTone(bg, .1)) + "9e",
    "--pane-dark": bg && vivid(deepTone(bg, .011)) + "e8" };
  Object.keys(tones).forEach(function(k){ if(tones[k]) root.setProperty(k, tones[k]); else root.removeProperty(k); });
}

/** Ignore object-key order when comparing data received from Firestore. */
function dataFingerprint(value){
  return JSON.stringify(value,function(key,v){
    if(!v||typeof v!=='object'||Array.isArray(v))return v;
    var sorted=Object.create(null);Object.keys(v).sort().forEach(function(k){sorted[k]=v[k];});return sorted;
  });
}
