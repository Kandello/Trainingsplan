// Glaslicht: liegt in jeder Kachel, wandert beim Scrollen, steht bei „Bewegung reduzieren“ still.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
function mockFirebase(){
 const user={uid:'qa-user',email:'test@example.test',isAnonymous:false},auth={currentUser:user},listeners=[];
 const records=[{date:'2026-09-30',dayId:'total',entries:{'tb-lying-leg-curl':{w:50,t:'hold'}}}];
 let plan={plans:[],spec:{},exercises:{},order:{},updatedAt:1},callback;
 const delay=()=>new Promise(r=>setTimeout(r,80));
 const snap=p=>({metadata:{fromCache:false,hasPendingWrites:false},data:()=>plan,forEach:fn=>records.forEach(v=>fn({data:()=>v}))});
 const deliver=l=>{l.fn(snap(l.path));};
 return {
  getApps:()=>[],initializeApp:options=>({options}),initializeFirestore:()=>({}),persistentLocalCache:()=>({}),persistentMultipleTabManager:()=>({}),
  getAuth:()=>auth,getRedirectResult:async()=>null,onAuthStateChanged:(a,fn)=>{callback=fn;setTimeout(()=>fn(user),80);},
  collection:(db,...p)=>p.join('/'),doc:(db,...p)=>p.join('/'),serverTimestamp:()=>123,
  getDocsFromServer:async p=>{await delay();return snap(p);},getDocFromServer:async p=>{await delay();return snap(p);},
  setDoc:async(p,v)=>{if(!p.endsWith('/sessions'))plan=v;listeners.forEach(deliver);},
  onSnapshot:(p,opts,fn)=>{const l={path:p,fn};listeners.push(l);queueMicrotask(()=>deliver(l));const timer=setTimeout(()=>{if(listeners.includes(l))deliver(l);},80);return ()=>{clearTimeout(timer);const i=listeners.indexOf(l);if(i>=0)listeners.splice(i,1);};}
 };
}
const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace('(function(){','window.MockFirebase=('+mockFirebase.toString()+')();\n(function(){').replace('await import(SDK_URL)','await Promise.resolve(window.MockFirebase)').replace(/\}\)\(\);\s*<\/script>/,'window.__test=e=>eval(e);})();\n</script>');
const server=http.createServer((req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname,f=path.resolve(root,'.'+name);
 if(name==='/'||name==='/index.html'){res.setHeader('Content-Type','text/html');res.end(html);return;}
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':name.endsWith('.jpg')?'image/jpeg':name.endsWith('.webp')?'image/webp':'application/json');res.end(fs.readFileSync(f));
});
server.listen(0,'127.0.0.1',async()=>{
 const browser=await chromium.launch({executablePath:process.env.MINMAX_BROWSER||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try{
  for(const reducedMotion of ['no-preference','reduce']){
   const p=await (await browser.newContext({viewport:{width:384,height:700},hasTouch:true,serviceWorkers:'block',reducedMotion})).newPage();
   await p.goto('http://127.0.0.1:'+server.address().port);await p.locator('[data-overview-day="total"]').waitFor();
   const bare=sel=>p.evaluate(s=>[...document.querySelectorAll(s)].filter(e=>e.querySelectorAll(':scope>.glass-light').length!==1).length,sel);
   assert.equal(await bare('.day-tile,.train-cal'),0,'Start page tiles carry the light');
   /* Startseite: Ohne Scrollen bewegt sich nichts von allein. */
   const pose=()=>p.evaluate(()=>[...document.querySelectorAll('.day-tile>.glass-light,.train-cal>.glass-light')].map(e=>{return ['i','b'].map(n=>{const c=getComputedStyle(e.querySelector(n),'::before');return [c.transform,c.translate,c.opacity].join()}).join()}).join('|'));
   const first=await pose();for(let i=0;i<8;i++){await p.waitForTimeout(100);assert.equal(await pose(),first,'Start page light stays still on its own');}
   await p.locator('[data-overview-day="total"]').click();await p.waitForTimeout(900);
   const shown=()=>p.evaluate(()=>[...document.querySelectorAll('.glass-light')].flatMap(e=>['b','i'].map(n=>+getComputedStyle(e.querySelector(n),'::before').opacity)));
   assert.equal(Math.max(...await shown()),0,'Nothing lies on the tiles at rest');
   assert.equal(await bare('.view.is-active :is(.ex,.training-summary,.prefill,.save-bar)'),0,'Training tiles carry the light');
   /* Schwache Handys: keine Unschärfe je Bild, höchstens zwei kleine bewegte Ebenen je Kachel. */
   assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('.view.is-active :is(.ex,.training-summary,.prefill)')].filter(e=>getComputedStyle(e).backdropFilter!=='none'||e.querySelector(':scope>.glass-light').getAnimations({subtree:true}).length>2||[...e.querySelectorAll('.glass-light :is(b,i)')].some(n=>parseFloat(getComputedStyle(n,'::before').height)>400)).length),0,'Tiles stay cheap to scroll');
   /* Lage des Glanzlichts in der Kachel: wandert beim Scrollen an der oberen Kante entlang. */
   const at=()=>p.evaluate(()=>{const e=document.querySelectorAll('.view.is-active .ex')[1],m=new DOMMatrix(getComputedStyle(e.querySelector('.glass-light i'),'::before').transform);return {x:m.e,y:m.f};});
   const before=await at();await p.evaluate(()=>scrollTo(0,250));await p.waitForTimeout(200);const after=await at();
   assert.equal(Math.max(...await shown()),0,'Jumps made by the app do not light up the tiles');
   /* Echte Fingerbewegung: Licht erscheint, nach dem Anhalten verschwindet es wieder. */
   const cdp=await p.context().newCDPSession(p),finger=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:190,y}]});
   await finger('touchStart',500);for(let i=1;i<=20;i++){await finger('touchMove',500-i*8);await p.waitForTimeout(25);}
   const lit=Math.max(...await shown());await finger('touchEnd');
   if(reducedMotion==='reduce')assert.equal(lit,0,'Reduced motion: no light at all');else assert.ok(lit>.5,`The finger brings out the gloss: ${lit}`);
   await p.waitForFunction(()=>[...document.querySelectorAll('.glass-light')].every(e=>['b','i'].every(n=>+getComputedStyle(e.querySelector(n),'::before').opacity===0)),null,{timeout:4000});
   const dx=Math.abs(after.x-before.x);
   if(reducedMotion==='reduce')assert.deepEqual(after,before,'Reduced motion keeps the light still');
   else{assert.ok(dx>40,`The reflection sweeps across the tile: ${dx}`);assert.ok(Math.abs(after.y)<40,`The reflection stays at the upper edge: ${after.y}`);}
   /* Am Anfang und Ende darf Android die Seite nicht dehnen, sonst verzerrt die Spiegelung. */
   assert.equal(await p.evaluate(()=>[document.documentElement,document.body].map(e=>getComputedStyle(e).overscrollBehaviorY).join()),'none,none');
   assert.equal(await p.evaluate(()=>fetch('assets/spiegelung.webp').then(r=>r.ok)),true,'Reflection image is there');
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),384,'The light never widens the page');
  }
  console.log('PASS glass light');
 }catch(e){console.error(e.message);process.exitCode=1;}finally{await browser.close();server.close();}
});
