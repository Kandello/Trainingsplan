/* ============================================================
   8. Trainingstag-Ansicht
   ============================================================ */
/** Eingeloggt (grün): Gewicht mit Enter bzw. Verlassen des Feldes bestätigt (ok).
    Bei Körpergewicht genügt die Tendenz (+0 kg). Die Tendenz ist sonst optional. */
function isLogged(exId){
  var e = POOL[exId];
  if(!e || e.empty) return false;
  var d = drafts[exId];
  if(!d || d.ok !== true || d.auto) return false;
  return parseKg(d.w) != null || (!!e.bodyweight && !d.w);
}

/** Abweichende Satzgewichte: eine Liste mit einem Gewicht je Satz — oder null,
    wenn alle Sätze das Gewicht w von Satz 1 haben. raw: Eingaben je Satz (leer = wie der Satz davor). */
function setWeights(raw, w, count){
  if(!Array.isArray(raw) || w == null) return null;
  var list = [], differs = false;
  for(var i=0;i<count;i++){
    var v = parseKg(raw[i]);
    if(v == null) v = i ? list[i - 1] : w;
    if(v !== w) differs = true;
    list.push(v);
  }
  return differs ? list : null;
}
/** Gespeicherte Satzgewichte als Text ("100 / 95 / 90") oder "". */
function setsText(entry){
  return entry && Array.isArray(entry.s) && entry.s.length ? entry.s.map(fmtKg).join(" / ") : "";
}

/** Übung fertig: alle Sätze bestätigt — oder nach dem Gewicht die Tendenz gewählt
    (end), womit offene Sätze das Gewicht davor bekommen. Entwürfe ohne Satzzähler
    (ältere Version, Körpergewicht nur über die Tendenz) gelten als fertig. */
function isFinished(exId){
  if(!isLogged(exId)) return false;
  var d = drafts[exId];
  return !d.w || d.n == null || !!d.end || d.n >= (POOL[exId].sets || 1);
}

/** Was beim Speichern aus einem Entwurf in die Einheit wandert — oder null.
    Fehlt die Tendenz: Halten. Fehlt das Gewicht (leer oder nur übernommener
    Vorschlag): das Gewicht vom Training davor. */
function saveEntry(exId){
  var e = POOL[exId], d = drafts[exId];
  if(!e || e.empty || !d || !(d.w || d.t)) return null;
  /* Selbst getipptes Gewicht gilt auch, wenn Enter noch fehlte. Körpergewicht
     mit leerem Feld heißt "nur Körpergewicht" (+0 kg). */
  var w = d.auto ? null : parseKg(d.w);
  if(w == null && e.bodyweight && !d.w && !d.auto) w = 0;
  if(w == null){
    var last = lastWeight(exId);
    w = last != null ? last : (e.bodyweight ? 0 : null);
  }
  if(w == null && !d.t) return null;
  var out = { w:w, t:d.t || "hold" };
  var typed = !d.auto && (parseKg(d.w) != null || (e.bodyweight && !d.w));
  var s = typed ? setWeights(d.s, w, e.sets || 1) : null;
  if(s) out.s = s;
  return out;
}

function countFilled(day){
  var n = 0;
  day.ex.forEach(function(e){ if(isFinished(e.id)) n++; });
  return n;
}
function countSavable(day){
  var n = 0;
  day.ex.forEach(function(e){ if(saveEntry(e.id)) n++; });
  return n;
}

/* Tage, deren fertige Speicherleiste mit ✕ ausgeblendet wurde. */
var barClosed = {};
function updateSaveBar(dayId){
  var day = DAYS.filter(function(d){ return d.id === dayId; })[0];
  if(!day) return;
  var btn = document.getElementById("save-" + dayId);
  var hint = document.getElementById("hint-" + dayId);
  var pre = document.getElementById("prefill-" + dayId);
  if(!btn) return;
  var n = countFilled(day);
  updateTrainingSummary(day,n);
  var discard = document.getElementById("discard-" + dayId);
  if(discard) discard.disabled = !hasTrainingInput(dayId);
  var m = countSavable(day);
  btn.disabled = m === 0;
  /* Die Leiste erscheint erst, wenn alle Übungen fertig sind; ✕ blendet sie wieder aus.
     Bis dahin stehen Speichern und Verwerfen unauffällig unter der Liste. */
  var total = day.ex.filter(function(e){ return !e.empty; }).length;
  if(n < total) delete barClosed[dayId];
  var ready = total > 0 && n >= total && !barClosed[dayId];
  document.getElementById("bar-" + dayId).hidden = !ready;
  document.getElementById("early-" + dayId).hidden = ready || !(IS_IOS || hasTrainingInput(dayId));
  document.getElementById("early-save-" + dayId).disabled = m === 0;
  btn.textContent = m === 0 ? "Einheit speichern" : "Einheit speichern (" + m + ")";
  if(hint){
    hint.textContent = (n || m)
      ? n + " von " + day.ex.filter(function(e){ return !e.empty; }).length + " Übungen eingeloggt."
      : "Gewicht eintragen und mit Enter bestätigen, Tendenz wählen.";
  }
  if(pre){
    var hasAny = day.ex.some(function(e){ return lastWeight(e.id) != null; });
    pre.disabled = !hasAny;
  }
  syncOverviewRunning();
}

var summaryCount={};
function updateTrainingSummary(day,confirmed){
  var title=document.getElementById('summary-title-'+day.id);
  var progress=document.getElementById('summary-progress-'+day.id);
  if(!title || !progress) return;
  var total=day.ex.filter(function(e){return !e.empty;}).length;
  var text=total ? confirmed + ' von ' + total + ' bestätigt' : 'Noch keine Übungen';
  if(title.getAttribute('aria-label')!==text){
    title.setAttribute('aria-label',text);
    if(total){
      var nHost=title.querySelector('.summary-n');
      if(!nHost){ title.replaceChildren(h('span',{class:'summary-n'}),document.createTextNode('')); nHost=title.firstChild; }
      rollNumber(nHost,confirmed);
      title.lastChild.nodeValue=' von ' + total + ' bestätigt';
    } else title.textContent=text;
  }
  progress.hidden=total===0;
  progress.replaceChildren();
  progress.setAttribute('aria-valuemax',String(total || 1));
  progress.setAttribute('aria-valuenow',String(confirmed));
  progress.setAttribute('aria-valuetext',text);
  progress.classList.toggle('is-continuous',total>12);
  if(!total) return;
  var before=summaryCount[day.id];summaryCount[day.id]=confirmed;
  if(total<=12){
    for(var i=0;i<total;i++) progress.appendChild(h('span',{class:'summary-segment'+(i<confirmed?' is-filled':'')+(before!=null&&i>=before&&i<confirmed?' is-new':''),'aria-hidden':'true'}));
  } else {
    var fill=h('span',{class:'summary-fill','aria-hidden':'true'});
    fill.style.width=(confirmed / total * 100)+'%';
    progress.appendChild(fill);
  }
}

const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** Verlauf eines Trainingstags: Übungen als Zeilen, letzte Einheiten als Spalten. */
function openDayHistory(day){
  var dlg = document.getElementById("dayhist-dialog");
  document.getElementById("dayhist-title").textContent = day.name;
  var list = sessions.filter(function(s){ return s.dayId === day.id && s.entries && Object.keys(s.entries).length; })
    .sort(function(a,b){ return a.date < b.date ? 1 : -1; }).slice(0, 8);
  var box = document.getElementById("dayhist-body");
  if(!list.length){ box.replaceChildren(h("p", { class:"hist-empty", text:"Noch kein Training erfasst" })); }
  else {
    var ids = day.ex.map(function(e){ return e.id; });
    list.forEach(function(s){ Object.keys(s.entries).forEach(function(id){ if(ids.indexOf(id) < 0) ids.push(id); }); });
    var tbl = h("table", { class:"dh-table" });
    var hr = h("tr", null, [ h("th") ]);
    list.forEach(function(s){ hr.appendChild(h("th", { text:DF_TINY.format(isoToDate(s.date)) })); });
    tbl.appendChild(h("thead", null, [ hr ]));
    var tb = h("tbody");
    ids.forEach(function(id){
      if(!list.some(function(s){ return s.entries[id]; })) return;
      var tr = h("tr", null, [ h("th", { text:(POOL[id] || {}).n || id }) ]);
      list.forEach(function(s){
        var e = s.entries[id], info = e && TRENDS.find(function(t){ return t.t === e.t; });
        var td = h("td");
        /* Alte Einträge ohne Gewicht: Gewicht vom Training davor statt 0. */
        var w = e ? e.w : null;
        if(e && typeof w !== "number"){
          var before = historyOf(id).filter(function(x){ return x.date < s.date; });
          w = (POOL[id] || {}).bodyweight ? 0 : before.length ? before[before.length - 1].w : null;
        }
        if(e){ td.appendChild(document.createTextNode(((POOL[id] || {}).bodyweight ? "+" : "") + (w == null ? "–" : fmtKg(w)))); if(info) td.appendChild(h("span", { class:"dh-t " + e.t, text:info.gly })); }
        if(setsText(e)) td.appendChild(h("span", { class:"dh-sets", text:setsText(e) }));
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    tbl.appendChild(tb);
    box.replaceChildren(h("div", { class:"dh-scroll" }, [ tbl ]));
  }
  if(typeof dlg.showModal === "function"){ if(!dlg.open) dlg.showModal(); } else dlg.setAttribute("open", "");
}

function buildDayView(day){
  var view = h("section", { class:"view", "data-view":day.id, role:"tabpanel", id:"panel-"+day.id, "aria-labelledby":"tab-"+day.id, tabindex:"-1" });

  var lastS = lastSessionOf(day.id);
  var meta = h("p", { class:"day-meta" });
  meta.textContent = lastS
    ? "Zuletzt " + DF_LONG.format(isoToDate(lastS.date))
    : "Noch kein Training erfasst";
  var histBtn = h("button", { class:"day-hist-btn", type:"button", title:"Verlauf", "aria-label":"Verlauf " + day.name });
  var hsv = svg("svg", { viewBox:"0 0 24 24", fill:"none", stroke:"currentColor", "stroke-width":"1.9", "stroke-linecap":"round", "stroke-linejoin":"round", "aria-hidden":"true" });
  svg("path", { d:"M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" }, hsv);
  histBtn.appendChild(hsv);
  histBtn.addEventListener("click", function(){ openDayHistory(day); });
  view.appendChild(h("div", { class:"day-head" }, [
    h("div", { class:"day-head-txt" }, [ h("h2", { text:day.name }), meta ]),
    histBtn
  ]));
  view.appendChild(h('div',{class:'training-summary'},[
    h('p',{class:'summary-eyebrow',text:'DEIN TRAINING'}),
    h('p',{class:'summary-title',id:'summary-title-'+day.id,'aria-live':'polite'}),
    h('div',{class:'summary-progress',id:'summary-progress-'+day.id,role:'progressbar','aria-label':'Bestätigte Übungen','aria-valuemin':'0'})
  ]));

  var pre = h("button", { class:"prefill", type:"button", id:"prefill-"+day.id });
  var ic = svg("svg", { viewBox:"0 0 24 24", fill:"none", stroke:"currentColor", "stroke-width":"2", "stroke-linecap":"round", "stroke-linejoin":"round", "aria-hidden":"true" });
  svg("path", { d:"M3 12a9 9 0 1 0 3-6.7" }, ic);
  svg("path", { d:"M3 4v5h5" }, ic);
  pre.appendChild(ic);
  pre.appendChild(document.createTextNode("Vorschläge übernehmen"));
  /* Füllt ausschliesslich leere Felder — bereits eingetragene Werte, ob
     bestätigt oder nicht, bleiben unangetastet. Übernommene Werte sind
     unbestätigt (blau), bis der Haken gedrückt wird. */
  pre.addEventListener("click", function(){
    var n = 0, kept = 0;
    day.ex.forEach(function(e){
      var entry = drafts[e.id];
      if(entry && entry.w){ kept++; return; }
      var sug = suggestionOf(e.id);
      if(!sug) return;
      entry = drafts[e.id] || (drafts[e.id] = {});
      entry.w = fmtKg(sug.w);
      entry.auto = true;
      n++;
    });
    saveDrafts();
    rebuildAll();
    if(n) toast(plural(n, "Gewicht", "Gewichte") + " übernommen"
      + (kept ? " · " + kept + " bereits eingetragen" : ""));
    else toast(kept ? "Alle Felder sind schon gefüllt" : "Keine früheren Gewichte vorhanden");
  });
  view.appendChild(pre);

  var list = h("div", { class:"ex-list" });
  day.ex.forEach(function(e, i){ list.appendChild(buildExercise(e, i)); });
  view.appendChild(list);

  /* Nur selbst angelegte Pläne dürfen wachsen — MinMax' Tage stehen fest
     im Code, dort gibt es "neue Übung hinzufügen" per Anfrage im Chat. */
  var plan = planById(day.planId);
  if(plan && !plan.builtin) view.appendChild(buildAddSlotRow(day));

  var saveBtn = h("button", { class:"btn-primary", type:"button", id:"save-"+day.id, text:"Einheit speichern" });
  saveBtn.addEventListener("click", function(){ saveDay(day); });

  /* ✕ schließt nur die Leiste, das Training läuft weiter. */
  var closeBtn = h("button", { class:"btn-home", type:"button", id:"close-"+day.id,
    title:"Zurück zum Training", "aria-label":"Zurück zum Training" });
  var ci = svg("svg", { viewBox:"0 0 24 24", fill:"none", stroke:"currentColor",
    "stroke-width":"2.6", "stroke-linecap":"round", "aria-hidden":"true" });
  svg("path", { d:"M6 6l12 12M18 6L6 18" }, ci);
  closeBtn.appendChild(ci);
  closeBtn.addEventListener("click", function(){ barClosed[day.id] = true; updateSaveBar(day.id); });

  var earlySave = h("button", { type:"button", id:"early-save-"+day.id, text:"Einheit speichern" });
  earlySave.addEventListener("click", function(){ saveDay(day); });
  var discardBtn = h("button", { type:"button", class:"is-danger", id:"discard-"+day.id, text:"Training verwerfen" });
  discardBtn.addEventListener("click", function(){
    askConfirm({ title:"Training verwerfen?", lead:"Alle Eingaben dieser Einheit werden gelöscht.",
      okLabel:"Verwerfen", cancelLabel:"Weiter trainieren", danger:true }).then(function(yes){ if(yes) discardDay(day); });
  });

  /* Android hat die System-Zurück-Taste, iOS als Home-Bildschirm-App nicht. */
  function homeButton(){
    var b = h("button", { class:"btn-home", type:"button", title:"Übersicht", "aria-label":"Zur Übersicht" });
    b.hidden = !IS_IOS;
    var hi = svg("svg", { viewBox:"0 0 24 24", fill:"none", stroke:"currentColor",
      "stroke-width":"2", "stroke-linecap":"round", "stroke-linejoin":"round", "aria-hidden":"true" });
    (TAB_ICONS.overview || TAB_ICONS.default).forEach(function(d){ svg("path", { d:d }, hi); });
    b.appendChild(hi);
    b.addEventListener("click", function(){ goTo(PLANS.length ? "overview" : "progress"); });
    return b;
  }

  view.appendChild(h("div", { class:"early-row", id:"early-"+day.id }, [ homeButton(), earlySave, discardBtn ]));
  view.appendChild(h("div", { class:"save-bar", id:"bar-"+day.id }, [
    h("div", { class:"save-row" }, [ homeButton(), closeBtn, saveBtn ]),
    h("p", { class:"save-hint vh", id:"hint-"+day.id })
  ]));

  return view;
}

/** Verwirft alle Eingaben des Trainingstags; 5 s lang rückgängig zu machen. */
function discardDay(day){
  var kept = {};
  day.ex.forEach(function(e){ if(drafts[e.id]){ kept[e.id] = drafts[e.id]; delete drafts[e.id]; delete openCards[e.id]; } });
  if(!Object.keys(kept).length) return;
  saveDrafts();
  if(ui.activeTraining && ui.activeTraining.planId === activePlanId && ui.activeTraining.dayId === day.id){ ui.activeTraining = null; saveUi(); }
  rebuildAll();
  if(navigator.vibrate) try{ navigator.vibrate(30); }catch(e){}
  toast("Training verworfen", { label:"Rückgängig", run:function(){
    Object.keys(kept).forEach(function(id){ if(!drafts[id]) drafts[id] = kept[id]; });
    saveDrafts();
    rebuildAll();
  }});
}

/** Ab dieser relativen Abweichung zum letzten Gewicht wird nachgefragt. */
const OUTLIER_LIMIT = 0.30;

/** Findet Eingaben, die stark vom letzten erfassten Gewicht abweichen — meist Tippfehler. */
function findOutliers(entries, reference){
  var out = [];
  Object.keys(entries).forEach(function(id){
    var w = entries[id].w;
    if(w == null) return;
    /* Zusatzgewicht ist eine kleine, oft bei 0 startende Zahl — prozentuale
       Abweichung ist hier kein sinnvolles Signal (0→5 kg wäre schon +∞ %,
       2,5→5 kg +100 %, beides normale Steigerungen, kein Tippfehler). */
    if(POOL[id] && POOL[id].bodyweight) return;
    var last = (reference || lastWeight)(id);
    if(last == null || last <= 0) return;
    /* Auch jeder einzelne Satz zählt: gemeldet wird die grösste Abweichung. */
    (entries[id].s || []).forEach(function(v){ if(Math.abs(v - last) > Math.abs(w - last)) w = v; });
    var rel = Math.abs(w - last) / last;
    if(rel > OUTLIER_LIMIT){
      out.push({ name:(POOL[id] || {}).n || id, from:last, to:w,
                 pct:Math.round(rel * 100), up:w > last });
    }
  });
  return out;
}

function outlierNode(list){
  var box = h("div", { class:"odd-list" });
  list.forEach(function(o){
    var row = h("div", { class:"odd" });
    row.appendChild(h("span", { class:"odd-name", text:o.name }));
    var jump = h("span", { class:"odd-jump" });
    jump.appendChild(document.createTextNode(fmtKg(o.from) + " kg"));
    jump.appendChild(h("span", { text:"→" }));
    jump.appendChild(h("strong", { text:fmtKg(o.to) + " kg" }));
    row.appendChild(jump);
    row.appendChild(h("span", { class:"odd-pct", text:(o.up ? "+" : "−") + o.pct + " %" }));
    box.appendChild(row);
  });
  return box;
}

/** Unvollständige Übungen gehen nicht still verloren: Gewicht ohne Tendenz
    wird auf Nachfrage als „Halten“ gespeichert, Tendenz ohne Gewicht als
    reine Tendenz. */
/** Speichern ohne Nachfrage: alle Übungen mit Eingabe wandern in die Einheit
    (fehlende Tendenz = Halten, fehlendes Gewicht = Gewicht vom Training davor). */
function saveDay(day){ saveConfirmed(day); }

function saveConfirmed(day){
  var date = todayISO();
  var entries = {};
  var count = 0;
  day.ex.forEach(function(e){
    var entry = saveEntry(e.id);
    if(!entry) return;
    entries[e.id] = entry;
    count++;
  });
  if(!count){
    toast("Keine Eingaben zum Speichern");
    return;
  }

  var odd = findOutliers(entries);
  if(odd.length){
    askConfirm({
      title: odd.length === 1 ? "Ungewöhnliches Gewicht" : "Ungewöhnliche Gewichte",
      lead: (odd.length === 1 ? "Ein Wert weicht" : odd.length + " Werte weichen")
          + " um mehr als " + Math.round(OUTLIER_LIMIT * 100)
          + " % vom letzten Training ab. Stimmt das?",
      node: outlierNode(odd),
      okLabel: "Trotzdem speichern",
      cancelLabel: "Nochmal prüfen"
    }).then(function(ok){ if(ok) commitDay(day, date, entries, count); });
    return;
  }
  commitDay(day, date, entries, count);
}

/* ============================================================
   8b. Training nachtragen
   Eigene Eingaben, getrennt von den Entwürfen des laufenden Trainings.
   ============================================================ */
/* dayId null = Auswahl der Trainingstage. edited: von Hand Geändertes je Übung,
   bleibt beim Datumswechsel stehen. */
var backfill = null;

function yesterdayISO(){
  var d = new Date(); d.setDate(d.getDate() - 1);
  return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
}
/** Letztes Gewicht einer Übung vor dem Datum. */
function weightBefore(exId, date){
  var hist = historyOf(exId).filter(function(x){ return x.date < date; });
  return hist.length ? hist[hist.length-1].w : null;
}
/** Feldwerte einer Übung: von Hand geändert, sonst aus dem letzten Training
    dieses Tages vor dem gewählten Datum. */
function backfillValue(exId){
  if(backfill.edited[exId]) return backfill.edited[exId];
  var last = null;
  sessions.forEach(function(s){
    if(s.dayId === backfill.dayId && s.date < backfill.date && s.entries && Object.keys(s.entries).length
      && (!last || s.date > last.date)) last = s;
  });
  var e = last && last.entries[exId];
  if(!e) return { w:"", t:"hold" };
  var w = typeof e.w === "number" ? e.w : weightBefore(exId, backfill.date);
  return { w:w == null ? "" : fmtKg(w), t:e.t || "hold" };
}

function openBackfill(){
  var dlg = document.getElementById("backfill-dialog");
  backfill = { owner:store.owner, dayId:null, date:yesterdayISO(), edited:{} };
  renderBackfill();
  if(typeof dlg.showModal === "function"){ if(!dlg.open) dlg.showModal(); } else dlg.setAttribute("open", "");
}
function closeBackfill(){
  var dlg = document.getElementById("backfill-dialog");
  if(typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open");
}
/** Zurück: aus der Liste zur Auswahl, von der Auswahl zur Startseite. */
function backfillBack(){
  if(backfill && backfill.dayId){ backfill.dayId = null; backfill.edited = {}; renderBackfill(); }
  else closeBackfill();
}
document.getElementById("backfill-dialog").addEventListener("cancel", function(e){
  e.preventDefault(); backfillBack();
});

function renderBackfill(){
  var box = document.getElementById("backfill-body");
  var day = backfill.dayId && dayById(backfill.dayId);
  var back = h("button", { class:"bf-back", type:"button", text:"‹ Zurück" });
  back.addEventListener("click", backfillBack);
  var bar = h("div", { class:"bf-bar" }, [ back ]);
  box.replaceChildren(bar);
  if(!day){
    box.appendChild(h("h2", { id:"bf-title", text:"Training nachtragen" }));
    box.appendChild(h("p", { class:"bf-sub", text:"Wähle deinen Trainingstag." }));
    var grid = h("div", { class:"day-overview-grid" });
    DAYS.forEach(function(d){
      var last = lastSessionOf(d.id);
      var tile = h("button", { type:"button", class:"day-tile", "data-backfill-day":d.id });
      var arrow = svg("svg", { class:"day-tile-arrow", viewBox:"0 0 24 24", fill:"none", stroke:"currentColor", "stroke-linecap":"round", "stroke-linejoin":"round", "aria-hidden":"true" });
      svg("path", { d:"M5 12h14m-6-6 6 6-6 6" }, arrow);
      tile.appendChild(arrow);
      tile.appendChild(h("strong", { class:"day-tile-name", text:d.name }));
      tile.appendChild(h("span", { class:"day-tile-last" }, [
        h("span", { class:"day-tile-rel", text:last ? relDay(last.date) : "Noch nie" }),
        h("span", { class:"day-tile-date", text:last ? DF_LONG.format(isoToDate(last.date)) : "–" })
      ]));
      tile.addEventListener("click", function(){ backfill.dayId = d.id; renderBackfill(); document.getElementById("backfill-dialog").scrollTop = 0; });
      grid.appendChild(tile);
    });
    box.appendChild(grid);
    return;
  }

  var exists = !!findSession(day.id, backfill.date);
  var valid = !!backfill.date && backfill.date <= todayISO();
  function saveButton(extra){
    var b = h("button", { class:"bf-save" + extra, type:"button", text:"Speichern" });
    b.disabled = exists || !valid;
    b.addEventListener("click", function(){ saveBackfill(day); });
    return b;
  }
  bar.appendChild(saveButton(""));
  box.appendChild(h("h2", { id:"bf-title", text:day.name }));
  var date = h("input", { type:"date", id:"bf-date", max:todayISO() });
  date.value = backfill.date;
  date.addEventListener("change", function(){ backfill.date = date.value; renderBackfill(); });
  box.appendChild(h("label", { class:"bf-date" }, [ h("span", { text:"Datum" }), date ]));
  if(exists) box.appendChild(h("p", { class:"bf-note", text:"An diesem Tag ist das Training schon eingetragen. Ändern kannst du es im Trainings-Log unter Fortschritt." }));
  else if(!valid) box.appendChild(h("p", { class:"bf-note", text:"Bitte ein Datum bis heute wählen." }));

  day.ex.forEach(function(e){
    if(e.empty) return;
    var v = backfillValue(e.id);
    function keep(){ return backfill.edited[e.id] || (backfill.edited[e.id] = { w:v.w, t:v.t }); }
    var inp = h("input", { type:"text", inputmode:"decimal", autocomplete:"off", "aria-label":"Gewicht " + e.n });
    inp.value = v.w;
    inp.addEventListener("input", function(){ inp.value = sanitizeInput(inp.value); keep().w = inp.value; });
    var trends = h("div", { class:"bf-trends", role:"radiogroup", "aria-label":"Tendenz " + e.n });
    TRENDS.forEach(function(t){
      var b = h("button", { type:"button", role:"radio", "data-t":t.t, "aria-label":t.label, "aria-checked":String(v.t === t.t), text:t.gly });
      b.addEventListener("click", function(){
        keep().t = t.t;
        Array.from(trends.children).forEach(function(x){ x.setAttribute("aria-checked", String(x === b)); });
      });
      trends.appendChild(b);
    });
    box.appendChild(h("div", { class:"bf-row", "data-bf":e.id }, [
      h("span", { class:"bf-name", text:e.n }),
      h("label", { class:"bf-kg" }, [ inp, h("span", { text:e.bodyweight ? "kg zusätzlich" : "kg" }) ]),
      trends
    ]));
  });
  box.appendChild(saveButton(" is-bottom"));
}

/** Speichert die Liste als Einheit des gewählten Datums. Leere Felder fehlen. */
function saveBackfill(day){
  var date = backfill.date, owner = backfill.owner, entries = {}, count = 0;
  day.ex.forEach(function(e){
    if(e.empty) return;
    var v = backfillValue(e.id), w = parseKg(v.w);
    if(w == null) return;
    entries[e.id] = { w:w, t:v.t };
    count++;
  });
  if(!count){ toast("Keine Gewichte eingetragen"); return; }

  function commit(){
    /* Inzwischen anderes Konto, anderer Plan oder schon eingetragen: nichts schreiben. */
    if(store.owner !== owner || dayById(day.id) !== day || findSession(day.id, date)){ closeBackfill(); return; }
    var session = { date:date, dayId:day.id, entries:entries };
    Sync.push(session,entries,{rows:sessions.concat(session)});
    closeBackfill();
    refreshFromData();
    renderLog();
    buzz(20);
    showSaveWindow({ date:date, kg:totalMovedKg(entries), count:count,
      total:day.ex.filter(function(e){ return !e.empty; }).length });
  }
  var odd = findOutliers(entries, function(id){ return weightBefore(id, date); });
  if(!odd.length){ commit(); return; }
  askConfirm({
    title: odd.length === 1 ? "Ungewöhnliches Gewicht" : "Ungewöhnliche Gewichte",
    lead: (odd.length === 1 ? "Ein Wert weicht" : odd.length + " Werte weichen")
        + " um mehr als " + Math.round(OUTLIER_LIMIT * 100) + " % vom Training davor ab. Stimmt das?",
    node: outlierNode(odd), okLabel:"Trotzdem speichern", cancelLabel:"Nochmal prüfen"
  }).then(function(ok){ if(ok) commit(); });
}

/** Beendet Goldrahmen und Klappen aller Karten unter root sofort. */
function resetCardMotion(root){
  if(root) root.querySelectorAll(".ex").forEach(function(c){ if(c._resetMotion) c._resetMotion(); });
}

function commitDay(day, date, entries, count){
  /* Funken zuerst: das Zurücksetzen der Karten verschiebt den Knopf. */
  var saveBtn = document.getElementById("save-" + day.id);
  if(saveBtn && window.Glitter && !reducedMotion()) Glitter.sparks(saveBtn);
  var existing = null;
  for(var i=0;i<sessions.length;i++){
    if(sessions[i].dayId === day.id && sessions[i].date === date){ existing = sessions[i]; break; }
  }
  var session;
  if(existing){
    /* Eine nachträglich gesetzte Tendenz ohne Gewicht ergänzt den schon
       gespeicherten Eintrag von heute, statt dessen Gewicht zu löschen. */
    for(var k in entries){
      var prev = existing.entries[k];
      if(entries[k].w == null && prev && prev.w != null){ entries[k].w = prev.w; if(prev.s) entries[k].s = prev.s; }
      /* Nur die Tendenz nachgereicht: Satzgewichte von heute bleiben. */
      var typed = drafts[k] && drafts[k].w && !drafts[k].auto;
      if(!typed && prev && prev.s && entries[k].w === prev.w && !entries[k].s) entries[k].s = prev.s;
      /* Ausdrücklich null: die Cloud führt Einträge zusammen und behielte sonst die alten Satzgewichte. */
      if(prev && prev.s && !entries[k].s) entries[k].s = null;

    }
    session={...existing,entries:{...existing.entries,...entries}};
  }else session={date,dayId:day.id,entries};
  const rows=existing?sessions.map(s=>s===existing?session:s):sessions.concat(session);
  const remaining={...drafts},nextUi={...ui};
  day.ex.forEach(e=>delete remaining[e.id]);
  if(ui.activeTraining?.planId===activePlanId&&ui.activeTraining.dayId===day.id)nextUi.activeTraining=null;
  try{
    Sync.push(session,entries,{rows,fields:{[K_DRAFTS]:remaining,[K_UI]:nextUi}});
  }catch(e){toast(e.message);return;}
  drafts=remaining;Object.assign(ui,nextUi);

  var view = document.querySelector('.view[data-view="' + day.id + '"]');
  if(view){
    resetCardMotion(view);
    CardFold.settleAll();
    day.ex.forEach(function(e){
      if(e.empty) return;
      var card = view.querySelector('.ex[data-ex="' + CSS.escape(e.id) + '"]');
      if(!card) return;
      var inp = card.querySelector("input");
      inp.value = "";
      inp.closest(".wfield").classList.remove("has-val", "is-sug", "is-done");
      if(card._syncSets) card._syncSets();
      delete openCards[e.id];
      card.classList.remove("is-done", "is-collapsed");
      var sum = card.querySelector(".ex-sum");
      if(sum) sum.hidden = true;
      var more = card.querySelector(".ex-more");
      if(more) more.inert = false;
      inp.placeholder = placeholderOf(e.id);
      if(inp._fitNumbers) inp._fitNumbers();
      card.querySelectorAll(".seg button").forEach(function(b){ b.setAttribute("aria-checked","false"); b.tabIndex = 0; });
      refreshHistory(e.id);
      refreshTrendHint(view, e.id);
    });
    var meta = view.querySelector(".day-meta");
    if(meta) meta.textContent = "Zuletzt " + DF_LONG.format(isoToDate(date));
  }
  updateSaveBar(day.id);
  renderProgress();
  buzz(20);
  /* Das Training ist damit beendet: zurück zur Startseite, das Fenster bleibt darüber. */
  if(ui.tab === day.id) goTo("overview");
  showSaveWindow({
    date: date, kg: totalMovedKg(entries), count: count,
    total: day.ex.filter(function(e){ return !e.empty; }).length
  });
}

/** Gesamtgewicht einer Einheit: Gewicht × Sätze × mittlere Wiederholungen, ganze kg.
    Mit Satzgewichten zählt jeder Satz mit seinem eigenen Gewicht.
    Körpergewicht (w = 0) und fehlende Gewichte zählen 0. */
function totalMovedKg(entries){
  var sum = 0;
  for(var id in entries){
    var w = entries[id] && entries[id].w, ex = POOL[id];
    if(!ex || typeof w !== "number" || !isFinite(w)) continue;
    var sets = ex.sets || 1, rmin = ex.rmin || 0, rmax = ex.rmax || rmin;
    var s = entries[id].s;
    var load = Array.isArray(s) && s.length ? s.reduce(function(a, b){ return a + b; }, 0) : w * sets;
    sum += load * (rmin + rmax) / 2;
  }
  return Math.round(sum);
}

var SAVE_DF = new Intl.DateTimeFormat("de-DE", { day:"2-digit", month:"2-digit", year:"numeric" });
var saveShowTimer = null, saveHideTimer = null;
/** Weißes Fenster oben: 350 ms nach dem Speichern, Zahl zählt von 0 hoch, 6 s oder Antippen. */
function showSaveWindow(info){
  var el = document.getElementById("save-window");
  if(!el) return;
  clearTimeout(saveShowTimer); clearTimeout(saveHideTimer);
  var reduce = reducedMotion();
  var kgText = info.kg.toLocaleString("de-DE", { maximumFractionDigits:0 });
  var line1 = "Training gespeichert · " + SAVE_DF.format(isoToDate(info.date));
  var line3 = info.count + " von " + info.total + " Übungen";
  var kgHost = h("span", { class:"save-kg", "aria-hidden":"true" });
  el.replaceChildren(
    h("span", { class:"save-sr", text: line1 + ". " + kgText + " kg bewegt. " + line3 + "." }),
    h("span", { class:"save-line1", "aria-hidden":"true", text:line1 }),
    h("span", { class:"save-big", "aria-hidden":"true" }, [ kgHost, document.createTextNode(" kg bewegt") ]),
    h("span", { class:"save-line3", "aria-hidden":"true", text:line3 })
  );
  var rolls = !!(window.customElements && customElements.get("number-flow"));
  if(!rolls || reduce) kgHost.textContent = kgText;
  else rollNumber(kgHost, 0);
  function open(){
    el.classList.add("on");
    if(rolls && !reduce) setTimeout(function(){ rollNumber(kgHost, info.kg, { duration:1200 }); }, 60);
    saveHideTimer = setTimeout(closeSaveWindow, 6000);
  }
  if(reduce) open(); else saveShowTimer = setTimeout(open, 350);
}
function closeSaveWindow(){
  clearTimeout(saveShowTimer); clearTimeout(saveHideTimer);
  var el = document.getElementById("save-window");
  if(el) el.classList.remove("on");
}
document.getElementById("save-window").addEventListener("click", closeSaveWindow);
