// Start: nur ein Training mit ungespeicherten Eingaben öffnet sich beim Start
// wieder, sonst der Startbildschirm. Wischen nach links auf dem Startbildschirm
// öffnet das laufende Training, sonst das zuletzt geöffnete.
const assert=require('node:assert/strict'),{run,exercise}=require('./test.cjs');
const record={date:'2026-09-30',dayId:'total',entries:{[exercise]:{w:50,t:'hold'}}};
const touch=(a,type,x,y,target)=>{
 const e=new a.w.Event(type,{bubbles:true,cancelable:true});
 const t=[{clientX:x,clientY:y,identifier:1}];
 Object.defineProperty(e,'touches',{value:type==='touchend'?[]:t});
 Object.defineProperty(e,'changedTouches',{value:t});
 (target||a.w.document.querySelector('.view.is-active')||a.w.document.body).dispatchEvent(e);return e;
};
const swipe=(a,pts,target)=>{touch(a,'touchstart',pts[0][0],pts[0][1],target);let m;for(const p of pts.slice(1))m=touch(a,'touchmove',p[0],p[1],target);const l=pts[pts.length-1];touch(a,'touchend',l[0],l[1],target);return m;};
(async()=>{
 // Nur geöffnet, nichts eingetragen: Neustart auf dem Startbildschirm.
 const a=await run({local:[record]});a.get('showTab("total")');
 const opened=a.snapshot();a.dom.window.close();
 const b=await run({storage:opened});assert.equal(b.get('ui.tab'),'overview','Opened without input starts on the overview');
 // Wischen nach links öffnet das zuletzt geöffnete Training.
 swipe(b,[[300,400],[280,402],[200,404],[150,405]]);
 assert.equal(b.get('ui.tab'),'total','Swipe left opens the last opened training');
 b.get('goTo("overview")');assert.equal(b.get('ui.tab'),'overview');
 // Zu kurz oder senkrecht: bleibt.
 swipe(b,[[300,400],[280,400],[250,400]]);assert.equal(b.get('ui.tab'),'overview','Short swipe stays');
 swipe(b,[[300,400],[290,440],[270,520]]);assert.equal(b.get('ui.tab'),'overview','Vertical scroll stays');
 // Nach rechts auf dem Startbildschirm: nichts.
 swipe(b,[[100,400],[140,400],[260,400]]);assert.equal(b.get('ui.tab'),'overview');
 b.dom.window.close();
 // Laufendes Training (mit Eingabe) hat Vorrang vor dem zuletzt geöffneten.
 const c=await run({local:[record]});
 c.get('showTab("total")');
 const i=c.w.document.querySelector(`[data-ex="${exercise}"] input`);i.value='52';i.dispatchEvent(new c.w.Event('input',{bubbles:true}));
 const other=c.get('DAYS.find(d=>d.id!=="total").id');c.get(`showTab("${other}")`);c.get('goTo("overview")');
 assert.equal(c.get('ui.lastTrainingTab'),other);
 swipe(c,[[300,400],[280,402],[200,404],[150,405]]);
 assert.equal(c.get('ui.tab'),'total','Running training wins');
 c.dom.window.close();
 // Im Training: Wischen nach links tut nichts.
 const d=await run({local:[record]});d.get('showTab("total")');
 swipe(d,[[300,400],[280,402],[200,404],[150,405]]);assert.equal(d.get('ui.tab'),'total');
 d.dom.window.close();
 // Ohne je geöffnetes Training: nichts.
 const e=await run({signedOut:true});assert.equal(e.get('ui.tab'),'overview');
 if(e.get('DAYS.length')){swipe(e,[[300,400],[280,402],[200,404],[150,405]]);assert.equal(e.get('ui.tab'),'overview','Nothing opened yet');}
 e.dom.window.close();
 console.log('PASS: restart opens only a training with unsaved input; swipe left on the overview opens the running or last opened training');
})().catch(e=>{console.error(e);process.exitCode=1;});
