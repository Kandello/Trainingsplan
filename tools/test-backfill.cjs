// Training nachtragen: Kopie der Startseite, vorausgefüllte Liste, Speichern mit Datum.
const assert=require('node:assert/strict'),{run,exercise,secondExercise}=require('./test.cjs');
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const ago=n=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-n);return iso(d);};
(async()=>{
 const local=[
  {date:ago(20),dayId:'total',entries:{[exercise]:{w:40,t:'hold'},[secondExercise]:{w:70,t:'hold'}}},
  {date:ago(10),dayId:'total',entries:{[exercise]:{w:45,t:'up'}}},
  {date:ago(3),dayId:'total',entries:{[exercise]:{w:80,t:'hold'}}}
 ];
 const drafts={[exercise]:{w:'99',t:'down'}};
 const a=await run({local,drafts});
 const w=a.w,doc=w.document;
 const draftsAtStart=a.get('JSON.stringify(drafts)');
 const $=s=>doc.querySelector(s);
 const dlg=$('#backfill-dialog');
 const field=id=>$(`#backfill-dialog [data-bf="${id}"] input`);
 const type=(el,v)=>{el.value=v;el.dispatchEvent(new w.Event(el.type==='date'?'change':'input',{bubbles:true}));};
 const session=d=>JSON.parse(a.get('JSON.stringify(sessions)')).find(s=>s.date===d&&s.dayId==='total');
 const saves=()=>Array.from(doc.querySelectorAll('#backfill-dialog .bf-save'));
 const openDay=()=>{$('.overview-backfill').click();$('#backfill-dialog [data-backfill-day="total"]').click();};

 // Icon-only button on the start screen opens a copy of the day tiles.
 assert.equal($('.overview-backfill').textContent,'');
 assert.equal($('.overview-backfill').getAttribute('aria-label'),'Training nachtragen');
 $('.overview-backfill').click();assert.equal(dlg.open,true);
 assert.equal(dlg.querySelectorAll('[data-backfill-day]').length,doc.querySelectorAll('#day-overview-grid .day-tile').length);
 // A day opens the list, prefilled from the last training before yesterday.
 $('#backfill-dialog [data-backfill-day="total"]').click();
 assert.equal($('#bf-date').value,ago(1));assert.equal($('#bf-date').max,ago(0));
 assert.equal(field(exercise).value,'80');assert.equal(field(secondExercise).value,'','not part of the last training');
 assert.equal(saves().length,2,'save button on top and bottom');
 // Another date takes the training before that date.
 type($('#bf-date'),ago(5));
 assert.equal(field(exercise).value,'45');
 assert.equal($(`#backfill-dialog [data-bf="${exercise}"] [aria-checked="true"]`).dataset.t,'up');
 // Back returns to the day tiles, then closes.
 assert.equal(w.minmaxBack(),true);assert.equal(dlg.open,true);assert.ok($('#backfill-dialog [data-backfill-day]'));
 assert.equal(w.minmaxBack(),true);assert.equal(dlg.open,false);

 // Saving unchanged stores the copied values for the date; running drafts stay.
 openDay();type($('#bf-date'),ago(5));saves()[0].click();
 assert.equal(dlg.open,false);
 assert.deepEqual(session(ago(5)).entries,{[exercise]:{w:45,t:'up'}});
 assert.equal(a.get('JSON.stringify(drafts)'),draftsAtStart);
 assert.ok(a.calls.writes.includes(`users/google-user/sessions/total_${ago(5)}`),'synced');
 assert.equal(a.get(`lastWeight('${exercise}')`),80,'older training does not change the latest weight');

 // Edited values survive a date change; empty fields are not saved.
 openDay();
 type(field(secondExercise),'72,5');$(`#backfill-dialog [data-bf="${exercise}"] [data-t="down"]`).click();
 type($('#bf-date'),ago(2));
 assert.equal(field(secondExercise).value,'72,5');
 type(field(exercise),'');saves()[1].click();
 assert.deepEqual(session(ago(2)).entries,{[secondExercise]:{w:72.5,t:'hold'}});

 // An existing training on that date is never overwritten.
 openDay();type($('#bf-date'),ago(3));
 assert.ok(saves().every(b=>b.disabled));assert.match(dlg.textContent,/schon eingetragen/);
 assert.equal(session(ago(3)).entries[exercise].w,80);
 // Future dates cannot be saved.
 type($('#bf-date'),iso(new Date(Date.now()+3*864e5)));assert.ok(saves().every(b=>b.disabled));
 a.dom.window.close();
 console.log('PASS: backfill button, day tiles, prefill by date, back navigation, save for past date, drafts untouched, no overwrite');
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
