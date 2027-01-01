/* ============================================================
   7. Übungskarte
   ============================================================ */
/** Noch nicht ausgefüllter Slot eines selbst angelegten Trainingsplans:
    nur die Positionsziffer und ein grosses Plus, das den Ausfüll-Dialog
    öffnet. Kein Tausch-Button, kein Zug-Anfasser — beides ergibt für eine
    Übung ohne Namen keinen Sinn. */
function buildEmptyExerciseSlot(ex, idx){
  var card = h("article", { class:"ex ex-empty", "data-ex":ex.id });
  var idxDot = h("span", { class:"idx-dot", text:String(idx+1) });
  card.appendChild(h("div", { class:"ex-head" }, [ h("span", { class:"ex-idx" }, [ idxDot ]) ]));

  var addBtn = h("button", { class:"ex-empty-add", type:"button",
    "aria-label":"Übung " + (idx+1) + " hinzufügen" });
  var pi = svg("svg", { viewBox:"0 0 24 24", fill:"none", stroke:"currentColor",
    "stroke-width":"2.4", "stroke-linecap":"round", "aria-hidden":"true" });
  svg("path", { d:"M12 5v14M5 12h14" }, pi);
  addBtn.appendChild(pi);
  addBtn.addEventListener("click", function(){ openFillSlot(ex.id); });
  card.appendChild(addBtn);

  return card;
}

/* ============================================================
   Auf- und Zuklappen der Übungskarten (Verfahren aus der Probe)
   ------------------------------------------------------------
   Das Layout wird nur am Anfang bzw. Ende umgestellt. Dazwischen
   wird die Karte von unten beschnitten, alles darunter rückt per
   Verschiebung nach, der Inhalt blendet aus bzw. ein und die
   Kopf-Elemente gleiten an ihren neuen Platz.
   ============================================================ */
var EASE_GLIDE = "cubic-bezier(.32,.72,0,1)";
var EASE_SOFT = "cubic-bezier(.65,0,.35,1)";
var CardFold = (function(){
  var running = [];
  function clip(px){ return "inset(-40px 0 " + px + "px 0 round 16px)"; }
  /* Lage der Kopf-Elemente relativ zur Karte (unabhängig vom Scrollen). */
  function headSpots(card){
    var m = new Map(), cr = card.getBoundingClientRect();
    card.querySelectorAll(".ex-head > *").forEach(function(el){
      var r = el.getBoundingClientRect();
      if(r.width || r.height) m.set(el, { x:r.left - cr.left, y:r.top - cr.top, display:getComputedStyle(el).display });
    });
    return m;
  }
  /* Alles, was unter der Karte liegt: die Karten darunter und was der Liste folgt. */
  function below(card){
    var out = [], el;
    for(el = card.nextElementSibling; el; el = el.nextElementSibling) out.push(el);
    if(card.parentNode) for(el = card.parentNode.nextElementSibling; el; el = el.nextElementSibling) out.push(el);
    return out;
  }
  function settleAll(){ running.slice().forEach(function(r){ r.settle(); }); }
  /* done: nach dem Ende; between: stellt den Kopf auf den Zielzustand um,
     zwischen den beiden Messungen (z. B. Gewichts-Pill ein- oder ausblenden). */
  function run(card, collapse, ms, easing, done, between){
    settleAll();
    var inner = card.querySelector(".ex-more-in"), more = card.querySelector(".ex-more");
    var opts = { duration:ms, easing:easing, fill:"forwards" };
    var anims = [], pinned = [];
    function fade(el, show, part, ease){
      anims.push(el.animate(show ? [{ opacity:0 }, { opacity:1 }] : [{ opacity:1 }, { opacity:0 }],
        { duration:ms * part, easing:ease || "ease", fill:"forwards" }));
    }

    var name = card.querySelector(".ex-name");
    var h0 = card.offsetHeight, s0 = headSpots(card), n0 = name && name.getBoundingClientRect();
    if(between) between();
    card.classList.toggle("is-collapsed", collapse);
    var h1 = card.offsetHeight, s1 = headSpots(card), n1 = name && name.getBoundingClientRect();
    var d = Math.abs(h1 - h0);
    if(collapse) card.classList.remove("is-collapsed"); /* nur zum Messen umgeschaltet */
    /* Zuklappen: Der Name wird gleich einzeilig mit „…“ in der Breite von
       zugeklappt. Höhe und Platz im Kopf bleiben, damit nichts springt. */
    var named = collapse && name && n0 && n1 && n0.width > 0;
    if(named){
      card.classList.add("is-folding");
      name.style.minHeight = n0.height + "px";
      name.style.maxWidth = n1.width + "px";
      name.style.marginRight = (n0.width - n1.width) + "px";
    }

    /* Kopf-Elemente: offen = Lage A, zu = Lage B. */
    var open = collapse ? s0 : s1, shut = collapse ? s1 : s0;
    open.forEach(function(a, el){
      var b = shut.get(el);
      if(b){
        var dx = b.x - a.x, dy = b.y - a.y;
        if(!dx && !dy) return;
        var moved = "translate(" + dx + "px, " + dy + "px)";
        anims.push(el.animate(collapse ? [{ transform:"none" }, { transform:moved }] : [{ transform:moved }, { transform:"none" }], opts));
      } else {
        /* Nur offen sichtbar (Pausenuhr, Info): aus- bzw. einblenden. */
        fade(el, !collapse, 0.5);
      }
    });
    /* Nur zugeklappt sichtbar (Wiederholungen im Kopf): stehen während der
       Bewegung schon bzw. noch an ihrem Platz und blenden ein bzw. aus. */
    shut.forEach(function(b, el){
      if(open.has(el)) return;
      var s = el.style;
      s.position = "absolute"; s.margin = "0"; s.display = b.display;
      s.left = (b.x - card.clientLeft) + "px"; s.top = (b.y - card.clientTop) + "px";
      pinned.push(el);
      fade(el, collapse, 0.5);
    });

    if(!collapse){
      if(more) more.inert = false;
      anims.unshift(card.animate([{ clipPath:clip(d) }, { clipPath:clip(0) }], opts));
      below(card).forEach(function(el){ anims.push(el.animate([{ transform:"translateY(" + (-d) + "px)" }, { transform:"none" }], opts)); });
      if(inner) anims.push(inner.animate([{ opacity:0, transform:"translateY(-10px)" }, { opacity:1, transform:"none" }], { duration:ms * 0.9, easing:easing, fill:"forwards" }));
    } else {
      if(more) more.inert = true;
      anims.unshift(card.animate([{ clipPath:clip(0) }, { clipPath:clip(d) }], opts));
      below(card).forEach(function(el){ anims.push(el.animate([{ transform:"none" }, { transform:"translateY(" + (-d) + "px)" }], opts)); });
      /* Inhalt bleibt länger sichtbar und blendet gleichmäßig aus. */
      if(inner) anims.push(inner.animate([{ opacity:1, transform:"none" }, { opacity:0, transform:"translateY(-6px)" }], { duration:ms * 0.8, easing:"cubic-bezier(.4,0,.6,1)", fill:"forwards" }));
    }

    var r = {
      collapse: collapse,
      live: true,
      /* Sofort in den Endzustand: Klasse setzen, alle Bewegungen und Hilfsstile weg. */
      settle: function(){
        if(!r.live) return;
        r.live = false;
        var i = running.indexOf(r);
        if(i >= 0) running.splice(i, 1);
        if(collapse) card.classList.add("is-collapsed");
        anims.forEach(function(a){ a.cancel(); });
        function unstyle(el, props){ props.forEach(function(p){ el.style.removeProperty(p); }); if(!el.getAttribute("style")) el.removeAttribute("style"); }
        pinned.forEach(function(el){ unstyle(el, ["position", "margin", "display", "left", "top"]); });
        if(named){ card.classList.remove("is-folding"); unstyle(name, ["min-height", "max-width", "margin-right"]); }
        if(done) done();
      }
    };
    running.push(r);
    anims[0].onfinish = function(){ r.settle(); };
    return r;
  }
  /* Vorwärmen: beide Zustände einmal berechnen und dieselben Bewegungsarten
     unsichtbar abspielen, damit das erste echte Antippen nicht stockt.
     Nur auf sichtbaren Seiten sinnvoll. */
  function warmUp(list){
    if(!list || !list.isConnected || !list.offsetParent) return false;
    /* Läuft schon ein echtes Klappen, ist Vorwärmen überflüssig und würde stören. */
    if(!Element.prototype.animate || reducedMotion() || running.length) return true;
    var cards = list.querySelectorAll(".ex");
    cards.forEach(function(c){
      var was = c.classList.contains("is-collapsed");
      c.classList.toggle("is-collapsed", !was); void c.offsetHeight; c.classList.toggle("is-collapsed", was);
    });
    void list.offsetHeight;
    var o = { duration:120, easing:"linear" };
    cards.forEach(function(c){
      c.animate([{ clipPath:clip(0) }, { clipPath:clip(0.5) }], o);
      c.animate([{ transform:"translateY(0)" }, { transform:"translateY(.01px)" }], o);
      var inner = c.querySelector(".ex-more-in");
      if(inner) inner.animate([{ opacity:1 }, { opacity:0.999 }], o);
      c.querySelectorAll(".ex-head > *").forEach(function(el){ el.animate([{ transform:"none" }, { transform:"translate(.01px,0)" }], o); });
    });
    return true;
  }
  return { run:run, settleAll:settleAll, warmUp:warmUp };
})();

/* Lange Übungsnamen: Schrift pro Karte bis NAME_MIN_PX verkleinern, darunter „…“ (fitName).
   Beobachtet wird .ex-more: gleich breit wie der Kopf, die Höhe hängt nicht vom
   Namen ab (kein Beobachter-Kreislauf). Meldet sich beim ersten Sichtbarwerden
   und bei jeder Breitenänderung. Ohne ResizeObserver (jsdom) nichts. */
var NAME_MIN_PX = 13;
var nameFitter = window.ResizeObserver ? new ResizeObserver(function(entries){
  entries.forEach(function(en){
    var el = en.target;
    if(!el.isConnected){ nameFitter.unobserve(el); return; }
    if(el._fitName) el._fitName();
  });
}) : null;

function buildExercise(ex, idx){
  if(ex.empty) return buildEmptyExerciseSlot(ex, idx);
  var d = drafts[ex.id] || {};
  var card = h("article", { class:"ex", "data-ex":ex.id });

  var swapBtn = h("button", { class:"ex-swap", type:"button",
    "aria-label":"Übung tauschen — " + ex.n, title:"Übung tauschen" });
  var si = svg("svg", { viewBox:"0 0 24 24", fill:"none", stroke:"currentColor",
    "stroke-width":"2", "stroke-linecap":"round", "stroke-linejoin":"round", "aria-hidden":"true" });
  svg("path", { d:"M16 3l4 4-4 4" }, si);
  svg("path", { d:"M20 7H6a2 2 0 0 0-2 2v2" }, si);
  svg("path", { d:"M8 21l-4-4 4-4" }, si);
  svg("path", { d:"M4 17h14a2 2 0 0 0 2-2v-2" }, si);
  swapBtn.appendChild(si);
  swapBtn.addEventListener("click", function(){ openSwap(DAY_OF_EX[ex.id].id, ex.id); });

  /* Positionsziffer + unsichtbar vergrösserter Anfasser für "gedrückt
     halten und ziehen". Der Anfasser sitzt absolut über der Ziffer, damit
     das 21-px-Badge im Layout unverändert bleibt — .ex-meta verlässt sich
     weiter auf den gleichen Abstand. */
  var idxDot = h("span", { class:"idx-dot", text:String(idx+1) });
  var idxWrap = h("span", { class:"ex-idx" }, [ idxDot ]);
  var idxHit = h("button", { class:"ex-idx-hit", type:"button",
    "aria-label":"Reihenfolge ändern — " + ex.n + ". Gedrückt halten und ziehen.",
    title:"Gedrückt halten und ziehen, um die Reihenfolge zu ändern" });
  idxWrap.appendChild(idxHit);

  var exerciseInfo = null;
  if(window.MinMaxStudio && ex.catalogueId && window.MinMaxStudio.byId[ex.catalogueId]){
    exerciseInfo=h('button',{class:'studio-icon',type:'button','aria-label':'Information zu '+ex.n});
    var ii=svg('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','aria-hidden':'true'});
    svg('circle',{cx:12,cy:12,r:9},ii);svg('path',{d:'M12 11v6m0-10v.1','stroke-linecap':'round'},ii);
    exerciseInfo.appendChild(ii);exerciseInfo.addEventListener('click',function(){StudioUI.openInfo(ex.catalogueId);});
  }
  /* Sätze × Wiederholungen als ein Knopf; öffnet die Einstellung für beides. */
  var specBtn = h("button", { class:"spec-chip", type:"button", text:(ex.sets != null ? ex.sets : "–") + "×" + repsText(ex),
    "aria-label":"Sätze und Wiederholungen ändern — " + ex.n + ", aktuell " + (ex.sets != null ? ex.sets : "–") + " Sätze, " + repsText(ex) + " Wiederholungen" });
  specBtn.addEventListener("click", function(){ openSpec(ex.id, "both"); });

  /* Eingetragenes Gewicht (+ Tendenz) als Pille. Sichtbar bei bestätigten
     Übungen und bei jeder zugeklappten Karte mit Gewicht; Antippen klappt
     die Karte auf oder zu. */
  var doneSum = h("button", { class:"ex-sum", type:"button" });
  doneSum.addEventListener("click", function(){ toggleOpen(); });
  card.appendChild(h("div", { class:"ex-head" }, [
    idxWrap,
    h("h3", { class:"ex-name", text:ex.n, title:ex.n }),
    h("span", { class:"ex-head-reps", text:specBtn.textContent }),
    doneSum,
    exerciseInfo, RestTimer.button(ex.id), swapBtn
  ]));

  wireReorderHandle(idxHit, card, ex);
  var nameEl = card.querySelector(".ex-name");

  var meta = h("div", { class:"ex-meta" });
  if(ex.p && lastWeight(ex.id) == null){
    meta.appendChild(h("span", { class:"ex-plan",
      text:"Gewicht: " + ex.p + (ex.planTrend === "up" ? " · nächstes Mal steigern" : "") }));
  }
  /* Alles unter dem Kopf klappt weg, wenn die Karte zugeklappt ist. */
  var moreIn = h("div", { class:"ex-more-in" });
  var gold = null;
  var more = h("div", { class:"ex-more" }, [ moreIn ]);
  card.appendChild(more);
  if(nameFitter){ more._fitName = fitName; nameFitter.observe(more); }
  /* Sätze × Wiederholungen und Vorschlag in einer Zeile unter dem Namen. */
  moreIn.appendChild(h("div", { class:"ex-tags" }, [
    h("div", { class:"tag-col" }, [ h("span", { class:"tag-lbl", text:"Whlg." }), specBtn ]),
    h("div", { class:"tag-col" }, [ h("span", { class:"tag-lbl", text:"Gewicht" }), buildTrendHint(ex.id) ])
  ]));
  if(meta.firstChild) moreIn.appendChild(meta);
  moreIn.appendChild(buildHistory(ex.id));

  /* Gewicht — bei Bodyweight-Übungen Zusatzgewicht zum Körpergewicht: ein
     "+" davor macht das auf einen Blick klar, 0 bleibt ein echter Wert. */
  var last = lastWeight(ex.id);
  var field = h("label", { class:"wfield" + (ex.bodyweight ? " is-bodyweight" : "") });
  if(ex.bodyweight) field.appendChild(h("span", { class:"wfield-prefix", text:"+", "aria-hidden":"true" }));
  var input = h("input", {
    type:"text", inputmode:"decimal", autocomplete:"off", enterkeyhint:"done",
    placeholder: placeholderOf(ex.id),
    "aria-label": (ex.bodyweight ? "Zusatzgewicht zum Körpergewicht " : "Trainingsgewicht ") + ex.n + " in Kilogramm"
  });
  input.value = d.w || "";
  field.appendChild(input);
  field.appendChild(h("span", { class:"unit", text:"kg" }));

  /* Ein Feld je Satz, nacheinander: Ist ein Satz bestätigt, schrumpft sein Feld und
     rechts daneben erscheint das nächste in voller Größe. Entwurf: w = Satz 1,
     s[1] = Satz 2 usw. (s[0] bleibt leer), n = Zahl der bestätigten Sätze. */
  var setCount = ex.sets || 1, sets = [{ el:field, input:input }], stepping = false;
  var line = h("div", { class:"ex-line" }, [ field ]);
  /** Zuletzt eingetragenes Gewicht vor Satz i — gilt, wenn Satz i leer bleibt. */
  function weightBeforeSet(i){
    var cur = drafts[ex.id] || {};
    for(var k = i - 1; k > 0; k--) if(cur.s && parseKg(cur.s[k]) != null) return cur.s[k];
    return cur.w || "";
  }
  function addSet(i){
    var b = h("input", { type:"text", inputmode:"decimal", autocomplete:"off", enterkeyhint:"done",
      "aria-label":(ex.bodyweight ? "Zusatzgewicht" : "Gewicht") + " Satz " + (i + 1) + " " + ex.n + " in Kilogramm" });
    var el = h("label", { class:"wfield" + (ex.bodyweight ? " is-bodyweight" : "") }, [
      ex.bodyweight ? h("span", { class:"wfield-prefix", text:"+", "aria-hidden":"true" }) : null,
      b, h("span", { class:"unit", text:"kg" }) ]);
    function store(text){
      var entry = drafts[ex.id];
      if(!entry) return;
      var list = [];
      for(var k = 0; k < setCount; k++) list.push(k === i ? text : (entry.s && entry.s[k]) || "");
      if(list.some(Boolean)) entry.s = list; else delete entry.s;
    }
    b.addEventListener("focus", function(){ openCards[ex.id] = true; if(phase) syncCollapse(); });
    b.addEventListener("input", function(){
      var clean = sanitizeInput(b.value);
      if(clean !== b.value) b.value = clean;
      store(clean);
      saveDrafts();
      syncSets();
    });
    /* Bestätigen; leer heißt: wie der Satz davor. */
    function commit(){
      var entry = drafts[ex.id];
      if(!entry) return;
      if(parseKg(b.value) == null) store(weightBeforeSet(i));
      entry.n = Math.max(entry.n || 0, i + 1);
      saveDrafts();
      confirmed();
      syncCheck();
      updateSaveBar(DAY_OF_EX[ex.id].id);
    }
    b.addEventListener("change", function(){
      if(parseKg(b.value) != null || i < confirmedSets()) stepFields(commit);
    });
    b.addEventListener("keydown", function(e){
      if(e.key !== "Enter") return;
      e.preventDefault();
      stepFields(function(){ b.blur(); commit(); });
    });
    sets.push({ el:el, input:b });
    line.appendChild(el);
  }
  function confirmedSets(){
    var cur = drafts[ex.id];
    return cur && !cur.auto && parseKg(cur.w) != null ? Math.min(cur.n || 0, setCount) : 0;
  }
  function syncSets(){
    var cur = drafts[ex.id] || {}, n = confirmedSets(), shown = Math.min(setCount, n + 1);
    while(sets.length > shown) sets.pop().el.remove();
    while(sets.length < shown) addSet(sets.length);
    line.classList.toggle("has-sets", shown > 1);
    sets.forEach(function(f, i){
      var done = i < n;
      f.el.classList.toggle("is-mini", done && setCount > 1);
      if(!i) return;
      f.input.placeholder = weightBeforeSet(i);
      var v = (cur.s && cur.s[i]) || "";
      if(f.input.value !== v) f.input.value = v;
      f.el.classList.toggle("has-val", !!v);
      f.el.classList.toggle("is-done", !!v && done);
      f.el.classList.toggle("is-sug", !!v && !done);
    });
    layoutFields();
  }
  /* Maße: Felder so breit wie ihre Zahl, sehr lange Zahlen verkleinern notfalls
     die Schrift. Passen am Ende nicht alle Sätze neben
     die Tendenz-Knöpfe, bekommen die Felder ab Satz 2 eine eigene Zeile.
     iOS: 16 px, sonst zoomt der Browser beim Antippen heran. */
  var stepAnims = [], shownState = "";
  function layoutFields(){
    if(stepping || !numberFitter || !seg || !line.clientWidth) return;
    /* Laufender Übergang: gemessene Breiten wären Zwischenwerte. Nur bei neuem Inhalt abbrechen. */
    var state = sets.map(function(f){ return (f.input.value || f.input.placeholder) + f.el.classList.contains("is-mini"); }).join("|");
    if(stepAnims.length){ if(state === shownState) return; endStep(); }
    shownState = state;
    var px = IS_IOS ? 16 : 12, box = 32;
    sets.forEach(function(f){
      f.el.style.cssText = ""; f.input.style.removeProperty("font-size");
      f.text = f.input.value || f.input.placeholder;
      f.mini = f.el.classList.contains("is-mini");
      if(f.mini){ f.need = numberWidth(f.input, f.text, px); box = Math.max(box, Math.ceil(f.need) + 8); }
    });
    field.classList.remove("is-mini");
    /* Große Felder liegen eng um Zahl und "kg", mindestens zwei Ziffern breit. */
    var tall = field.offsetHeight, chrome = field.offsetWidth - input.clientWidth, base = parseFloat(getComputedStyle(input).fontSize);
    function wide(text){ return Math.min(104, chrome + Math.ceil(Math.max(numberWidth(input, "00", base), numberWidth(input, text, base))) + 1); }
    var full = Math.max.apply(null, sets.map(function(f){ return wide(f.text); }));
    field.classList.toggle("is-mini", sets[0].mini);
    var need = (setCount - 1) * (box + 6) + full;
    body.classList.toggle("sets-below", sets.length > 1 && need > body.clientWidth - seg.offsetWidth - (parseFloat(getComputedStyle(body).columnGap) || 0));
    sets.forEach(function(f){
      if(f.mini){
        f.el.style.width = box + "px";
        f.el.style.height = Math.round(tall * .8) + "px";
        f.el.style.padding = "0 0 0 " + Math.max(2, Math.floor((box - f.need) / 2)) + "px";
        f.input.style.fontSize = px + "px";
      } else {
        f.el.style.width = wide(f.text) + "px";
        fitNumber(f.input, f.text, f.input.clientWidth);
      }
    });
    line._box = box;
  }
  /* Übergang zum nächsten Satz: Das bestätigte Feld gibt seine Breite fließend an das
     neue ab, das dabei einblendet; alles rechts davon bleibt ruhig stehen. */
  function endStep(){ stepAnims.splice(0).forEach(function(a){ a.cancel(); }); line.classList.remove("is-stepping"); }
  function look(f){
    var r = f.el.getBoundingClientRect(), c = getComputedStyle(f.el);
    return { box:{ width:r.width + "px", height:r.height + "px", paddingLeft:c.paddingLeft, paddingRight:c.paddingRight }, font:getComputedStyle(f.input).fontSize };
  }
  function stepFields(change){
    if(stepping){ change(); return; }
    var live = canFold() && !shownCollapsed();
    var before = live ? sets.map(function(f){ return { f:f, look:look(f) }; }) : [];
    var bodyH = live ? body.getBoundingClientRect().height : 0, segAt = live ? seg.getBoundingClientRect() : null;
    endStep();
    var had = sets.length;
    stepping = true;
    try{ change(); } finally { stepping = false; }
    layoutFields();
    if(!live) return;
    /* backwards: Startet der Browser unter Last verspätet, blitzt sonst ein Bild lang die Endgröße auf. */
    var time = { duration:620, easing:EASE_GLIDE, fill:"backwards" };
    function play(el, frames, opts){ var a = el.animate(frames, Object.assign({}, time, opts)); stepAnims.push(a); return a; }
    var after = sets.map(look), bodyTo = body.getBoundingClientRect().height, segTo = seg.getBoundingClientRect(), lead = null;
    line.classList.toggle("is-stepping", new Set(sets.map(function(f){ var r = f.el.getBoundingClientRect(); return Math.round(r.top + r.height / 2); })).size === 1);
    before.forEach(function(b){
      var i = sets.indexOf(b.f);
      if(i < 0 || JSON.stringify(b.look) === JSON.stringify(after[i])) return;
      lead = play(b.f.el, [b.look.box, after[i].box]);
      play(b.f.input, [{ fontSize:b.look.font }, { fontSize:after[i].font }]);
    });
    sets.slice(had).forEach(function(f, k){
      var to = after[had + k].box;
      lead = play(f.el, [{ width:line._box + "px" }, { width:to.width }]);
      play(f.el, [{ opacity:0, transform:"scale(.86)" }, { opacity:1, transform:"none" }], { delay:90, duration:530, fill:"backwards" });
    });
    if(Math.abs(bodyTo - bodyH) > .5){
      play(body, [{ height:bodyH + "px" }, { height:bodyTo + "px" }]);
      play(seg, [{ transform:"translate(" + (segAt.left - segTo.left) + "px," + (segAt.top - segTo.top) + "px)" }, { transform:"none" }]);
    }
    if(!lead){ endStep(); return; }
    lead.onfinish = function(){ endStep(); layoutFields(); };
  }

  /** "empty" | "sug" (blau, unvollständig) | "done" (grün, eingeloggt) */
  function draftState(){
    var cur = drafts[ex.id];
    if(!cur || (!cur.w && !cur.t)) return "empty";
    return isLogged(ex.id) ? "done" : "sug";
  }
  function syncCheck(){
    var state = draftState();
    var hasW = !!input.value;
    field.classList.toggle("has-val", hasW);
    field.classList.toggle("is-sug",  hasW && state === "sug");
    field.classList.toggle("is-done", hasW && state === "done");
    syncSets();
    syncCollapse();
  }
  var wasDone = null;
  /* Nach einer Bestätigung: Phase "gold" (1 s Rahmen), dann "closing"
     (0,6 s Zuklappen). Jede andere Absicht (Feld wieder antippen, Kopf
     antippen, Bestätigung zurücknehmen) bricht ab. */
  var celebrate = false, phase = null, phaseTimer = null;
  function goldFrame(){
    if(gold) return gold;
    var NS = "http://www.w3.org/2000/svg", r = parseFloat(getComputedStyle(card).borderTopLeftRadius) || 16;
    gold = document.createElementNS(NS, "svg");
    gold.setAttribute("class", "ex-gold"); gold.setAttribute("aria-hidden", "true");
    /* Metallisches Gold: Verlauf aus dunklem Altgold, hellen Glanzstellen und Messington. */
    var gid = "gold-" + String(ex.id).replace(/[^a-zA-Z0-9_-]/g, "_");
    var defs = document.createElementNS(NS, "defs"), grad = document.createElementNS(NS, "linearGradient");
    grad.setAttribute("id", gid); grad.setAttribute("x1", "0"); grad.setAttribute("y1", "0"); grad.setAttribute("x2", "1"); grad.setAttribute("y2", "1");
    [["0", "#7a5a14"], [".18", "#c9a13b"], [".32", "#fff4c2"], [".46", "#b8862a"], [".62", "#8c6418"], [".78", "#f3dc8a"], ["1", "#9a7220"]].forEach(function(st){
      var stop = document.createElementNS(NS, "stop"); stop.setAttribute("offset", st[0]); stop.setAttribute("stop-color", st[1]); grad.appendChild(stop);
    });
    defs.appendChild(grad); gold.appendChild(defs);
    ["ex-gold-glow", "ex-gold-line"].forEach(function(cls){
      var rect = document.createElementNS(NS, "rect");
      rect.setAttribute("class", cls); rect.setAttribute("width", "100%"); rect.setAttribute("height", "100%");
      rect.setAttribute("rx", String(Math.max(0, r - 1))); rect.setAttribute("pathLength", "100");
      if(cls === "ex-gold-line") rect.setAttribute("stroke", "url(#" + gid + ")");
      gold.appendChild(rect);
    });
    card.appendChild(gold);
    return gold;
  }
  function stopCelebration(){
    if(phaseTimer) clearTimeout(phaseTimer);
    phaseTimer = null; phase = null;
    card.classList.remove("is-celebrating", "is-closing");
  }
  function startCelebration(){
    stopCelebration();
    goldFrame();
    void card.offsetWidth;
    phase = "gold"; card.classList.add("is-celebrating");
    if(window.Glitter && !reducedMotion()) Glitter.card(card);
    phaseTimer = setTimeout(function(){
      phaseTimer = null;
      phase = "closing"; more.inert = true; card.classList.add("is-closing");
      function closed(){
        if(phase !== "closing") return;
        if(phaseTimer) clearTimeout(phaseTimer);
        phaseTimer = null; phase = null;
        syncCollapse();
        card.classList.remove("is-celebrating", "is-closing");
      }
      /* Zuklappen wie von Hand, nur ruhiger; ohne Animation nach 0,6 s direkt. */
      if(canFold()) fold = CardFold.run(card, true, 600, EASE_SOFT, function(){ closed(); folded(); });
      else phaseTimer = setTimeout(closed, 600);
    }, 1000);
  }
  /* Laufendes Klappen dieser Karte (oder null) und der gerade gezeigte Zustand. */
  var fold = null;
  function canFold(){ return !reducedMotion() && !!card.animate && !!card.offsetParent; }
  function shownCollapsed(){ return fold && fold.live ? fold.collapse : card.classList.contains("is-collapsed"); }
  /* head: stellt die Kopf-Elemente (Gewichts-Pill) auf den neuen Zustand um.
     Beim Klappen erst nach der ersten Messung, damit nur einseitig Sichtbares
     ein- bzw. ausblendet statt zu springen. */
  function applyCollapse(collapsed, head){
    if(collapsed === shownCollapsed()){ head(); return; }
    /* Antippen während des Klappens: sauber in den neuen Zustand springen. */
    if(fold && fold.live){ CardFold.settleAll(); head(); card.classList.toggle("is-collapsed", collapsed); return; }
    if(canFold()) fold = CardFold.run(card, collapsed, 480, EASE_GLIDE, folded, head);
    else { head(); card.classList.toggle("is-collapsed", collapsed); }
  }
  function syncCollapse(){
    var done = isFinished(ex.id);
    var cur = drafts[ex.id] || {};
    /* Zugeklappt wird erst mit eingeloggtem Gewicht UND Tendenz. */
    var complete = done && !!cur.t;
    var info = TRENDS.find(function(t){ return t.t === cur.t; });
    var w = parseKg(cur.w);
    if(w == null && ex.bodyweight) w = 0;
    doneSum.textContent = (w != null ? (ex.bodyweight ? "+" : "") + fmtKg(w) + " kg" : "") + (info ? " " + info.gly : "");
    var collapsed = openCards[ex.id] === false || (complete && openCards[ex.id] !== true);
    var autoCollapse = collapsed && complete && openCards[ex.id] === undefined && !card.classList.contains("is-collapsed");
    /* Während des Goldrahmens bzw. des Zuklappens danach bestimmt die Feier den Zustand. */
    var celebrating = false;
    if(phase){ if(autoCollapse){ collapsed = false; celebrating = true; } else stopCelebration(); }
    else if(celebrate && autoCollapse && !reducedMotion() && card.isConnected){ startCelebration(); collapsed = false; celebrating = true; }
    celebrate = false;
    doneSum.className = "ex-sum " + (cur.t || "none") + (done ? "" : " is-sug");
    if(done && wasDone === false){ pop(doneSum, [{ transform:"scale(.6)", opacity:0 }, { transform:"none", opacity:1 }]); buzz(12); }
    wasDone = done;
    card.classList.toggle("is-done", done);
    var hideSum = !(done || (collapsed && parseKg(cur.w) != null));
    function head(){ doneSum.hidden = hideSum; }
    doneSum.setAttribute("aria-expanded", collapsed ? "false" : "true");
    doneSum.setAttribute("aria-label", ex.n + ": " + doneSum.textContent + (collapsed ? " — aufklappen" : " — zuklappen"));
    if(celebrating) head(); else applyCollapse(collapsed, head);
    more.inert = collapsed || phase === "closing";
  }
  /* Namen einpassen: einzeilig ganz sichtbar, zugeklappt und möglichst auch
     offen; eine Größe für beide Zustände. Gemessen wird mit einer breiten
     Muster-Pill statt der echten: Die Größe hängt nur von Breite und Karte ab
     und ändert sich nicht beim Tippen oder Einloggen. Passt der Name offen
     erst mit noch etwas kleinerer Schrift (ab NAME_MIN_PX) einzeilig, gilt
     diese: kein Umbruch beim Aufklappen. Nie während des Klappens (dann danach). */
  var fitWidth = 0, fitLater = false;
  function folded(){ if(fitLater) fitName(); }
  function fitName(){
    var w = more.clientWidth;
    if(!w || !card.isConnected || w === fitWidth) return;
    if(fold && fold.live){ fitLater = true; return; }
    fitWidth = w; fitLater = false;
    var wasShut = card.classList.contains("is-collapsed"), wasHidden = doneSum.hidden, wasText = doneSum.textContent, st = card.style;
    function size(px){ if(px) st.setProperty("--ex-name-size", px + "px"); else st.removeProperty("--ex-name-size"); }
    function state(collapsed){ card.classList.toggle("is-collapsed", collapsed); }
    /* Text- und Boxbreite genau (Bruchteile): offen bricht der Name schon bei 0,1 px zu viel um. */
    var range = document.createRange();
    range.selectNodeContents(nameEl);
    function room(){ return nameEl.getBoundingClientRect().width / (range.getBoundingClientRect().width || 1); }
    function over(){ return nameEl.scrollWidth > nameEl.clientWidth || room() < 1; }
    size(0);
    card.classList.add("is-fitting");
    doneSum.textContent = (ex.bodyweight ? "+" : "") + "888,8 kg ▲"; /* Ziffern gleich breit, ▲/▼ breiter als ● */
    doneSum.hidden = false;
    var base = parseFloat(getComputedStyle(nameEl).fontSize), px = 0;
    state(true);
    var shutOver = over(), shut = room();
    state(false);
    var open = room(), both = open < 1 && base * open >= NAME_MIN_PX;
    /* Passt zugeklappt und offen (oder offen ohnehin nicht ab 13 px): Größe bleibt. */
    if(shutOver || both){
      px = Math.max(NAME_MIN_PX, Math.floor(base * (both ? Math.min(open, shut) : shut) * 4) / 4);
      /* Nachmessen (Rundung der Schrift): in Viertelpixeln kleiner, bis es passt. */
      for(;;){
        size(px);
        state(true);
        var bad = over();
        if(!bad && both){ state(false); bad = over(); }
        if(!bad || px <= NAME_MIN_PX) break;
        px = Math.max(NAME_MIN_PX, px - 0.25);
      }
    }
    state(wasShut);
    doneSum.textContent = wasText;
    doneSum.hidden = wasHidden;
    card.classList.remove("is-fitting");
    size(px);
    if(!card.getAttribute("style")) card.removeAttribute("style");
  }
  function toggleOpen(){
    openCards[ex.id] = shownCollapsed();
    syncCollapse();
  }
  /* Speichern bzw. Neuaufbau: Feier und Klappen sofort beenden, damit eine
     geleerte Karte nicht später noch zu- und wieder aufklappt. */
  card._resetMotion = function(){
    endStep();
    stopCelebration();
    celebrate = false;
    if(fold && fold.live) fold.settle();
    fold = null;
    wasDone = false;
    [doneSum].forEach(function(el){
      if(el && el.getAnimations) el.getAnimations().forEach(function(a){ a.cancel(); });
    });
  };
  /* Gewicht eingeloggt und Tendenz gewählt → Goldrahmen, Karte klappt zu. */
  function confirmed(){
    var cur = drafts[ex.id];
    if(!isFinished(ex.id) || !cur || !cur.t) return;
    delete openCards[ex.id]; celebrate = true;
  }
  syncCheck();

  input.addEventListener("input", function(){
    var pos = input.selectionStart;
    var before = input.value;
    var clean = sanitizeInput(before);
    if(clean !== before){
      input.value = clean;
      try { input.setSelectionRange(pos - (before.length - clean.length), pos - (before.length - clean.length)); } catch(e){}
    }
    var entry = drafts[ex.id] || (drafts[ex.id] = {});
    delete entry.auto; delete entry.sug; delete entry.only; delete entry.ok;
    entry.w = clean;
    if(!clean){ delete entry.s; delete entry.n; delete entry.end; }
    if(!clean && !entry.t) delete drafts[ex.id];
    saveDrafts();
    syncCheck();
    updateSaveBar(DAY_OF_EX[ex.id].id);
  });

  /* Während der Eingabe bleibt die Karte offen. Enter bzw. Verlassen des
     Feldes loggt ein gültiges Gewicht ein (grün); mit Tendenz klappt sie zu. */
  input.addEventListener("focus", function(){ openCards[ex.id] = true; if(phase) syncCollapse(); });
  input.addEventListener("change", function(){
    var entry = drafts[ex.id];
    if(entry && !entry.auto) stepFields(logWeight);
  });
  function logWeight(){
    var entry = drafts[ex.id];
    if(!entry || parseKg(entry.w) == null) return;
    delete entry.auto;
    entry.ok = true;
    entry.n = Math.max(entry.n || 0, 1);
    saveDrafts();
    confirmed();
    syncCheck();
    updateSaveBar(DAY_OF_EX[ex.id].id);
  }
  /* Ein übernommener Vorschlag löst beim Verlassen kein "change" aus (die Zahl
     ist unverändert): Enter bestätigt ihn deshalb selbst. */
  input.addEventListener("keydown", function(e){
    if(e.key !== "Enter") return;
    e.preventDefault();
    var cur = drafts[ex.id];
    if(!cur || parseKg(cur.w) == null){ input.blur(); return; }
    stepFields(function(){ input.blur(); logWeight(); });
  });
  card.querySelector(".ex-head").addEventListener("click", function(e){
    if(e.target.closest("button,input,a")) return;
    toggleOpen();
  });

  var body = h("div", { class:"ex-body" }, [ line ]);
  moreIn.appendChild(body);
  input._fitNumbers = layoutFields;
  if(numberFitter){ body._fitNumbers = layoutFields; numberFitter.observe(body); }
  card._syncSets = syncSets;

  /* Tendenz angetippt: Übung einloggen. Ohne Gewicht im Feld gelten die Gewichte
     vom Training davor. Eingetragene Werte gelten für die offenen Sätze weiter. */
  function logByTrend(entry){
    if(!entry.w){
      var prev = lastEntry(ex.id);
      if(prev){
        entry.w = fmtKg(prev.w);
        if(prev.s) entry.s = prev.s.map(function(v, i){ return i ? fmtKg(v) : ""; });
        else delete entry.s;
      }
    }
    /* Körpergewicht ohne Zusatzgewicht: die Tendenz genügt (+0 kg). */
    if(parseKg(entry.w) == null && !(ex.bodyweight && !entry.w)) return;
    delete entry.auto;
    entry.ok = true;
    if(entry.w){
      input.value = entry.w;
      var list = [""];
      for(var i=1;i<setCount;i++) list.push((entry.s && entry.s[i]) || list[i - 1] || entry.w);
      if(setCount > 1) entry.s = list;
      entry.n = setCount;
      entry.end = true;
    }
  }

  /* 3-Wege-Schalter */
  var seg = h("div", { class:"seg", role:"radiogroup", "aria-label":"Nächstes Training — " + ex.n });
  TRENDS.forEach(function(tr){
    var b = h("button", { type:"button", role:"radio", "data-t":tr.t, "aria-checked": d.t === tr.t ? "true" : "false" });
    b.appendChild(h("span", { class:"gly", text:tr.gly, "aria-hidden":"true" }));
    b.setAttribute("aria-label", tr.label);
    b.title = tr.label;
    b.tabIndex = d.t === tr.t ? 0 : (d.t ? -1 : 0);
    b.addEventListener("click", function(){
      var entry = drafts[ex.id] || (drafts[ex.id] = {});
      var next = entry.t === tr.t ? null : tr.t;
      entry.t = next;
      delete entry.only;
      if(next) logByTrend(entry);
      else {
        delete entry.end;
        if(ex.bodyweight && !entry.w) delete entry.ok;
        if(!entry.w) delete drafts[ex.id];
      }
      if(next) confirmed();
      saveDrafts();
      syncCheck();
      seg.querySelectorAll("button").forEach(function(o){
        var on = o.getAttribute("data-t") === next;
        o.setAttribute("aria-checked", on ? "true" : "false");
        o.tabIndex = next ? (on ? 0 : -1) : 0;
      });
      updateSaveBar(DAY_OF_EX[ex.id].id);
    });
    seg.appendChild(b);
  });
  seg.addEventListener("keydown", function(e){
    var keys = ["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"];
    if(keys.indexOf(e.key) < 0) return;
    e.preventDefault();
    var btns = Array.prototype.slice.call(seg.querySelectorAll("button"));
    var cur = btns.indexOf(document.activeElement);
    var step = (e.key === "ArrowLeft" || e.key === "ArrowUp") ? -1 : 1;
    var next = btns[(Math.max(cur, 0) + step + btns.length) % btns.length];
    next.focus(); next.click();
  });
  body.appendChild(seg);


  return card;
}
