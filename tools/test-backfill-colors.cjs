// Nachtragen nutzt dieselben Farben wie der Rest der App, auch eigene Farben.
// Braucht Playwright; MINMAX_BROWSER wählt bei Bedarf einen Browser.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace('Sync.init();',"Sync.state.status='ready';renderChip();");
const types={'.js':'text/javascript','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+name);
 if(name==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',types[path.extname(name)]||'application/json');res.end(fs.readFileSync(file));
});
const shots=process.env.MINMAX_SHOTS;
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.MINMAX_BROWSER||undefined});
 try{for(const theme of [{},{bg:'#2f6b3a',box:'#7a2f6b'}]){
  const context=await browser.newContext({viewport:{width:412,height:915},reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage();
  await context.addInitScript(t=>{
   localStorage.setItem('trainingsplan.v1.ui',JSON.stringify({minMaxPlanEnabled:true}));
   localStorage.setItem('trainingsplan.v1.theme',JSON.stringify(t));
   localStorage.setItem('trainingsplan.v1.sessions',JSON.stringify([{dayId:'total',date:'2026-09-30',entries:{'tb-lying-leg-curl':{w:50,t:'hold'}}}]));
  },theme);
  await page.goto('http://127.0.0.1:'+server.address().port);
  const look=sel=>page.locator(sel).first().evaluate(e=>{const s=getComputedStyle(e),o={};for(const p of ['color','background-color','background-image','background-blend-mode','box-shadow','--pane-base','--pane-light','--pane-dark','--glass-tint','--glass-solid'])o[p]=s.getPropertyValue(p);return o;});
  const surface=o=>[o['background-color'],o['background-image'],o['background-blend-mode']];
  const name=theme.bg?'custom':'default';
  if(shots)await page.screenshot({path:path.join(shots,'start-'+name+'.png')});
  const body=await look('body'),tile=await look('#day-overview-grid .day-tile'),arrow=await look('#day-overview-grid .day-tile-arrow');
  await page.locator('.overview-backfill').click();
  if(shots)await page.screenshot({path:path.join(shots,'backfill-'+name+'.png')});
  assert.deepEqual(surface(await look('#backfill-dialog')),surface(body),name+': Hintergrund wie Startseite');
  assert.deepEqual(await look('#backfill-dialog .day-tile'),tile,name+': Kacheln wie Startseite');
  assert.equal((await look('#backfill-dialog .day-tile-arrow')).color,arrow.color,name+': Pfeil wie Startseite');
  await page.locator('#backfill-dialog [data-backfill-day="total"]').click();
  if(shots)await page.screenshot({path:path.join(shots,'backfill-list-'+name+'.png')});
  assert.equal((await look('#backfill-dialog .bf-save'))['background-color'],'rgb(45, 105, 173)',name+': Speichern im App-Blau');
  assert.equal((await look('#backfill-dialog .bf-trends [aria-checked="true"]'))['background-color'],'rgba(255, 255, 255, 0.16)',name+': Auswahl wie im Training');
  console.log('PASS: backfill colors '+name);await context.close();
 }}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
