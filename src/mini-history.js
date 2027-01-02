/* ============================================================
   6. Miniverlauf (letzte 3 Trainingsgewichte)
   ============================================================ */
/** Verlauf der letzten Trainings mit Datum und Gewicht, direkt unter dem Namen.
    Passt nicht alles in eine Zeile, fallen die ältesten Einträge weg (mind. 1). */
function buildHistory(exId){
  var wrap = h("div", { class:"hist" });
  var hist = historyOf(exId).slice(-6);
  var isBW = !!(POOL[exId] && POOL[exId].bodyweight);

  if(!hist.length){
    /* Ohne Verlauf bleibt die Zeile weg – weniger Text, kürzere Karte. */
    wrap.classList.add("is-empty");
    wrap.appendChild(h("span", { class:"hist-empty", text:"Noch kein Training erfasst" }));
    return wrap;
  }

  var W = 40, H = 16, PAD = 3;
  var sp = svg("svg", { class:"spark", width:W, height:H, viewBox:"0 0 "+W+" "+H,
    "aria-hidden":"true", focusable:"false" });
  var vals = hist.map(function(p){ return p.w; });
  var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
  var span = hi - lo || 1;
  var xs = hist.map(function(_, i){ return hist.length === 1 ? W/2 : PAD + i * ((W - PAD*2) / (hist.length - 1)); });
  var ys = vals.map(function(v){ return H - PAD - ((v - lo) / span) * (H - PAD*2); });
  if(hist.length > 1){
    var d = xs.map(function(x, i){ return (i ? "L" : "M") + x.toFixed(1) + " " + ys[i].toFixed(1); }).join(" ");
    svg("path", { d:d, fill:"none", stroke:"var(--muted)", "stroke-width":"2",
      "stroke-linecap":"round", "stroke-linejoin":"round" }, sp);
  }
  svg("circle", { cx:xs[xs.length-1].toFixed(1), cy:ys[ys.length-1].toFixed(1), r:"2.5",
    fill:"var(--s1)", stroke:"var(--surface-1)", "stroke-width":"2" }, sp);
  wrap.appendChild(sp);

  var valsBox = h("span", { class:"hist-vals" });
  hist.forEach(function(p, i){
    var val = (isBW ? "+" : "") + fmtKg(p.w);
    var item = h("button", { type:"button", class:"hitem" + (i === hist.length-1 ? " hitem-last" : "") });
    item.appendChild(h("span", { class:"hdate", text:DF_TINY.format(isoToDate(p.date)) }));
    item.appendChild(h("span", { class:"hkg",
      text:val }));
    item.title = DF_LONG.format(isoToDate(p.date)) + ": " + val + " kg";
    item.setAttribute("aria-label", item.title + " – übernehmen");
    offerWeight(item, p.w);
    valsBox.appendChild(item);
  });
  wrap.appendChild(valsBox);

  if(hist.length > 1){
    var diff = Math.round((hist[hist.length-1].w - hist[hist.length-2].w) * 1000) / 1000;
    var dir  = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
    var gly  = diff > 0 ? "\u25B2" : diff < 0 ? "\u25BC" : "\u25CF";
    var badge = h("span", { class:"delta " + dir });
    badge.appendChild(h("span", { class:"gly", text:gly }));
    badge.appendChild(document.createTextNode(diff > 0 ? "+" + fmtKg(diff) : diff < 0 ? fmtKg(diff) : "\u00B10"));
    badge.title = "Veränderung zum vorletzten Training";
    wrap.appendChild(badge);
  }

  fitHistory(wrap);
  return wrap;
}

/** Antippen trägt kg ein: in das Satzfeld mit dem Cursor, sonst in das Feld des
    aktuellen Satzes (immer das letzte). Abgeschlossene Sätze bleiben unverändert,
    solange der Cursor nicht darin steht. */
function offerWeight(btn, kg){
  /* Das Feld mit dem Cursor behält ihn beim Antippen. */
  btn.addEventListener("mousedown", function(e){ e.preventDefault(); });
  btn.addEventListener("click", function(){
    var card = btn.closest(".ex");
    if(!card) return;
    var inputs = Array.from(card.querySelectorAll(".wfield input")), inp = inputs[inputs.length - 1];
    if(inputs.indexOf(document.activeElement) >= 0){
      inp = document.activeElement;
      /* Wie beim Tippen: Verlassen des Feldes bestätigt. Von selbst meldet der Browser das hier nicht. */
      if(!inp._offered) inp.addEventListener("blur", function(){ inp._offered = false; inp.dispatchEvent(new Event("change", { bubbles:true })); }, { once:true });
      inp._offered = true;
    } else if(!inp || inp.closest(".wfield").classList.contains("is-done")) return;
    inp.value = fmtKg(kg);
    inp.dispatchEvent(new Event("input", { bubbles:true }));
  });
}

/** Kürzt den Verlauf, bis er in eine Zeile passt: erst ältere Einträge, dann die Kurve. */
function fitHistory(wrap){
  requestAnimationFrame(function(){
    if(!wrap.isConnected) return;
    var box = wrap.querySelector(".hist-vals");
    if(!box) return;
    var guard = 0;
    while(wrap.scrollWidth > wrap.clientWidth + 1 && guard++ < 4){
      var sp2 = wrap.querySelector(".spark");
      if(sp2) sp2.remove();
      else if(box.children.length > 1) box.removeChild(box.firstChild);
      else break;
    }
    box.querySelectorAll(".hitem").forEach(function(it){
      var kg = it.querySelector(".hkg"), cs = getComputedStyle(it);
      fitNumber(kg, kg.textContent, it.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2);
    });
  });
}

function refreshHistory(exId){
  var card = document.querySelector('.ex[data-ex="' + CSS.escape(exId) + '"]');
  if(!card) return;
  var old = card.querySelector(".hist");
  if(old) old.replaceWith(buildHistory(exId));
}

/* Zahlen werden nie abgeschnitten: Textbreite messen, Schrift an den Platz anpassen. */
var measureCtx = null;
function numberWidth(el, text, px){
  if(!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
  var cs = getComputedStyle(el);
  measureCtx.font = "700 " + px + "px " + cs.fontFamily;
  /* 0 statt der echten Ziffern: alle Ziffern sind gleich breit gesetzt. */
  return measureCtx.measureText(String(text).replace(/[0-9]/g, "0")).width + 1;
}
/** Verkleinert die Schrift nur so weit, dass text in room Pixel passt. */
function fitNumber(el, text, room){
  el.style.removeProperty("font-size");
  if(!text || room <= 0) return;
  var base = parseFloat(getComputedStyle(el).fontSize), need = numberWidth(el, text, base);
  if(need > room) el.style.fontSize = Math.floor(base * room / need * 4) / 4 + "px";
}
/* Ändert sich die Breite eines Feldes (Drehen, Aufklappen, neue Kästchen), neu einpassen. */
var numberFitter = window.ResizeObserver ? new ResizeObserver(function(list){
  var done = [];
  list.forEach(function(en){ var f = en.target._fitNumbers; if(f && done.indexOf(f) < 0){ done.push(f); f(); } });
}) : null;
