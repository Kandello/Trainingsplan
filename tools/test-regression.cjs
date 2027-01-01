const { run } = require('./test.cjs');
const first = 'tb-lying-leg-curl',
  second = 'tb-any-squat';
const path = 'users/google-user/sessions/total_2026-09-10';
const remote = [
  {
    date: '2026-09-10',
    dayId: 'total',
    entries: {
      [first]: { w: 20, t: 'up' },
      [second]: { w: 30, t: 'hold' },
    },
  },
];
function check(name, ok) {
  console.log(ok ? 'PASS' : 'FAIL', name);
  if (!ok) process.exitCode = 1;
}
function startImport(app, data) {
  let input, reader;
  const doc = app.w.document,
    create = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = create(tag);
    if (tag === 'input') input = el;
    return el;
  };
  app.get('importData()');
  doc.createElement = create;
  app.w.FileReader = class {
    readAsText() {
      reader = this;
    }
  };
  Object.defineProperty(input, 'files', { value: [new app.w.File([JSON.stringify(data)], 'backup.json')] });
  input.dispatchEvent(new app.w.Event('change'));
  return () => {
    reader.result = JSON.stringify(data);
    reader.onload();
  };
}
async function main() {
  let app = await run({ remote });
  app.setFailure(true);
  app.get("deleteEntry(sessions[0],'tb-lying-leg-curl')");
  await app.settle();
  app.get("sessions[0].entries['tb-any-squat'].w=35;saveSessions();Sync.push(sessions[0])");
  await app.settle();
  app.setFailure(false);
  app.get('Sync.retry()');
  await app.settle();
  const saved = app.documents.get(path).entries;
  check('Löschung und Änderung bleiben erhalten', !saved[first] && saved[second].w === 35);
  app.dom.window.close();

  app = await run({ remote });
  const storage = app.snapshot();
  app.dom.window.close();
  app = await run({ storage, remote: [] });
  check('Andernorts gelöschte Sitzung bleibt gelöscht', !app.documents.has(path));
  app.dom.window.close();

  const plan = (id) => ({ id, name: id, days: [{ id: id + '-a', name: 'A', base: [] }] });
  const item = {
    operation: 'plan',
    owner: 'google-user',
    id: 'plan',
    token: '1',
    data: { order: {}, exercises: {}, spec: {}, templates: [], plans: [plan('local')] },
  };
  app = await run({ remotePlan: { plans: [plan('cloud')] }, outbox: { 'google-user:plan': item } });
  const ids = app.documents.get('users/google-user/state/plan').plans.map((p) => p.id);
  check('Beide Pläne bleiben nach Retry vorhanden', ids.includes('local') && ids.includes('cloud'));
  app.dom.window.close();

  const backup = {
    app: 'trainingsplan',
    version: 3,
    sessions: remote,
    plan: {
      order: {},
      exercises: {},
      plans: [],
      templates: [],
      spec: { [first]: { rest: 90, sets: 3, rmin: 8, rmax: 10 } },
    },
  };
  app = await run({ remote });
  const finish = startImport(app, backup);
  await app.changeAuth('other');
  finish();
  await app.settle();
  check('Import bleibt an Konto gebunden', !app.documents.has(path.replace('google-user', 'other')));
  app.dom.window.close();

  app = await run({ remote: [] });
  const late = startImport(app, backup);
  await app.changeAuth('other');
  await app.changeAuth('google-user');
  late();
  await app.settle();
  check('Import über A → B → A wird verworfen', !app.documents.has(path));
  app.dom.window.close();

  app = await run({ signedOut: true });
  startImport(app, backup)();
  check('Pausenzeit bleibt erhalten', app.get('exSpec["tb-lying-leg-curl"]?.rest') === 90);
  app.dom.window.close();

  app = await run({ signedOut: true });
  let error;
  try {
    startImport(app, { ...backup, sessions: [{ ...remote[0], date: 'unbekannt' }] })();
  } catch (e) {
    error = e.message;
  }
  const bad = app.get('store.read(K_SESSIONS,[]).some(s=>s.date==="unbekannt")');
  const snapshot = app.snapshot();
  app.dom.window.close();
  try {
    app = await run({ signedOut: true, storage: snapshot });
    app.dom.window.close();
  } catch (e) {
    error = e.message;
  }
  check('Ungültiges Datum abgewiesen, Neustart möglich', !error && !bad);
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 2;
});
