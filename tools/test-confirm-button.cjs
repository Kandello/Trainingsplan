// Einloggen nur über den Check-Knopf: Tendenz wählt nur aus.
const assert=require('node:assert/strict'),{run,exercise,secondExercise}=require('./test.cjs');
const q=(a,id,sel)=>a.w.document.querySelector(`[data-ex="${id}"]${sel?' '+sel:''}`);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const type=(a,id,v)=>{const i=q(a,id,'.wfield input');i.value=v;i.dispatchEvent(new a.w.Event('input',{bubbles:true}));};
const trend=(a,id,t)=>q(a,id,`.seg button[data-t="${t}"]`).click();
const logged=(a,id)=>a.get(`isLogged('${id}')`);
const title=a=>a.w.document.getElementById('summary-title-total').textContent;
const record={date:'2026-10-01',dayId:'total',entries:{[exercise]:{w:45,t:'hold'},[secondExercise]:{w:60,t:'down'}}};
const pull='tb-pullups';
(async()=>{
 const a=await run({local:[record]});a.get('showTab("total")');
 assert.ok(q(a,exercise,'.ex-body > .ex-confirm:last-child'),'Check button is the last child of .ex-body');
 assert.equal(q(a,exercise,'.ex-confirm').getAttribute('aria-pressed'),'false');
 assert.equal(q(a,exercise,'.ex-confirm').getAttribute('aria-label'),'Eintragen — '+a.get(`POOL['${exercise}'].n`));
 assert.equal(q(a,exercise,'.ex-confirm path').getAttribute('pathLength'),'1');

 // Tendenz wählt nur aus.
 type(a,exercise,'50');trend(a,exercise,'up');
 assert.equal(logged(a,exercise),false);
 assert.equal(q(a,exercise).classList.contains('is-done'),false);
 assert.equal(title(a),'0 von 7 bestätigt');
 // Check loggt ein.
 q(a,exercise,'.ex-confirm').click();
 assert.equal(logged(a,exercise),true);assert.equal(a.get(`drafts['${exercise}'].t`),'up');
 assert.equal(title(a),'1 von 7 bestätigt');
 assert.equal(q(a,exercise,'.ex-confirm').classList.contains('is-on'),true);
 assert.equal(q(a,exercise,'.ex-confirm').getAttribute('aria-pressed'),'true');

 // Ohne Tendenz: Halten.
 type(a,secondExercise,'12,5');q(a,secondExercise,'.ex-confirm').click();
 assert.equal(a.get(`drafts['${secondExercise}'].t`),'hold');assert.equal(logged(a,secondExercise),true);
 assert.equal(q(a,secondExercise,'.seg button[data-t="hold"]').getAttribute('aria-checked'),'true');

 // Feld leer, Vorschlag vorhanden: wird übernommen.
 const b=await run({local:[record]});b.get('showTab("total")');
 const ph=b.get(`placeholderOf('${exercise}')`);
 q(b,exercise,'.ex-confirm').click();
 assert.equal(b.get(`drafts['${exercise}'].w`),ph);assert.equal(b.get(`drafts['${exercise}'].auto`),undefined);
 assert.equal(logged(b,exercise),true);
 // Ohne Verlauf: nichts, Fokus aufs Feld.
 assert.equal(b.get(`suggestionOf('${pull}')`),null);
 const other=b.get(`DAYS.filter(function(d){return d.id==='total'})[0].ex.filter(function(e){return !e.bodyweight&&!e.empty&&suggestionOf(e.id)===null})[0].id`);
 q(b,other,'.ex-confirm').click();
 assert.equal(logged(b,other),false);
 assert.equal(b.w.document.activeElement,q(b,other,'.wfield input'),'Focus goes to weight field');
 // Körpergewicht ohne Gewicht.
 q(b,pull,'.ex-confirm').click();assert.equal(b.get(`confirmedEntry('${pull}').w`),0);

 // Zurücknehmen: Karte bleibt offen, kein Goldrahmen, kein spätes Zuklappen.
 const c=await run({local:[record]});c.get('showTab("total")');
 type(c,exercise,'40');trend(c,exercise,'up');q(c,exercise,'.ex-confirm').click();
 assert.equal(q(c,exercise).classList.contains('is-celebrating'),true);
 await wait(200);q(c,exercise,'.ex-confirm').click();
 assert.equal(logged(c,exercise),false);
 assert.equal(q(c,exercise).classList.contains('is-collapsed'),false);
 assert.equal(q(c,exercise).classList.contains('is-celebrating'),false);
 await wait(1900);assert.equal(q(c,exercise).classList.contains('is-collapsed'),false,'No late folding');
 // Gleiche Tendenz abwählen nimmt das Einloggen zurück.
 q(c,exercise,'.ex-confirm').click();assert.equal(logged(c,exercise),true);
 trend(c,exercise,'up');assert.equal(c.get(`drafts['${exercise}'].ok`),undefined);assert.equal(logged(c,exercise),false);

 // Enter loggt nicht ein.
 type(c,secondExercise,'30');trend(c,secondExercise,'up');
 q(c,secondExercise,'.wfield input').dispatchEvent(new c.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
 assert.equal(logged(c,secondExercise),false);

 // Körpergewicht bleibt eingetragen, wenn das +kg-Feld geleert wird.
 type(c,pull,'5');q(c,pull,'.ex-confirm').click();assert.equal(logged(c,pull),true);
 type(c,pull,'');assert.equal(logged(c,pull),true,'Bodyweight stays logged after clearing');

 // Entwurf aus alter Version bleibt eingeloggt und wird nicht nachgefragt.
 const d=await run({local:[record],drafts:{[exercise]:{w:'50',t:'up'}}});
 assert.equal(logged(d,exercise),true);assert.equal(d.get(`openEntriesOf(dayById("total")).length`),0);

 // Speichern mit Gewicht + Tendenz ohne Check: Nachfrage, danach gespeichert.
 const e=await run({local:[record]});e.get('showTab("total")');
 type(e,exercise,'50');trend(e,exercise,'up');
 e.get('saveDay(dayById("total"))');
 assert.equal(e.w.document.getElementById('confirm-dialog').open,true,'Incomplete prompt opens');
 e.w.document.querySelector('#confirm-yes').click();
 await wait(50);
 assert.equal(e.get(`sessions.filter(function(s){return s.date===todayISO()})[0].entries['${exercise}'].t`),'up');
 // Übernommener Vorschlag: der Check entfernt auto/sug, nach dem Zurücknehmen wird nachgefragt statt still verworfen.
 const f=await run({local:[record]});f.get('showTab("total")');
 f.w.document.getElementById('prefill-total').click();
 assert.equal(f.get(`drafts['${exercise}'].auto`),true);
 q(f,exercise,'.ex-confirm').click();
 assert.equal(logged(f,exercise),true);
 assert.equal(f.get(`drafts['${exercise}'].auto`),undefined,'Check clears auto');
 assert.equal(f.get(`drafts['${exercise}'].sug`),undefined,'Check clears sug');
 q(f,exercise,'.ex-confirm').click();
 assert.equal(logged(f,exercise),false);
 assert.ok(f.get(`openEntriesOf(dayById("total")).map(function(e){return e.id})`).includes(exercise),'Unchecked card counts as open, not dropped');

 // Korrektur an einem eingeloggten Gewicht bleibt eingeloggt (Feld leeren, neu tippen).
 type(f,secondExercise,'60');q(f,secondExercise,'.ex-confirm').click();assert.equal(logged(f,secondExercise),true);
 type(f,secondExercise,'');assert.equal(logged(f,secondExercise),false,'Empty field shows unlogged');
 type(f,secondExercise,'62,5');
 assert.equal(logged(f,secondExercise),true,'Correction stays logged');
 assert.equal(f.get(`drafts['${secondExercise}'].w`),'62,5');

 [a,b,c,d,e,f].forEach(x=>x.dom.window.close());
 console.log('PASS: check button logs, trend only selects, legacy drafts stay logged');
})().catch(e=>{console.error(e);process.exitCode=1;});
