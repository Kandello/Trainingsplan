// Glitzer: ohne Canvas (jsdom) bleibt alles still, nichts wird ins DOM gehängt, nichts wirft.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const src=fs.readFileSync(path.resolve(__dirname,'..','glitter.js'),'utf8');
const dom=new JSDOM('<!doctype html><body><div id="c"></div><button id="b"></button></body>',{runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window;
w.eval(src);
assert.equal(typeof w.Glitter.card,'function');
assert.equal(typeof w.Glitter.sparks,'function');
const div=w.document.getElementById('c'),btn=w.document.getElementById('b');
assert.doesNotThrow(()=>w.Glitter.card(div));
assert.doesNotThrow(()=>w.Glitter.card(div,500));
assert.doesNotThrow(()=>w.Glitter.sparks(btn));
assert.doesNotThrow(()=>w.Glitter.card(null));
assert.doesNotThrow(()=>w.Glitter.sparks(null));
assert.equal(w.Glitter.mode,'off','No canvas context: mode off');
assert.equal(w.document.querySelector('canvas.glitter-layer'),null,'No layer is added');
console.log('PASS: glitter stays silent without a canvas');
