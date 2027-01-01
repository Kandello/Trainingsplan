/* ============================================================
   3. Zahlen & Datum
   ============================================================ */
const NF = new Intl.NumberFormat("de-DE", { maximumFractionDigits:3 });
const DF_SHORT = new Intl.DateTimeFormat("de-DE", { day:"2-digit", month:"2-digit" });
const DF_TINY  = new Intl.DateTimeFormat("de-DE", { day:"numeric", month:"numeric" });
const DF_LONG  = new Intl.DateTimeFormat("de-DE", { day:"2-digit", month:"2-digit", year:"numeric" });

function fmtKg(v){ return NF.format(v); }
/** "1 Übung" / "3 Übungen" */
function plural(n, one, many){ return n + " " + (n === 1 ? one : many); }
function todayISO(){
  var d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
}
function isoToDate(iso){ var p = iso.split("-"); return new Date(+p[0], +p[1]-1, +p[2]); }

/** Akzeptiert Komma und Punkt, maximal 3 Nachkommastellen. */
function sanitizeInput(raw){
  var t = String(raw).replace(/[^0-9.,]/g, "");
  var i = t.search(/[.,]/);
  if(i < 0) return t.slice(0, 4);
  var whole = t.slice(0, i).slice(0, 4);
  var frac  = t.slice(i+1).replace(/[.,]/g, "").slice(0, 3);
  return whole + t[i] + frac;
}
function parseKg(raw){
  if(raw == null) return null;
  var t = String(raw).trim().replace(",", ".");
  if(!t || t === ".") return null;
  var v = Number(t);
  if(!isFinite(v) || v < 0) return null;
  return Math.round(v * 1000) / 1000;
}

/* ============================================================
   4. Historie
   ============================================================ */
/** Alle erfassten Gewichte einer Übung, chronologisch. */
var historyIndex, historySource, historyVersion;
function exerciseHistory(id){
  if(historySource!==sessions || dataVersion!==historyVersion){
    historyIndex=new Map();historySource=sessions;historyVersion=dataVersion;
    for(const s of sessions){
      for(const [key,e] of Object.entries(s.entries)){
        if(!historyIndex.has(key))historyIndex.set(key,[]);
        historyIndex.get(key).push({date:s.date,w:e.w,t:e.t||null});
      }
    }
    for(const list of historyIndex.values())list.sort((a,b)=>a.date.localeCompare(b.date));
  }
  return historyIndex.get(id)||[];
}
function historyOf(exId){return exerciseHistory(exId).filter(e=>typeof e.w==='number');}
function lastTrend(exId){const h=exerciseHistory(exId);return h.length?h[h.length-1].t:null;}
/** Schrittweite einer Übung: die letzte Steigerung, sonst 2,5 kg. */
function lastStep(exId){
  var hist = historyOf(exId);
  for(var i=hist.length-1;i>0;i--){
    var d = Math.round((hist[i].w - hist[i-1].w) * 1000) / 1000;
    if(d > 0) return d;
  }
  return 2.5;
}
/** Vorschlag fürs heutige Training aus letztem Gewicht und letzter Tendenz. */
function suggestionOf(exId){
  var last = lastWeight(exId);
  if(last == null) return null;
  var t = lastTrend(exId) || null, step = lastStep(exId);
  var w = t === "up" ? last + step : t === "down" ? Math.max(0, last - step) : last;
  return { w:Math.round(w * 1000) / 1000, t:t };
}
function placeholderOf(exId){
  var s = suggestionOf(exId);
  return s ? fmtKg(s.w) : "0";
}
/** Vorschlags-Chip im Kartenkopf: Tendenz vom letzten Mal + Zielgewicht.
    Antippen trägt den Vorschlag ins Gewichtsfeld ein (noch unbestätigt). */
function buildTrendHint(exId){
  var s = suggestionOf(exId);
  var info = s && TRENDS.find(function(t){ return t.t === s.t; });
  var chip = h('button', { type:'button', class:'suggest ' + (s && s.t || 'none'), 'data-suggest-ex':exId });
  if(!s){ chip.hidden = true; return chip; }
  var bw = !!(POOL[exId] && POOL[exId].bodyweight);
  var label = 'Vorschlag ' + (bw ? '+' : '') + fmtKg(s.w) + ' kg' + (info ? ', letztes Mal ' + info.label : '');
  chip.appendChild(h('span', { class:'last-trend ' + (s.t || ''), 'data-trend-ex':exId, text:info ? info.gly : '', 'aria-hidden':'true' }));
  chip.appendChild(h('span', { class:'suggest-kg', text:(bw ? '+' : '') + fmtKg(s.w) }));
  chip.setAttribute('aria-label', label + ' – übernehmen');
  chip.title = label;
  chip.addEventListener('click', function(){
    var inp = chip.closest('.ex') && chip.closest('.ex').querySelector('.wfield input');
    if(!inp) return;
    inp.value = fmtKg(s.w);
    inp.dispatchEvent(new Event('input', { bubbles:true }));
  });
  return chip;
}
function refreshTrendHint(view, exId){
  var chip = view.querySelector('[data-suggest-ex="' + CSS.escape(exId) + '"]');
  if(chip) chip.replaceWith(buildTrendHint(exId));
}
/** Jüngster Eintrag einer Übung mit Gewicht (samt Satzgewichten) oder null. */
function lastEntry(exId){
  var found = null, date = "";
  sessions.forEach(function(s){
    var e = s.entries && s.entries[exId];
    if(e && typeof e.w === "number" && s.date >= date){ found = e; date = s.date; }
  });
  return found;
}
function lastWeight(exId){ var h = historyOf(exId); return h.length ? h[h.length-1].w : null; }
function lastSessionOf(dayId){
  var found = null;
  for(var i=0;i<sessions.length;i++)if(sessions[i].dayId===dayId&&sessions[i].entries&&Object.keys(sessions[i].entries).length&&(!found||sessions[i].date>found.date))found=sessions[i];
  return found;
}
