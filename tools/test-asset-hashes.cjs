// Versionsanhang ?v= von glitter.js und number-flow.js passt in index.html und sw.js zum Dateiinhalt.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
for(const file of ['glitter.js','vendor/number-flow.js']){
 const hash=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex').slice(0,12);
 const url=file+'?v='+hash;
 assert.ok(html.includes('src="'+url+'"'),'index.html must load '+url);
 assert.ok(sw.includes('"./'+url+'"'),'sw.js must cache ./'+url);
 const esc=file.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 assert.equal((html.match(new RegExp(esc+'\\?v=','g'))||[]).length,1,'index.html references '+file+' once');
 assert.equal((sw.match(new RegExp(esc+'\\?v=','g'))||[]).length,1,'sw.js references '+file+' once');
}
console.log('PASS: glitter.js and number-flow.js versions match their SHA-256 in index.html and sw.js');
