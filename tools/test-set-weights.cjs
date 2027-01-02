// Gewicht je Satz: Es beginnt mit einem Feld. Enter bestätigt, das Feld schrumpft, rechts
// daneben erscheint das nächste. Ein leeres Feld übernimmt den Satz davor; s nur bei Abweichung.
const assert=require('node:assert/strict'),{run,exercise,secondExercise}=require('./test.cjs');
const q=(a,id,sel)=>a.w.document.querySelector(`[data-ex="${id}"]${sel?' '+sel:''}`);
const fields=(a,id)=>[...a.w.document.querySelectorAll(`[data-ex="${id}"] .wfield`)],inputs=(a,id)=>fields(a,id).map(f=>f.querySelector('input'));
const minis=(a,id)=>fields(a,id).map(f=>f.classList.contains('is-mini'));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const fire=(a,el,t)=>el.dispatchEvent(new a.w.Event(t,{bubbles:true}));
const put=(a,el,v)=>{el.value=v;fire(a,el,'input');};
const main=(a,id,v)=>{const i=q(a,id,'.wfield input');put(a,i,v);fire(a,i,'change');};
const saved=(a,id)=>JSON.parse(JSON.stringify(a.get(`sessions.filter(function(s){return s.date===todayISO()})[0].entries['${id}']`)||null));
const save=async a=>{a.w.document.getElementById('save-total').click();await wait(30);};
const record={date:'2026-10-01',dayId:'total',entries:{[exercise]:{w:100,t:'hold'},[secondExercise]:{w:60,t:'down'}}};
const start=async()=>{const a=await run({local:[record]});a.get('showTab("total")');a.get(`setSpec('${exercise}',{sets:3})`);a.get('rebuildAll()');return a;};
const enter=(a,el,v)=>{el.focus();if(v!=null)put(a,el,v);el.dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));};
const next=(a,id,v)=>enter(a,inputs(a,id).at(-1),v);
(async()=>{
 const a=await start(),x=exercise;
 assert.deepEqual(minis(a,x),[false],'One field to begin with');
 put(a,inputs(a,x)[0],'100');assert.equal(fields(a,x).length,1,'Typing alone adds nothing');
 next(a,x);
 assert.equal(a.get(`isLogged('${x}')`),true);
 assert.deepEqual(minis(a,x),[true,false],'Set 1 shrinks, set 2 appears in full size');
 assert.notEqual(a.w.document.activeElement.tagName,'INPUT','Keyboard closes: the next set is still to be done');
 assert.equal(inputs(a,x)[1].placeholder,'100');
 next(a,x,'95');
 assert.deepEqual(minis(a,x),[true,true,false]);
 assert.equal(inputs(a,x)[2].placeholder,'95','Suggests the previous set');
 // Neuaufbau (z. B. App neu geöffnet) behält den Stand.
 a.get('rebuildAll()');
 assert.deepEqual(minis(a,x),[true,true,false]);assert.deepEqual(inputs(a,x).map(i=>i.value),['100','95','']);
 next(a,x,'92,5');
 assert.deepEqual(minis(a,x),[true,true,true],'Never more fields than sets');
 assert.equal(q(a,x).classList.contains('is-collapsed'),false,'Stays open without trend');
 // Korrektur in einem kleinen Feld ändert die Zahl der Felder nicht.
 enter(a,inputs(a,x)[1],'97,5');assert.deepEqual(minis(a,x),[true,true,true]);
 enter(a,inputs(a,x)[0],'102,5');assert.deepEqual(inputs(a,x).map(i=>i.value),['102,5','97,5','92,5']);
 await save(a);
 assert.deepEqual(saved(a,x),{w:102.5,t:'hold',s:[102.5,97.5,92.5]});
 assert.deepEqual(minis(a,x),[false],'Back to one field after saving');
 const e=a.get(`POOL['${x}']`),reps=(e.rmin+(e.rmax||e.rmin))/2;
 assert.equal(a.get(`totalMovedKg({'${x}':{w:100,s:[100,100,92.5]}})`),Math.round(292.5*reps));
 // Nur Tendenz nachgereicht: Satzgewichte bleiben. Danach ohne Abweichung: s ausdrücklich null.
 q(a,x,'.seg button[data-t="up"]').click();await save(a);
 assert.deepEqual(saved(a,x),{w:102.5,t:'up',s:[102.5,97.5,92.5]});
 next(a,x,'100');await save(a);
 assert.deepEqual(saved(a,x),{w:100,t:'hold',s:null});

 // Frühere Gewichte antippen: Wert geht in das Feld des aktuellen Satzes, unbestätigt.
 const t=await start(),old=q(t,x,'.hitem');
 assert.equal(old.tagName,'BUTTON');
 old.click();assert.deepEqual(inputs(t,x).map(i=>i.value),['100'],'Set 1');assert.equal(t.get(`isLogged('${x}')`),false,'Only filled in, not confirmed');
 next(t,x,'110');q(t,x,'.hitem').click();
 assert.deepEqual(inputs(t,x).map(i=>i.value),['110','100'],'Set 2 is filled, set 1 stays');
 next(t,x);assert.deepEqual(minis(t,x),[true,true,false]);
 q(t,x,'.hitem').click();assert.deepEqual(inputs(t,x).map(i=>i.value),['110','100','100'],'Set 3');
 // Steht der Cursor in einem anderen Satz, gilt dieser.
 inputs(t,x)[0].focus();q(t,x,'.hitem').click();assert.deepEqual(inputs(t,x).map(i=>i.value),['100','100','100']);
 inputs(t,x)[0].blur();assert.equal(t.get(`isLogged('${x}')`),true,'Leaving the field confirms the correction');
 // Alle Sätze abgeschlossen: Antippen ändert nichts mehr.
 const z=await start(),vals=()=>inputs(z,x).map(i=>i.value),chip=()=>q(z,x,'[data-suggest-ex]');
 chip().click();assert.deepEqual(vals(),['100'],'Suggestion fills set 1');
 next(z,x,'110');chip().click();assert.deepEqual(vals(),['110','100'],'Suggestion fills the active set 2, not set 1');
 next(z,x,'111');next(z,x,'112');assert.deepEqual(minis(z,x),[true,true,true]);
 chip().click();q(z,x,'.hitem').click();assert.deepEqual(vals(),['110','111','112'],'Confirmed sets stay');
 inputs(z,x)[1].focus();chip().click();assert.deepEqual(vals(),['110','100','112'],'Unless the cursor is in that field');
 z.get(`setSpec('${x}',{sets:1})`);z.get(`delete drafts['${x}']`);z.get('rebuildAll()');
 next(z,x,'120');chip().click();q(z,x,'.hitem').click();assert.deepEqual(vals(),['120'],'Single confirmed set stays');

 // Leer + Enter übernimmt den Satz davor; nicht eingetragene Sätze ebenso.
 const b=await start();
 next(b,x,'100');next(b,x,'90');next(b,x);
 assert.deepEqual(inputs(b,x).map(i=>i.value),['100','90','90']);
 const b2=await start();
 next(b2,x,'100');next(b2,x,'90');await save(b2);
 assert.deepEqual(saved(b2,x),{w:100,t:'hold',s:[100,90,90]});
 // Gleiche Werte: kein s. Satz 1 leeren verwirft alles.
 const b3=await start();
 next(b3,x,'100');next(b3,x);next(b3,x);await save(b3);
 assert.deepEqual(saved(b3,x),{w:100,t:'hold'});
 next(b3,x,'100');next(b3,x,'90');put(b3,inputs(b3,x)[0],'');
 assert.deepEqual(minis(b3,x),[false]);assert.equal(b3.get(`!!(drafts['${x}']||{}).s`),false);

 // Feld verlassen (z. B. Pausenuhr antippen) bestätigt wie Enter; leer verlassen ändert nichts.
 const v=await start();
 main(v,x,'100');assert.deepEqual(minis(v,x),[true,false]);
 fire(v,inputs(v,x)[1],'change');assert.deepEqual(minis(v,x),[true,false]);
 put(v,inputs(v,x)[1],'95');fire(v,inputs(v,x)[1],'change');assert.deepEqual(minis(v,x),[true,true,false]);

 // Tendenz nach dem ersten Satz: die übrigen bekommen ihr Gewicht vom letzten Training, die Karte schließt.
 const m=await start();
 next(m,x,'100');
 q(m,x,'.seg button[data-t="up"]').click();
 assert.deepEqual(inputs(m,x).map(i=>i.value),['100','100','100']);
 assert.equal(q(m,x).classList.contains('is-celebrating')||q(m,x).classList.contains('is-collapsed'),true,'Trend closes');

 // Tippfehler in einem Satz wird vor dem Speichern gemeldet.
 const c=await start();
 next(c,x,'100');next(c,x,'10');await save(c);
 assert.equal(c.w.document.getElementById('confirm-dialog').open,true);

 // Weniger Sätze: überzählige Werte entfallen; ein Satz: nur das normale Feld.
 const d=await start();
 next(d,x,'100');next(d,x,'100');next(d,x,'90');
 d.get(`setSpec('${x}',{sets:2})`);d.get('rebuildAll()');
 assert.deepEqual(minis(d,x),[true,true]);assert.equal(d.get(`saveEntry('${x}').s`),undefined);
 d.get(`setSpec('${x}',{sets:1})`);d.get('rebuildAll()');
 assert.deepEqual(minis(d,x),[false]);

 // Log: Sätze sichtbar, Korrektur des Hauptgewichts zieht gleiche Sätze mit.
 const f=await run({local:[{date:'2026-10-01',dayId:'total',entries:{[exercise]:{w:100,t:'hold',s:[100,100,90]}}}]});
 f.get('renderLog()');
 const row=f.w.document.querySelector('.log-row'),inp=row.querySelector('input');
 assert.match(row.textContent,/100 \/ 100 \/ 90 kg/);
 inp.value='105';fire(f,inp,'blur');
 assert.deepEqual(JSON.parse(JSON.stringify(f.get(`sessions[0].entries['${exercise}']`))),{w:105,t:'hold',s:[105,105,90]});
 // Übernommener Vorschlag: nur Verlassen lässt ihn blau, Enter bestätigt ihn.
 const g=await start(),logged=()=>g.get(`isLogged('${x}')`);
 g.w.document.getElementById('prefill-total').click();
 inputs(g,x)[0].focus();inputs(g,x)[0].blur();assert.equal(logged(),false,'Leaving keeps the suggestion unconfirmed');
 next(g,x);assert.equal(logged(),true,'Enter confirms the suggestion');assert.deepEqual(minis(g,x),[true,false]);
 const k=await start();
 next(k,x);assert.equal(k.get(`isLogged('${x}')`),false,'Empty field is not logged');
 q(k,x,'.suggest').click();next(k,x);assert.equal(k.get(`isLogged('${x}')`),true);
 console.log('PASS set weights');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
