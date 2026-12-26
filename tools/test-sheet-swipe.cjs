// Bottom-Sheets mit echten Touch-Gesten (Chromium): nach unten wischen schliesst
// von überall, waagerecht scrollt die Verlaufstabelle, Tippen daneben schliesst.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace('Sync.init();',"Sync.state.status='ready';renderChip();");
const server=http.createServer((req,res)=>{const n=new URL(req.url,'http://localhost').pathname;if(n==='/'){res.setHeader('Content-Type','text/html');return res.end(html);}const f=path.resolve(root,'.'+n);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)){res.writeHead(404);return res.end();}res.setHeader('Content-Type',n.endsWith('.js')?'text/javascript':'application/octet-stream');res.end(fs.readFileSync(f));});
const sessions=Array.from({length:8},(_,i)=>({date:'2026-09-'+(10+i),dayId:'total',entries:{'tb-lying-leg-curl':{w:50,t:'hold'},'tb-any-squat':{w:15,t:'down'}}}));
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch(process.env.MINMAX_BROWSER?{executablePath:process.env.MINMAX_BROWSER}:{});
 try{
  const context=await browser.newContext({viewport:{width:412,height:915},hasTouch:true,isMobile:true,serviceWorkers:'block'}),p=await context.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await context.addInitScript(data=>{localStorage.setItem('trainingsplan.v1.ui',JSON.stringify({minMaxPlanEnabled:true}));localStorage.setItem('trainingsplan.v1.sessions',JSON.stringify(data));},sessions);
  await p.goto('http://127.0.0.1:'+server.address().port);
  await p.locator('[data-overview-day="total"]').click();await p.waitForTimeout(600);
  const cdp=await context.newCDPSession(p);
  const send=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
  const swipe=async(selector,dx,dy)=>{const r=await p.locator(selector).first().boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;await send('touchStart',x,y);for(let i=1;i<=12;i++){await send('touchMove',x+dx*i/12,y+dy*i/12);await p.waitForTimeout(16);}await send('touchEnd');await p.waitForTimeout(600);};
  const isOpen=()=>p.locator('#dayhist-dialog').evaluate(d=>d.open);
  const open=async()=>{if(!await isOpen())await p.locator('#panel-total .day-hist-btn').click();await p.waitForTimeout(600);};
  for(const [name,selector] of [['grip','.sheet-grip'],['title','#dayhist-title'],['table','.dh-table tbody td']]){
   await open();await swipe('#dayhist-dialog '+selector,0,300);assert.equal(await isOpen(),false,'Swipe down on the '+name+' closes');
  }
  await open();await swipe('#dayhist-dialog .dh-table tbody td:nth-child(4)',-150,0);
  assert.equal(await isOpen(),true,'Sideways swipe keeps the sheet');
  assert.ok(await p.locator('.dh-scroll').evaluate(e=>e.scrollLeft)>0,'Sideways swipe scrolls the table');
  await swipe('#dayhist-title',0,30);await p.waitForTimeout(300);assert.equal(await isOpen(),true,'Short slow pull snaps back');
  assert.equal(await p.locator('#dayhist-dialog').evaluate(d=>d.style.transform),'');
  await p.touchscreen.tap(200,100);await p.waitForTimeout(600);assert.equal(await isOpen(),false,'Tap outside closes');
  assert.deepEqual(errors,[]);
  console.log('PASS: history sheet closes by swiping down anywhere and by tapping outside; table still scrolls sideways');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e.message);server.close();process.exitCode=1;});
