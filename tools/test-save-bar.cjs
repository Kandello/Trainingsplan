// Speicherleiste: liegt mit und ohne Android-Tastenleiste unter der letzten Karte, nie darüber.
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
  const p=await (await browser.newContext({viewport:{width:384,height:780},hasTouch:true,serviceWorkers:'block'})).newPage(),cdp=await p.context().newCDPSession(p);
  await p.goto('http://127.0.0.1:'+server.address().port);await p.locator('[data-overview-day="total"]').click();await p.waitForTimeout(900);
  await p.evaluate(()=>{document.getElementById('bar-total').hidden=false;document.getElementById('early-total').hidden=true;});
  for(const bottom of [0,48,90])for(const glass of [true,false]){
   await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{bottom,bottomMax:bottom}});
   await p.evaluate(g=>document.documentElement.classList.toggle('box-color',!g),glass);
   const gap=await p.evaluate(()=>{const v=document.querySelector('.view.is-active'),c=[...v.querySelectorAll('.ex')].at(-1);return v.querySelector('.save-bar').getBoundingClientRect().top-c.getBoundingClientRect().bottom;});
   assert.ok(gap>=12,`Gap ${gap} px, inset ${bottom}, glass ${glass}`);
  }
  console.log('PASS save bar below the last card');
 }catch(e){console.error(e.message);process.exitCode=1;}finally{await browser.close();server.close();}
});
