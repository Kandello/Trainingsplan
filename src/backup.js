function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
function record(v) {
  return v && typeof v === 'object' && !Array.isArray(v);
}
function validId(id) {
  return (
    typeof id === 'string' &&
    /^[a-zA-Z0-9_-]{1,240}$/.test(id) &&
    !Object.hasOwn(Object.prototype, id) &&
    !/^__.*__$/.test(id)
  );
}
function validEntry(e) {
  const kg = (v) => Number.isFinite(v) && v >= 0 && v <= 1000000;
  return (
    record(e) &&
    (e.w == null || kg(e.w)) &&
    (e.t == null || ['up', 'hold', 'down'].includes(e.t)) &&
    (e.w != null || e.t != null) &&
    (e.s == null || (Array.isArray(e.s) && e.s.length <= 99 && e.s.every(kg)))
  );
}
function validSession(s) {
  return (
    record(s) &&
    validDate(s.date) &&
    validId(s.dayId) &&
    record(s.entries) &&
    Object.keys(s.entries).length <= 500 &&
    Object.entries(s.entries).every(([id, e]) => validId(id) && validEntry(e))
  );
}
function loadSessions() {
  const raw = store.read(K_SESSIONS, []);
  const list = Array.isArray(raw) ? raw : [raw];
  const invalid = list.filter((s) => !validSession(s));
  if (invalid.length) {
    const key = 'trainingsplan.v2.quarantine';
    const old = store.read(key, []);
    const known = new Set(old.map((v) => JSON.stringify(v)));
    const extra = invalid.filter((v) => !known.has(JSON.stringify(v)));
    if (extra.length && store.available) {
      // Move instead of copying so a full profile can still be recovered.
      try {
        store.patch({ [key]: old.concat(extra), [K_SESSIONS]: list.filter(validSession) });
      } catch (e) {
        setTimeout(() => toast(e.message), 0);
      }
    }
    setTimeout(() => toast('Ungültige Trainings übersprungen. Rohdaten über Sicherung exportieren.'), 0);
  }
  return list.filter(validSession);
}
function planData() {
  return { order: planOrder, exercises: customEx, spec: exSpec, plans: userPlans, templates: userTemplates };
}
function planFields(p) {
  return {
    [K_PLAN]: p.order,
    [K_CUSTOMEX]: p.exercises,
    [K_EXSPEC]: p.spec,
    [K_PLANS]: p.plans,
    [K_TEMPLATES]: p.templates,
  };
}
function usePlan(p) {
  planOrder = p.order;
  customEx = p.exercises;
  exSpec = p.spec;
  userPlans = p.plans;
  userTemplates = p.templates;
}

function exportData() {
  const payload = {
    app: 'trainingsplan',
    version: 3,
    exported: new Date().toISOString(),
    sessions,
    plan: planData(),
    recovery: store.read(K_RECOVERY, null),
    quarantine: store.read('trainingsplan.v2.quarantine', []),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = 'trainingsplan-' + todayISO() + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// A backup is staged without mutating the live profile, DOM or upload queue.
function stageBackup(parsed) {
  function check(ok) {
    if (!ok) throw new Error('Ungültige Sicherung. Datum, Übungen und Planstruktur prüfen.');
  }
  const name = (v) => typeof v === 'string' && v.trim() && v.length <= 200;
  const count = (n) => Number.isInteger(n) && n >= 1 && n <= 99;
  function spec(o, old) {
    check(
      record(o) && count(o.sets) && count(o.rmin) && (o.rmax == null || (count(o.rmax) && o.rmax >= o.rmin)),
    );
    const rest = o.rest ?? old?.rest;
    check(rest == null || (Number.isInteger(rest) && rest >= REST_MIN && rest <= REST_MAX));
    return { sets: o.sets, rmin: o.rmin, rmax: o.rmax ?? null, ...(rest == null ? {} : { rest }) };
  }
  check(record(parsed) && Array.isArray(parsed.sessions) && parsed.sessions.length <= 50000);
  check(parsed.app == null || parsed.app === 'trainingsplan');
  check(parsed.version == null || [1, 2, 3].includes(parsed.version));
  const next = JSON.parse(JSON.stringify(planData()));
  const p = parsed.plan ?? {};
  check(record(p));
  if (parsed.plan != null) check(['plans', 'order', 'spec', 'exercises', 'templates'].some((k) => k in p));
  for (const key of ['exercises', 'spec', 'order']) check(p[key] === undefined || record(p[key]));
  check(p.plans === undefined || Array.isArray(p.plans));
  const plans = new Map(next.plans.map((v) => [v.id, v])),
    imported = new Set();
  for (const v of p.plans || []) {
    check(record(v) && validId(v.id) && v.id !== MINMAX_PLAN_ID && !imported.has(v.id) && name(v.name));
    imported.add(v.id);
    check(Array.isArray(v.days) && v.days.length > 0 && v.days.length <= 31);
    const plan = {
      id: v.id,
      name: v.name,
      days: v.days.map((d) => {
        check(record(d) && validId(d.id) && name(d.name) && Array.isArray(d.base) && d.base.length <= 500);
        check(d.base.every(validId) && new Set(d.base).size === d.base.length);
        return { id: d.id, name: d.name, base: d.base };
      }),
    };
    if (v.builder) {
      check(record(v.builder) && record(v.builder.input));
      plan.builder = {
        input: window.MinMaxStudio ? window.MinMaxStudio.config(v.builder.input) : v.builder.input,
        templateId: validId(v.builder.templateId) ? v.builder.templateId : null,
      };
    }
    plans.set(plan.id, plan);
  }
  next.plans = Array.from(plans.values());
  check(next.plans.length <= 1000);
  const days = new Map(BASE_DAYS.map((d) => [d.id, MINMAX_PLAN_ID]));
  for (const plan of next.plans)
    for (const d of plan.days) {
      check(!days.has(d.id));
      days.set(d.id, plan.id);
    }
  const pool = new Map(Object.entries(POOL));
  for (const [id, e] of Object.entries(p.exercises || {})) {
    check(validId(id) && record(e) && days.has(e.dayId) && (!e.id || e.id === id));
    const owner = days.get(e.dayId);
    check((e.planId == null || e.planId === owner) && (!pool.has(id) || pool.get(id).planId === owner));
    const x = { id, dayId: e.dayId, planId: owner };
    if (e.empty) x.empty = true;
    else {
      check(name(e.n));
      Object.assign(x, spec(e), {
        n: e.n,
        p: typeof e.p === 'string' ? e.p : '',
        planTrend: null,
        bodyweight: !!e.bodyweight,
      });
    }
    if (validId(e.targetMuscle)) x.targetMuscle = e.targetMuscle;
    if (validId(e.catalogueId)) x.catalogueId = e.catalogueId;
    next.exercises[id] = x;
    pool.set(id, x);
  }
  // Swapping an exercise to another day changes its current dayId, but not
  // its original slot or its recorded training dates in the same plan.
  function belongs(id, dayId) {
    const exercise = pool.get(id);
    return (
      exercise &&
      (exercise.dayId === dayId || (Object.hasOwn(next.exercises, id) && exercise.planId === days.get(dayId)))
    );
  }
  for (const id of imported)
    for (const day of plans.get(id).days) check(day.base.every((k) => belongs(k, day.id)));
  for (const [id, o] of Object.entries(p.spec || {})) {
    check(validId(id) && pool.has(id));
    next.spec[id] = spec(o, next.spec[id]);
  }
  for (const [id, order] of Object.entries(p.order || {})) {
    check(
      days.has(id) && Array.isArray(order) && order.length <= 500 && new Set(order).size === order.length,
    );
    check(order.every((k) => belongs(k, id)));
    next.order[id] = order;
  }
  if (p.templates !== undefined) {
    check(Array.isArray(p.templates) && TemplateText.library(p.templates).length === p.templates.length);
    next.templates = TemplateText.merge(next.templates, p.templates, false);
    check(
      next.templates.filter((t) => !t.deleted).length <= 50 &&
        new Blob([JSON.stringify(next.templates)]).size <= 400000,
    );
  }
  if (parsed.plan) {
    check(['order', 'spec', 'exercises'].every((k) => Object.keys(next[k]).length <= 10000));
    check(new Blob([JSON.stringify(next)]).size < 1000000);
  }
  const key = (s) => s.dayId + '_' + s.date;
  const all = new Map(sessions.map((s) => [key(s), s])),
    changes = new Map();
  let added = 0;
  for (const s of parsed.sessions) {
    check(validSession(s) && days.has(s.dayId) && !changes.has(key(s)));
    const prev = all.get(key(s));
    const row = { date: s.date, dayId: s.dayId, entries: { ...prev?.entries } };
    const patch = {};
    for (const [id, e] of Object.entries(s.entries)) {
      check(belongs(id, s.dayId));
      const entry = { w: e.w ?? null, t: e.t ?? null };
      if (e.s?.length) entry.s = e.s;
      else if (row.entries[id]?.s) entry.s = null;
      row.entries[id] = patch[id] = entry;
      added++;
    }
    if (Object.keys(patch).length) {
      all.set(key(s), row);
      changes.set(key(s), { ...row, entries: patch });
    }
  }
  return {
    plan: parsed.plan ? next : null,
    rows: Array.from(all.values()).sort((a, b) => a.date.localeCompare(b.date)),
    changes,
    added,
  };
}

function importData() {
  const owner = store.owner,
    epoch = Sync.epoch;
  const current = () => store.owner === owner && Sync.epoch === epoch && store.available && !store.isStale();
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.addEventListener(
    'change',
    () => {
      const file = input.files?.[0];
      if (!file || !current()) return;
      if (file.size > 16 * 1024 * 1024) {
        toast('Sicherung ist größer als 16 MB');
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => toast('Datei konnte nicht gelesen werden');
      reader.onload = () => {
        if (!current()) {
          toast('Profil geändert. Bitte Sicherung erneut auswählen.');
          return;
        }
        try {
          const result = stageBackup(JSON.parse(String(reader.result)));
          if (!current()) return;
          Sync.importBackup(result);
          rebuildPlanRegistry();
          renderPlanBar();
          buildTabs();
          rebuildAll();
          toast(result.added ? plural(result.added, 'Wert', 'Werte') + ' importiert' : 'Plan übernommen');
        } catch (e) {
          toast(e instanceof SyntaxError ? 'Ungültige JSON-Datei' : e.message);
        }
      };
      reader.readAsText(file);
    },
    { once: true },
  );
  input.click();
}
