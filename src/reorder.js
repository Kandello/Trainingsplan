/* ============================================================
   7b. Übungen per Ziehen neu anordnen
   ------------------------------------------------------------
   Gedrückt halten auf der Positionsziffer aktiviert nach einer kurzen
   Verzögerung den Zug-Modus; vorher zählt jede Bewegung als Wisch-Geste
   und bricht die Haltezeit ab (siehe touch-action-Hinweis bei .ex-idx-hit
   für den Grund, warum der Anfasser selbst dabei nicht mehr scrollt).

   Während des Zugs wird kein DOM-Knoten verschoben — nur die betroffenen
   Karten bekommen ein transform. Nachbarn, an denen die gezogene Karte
   vorbeigezogen wird, animieren sichtbar an ihren neuen Platz ("Platz
   machen"); die gezogene Karte selbst folgt ohne Verzögerung dem Finger.

   Nahe Bildschirmrand (unter dem Kopfbereich / über der Tableiste) läuft
   ein sanft gedrosseltes Auto-Scroll. Es teilt sich EINE Schleife mit der
   Positionsauswertung: jeder Frame scrollt (falls nötig) UND prüft sofort
   erneut auf einen Platzwechsel — Scrollen kann also nie passieren, ohne
   dass die eigentliche Umordnung mitläuft.
   ============================================================ */
function wireReorderHandle(handle, card, ex){
  var HOLD_MS = 350, CANCEL_PX = 10;
  var pending = null;

  handle.addEventListener("pointerdown", function(e){
    if(e.pointerType === "mouse" && e.button !== 0) return;
    var startX = e.clientX, startY = e.clientY, pid = e.pointerId;

    function cleanupPending(){
      window.removeEventListener("pointermove", onPreMove);
      window.removeEventListener("pointerup", onPreUp);
      window.removeEventListener("pointercancel", onPreUp);
    }
    function onPreMove(ev){
      if(ev.pointerId !== pid || !pending) return;
      if(Math.abs(ev.clientX - startX) > CANCEL_PX || Math.abs(ev.clientY - startY) > CANCEL_PX){
        clearTimeout(pending.timer);
        pending = null;
        cleanupPending();
      }
    }
    function onPreUp(ev){
      if(ev.pointerId !== pid) return;
      if(pending) clearTimeout(pending.timer);
      pending = null;
      cleanupPending();
    }

    var timer = setTimeout(function(){
      pending = null;
      cleanupPending();
      beginReorderDrag(handle, card, ex, pid, startY);
    }, HOLD_MS);
    pending = { timer:timer };

    window.addEventListener("pointermove", onPreMove);
    window.addEventListener("pointerup", onPreUp);
    window.addEventListener("pointercancel", onPreUp);
  });
}

function beginReorderDrag(handle, card, ex, pointerId, initialClientY){
  /* Laufendes Klappen erst abschließen, sonst stimmen die gemessenen Plätze nicht. */
  CardFold.settleAll();
  var day = DAY_OF_EX[ex.id];
  var list = card.parentElement;
  var siblings = Array.prototype.slice.call(list.children).filter(function(el){
    return el.classList.contains("ex");
  });
  if(siblings.length < 2) return;

  try { handle.setPointerCapture(pointerId); } catch(e){}

  var scrollAtStart = window.scrollY;
  var rects = siblings.map(function(el){ return el.getBoundingClientRect(); });
  var slotTop = rects.map(function(r){ return r.top + scrollAtStart; });
  var slotMid = rects.map(function(r, i){ return slotTop[i] + r.height / 2; });

  var elFor = {}, originalIndexOf = {};
  siblings.forEach(function(el, i){ elFor[el.dataset.ex] = el; originalIndexOf[el.dataset.ex] = i; });
  var order = siblings.map(function(el){ return el.dataset.ex; });
  var startOrder = order.slice();

  var draggedIndex = originalIndexOf[ex.id];
  var homeMid = slotMid[draggedIndex];
  var startPageY = initialClientY + scrollAtStart;
  var lastClientY = initialClientY;

  list.classList.add("is-reordering");
  document.body.classList.add("is-reordering");
  card.classList.add("is-dragging");
  try { if(navigator.vibrate) navigator.vibrate(12); } catch(e){}

  function shiftTo(id, newIdx){
    var el = elFor[id];
    el.style.transform = "translateY(" + (slotTop[newIdx] - slotTop[originalIndexOf[id]]) + "px)";
  }

  function evaluate(){
    var pointerPageY = lastClientY + window.scrollY;
    var dy = pointerPageY - startPageY;
    card.style.transform = "translateY(" + dy + "px)";
    var draggedMid = homeMid + dy;

    while(draggedIndex < order.length - 1 && draggedMid > slotMid[draggedIndex + 1]){
      var a = order[draggedIndex + 1];
      order[draggedIndex + 1] = order[draggedIndex];
      order[draggedIndex] = a;
      draggedIndex++;
      shiftTo(a, draggedIndex - 1);
    }
    while(draggedIndex > 0 && draggedMid < slotMid[draggedIndex - 1]){
      var b = order[draggedIndex - 1];
      order[draggedIndex - 1] = order[draggedIndex];
      order[draggedIndex] = b;
      draggedIndex--;
      shiftTo(b, draggedIndex + 1);
    }
  }

  var headerEl = document.querySelector(".app-header");
  var tabbarEl = document.querySelector(".tabbar");
  var EDGE = 56, MAX_PX_SEC = 600;
  var rafId = null, lastT = null;

  function loop(now){
    if(lastT == null) lastT = now;
    var dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now;

    var topLimit = headerEl.getBoundingClientRect().bottom;
    var botLimit = tabbarEl.getBoundingClientRect().top;
    if(lastClientY < topLimit + EDGE){
      var depthT = Math.min(1, (topLimit + EDGE - lastClientY) / EDGE);
      window.scrollBy(0, -MAX_PX_SEC * depthT * dt);
    } else if(lastClientY > botLimit - EDGE){
      var depthB = Math.min(1, (lastClientY - (botLimit - EDGE)) / EDGE);
      window.scrollBy(0, MAX_PX_SEC * depthB * dt);
    }

    evaluate();
    rafId = requestAnimationFrame(loop);
  }
  rafId = requestAnimationFrame(loop);

  function onMove(e){
    if(e.pointerId !== pointerId) return;
    e.preventDefault();
    lastClientY = e.clientY;
  }
  function finish(){
    cancelAnimationFrame(rafId);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    try { handle.releasePointerCapture(pointerId); } catch(e){}
    document.body.classList.remove("is-reordering");

    var changed = order.some(function(id, i){ return id !== startOrder[i]; });
    if(changed){
      planOrder[day.id] = order;
      savePlan();
      applyPlan();
      rebuildAll();
      toast("Reihenfolge geändert");
    } else {
      siblings.forEach(function(el){ el.style.transform = ""; });
      list.classList.remove("is-reordering");
      card.classList.remove("is-dragging");
    }
  }
  function onUp(e){ if(e.pointerId === pointerId) finish(); }
  function onCancel(e){ if(e.pointerId === pointerId) finish(); }

  window.addEventListener("pointermove", onMove, { passive:false });
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onCancel);
}
