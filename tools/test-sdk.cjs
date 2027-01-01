const fs=require('fs'),crypto=require('crypto'),assert=require('node:assert/strict'),vm=require('vm');
(async()=>{
 const code=fs.readFileSync('vendor/firebase.js','utf8');
 const html=fs.readFileSync('index.html','utf8'),sw=fs.readFileSync('sw.js','utf8');
 const version=crypto.createHash('sha256').update(code).digest('hex').slice(0,12);
 const url=html.match(/const SDK_URL = "([^"]+)"/)[1];
 assert.equal(url,'./vendor/firebase.js?v='+version);
 assert.ok(sw.includes('"'+url+'"'),'Offline installation must cache the exact module URL');
 const publicSource=fs.readFileSync('firebase-config.js','utf8'),configVersion=crypto.createHash('sha256').update(publicSource).digest('hex').slice(0,12);
 assert.ok(html.includes('src="firebase-config.js?v='+configVersion+'" defer'));
 assert.ok(sw.includes('"./firebase-config.js?v='+configVersion+'"'));
 const context={window:{}};vm.runInNewContext(publicSource,context);
 const embedded=JSON.parse(html.match(/const DEFAULT_FIREBASE_CONFIG = Object.freeze\(([\s\S]*?)\);/)[1]);
 assert.deepEqual(embedded,JSON.parse(JSON.stringify(context.window.FIREBASE_CONFIG)));
 const sdk=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 for(const name of ['runTransaction','getDocsFromServer','getDocFromServer','initializeFirestore','getAuth','onSnapshot','signInWithPopup']){
   assert.equal(typeof sdk[name],'function','Actual SDK must export '+name);
 }
 const handlers={},stored=new Map(),base='https://example.com/';
 let offline=false,networkCalls=0,errorStatus=0;
 const cache={put:async(request,response)=>stored.set(typeof request==='string'?request:request.url,response),match:async request=>stored.get(typeof request==='string'?request:request.url)?.clone()};
 const self={location:{origin:'https://example.com'},addEventListener:(name,fn)=>handlers[name]=fn};
 vm.runInNewContext(sw,{self,URL,Response,caches:{open:async()=>cache,match:cache.match},fetch:async()=>{
   networkCalls++;if(errorStatus)return new Response('error',{status:errorStatus});if(offline)throw new Error('offline');return new Response('current-sdk');
 }});
 stored.set(base+'vendor/firebase.js',new Response('old-sdk'));
 stored.set('./index.html',new Response('<html>fallback</html>'));
 async function request(path,mode='cors'){
   let result;handlers.fetch({request:{method:'GET',url:new URL(path,base).href,mode},respondWith:value=>result=value});
   return result;
 }
 assert.equal(await (await request(url)).text(),'current-sdk','Must bypass stale unversioned SDK');
 assert.equal(networkCalls,1);
 errorStatus=503;
 assert.equal(await (await request(url)).text(),'current-sdk');
 let installation;
 handlers.install({waitUntil:promise=>installation=promise});
 await assert.rejects(installation,/503/);
 errorStatus=0;
 offline=true;
 assert.equal(await (await request(url)).text(),'current-sdk','Matching version must work offline');
 assert.equal((await request('./vendor/missing.js')).type,'error','Missing scripts must not receive HTML');
 assert.equal(await (await request('./offline-page','navigate')).text(),'<html>fallback</html>');
 console.log('PASS: actual Firebase exports, matching SDK content version, stale cache bypass, offline module and navigation fallbacks');
})().catch(e=>{console.error(e);process.exitCode=1;});
