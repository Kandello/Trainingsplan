// Auf- und Zuklappen ohne Layout pro Bild: Beschneiden + Verschieben, Abbruch springt sauber, nichts bleibt hängen.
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
/* Hilfen im Browser: Karten, Warten per Abfrage statt fester Pausen, Prüfen auf hängende Reste. */
function helpers(){
 const frame=()=>new Promise(r=>requestAnimationFrame(()=>r()));
 const T=window.T={
  list:()=>document.querySelector('.view[data-view="total"] .ex-list'),
  cards:()=>[...T.list().querySelectorAll(':scope > .ex:not(.ex-empty)')],
  card:i=>T.cards()[i],
  /* Alles, was beim Klappen verschoben wird: Karten darunter und was nach der Liste folgt. */
  movers:()=>{const out=[...T.list().children];for(let el=T.list().nextElementSibling;el;el=el.nextElementSibling)out.push(el);return out;},
  tap:card=>card.querySelector('.ex-name').click(),
  async until(fn,ms){const t0=performance.now();while(!fn()){if(performance.now()-t0>ms)return false;await frame();}return true;},
  async idle(ms){return T.until(()=>document.getAnimations().length===0,ms||3000);},
  leftovers(){
   const bad=[];
   T.movers().forEach((el,i)=>{
    if(el.getAnimations().length)bad.push('animation on mover '+i);
    const st=getComputedStyle(el);
    if(st.transform!=='none')bad.push('transform on mover '+i+': '+st.transform);
    if(el.classList.contains('ex')&&st.clipPath!=='none')bad.push('clip-path on card '+i+': '+st.clipPath);
   });
   T.cards().forEach((c,i)=>{c.querySelectorAll('.ex-head > *, .ex-more-in').forEach(el=>{if(el.getAnimations().length)bad.push('animation in card '+i+' on '+el.className);if(el.getAttribute('style'))bad.push('inline style left in card '+i+' on '+el.className+': '+el.getAttribute('style'));});});
   return bad;
  }
 };
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.MINMAX_BROWSER||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  // Das Glaslicht hängt am Scrollen und endet nie; hier zählen nur zeitgesteuerte Animationen.
  await page.addInitScript(()=>{const all=document.getAnimations.bind(document);document.getAnimations=()=>all().filter(a=>a.timeline===document.timeline);});
  await page.addInitScript(()=>{localStorage.setItem('trainingsplan.v1.ui',JSON.stringify({minMaxPlanEnabled:true}));});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.waitForFunction(()=>window.__test&&document.querySelector('.view[data-view="total"] .ex-list > .ex'),null,{timeout:10000});
  /* Anmeldung und Abgleich bauen die Seiten noch einmal auf (wie in test-transition.cjs abwarten). */
  await page.waitForTimeout(1200);
  await page.evaluate(helpers);
  await page.evaluate(()=>window.__test('showTab("total")'));
  await page.waitForFunction(()=>window.__test('ui.tab')==='total'&&!!T.card(1).offsetParent,null,{timeout:5000});
  /* Vorwärmen läuft im Leerlauf (spätestens nach 600 ms) und dauert 120 ms. */
  await page.waitForTimeout(900);
  assert.equal(await page.evaluate(()=>T.idle()),true,'warm-up finishes');
  assert.ok(await page.evaluate(()=>T.cards().length>=4),'enough cards');

  // 1) Kopf antippen: Klappen läuft als Animation an der Karte, nicht als Layout-Übergang.
  const fold=await page.evaluate(async()=>{
   const card=T.card(1),below=T.card(2),reps=card.querySelector('.ex-head-reps');
   const t0=performance.now();T.tap(card);
   const r={cardAnims:card.getAnimations().length,belowAnims:below.getAnimations().length,repsAnims:reps.getAnimations().length,collapsedAtOnce:card.classList.contains('is-collapsed')};
   r.collapsed=await T.until(()=>card.classList.contains('is-collapsed'),3000);r.ms=performance.now()-t0;
   r.idle=await T.idle();r.left=T.leftovers();r.repsShown=getComputedStyle(reps).display!=='none';
   return r;
  });
  assert.ok(fold.cardAnims>0,'card animates (clip) right after the tap');
  assert.ok(fold.belowAnims>0,'next card is shifted by an animation');
  assert.ok(fold.repsAnims>0,'head reps fade in while folding');
  assert.equal(fold.collapsedAtOnce,false,'is-collapsed is set only when the fold settles');
  assert.equal(fold.collapsed,true,'card ends collapsed');
  assert.ok(fold.ms>=430&&fold.ms<=700,'manual fold duration '+Math.round(fold.ms)+'ms');
  assert.equal(fold.idle,true);assert.deepEqual(fold.left,[]);assert.equal(fold.repsShown,true);

  // 2) Aufklappen: Klasse fällt sofort, Inhalt blendet ein.
  const open=await page.evaluate(async()=>{
   const card=T.card(1);T.tap(card);
   const r={removedAtOnce:!card.classList.contains('is-collapsed'),anims:card.getAnimations().length,innerAnims:card.querySelector('.ex-more-in').getAnimations().length};
   r.idle=await T.idle();r.left=T.leftovers();r.open=!card.classList.contains('is-collapsed');r.inert=card.querySelector('.ex-more').inert;
   return r;
  });
  assert.equal(open.removedAtOnce,true,'opening removes is-collapsed at once');
  assert.ok(open.anims>0&&open.innerAnims>0,'opening animates clip and content');
  assert.equal(open.idle,true);assert.deepEqual(open.left,[]);assert.equal(open.open,true);assert.equal(open.inert,false);

  // 3) Review Focus 3: Kopf antippen, während das Zuklappen läuft → sauber offen, nichts hängt.
  const focus3=await page.evaluate(async()=>{
   const card=T.card(1);T.tap(card);
   await new Promise(r=>setTimeout(r,100));
   const mid=card.getAnimations().length;T.tap(card);
   await new Promise(r=>setTimeout(r,700));
   return {mid,open:!card.classList.contains('is-collapsed'),inert:card.querySelector('.ex-more').inert,running:document.getAnimations().length,left:T.leftovers()};
  });
  assert.ok(focus3.mid>0,'fold was running at the second tap');
  assert.equal(focus3.open,true,'second tap during the fold leaves the card open');
  assert.equal(focus3.inert,false);assert.equal(focus3.running,0,'no running animations');assert.deepEqual(focus3.left,[]);

  // Umgekehrt: Antippen während des Aufklappens → sauber zu.
  const reverse=await page.evaluate(async()=>{
   const card=T.card(1);T.tap(card);await T.idle();
   T.tap(card);await new Promise(r=>setTimeout(r,100));T.tap(card);
   await new Promise(r=>setTimeout(r,700));
   const r={collapsed:card.classList.contains('is-collapsed'),running:document.getAnimations().length,left:T.leftovers()};
   T.tap(card);await T.idle();return r;
  });
  assert.equal(reverse.collapsed,true,'tap during opening folds back');assert.equal(reverse.running,0);assert.deepEqual(reverse.left,[]);

  // 4) settleAll und rebuildAll mitten im Klappen: Endzustand sofort, keine Reste.
  const settle=await page.evaluate(async()=>{
   const card=T.card(1);T.tap(card);await new Promise(r=>setTimeout(r,120));
   window.__test('CardFold.settleAll()');
   const r={collapsed:card.classList.contains('is-collapsed'),left:T.leftovers()};
   T.tap(card);await new Promise(r=>setTimeout(r,120));
   window.__test('rebuildAll()');
   r.afterRebuild=T.leftovers();r.running=document.getAnimations().filter(a=>a.effect&&a.effect.target&&a.effect.target.closest&&a.effect.target.closest('.ex-list')).length;
   return r;
  });
  assert.equal(settle.collapsed,true,'settleAll lands in the target state');
  assert.deepEqual(settle.left,[]);assert.deepEqual(settle.afterRebuild,[]);assert.equal(settle.running,0);
  await page.evaluate(()=>T.idle());

  // 4b) Gewichts-Pill bei eingetipptem, nicht eingeloggtem Gewicht: nur zugeklappt sichtbar → blendet ein/aus statt zu springen.
  const pill=await page.evaluate(async()=>{
   const card=T.card(3),sum=card.querySelector('.ex-sum'),input=card.querySelector('.wfield input');
   input.value='30';input.dispatchEvent(new Event('input',{bubbles:true}));
   const fades=()=>sum.getAnimations().some(a=>a.effect.getKeyframes().some(k=>'opacity' in k));
   const r={hiddenOpen:sum.hidden,h0:card.offsetHeight};
   T.tap(card);
   r.h1=card.offsetHeight;r.foldFades=fades();r.foldOpacity=+getComputedStyle(sum).opacity;
   await T.idle();
   r.collapsed=card.classList.contains('is-collapsed');r.shownCollapsed=!sum.hidden&&getComputedStyle(sum).display!=='none';r.styleAfterFold=sum.getAttribute('style');
   T.tap(card);
   r.openFades=fades();r.openDisplay=getComputedStyle(sum).display;r.openOpacity=+getComputedStyle(sum).opacity;
   await T.idle();
   r.hiddenAfterOpen=sum.hidden;r.displayAfterOpen=getComputedStyle(sum).display;r.styleAfterOpen=sum.getAttribute('style');r.left=T.leftovers();
   input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));
   return r;
  });
  assert.equal(pill.hiddenOpen,true,'pill hidden while open and unlogged');
  assert.equal(pill.h1,pill.h0,'card height does not jump on the first frame');
  assert.equal(pill.foldFades,true,'pill fades in while folding');
  assert.ok(pill.foldOpacity<0.5,'pill not at full opacity in the open head ('+pill.foldOpacity+')');
  assert.equal(pill.collapsed,true);assert.equal(pill.shownCollapsed,true,'pill visible when collapsed');assert.equal(pill.styleAfterFold,null,'no inline style after folding');
  assert.equal(pill.openFades,true,'pill fades out while opening');
  assert.notEqual(pill.openDisplay,'none','pill does not vanish at once');assert.ok(pill.openOpacity>0.5,'pill starts opaque when opening ('+pill.openOpacity+')');
  assert.equal(pill.hiddenAfterOpen,true);assert.equal(pill.displayAfterOpen,'none');assert.equal(pill.styleAfterOpen,null,'no inline style after opening');assert.deepEqual(pill.left,[]);
  await page.evaluate(()=>T.idle());

  // 5) Nach dem Einloggen: Goldrahmen 1 s, dann Zuklappen 0,6 s über dieselbe Technik.
  const gold=await page.evaluate(async()=>{
   const card=T.card(2),input=card.querySelector('.wfield input');
   input.value='40';input.dispatchEvent(new Event('input',{bubbles:true}));
   const t0=performance.now();card.querySelector('.seg button[data-t="hold"]').click();input.dispatchEvent(new Event('change',{bubbles:true}));
   const r={celebrating:card.classList.contains('is-celebrating')};
   await T.until(()=>card.classList.contains('is-closing'),3000);r.closingAt=performance.now()-t0;
   r.foldAnims=card.getAnimations().length;
   r.collapsed=await T.until(()=>card.classList.contains('is-collapsed'),3000);r.doneAt=performance.now()-t0;
   r.idle=await T.idle();r.closing=card.classList.contains('is-closing');r.celebratingAfter=card.classList.contains('is-celebrating');r.left=T.leftovers();
   return r;
  });
  assert.equal(gold.celebrating,true);
  assert.ok(gold.closingAt>=950&&gold.closingAt<=1300,'gold frame 1 s ('+Math.round(gold.closingAt)+'ms)');
  assert.ok(gold.foldAnims>0,'closing runs as clip animation');
  assert.equal(gold.collapsed,true);
  assert.ok(gold.doneAt-gold.closingAt>=550&&gold.doneAt-gold.closingAt<=850,'closing fold 0.6 s ('+Math.round(gold.doneAt-gold.closingAt)+'ms)');
  assert.equal(gold.idle,true);assert.equal(gold.closing,false,'is-closing removed at the end');assert.equal(gold.celebratingAfter,false);assert.deepEqual(gold.left,[]);

  // 6) Speichern während des Goldrahmens: alle Karten leer und offen, kein spätes Zu- und Aufklappen, nichts läuft weiter.
  const saved=await page.evaluate(async()=>{
   const card=T.card(3),input=card.querySelector('.wfield input');
   input.value='30';input.dispatchEvent(new Event('input',{bubbles:true}));
   card.querySelector('.seg button[data-t="hold"]').click();input.dispatchEvent(new Event('change',{bubbles:true}));
   const r={celebrating:card.classList.contains('is-celebrating')};
   await new Promise(res=>setTimeout(res,150));
   const seen=[];
   const mo=new MutationObserver(list=>list.forEach(m=>{const c=m.target;if(c.classList.contains('is-collapsed')||c.classList.contains('is-closing')||c.classList.contains('is-celebrating'))seen.push(c.dataset.ex+':'+c.className);}));
   T.cards().forEach(c=>mo.observe(c,{attributes:true,attributeFilter:['class']}));
   document.getElementById('save-total').click();
   r.savedAt=window.__test('sessions.filter(function(s){return s.date===todayISO()&&s.dayId==="total"}).length');
   await new Promise(res=>setTimeout(res,2000));
   mo.disconnect();
   r.seen=seen;
   r.cards=T.cards().map(c=>({cls:c.className,value:c.querySelector('.wfield input').value,inert:c.querySelector('.ex-more').inert,on:c.querySelector('.wfield').classList.contains('is-done')}));
   r.running=document.getAnimations().filter(a=>a.effect&&a.effect.target&&a.effect.target.closest&&a.effect.target.closest('.ex-list')).length;
   r.left=T.leftovers();
   return r;
  });
  assert.equal(saved.celebrating,true,'gold frame was running at the save');
  assert.equal(saved.savedAt,1,'session saved');
  assert.deepEqual(saved.seen,[],'no card folds, closes or celebrates after the save');
  saved.cards.forEach((c,i)=>{
   assert.equal(c.cls,'ex','card '+i+' open and plain after the save ('+c.cls+')');
   assert.equal(c.value,'','card '+i+' empty');assert.equal(c.inert,false);assert.equal(c.on,false);
  });
  assert.equal(saved.running,0,'no animations left in the list');assert.deepEqual(saved.left,[]);

  // Speichern führt zur Startseite; für die folgenden Messungen zurück zum Trainingstag.
  await page.locator('[data-overview-day="total"]').click();await page.waitForTimeout(800);
  // 7) Schmale Bildschirme: die Reihe Gewicht | ▼●▲ passt ganz in die Karte; zugeklappt bleibt der Name einzeilig.
  for(const width of [360,375]){
   await page.setViewportSize({width,height:800});
   await page.waitForTimeout(100);
   const fit=await page.evaluate(()=>T.cards().map(c=>{
    const b=c.querySelector('.ex-body'),cr=c.getBoundingClientRect(),kr=c.querySelector('.seg').getBoundingClientRect(),st=getComputedStyle(c);
    return {over:b.scrollWidth-b.clientWidth,inside:kr.left>=cr.left&&kr.right<=cr.right-parseFloat(st.borderRightWidth)-parseFloat(st.paddingRight)+0.5};
   }));
   fit.forEach((f,i)=>{assert.ok(f.over<=0,width+'px: .ex-body of card '+i+' overflows by '+f.over+'px');assert.equal(f.inside,true,width+'px: trend buttons of card '+i+' fully inside the card');});
  }
  const head=await page.evaluate(async()=>{
   const card=T.cards().find(c=>c.querySelector('.ex-name').textContent.length>=15),input=card.querySelector('.wfield input');
   const longName=card.querySelector('.ex-name');longName.title=longName.textContent='Extra langer Übungsname für die Prüfung der Textkürzung auf schmalen Bildschirmen';
   input.value='47,5';input.dispatchEvent(new Event('input',{bubbles:true}));
   card.querySelector('.seg button[data-t="hold"]').click();input.dispatchEvent(new Event('change',{bubbles:true}));
   await T.until(()=>card.classList.contains('is-collapsed'),4000);await T.idle();
   const name=card.querySelector('.ex-name'),reps=card.querySelector('.ex-head-reps'),sum=card.querySelector('.ex-sum'),cr=card.getBoundingClientRect();
   const nr=name.getBoundingClientRect(),rr=reps.getBoundingClientRect(),sr=sum.getBoundingClientRect();
   return {lineH:parseFloat(getComputedStyle(name).lineHeight),h:nr.height,truncated:name.scrollWidth>name.clientWidth&&getComputedStyle(name).textOverflow==="ellipsis",title:name.title,text:name.textContent,
    order:nr.right<=rr.left+0.5&&rr.right<=sr.left+0.5,repsFull:reps.scrollWidth<=reps.clientWidth+0.5,inCard:sr.right<=cr.right};
  });
  assert.ok(head.h<=head.lineH+1,'collapsed name stays on one line ('+head.h+'px)');
  assert.equal(head.truncated,true,'long name is cut with an ellipsis at 375 px');assert.equal(head.title,head.text,'full name as title');
  assert.equal(head.order,true,'name, reps and weight pill do not overlap');assert.equal(head.repsFull,true);assert.equal(head.inCard,true);

  // 8) Lange Namen: Schrift passt sich pro Karte an (ab 13 px), zugeklappt einzeilig, ohne Sprung beim Klappen.
  const LONG=['BarbellInclinePress','ChestSupported TbarRow'];
  for(const [width,height] of [[412,915],[393,873]]){
   await page.setViewportSize({width,height});
   await page.evaluate(async names=>{
    const day=window.__test('DAYS.find(function(d){return d.id==="total"})'),drafts=window.__test('drafts'),open=window.__test('openCards');
    names.forEach((n,i)=>{const e=day.ex[i];e.n=n;delete drafts[e.id];delete open[e.id];});
    window.__test('rebuildAll()');
    await T.idle();
   },LONG);
   for(let i=0;i<LONG.length;i++){
    const r=await page.evaluate(async i=>{
     const frame=()=>new Promise(res=>requestAnimationFrame(()=>res()));
     const card=T.card(i),name=card.querySelector('.ex-name'),input=card.querySelector('.wfield input');
     const fs=()=>parseFloat(getComputedStyle(name).fontSize),hgt=()=>Math.round(name.getBoundingClientRect().height*10)/10;
     card.scrollIntoView({block:'center'});await frame();
     /* Gewicht Zeichen für Zeichen tippen: die Schrift des Namens bleibt gleich. */
     const typed=[fs()];
     for(const v of ['4','47','47,','47,5']){input.value=v;input.dispatchEvent(new Event('input',{bubbles:true}));await frame();typed.push(fs());}
     card.querySelector('.seg button[data-t="hold"]').click();input.dispatchEvent(new Event('change',{bubbles:true}));
     const r={typed,openFs:fs(),openH:hgt(),sizes:new Set(),foldH:[]};
     /* Zuklappen nach dem Goldrahmen: jedes Bild mitschreiben. */
     while(!card.classList.contains('is-collapsed')){r.sizes.add(fs());if(card.classList.contains('is-closing'))r.foldH.push(hgt());await frame();}
     await T.idle();r.sizes.add(fs());
     const box=el=>el.getBoundingClientRect(),q=s=>card.querySelector(s);
     const ir=box(q('.idx-dot')),nr=box(name),rr=box(q('.ex-head-reps')),sr=box(q('.ex-sum')),wr=box(q('.ex-swap'));
     Object.assign(r,{text:name.textContent,title:name.title,fs:fs(),sw:name.scrollWidth,cw:name.clientWidth,shutH:hgt(),lineH:parseFloat(getComputedStyle(name).lineHeight),
      order:ir.right<=nr.left+0.5&&nr.right<=rr.left+0.5&&rr.right<=sr.left+0.5&&sr.right<=wr.left+0.5,pill:!q('.ex-sum').hidden});
     /* Aufklappen: erstes Bild und Ende gleich hoch, Schrift bleibt. */
     T.tap(card);await frame();r.firstOpenH=hgt();r.firstOpenFs=fs();
     await T.idle();r.endOpenH=hgt();r.endOpenFs=fs();
     T.tap(card);await T.idle();
     r.sizes=[...r.sizes];r.left=T.leftovers();
     return r;
    },i);
    const tag=width+'px '+r.text+' @'+r.fs+'px';
    console.log('  '+tag+': '+(r.sw<=r.cw?'fits':'cut with …')+' ('+r.sw+'/'+r.cw+')');
    assert.equal(r.pill,true,tag+': weight pill shown');
    assert.ok(r.fs>=13&&r.fs<=17,tag+': font size between 13 and 17 px');
    assert.ok(r.sw<=r.cw||r.fs===13,tag+': name either fits completely or is at 13 px with an ellipsis');
    assert.equal(r.title,r.text,tag+': full name as title');
    assert.ok(r.shutH<=r.lineH+1,tag+': collapsed name on one line');
    assert.equal(r.order,true,tag+': badge, name, reps, pill and swap do not overlap');
    assert.deepEqual(r.sizes,[r.fs],tag+': same font size while open, folding and collapsed');
    assert.ok(r.typed.every(v=>v===r.fs),tag+': font size unchanged while typing the weight ('+r.typed.join(', ')+')');
    assert.ok(r.foldH.length>0,tag+': fold frames were sampled');
    assert.ok(r.foldH.every(v=>Math.abs(v-r.openH)<1),tag+': name keeps its open height while folding ('+r.foldH.join(',')+' vs '+r.openH+')');
    assert.equal(r.firstOpenFs,r.fs);assert.equal(r.endOpenFs,r.fs);
    assert.ok(Math.abs(r.firstOpenH-r.endOpenH)<1,tag+': name does not jump when opening ('+r.firstOpenH+' → '+r.endOpenH+')');
    if(r.sw<=r.cw&&r.fs>13)assert.ok(r.endOpenH<=r.lineH+1,tag+': fitted name stays on one line in the open card');
    assert.deepEqual(r.left,[]);
    if(r.text==='BarbellInclinePress')assert.ok(r.sw<=r.cw,tag+': BarbellInclinePress fits completely');
   }
  }
  /* Ohne Layout (verborgene Seite): nichts gemessen, kein Fehler. */
  assert.equal(await page.evaluate(()=>{const c=document.querySelector('.view[data-view="upper"] .ex');return !!c&&!c.querySelector('.ex-more').clientWidth;}),true,'hidden view has no layout');

  console.log('PASS: card fold via clip + shift, 480 ms manual / 1 s + 0.6 s after logging, interruptions settle cleanly, saving during the gold frame resets cleanly, row fits at 360 px, collapsed name on one line, long names fit at 412/393 px (13 px minimum)');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
