/* Local profiles are atomic snapshots. Legacy keys stay untouched for recovery. */
function createAccountStore() {
  var prefix = 'trainingsplan.v3.accounts.minmax-workouttracker.',
    metaKey = prefix + 'meta';
  var keys = [
    'plan',
    'customExercises',
    'exerciseSpec',
    'sessions',
    'drafts',
    'ui',
    'plans',
    'theme',
    'colors',
    'builderDraft',
    'templates',
    'draftsOk',
  ]
    .map(function (k) {
      return 'trainingsplan.v1.' + k;
    })
    .concat([
      'trainingsplan.v2.recovery',
      'trainingsplan.v2.outbox',
      'trainingsplan.v2.quarantine',
      'trainingsplan.v2.transfer',
    ]);
  var ok = true,
    owner = 'guest',
    profile = { values: {} },
    meta = null,
    error = null,
    seen = {},
    staleHandler = null,
    quiet = 0;
  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }
  function readRaw(k, fallback) {
    var raw = localStorage.getItem(k);
    return raw ? JSON.parse(raw) : fallback;
  }
  function profileKey(id) {
    return prefix + 'profile.' + encodeURIComponent(id);
  }
  function writeRaw(k, v) {
    var raw = JSON.stringify(v);
    localStorage.setItem(k, raw);
    if (localStorage.getItem(k) !== raw) throw new Error('Browser-Speicher konnte nicht geprüft werden.');
  }
  function meaningful(v) {
    var builder = v['trainingsplan.v1.builderDraft'];
    return (
      [
        'plan',
        'customExercises',
        'exerciseSpec',
        'sessions',
        'drafts',
        'plans',
        'theme',
        'colors',
        'templates',
      ].some(function (k) {
        var x = v['trainingsplan.v1.' + k];
        return x && Object.keys(x).length > 0;
      }) ||
      !!(builder && (builder.draft || builder.origin || builder.screen !== 'home')) ||
      Object.keys(v['trainingsplan.v2.outbox'] || {}).length > 0
    );
  }
  var legacy = {};
  try {
    keys.forEach(function (k) {
      var x = readRaw(k, null);
      if (x !== null) legacy[k] = x;
    });
    meta = readRaw(metaKey, null);
    if (!meta) {
      var pending = meaningful(legacy);
      if (pending) writeRaw(prefix + 'legacyBackup', { values: legacy, savedAt: new Date().toISOString() });
      owner = pending ? 'legacy' : 'guest';
      profile = { values: legacy };
      writeRaw(profileKey(owner), profile);
      // Only queued operations carry a reliable pre-upgrade account owner.
      Object.values(legacy['trainingsplan.v2.outbox'] || {}).forEach(function (item) {
        if (!item.owner || ['local', 'guest', 'legacy'].includes(item.owner)) return;
        var p = readRaw(profileKey(item.owner), { values: {} }),
          box = p.values['trainingsplan.v2.outbox'] || {};
        box[item.owner + ':' + item.id] = item;
        p.values['trainingsplan.v2.outbox'] = box;
        writeRaw(profileKey(item.owner), p);
      });
      meta = { version: 1, active: owner, legacyPending: pending, declined: {} };
      writeRaw(metaKey, meta);
    }
    owner = meta.active || 'guest';
    profile = readRaw(profileKey(owner), { values: {} });
    if (!profile || !profile.values) throw new Error('Der lokale Kontobereich konnte nicht gelesen werden.');
  } catch (e) {
    ok = false;
    error = e.message;
    profile = { values: legacy };
    owner = 'legacy';
    meta = meta || { active: owner, legacyPending: meaningful(legacy), declined: {} };
  }
  // Each value as this window last read or wrote it. Another window, or a
  // frozen instance of the installed app, may have saved newer data since.
  function text(values, k) {
    var v = values ? values[k] : undefined;
    return JSON.stringify(v === undefined ? null : v);
  }
  function stored() {
    return readRaw(profileKey(owner), { values: {} }).values || {};
  }
  function mark() {
    var v = stored();
    seen = {};
    keys.forEach(function (k) {
      seen[k] = text(v, k);
    });
  }
  function changed() {
    var v = stored();
    return keys.filter(function (k) {
      return seen[k] !== text(v, k);
    });
  }
  if (ok)
    try {
      mark();
    } catch (e) {}
  function commit(p, id) {
    try {
      writeRaw(profileKey(id), p);
    } catch (e) {
      error = e.message;
      const warning = document.getElementById('storage-warning');
      if (warning) warning.hidden = false;
      throw new Error('Kontodaten konnten nicht gesichert werden. Der Abgleich bleibt angehalten.');
    }
  }
  function checkOwner() {
    var current = readRaw(metaKey, meta);
    if (current.active !== owner)
      throw new Error('Das Konto wurde in einem anderen Fenster gewechselt. Bitte die App neu laden.');
  }
  return {
    get available() {
      return ok;
    },
    get owner() {
      return owner;
    },
    get error() {
      return error;
    },
    metaKey: metaKey,
    // Training data changed elsewhere; per-window view state (ui) alone does not count.
    isStale: function () {
      try {
        return (
          ok &&
          changed().some(function (k) {
            return k !== 'trainingsplan.v1.ui';
          })
        );
      } catch (e) {
        return false;
      }
    },
    set onStale(fn) {
      staleHandler = fn;
    },
    // Rebuilding the view after another window saved must not write: this
    // window may not see that window's latest writes yet.
    quietly: function (fn) {
      quiet++;
      try {
        return fn();
      } finally {
        quiet--;
      }
    },
    read: function (k, fallback) {
      try {
        var v = keys.includes(k) ? profile.values[k] : readRaw(k, null);
        return v == null ? fallback : clone(v);
      } catch (e) {
        return fallback;
      }
    },
    write: function (k, v) {
      if (!keys.includes(k)) {
        if (ok) writeRaw(k, v);
        return;
      }
      if (!ok && k === 'trainingsplan.v1.ui') return;
      this.patch({ [k]: v });
    },
    // A single setItem commits the data and its pending cloud operations together.
    patch: function (fields) {
      if (quiet) return;
      if (!ok) {
        document.getElementById('storage-warning').hidden = false;
        throw new Error('Speicher nicht verfügbar. Bitte Daten exportieren.');
      }
      checkOwner();
      const next = readRaw(profileKey(owner), profile);
      const names = Object.keys(fields);
      for (const k of names) {
        if (!keys.includes(k)) throw new Error('Unbekannter Profilschlüssel');
        if (k !== 'trainingsplan.v1.ui' && seen[k] !== text(next.values, k)) {
          const err = new Error('Daten in anderem Fenster geändert. Bitte Eingabe prüfen.');
          err.stale = true;
          if (staleHandler) staleHandler(err);
          throw err;
        }
      }
      Object.assign(next.values, clone(fields));
      commit(next, owner);
      profile = next;
      for (const k of names) seen[k] = text(next.values, k);
      if (names.some((k) => k !== 'trainingsplan.v1.ui')) dataVersion++;
    },
    forget: function (id) {
      if (owner === id || ['guest', 'legacy'].includes(id)) throw new Error('Zuerst abmelden.');
      const latest = readRaw(profileKey(id), { values: {} }).values;
      if (
        readRaw(metaKey, meta).active !== owner ||
        Object.keys(latest['trainingsplan.v2.outbox'] || {}).length
      )
        throw new Error('Das Profil wurde inzwischen geändert.');
      localStorage.removeItem(profileKey(id));
    },
    activate: function (id) {
      if (!ok) throw new Error(error || 'Browser-Speicher nicht verfügbar.');
      var next = readRaw(profileKey(id), { values: {} });
      if (!next || !next.values)
        throw new Error('Kontodaten sind beschädigt; bitte die Sicherung verwenden.');
      // Re-reading the active profile stays read-only: writing it back could
      // overwrite a save another window has just made.
      if (id === owner && readRaw(metaKey, meta).active === id) {
        profile = next;
        mark();
        return;
      }
      commit(next, id);
      var m = readRaw(metaKey, meta);
      m.active = id;
      writeRaw(metaKey, m);
      meta = m;
      owner = id;
      profile = next;
      mark();
    },
    needsAssignment: function (id) {
      var m = readRaw(metaKey, meta);
      return !!(m.legacyPending && !(m.declined || {})[id]);
    },
    hasLegacy: function () {
      return !!readRaw(metaKey, meta).legacyPending;
    },
    decline: function (id) {
      var m = readRaw(metaKey, meta);
      m.declined = m.declined || {};
      m.declined[id] = true;
      writeRaw(metaKey, m);
      meta = m;
    },
    hasGuest: function () {
      return meaningful(readRaw(profileKey('guest'), { values: {} }).values);
    },
    transfer: function (source, id) {
      var m = readRaw(metaKey, meta);
      if (source === 'legacy' && !m.legacyPending)
        throw new Error('Diese Daten wurden bereits einem Konto zugeordnet.');
      var src = readRaw(profileKey(source), { values: {} }),
        dst = readRaw(profileKey(id), { values: {} }),
        v = clone(src.values),
        target = dst.values;
      Object.keys(target).forEach(function (k) {
        if (k === 'trainingsplan.v1.sessions') {
          var map = new Map(
            (v[k] || []).map(function (s) {
              return [s.dayId + '_' + s.date, s];
            }),
          );
          (target[k] || []).forEach(function (s) {
            var old = map.get(s.dayId + '_' + s.date);
            map.set(
              s.dayId + '_' + s.date,
              Object.assign({}, s, { entries: Object.assign({}, old && old.entries, s.entries) }),
            );
          });
          v[k] = Array.from(map.values());
        } else if (['trainingsplan.v1.plans', 'trainingsplan.v1.templates'].includes(k)) {
          var all = (target[k] || []).slice();
          (v[k] || []).forEach(function (p) {
            if (
              !all.some(function (t) {
                return t.id === p.id;
              })
            )
              all.push(p);
          });
          v[k] = all;
        } else if (
          [
            'trainingsplan.v1.plan',
            'trainingsplan.v1.customExercises',
            'trainingsplan.v1.exerciseSpec',
            'trainingsplan.v1.drafts',
          ].includes(k)
        )
          v[k] = Object.assign({}, v[k], target[k]);
        else v[k] = target[k];
      });
      var box = clone(target['trainingsplan.v2.outbox'] || {});
      Object.values(src.values['trainingsplan.v2.outbox'] || {}).forEach(function (item) {
        if (item.owner === id || item.owner === 'local' || item.owner === source) {
          item.owner = id;
          // A guest copy is not authority to delete or overwrite a signed-in user's data.
          // Transfer existing values through the explicit merge, retaining account-owned edits.
          if (source === 'legacy' && !box[id + ':' + item.id]) box[id + ':' + item.id] = item;
        }
      });
      v['trainingsplan.v2.transfer'] = src.values['trainingsplan.v1.sessions'] || [];
      v['trainingsplan.v2.outbox'] = box;
      commit({ values: v }, id);
      if (source === 'legacy') {
        m.legacyPending = false;
        m.legacyClaimedBy = id;
        writeRaw(metaKey, m);
        meta = m;
      }
    },
  };
}

function activateAccount(id, options) {
  var changed = store.owner !== id,
    hadPlan = PLANS.length > 0;
  function viewData() {
    return dataFingerprint([
      sessions,
      drafts,
      ui,
      planOrder,
      customEx,
      exSpec,
      userPlans,
      userTemplates,
      theme,
      colorLibrary,
    ]);
  }
  var previous = changed ? null : viewData();
  if (store.owner !== id)
    document.querySelectorAll('dialog[open]:not(#sync-dialog)').forEach(function (d) {
      if (typeof d.close === 'function') d.close();
      else d.removeAttribute('open');
    });
  if (changed && StudioUI) StudioUI.flush();
  if (changed && RestTimer) RestTimer.detach();
  store.activate(id);
  document.getElementById('main').hidden = false;
  document.getElementById('plan-bar').hidden = false;
  sessions = loadSessions();
  drafts = store.read(K_DRAFTS, {});
  ui = store.read(K_UI, {});
  planOrder = store.read(K_PLAN, {});
  customEx = store.read(K_CUSTOMEX, {});
  exSpec = store.read(K_EXSPEC, {});
  userPlans = store.read(K_PLANS, []);
  userTemplates = TemplateText.library(store.read(K_TEMPLATES, []));
  theme = store.read(K_THEME, {});
  colorLibrary = store.read(K_COLORS, { favorites: [], recent: [] });
  colorLibrary.favorites = colorLibrary.favorites || [];
  colorLibrary.recent = colorLibrary.recent || [];
  if (!store.read(K_RECOVERY, null))
    store.write(K_RECOVERY, {
      sessions: sessions,
      drafts: drafts,
      plan: {
        order: planOrder,
        exercises: customEx,
        spec: exSpec,
        plans: userPlans,
        templates: userTemplates,
      },
      savedAt: new Date().toISOString(),
    });
  if (!changed && previous === viewData()) {
    if (!options || !options.deferStart) showStartScreen();
    return;
  }
  activePlanId = ui.activePlanId || MINMAX_PLAN_ID;
  hiddenSeries = {};
  colorMode = 'looks';
  colorTarget = 'bg';
  rebuildPlanRegistry();
  migrateDraftsOk();
  if (changed || !hadPlan) restoreStartView();
  applyTheme();
  renderPlanBar();
  buildTabs();
  rebuildAll();
  if (changed && RestTimer) {
    RestTimer.resume();
    WakeLock.update();
  }
  if (!options || !options.deferStart) showStartScreen();
}
