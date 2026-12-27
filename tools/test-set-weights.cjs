// Gewicht je Satz: Das Gewichtsfeld ist Satz 1, daneben ein Kästchen je weiterem Satz.
// Leer gilt das Gewicht von Satz 1; gespeichert wird s nur bei Abweichung.
const assert=require('node:assert/strict'),{run,exercise,secondExercise}=require('./test.cjs');
const q=(a,id,sel)=>a.w.document.querySelector(`[data-ex="${id}"]${sel?' '+sel:''}`);
const boxes=(a,id)=>[...a.w.document.querySelectorAll(`[data-ex="${id}"] .setbox`)];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const fire=(a,el,t)=>el.dispatchEvent(new a.w.Event(t,{bubbles:true}));
const put=(a,el,v)=>{el.value=v;fire(a,el,'input');};
const main=(a,id,v)=>{const i=q(a,id,'.wfield input');put(a,i,v);fire(a,i,'change');};
const saved=(a,id)=>JSON.parse(JSON.stringify(a.get(`sessions.filter(function(s){return s.date===todayISO()})[0].entries['${id}']`)||null));
const save=async a=>{a.w.document.getElementById('save-total').click();await wait(30);};
const record={date:'2026-10-01',dayId:'total',entries:{[exercise]:{w:100,t:'hold'},[secondExercise]:{w:60,t:'down'}}};
const start=async()=>{const a=await run({local:[record]});a.get('showTab("total")');a.get(`setSpec('${exercise}',{sets:3})`);a.get('rebuildAll()');return a;};
(async()=>{
 const a=await start(),hidden=()=>q(a,exercise,'.ex-sets').hidden;
 // Erst nach dem Gewicht, eine Eingabe je Satz, vorbelegt mit Satz 1.
 assert.equal(hidden(),true);
 main(a,exercise,'100');
 assert.equal(hidden(),false);
 assert.equal(boxes(a,exercise).length,2,'3 sets: field + 2 boxes');
 assert.deepEqual(boxes(a,exercise).map(b=>b.placeholder),['100','100']);
 // Einzelner Satz: bleibt eingeloggt, Karte bleibt offen, übersteht Neuaufbau.
 put(a,boxes(a,exercise)[1],'92,5');
 assert.equal(a.get(`isLogged('${exercise}')`),true);
 assert.equal(q(a,exercise).classList.contains('is-collapsed'),false);
 a.get('rebuildAll()');
 assert.deepEqual(boxes(a,exercise).map(b=>b.value),['','92,5']);
 await save(a);
 assert.deepEqual(saved(a,exercise),{w:100,t:'hold',s:[100,100,92.5]});
 assert.equal(hidden(),true,'Cleared after saving');
 assert.equal(a.get(`lastWeight('${exercise}')`),100,'Main weight drives history');
 const e=a.get(`POOL['${exercise}']`),reps=(e.rmin+(e.rmax||e.rmin))/2;
 assert.equal(a.get(`totalMovedKg({'${exercise}':{w:100,s:[100,100,92.5]}})`),Math.round(292.5*reps));
 // Nur Tendenz nachgereicht: Satzgewichte bleiben.
 q(a,exercise,'.seg button[data-t="up"]').click();await save(a);
 assert.deepEqual(saved(a,exercise),{w:100,t:'up',s:[100,100,92.5]});
 // Neu ohne Abweichung: s ausdrücklich null (Cloud führt zusammen).
 main(a,exercise,'100');await save(a);
 assert.deepEqual(saved(a,exercise),{w:100,t:'hold',s:null});

 // Gleiche Werte: kein s. Hauptgewicht leeren verwirft die Sätze.
 const b=await start();
 main(b,exercise,'100');put(b,boxes(b,exercise)[0],'100');await save(b);
 assert.deepEqual(saved(b,exercise),{w:100,t:'hold'});
 main(b,exercise,'100');put(b,boxes(b,exercise)[0],'90');main(b,exercise,'');
 assert.equal(q(b,exercise,'.ex-sets').hidden,true);
 assert.equal(b.get(`!!(drafts['${exercise}']||{}).s`),false);

 // Tippfehler in einem Satz wird vor dem Speichern gemeldet.
 const c=await start();
 main(c,exercise,'100');put(c,boxes(c,exercise)[1],'10');await save(c);
 assert.equal(c.w.document.getElementById('confirm-dialog').open,true);

 // Weniger Sätze: weniger Kästchen und Werte; ein Satz: keine.
 const d=await start();
 main(d,exercise,'100');put(d,boxes(d,exercise)[1],'90');
 d.get(`setSpec('${exercise}',{sets:2})`);d.get('rebuildAll()');
 assert.equal(boxes(d,exercise).length,1);
 assert.equal(d.get(`saveEntry('${exercise}').s`),undefined);
 d.get(`setSpec('${exercise}',{sets:1})`);d.get('rebuildAll()');
 assert.equal(q(d,exercise,'.ex-sets').hidden,true);

 // Log: Sätze sichtbar, Korrektur des Hauptgewichts zieht gleiche Sätze mit.
 const f=await run({local:[{date:'2026-10-01',dayId:'total',entries:{[exercise]:{w:100,t:'hold',s:[100,100,90]}}}]});
 f.get('renderLog()');
 const row=f.w.document.querySelector('.log-row'),inp=row.querySelector('input');
 assert.match(row.textContent,/100 \/ 100 \/ 90 kg/);
 inp.value='105';fire(f,inp,'blur');
 assert.deepEqual(JSON.parse(JSON.stringify(f.get(`sessions[0].entries['${exercise}']`))),{w:105,t:'hold',s:[105,105,90]});
 // Übernommener Vorschlag: nur Verlassen lässt ihn blau, Enter bestätigt ihn und öffnet die Kästchen.
 const g=await start(),logged=()=>g.get(`isLogged('${exercise}')`);
 g.w.document.getElementById('prefill-total').click();
 const gi=()=>q(g,exercise,'.wfield input'),enter=()=>gi().dispatchEvent(new g.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
 gi().focus();gi().blur();assert.equal(logged(),false,'Leaving keeps the suggestion unconfirmed');
 gi().focus();enter();assert.equal(logged(),true,'Enter confirms the suggestion');
 assert.equal(q(g,exercise,'.wfield').classList.contains('is-done'),true);
 assert.equal(q(g,exercise,'.ex-sets').hidden,false);
 // Auch über den Vorschlags-Knopf; ein leeres Feld bleibt unbestätigt.
 const k=await start();
 q(k,exercise,'.wfield input').dispatchEvent(new k.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
 assert.equal(k.get(`isLogged('${exercise}')`),false,'Empty field is not logged');
 q(k,exercise,'.suggest').click();
 q(k,exercise,'.wfield input').dispatchEvent(new k.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
 assert.equal(k.get(`isLogged('${exercise}')`),true);
 // Enter führt durch die Sätze: bestätigen, nächstes Kästchen; erst nach dem letzten zuklappen.
 const m=await start(),active=()=>m.w.document.activeElement,press=()=>active().dispatchEvent(new m.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 q(m,exercise,'.seg button[data-t="up"]').click();
 q(m,exercise,'.wfield input').focus();put(m,active(),'100');press();
 assert.equal(m.get(`isLogged('${exercise}')`),true,'Enter logs set 1');
 assert.equal(active(),boxes(m,exercise)[0],'Enter moves to set 2');
 assert.equal(q(m,exercise).classList.contains('is-celebrating'),false,'No folding between sets');
 put(m,active(),'95');press();
 assert.equal(active(),boxes(m,exercise)[1],'Enter moves to set 3');
 put(m,active(),'90');press();
 assert.notEqual(active(),boxes(m,exercise)[1],'Last Enter leaves the field');
 assert.equal(q(m,exercise).classList.contains('is-celebrating')||q(m,exercise).classList.contains('is-collapsed'),true,'Folds after the last set');
 assert.deepEqual(JSON.parse(JSON.stringify(m.get(`saveEntry('${exercise}')`))),{w:100,t:'up',s:[100,95,90]});
 console.log('PASS set weights');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
