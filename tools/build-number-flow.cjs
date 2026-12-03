// Bündelt number-flow (rollende Zahl) einmalig nach vendor/number-flow.js und
// trägt den Inhalts-Hash in index.html und sw.js ein. Aufruf aus der Repo-Wurzel.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),esbuild=require('./node_modules/esbuild');
const pkg=require('./node_modules/number-flow/package.json');
const banner='/* number-flow '+pkg.version+' (Maxwell Barvian), MIT-Lizenz, siehe LICENSE.md des Pakets. Gebündelt mit tools/build-number-flow.cjs, nicht von Hand ändern. */';
const out=esbuild.buildSync({
  stdin:{contents:'import "number-flow";',resolveDir:path.join(__dirname,'node_modules'),sourcefile:'entry.js'},
  bundle:true,minify:true,format:'iife',target:'es2019',legalComments:'none',banner:{js:banner},
  write:false,logLevel:'warning'
});
const code=out.outputFiles[0].text;
fs.mkdirSync('vendor',{recursive:true});
fs.writeFileSync('vendor/number-flow.js',code);
const version=crypto.createHash('sha256').update(code).digest('hex').slice(0,12);
const re=/vendor\/number-flow\.js(?:\?v=[a-f0-9]+)?/;
for(const f of ['index.html','sw.js']){
  const s=fs.readFileSync(f,'utf8');
  if(re.test(s))fs.writeFileSync(f,s.replace(new RegExp(re.source,'g'),'vendor/number-flow.js?v='+version));
}
console.log('vendor/number-flow.js',code.length,'Bytes, v='+version);
