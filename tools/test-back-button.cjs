// Android-Zurück im Browser: Chromium überspringt Verlaufseinträge, die eine Seite ohne
// Antippen angelegt hat (History-Manipulation-Intervention). Hier nachgebildet im
// strengsten Fall: Antippen hebt eine einmal gesetzte Markierung nicht wieder auf.
const assert=require('node:assert/strict'),{run}=require('./test.cjs');
function chromiumHistory(w){
 const entries=[{state:null,skip:false}];let idx=0,active=false;
 const h=w.history;
 Object.defineProperty(h,'state',{configurable:true,get:()=>entries[idx].state});
 Object.defineProperty(h,'length',{configurable:true,get:()=>entries.length});
 h.pushState=s=>{entries.splice(idx+1);if(!active)entries[idx].skip=true;entries.push({state:JSON.parse(JSON.stringify(s)),skip:false});idx++;};
 h.replaceState=s=>{entries[idx].state=JSON.parse(JSON.stringify(s));};
 Object.defineProperty(w.navigator,'userActivation',{configurable:true,value:{get isActive(){return active;},get hasBeenActive(){return true;}}});
 return {
  // Zurück-Taste des Handys: springt über markierte Einträge; davor gibt es nichts mehr → App verlassen.
  back(){let j=idx-1;while(j>=0&&entries[j].skip)j--;if(j<0)return 'verlassen';idx=j;w.dispatchEvent(new w.PopStateEvent('popstate',{state:entries[idx].state}));return 'app';},
  tap(el){active=true;try{el.dispatchEvent(new w.Event('pointerup',{bubbles:true}));el.click();}finally{active=false;}},
  get entries(){return entries;}
 };
}
(async()=>{
 let H;const a=await run({local:[{date:'2026-10-01',dayId:'total',entries:{'tb-lying-leg-curl':{w:45,t:'hold'}}}],setup:w=>{H=chromiumHistory(w);}});
 await a.settle();const d=a.w.document,tab=()=>a.get('ui.tab');
 if(tab()!=='overview'){a.get('goTo("overview",{history:false})');}
 // Tag öffnen, zurück zur Übersicht, weitere Zurück bleiben in der App.
 H.tap(d.querySelector('[data-overview-day="total"]'));assert.equal(tab(),'total');
 assert.equal(H.back(),'app','Back from a training day stays in the app');assert.equal(tab(),'overview');
 assert.equal(H.back(),'app','Second back without tapping stays in the app');
 // Nach erneutem Antippen ist der Schutz wieder voll da.
 H.tap(d.querySelector('[data-overview-day="upper"]'));assert.equal(tab(),'upper');
 assert.equal(H.back(),'app');assert.equal(tab(),'overview');
 assert.equal(H.back(),'app');assert.equal(H.back(),'app','Three backs in a row stay in the app');
 // Ein offenes Fenster schliesst Zurück, ohne die App zu verlassen.
 H.tap(d.querySelector('[data-overview-day="total"]'));
 H.tap(d.getElementById('menu-btn')||d.querySelector('[aria-haspopup="dialog"]'));
 const open=()=>[...d.querySelectorAll('dialog[open]')].length;
 if(open()){assert.equal(H.back(),'app');assert.equal(open(),0,'Back closes the dialog');}
 // Viele Runden aus Antippen und Zurück: Der Verlauf wächst nicht immer weiter.
 const cycle=()=>{H.tap(d.querySelector('[data-overview-day="total"]'));H.back();H.back();};
 cycle();const len=H.entries.length;for(let i=0;i<20;i++){cycle();assert.equal(tab(),'overview');}
 assert.equal(H.entries.length,len,'History length stays bounded');
 a.dom.window.close();
 console.log('PASS: Android back stays inside the app even when the browser skips entries added without a tap');
})().catch(e=>{console.error(e);process.exitCode=1;});
