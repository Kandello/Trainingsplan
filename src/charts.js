/* ============================================================
   9. Fortschritt — Liniendiagramm
   ============================================================ */
const SERIES_VARS = ["--s1","--s2","--s3","--s4","--s5","--s6","--s7","--s8"];

function buildProgressView(){
  var view = h("section", { class:"view", "data-view":"progress", role:"tabpanel", id:"panel-progress", "aria-labelledby":"tab-progress", tabindex:"-1" });

  view.appendChild(h("div", { class:"day-head" }, [ h("h2", { text:"Fortschritt" }) ]));

  var pick = h("div", { class:"picker" });
  pick.appendChild(h("label", { for:"metric", text:"Auswahl" }));
  var sel = h("select", { id:"metric" });

  var g1 = h("optgroup", { label:"Trainingstage" });
  DAYS.forEach(function(d){ g1.appendChild(h("option", { value:"day:"+d.id, text:d.name })); });
  sel.appendChild(g1);

  DAYS.forEach(function(d){
    var filled = d.ex.filter(function(e){ return !e.empty; });
    if(!filled.length) return;
    var g = h("optgroup", { label:"Einzelübung · " + d.name });
    filled.forEach(function(e){ g.appendChild(h("option", { value:"ex:"+e.id, text:e.n })); });
    sel.appendChild(g);
  });

  /* Getauschte Übungen bleiben abrufbar — im Tagesdiagramm stehen sie nicht,
     weil die Farbpalette auf acht Kurven ausgelegt ist. */
  var gone = replacedExercises();
  if(gone.length){
    var gr = h("optgroup", { label:"Ersetzte Übungen" });
    gone.forEach(function(e){ gr.appendChild(h("option", { value:"ex:"+e.id, text:e.n })); });
    sel.appendChild(gr);
  }

  sel.value = ui.metric && sel.querySelector('option[value="' + CSS.escape(ui.metric) + '"]') ? ui.metric : "day:total";
  sel.addEventListener("change", function(){ ui.metric = sel.value; saveUi(); renderProgress(); });
  pick.appendChild(sel);
  view.appendChild(pick);

  /* Zeitraum des Diagramms */
  var range = h("div", { class:"range-chips", role:"radiogroup", "aria-label":"Zeitraum" });
  RANGES.forEach(function(r){
    var b = h("button", { type:"button", role:"radio", class:"range-chip", text:r.label, "data-range":r.id,
      "aria-checked": (ui.range || "all") === r.id ? "true" : "false" });
    b.addEventListener("click", function(){
      ui.range = r.id; saveUi();
      range.querySelectorAll("button").forEach(function(o){ o.setAttribute("aria-checked", o === b ? "true" : "false"); });
      renderProgress();
    });
    range.appendChild(b);
  });
  view.appendChild(range);

  var card = h("div", { class:"card progress-card" });
  card.appendChild(h("div", { class:"card-head", id:"chart-head" }, [
    h("h3", { id:"chart-title", text:"" }),
    h("p",  { id:"chart-sub", text:"" })
  ]));
  var wrap = h("div", { class:"chart-wrap", id:"chart-wrap" });
  wrap.appendChild(h("div", { class:"tip", id:"tip", "aria-hidden":"true" }));
  card.appendChild(wrap);
  card.appendChild(h("div", { class:"legend", id:"legend" }));

  var det = h("details", { class:"table-view" });
  det.appendChild(h("summary", { text:"Tabelle anzeigen" }));
  det.appendChild(h("div", { class:"table-scroll", id:"table-scroll" }));
  card.appendChild(det);
  view.appendChild(card);

  var log = h("details", { class:"card log-card" });
  log.appendChild(h("summary", {}, [h("h3", { text:"Trainings-Log" })]));
  log.appendChild(h("p", { class:"log-lead", text:"Gespeicherte Einheiten — antippen zum Korrigieren oder Löschen" }));
  log.appendChild(h("div", { id:"log-body" }));
  view.appendChild(log);


  return view;
}

var hiddenSeries = {};

const RANGES = [
  { id:"3m", label:"3 M", days:92 },
  { id:"6m", label:"6 M", days:183 },
  { id:"1y", label:"1 J", days:366 },
  { id:"all", label:"Alle", days:null }
];
/** Punkte im gewählten Zeitraum (ui.range). */
function inRange(points){
  var r = RANGES.find(function(x){ return x.id === (ui.range || "all"); });
  if(!r || !r.days) return points;
  var cut = new Date(); cut.setHours(0,0,0,0); cut.setDate(cut.getDate() - r.days);
  return points.filter(function(p){ return isoToDate(p.date) >= cut; });
}

function collectSeries(){
  var metric = ui.metric || "day:total";
  var parts = metric.split(":");
  if(parts[0] === "ex"){
    var ex = POOL[parts[1]];
    if(!ex) return { title:"Fortschritt", sub:"", series:[] };
    var home = DAY_OF_EX[ex.id];
    var inPlan = home && home.ex.some(function(e){ return e.id === ex.id; });
    var bits = [];
    if(home) bits.push(home.name);
    if(ex.bodyweight) bits.push("Zusatzgewicht zum Körpergewicht");
    else if(ex.p) bits.push("Gewicht " + ex.p);
    if(!inPlan) bits.push("ersetzt");
    return {
      title: ex.n,
      sub: bits.join(" · "),
      series: [{ id:ex.id, name:ex.n, slot:0, points:inRange(historyOf(ex.id)) }]
    };
  }
  var day = DAYS.filter(function(d){ return d.id === parts[1]; })[0] || DAYS[0];
  if(!day)return {title:'Fortschritt',sub:'Erstelle zuerst deinen Trainingsplan.',series:[]};
  var filled = day.ex.filter(function(e){ return !e.empty; });
  return {
    title: day.name,
    sub: filled.length + " Übungen · Gewichtsverlauf",
    series: filled.map(function(e, i){ return { id:e.id, name:e.n, slot:i % 8, points:inRange(historyOf(e.id)) }; })
  };
}

function niceTicks(min, max, count){
  if(!(max > min)){ min = min - 1; max = max + 1; }
  var raw = (max - min) / Math.max(count, 1);
  var mag = Math.pow(10, Math.floor(Math.log10(raw)));
  var norm = raw / mag;
  var step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  var start = Math.floor(min / step) * step;
  var ticks = [];
  for(var v = start; v <= max + step * 0.5; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}

function renderProgress(){
  var wrap = document.getElementById("chart-wrap");
  if(!wrap) return;
  var data = collectSeries();

  document.getElementById("chart-title").textContent = data.title;
  var sub = data.sub;
  if(data.series.length === 1 && data.series[0].points.length){
    var pts = data.series[0].points, best = pts.reduce(function(a, b){ return b.w >= a.w ? b : a; });
    var bw = POOL[data.series[0].id] && POOL[data.series[0].id].bodyweight ? "+" : "";
    var diff = Math.round((pts[pts.length-1].w - pts[0].w) * 1000) / 1000;
    sub = "Bestwert " + bw + fmtKg(best.w) + " kg · " + DF_SHORT.format(isoToDate(best.date))
      + (pts.length > 1 ? " · " + (diff > 0 ? "+" : diff < 0 ? "−" : "±") + fmtKg(Math.abs(diff)) + " kg im Zeitraum" : "");
  }
  document.getElementById("chart-sub").textContent = sub;

  var visible = data.series.filter(function(s){ return !hiddenSeries[s.id]; });
  var withData = visible.filter(function(s){ return s.points.length > 0; });

  drawChart(wrap, withData, data.series.length);
  drawLegend(data.series);
  drawTable(data.series);
}

function drawChart(wrap, series, totalSeries){
  var old = wrap.querySelector("svg");
  if(old) old.remove();
  var note = wrap.parentNode.querySelector(".empty-note");
  if(note) note.remove();

  var W = Math.max(wrap.clientWidth || 320, 260);
  var directLabels = totalSeries <= 4 && series.length > 0;
  var padT = 18, padB = 26, padL = 46, padR = directLabels ? 54 : 14;
  var plotH = 180;
  var H = padT + plotH + padB;
  var plotW = Math.max(W - padL - padR, 60);

  var s = svg("svg", {
    width:W, height:H, viewBox:"0 0 "+W+" "+H,
    role:"img",
    "aria-label": series.length ? "Gewichtsverlauf über die Zeit" : "Gewichtsverlauf — noch keine Daten erfasst"
  });

  /* --- Domains --- */
  var allT = [], allV = [];
  series.forEach(function(sr){ sr.points.forEach(function(p){ allT.push(isoToDate(p.date).getTime()); allV.push(p.w); }); });

  var empty = allV.length === 0;
  var vMin, vMax, tMin, tMax, ticks;

  if(empty){
    ticks = [0, 25, 50, 75, 100];
    vMin = 0; vMax = 100;
    tMax = Date.now(); tMin = tMax - 30*864e5;
  } else {
    var lo = Math.min.apply(null, allV), hi = Math.max.apply(null, allV);
    var pad = (hi - lo) * 0.12 || Math.max(hi * 0.08, 1);
    ticks = niceTicks(Math.max(lo - pad, 0), hi + pad, 4);
    vMin = ticks[0]; vMax = ticks[ticks.length-1];
    tMin = Math.min.apply(null, allT); tMax = Math.max.apply(null, allT);
    if(tMin === tMax){ tMin -= 3*864e5; tMax += 3*864e5; }
  }

  function X(t){ return padL + (tMax === tMin ? plotW/2 : (t - tMin) / (tMax - tMin) * plotW); }
  function Y(v){ return padT + plotH - (vMax === vMin ? plotH/2 : (v - vMin) / (vMax - vMin) * plotH); }

  /* --- Gitternetz + Y-Achse --- */
  ticks.forEach(function(v){
    var y = Y(v);
    svg("line", { x1:padL, y1:y.toFixed(1), x2:padL+plotW, y2:y.toFixed(1), stroke:"var(--grid)", "stroke-width":"1" }, s);
    var tx = svg("text", { x:padL-8, y:(y+4).toFixed(1), "text-anchor":"end", fill:"var(--muted)", "font-size":"10.5", "font-family":"system-ui,-apple-system,'Segoe UI',sans-serif", "font-variant-numeric":"tabular-nums" }, s);
    tx.textContent = fmtKg(v);
  });
  svg("line", { x1:padL, y1:padT, x2:padL, y2:padT+plotH, stroke:"var(--axis)", "stroke-width":"1" }, s);
  svg("line", { x1:padL, y1:padT+plotH, x2:padL+plotW, y2:padT+plotH, stroke:"var(--axis)", "stroke-width":"1" }, s);

  var yl = svg("text", { x:padL-8, y:padT-10, "text-anchor":"end", fill:"var(--muted)", "font-size":"10", "font-family":"system-ui,-apple-system,'Segoe UI',sans-serif" }, s);
  yl.textContent = "kg";

  /* --- Leerzustand: langgezogener Strich durch den Nullpunkt --- */
  if(empty){
    var y0 = Y(0);
    svg("line", { x1:padL, y1:y0, x2:padL+plotW, y2:y0, stroke:"var(--muted)", "stroke-width":"2", "stroke-linecap":"round", opacity:"0.55" }, s);
    svg("circle", { cx:padL, cy:y0, r:"4", fill:"var(--muted)", stroke:"var(--surface-1)", "stroke-width":"2" }, s);
    var xt0 = svg("text", { x:padL, y:padT+plotH+18, "text-anchor":"start", fill:"var(--muted)", "font-size":"10.5", "font-family":"system-ui,-apple-system,'Segoe UI',sans-serif" }, s);
    xt0.textContent = "Zeit";
    wrap.insertBefore(s, wrap.firstChild);
    var p = h("p", { class:"empty-note", text:"Noch keine gespeicherten Einheiten — der Verlauf startet mit der ersten gespeicherten Einheit." });
    wrap.parentNode.insertBefore(p, wrap.nextSibling);
    return;
  }

  /* --- X-Achse (Zeit) --- */
  var uniq = Array.from(new Set(allT)).sort(function(a,b){ return a-b; });
  var maxLabels = Math.max(2, Math.min(4, Math.floor(plotW / 62)));
  var labelTs = uniq.length <= maxLabels ? uniq : (function(){
    var out = [];
    for(var i=0;i<maxLabels;i++) out.push(uniq[Math.round(i * (uniq.length-1) / (maxLabels-1))]);
    return Array.from(new Set(out));
  })();
  labelTs.forEach(function(t, i){
    var x = X(t);
    var anchor = i === 0 ? "start" : (i === labelTs.length-1 ? "end" : "middle");
    var tx = svg("text", { x:x.toFixed(1), y:padT+plotH+18, "text-anchor":anchor, fill:"var(--muted)", "font-size":"10.5", "font-family":"system-ui,-apple-system,'Segoe UI',sans-serif", "font-variant-numeric":"tabular-nums" }, s);
    tx.textContent = DF_SHORT.format(new Date(t));
  });

  /* --- Linien --- */
  series.forEach(function(sr){
    var col = "var(" + SERIES_VARS[sr.slot] + ")";
    var pts = sr.points.map(function(p){ return { x:X(isoToDate(p.date).getTime()), y:Y(p.w), w:p.w }; });
    if(pts.length > 1){
      var d = pts.map(function(p, i){ return (i ? "L" : "M") + p.x.toFixed(1) + " " + p.y.toFixed(1); }).join(" ");
      svg("path", { d:d, fill:"none", stroke:col, "stroke-width":"2", "stroke-linecap":"round", "stroke-linejoin":"round" }, s);
    }
    pts.forEach(function(p, i){
      var isLast = i === pts.length-1;
      svg("circle", {
        cx:p.x.toFixed(1), cy:p.y.toFixed(1), r: isLast ? "4.5" : (pts.length > 12 ? "0" : "3.5"),
        fill:col, stroke:"var(--surface-1)", "stroke-width":"2"
      }, s);
    });
    if(series.length === 1 && pts.length > 1){
      var bi = 0;
      pts.forEach(function(p, i){ if(p.w >= pts[bi].w) bi = i; });
      svg("circle", { class:"best-ring", cx:pts[bi].x.toFixed(1), cy:pts[bi].y.toFixed(1), r:"8", fill:"none", stroke:col, "stroke-width":"1.5", opacity:"0.6" }, s);
    }
    if(directLabels && pts.length){
      var lastP = pts[pts.length-1];
      var lab = svg("text", {
        x:(lastP.x + 8).toFixed(1), y:(lastP.y + 4).toFixed(1),
        fill:"var(--text-1)", "font-size":"11.5", "font-weight":"650",
        "font-family":"system-ui,-apple-system,'Segoe UI',sans-serif", "font-variant-numeric":"tabular-nums"
      }, s);
      lab.textContent = fmtKg(lastP.w);
    }
  });

  /* --- Crosshair + Tooltip --- */
  var cross = svg("line", { x1:0, y1:padT, x2:0, y2:padT+plotH, stroke:"var(--axis)", "stroke-width":"1", opacity:"0" }, s);
  var hit = svg("rect", { x:padL, y:padT, width:plotW, height:plotH, fill:"transparent", tabindex:"0", role:"application", "aria-label":"Diagramm erkunden — mit Pfeiltasten durch die Termine navigieren" }, s);

  var tip = document.getElementById("tip");
  var focusIdx = uniq.length - 1;

  function show(idx){
    idx = Math.max(0, Math.min(uniq.length-1, idx));
    focusIdx = idx;
    var t = uniq[idx];
    var x = X(t);
    cross.setAttribute("x1", x.toFixed(1));
    cross.setAttribute("x2", x.toFixed(1));
    cross.setAttribute("opacity", "1");

    while(tip.firstChild) tip.removeChild(tip.firstChild);
    var head = h("div", { class:"tip-date" });
    head.textContent = DF_LONG.format(new Date(t));
    tip.appendChild(head);

    var rows = 0;
    series.forEach(function(sr){
      var hitPt = sr.points.filter(function(p){ return isoToDate(p.date).getTime() === t; })[0];
      if(!hitPt) return;
      rows++;
      var row = h("div", { class:"tip-row" });
      var key = h("span", { class:"tip-key" });
      key.style.background = "var(" + SERIES_VARS[sr.slot] + ")";
      row.appendChild(key);
      var val = h("span", { class:"tip-val" });
      val.textContent = fmtKg(hitPt.w) + " kg";
      row.appendChild(val);
      var nm = h("span", { class:"tip-name" });
      nm.textContent = sr.name;
      row.appendChild(nm);
      tip.appendChild(row);
    });
    if(!rows){
      var none = h("div", { class:"tip-name" });
      none.textContent = "Keine Werte";
      tip.appendChild(none);
    }

    tip.classList.add("on");
    tip.setAttribute("aria-hidden", "false");
    var tw = tip.offsetWidth || 130;
    var left = Math.max(tw/2 + 2, Math.min(W - tw/2 - 2, x));
    tip.style.left = left + "px";
    tip.style.top  = (padT - 8) + "px";
  }
  function hide(){
    cross.setAttribute("opacity", "0");
    tip.classList.remove("on");
    tip.setAttribute("aria-hidden", "true");
  }
  function nearest(clientX){
    var box = s.getBoundingClientRect();
    var scale = W / box.width;
    var px = (clientX - box.left) * scale;
    var best = 0, bestD = Infinity;
    uniq.forEach(function(t, i){ var d = Math.abs(X(t) - px); if(d < bestD){ bestD = d; best = i; } });
    return best;
  }

  hit.addEventListener("pointermove", function(e){ show(nearest(e.clientX)); });
  hit.addEventListener("pointerdown", function(e){ show(nearest(e.clientX)); });
  hit.addEventListener("pointerleave", hide);
  hit.addEventListener("pointercancel", hide);
  hit.addEventListener("focus", function(){ show(focusIdx); });
  hit.addEventListener("blur", hide);
  hit.addEventListener("keydown", function(e){
    if(e.key === "ArrowLeft"){ e.preventDefault(); show(focusIdx - 1); }
    else if(e.key === "ArrowRight"){ e.preventDefault(); show(focusIdx + 1); }
    else if(e.key === "Escape"){ hide(); }
  });

  wrap.insertBefore(s, wrap.firstChild);
}

function drawLegend(allSeries){
  var box = document.getElementById("legend");
  while(box.firstChild) box.removeChild(box.firstChild);
  if(allSeries.length < 2) return;

  allSeries.forEach(function(sr){
    var on = !hiddenSeries[sr.id];
    var b = h("button", { type:"button", "aria-pressed": on ? "true" : "false" });
    b.style.setProperty('--series-color', "var(" + SERIES_VARS[sr.slot] + ")");
    var nm = document.createElement("span");
    nm.textContent = sr.name;
    b.appendChild(nm);
    b.addEventListener("click", function(){
      if(hiddenSeries[sr.id]) delete hiddenSeries[sr.id]; else hiddenSeries[sr.id] = true;
      renderProgress();
    });
    box.appendChild(b);
  });
}

function drawTable(allSeries){
  var box = document.getElementById("table-scroll");
  while(box.firstChild) box.removeChild(box.firstChild);

  var dates = [];
  allSeries.forEach(function(sr){ sr.points.forEach(function(p){ if(dates.indexOf(p.date) < 0) dates.push(p.date); }); });
  dates.sort();

  if(!dates.length){
    box.appendChild(h("p", { class:"empty-note", text:"Noch keine Werte gespeichert." }));
    return;
  }

  var table = document.createElement("table");
  var thead = document.createElement("thead");
  var hr = document.createElement("tr");
  hr.appendChild(h("th", { scope:"col", text:"Datum" }));
  allSeries.forEach(function(sr){
    var th = h("th", { scope:"col" });
    th.textContent = sr.name;
    hr.appendChild(th);
  });
  thead.appendChild(hr);
  table.appendChild(thead);

  var tbody = document.createElement("tbody");
  dates.forEach(function(dt){
    var tr = document.createElement("tr");
    var th = h("th", { scope:"row" });
    th.textContent = DF_LONG.format(isoToDate(dt));
    tr.appendChild(th);
    allSeries.forEach(function(sr){
      var p = sr.points.filter(function(x){ return x.date === dt; })[0];
      var td = document.createElement("td");
      if(p){ td.textContent = fmtKg(p.w) + " kg"; }
      else { td.textContent = "—"; td.className = "na"; }
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  box.appendChild(table);
}
