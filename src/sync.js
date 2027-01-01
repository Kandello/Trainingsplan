const Sync = (function () {
  var st = {
    status: 'unconfigured',
    email: null,
    error: null,
    pending: false,
    serverCount: null,
    checkedAt: null,
  };
  const K_OUTBOX = 'trainingsplan.v2.outbox';
  var outbox = store.read(K_OUTBOX, {}),
    generation = 0,
    started = false,
    lastSnapshot = null;
  function sessionKey(s) {
    return s.dayId + '_' + s.date;
  }
  const TRANSFER = 'trainingsplan.v2.transfer';
  const queueKey = (id) => store.owner + ':' + id;
  function item(operation, id, data) {
    return {
      operation,
      id,
      owner: store.owner,
      data: JSON.parse(JSON.stringify(data)),
      token: Date.now() + '-' + Math.random(),
    };
  }
  function pendingPlan(plan) {
    const previous = outbox[queueKey('plan')];
    const change = item('plan', 'plan', plan);
    // Keep the original changed keys across several offline edits.
    const dirty = (change.dirty = {});
    for (const [field, key] of Object.entries({
      plans: K_PLANS,
      templates: K_TEMPLATES,
      order: K_PLAN,
      spec: K_EXSPEC,
      exercises: K_CUSTOMEX,
    })) {
      const list = Array.isArray(plan[field]);
      const byId = (value) => (list ? Object.fromEntries(value.map((v) => [v.id, v])) : value);
      const before = byId(store.read(key, list ? [] : {})),
        after = byId(plan[field]);
      const ids = new Set(previous?.dirty?.[field] || []);
      for (const [id, value] of Object.entries(after)) {
        if ((previous && !previous.dirty) || dataFingerprint(value) !== dataFingerprint(before[id]))
          ids.add(id);
      }
      dirty[field] = Array.from(ids);
    }
    return change;
  }
  function pendingSession(s, edits, removed = []) {
    const id = sessionKey(s),
      prev = outbox[queueKey(id)];
    const entries = prev?.operation === 'delete' ? { ...edits } : { ...prev?.data?.entries, ...edits };
    const deleted = new Set(prev?.exIds || prev?.data?.exIds || []);
    if (prev?.operation === 'entry') deleted.add(prev.data.exId);
    for (const key of removed) {
      delete entries[key];
      deleted.add(key);
    }
    for (const key of Object.keys(edits)) deleted.delete(key);
    const replace = ['delete', 'replace'].includes(prev?.operation);
    const next = item(replace ? 'replace' : 'push', id, { dayId: s.dayId, date: s.date, entries });
    next.exIds = replace ? [] : Array.from(deleted);
    return next;
  }
  function persistChanges(changes, fields) {
    const next = { ...outbox };
    for (const op of changes) next[queueKey(op.id)] = op;
    store.patch({ ...fields, [K_OUTBOX]: next });
    outbox = next;
  }
  function saveWorkout(s, edits, options = {}) {
    const rows = (options.rows || sessions).slice().sort((a, b) => a.date.localeCompare(b.date));
    const op = options.deleteAll
      ? item('delete', sessionKey(s), s)
      : pendingSession(s, edits, options.removed);
    persistChanges([op], { [K_SESSIONS]: rows, ...options.fields });
    sessions = rows;
    refreshOverview();
    send(op);
  }
  function importBackup({ plan, rows, changes }) {
    const ops = Array.from(changes.values(), (s) => pendingSession(s, s.entries));
    if (plan) ops.push(pendingPlan(plan));
    persistChanges(ops, { [K_SESSIONS]: rows, ...(plan ? planFields(plan) : {}) });
    sessions = rows;
    if (plan) usePlan(plan);
    ops.forEach(send);
  }
  function failure(e) {
    set('error', { error: describe(e) });
  }
  function blockAccount(e) {
    document.getElementById('main').hidden = true;
    document.getElementById('plan-bar').hidden = true;
    failure(e);
  }
  function authenticated(id) {
    return M && M.auth.currentUser && !M.auth.currentUser.isAnonymous && M.auth.currentUser.uid === id;
  }
  function context() {
    return authenticated(uid) && store.owner === uid ? { uid: uid, epoch: generation } : null;
  }
  function current(c) {
    return c && authenticated(c.uid) && c.uid === uid && c.epoch === generation && store.owner === c.uid;
  }
  function validateCloudPlan(v) {
    if (!v) return;
    for (const field of ['order', 'spec', 'exercises']) {
      if (v[field] !== undefined && (!record(v[field]) || !Object.keys(v[field]).every(validId)))
        throw Error('Ungültige Plandaten in der Cloud.');
    }
    if (
      v.plans !== undefined &&
      (!Array.isArray(v.plans) ||
        !v.plans.every(
          (p) =>
            p &&
            validId(p.id) &&
            typeof p.name === 'string' &&
            Array.isArray(p.days) &&
            p.days.every(
              (d) =>
                d &&
                validId(d.id) &&
                typeof d.name === 'string' &&
                Array.isArray(d.base) &&
                d.base.every(validId),
            ),
        ))
    )
      throw Error('Ungültiger Trainingsplan in der Cloud.');
    if (
      v.templates !== undefined &&
      (!Array.isArray(v.templates) || TemplateText.library(v.templates).length !== v.templates.length)
    )
      throw Error('Ungültige Vorlage in der Cloud.');
    for (const order of Object.values(v.order || {}))
      if (!Array.isArray(order) || !order.every(validId)) throw Error('Ungültige Reihenfolge.');
    for (const entry of [...Object.values(v.spec || {}), ...Object.values(v.exercises || {})]) {
      if (
        !record(entry) ||
        ['sets', 'rmin', 'rmax'].some(
          (k) => entry[k] != null && (!Number.isInteger(entry[k]) || entry[k] < 1 || entry[k] > 99),
        )
      )
        throw Error('Ungültige Satzdaten in der Cloud.');
    }
  }
  function mergedPlan(local, remote, dirty) {
    validateCloudPlan(remote);
    if (!remote) return local;
    const result = {};
    for (const field of ['plans', 'templates', 'order', 'spec', 'exercises']) {
      const list = field === 'plans' || field === 'templates';
      const index = (v) => (list ? Object.fromEntries((v || []).map((x) => [x.id, x])) : v || {});
      const data = { ...index(remote[field]) };
      const changed = new Set(dirty?.[field]);
      for (const [id, value] of Object.entries(index(local[field]))) {
        if (!Object.hasOwn(data, id) || !dirty || changed.has(id)) data[id] = value;
      }
      result[field] = list ? Object.values(data) : data;
    }
    return result;
  }
  async function writePlan(op, c) {
    const F = M.F,
      ref = planRef(c);
    // Firestore retries the read/merge/write if another device changes the plan.
    async function update(tx) {
      const remote = (await tx.get(ref)).data();
      if (!current(c) || outbox[queueKey('plan')]?.token !== op.token) return;
      const plan = mergedPlan(op.data, remote, op.dirty);
      await tx.set(ref, { ...plan, updatedAt: F.serverTimestamp() });
      return plan;
    }
    if (F.runTransaction) return F.runTransaction(M.db, update);
    return update({ get: F.getDocFromServer, set: F.setDoc });
  }
  function dispatch(op, c) {
    if (!current(c)) return Promise.resolve();
    if (op.operation === 'plan') return writePlan(op, c);
    if (op.operation === 'delete') return removeSession(op.data, c);
    if (op.operation === 'entryDeletes') return removeEntries(op.data.session, op.data.exIds, c);
    if (op.operation === 'entry') return removeEntries(op.data.session, [op.data.exId], c);
    if (op.exIds?.length && !Object.keys(op.data.entries).length) return removeEntries(op.data, op.exIds, c);
    const entries = { ...op.data.entries };
    for (const id of op.exIds || []) entries[id] = M.F.deleteField();
    return push({ ...op.data, entries }, c, op.operation !== 'replace');
  }
  async function deliver(op, c) {
    const k = queueKey(op.id);
    if (!current(c) || outbox[k]?.token !== op.token) return;
    const before = lastSnapshot;
    const plan = await dispatch(op, c);
    if (!current(c) || outbox[k]?.token !== op.token) return;
    if (op.operation === 'plan' && plan) applyRemotePlan(plan);
    const next = { ...outbox };
    delete next[k];
    store.write(K_OUTBOX, next);
    outbox = next;
    if (
      lastSnapshot &&
      (op.operation === 'plan' || lastSnapshot !== before) &&
      !lastSnapshot.metadata.hasPendingWrites &&
      !Object.values(next).some((v) => v.owner === c.uid)
    )
      applySessionsSnapshot(lastSnapshot);
  }
  function send(op) {
    const c = context();
    if (!c) return;
    set('pending');
    deliver(op, c).catch((e) => {
      if (current(c)) failure(e);
    });
  }
  async function flush(c) {
    for (const op of Object.values(outbox)) {
      if (!current(c)) return;
      if (op.owner === c.uid) await deliver(op, c);
    }
  }
  async function reconcile(epoch) {
    const c = context();
    if (!c || epoch !== generation) return;
    const snap = await M.F.getDocsFromServer(M.F.collection(M.db, 'users', c.uid, 'sessions'));
    if (!current(c)) return;
    const remote = readSnapshot(snap);
    // Keep an exportable copy on the first upgrade if a pre-outbox device
    // has data the server does not know about. Never infer a new upload.
    if (store.read(TRANSFER, null) === null) {
      const known = new Map(remote.map((s) => [sessionKey(s), s]));
      const uncertain = sessions.filter((s) => {
        if (outbox[queueKey(sessionKey(s))]) return false;
        const row = known.get(sessionKey(s));
        return !row || dataFingerprint(row.entries) !== dataFingerprint(s.entries);
      });
      const fields = { [TRANSFER]: false };
      if (uncertain.length)
        fields['trainingsplan.v2.quarantine'] = store
          .read('trainingsplan.v2.quarantine', [])
          .concat(uncertain);
      store.patch(fields);
    }
    // Only an explicit guest/legacy assignment may infer uploads from missing data.
    // Once staged, the transfer flag and its operations change in one profile write.
    const transfer = store.read(TRANSFER, false);
    if (transfer) {
      const known = new Map(remote.map((s) => [sessionKey(s), s]));
      const ops = [];
      for (const s of Array.isArray(transfer) ? transfer : sessions) {
        if (!validSession(s)) continue;
        const id = sessionKey(s),
          old = known.get(id),
          prev = outbox[queueKey(id)];
        if (prev?.operation === 'delete') continue;
        const missing = {};
        for (const [key, value] of Object.entries(s.entries)) {
          if (
            !old?.entries[key] &&
            !prev?.data?.entries?.[key] &&
            !prev?.data?.exIds?.includes(key) &&
            !prev?.exIds?.includes(key) &&
            prev?.data?.exId !== key
          )
            missing[key] = value;
        }
        if (Object.keys(missing).length) ops.push(pendingSession(s, missing));
      }
      persistChanges(ops, { [TRANSFER]: false });
    }
    await pullPlanOnce(epoch);
    if (!current(c)) return;
    await flush(c);
    if (current(c)) subscribe();
  }
  let forgetOnLogout = null;
  var M = null,
    unsub = null,
    unsubPlan = null,
    uid = null;
  function stop() {
    ++generation;
    lastSnapshot = null;
    if (unsub) {
      unsub();
      unsub = null;
    }
    if (unsubPlan) {
      unsubPlan();
      unsubPlan = null;
    }
  }
  function finishAccount(c) {
    if (!c || !authenticated(c.uid) || c.uid !== uid || c.epoch !== generation) return;
    try {
      activateAccount(c.uid, { deferStart: true });
      outbox = store.read(K_OUTBOX, {});
      set('syncing', { serverCount: null, checkedAt: null });
      reconcile(c.epoch)
        .then(function () {
          if (current(c)) showStartScreen();
        })
        .catch(function (e) {
          if (current(c)) failure(e);
        });
    } catch (e) {
      blockAccount(e);
    }
  }

  function readConfig() {
    var local = store.read(K_FBCFG, null);
    if (local && local.projectId && local.projectId !== FIREBASE_PROJECT_ID) return local;
    var g = window.FIREBASE_CONFIG;
    if (g && g.apiKey && g.projectId && g.authDomain === DEFAULT_FIREBASE_CONFIG.authDomain) return g;
    return DEFAULT_FIREBASE_CONFIG;
  }

  function set(status, extra) {
    st.status = status;
    if (status !== 'error') st.error = null;
    if (extra) for (var k in extra) st[k] = extra[k];
    renderChip();
    if (document.getElementById('sync-dialog').open) renderDialog();
  }

  async function boot() {
    if (started) return;
    started = true;
    if (!store.available) {
      started = false;
      set('error', { error: 'Browser-Speicher nicht verfügbar. Bitte zuerst Daten exportieren.' });
      return;
    }
    var conf = readConfig();
    if (!conf) {
      started = false;
      set('unconfigured');
      return;
    }
    if (conf.projectId !== FIREBASE_PROJECT_ID) {
      started = false;
      set('error', {
        project: conf.projectId,
        error:
          'Die gespeicherte Konfiguration gehört zu einem anderen Firebase-Projekt. Bitte Konfiguration zurücksetzen, um MinMax Workouttracker zu verwenden.',
      });
      return;
    }
    set('loading', { project: conf.projectId });
    try {
      var F = await import(SDK_URL);
      if (typeof F.getDocsFromServer !== 'function' || typeof F.getDocFromServer !== 'function') {
        throw new Error(
          'Das Firebase-Modul ist veraltet. Bitte die App vollständig schließen und mit Internetverbindung erneut öffnen.',
        );
      }

      var app = F.getApps().length ? F.getApp() : F.initializeApp(conf);
      if (app.options.projectId !== FIREBASE_PROJECT_ID)
        throw new Error('Die aktive Firebase-App gehört nicht zu MinMax Workouttracker.');
      var db = F.initializeFirestore(app, {
        localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }),
      });
      var auth = F.getAuth(app);

      /* Lokaler Firebase-Emulator zum Testen — greift ausschliesslich auf
         localhost und nur mit ?emulator=1 in der Adresse. */
      if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]emulator=1/.test(location.search)) {
        F.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
        F.connectFirestoreEmulator(db, '127.0.0.1', 8080);
      }

      M = { app: app, db: db, auth: auth, F: F };

      /* Ergebnis eines evtl. laufenden Redirect-Logins abholen. Löst nur
         dann auf/ab, wenn wirklich einer im Gang war (sonst schlicht null)
         — ein Fehler hier ist also echt und darf nicht stillschweigend
         verschwinden, sonst sieht man beim Scheitern nur ein kurzes "Lädt…"
         und landet ohne jede Erklärung wieder bei "Anmelden". redirectFailed
         verhindert, dass der gleich folgende onAuthStateChanged-Aufruf (der
         nach einem gescheiterten Redirect ganz normal mit user=null feuert)
         die gerade gezeigte Fehlermeldung sofort wieder überschreibt. */
      var redirectFailed = false;
      try {
        await F.getRedirectResult(auth);
      } catch (e) {
        redirectFailed = true;
        set('error', {
          error: navigator.onLine ? describe(e) : 'Offline — Sync startet, sobald wieder Netz da ist.',
        });
      }

      F.onAuthStateChanged(auth, function (user) {
        stop();
        if (!user || user.isAnonymous) {
          const forget = forgetOnLogout === uid ? uid : null;
          forgetOnLogout = null;
          uid = null;
          try {
            activateAccount('guest');
            outbox = store.read(K_OUTBOX, {});
          } catch (e) {
            blockAccount(e);
            return;
          }
          if (forget) {
            try {
              store.forget(forget);
              toast('Lokales Profil entfernt');
            } catch (e) {
              failure(e);
              return;
            }
          }
          if (redirectFailed) {
            redirectFailed = false;
            return;
          }
          set('signed-out', { email: null, serverCount: null, checkedAt: null });
          return;
        }
        forgetOnLogout = null;
        uid = user.uid;
        set('syncing', { email: user.email || user.displayName || 'angemeldet', error: null });
        if (store.needsAssignment(uid)) {
          try {
            activateAccount('guest');
            outbox = store.read(K_OUTBOX, {});
            set('assignment', { serverCount: null, checkedAt: null });
          } catch (e) {
            blockAccount(e);
          }
          return;
        }
        finishAccount({ uid: uid, epoch: generation });
      });
    } catch (e) {
      started = false;
      set('error', {
        error: navigator.onLine ? describe(e) : 'Offline — Sync startet, sobald wieder Netz da ist.',
      });
    }
  }

  function describe(e) {
    var c = (e && e.code) || '';
    if (c === 'auth/unauthorized-domain')
      return (
        'Diese Domain ist in Firebase nicht freigegeben. In der Firebase Console unter Authentication → Settings → Authorized domains eintragen: ' +
        location.hostname
      );
    if (c === 'auth/operation-not-allowed')
      return 'Google-Anmeldung ist im Firebase-Projekt nicht aktiviert (Authentication → Sign-in method).';
    if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request')
      return 'Anmeldung abgebrochen.';
    if (c === 'permission-denied')
      return 'Zugriff verweigert — bitte die Firestore-Regeln aus firestore.rules veröffentlichen.';
    if (c === 'failed-precondition')
      return 'Firestore ist im Projekt noch nicht angelegt (Firestore Database → Create database).';
    return e && e.message ? String(e.message) : 'Unbekannter Fehler';
  }

  /** signInWithRedirect() löst erst auf, wenn die Navigation zu Google
      tatsächlich losläuft — ist der Netzwerkpfad dorthin blockiert (VPN,
      Privates DNS, Firewall), hängt der Aufruf sonst minutenlang fest,
      ohne dass je ein Fehler/Zustand sichtbar wird. Erzwingt stattdessen
      nach ms eine klare, handlungsfähige Fehlermeldung. Bewusst nicht auf
      signInWithPopup() angewendet: dessen Promise wartet legitim auf die
      Kontoauswahl des Menschen und darf nicht künstlich abbrechen. */
  function withTimeout(promise, ms, message) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () {
        reject(new Error(message));
      }, ms);
      promise.then(
        function (v) {
          clearTimeout(t);
          resolve(v);
        },
        function (e) {
          clearTimeout(t);
          reject(e);
        },
      );
    });
  }

  function ref(s, c) {
    return M.F.doc(M.db, 'users', c.uid, 'sessions', s.dayId + '_' + s.date);
  }

  function push(s, c, merge = true) {
    if (!current(c)) return Promise.resolve();
    return M.F.setDoc(
      ref(s, c),
      {
        date: s.date,
        dayId: s.dayId,
        entries: s.entries,
        updatedAt: M.F.serverTimestamp(),
      },
      { merge },
    );
  }

  function removeSession(s, c) {
    if (!current(c)) return Promise.resolve();
    return M.F.deleteDoc(ref(s, c));
  }

  function removeEntries(s, ids, c) {
    var patch = { entries: {}, updatedAt: M.F.serverTimestamp() };
    ids.forEach(function (id) {
      patch.entries[id] = M.F.deleteField();
    });
    const F = M.F,
      target = ref(s, c);
    // Deleting an entry from an already removed day must not recreate it.
    if (!F.runTransaction) return F.setDoc(target, patch, { merge: true });
    return F.runTransaction(M.db, async (tx) => {
      const row = (await tx.get(target)).data();
      if (row && current(c)) tx.set(target, patch, { merge: true });
    });
  }

  function planRef(c) {
    return M.F.doc(M.db, 'users', c.uid, 'state', 'plan');
  }

  /** activePlanId bleibt bewusst rein lokal (wie ui.tab) — ein anderes
      Gerät legt hier keinen Planwechsel fest. Existiert der aktive Plan
      nach dem Merge nicht mehr, fällt daysForActivePlan() auf MinMax
      zurück. */
  function applyRemotePlan(v) {
    if (!v) return;
    validateCloudPlan(v);
    const previous = planData();
    const next = {
      order: v.order ?? previous.order,
      exercises: v.exercises ?? previous.exercises,
      spec: v.spec ?? previous.spec,
      plans: v.plans ?? previous.plans,
      templates: TemplateText.merge(previous.templates, v.templates, false),
    };
    const { templates: priorTemplates, ...priorStructure } = previous;
    const { templates, ...structure } = next;
    if (dataFingerprint(structure) === dataFingerprint(priorStructure)) {
      if (dataFingerprint(templates) !== dataFingerprint(priorTemplates)) {
        store.write(K_TEMPLATES, templates);
        userTemplates = templates;
      }
      return;
    }
    var hadPlan = PLANS.length > 0;
    store.patch(planFields(next));
    usePlan(next);
    rebuildPlanRegistry();
    if (!hadPlan) restoreStartView();
    renderPlanBar();
    buildTabs();
    rebuildAll();
    showStartScreen();
  }

  /** Server zuerst lesen; lokale zusätzliche Pläne und noch ausstehende
      Planänderungen erhalten, bevor der gemeinsame Stand geschrieben wird. */
  async function pullPlanOnce(epoch) {
    const c = context();
    if (!c || epoch !== generation) return;
    const snap = await M.F.getDocFromServer(planRef(c));
    if (!current(c)) return;
    const remote = snap.data();
    const pending = outbox[queueKey('plan')];
    if (pending) {
      // The assignment may have added plans to a profile with an older queued edit.
      const withAssigned = mergedPlan(planData(), pending.data, {});
      if (dataFingerprint(withAssigned) !== dataFingerprint(pending.data)) {
        persistChanges([{ ...item('plan', 'plan', withAssigned), dirty: pending.dirty }], {});
      }
      return;
    }
    const plan = mergedPlan(planData(), remote, {});
    const empty = { plans: [], templates: [], order: {}, exercises: {}, spec: {} };
    const prior = { ...empty, ...remote };
    delete prior.updatedAt;
    if (dataFingerprint(plan) !== dataFingerprint(prior)) {
      persistChanges([{ ...item('plan', 'plan', plan), dirty: {} }], {});
    }
    applyRemotePlan(plan);
  }

  function subscribePlan() {
    var c = context();
    if (!c) return;
    unsubPlan = M.F.onSnapshot(
      planRef(c),
      { includeMetadataChanges: true },
      function (snap) {
        if (!current(c)) return;
        if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
        if (
          Object.values(outbox).some(function (item) {
            return item.operation === 'plan' && item.owner === c.uid;
          })
        )
          return;
        try {
          applyRemotePlan(snap.data());
        } catch (e) {
          failure(e);
        }
      },
      function (e) {
        if (current(c)) failure(e);
      },
    );
  }

  function readSnapshot(snap) {
    const rows = [];
    snap.forEach((d) => {
      const v = d.data();
      if (!validSession(v) || (d.id && d.id !== sessionKey(v)))
        throw new Error('Ungültiges Training in der Cloud. Lokale Daten bleiben erhalten.');
      rows.push({ date: v.date, dayId: v.dayId, entries: v.entries });
    });
    return rows;
  }
  function applySessionsSnapshot(snap) {
    lastSnapshot = snap;
    // A cache snapshot may be empty/incomplete and must never erase local history.
    if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) {
      if (st.status !== 'error') set('pending');
      return;
    }
    var outstanding = Object.values(outbox).filter(function (item) {
      return item.owner === uid;
    });
    if (outstanding.length) {
      if (st.status !== 'error') set('pending');
      return;
    }
    const remote = readSnapshot(snap);
    const enable =
      ui.minMaxPlanEnabled !== true && remote.some((s) => BASE_DAYS.some((d) => s.dayId === d.id));
    remote.sort((a, b) => a.date.localeCompare(b.date));
    if (dataFingerprint(sessions) !== dataFingerprint(remote)) {
      store.write(K_SESSIONS, remote);
      sessions = remote;
      if (enable) {
        rebuildPlanRegistry();
        restoreStartView();
        renderPlanBar();
        buildTabs();
        rebuildAll();
        showStartScreen();
      }
      refreshOverview();
    }
    st.pending = snap.metadata.hasPendingWrites;
    if (st.status !== 'error')
      set(st.pending ? 'pending' : 'ready', {
        error: null,
        serverCount: remote.length,
        checkedAt: new Date().toISOString(),
      });
    refreshFromData();
    renderLog();
  }

  function subscribe() {
    var c = context();
    if (!c) return;
    subscribePlan();
    var col = M.F.collection(M.db, 'users', c.uid, 'sessions');
    unsub = M.F.onSnapshot(
      col,
      { includeMetadataChanges: true },
      function (snap) {
        if (current(c))
          try {
            applySessionsSnapshot(snap);
          } catch (e) {
            failure(e);
          }
      },
      function (err) {
        if (!current(c)) return;
        set('error', { error: describe(err) });
      },
    );
  }

  return {
    state: st,
    configured: function () {
      return !!readConfig();
    },
    init: boot,
    get epoch() {
      return generation;
    },
    importBackup,
    push: (s, edits = s.entries, options) => saveWorkout(s, edits, options),
    pushPlan: function (plan = planData()) {
      const op = pendingPlan(plan);
      persistChanges([op], planFields(plan));
      send(op);
    },
    removeSession: (s, rows) => saveWorkout(s, {}, { rows, deleteAll: true }),
    removeEntry: (s, id, rows) => saveWorkout(s, {}, { rows, removed: [id] }),
    retry: function () {
      if (!M || !uid) return boot();
      if (store.owner !== uid) {
        if (store.needsAssignment(uid)) {
          set('assignment');
          renderDialog();
        } else {
          stop();
          finishAccount({ uid: uid, epoch: generation });
        }
        return;
      }
      stop();
      set('syncing');
      var c = context();
      reconcile(c.epoch).catch(function (e) {
        if (current(c)) failure(e);
      });
    },
    assignLegacy: function (take) {
      if (!authenticated(uid)) return;
      var c = { uid: uid, epoch: generation };
      try {
        if (take) store.transfer('legacy', c.uid);
        else store.decline(c.uid);
        finishAccount(c);
      } catch (e) {
        failure(e);
      }
    },
    importGuest: async function () {
      var c = context();
      if (!c) return;
      var yes = await askConfirm({
        title: 'Gastdaten übernehmen?',
        lead:
          'Die auf diesem Gerät gespeicherten Gastdaten werden ausdrücklich ' +
          (st.email || 'deinem Konto') +
          ' zugeordnet.',
        okLabel: 'Gastdaten übernehmen',
      });
      if (!yes || !current(c)) return;
      try {
        store.transfer('guest', c.uid);
        stop();
        finishAccount({ uid: uid, epoch: generation });
      } catch (e) {
        failure(e);
      }
    },
    saveConfig: function (text) {
      var obj;
      try {
        var t = String(text)
          .trim()
          .replace(/^const\s+firebaseConfig\s*=\s*/, '')
          .replace(/;+\s*$/, '');
        obj = JSON.parse(t);
      } catch (e) {
        return 'Konnte nicht gelesen werden — bitte das komplette firebaseConfig-Objekt einfügen.';
      }
      if (!record(obj) || !obj.apiKey || !obj.projectId) return 'Es fehlen apiKey oder projectId.';
      if (obj.projectId !== FIREBASE_PROJECT_ID)
        return 'Für MinMax ist ausschließlich das Firebase-Projekt ' + FIREBASE_PROJECT_ID + ' zulässig.';
      if (Object.keys(obj).some((k) => obj[k] !== DEFAULT_FIREBASE_CONFIG[k]))
        return 'Die Konfiguration stimmt nicht mit MinMax überein.';
      store.write(K_FBCFG, DEFAULT_FIREBASE_CONFIG);
      location.reload();
      return null;
    },
    clearConfig: function () {
      store.write(K_FBCFG, null);
      if (unsub) {
        unsub();
        unsub = null;
      }
      if (unsubPlan) {
        unsubPlan();
        unsubPlan = null;
      }
      M = null;
      uid = null;
      started = false;
      ++generation;
      location.reload();
    },
    /* Popup zuerst, auf allen Geräten inkl. Mobil: signInWithRedirect() kann
       den Rücksprung nach Google nicht mehr zuordnen, wenn der Browser
       Storage zwischen App-Origin und Firebase-authDomain trennt (Storage
       Partitioning) — dann kommt weder ein Fehler noch eine Anmeldung
       zurück, auf jedem Browser-Engine gleichermaßen (bestätigt an einem
       echten Android-Gerät: Redirect blieb dauerhaft ergebnislos, Popup
       meldete sofort erfolgreich an). Redirect bleibt der Rückfall für den
       Fall, dass ein Browser Popups grundsätzlich blockiert.
       In der Android-Hülle gibt es kein Popup: Das Handy-Konto liefert über
       FirebaseAuthentication ein Google-Token, das Firebase hier annimmt. */
    signIn: async function () {
      if (!M) return;
      if (NativeShell.active() && NativeShell.has('FirebaseAuthentication')) {
        var tok;
        try {
          var r = await NativeShell.call('FirebaseAuthentication', 'signInWithGoogle', {
            skipNativeAuth: true,
          });
          tok = r && r.credential && r.credential.idToken;
          if (!tok) throw new Error('Kein Anmelde-Token vom Handy erhalten.');
          await M.F.signInWithCredential(M.auth, M.F.GoogleAuthProvider.credential(tok));
        } catch (e) {
          if (/cancel/i.test(String((e && (e.message || e.code)) || ''))) return;
          set('error', { error: describe(e) });
        }
        return;
      }
      var REDIRECT_TIMEOUT_MS = 12000;
      var TIMEOUT_MSG =
        'Zeitüberschreitung — Google war über dieses Netzwerk nicht erreichbar. Bitte prüfen: aktives VPN, oder unter Einstellungen → Netzwerk & Internet → Privates DNS auf "Automatisch" stellen.';
      try {
        await M.F.signInWithPopup(M.auth, new M.F.GoogleAuthProvider());
      } catch (e) {
        var c = (e && e.code) || '';
        if (c === 'auth/popup-blocked') {
          try {
            await withTimeout(
              M.F.signInWithRedirect(M.auth, new M.F.GoogleAuthProvider()),
              REDIRECT_TIMEOUT_MS,
              TIMEOUT_MSG,
            );
            return;
          } catch (e2) {
            set('error', { error: describe(e2) });
            return;
          }
        }
        set('error', { error: describe(e) });
      }
    },
    forgetProfile: async function () {
      const c = context();
      if (!c) return;
      const clean = () =>
        !store.isStale() &&
        !Object.values(outbox).some((op) => op.owner === c.uid) &&
        !store.read(TRANSFER, false);
      if (!clean()) {
        toast('Bitte zuerst die ausstehenden Änderungen abgleichen.');
        return;
      }
      const yes = await askConfirm({
        title: 'Lokales Profil entfernen?',
        lead: 'Du wirst abgemeldet. Entwürfe, Farben, lokale Sicherungen und das Profil dieses Kontos werden auf diesem Gerät gelöscht. Lade vorher eine Sicherung herunter. Cloud, andere Profile, Altdaten und der gemeinsame Firebase-Cache bleiben erhalten.',
        danger: true,
        okLabel: 'Abmelden und entfernen',
      });
      if (!yes || !current(c) || !clean()) return;
      forgetOnLogout = c.uid;
      await this.signOut();
    },
    signOut: async function () {
      if (!M) return;
      if (unsub) {
        unsub();
        unsub = null;
      }
      if (unsubPlan) {
        unsubPlan();
        unsubPlan = null;
      }
      if (NativeShell.active() && NativeShell.has('FirebaseAuthentication'))
        NativeShell.call('FirebaseAuthentication', 'signOut').catch(function () {});
      try {
        await M.F.signOut(M.auth);
      } catch (e) {
        forgetOnLogout = null;
        failure(e);
        if (context()) subscribe();
      }
    },
    storageChanged: function () {
      stop();
      uid = null;
      location.reload();
    },
    reloadOutbox: function () {
      outbox = store.read(K_OUTBOX, {});
    },
  };
})();
