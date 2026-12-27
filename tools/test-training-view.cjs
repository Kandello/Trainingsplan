// Trainingsansicht: Vorschlag aus Tendenz, Ein-Tipp-Bestätigung, zugeklappte
// Karten, Speicherleiste erst am Ende (✕ blendet sie nur aus), Verwerfen mit Rückfrage.
const assert=require('node:assert/strict'),{run,exercise,secondExercise}=require('./test.cjs');
const pull='tb-pullups';
const history=[
 {date:'2026-10-01',dayId:'total',entries:{[exercise]:{w:45,t:'hold'},[secondExercise]:{w:60,t:'down'}}},
 {date:'2026-10-08',dayId:'total',entries:{[exercise]:{w:47.5,t:'up'},[secondExercise]:{w:62,t:'down'}}}
];
const q=(a,id,sel)=>a.w.document.querySelector(`[data-ex="${id}"]${sel?' '+sel:''}`);
function type(a,id,value,commit){const i=q(a,id,'.wfield input');i.value=value;i.dispatchEvent(new a.w.Event('input',{bubbles:true}));if(commit)i.dispatchEvent(new a.w.Event('change',{bubbles:true}));}
// Bestätigt die übrigen Sätze mit Enter.
const finish=(a,id)=>{for(let k=0;k<9&&!a.get(`isFinished('${id}')`);k++)[...a.w.document.querySelectorAll(`[data-ex="${id}"] .wfield input`)].at(-1).dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));};
(async()=>{
 const a=await run({local:history});a.get('showTab("total")');
 // Suggestion: last weight + last increase for "up", minus it for "down".
 assert.equal(a.get(`JSON.stringify(suggestionOf('${exercise}'))`),JSON.stringify({w:50,t:'up'}));
 assert.equal(a.get(`suggestionOf('${secondExercise}').w`),60,'Down uses the last increase as step');
 assert.equal(q(a,exercise,'.wfield input').placeholder,'50');
 assert.equal(q(a,exercise,'[data-trend-ex]').textContent,'▲');
 assert.equal(q(a,exercise,'.suggest-kg').textContent,'50');
 assert.equal(q(a,exercise,'.ex-plan'),null,'The original plan weight is hidden once there is history');
 q(a,exercise,'.suggest').click();
 assert.equal(a.get(`drafts['${exercise}'].w`),'50');assert.equal(a.get(`isLogged('${exercise}')`),false,'A taken suggestion needs a trend');
 // Weight + trend logs the exercise and collapses the card.
 q(a,exercise,'.seg button[data-t="up"]').click();q(a,exercise,'.wfield input').dispatchEvent(new a.w.Event('change',{bubbles:true}));
 assert.equal(a.get(`isLogged('${exercise}')`),true);assert.equal(q(a,exercise,'.wfield').classList.contains('is-done'),true,'Green indicator');
 // First 1 s gold frame around the open card, then 0.6 s folding, then collapsed.
 assert.equal(q(a,exercise).classList.contains('is-celebrating'),true,'Gold frame runs first');
 assert.equal(q(a,exercise).classList.contains('is-collapsed'),false,'Card stays open during the gold frame');
 assert.ok(q(a,exercise,'.ex-gold rect'),'Gold frame drawn as SVG');
 await new Promise(r=>setTimeout(r,1050));
 assert.equal(q(a,exercise).classList.contains('is-closing'),true,'Folding starts after 1 s');
 assert.equal(q(a,exercise,'.ex-more').inert,true);
 await new Promise(r=>setTimeout(r,650));
 assert.equal(q(a,exercise).classList.contains('is-collapsed'),true);
 assert.equal(q(a,exercise).classList.contains('is-closing'),false);
 assert.equal(q(a,exercise,'.ex-sum').textContent,'50 kg ▲');
 assert.equal(q(a,exercise,'.ex-more').inert,true);
 // Tapping the head opens it again, tapping again closes it.
 q(a,exercise,'.ex-sum').click();assert.equal(q(a,exercise).classList.contains('is-collapsed'),false);
 q(a,exercise,'.ex-head').click();assert.equal(q(a,exercise).classList.contains('is-collapsed'),true);
 // Trend first, then weight: collapses when the field is left, not while typing.
 q(a,secondExercise,'.seg button[data-t="hold"]').click();q(a,secondExercise,'.wfield input').focus();type(a,secondExercise,'6');
 assert.equal(q(a,secondExercise).classList.contains('is-collapsed'),false,'The card stays open while typing');
 type(a,secondExercise,'60',true);finish(a,secondExercise);assert.equal(a.get(`isLogged('${secondExercise}')`),true);
 assert.equal(q(a,secondExercise).classList.contains('is-collapsed'),false,'Gold frame first after leaving the field');
 await new Promise(r=>setTimeout(r,2050));
 assert.equal(q(a,secondExercise).classList.contains('is-collapsed'),true);
 // Unconfirmed cards fold too; collapsed, the entered weight shows as a pill.
 q(a,pull,'.ex-head').click();assert.equal(q(a,pull).classList.contains('is-collapsed'),true,'Unconfirmed card folds on head tap');
 assert.equal(q(a,pull,'.ex-sum').hidden,true,'No pill without a weight');
 q(a,pull,'.ex-head').click();assert.equal(q(a,pull).classList.contains('is-collapsed'),false);
 type(a,pull,'5');q(a,pull,'.ex-head').click();
 assert.equal(q(a,pull,'.ex-sum').hidden,false);assert.equal(q(a,pull,'.ex-sum').textContent,'+5 kg');
 assert.equal(q(a,pull,'.ex-sum').classList.contains('is-sug'),true,'Unconfirmed pill is blue');
 q(a,pull,'.ex-sum').click();assert.equal(q(a,pull).classList.contains('is-collapsed'),false,'Pill tap opens it again');
 assert.equal(q(a,pull,'.ex-sum').hidden,true,'Open unconfirmed card has no pill');
 type(a,pull,'');
 // Body weight: the trend alone confirms.
 q(a,pull,'.seg button[data-t="up"]').click();q(a,pull,'.seg button[data-t="hold"]').click();assert.equal(a.get(`saveEntry('${pull}').w`),0);
 assert.equal(a.w.document.getElementById('summary-title-total').textContent,'3 von 7 bestätigt');
 // The save bar waits for the last exercise; until then saving and discarding are quiet links.
 const el=id=>a.w.document.getElementById(id+'-total');
 assert.equal(el('bar').hidden,true);assert.equal(el('early').hidden,false);
 // Discarding asks first; undo restores everything.
 const answer=async yes=>{el('discard').click();a.w.document.getElementById(yes?'confirm-yes':'confirm-no').click();await a.settle();};
 await answer(false);assert.equal(a.get('hasTrainingInput("total")'),true,'No keeps the training');
 await answer(true);assert.equal(a.get('hasTrainingInput("total")'),false);assert.equal(a.get('ui.activeTraining'),null);
 const t=a.w.document.getElementById('toast');assert.equal(t.classList.contains('has-action'),true);
 assert.equal(el('early').hidden,true);
 t.querySelector('.toast-action').click();
 assert.equal(a.get(`drafts['${exercise}'].w`),'50');assert.equal(a.get('ui.activeTraining.dayId'),'total');
 assert.equal(q(a,exercise).classList.contains('is-collapsed'),true,'Restored confirmed cards are collapsed again');
 // All exercises finished: the bar appears. ✕ only hides it, nothing is lost.
 const before=a.get('JSON.stringify(drafts)');
 a.get(`dayById('total').ex.forEach(e=>{drafts[e.id]=drafts[e.id]||{w:'20',t:'hold',ok:true};});updateSaveBar('total')`);
 assert.equal(el('bar').hidden,false);assert.equal(el('early').hidden,true);
 const all=a.get('JSON.stringify(drafts)');el('close').click();
 assert.equal(a.get('JSON.stringify(drafts)'),all,'✕ keeps every entry');
 assert.equal(el('bar').hidden,true);assert.equal(el('early').hidden,false,'Saving stays reachable');
 a.get(`drafts=JSON.parse(${JSON.stringify(before)});updateSaveBar('total')`);
 // Saving resets the cards.
 a.get('saveDay(dayById("total"))');await a.settle();
 assert.equal(q(a,exercise).classList.contains('is-collapsed'),false);assert.equal(q(a,exercise,'.ex-sum').hidden,true);
 assert.equal(q(a,exercise,'.wfield input').placeholder,'52,5','The new suggestion follows the saved trend');
 a.dom.window.close();

 // Untouched suggestions are saved with the previous weight (not dropped);
 // a weight without trend is saved as hold, without asking.
 const b=await run({local:history});b.get('showTab("total")');
 b.w.document.getElementById('prefill-total').click();
 type(b,secondExercise,'61');
 b.get('saveDay(dayById("total"))');await b.settle();
 assert.equal(b.w.document.getElementById('confirm-dialog').open,false,'No question');
 const saved=JSON.parse(b.get(`JSON.stringify(findSession("total",todayISO()))`));
 assert.deepEqual(Object.keys(saved.entries).sort(),[exercise,secondExercise].sort(),'Confirmed suggestion and touched exercise are saved');
 assert.deepEqual(saved.entries[secondExercise],{w:61,t:'hold'});
 assert.equal(b.get('hasTrainingInput("total")'),false);
 // One button edits sets and repetitions together.
 assert.equal(q(b,exercise,'.spec-chip').textContent,'2×6–8');
 q(b,exercise,'.spec-chip').click();
 const inputs=b.w.document.querySelectorAll('#spec-fields input');assert.equal(inputs.length,3);
 inputs[0].value='3';inputs[1].value='8';inputs[2].value='10';
 inputs[2].dispatchEvent(new b.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
 assert.equal(b.get(`POOL['${exercise}'].sets`),3);assert.equal(b.get(`POOL['${exercise}'].rmax`),10);
 assert.equal(q(b,exercise,'.spec-chip').textContent,'3×8–10');
 // Collapsed head shows sets x reps, in sync with the chip (also after a spec change).
 assert.equal(q(b,exercise,'.ex-head .ex-name + .ex-head-reps').textContent,q(b,exercise,'.ex-tags .spec-chip').textContent);
 assert.equal(q(b,exercise,'.ex-head-reps').textContent,'3×8–10');
 b.dom.window.close();
 console.log('PASS: trend suggestion/step, weight+trend logging, green indicator, save without asking, combined sets/reps, collapsible cards, body weight, discard with undo, reset after saving');
})().catch(e=>{console.error(e);process.exitCode=1;});
