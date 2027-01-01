const assert = require('node:assert/strict');
const { run, local: remote, exercise, secondExercise } = require('./test.cjs');
const prefix = 'trainingsplan.v3.accounts.minmax-workouttracker.';
const profile = prefix + 'profile.google-user';
const session = 'users/google-user/sessions/total_2026-09-10';
const plain = (v) => JSON.parse(JSON.stringify(v));
(async () => {
  let a = await run({ remote });
  assert.equal(a.calls.writes.length, 0, 'Read-only startup must not overwrite remote data');
  const before = a.snapshot()[profile];
  const set = a.w.Storage.prototype.setItem;
  a.w.Storage.prototype.setItem = function (k, v) {
    if (k === profile) throw Error('QuotaExceededError');
    set.call(this, k, v);
  };
  assert.throws(
    () =>
      a.get(
        'Sync.importBackup(stageBackup({sessions:[],plan:{plans:[{id:"plan-a",name:"Plan",days:[{id:"a",name:"Tag",base:[]}]}]}}))',
      ),
    /gesichert/,
  );
  assert.equal(a.snapshot()[profile], before);
  assert.equal(a.get('userPlans.length'), 0);
  assert.equal(a.w.document.getElementById('storage-warning').hidden, false);
  assert.equal(a.calls.writes.length, 0);
  a.w.Storage.prototype.setItem = set;
  for (const date of ['2025-02-29', '2026-02-30', '2026-11-31', '31.12.2026', '']) {
    assert.throws(
      () => a.get('stageBackup({sessions:[{date:' + JSON.stringify(date) + ',dayId:"total",entries:{}}]})'),
      /Ungültige/,
    );
  }
  assert.equal(a.get('validDate("2024-02-29")'), true);
  assert.throws(
    () => a.get('stageBackup({sessions:[],plan:{spec:{"tb-lying-leg-curl":{sets:100,rmin:5}}}})'),
    /Ungültige/,
  );
  assert.equal(a.snapshot()[profile], before);
  a.setFailure(true);
  a.get(
    'sessions[0].entries["tb-any-squat"].w=39;Sync.push(sessions[0]);deleteEntry(sessions[0],"tb-lying-leg-curl")',
  );
  await a.settle();
  const stored = a.snapshot();
  assert.ok(a.documents.get(session).entries[exercise]);
  a.dom.window.close();
  a = await run({ storage: stored, remote });
  assert.equal(a.documents.get(session).entries[secondExercise].w, 39);
  assert.equal(a.documents.get(session).entries[exercise], undefined);
  a.setFailure(true);
  a.get('deleteSession(sessions[0])');
  a.get(
    'sessions=[{dayId:"total",date:"2026-09-10",entries:{"tb-lying-leg-curl":{w:55,t:"up"}}}];Sync.push(sessions[0])',
  );
  await a.settle();
  a.setFailure(false);
  a.get('Sync.retry()');
  await a.settle();
  assert.deepEqual(Object.keys(a.documents.get(session).entries), [exercise]);
  const guest = prefix + 'profile.guest';
  const keep = a.snapshot()[guest];
  a.setSignOutFailure(true);
  const cancel = a.get('Sync.forgetProfile()');
  a.w.document.getElementById('confirm-yes').click();
  await cancel;
  await a.settle();
  assert.ok(a.snapshot()[profile]);
  a.setSignOutFailure(false);
  const ok = a.get('Sync.forgetProfile()');
  a.w.document.getElementById('confirm-yes').click();
  await ok;
  await a.settle();
  assert.equal(a.get('store.owner'), 'guest');
  assert.equal(a.snapshot()[profile], undefined);
  assert.equal(a.snapshot()[guest], keep);
  assert.ok(a.documents.has(session));
  a.dom.window.close();

  // An exercise can move between days of one plan without losing its earlier history.
  a = await run({ signedOut: true, local: remote });
  const moved = a.get(`swapExercise("upper",dayById("upper").ex[0].id,"LyingLegCurl")`);
  assert.equal(moved, null);
  assert.equal(a.get('POOL["tb-lying-leg-curl"].dayId'), 'upper');
  assert.equal(a.get('stageBackup(JSON.parse(JSON.stringify({sessions,plan:planData()}))).added'), 2);
  a.dom.window.close();

  const bad = { ...remote[0], date: 'unbekannt' };
  a = await run({ signedOut: true, local: [bad, ...remote] });
  assert.equal(a.get('sessions.length'), 1);
  assert.deepEqual(plain(a.get('store.read("trainingsplan.v2.quarantine",[])')), [bad]);
  const reload = a.snapshot();
  a.dom.window.close();
  a = await run({ signedOut: true, storage: reload });
  assert.equal(a.get('store.read("trainingsplan.v2.quarantine",[]).length'), 1);
  a.dom.window.close();
  console.log('PASS: atomic writes, validation, retries across restart, profile erasure, quarantine');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
