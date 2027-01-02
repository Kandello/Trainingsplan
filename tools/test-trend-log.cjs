// Klick auf ▼ ● ▲ loggt die Übung ein und schließt die Karte; ohne Eingabe mit den
// Gewichten vom Training davor, für alle Sätze. Speichern führt zur Startseite.
const assert=require('node:assert/strict'),{run,exercise,secondExercise}=require('./test.cjs');
const q=(a,id,sel)=>a.w.document.querySelector(`[data-ex="${id}"]${sel?' '+sel:''}`);
const inputs=(a,id)=>[...a.w.document.querySelectorAll(`[data-ex="${id}"] .wfield input`)];
const trend=(a,id,t)=>q(a,id,`.seg button[data-t="${t}"]`).click();
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const entry=(a,id)=>JSON.parse(a.get(`JSON.stringify(saveEntry('${id}'))`));
(async()=>{
 const local=[{date:'2026-10-01',dayId:'total',entries:{[exercise]:{w:45,t:'hold',s:[45,40]},[secondExercise]:{w:60,t:'down'}}}];
 const a=await run({local});a.get('showTab("total")');
 trend(a,exercise,'up');
 assert.equal(a.get(`isFinished('${exercise}')`),true,'trend alone logs');
 assert.deepEqual(inputs(a,exercise).map(i=>i.value),['45','40'],'every set from last training');
 assert.deepEqual(entry(a,exercise),{w:45,t:'up',s:[45,40]});
 trend(a,secondExercise,'hold');
 assert.deepEqual(inputs(a,secondExercise).map(i=>i.value),['60','60']);
 assert.deepEqual(entry(a,secondExercise),{w:60,t:'hold'});
 await wait(1900);
 for(const id of [exercise,secondExercise])assert.equal(q(a,id).classList.contains('is-collapsed'),true,'card closes');
 // Eigene Eingabe geht vor.
 const b=await run({local});b.get('showTab("total")');
 const i=q(b,exercise,'.wfield input');i.value='50';i.dispatchEvent(new b.w.Event('input',{bubbles:true}));
 trend(b,exercise,'down');
 assert.equal(b.get(`isFinished('${exercise}')`),true);
 assert.deepEqual(inputs(b,exercise).map(i=>i.value),['50','40'],'missing set comes from last training, not from set 1');
 assert.deepEqual(entry(b,exercise),{w:50,t:'down',s:[50,40]});
 // Letztes Training mit gleichem Gewicht in allen Sätzen: gilt auch für den fehlenden Satz.
 const j=q(b,secondExercise,'.wfield input');j.value='70';j.dispatchEvent(new b.w.Event('input',{bubbles:true}));
 trend(b,secondExercise,'up');
 assert.deepEqual(inputs(b,secondExercise).map(i=>i.value),['70','60']);
 // Körpergewicht ohne früheres Training: +0 kg steht sichtbar in jedem Satz.
 trend(b,'tb-pullups','hold');
 assert.ok(inputs(b,'tb-pullups').length>0&&inputs(b,'tb-pullups').every(i=>i.value==='0'),'body weight shows 0');
 assert.equal(entry(b,'tb-pullups').w,0);
 // Ohne früheres Gewicht gibt es nichts einzuloggen.
 const c=await run({local:[{date:'2026-10-01',dayId:'total',entries:{[secondExercise]:{w:60,t:'hold'}}}]});c.get('showTab("total")');
 trend(c,exercise,'up');
 assert.equal(c.get(`isFinished('${exercise}')`),false);
 // Nach dem Speichern: Startseite.
 b.w.document.getElementById('save-total').click();await wait(50);
 assert.equal(b.w.document.querySelector('.view.is-active').getAttribute('data-view'),'overview');
 console.log('PASS: trend click logs all sets and closes; save returns to start');
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
