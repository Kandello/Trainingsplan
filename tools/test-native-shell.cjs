// Android-Hülle: Brücke (NativeShell), Wecker für das Pausenende und
// Anmeldung über das Handy-Konto. Die Hülle wird über ein nachgebautes
// window.Capacitor simuliert; ohne es verhält sich alles wie im Browser.
const assert=require('node:assert/strict'),{run,exercise,secondExercise}=require('./test.cjs');
const fake=(plugins=['RestAlarm','FirebaseAuthentication'],platform='android',reject={})=>w=>{
 w.__native=[];w.__answers={};
 w.Capacitor={getPlatform:()=>platform,PluginHeaders:plugins.map(name=>({name})),
  nativePromise:(p,m,o)=>{w.__native.push([p,m,o]);if(reject[p+'.'+m])return Promise.reject(reject[p+'.'+m]);return Promise.resolve(w.__answers[p+'.'+m]||{});}};
};
const plain=o=>JSON.parse(JSON.stringify(o));
(async()=>{
 // ---- bridge ----
 {
  const a=await run({});
  assert.equal(a.get('NativeShell.active()'),false,'No shell in the browser');
  assert.equal(await a.get('NativeShell.call("RestAlarm","schedule",{}).then(()=>1,e=>e.message)'),'no-shell');
  assert.equal(a.get('NativeShell.has("RestAlarm")'),false);
  a.dom.window.close();
 }
 {
  const a=await run({setup:fake()});
  assert.equal(a.get('NativeShell.active()'),true);
  assert.equal(a.get('NativeShell.has("RestAlarm")'),true);
  assert.equal(a.get('NativeShell.has("Nope")'),false);
  a.w.__native.length=0;
  await a.get('NativeShell.call("RestAlarm","cancel",{id:1})');
  assert.deepEqual(plain(a.w.__native),[['RestAlarm','cancel',{id:1}]]);
  a.dom.window.close();
 }
 {
  const a=await run({setup:fake(undefined,'web')});
  assert.equal(a.get('NativeShell.active()'),false,'Capacitor on the web platform is no shell');
  a.dom.window.close();
 }
 console.log('PASS: bridge (active only in the Android shell, call forwards, has checks plugin headers)');

 // ---- rest timer ----
 const local=[{date:'2026-09-30',dayId:'total',entries:{[exercise]:{w:50,t:'hold'}}}];
 const clock=a=>{const c={now:1_800_000_000_000};a.w.Date.now=()=>c.now;return c;};
 const q=(a,id)=>a.w.document.querySelector(`[data-ex="${id}"] .rest-btn`);
 const last=a=>plain(a.w.__native.filter(c=>c[0]==='RestAlarm').slice(-1)[0]);
 {
  const a=await run({local,setup:fake()});a.get('showTab("total")');
  const c=clock(a),vib=[];a.w.navigator.vibrate=v=>{vib.push(v);return true;};
  a.get(`setSpec('${exercise}',{rest:90})`);a.get(`setSpec('${secondExercise}',{rest:120})`);
  q(a,exercise).click();await a.settle();
  assert.deepEqual(last(a),['RestAlarm','schedule',{id:1,at:c.now+90000}],'Start sets the alarm');
  q(a,exercise).click();await a.settle();
  assert.deepEqual(last(a),['RestAlarm','cancel',{id:1}],'Cancel removes the alarm');
  q(a,exercise).click();q(a,secondExercise).click();await a.settle();
  assert.deepEqual(last(a),['RestAlarm','schedule',{id:1,at:c.now+120000}],'Replacing keeps one alarm with the new end');
  c.now+=120000;a.get('RestTimer.tick()');await a.settle();
  assert.deepEqual(vib,[],'In the shell only the native alarm signals');
  assert.equal(a.get('ui.restTimer'),null);
  assert.ok(a.w.document.querySelector('.rest-edge').classList.contains('is-done'),'The line still closes');
  // Coming back after the end: no second signal.
  q(a,exercise).click();const endAt=a.get('ui.restTimer.endAt');await a.settle();
  c.now=endAt+200000;a.get('RestTimer.resume()');await a.settle();
  assert.deepEqual(vib,[]);assert.equal(a.get('ui.restTimer'),null);
  // Reload while a pause runs: the alarm is set again with the same end.
  c.now=1_900_000_000_000;q(a,exercise).click();const at=a.get('ui.restTimer.endAt');
  const snap=a.snapshot();a.dom.window.close();
  const b=await run({storage:snap,setup:fake()});b.w.Date.now=()=>at-30000;
  b.w.__native.length=0;b.get('RestTimer.resume()');await b.settle();
  assert.deepEqual(last(b),['RestAlarm','schedule',{id:1,at}]);
  b.dom.window.close();
 }
 {
  // Old APK without the alarm plugin: timer works like in the browser.
  const a=await run({local,setup:fake(['FirebaseAuthentication'])});a.get('showTab("total")');
  const c=clock(a),vib=[];a.w.navigator.vibrate=v=>{vib.push(v);return true;};
  a.get(`setSpec('${exercise}',{rest:90})`);q(a,exercise).click();await a.settle();
  c.now+=90000;a.get('RestTimer.tick()');await a.settle();
  assert.deepEqual(vib,[1000],'Web signal as fallback');
  assert.equal(a.w.__native.filter(x=>x[0]==='RestAlarm').length,0,'No alarm call without the plugin');
  a.dom.window.close();
 }
 {
  // Bridge error: the timer keeps running.
  const a=await run({local,setup:fake(undefined,'android',{'RestAlarm.schedule':new Error('boom')})});a.get('showTab("total")');
  const c=clock(a);const warn=a.w.console.warn;a.w.console.warn=()=>{};
  a.get(`setSpec('${exercise}',{rest:90})`);q(a,exercise).click();await a.settle();
  assert.equal(a.get('ui.restTimer.endAt'),c.now+90000,'Timer still runs after a bridge error');
  a.w.console.warn=warn;a.dom.window.close();
 }
 console.log('PASS: rest timer (schedule on start, cancel, replace, no web signal in the shell, no late signal, reschedule after reload, fallback without plugin, bridge errors)');
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
