// Ein Import landet sofort in der Cloud des angemeldeten Kontos, nicht erst beim nächsten Start.
const assert=require('node:assert/strict');
const {run}=require('./test.cjs');

const file={app:'trainingsplan',version:3,exported:'2026-11-30T12:00:00Z',
 sessions:[{date:'2026-11-02',dayId:'plan-test-a',entries:{'ex-a':{w:20,t:'up'}}}],
 plan:{order:{},spec:{},exercises:{'ex-a':{id:'ex-a',n:'Kniebeuge',sets:3,rmin:8,rmax:10,p:'',dayId:'plan-test-a',planId:'plan-test'}},
  plans:[{id:'plan-test',name:'Testplan',days:[{id:'plan-test-a',name:'Tag A',base:['ex-a']}]}]}};

(async()=>{
 const app=await run({signedOut:true,legacy:true,includeMinMax:false,autoClaim:false});
 await app.changeAuth('new-user');
 let input;const create=app.w.document.createElement.bind(app.w.document);
 app.w.document.createElement=tag=>{const node=create(tag);if(tag==='input')input=node;return node;};
 app.get('importData()');
 Object.defineProperty(input,'files',{value:[new app.w.File([JSON.stringify(file)],'backup.json',{type:'application/json'})]});
 input.dispatchEvent(new app.w.Event('change'));
 await new Promise(r=>setTimeout(r,50));await app.settle();
 assert.equal(app.get('sessions.length'),1);
 assert.deepEqual(Array.from(app.get('PLANS.map(p=>p.id)')),['plan-test']);
 assert.equal(app.documents.get('users/new-user/sessions/plan-test-a_2026-11-02').entries['ex-a'].w,20);
 assert.equal(app.documents.get('users/new-user/state/plan').plans[0].id,'plan-test');
 assert.ok(app.calls.writes.every(p=>p.startsWith('users/new-user/')));
 app.dom.window.close();
 console.log('PASS: import uploads plan and sessions to the signed-in account immediately');
})().catch(e=>{console.error(e);process.exitCode=1;});
