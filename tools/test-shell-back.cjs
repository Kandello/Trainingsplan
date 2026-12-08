// Android-Hülle: window.minmaxBack geht direkt einen Schritt zurück (ohne
// Verlauf) und meldet, ob es etwas zu tun gab.
const assert=require('node:assert/strict'),{run,exercise}=require('./test.cjs');
const local=[{date:'2026-09-30',dayId:'total',entries:{[exercise]:{w:50,t:'hold'}}}];
(async()=>{
 const a=await run({local});
 a.get('showTab("total")');
 a.get('openDayHistory(DAYS.find(d=>d.id==="total"))');
 const open=()=>a.w.document.querySelectorAll('dialog[open]').length;
 assert.ok(open()>0);
 assert.equal(a.w.minmaxBack(),true,'Closes the dialog');assert.equal(open(),0);assert.equal(a.get('ui.tab'),'total');
 assert.equal(a.w.minmaxBack(),true,'Training -> overview');assert.equal(a.get('ui.tab'),'overview');
 assert.equal(a.w.minmaxBack(),false,'Nothing left on the overview');assert.equal(a.get('ui.tab'),'overview');
 a.dom.window.close();
 console.log('PASS: minmaxBack closes dialogs, returns to the overview, reports false when there is nothing left');
})().catch(e=>{console.error(e);process.exitCode=1;});
