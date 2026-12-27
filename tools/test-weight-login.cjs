// Einloggen ohne Check-Knopf: Gewicht + Enter (bzw. Feld verlassen) loggt ein (grün),
// Tendenz ist optional. Zugeklappt wird erst mit Gewicht UND Tendenz.
// Speichern fragt nie nach: fehlende Tendenz = Halten, fehlendes Gewicht = Vorgewicht.
const assert=require('node:assert/strict'),{run,exercise,secondExercise}=require('./test.cjs');
const q=(a,id,sel)=>a.w.document.querySelector(`[data-ex="${id}"]${sel?' '+sel:''}`);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const type=(a,id,v)=>{const i=q(a,id,'.wfield input');i.value=v;i.dispatchEvent(new a.w.Event('input',{bubbles:true}));};
const commit=(a,id,v)=>{type(a,id,v);q(a,id,'.wfield input').dispatchEvent(new a.w.Event('change',{bubbles:true}));};
// Bestätigt die übrigen Sätze mit Enter.
const finish=(a,id)=>{for(let k=0;k<9&&!a.get(`isFinished('${id}')`);k++)[...a.w.document.querySelectorAll(`[data-ex="${id}"] .wfield input`)].at(-1).dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));};
const trend=(a,id,t)=>q(a,id,`.seg button[data-t="${t}"]`).click();
const logged=(a,id)=>a.get(`isLogged('${id}')`);
const title=a=>a.w.document.getElementById('summary-title-total').textContent;
const dlg=a=>a.w.document.getElementById('confirm-dialog');
const saved=(a,id)=>JSON.parse(JSON.stringify(a.get(`sessions.filter(function(s){return s.date===todayISO()})[0].entries['${id}']`)||null));
const record={date:'2026-10-01',dayId:'total',entries:{[exercise]:{w:45,t:'hold'},[secondExercise]:{w:60,t:'down'}}};
const pull='tb-pullups';
(async()=>{
 const a=await run({local:[record]});a.get('showTab("total")');
 assert.equal(a.w.document.querySelector('.ex-confirm'),null,'No check button');

 // Tippen allein loggt nicht ein (blau), erst Enter/Verlassen (change).
 type(a,exercise,'50');
 assert.equal(logged(a,exercise),false);
 assert.equal(q(a,exercise,'.wfield').classList.contains('is-sug'),true,'Blue while typing');
 q(a,exercise,'.wfield input').dispatchEvent(new a.w.Event('change',{bubbles:true}));
 assert.equal(logged(a,exercise),true,'Weight + Enter logs');
 assert.equal(q(a,exercise,'.wfield').classList.contains('is-done'),true,'Field turns green');
 assert.equal(title(a),'0 von 7 bestätigt','One set is not the whole exercise');
 finish(a,exercise);assert.equal(title(a),'1 von 7 bestätigt','Counts after the last set');
 // Ohne Tendenz kein Zuklappen, keine Feier.
 await wait(50);
 assert.equal(q(a,exercise).classList.contains('is-celebrating'),false,'No celebration without trend');
 assert.equal(q(a,exercise).classList.contains('is-collapsed'),false,'Stays open without trend');
 // Tendenz dazu: Goldrahmen, dann zu.
 trend(a,exercise,'up');
 assert.equal(logged(a,exercise),true);
 assert.equal(q(a,exercise).classList.contains('is-celebrating'),true,'Weight + trend celebrates');
 await wait(1900);
 assert.equal(q(a,exercise).classList.contains('is-collapsed'),true,'Folds after weight + trend');

 // Erst Tendenz, dann Gewicht + Enter: klappt auch zu.
 trend(a,secondExercise,'down');
 assert.equal(logged(a,secondExercise),false,'Trend alone does not log');
 assert.equal(q(a,secondExercise).classList.contains('is-celebrating'),false);
 commit(a,secondExercise,'62,5');
 assert.equal(logged(a,secondExercise),true);
 assert.equal(q(a,secondExercise).classList.contains('is-celebrating'),false,'Waits for the last set');
 finish(a,secondExercise);
 assert.equal(q(a,secondExercise).classList.contains('is-celebrating'),true);

 // Neu tippen nimmt das Grün weg, bis wieder Enter.
 const b=await run({local:[record]});b.get('showTab("total")');
 commit(b,exercise,'50');type(b,exercise,'52');
 assert.equal(logged(b,exercise),false,'Editing is unconfirmed');
 q(b,exercise,'.wfield input').dispatchEvent(new b.w.Event('change',{bubbles:true}));
 assert.equal(logged(b,exercise),true);
 // Leeres Feld + Enter: nicht eingeloggt.
 commit(b,secondExercise,'');assert.equal(logged(b,secondExercise),false);
 // Tendenz abwählen lässt das Gewicht eingeloggt.
 trend(b,exercise,'up');trend(b,exercise,'up');
 assert.equal(logged(b,exercise),true,'Removing trend keeps weight logged');
 // Körpergewicht: Tendenz genügt (+0 kg).
 trend(b,pull,'up');assert.equal(logged(b,pull),true,'Bodyweight logged by trend');

 // Speichern ohne Nachfrage: fehlende Tendenz = Halten.
 const c=await run({local:[record]});c.get('showTab("total")');
 commit(c,exercise,'50');
 c.w.document.getElementById('save-total').click();await wait(50);
 assert.equal(dlg(c).open,false,'No question');
 assert.deepEqual(saved(c,exercise),{w:50,t:'hold'});
 // Nur Tendenz: Vorgewicht.
 const d=await run({local:[record]});d.get('showTab("total")');
 trend(d,secondExercise,'up');
 assert.equal(d.w.document.getElementById('save-total').disabled,false);
 d.w.document.getElementById('save-total').click();await wait(50);
 assert.equal(dlg(d).open,false,'No question');
 assert.deepEqual(saved(d,secondExercise),{w:60,t:'up'});
 // Übernommener Vorschlag (blau) mit Tendenz: Vorgewicht, nicht der Vorschlag.
 const e=await run({local:[record]});e.get('showTab("total")');
 e.w.document.getElementById('prefill-total').click();
 trend(e,exercise,'up');
 assert.equal(logged(e,exercise),false,'Suggestion stays blue');
 e.w.document.getElementById('save-total').click();await wait(50);
 assert.equal(dlg(e).open,false);
 assert.deepEqual(saved(e,exercise),{w:45,t:'up'});
 assert.deepEqual(saved(e,secondExercise),{w:60,t:'hold'});
 // Entwurf aus alter Version (Gewicht + Tendenz + ok) bleibt eingeloggt.
 const f=await run({local:[record],drafts:{[exercise]:{w:'50',t:'up'}}});
 assert.equal(logged(f,exercise),true);

 [a,b,c,d,e,f].forEach(x=>x.dom.window.close());
 console.log('PASS: weight + Enter logs (green), trend optional, folds only with both, save never asks');
})().catch(e=>{console.error(e);process.exitCode=1;});
