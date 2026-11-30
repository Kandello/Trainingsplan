#!/usr/bin/env node
/* Einmaliger Umzug von Julias Trainingsdaten aus dem alten Firebase-Projekt
   (julias-trainingsplan) in das gemeinsame Projekt (minmax-workouttracker).

   Ohne --write: nur lesen, Sicherung schreiben, Vorschau zeigen. Nichts wird
   verändert. Das alte Projekt wird in keinem Fall verändert.

   Aufruf:
     node tools/migrate-julia/migrate.cjs --email <julias-google-adresse> --out <ordner> [--write]

   Zugriff: Zugriffstoken des Projekteigentümers, aus GOOGLE_ACCESS_TOKEN oder
   `gcloud auth print-access-token`. */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SOURCE_PROJECT = 'julias-trainingsplan';
const TARGET_PROJECT = 'minmax-workouttracker';
const PLAN_ID = 'plan-julia';
const PLAN_NAME = 'Julias Trainingsplan';
const OLD_BUILTIN_ID = 'minmax';
const JULIA_DAYS = require('./julia-base-days.json');

/* ---------- Firestore-Werte (REST-Format) ---------- */
function decode(v) {
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return { __timestamp: v.timestampValue };
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
  if ('mapValue' in v) return decodeFields(v.mapValue.fields || {});
  throw new Error('Unbekannter Feldtyp: ' + Object.keys(v).join(','));
}
function decodeFields(f) { const o = {}; for (const k of Object.keys(f)) o[k] = decode(f[k]); return o; }
function encode(x) {
  if (x === null || x === undefined) return { nullValue: null };
  if (typeof x === 'boolean') return { booleanValue: x };
  if (typeof x === 'number') return Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x };
  if (typeof x === 'string') return { stringValue: x };
  if (Array.isArray(x)) return { arrayValue: { values: x.map(encode) } };
  if (x.__timestamp) return { timestampValue: x.__timestamp };
  return { mapValue: { fields: encodeFields(x) } };
}
function encodeFields(o) { const f = {}; for (const k of Object.keys(o)) if (o[k] !== undefined) f[k] = encode(o[k]); return f; }

/* ---------- Umbau des Plans (rein, ohne Netz, getestet) ---------- */
function romanIds(indexHtml) {
  const i = indexHtml.indexOf('const BASE_DAYS = [');
  const j = indexHtml.indexOf('\n];', i) + 3;
  const days = require('vm').runInNewContext(indexHtml.slice(i + 18, j));
  return { days: days.map(d => d.id), exercises: days.flatMap(d => d.ex.map(e => e.id)) };
}

function transformPlan(src, roman) {
  src = src || {};
  const problems = [];
  const exercises = JSON.parse(JSON.stringify(src.exercises || {}));
  const ownPlans = Array.isArray(src.plans) ? JSON.parse(JSON.stringify(src.plans)) : [];
  if (ownPlans.some(p => p && p.id === PLAN_ID)) problems.push('Plan-Kennung ' + PLAN_ID + ' ist bereits vergeben.');

  // Übungen des alten eingebauten Plans gehören ab jetzt zu Julias eigenem Plan.
  let reassigned = 0;
  for (const id of Object.keys(exercises)) {
    const e = exercises[id];
    if (e && typeof e === 'object' && (!e.planId || e.planId === OLD_BUILTIN_ID)) { e.planId = PLAN_ID; reassigned++; }
  }
  // Basis-Übungen werden zu gespeicherten Übungen; Julias eigene Änderungen haben Vorrang.
  let added = 0;
  for (const d of JULIA_DAYS) for (const e of d.ex) {
    if (exercises[e.id]) continue;
    exercises[e.id] = { id: e.id, n: e.n, sets: e.sets, rmin: e.rmin, rmax: e.rmax, p: e.p,
      dayId: d.id, planId: PLAN_ID, bodyweight: !!e.bodyweight, retired: !!e.retired };
    added++;
  }
  const plan = { id: PLAN_ID, name: PLAN_NAME,
    days: JULIA_DAYS.map(d => ({ id: d.id, name: d.name, base: d.ex.filter(e => !e.retired).map(e => e.id) })) };

  const result = { order: src.order || {}, exercises, spec: src.spec || {}, plans: [plan].concat(ownPlans),
    templates: Array.isArray(src.templates) ? src.templates : [] };

  // Nichts darf auf Romans eingebauten Plan zeigen, sonst bekäme Julia ihn angezeigt.
  if (roman) {
    const clash = [];
    for (const d of Object.keys(result.order)) if (roman.days.includes(d)) clash.push('Reihenfolge: ' + d);
    for (const id of Object.keys(exercises)) {
      if (roman.exercises.includes(id)) clash.push('Übung: ' + id);
      if (exercises[id] && roman.days.includes(exercises[id].dayId)) clash.push('Übung ' + id + ' an Tag ' + exercises[id].dayId);
    }
    for (const id of Object.keys(result.spec)) if (roman.exercises.includes(id)) clash.push('Einstellung: ' + id);
    if (clash.length) problems.push('Überschneidung mit dem MinMax-Plan: ' + clash.join(', '));
  }
  return { plan: result, stats: { reassigned, added, ownPlans: ownPlans.length }, problems };
}

function checkSessions(sessions, roman) {
  const problems = [];
  for (const s of sessions) {
    if (typeof s.date !== 'string' || typeof s.dayId !== 'string' || !s.entries || typeof s.entries !== 'object')
      problems.push('Training ' + s.id + ' ist unvollständig.');
    else if (s.id !== s.dayId + '_' + s.date) problems.push('Training ' + s.id + ' hat eine unerwartete Kennung.');
    if (roman && roman.days.includes(s.dayId)) problems.push('Training ' + s.id + ' gehört zu einem MinMax-Tag.');
  }
  return problems;
}

/* ---------- Netz ---------- */
function token() {
  if (process.env.GOOGLE_ACCESS_TOKEN) return process.env.GOOGLE_ACCESS_TOKEN.trim();
  return execFileSync('gcloud', ['auth', 'print-access-token'], { encoding: 'utf8' }).trim();
}
async function api(url, project, opts) {
  opts = opts || {};
  const res = await fetch(url, { method: opts.method || 'GET',
    headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json', 'x-goog-user-project': project },
    body: opts.body ? JSON.stringify(opts.body) : undefined });
  const text = await res.text();
  if (res.status === 404 && opts.allow404) return null;
  if (!res.ok) throw new Error(res.status + ' ' + url + '\n' + text);
  return text ? JSON.parse(text) : {};
}
const docsBase = p => 'https://firestore.googleapis.com/v1/projects/' + p + '/databases/(default)/documents';

async function uidFor(project, email) {
  const r = await api('https://identitytoolkit.googleapis.com/v1/projects/' + project + '/accounts:lookup', project,
    { method: 'POST', body: { email: [email] } });
  const users = (r.users || []);
  if (users.length !== 1) throw new Error('Kein eindeutiges Konto für diese Adresse in ' + project + ' gefunden (' + users.length + ').');
  return users[0].localId;
}
async function listDocs(project, uid, coll) {
  const out = []; let pageToken = '';
  do {
    const r = await api(docsBase(project) + '/users/' + uid + '/' + coll + '?pageSize=300' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''), project);
    for (const d of (r.documents || [])) out.push({ id: d.name.split('/').pop(), raw: d });
    pageToken = r.nextPageToken || '';
  } while (pageToken);
  return out;
}

function planIsEmpty(p) {
  if (!p) return true;
  const objEmpty = o => !o || Object.keys(o).length === 0;
  return objEmpty(p.exercises) && objEmpty(p.order) && objEmpty(p.spec) &&
    (!p.plans || p.plans.length === 0) && (!p.templates || p.templates.length === 0);
}

/* ---------- Ablauf ---------- */
async function main() {
  const args = process.argv.slice(2);
  const get = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
  const email = get('--email'), out = get('--out'), write = args.includes('--write');
  if (!email || !out) { console.error('Aufruf: migrate.cjs --email <adresse> --out <ordner> [--write]'); process.exit(2); }
  fs.mkdirSync(out, { recursive: true });
  const roman = romanIds(fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8'));

  const srcUid = await uidFor(SOURCE_PROJECT, email);
  const dstUid = await uidFor(TARGET_PROJECT, email);
  console.log('Konto alt:', srcUid, '| Konto neu:', dstUid);

  // 1. Altes Projekt lesen und vollständig sichern.
  const srcSessions = await listDocs(SOURCE_PROJECT, srcUid, 'sessions');
  const srcState = await listDocs(SOURCE_PROJECT, srcUid, 'state');
  fs.writeFileSync(path.join(out, 'sicherung-altes-projekt.json'), JSON.stringify({ project: SOURCE_PROJECT, uid: srcUid,
    exportedAt: new Date().toISOString(), sessions: srcSessions.map(d => d.raw), state: srcState.map(d => d.raw) }, null, 1));
  const otherState = srcState.filter(d => d.id !== 'plan').map(d => d.id);
  const srcPlanDoc = srcState.find(d => d.id === 'plan');
  const srcPlan = srcPlanDoc ? decodeFields(srcPlanDoc.raw.fields || {}) : null;
  const sessions = srcSessions.map(d => Object.assign({ id: d.id }, decodeFields(d.raw.fields || {})));

  // 2. Umbauen und prüfen.
  const t = transformPlan(srcPlan, roman);
  const problems = t.problems.concat(checkSessions(sessions, roman));
  if (otherState.length) problems.push('Unbekannte Zusatzdaten im alten Projekt: state/' + otherState.join(', state/'));

  // 3. Ziel prüfen: Nichts Vorhandenes wird überschrieben.
  const dstSessions = await listDocs(TARGET_PROJECT, dstUid, 'sessions');
  const dstState = await listDocs(TARGET_PROJECT, dstUid, 'state');
  const dstPlanDoc = dstState.find(d => d.id === 'plan');
  const dstPlan = dstPlanDoc ? decodeFields(dstPlanDoc.raw.fields || {}) : null;
  fs.writeFileSync(path.join(out, 'ziel-vorher.json'), JSON.stringify({ sessions: dstSessions.map(d => d.raw), state: dstState.map(d => d.raw) }, null, 1));
  if (dstSessions.length) problems.push('Im neuen Konto gibt es schon ' + dstSessions.length + ' Trainings.');
  if (!planIsEmpty(dstPlan)) problems.push('Im neuen Konto gibt es schon einen nicht leeren Plan.');

  const days = {}; sessions.forEach(s => { days[s.dayId] = (days[s.dayId] || 0) + 1; });
  const dates = sessions.map(s => s.date).sort();
  console.log('\nVorschau');
  console.log('- Trainings:', sessions.length, dates.length ? '(' + dates[0] + ' bis ' + dates[dates.length - 1] + ')' : '');
  console.log('- je Tag:', JSON.stringify(days));
  console.log('- Plan "' + PLAN_NAME + '": ' + JULIA_DAYS.length + ' Tage; Übungen neu zugeordnet: ' + t.stats.reassigned +
    ', aus dem alten eingebauten Plan übernommen: ' + t.stats.added + ', eigene weitere Pläne: ' + t.stats.ownPlans);
  fs.writeFileSync(path.join(out, 'vorschau-plan.json'), JSON.stringify(t.plan, null, 1));

  if (problems.length) { console.log('\nAbbruch, nichts geschrieben:'); problems.forEach(p => console.log('- ' + p)); process.exit(1); }
  if (!write) { console.log('\nProbelauf beendet. Nichts geschrieben. Für den echten Umzug --write anhängen.'); return; }

  // 4. Schreiben: Trainings nur, wenn es sie noch nicht gibt; Plan nur, wenn er unverändert leer ist.
  const name = (coll, id) => 'projects/' + TARGET_PROJECT + '/databases/(default)/documents/users/' + dstUid + '/' + coll + '/' + id;
  const writes = srcSessions.map(d => ({ update: { name: name('sessions', d.id), fields: d.raw.fields }, currentDocument: { exists: false } }));
  const planFields = encodeFields(Object.assign({}, t.plan, { updatedAt: { __timestamp: new Date().toISOString() } }));
  writes.push({ update: { name: name('state', 'plan'), fields: planFields },
    currentDocument: dstPlanDoc ? { updateTime: dstPlanDoc.raw.updateTime } : { exists: false } });
  if (writes.length > 500) throw new Error('Mehr als 500 Schreibvorgänge; Skript müsste aufgeteilt werden.');
  await api(docsBase(TARGET_PROJECT).replace(/\/documents$/, '/documents:commit'), TARGET_PROJECT, { method: 'POST', body: { writes } });
  console.log('\nGeschrieben (in einem Schritt, alles oder nichts).');

  // 5. Gegenprobe.
  const after = await listDocs(TARGET_PROJECT, dstUid, 'sessions');
  const byId = new Map(after.map(d => [d.id, JSON.stringify(d.raw.fields)]));
  const missing = srcSessions.filter(d => byId.get(d.id) !== JSON.stringify(d.raw.fields)).map(d => d.id);
  if (after.length !== srcSessions.length || missing.length) { console.log('Gegenprobe FEHLGESCHLAGEN:', after.length, 'statt', srcSessions.length, missing); process.exit(1); }
  console.log('Gegenprobe in Ordnung:', after.length, 'Trainings identisch.');
}

module.exports = { transformPlan, checkSessions, romanIds, encode, decode, encodeFields, decodeFields, planIsEmpty, PLAN_ID };
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
