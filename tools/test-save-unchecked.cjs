// Speichern: übernommene, nicht abgehakte Vorschläge gehen nicht stumm verloren;
// fehlendes Gewicht wird zum Gewicht vom Training davor.
const assert=require('node:assert/strict'),{run,exercise,secondExercise}=require('./test.cjs');
const q=(a,id,sel)=>a.w.document.querySelector(`[data-ex="${id}"]${sel?' '+sel:''}`);
const dlg=a=>a.w.document.getElementById('confirm-dialog');
const yes=a=>a.w.document.getElementById('confirm-yes'),no=a=>a.w.document.getElementById('confirm-no');
const prev={date:'2026-10-01',dayId:'total',entries:{[exercise]:{w:45,t:'hold'},[secondExercise]:{w:60,t:'hold'}}};
(async()=>{
 {
  // Vorschläge übernommen, eine Übung abgehakt, eine nicht: Speichern fragt nach.
  const a=await run({local:[prev]});a.get('showTab("total")');
  a.w.document.getElementById('prefill-total').click();
  q(a,exercise,'.ex-confirm').click();
  const save=a.w.document.getElementById('save-total');
  save.click();await a.settle();
  assert.equal(dlg(a).open,true,'Unchecked suggestions trigger a question');
  assert.match(a.w.document.getElementById('confirm-dlg-body').textContent,new RegExp(a.get(`POOL['${secondExercise}'].n`)));
  no(a).click();await a.settle();
  assert.equal(a.get('sessions.length'),1,'"Zurück" saves nothing');
  save.click();await a.settle();yes(a).click();await a.settle();
  const s=a.get('sessions.find(s=>s.date!=="2026-10-01")');
  assert.deepEqual(JSON.parse(JSON.stringify(s.entries[secondExercise])),{w:60,t:'hold'},'Unchecked suggestion saved as hold');
  assert.deepEqual(JSON.parse(JSON.stringify(s.entries[exercise])),{w:45,t:'hold'});
  a.dom.window.close();
 }
 {
  // Nur übernommene Vorschläge, nichts abgehakt: Speichern ist möglich und fragt.
  const a=await run({local:[prev]});a.get('showTab("total")');
  a.w.document.getElementById('prefill-total').click();
  const save=a.w.document.getElementById('save-total');
  assert.equal(save.disabled,false,'Save is enabled with only suggestions');
  save.click();await a.settle();assert.equal(dlg(a).open,true);
  yes(a).click();await a.settle();
  assert.equal(Object.keys(a.get('sessions.find(s=>s.date!=="2026-10-01").entries')).length,2);
  a.dom.window.close();
 }
 {
  // Nur Tendenz, kein Gewicht: Gewicht vom Training davor.
  const a=await run({local:[prev]});a.get('showTab("total")');
  q(a,exercise,'.seg button[data-t="up"]').click();
  a.w.document.getElementById('save-total').click();await a.settle();
  yes(a).click();await a.settle();
  const s=a.get('sessions.find(s=>s.date!=="2026-10-01")');
  assert.equal(s.entries[exercise].w,45,'Missing weight = previous weight');assert.equal(s.entries[exercise].t,'up');
  a.dom.window.close();
 }
 {
  // Alte Einträge ohne Gewicht: Verlauf zeigt das Gewicht vom Training davor, nicht 0.
  const old={date:'2026-10-09',dayId:'total',entries:{[exercise]:{w:null,t:'hold'}}};
  const a=await run({local:[prev,old]});a.get('showTab("total")');
  a.get('openDayHistory(DAYS.find(d=>d.id==="total"))');
  const row=[...a.w.document.querySelectorAll('#dayhist-body tbody tr')].find(r=>r.querySelector('th').textContent===a.get(`POOL['${exercise}'].n`));
  const cells=[...row.querySelectorAll('td')].map(td=>td.firstChild&&td.firstChild.nodeValue);
  assert.equal(cells[0],'45','Shows previous weight instead of 0');
  a.dom.window.close();
 }
 console.log('PASS: unchecked suggestions ask before saving, missing weight takes the previous one (save and history)');
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
