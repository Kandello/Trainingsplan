// Bewegung: Navigation ohne View-Transition-Unterstützung, Bottom-Sheets
// mit Griff und Wischen zum Schliessen, Haptik beim Einloggen/Speichern.
const assert=require('node:assert/strict'),{run,exercise}=require('./test.cjs');
const record={date:'2026-09-30',dayId:'total',entries:{[exercise]:{w:50,t:'hold'}}};
(async()=>{
 const a=await run({local:[record]});const doc=a.w.document;
 const vib=[];a.w.navigator.vibrate=v=>{vib.push(v);return true;};
 // Without startViewTransition the tile still navigates directly.
 assert.equal(typeof doc.startViewTransition,'undefined');
 doc.querySelector('[data-overview-day="total"]').click();
 assert.equal(a.get('ui.tab'),'total');assert.equal(doc.documentElement.dataset.vt,undefined);
 // Confirm and spec dialogs are bottom sheets with a grip.
 for(const id of ['confirm-dialog','spec-dialog','menu-dialog','rest-dialog','data-dialog']){
  const d=doc.getElementById(id);assert.ok(d.classList.contains('sheet'),id+' is a sheet');assert.ok(d.querySelector('.sheet-grip'),id+' has a grip');
 }
 // Dragging the sheet down past the threshold closes it; a short drag does not.
 doc.querySelector(`[data-ex="${exercise}"] .spec-chip`).click();
 const spec=doc.getElementById('spec-dialog');assert.equal(spec.hasAttribute('open'),true);
 const drag=(dy)=>{spec.dispatchEvent(new a.w.MouseEvent('pointerdown',{clientY:10,bubbles:true}));spec.dispatchEvent(new a.w.MouseEvent('pointermove',{clientY:10+dy,bubbles:true}));spec.dispatchEvent(new a.w.MouseEvent('pointerup',{clientY:10+dy,bubbles:true}));};
 drag(20);assert.equal(spec.hasAttribute('open'),true,'Short drag snaps back');assert.equal(spec.style.transform,'');
 drag(160);assert.equal(spec.hasAttribute('open'),false,'Long drag closes');
 // Logging an exercise gives a short haptic tick; saving a longer one.
 const i=doc.querySelector(`[data-ex="${exercise}"] .wfield input`);i.value='52';i.dispatchEvent(new a.w.Event('input',{bubbles:true}));
 doc.querySelector(`[data-ex="${exercise}"] .seg button[data-t="up"]`).click();
 assert.deepEqual(vib,[12]);
 assert.ok(doc.querySelector('#summary-progress-total .summary-segment.is-new'),'The newly filled segment animates');
 const sum=doc.getElementById('summary-title-total');
 assert.equal(sum.querySelector('.summary-n').textContent,'1','Count sits in .summary-n');
 assert.equal(sum.textContent,'1 von 7 bestätigt');assert.equal(sum.getAttribute('aria-label'),'1 von 7 bestätigt');
 a.get('saveDay(dayById("total"))');await a.settle();assert.deepEqual(vib,[12,20]);
 // Home button returns to the overview (after saving we are already there).
 assert.equal(a.get('ui.tab'),'overview');a.get('showTab("total")');
 doc.querySelector('.view.is-active .btn-home').click();assert.equal(a.get('ui.tab'),'overview');
 // Update notice stays until chosen.
 a.get('showUpdateNotice()');const t=doc.getElementById('toast');
 assert.equal(t.classList.contains('on'),true);assert.equal(t.classList.contains('has-action'),true);
 assert.match(t.textContent,/^Neue Version/);assert.equal(t.querySelector('.toast-action').textContent,'Neu laden');
 a.dom.window.close();
 // Kaltstart: number-flow wird erst nach dem Aufbau definiert; vorhandene Zähler werden still umgestellt, die nächste Änderung rollt.
 const b=await run({local:[record]});const bd=b.w.document;
 b.get('showTab("total")');
 const bi=bd.querySelector(`[data-ex="${exercise}"] .wfield input`);bi.value='52';bi.dispatchEvent(new b.w.Event('input',{bubbles:true}));
 bi.dispatchEvent(new b.w.Event('change',{bubbles:true}));
 for(let k=0;k<9&&!b.get(`isFinished('${exercise}')`);k++)[...bd.querySelectorAll(`[data-ex="${exercise}"] .wfield input`)].at(-1).dispatchEvent(new b.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
 const host=bd.querySelector('#summary-title-total .summary-n');
 assert.equal(host.textContent,'1');assert.equal(host.firstElementChild,null,'Plain text before number-flow is defined');
 b.get('customElements.define("number-flow",class extends HTMLElement{update(v){(this.calls=this.calls||[]).push([v,this.animated]);this.textContent=String(v);}})');
 await b.settle();
 const nf=host.firstElementChild;
 assert.ok(nf&&nf.localName==='number-flow','Existing counter upgraded to number-flow');
 assert.equal(JSON.stringify(nf.calls),'[[1,null]]','Upgrade shows the current value without animating');
 assert.equal(bd.getElementById('summary-title-total').textContent,'1 von 7 bestätigt');
 const second=b.get('DAYS.filter(function(d){return d.id==="total"})[0].ex.filter(function(e){return !e.empty&&e.bodyweight})[0].id');
 bd.querySelector(`[data-ex="${second}"] .seg button[data-t="hold"]`).click();
 assert.equal(host.firstElementChild,nf,'Same element keeps rolling');
 assert.equal(JSON.stringify(nf.calls[1]),'[2,true]','Next change rolls');
 b.dom.window.close();
 console.log('PASS: update notice, navigation fallback, bottom sheets with grip and drag-to-close, haptics, segment animation');
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
