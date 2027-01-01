/* ============================================================
   9b. Trainings-Log — gespeicherte Einheiten nachträglich ändern
   ============================================================ */
function findSession(dayId, date){
  for(var i=0;i<sessions.length;i++){
    if(sessions[i].dayId === dayId && sessions[i].date === date) return sessions[i];
  }
  return null;
}

function afterLogChange(){
  refreshFromData();
  renderLog();
}

function deleteEntry(session, exId){
  const entries={...session.entries};
  delete entries[exId];
  if(!Object.keys(entries).length)return deleteSession(session);
  const updated={...session,entries};
  try{Sync.removeEntry(updated,exId,sessions.map(s=>s===session?updated:s));}
  catch(e){toast(e.message);return;}
  afterLogChange();
}

function deleteSession(session){
  try{Sync.removeSession(session,sessions.filter(s=>s!==session));}
  catch(e){toast(e.message);return;}
  afterLogChange();
}

function buildLogRow(session){
  var day = dayById(session.dayId);
  var det = h("details", { class:"log-item" });

  var ids = Object.keys(session.entries);
  var sum = h("summary");
  sum.appendChild(h("span", { class:"log-date", text:DF_LONG.format(isoToDate(session.date)) }));
  sum.appendChild(h("span", { class:"log-day", text:day ? day.name : session.dayId }));
  sum.appendChild(h("span", { class:"log-count", text:plural(ids.length, "Übung", "Übungen") }));
  det.appendChild(sum);

  var list = h("div", { class:"log-rows" });

  /* Reihenfolge des Trainingstags beibehalten, Unbekanntes hinten anhängen. */
  var ordered = [];
  if(day) day.ex.forEach(function(e){ if(session.entries[e.id]) ordered.push(e.id); });
  ids.forEach(function(id){ if(ordered.indexOf(id) < 0) ordered.push(id); });

  ordered.forEach(function(id){
    var entry = session.entries[id];
    var row = h("div", { class:"log-row" });
    var setsLine = h("span", { class:"log-sets" });
    function showSets(){ var t = setsText(entry); setsLine.textContent = t ? "Sätze: " + t + " kg" : ""; setsLine.hidden = !t; }
    showSets();
    row.appendChild(h("span", { class:"log-ex", text:(POOL[id] || {}).n || id }, [ setsLine ]));

    var field = h("label", { class:"log-field" });
    var inp = h("input", { type:"text", inputmode:"decimal", autocomplete:"off",
      "aria-label":"Gewicht " + ((POOL[id] || {}).n || id) + " am " + session.date });
    inp.value = entry.w != null ? fmtKg(entry.w) : "";
    inp.addEventListener("input", function(){
      inp.value = sanitizeInput(inp.value);
    });
    function commit(){
      var w = parseKg(inp.value);
      /* Leer oder unlesbar heisst nicht "kein Gewicht" — zum Entfernen gibt es das ×. */
      if(w == null){ inp.value = entry.w != null ? fmtKg(entry.w) : ""; return; }
      if(w === entry.w) return;
      /* Sätze mit demselben Gewicht wie Satz 1 ziehen mit, abweichende bleiben. */
      const previous={...entry};
      if(entry.s) entry.s = setWeights(entry.s.map(function(v){ return v === entry.w ? w : v; }), w, entry.s.length);
      entry.w = w;
      showSets();
      try{Sync.push(session,{[id]:entry});}
      catch(e){Object.assign(entry,previous);inp.value=fmtKg(entry.w);showSets();toast(e.message);return;}
      /* Bewusst ohne renderLog(): sonst würde das gerade bearbeitete Feld ersetzt. */
      refreshFromData();
    }
    inp.addEventListener("blur", commit);
    inp.addEventListener("keydown", function(e){ if(e.key === "Enter"){ e.preventDefault(); inp.blur(); } });
    field.appendChild(inp);
    field.appendChild(h("span", { class:"log-unit", text:"kg" }));
    row.appendChild(field);

    var tr = TRENDS.filter(function(t){ return t.t === entry.t; })[0];
    row.appendChild(h("span", { class:"log-trend " + (entry.t || "none"),
      text: tr ? tr.gly : "·", title: tr ? tr.label : "keine Tendenz" }));

    var del = h("button", { class:"log-del", type:"button",
      "aria-label":"Eintrag löschen: " + ((POOL[id] || {}).n || id), title:"Eintrag löschen", text:"×" });
    del.addEventListener("click", function(){ deleteEntry(session, id); });
    row.appendChild(del);

    list.appendChild(row);
  });

  var wipe = h("button", { class:"btn-line danger-ghost log-wipe", type:"button", text:"Ganze Einheit löschen" });
  wipe.addEventListener("click", function(){
    askConfirm({
      title:"Einheit löschen",
      lead:(day ? day.name : session.dayId) + " vom " + DF_LONG.format(isoToDate(session.date))
        + " mit " + plural(Object.keys(session.entries).length, "Eintrag", "Einträgen")
        + " endgültig entfernen?",
      okLabel:"Löschen", danger:true
    }).then(function(ok){ if(ok){ deleteSession(session); toast("Einheit gelöscht"); } });
  });
  list.appendChild(wipe);

  det.appendChild(list);
  return det;
}

function renderLog(){
  var box = document.getElementById("log-body");
  if(!box) return;
  var open = {};
  box.querySelectorAll("details[open]").forEach(function(d){ open[d.dataset.key] = true; });
  while(box.firstChild) box.removeChild(box.firstChild);

  if(!sessions.length){
    box.appendChild(h("p", { class:"empty-note",
      text:"Noch keine Einheit gespeichert. Gespeicherte Trainings erscheinen hier und lassen sich hier auch korrigieren." }));
    return;
  }

  var sorted = sessions.slice().sort(function(a,b){
    return a.date < b.date ? 1 : a.date > b.date ? -1 : a.dayId.localeCompare(b.dayId);
  });
  sorted.forEach(function(s){
    var row = buildLogRow(s);
    row.dataset.key = s.dayId + "_" + s.date;
    if(open[row.dataset.key]) row.open = true;
    box.appendChild(row);
  });
}
