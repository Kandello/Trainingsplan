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
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
