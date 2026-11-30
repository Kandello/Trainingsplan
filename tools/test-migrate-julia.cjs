// Julias Export aus der alten App: umwandeln, in Trainingsplan importieren,
// prüfen, dass ihr Plan erscheint, MinMax ausbleibt und alles in die Cloud geht.
const assert=require('node:assert/strict');
const fs=require('fs');
const {run}=require('./test.cjs');
const T=require('./migrate-julia/transform.cjs');
const {convert}=require('./migrate-julia/convert.cjs');

const roman=T.romanIds(fs.readFileSync('index.html','utf8'));
// Format von „Daten exportieren“ der alten App: getauschte Übung (noch dem
// alten eingebauten Plan zugeordnet), geänderte Reihenfolge, zwei Trainings.
const oldExport={app:'trainingsplan',version:2,exported:'2026-11-30T12:00:00Z',
 sessions:[
  {date:'2026-09-01',dayId:'push1',entries:{'p1-freihantel-brust':{w:8,t:'up'},'p1-seitheben':{w:3,t:null}}},
  {date:'2026-09-03',dayId:'pull',entries:{'swap-latzug':{w:30,t:'hold'}}}
 ],
 plan:{exercises:{'swap-latzug':{id:'swap-latzug',n:'Latzug breit',sets:3,rmin:10,rmax:null,p:'',dayId:'pull',planId:'minmax'}},
  order:{pull:['swap-latzug','pu-kabelrudern-eng','pu-reverse-flys','pu-einarm-rudern','pu-sz-curls','pu-hammer-curls']},
  spec:{'bn-beinpresse':{sets:5,rmin:12,rmax:null}},plans:[]}};

async function importFile(app,text){
 let input;const create=app.w.document.createElement.bind(app.w.document);
 app.w.document.createElement=tag=>{const node=create(tag);if(tag==='input')input=node;return node;};
 app.get('importData()');
 Object.defineProperty(input,'files',{value:[new app.w.File([text],'julia.json',{type:'application/json'})]});
 input.dispatchEvent(new app.w.Event('change'));
 await new Promise(r=>setTimeout(r,50));await app.settle();
}

(async()=>{
 // Umwandlung
 const r=convert(oldExport,roman);
 assert.deepEqual(r.problems,[]);
 assert.equal(r.summary.sessions,2);assert.equal(r.summary.values,3);
 const plan=r.out.plan;
 assert.equal(plan.plans[0].id,T.PLAN_ID);
 assert.deepEqual(plan.plans[0].days.map(d=>d.id),['push1','pull','push2','beine']);
 assert.equal(plan.exercises['swap-latzug'].planId,T.PLAN_ID);
 assert.ok(Object.values(plan.exercises).every(e=>e.planId===T.PLAN_ID));
 assert.equal(plan.exercises['p1-freihantel-brust'].n,'Freihantel-Brust');
 // Überschneidung mit MinMax oder unbekannte Übungen brechen ab.
 assert.ok(T.transformPlan({order:{total:[]}},roman).problems.length);
 assert.ok(convert({sessions:[{date:'2026-01-01',dayId:'total',entries:{}}]},roman).problems.length);
 assert.ok(convert({sessions:[{date:'2026-01-01',dayId:'push1',entries:{'gibt-es-nicht':{w:1,t:null}}}]},roman).problems.length);

 // Echte App: Julia meldet sich neu an und importiert die Datei.
 const app=await run({signedOut:true,legacy:true,includeMinMax:false,autoClaim:false});
 await app.changeAuth('julia');
 assert.equal(app.get('Sync.state.status'),'ready');
 await importFile(app,JSON.stringify(r.out));
 assert.equal(app.get('sessions.length'),2);
 assert.deepEqual(Array.from(app.get('PLANS.map(p=>p.id)')),[T.PLAN_ID]);
 assert.equal(app.get('hasBuiltInPlan()'),false);
 assert.deepEqual(Array.from(app.get('DAYS.map(d=>d.id)')),['push1','pull','push2','beine']);
 assert.equal(app.get('DAYS[1].ex[0].n'),'Latzug breit');
 assert.equal(app.get('DAYS[0].ex[0].n'),'Freihantel-Brust');
 assert.equal(app.get('exSpec["bn-beinpresse"].sets'),5);
 // Sofort in der Cloud unter Julias Konto, ohne Neustart.
 const cloud=app.documents;
 assert.equal(cloud.get('users/julia/sessions/push1_2026-09-01').entries['p1-freihantel-brust'].w,8);
 assert.equal(cloud.get('users/julia/sessions/pull_2026-09-03').entries['swap-latzug'].w,30);
 assert.equal(cloud.get('users/julia/state/plan').plans[0].id,T.PLAN_ID);
 assert.ok(app.calls.writes.every(p=>p.startsWith('users/julia/')));
 app.dom.window.close();

 // Zweites Gerät: dieselbe Cloud, leerer Speicher → Plan und Verlauf kommen an.
 const second=await run({signedOut:true,legacy:true,includeMinMax:false,autoClaim:false,uid:'google-user',
  remotePlan:cloud.get('users/julia/state/plan'),
  remote:[cloud.get('users/julia/sessions/push1_2026-09-01'),cloud.get('users/julia/sessions/pull_2026-09-03')]});
 await second.changeAuth('google-user');
 assert.equal(second.get('sessions.length'),2);
 assert.deepEqual(Array.from(second.get('PLANS.map(p=>p.id)')),[T.PLAN_ID]);
 second.dom.window.close();
 console.log('PASS: Julias Export wird umgewandelt, importiert, sofort synchronisiert; MinMax bleibt aus; zweites Gerät sieht Plan und Verlauf');
})().catch(e=>{console.error(e);process.exitCode=1;});
