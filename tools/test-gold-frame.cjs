// Bestätigte Übung: 1 s goldener Rahmen, dann 0,6 s Zuklappen. Jede neue Absicht bricht ab.
const assert=require('node:assert/strict'),{run,exercise,secondExercise}=require('./test.cjs');
const q=(a,id,sel)=>a.w.document.querySelector(`[data-ex="${id}"]${sel?' '+sel:''}`);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const confirm=(a,id)=>{const i=q(a,id,'.wfield input');i.value='40';i.dispatchEvent(new a.w.Event('input',{bubbles:true}));q(a,id,'.seg button[data-t="up"]').click();i.dispatchEvent(new a.w.Event('change',{bubbles:true}));};
(async()=>{
 const a=await run({local:[{date:'2026-10-01',dayId:'total',entries:{[exercise]:{w:45,t:'hold'},[secondExercise]:{w:60,t:'down'}}}]});a.get('showTab("total")');

 // Tippt man während des Goldrahmens auf den Kopf, klappt die Karte sofort zu.
 confirm(a,exercise);
 assert.equal(q(a,exercise).classList.contains('is-celebrating'),true);
 await wait(300);q(a,exercise,'.ex-head').click();
 assert.equal(q(a,exercise).classList.contains('is-collapsed'),true,'Head tap collapses at once');
 assert.equal(q(a,exercise).classList.contains('is-celebrating'),false);
 await wait(1900);assert.equal(q(a,exercise).classList.contains('is-collapsed'),true,'No late reopening');

 // Wer das Feld während des Goldrahmens wieder antippt, behält die Karte offen.
 confirm(a,secondExercise);
 await wait(300);q(a,secondExercise,'.wfield input').focus();
 assert.equal(q(a,secondExercise).classList.contains('is-celebrating'),false,'Focus cancels the gold frame');
 await wait(1900);
 assert.equal(q(a,secondExercise).classList.contains('is-collapsed'),false,'Card stays open after focus');
 assert.equal(q(a,secondExercise,'.ex-more').inert,false);

 // Ohne Bewegung (Systemeinstellung) klappt sie wie bisher sofort zu.
 const b=await run({local:[{date:'2026-10-01',dayId:'total',entries:{[exercise]:{w:45,t:'hold'},[secondExercise]:{w:60,t:'down'}}}]});
 b.w.matchMedia=()=>({matches:true,addEventListener(){},removeEventListener(){}});
 b.get('showTab("total")');confirm(b,exercise);
 assert.equal(q(b,exercise).classList.contains('is-collapsed'),true,'Reduced motion: immediate');
 assert.equal(q(b,exercise).classList.contains('is-celebrating'),false);
 a.dom.window.close();b.dom.window.close();
 console.log('PASS: gold frame 1 s then 0.6 s fold; head tap and refocus cancel; reduced motion folds at once');
})().catch(e=>{console.error(e);process.exitCode=1;});
