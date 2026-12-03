// Bereichswechsel: kein Aufblitzen nach dem Übergang, Richtung stimmt, Dauer ≈ 0,7 s.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
function mockFirebase(){
 const user={uid:'qa-user',email:'test@example.test',isAnonymous:false},auth={currentUser:user},listeners=[];
 const records=[{date:'2026-09-30',dayId:'total',entries:{'tb-lying-leg-curl':{w:50,t:'hold'}}}];
 let plan={plans:[],spec:{},exercises:{},order:{},updatedAt:1},callback,events=0;
 const delay=()=>new Promise(r=>setTimeout(r,80));
 const snap=p=>({metadata:{fromCache:false,hasPendingWrites:false},data:()=>plan,forEach:fn=>records.forEach(v=>fn({data:()=>v}))});
 const deliver=l=>{events++;l.fn(snap(l.path));};
 return {
  get events(){return events;},emitPlan:v=>{plan=v;listeners.filter(l=>!l.path.endsWith('/sessions')).forEach(deliver);},
  repeatAuth:()=>callback(user),getApps:()=>[],initializeApp:options=>({options}),initializeFirestore:()=>({}),persistentLocalCache:()=>({}),persistentMultipleTabManager:()=>({}),
  getAuth:()=>auth,getRedirectResult:async()=>null,onAuthStateChanged:(a,fn)=>{callback=fn;setTimeout(()=>fn(user),80);},
  collection:(db,...p)=>p.join('/'),doc:(db,...p)=>p.join('/'),serverTimestamp:()=>123,
  getDocsFromServer:async p=>{await delay();return snap(p);},getDocFromServer:async p=>{await delay();return snap(p);},
  setDoc:async(p,v)=>{assertPath(p);if(!p.endsWith('/sessions'))plan=v;listeners.forEach(deliver);},
  onSnapshot:(p,opts,fn)=>{const l={path:p,fn};listeners.push(l);queueMicrotask(()=>deliver(l));const timer=setTimeout(()=>{if(listeners.includes(l))deliver(l);},80);return ()=>{clearTimeout(timer);const i=listeners.indexOf(l);if(i>=0)listeners.splice(i,1);};}
 };
 function assertPath(p){if(!p.startsWith('users/qa-user/'))throw Error('Unexpected account path');}
}
const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace('(function(){','window.MockFirebase=('+mockFirebase.toString()+')();\n(function(){').replace('await import(SDK_URL)','await Promise.resolve(window.MockFirebase)').replace(/\}\)\(\);\s*<\/script>/,'window.__test=e=>eval(e);})();\n</script>');
const server=http.createServer((req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname,f=path.resolve(root,'.'+name);
 if(name==='/'||name==='/index.html'){res.setHeader('Content-Type','text/html');res.end(html);return;}
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':name.endsWith('.jpg')?'image/jpeg':name.endsWith('.webp')?'image/webp':'application/json');res.end(fs.readFileSync(f));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.MINMAX_BROWSER||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.addInitScript(()=>{localStorage.setItem('trainingsplan.v1.ui',JSON.stringify({minMaxPlanEnabled:true}));});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.waitForTimeout(1200);
  assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('has-vt')),true);
  for(const [to,dir] of [['total','push'],['upper','fwd'],['total','back'],['overview','push-back'],['progress','fwd'],['overview','back']]){
   const r=await page.evaluate(async([to])=>{
    let vt=null,seen=null;const o=document.startViewTransition;
    document.startViewTransition=function(cb){vt=o.call(document,cb);seen=document.documentElement.dataset.vt;return vt;};
    const starts=[];const on=e=>{if(e.target.classList&&e.target.classList.contains('view'))starts.push(e.animationName);};
    document.addEventListener('animationstart',on,true);
    const t0=performance.now();window.__test('goTo("'+to+'")');document.startViewTransition=o;
    await vt.finished;const ms=performance.now()-t0;
    await new Promise(r=>setTimeout(r,400));
    document.removeEventListener('animationstart',on,true);
    const running=document.querySelector('.view.is-active').getAnimations().length;
    return {seen,ms,starts,running,vt:document.documentElement.dataset.vt};
   },[to]);
   assert.equal(r.seen,dir,'direction '+to);
   assert.deepEqual(r.starts,[],'no view animation restarts after the transition ('+to+')');
   assert.equal(r.running,0);assert.equal(r.vt,undefined);
   const push=dir.startsWith('push');
   assert.ok(push?(r.ms>400&&r.ms<900):(r.ms>550&&r.ms<1200),'duration '+dir+' '+Math.round(r.ms)+'ms');
  }
  // Android-Zurück im Training läuft über stepBack() -> goTo("overview"): Schieben zurück.
  await page.evaluate(()=>window.__test('goTo("total")'));await page.waitForTimeout(1200);
  const seenBack=await page.evaluate(async()=>{
   let seen=null;const o=document.startViewTransition;
   document.startViewTransition=function(cb){const v=o.call(document,cb);seen=document.documentElement.dataset.vt;return v;};
   history.back();await new Promise(r=>setTimeout(r,300));document.startViewTransition=o;return seen;
  });
  assert.equal(seenBack,'push-back','history.back() from a training day pushes back');
  console.log('PASS: section transitions without flash after finishing, push/push-back and fwd/back, durations, history.back push-back');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
