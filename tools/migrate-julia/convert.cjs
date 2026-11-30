#!/usr/bin/env node
/* Wandelt einen Export aus Julias alter App („Daten exportieren“) in eine
   Datei um, die Trainingsplan über Menü → Importieren übernimmt.
   Ihr fest eingebauter Plan wird dabei zu einem eigenen Plan.

   Aufruf: node tools/migrate-julia/convert.cjs <export-alt.json> <import-neu.json> */
'use strict';
const fs = require('fs');
const path = require('path');
const { transformPlan, checkSessions, romanIds, PLAN_ID } = require('./transform.cjs');

function convert(oldExport, roman) {
  if (!oldExport || !Array.isArray(oldExport.sessions)) throw new Error('Kein Export der alten App (sessions fehlt).');
  const sessions = oldExport.sessions.map(s => Object.assign({ id: s.dayId + '_' + s.date }, s));
  const t = transformPlan(oldExport.plan, roman);
  const problems = t.problems.concat(checkSessions(sessions, roman));
  const days = new Set(t.plan.plans.flatMap(p => p.days.map(d => d.id)));
  const known = new Set(Object.keys(t.plan.exercises));
  sessions.forEach(s => {
    if (!days.has(s.dayId)) problems.push('Training ' + s.id + ' gehört zu keinem bekannten Tag.');
    Object.keys(s.entries || {}).forEach(id => { if (!known.has(id)) problems.push('Training ' + s.id + ': unbekannte Übung ' + id); });
  });
  const out = { app: 'trainingsplan', version: 3, exported: new Date().toISOString(), source: 'julias-training',
    sessions: oldExport.sessions, plan: t.plan };
  const dates = sessions.map(s => s.date).sort();
  const values = sessions.reduce((n, s) => n + Object.keys(s.entries || {}).length, 0);
  return { out, problems, summary: { sessions: sessions.length, values, first: dates[0], last: dates[dates.length - 1], stats: t.stats } };
}

module.exports = { convert, PLAN_ID };
if (require.main === module) {
  const [src, dst] = process.argv.slice(2);
  if (!src || !dst) { console.error('Aufruf: convert.cjs <export-alt.json> <import-neu.json>'); process.exit(2); }
  const roman = romanIds(fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8'));
  const r = convert(JSON.parse(fs.readFileSync(src, 'utf8')), roman);
  console.log('Trainings:', r.summary.sessions, '| Werte:', r.summary.values, '| Zeitraum:', r.summary.first, 'bis', r.summary.last);
  console.log('Übungen neu zugeordnet:', r.summary.stats.reassigned, '| aus eingebautem Plan:', r.summary.stats.added, '| eigene weitere Pläne:', r.summary.stats.ownPlans);
  if (r.problems.length) { console.log('Abbruch, keine Datei geschrieben:'); r.problems.forEach(p => console.log('- ' + p)); process.exit(1); }
  fs.writeFileSync(dst, JSON.stringify(r.out, null, 2));
  console.log('Geschrieben:', dst);
}
