// Zahlen in Gewichtsfeld, Satz-Kästchen und Verlauf sind auf keiner Breite abgeschnitten oder umbrochen.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
function mockFirebase(){
 const user={uid:'qa-user',email:'test@example.test',isAnonymous:false},auth={currentUser:user},listeners=[];
 const records=[{date:'2026-09-30',dayId:'total',entries:{'tb-lying-leg-curl':{w:1102.25,t:'hold',s:[1102.25,102.5,97.125]}}}];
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
  await Promise.all([320,360,384,412].map(async width=>{
   const c=await browser.newContext({viewport:{width,height:780},deviceScaleFactor:2,hasTouch:true,serviceWorkers:'block'}),p=await c.newPage();
   await p.goto('http://127.0.0.1:'+server.address().port);await p.locator('[data-overview-day="total"]').click();await p.waitForTimeout(900);
   const card=p.locator('[data-ex="tb-lying-leg-curl"]'),main=card.locator('.wfield input');
   for(const glass of [true,false]){
    await p.evaluate(g=>document.documentElement.classList.toggle('box-color',!g),glass);
    for(const sets of [2,3,4,5]){
     await card.locator('.spec-chip').click();await p.locator('#spec-fields input').first().fill(String(sets));await p.keyboard.press('Enter');
     for(const v of ['80','102,5','102,25','1234,567']){
      await main.fill(v);await main.press('Enter');
      await card.locator('.setbox').first().fill('102,25');
      await p.waitForTimeout(60);
      const r=await card.evaluate(e=>{
       const bad=[],sizes=[];
       /* Echte Textbreite: Zahl mit Schrift und Ziffernsatz des Feldes in ein freies Element setzen. */
       const width=(el,text)=>{const cs=getComputedStyle(el),s=document.createElement('span');s.textContent=text;s.style.cssText='position:absolute;visibility:hidden;white-space:nowrap';for(const k of ['fontFamily','fontSize','fontWeight','letterSpacing','fontVariantNumeric'])s.style[k]=cs[k];document.body.append(s);const w=s.getBoundingClientRect().width;s.remove();return w;};
       for(const el of e.querySelectorAll('.wfield input,.setbox')){const t=el.value||el.placeholder,w=width(el,t);if(w>el.clientWidth+.5)bad.push([el.className||'main',t,w,el.clientWidth]);if(el.matches('.setbox'))sizes.push(parseFloat(getComputedStyle(el).fontSize));}
       for(const el of e.querySelectorAll('.hitem')){const k=el.querySelector('.hkg');if(width(k,k.textContent)>el.clientWidth+.5||k.getClientRects().length!==1)bad.push(['hist',k.textContent]);}
       return {bad,n:sizes.length,min:Math.min(...sizes),over:e.scrollWidth>e.clientWidth||document.documentElement.scrollWidth>innerWidth};
      });
      const at=JSON.stringify({width,glass,sets,v,r});
      assert.deepEqual(r.bad,[],at);assert.equal(r.n,sets-1,at);assert.equal(r.over,false,at);
      assert.ok(r.min>=(v==='1234,567'?7:width<360?9:11),'Readable '+at);
      if(process.env.SHOT&&glass&&v==='102,5')await p.screenshot({path:`${process.env.SHOT}/n-${width}-${sets}.png`});
     }
    }
   }
   await c.close();
  }));
  console.log('PASS number fit: 320-412 px, 2-5 sets, up to 1234,567');
 }catch(e){console.error(e.message);process.exitCode=1;}finally{await browser.close();server.close();}
});
