// Einheit speichern: weißes Fenster mit Gesamtgewicht statt kurzer Meldung.
const assert=require('node:assert/strict'),{run,exercise,secondExercise}=require('./test.cjs');
const q=(a,id,sel)=>a.w.document.querySelector(`[data-ex="${id}"]${sel?' '+sel:''}`);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const type=(a,id,v)=>{const i=q(a,id,'.wfield input');i.value=v;i.dispatchEvent(new a.w.Event('input',{bubbles:true}));};
const doc=a=>a.w.document;
(async()=>{
 const a=await run({local:[{date:'2026-10-01',dayId:'total',entries:{[exercise]:{w:45,t:'hold'}}}]});a.get('showTab("total")');
 // Rechnung: 50 kg x 2 Sätze x (6+8)/2 = 700.
 assert.equal(a.get(`totalMovedKg({'${exercise}':{w:50}})`),700);
 assert.equal(a.get(`totalMovedKg({'${exercise}':{w:50},'tb-pullups':{w:0}})`),700,'Bodyweight adds 0');
 assert.equal(a.get(`totalMovedKg({'${exercise}':{w:null},'tb-pullups':{w:0}})`),0);
 assert.equal(a.get(`totalMovedKg({'${exercise}':{w:50},'unknown-ex':{w:30}})`),700,'Unknown exercise adds 0');
 assert.equal(a.get(`totalMovedKg({})`),0);

 // Speichern: Fenster erscheint erst nach 350 ms.
 type(a,exercise,'50');q(a,exercise,'.wfield input').dispatchEvent(new a.w.Event('change',{bubbles:true}));
 a.get('saveDay(DAYS.filter(function(d){return d.id==="total"})[0])');
 const win=doc(a).getElementById('save-window');
 assert.ok(win,'#save-window exists');
 assert.equal(win.classList.contains('on'),false,'Not shown at once');
 await wait(450);
 assert.equal(win.classList.contains('on'),true);
 assert.equal(win.getAttribute('role'),'status');
 const day=a.get('todayISO()').split('-');
 assert.equal(win.querySelector('.save-line1').textContent,'Training gespeichert · '+day[2]+'.'+day[1]+'.'+day[0]);
 assert.equal(win.querySelector('.save-kg').textContent,'700');
 assert.equal(win.querySelector('.save-big').textContent.replace(/\s+/g,' ').trim(),'700 kg bewegt');
 assert.equal(win.querySelector('.save-line3').textContent,'1 von 7 Übungen');
 assert.ok(/700 kg bewegt/.test(win.querySelector('.save-sr').textContent));
 assert.ok(!/gespeichert/.test(doc(a).getElementById('toast').textContent),'No save toast');
 win.click();
 assert.equal(win.classList.contains('on'),false,'Tap closes');

 // Körpergewicht: kein NaN.
 type(a,secondExercise,'40');q(a,secondExercise,'.wfield input').dispatchEvent(new a.w.Event('change',{bubbles:true}));
 q(a,'tb-pullups','.seg button[data-t="hold"]').click();
 a.get('saveDay(DAYS.filter(function(d){return d.id==="total"})[0])');
 await wait(450);
 const kg=win.querySelector('.save-kg').textContent;
 assert.ok(!/NaN/.test(win.textContent),'No NaN');
 assert.equal(kg,'560');
 assert.equal(win.querySelector('.save-line3').textContent,'2 von 7 Übungen');
 // Tausendertrennung wie im Deutschen.
 a.get('showSaveWindow({date:"2026-12-03",kg:12340,count:3,total:7})');
 await wait(450);
 assert.equal(win.querySelector('.save-kg').textContent,'12.340');
 assert.equal(win.querySelector('.save-line1').textContent,'Training gespeichert · 03.12.2026');
 // Zweites Fenster ersetzt das erste.
 a.get('showSaveWindow({date:"2026-12-04",kg:5,count:1,total:7})');
 await wait(450);
 assert.equal(doc(a).querySelectorAll('#save-window').length,1);
 assert.equal(win.querySelector('.save-kg').textContent,'5');
 // Nach 6 s verschwindet es.
 await wait(6100);
 assert.equal(win.classList.contains('on'),false,'Closes after 6 s');
 console.log('PASS: save window shows total weight, count and date; bodyweight counts 0; tap and timer close it');
})().catch(e=>{console.error(e);process.exitCode=1;});
