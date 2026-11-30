// Prüft den Umbau von Julias Daten und dass die echte App sie danach richtig zeigt.
const assert=require('node:assert/strict');
const fs=require('fs');
const {run}=require('./test.cjs');
const M=require('./migrate-julia/migrate.cjs');

const roman=M.romanIds(fs.readFileSync('index.html','utf8'));
// Testdaten im Format der alten App: getauschte Übung (noch dem alten
// eingebauten Plan zugeordnet), geänderte Reihenfolge und Sätze, zwei Trainings.
const oldPlan={
 exercises:{'swap-latzug':{id:'swap-latzug',n:'Latzug breit',sets:3,rmin:10,rmax:null,p:'',dayId:'pull',planId:'minmax'}},
 order:{pull:['swap-latzug','pu-kabelrudern-eng','pu-reverse-flys','pu-einarm-rudern','pu-sz-curls','pu-hammer-curls']},
 spec:{'bn-beinpresse':{sets:5}},plans:[]
};
const sessions=[
 {id:'push1_2026-09-01',date:'2026-09-01',dayId:'push1',entries:{'p1-freihantel-brust':{w:8,t:'up'}}},
 {id:'pull_2026-09-03',date:'2026-09-03',dayId:'pull',entries:{'swap-latzug':{w:30,t:'hold'}}}
];

(async()=>{
 // Umbau
 const t=M.transformPlan(oldPlan,roman);
 assert.deepEqual(t.problems,[]);
 assert.deepEqual(M.checkSessions(sessions,roman),[]);
 assert.equal(t.plan.plans[0].id,M.PLAN_ID);
 assert.deepEqual(t.plan.plans[0].days.map(d=>d.id),['push1','pull','push2','beine']);
 assert.equal(t.plan.exercises['swap-latzug'].planId,M.PLAN_ID);
 assert.equal(t.plan.exercises['p1-freihantel-brust'].n,'Freihantel-Brust');
 assert.equal(t.stats.added,24);
 // Überschneidung mit dem MinMax-Plan wird erkannt und bricht ab.
 assert.ok(M.transformPlan({order:{total:[]}},roman).problems.length);
 assert.ok(M.checkSessions([{id:'total_2026-01-01',date:'2026-01-01',dayId:'total',entries:{}}],roman).length);
 // Firestore-Werte überstehen Hin- und Rückweg.
 assert.deepEqual(M.decodeFields(M.encodeFields(t.plan)),JSON.parse(JSON.stringify(t.plan)));
 assert.ok(M.planIsEmpty({order:{},exercises:{},spec:{},plans:[],templates:[]}));

 // Echte App: Julia meldet sich an, das Konto enthält die umgezogenen Daten.
 const remote=sessions.map(({id,...s})=>s);
 const app=await run({signedOut:true,legacy:true,includeMinMax:false,autoClaim:false,remotePlan:t.plan,remote});
 await app.changeAuth('google-user');
 assert.equal(app.get('Sync.state.status'),'ready');
 assert.equal(app.get('sessions.length'),2);
 assert.deepEqual(Array.from(app.get('PLANS.map(p=>p.id)')),[M.PLAN_ID]);
 assert.equal(app.get('hasBuiltInPlan()'),false);
 assert.deepEqual(Array.from(app.get('DAYS.map(d=>d.id)')),['push1','pull','push2','beine']);
 assert.equal(app.get('DAYS[1].ex[0].id'),'swap-latzug');
 assert.equal(app.get('DAYS[1].ex[0].n'),'Latzug breit');
 assert.equal(app.get('DAYS[0].ex[0].n'),'Freihantel-Brust');
 assert.equal(app.get('POOL["swap-latzug"].dayId'),'pull');
 // Nach dem Start schreibt die App den Plan nicht leer zurück.
 const saved=app.documents.get('users/google-user/state/plan');
 assert.equal(saved.plans[0].id,M.PLAN_ID);
 assert.equal(Object.keys(saved.exercises).length,25);
 app.dom.window.close();
 console.log('PASS: Julias Plan und Trainings werden umgebaut, MinMax bleibt aus, die App zeigt ihren Plan mit Verlauf');
})().catch(e=>{console.error(e);process.exitCode=1;});
