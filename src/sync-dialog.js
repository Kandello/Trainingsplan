const SYNC_CHIP = {
  assignment:  { dot:"pending", label:"Zuordnen" },
  unconfigured: { dot:"",        label:"Sync aus" },
  loading:      { dot:"pending", label:"Lädt …" },
  "signed-out": { dot:"pending", label:"Anmelden" },
  syncing:      { dot:"pending", label:"Sync …" },
  pending:      { dot:"pending", label:"Wartet" },
  ready:        { dot:"ok",      label:"Sync" },
  error:        { dot:"err",     label:"Sync-Fehler" }
};

function renderChip(){
  var meta = SYNC_CHIP[Sync.state.status] || SYNC_CHIP.unconfigured;
  document.getElementById("sync-dot").className = "sync-dot " + meta.dot;
  var md = document.getElementById("menu-dot");
  if(md) md.className = "sync-dot " + meta.dot;
  var mb = document.getElementById("menu-btn");
  if(mb) mb.setAttribute("aria-label", "Menü: Pläne, Farben, Sync (" + meta.label + ") und Daten");
  document.getElementById("sync-label").textContent = "Sync";
  document.getElementById("sync-chip").setAttribute("aria-label", "Geräte-Sync: " + meta.label);
  document.getElementById("sync-chip").title = meta.label;
}

function renderDialog(){
  var body = document.getElementById("sync-dlg-body");
  var lead = document.getElementById("sync-dlg-lead");
  while(body.firstChild) body.removeChild(body.firstChild);

  var s = Sync.state;

  if(s.error){
    body.appendChild(h("p", { class:"dlg-err", text:s.error }));
  }

  if(s.status === "unconfigured"){
    lead.textContent="Geräte-Sync ist derzeit nicht konfiguriert. Dein Training bleibt auf diesem Gerät.";
    return;
  }

  if(s.status === "loading"){
    lead.textContent = "Verbindung wird aufgebaut …";
    return;
  }

  if(s.status === "signed-out"){
    lead.textContent = "Du nutzt den lokalen Gastbereich. Mit Google anmelden, um deinen eigenen Kontobereich zu öffnen. Gastdaten werden nicht automatisch übernommen." + (store.hasLegacy() ? " Deine bisherigen lokalen Daten sind separat gesichert und können nach der Anmeldung zugeordnet werden." : "");
    var bIn = h("button", { class:"btn-line primary", type:"button", text:"Mit Google anmelden" });
    bIn.addEventListener("click", function(){ Sync.signIn(); });
    body.appendChild(bIn);
    var bBackup=h('button',{class:'btn-line',type:'button',text:'Datensicherung herunterladen'});
    bBackup.addEventListener('click',exportData);body.appendChild(bBackup);
    var bReset = h("button", { class:"btn-line", type:"button", text:"Konfiguration zurücksetzen" });
    bReset.addEventListener("click", function(){ Sync.clearConfig(); });
    body.appendChild(bReset);
    return;
  }

  if(s.status === 'assignment'){
    lead.textContent='Vorhandene lokale Daten sind separat gesichert. Bitte bestätige einmalig, ob sie zum angemeldeten Konto gehören: '+(s.email||'deinem Konto')+'. Bis dahin werden sie nicht hochgeladen.';
    var take=h('button',{class:'btn-line primary',type:'button',text:'Vorhandene Daten diesem Konto zuordnen'});
    take.addEventListener('click',function(){Sync.assignLegacy(true);});body.appendChild(take);
    var fresh=h('button',{class:'btn-line',type:'button',text:'Ohne Übernahme starten'});
    fresh.addEventListener('click',function(){Sync.assignLegacy(false);});body.appendChild(fresh);
    var out=h('button',{class:'btn-line',type:'button',text:'Abmelden'});out.addEventListener('click',function(){Sync.signOut();});body.appendChild(out);return;
  }

  if(s.status === "error"){
    var reset = h("button",{class:"btn-line",type:"button",text:"Konfiguration zurücksetzen"});
    reset.addEventListener("click",function(){Sync.clearConfig();}); body.appendChild(reset);
  }

  lead.textContent = s.status === "ready"
    ? "Alle gespeicherten Einheiten werden mit deinem Konto abgeglichen."
    : s.status === "pending"
      ? "Änderungen sind lokal gesichert und werden übertragen, sobald wieder Netz da ist."
      : "Wird abgeglichen …";

  var dl = document.createElement("dl");
  [["Konto", s.email || "—"], ["Firebase-Projekt", s.project || "—"], ["Lokal", String(sessions.length)], ["In der Cloud", s.serverCount == null ? "Noch nicht bestätigt" : String(s.serverCount)],
   ["Status", (SYNC_CHIP[s.status] || {}).label || "—"]].forEach(function(pair){
    var row = h("div", { class:"dlg-row" });
    row.appendChild(h("dt", { text:pair[0] }));
    row.appendChild(h("dd", { text:pair[1] }));
    dl.appendChild(row);
  });
  body.appendChild(dl);

  var retry = h('button',{class:'btn-line',type:'button',text:'Erneut abgleichen'});
  retry.addEventListener('click',function(){Sync.retry();}); body.appendChild(retry);
  var backup = h('button',{class:'btn-line',type:'button',text:'Datensicherung herunterladen'});
  backup.addEventListener('click',exportData);body.appendChild(backup);
  if(store.owner!=='guest' && store.hasGuest()){
    var guest=h('button',{class:'btn-line',type:'button',text:'Gastdaten ausdrücklich übernehmen'});
    guest.addEventListener('click',function(){Sync.importGuest();});body.appendChild(guest);
  }
  if(store.owner!=='guest' && store.hasLegacy()){
    var old=h('button',{class:'btn-line',type:'button',text:'Vorhandene lokale Daten zuordnen'});
    old.addEventListener('click',function(){Sync.state.status='assignment';renderDialog();});body.appendChild(old);
  }
  var bOut = h("button", { class:"btn-line", type:"button", text:"Abmelden" });
  bOut.addEventListener("click", function(){ Sync.signOut(); });
  body.appendChild(bOut);
  if(!['guest','legacy'].includes(store.owner)){
    const forget=h('button',{class:'btn-line',type:'button',text:'Lokales Profil entfernen'});
    forget.addEventListener('click',()=>Sync.forgetProfile());
    body.appendChild(forget);
  }
}

function wireSyncUi(){
  var dlg = document.getElementById("sync-dialog");
  document.getElementById("sync-chip").addEventListener("click", function(){
    renderDialog();
    if(typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open","");
  });
  document.getElementById("sync-close").addEventListener("click", function(){
    if(typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open");
  });
  window.addEventListener("online", function(){
    if(Sync.configured()) Sync.retry();
  });
}
