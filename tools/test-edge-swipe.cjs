// Android-Hülle: Wischen vom linken Rand nach rechts geht einen Schritt zurück
// (für Handys mit Drei-Knopf-Navigation). Im Browser passiert nichts.
const assert=require('node:assert/strict'),{run,exercise}=require('./test.cjs');
const local=[{date:'2026-09-30',dayId:'total',entries:{[exercise]:{w:50,t:'hold'}}}];
const shell=w=>{w.Capacitor={getPlatform:()=>'android',PluginHeaders:[],nativePromise:()=>Promise.resolve({})};};
const touch=(a,type,x,y,target)=>{
 const e=new a.w.Event(type,{bubbles:true,cancelable:true});
 const t=[{clientX:x,clientY:y,identifier:1}];
 Object.defineProperty(e,'touches',{value:type==='touchend'?[]:t});
 Object.defineProperty(e,'changedTouches',{value:t});
 (target||a.w.document.body).dispatchEvent(e);return e;
};
const swipe=(a,path,target)=>{touch(a,'touchstart',path[0][0],path[0][1],target);let last;for(const [x,y] of path.slice(1))last=touch(a,'touchmove',x,y,target);touch(a,'touchend',path[path.length-1][0],path[path.length-1][1],target);return last;};
(async()=>{
 const a=await run({setup:shell,local});
 a.get('showTab("total")');assert.equal(a.get('ui.tab'),'total');
 // Zu kurz, zu weit innen gestartet, zu steil: bleibt.
 swipe(a,[[4,300],[30,302],[50,303]]);assert.equal(a.get('ui.tab'),'total','Short swipe stays');
 swipe(a,[[60,300],[120,300],[200,300]]);assert.equal(a.get('ui.tab'),'total','Start away from the edge stays');
 swipe(a,[[4,300],[20,360],[40,450]]);assert.equal(a.get('ui.tab'),'total','Vertical swipe stays');
 // Vom Rand weit genug nach rechts: zurück zur Übersicht, mit Pfeil während des Wischens.
 touch(a,'touchstart',4,300);const mv=touch(a,'touchmove',60,304);
 assert.equal(mv.defaultPrevented,true,'Horizontal swipe does not scroll');
 const cue=a.w.document.querySelector('.edge-back');assert.ok(cue&&cue.classList.contains('is-on'),'Arrow follows the finger');
 touch(a,'touchmove',130,306);touch(a,'touchend',130,306);
 assert.equal(a.get('ui.tab'),'overview','Edge swipe goes back');
 assert.equal(cue.classList.contains('is-on'),false,'Arrow hides');
 // Offenes Fenster: schliesst es.
 a.get('showTab("total")');a.get('openDayHistory(DAYS.find(d=>d.id==="total"))');
 const open=()=>a.w.document.querySelectorAll('dialog[open]').length;
 assert.ok(open()>0);
 swipe(a,[[3,300],[80,300],[140,300]]);
 assert.equal(open(),0,'Edge swipe closes the dialog');assert.equal(a.get('ui.tab'),'total');
 // Regler sind ausgenommen.
 const r=a.w.document.createElement('input');r.type='range';a.w.document.body.appendChild(r);
 swipe(a,[[3,300],[80,300],[140,300]],r);assert.equal(a.get('ui.tab'),'total','Range input is exempt');
 a.dom.window.close();
 // Browser: nichts.
 const b=await run({local});b.get('showTab("total")');
 swipe(b,[[3,300],[80,300],[140,300]]);assert.equal(b.get('ui.tab'),'total','Browser keeps its own gestures');
 b.dom.window.close();
 console.log('PASS: edge swipe in the Android shell goes back (dialog first), ignores short/inner/vertical swipes and sliders, not in the browser');
})().catch(e=>{console.error(e);process.exitCode=1;});
