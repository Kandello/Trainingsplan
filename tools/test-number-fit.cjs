// Zahlen in Gewichtsfeldern und Verlauf sind auf keiner Breite abgeschnitten oder umbrochen;
// der Übergang von Satz zu Satz läuft ohne Springen der Nachbarn.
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
   const card=p.locator('[data-ex="tb-lying-leg-curl"]');
   for(const glass of [true,false]){
    await p.evaluate(g=>document.documentElement.classList.toggle('box-color',!g),glass);
    for(const sets of [2,3,4,5]){
     await card.locator('.spec-chip').click();await p.locator('#spec-fields input').first().fill(String(sets));await p.keyboard.press('Enter');
     for(const v of ['80','102,5','102,25','1234,567']){
      await card.locator('.wfield input').first().fill('');
      for(let step=0;step<sets;step++){
       await card.locator('.wfield input').last().fill(step%2?'102,25':v);await p.keyboard.press('Enter');
       await p.evaluate(()=>document.getAnimations().forEach(a=>{try{a.finish()}catch(e){}}));
       await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
       const r=await card.evaluate(e=>{
        const bad=[];
        /* Echte Textbreite: Zahl mit Schrift und Ziffernsatz des Feldes in ein freies Element setzen. */
        const width=(el,text)=>{const cs=getComputedStyle(el),s=document.createElement('span');s.textContent=text;s.style.cssText='position:absolute;visibility:hidden;white-space:nowrap';for(const k of ['fontFamily','fontSize','fontWeight','letterSpacing','fontVariantNumeric'])s.style[k]=cs[k];document.body.append(s);const w=s.getBoundingClientRect().width;s.remove();return w;};
        const f=[...e.querySelectorAll('.wfield')];
        f.forEach((el,i)=>{const n=el.querySelector('input'),t=n.value||n.placeholder,w=width(n,t);if(w>n.clientWidth+.5)bad.push([i,t,w,n.clientWidth]);if(parseFloat(getComputedStyle(n).fontSize)<(t==='1234,567'?10:12))bad.push([i,t,'small',getComputedStyle(n).fontSize]);});
        for(const el of e.querySelectorAll('.hitem')){const k=el.querySelector('.hkg');if(width(k,k.textContent)>el.clientWidth+.5||k.getClientRects().length!==1)bad.push(['hist',k.textContent]);}
        const rects=f.map(el=>el.getBoundingClientRect()),seg=e.querySelector('.seg').getBoundingClientRect();
        const hit=rects.some(r=>r.right>seg.left&&r.left<seg.right&&r.bottom>seg.top&&r.top<seg.bottom);
        return {bad,n:f.length,mini:f.filter(x=>x.classList.contains('is-mini')).length,hit,over:e.scrollWidth>e.clientWidth||document.documentElement.scrollWidth>innerWidth};
       });
       const at=JSON.stringify({width,glass,sets,v,step,r});
       assert.deepEqual(r.bad,[],at);assert.equal(r.n,Math.min(sets,step+2),at);assert.equal(r.mini,step+1,at);assert.equal(r.over||r.hit,false,at);
       if(process.env.SHOT&&glass&&v==='102,5')await p.screenshot({path:`${process.env.SHOT}/n-${width}-${sets}-${step}.png`});
      }
     }
    }
   }
   /* Übergang Bild für Bild (3 Sätze, 384 px): Tendenz-Knöpfe stehen still, Summe der Breiten bleibt gleich. */
   if(width===384){
    await p.evaluate(()=>document.documentElement.classList.remove('box-color'));
    await card.locator('.spec-chip').click();await p.locator('#spec-fields input').first().fill('3');await p.keyboard.press('Enter');
    await card.locator('.wfield input').first().fill('');await card.locator('.wfield input').first().fill('100');await p.keyboard.press('Enter');await p.waitForTimeout(900);
    await card.locator('.wfield input').last().fill('95');
    await p.evaluate(()=>{const e=document.querySelector('[data-ex="tb-lying-leg-curl"]');window.F=[];const t0=performance.now();const tick=()=>{const f=[...e.querySelectorAll('.wfield')];F.push({t:performance.now()-t0,n:f.length,w:f.map(x=>+x.getBoundingClientRect().width.toFixed(1)),l:f.map(x=>x.offsetWidth),seg:e.querySelector('.seg').getBoundingClientRect().left,h:e.offsetHeight,o:+getComputedStyle(f.at(-1)).opacity});if(performance.now()-t0<900)requestAnimationFrame(tick);};requestAnimationFrame(tick);});
    await p.keyboard.press('Enter');await p.waitForTimeout(1000);
    const F=await p.evaluate(()=>F),run=F.filter(f=>f.n===3);
    const w1=run.map(f=>f.w[1]);
    assert.ok(run.length>5,'Frames');assert.ok(w1.every((w,i)=>!i||w<=w1[i-1]+.6),'Shrinks steadily '+w1);
    assert.ok(new Set(w1.map(Math.round)).size>4,'Animated '+w1);
    assert.equal(new Set(F.map(f=>Math.round(f.seg))).size,1,'Trend buttons stand still');assert.equal(new Set(F.map(f=>f.h)).size,1,'Card height is steady');
    const sum=run.map(f=>f.l[1]+f.l[2]);assert.ok(Math.max(...sum)-Math.min(...sum)<=2,'Width is handed over '+sum);
    assert.equal(run.at(-1).o,1);
    assert.equal(await p.evaluate(()=>document.querySelectorAll('.is-stepping').length),0);
   }
   await c.close();
  }));
  console.log('PASS number fit: 320-412 px, 2-5 sets, up to 1234,567');
 }catch(e){console.error(e.message);process.exitCode=1;}finally{await browser.close();server.close();}
});
