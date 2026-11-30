/* Baut Julias Daten aus ihrer alten App so um, dass Trainingsplan sie als
   eigenen Plan zeigt. Reine Funktionen ohne Netz; benutzt von convert.cjs. */
'use strict';
const PLAN_ID = 'plan-julia';
const PLAN_NAME = 'Julias Trainingsplan';
const OLD_BUILTIN_ID = 'minmax';
const JULIA_DAYS = require('./julia-base-days.json');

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

module.exports = { transformPlan, checkSessions, romanIds, PLAN_ID };
