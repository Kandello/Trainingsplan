// Tauschen: sofortiger Wechsel ohne Bewegung; mit Bewegung erst ausblenden, dann tauschen, dann einblenden.
const assert=require('node:assert/strict');
const {run,exercise,local}=require('./test.cjs');
const order=a=>Array.from(a.get('planOrder.total||[]'));
const ids=a=>Array.from(a.get('dayById("total").ex.map(e=>e.id)'));
const dlgOpen=a=>a.w.document.getElementById('swap-dialog').hasAttribute('open');
function open(a,name){
 a.get(`openSwap("total","${exercise}")`);
 const inp=a.w.document.getElementById('swap-input');inp.value=name;return inp;
}
const go=a=>a.w.document.querySelector('#swap-dlg-body .btn-line.primary');
(async()=>{
 // Ohne animate: sofort getauscht, Dialog zu
 const a=await run({local});
 const inp=open(a,'Testübung Neu');
 go(a).click();
 assert.ok(order(a).length>0,'planOrder gesetzt');
 assert.ok(!ids(a).includes(exercise),'alte Übung weg');
 assert.ok(order(a).some(id=>/testubung|neu/i.test(id)||a.get(`POOL["${id}"].n`)==='Testübung Neu'));
 assert.equal(dlgOpen(a),false,'Dialog zu');
 assert.ok(a.w.document.querySelector(`[data-ex="${order(a).find(id=>a.get(`POOL["${id}"].n`)==='Testübung Neu')}"]`),'neue Karte im DOM');
 // Leerer Name: Fehler im Dialog, alte Karte unverändert
 const b=await run({local});
 const before=b.w.document.querySelector(`[data-ex="${exercise}"]`);
 open(b,'   ');go(b).click();
 assert.ok(b.w.document.querySelector('#swap-dlg-body .dlg-err'),'Fehler sichtbar');
 assert.equal(dlgOpen(b),true);
 assert.equal(b.w.document.querySelector(`[data-ex="${exercise}"]`),before,'alte Karte unverändert');
 a.dom.window.close();b.dom.window.close();

 // Mit (gestelltem) animate: erst Ausblenden, Tausch erst nach onfinish, nur einmal
 const c=await run({local});
 const anims=[];
 c.w.Element.prototype.animate=function(kf,o){const an={kf,o,el:this,cancel(){this.cancelled=true;}};anims.push(an);return an;};
 const old=c.w.document.querySelector(`[data-ex="${exercise}"]`);
 open(c,'Fade Übung');go(c).click();
 assert.equal(anims.length,1);assert.equal(anims[0].el,old);assert.equal(anims[0].o.duration,180);assert.equal(anims[0].o.easing,'ease-in');
 assert.ok(ids(c).includes(exercise),'noch nicht getauscht');
 go(c)&&go(c).click(); // zweiter Tipp
 c.get('(function(){})()');
 anims[0].onfinish();
 assert.ok(!ids(c).includes(exercise),'nach Ausblenden getauscht');
 const nid=order(c).find(id=>c.get(`POOL["${id}"].n`)==='Fade Übung');
 assert.ok(nid);
 assert.equal(anims.length,2);assert.equal(anims[1].o.duration,320);assert.equal(anims[1].el.getAttribute('data-ex'),nid);
 assert.equal(order(c).filter(id=>id===nid).length,1,'nur ein Tausch');
 // Fehler nach dem Ausblenden (Name schon im Tag): alte Karte kommt zurück, Fehler im Dialog
 const d=await run({local});
 const an2=[];
 d.w.Element.prototype.animate=function(kf,o){const an={kf,o,el:this,cancel(){this.cancelled=true;}};an2.push(an);return an;};
 const dup=d.get(`POOL[dayById("total").ex[1].id].n`);
 d.get('var realSwapError=swapError,skipOnce=true;swapError=function(a,b,c){if(skipOnce){skipOnce=false;return null;}return realSwapError(a,b,c);}'); // Vorabprüfung aus: Absicherung nach dem Tausch prüfen
 open(d,dup);go(d).click();
 assert.equal(an2.length,1);
 an2[0].onfinish();
 assert.ok(an2[0].cancelled);assert.equal(an2.length,2);assert.equal(an2[1].o.duration,180);
 assert.ok(d.w.document.querySelector('#swap-dlg-body .dlg-err'),'Fehler sichtbar');
 assert.equal(dlgOpen(d),true);
 // Früh geprüft: doppelter Name und aktuelle Übung starten keine Animation, Dialog bleibt offen
 for(const pick of [d.get('POOL[dayById("total").ex[2].id].n'),d.get(`POOL["${exercise}"].n`)]){
  const n0=an2.length;
  open(d,pick);go(d).click();
  assert.equal(an2.length,n0,'keine Animation bei Fehlernamen');
  assert.equal(dlgOpen(d),true);
  assert.equal(d.w.document.querySelector('#swap-dlg-body .dlg-err').textContent,d.get(`swapError("total","${exercise}",${JSON.stringify(pick)})`));
 }
 assert.match(d.w.document.querySelector('#swap-dlg-body .dlg-err').textContent,/aktuelle Übung/);
 c.dom.window.close();d.dom.window.close();
 console.log('PASS: Tauschen ohne Bewegung sofort, mit Bewegung aus-/einblenden, Doppeltipp und Fehler');
})().catch(e=>{console.error(e);process.exitCode=1;});
