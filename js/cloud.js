/* ======================================================================
   CLOUD-SYNC-MODUL (SUPABASE · E-MAIL + PASSWORT · LOCAL-FIRST + MERGE)
   ====================================================================== */
const CloudSync = (() => {
  // >>> HIER DEINE 2 WERTE AUS SUPABASE EINTRAGEN <<<
  const SUPABASE_URL = 'https://apicfnjawyroywyxlnxs.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_774330PYYc0LadPUPhOwrw_4nV3xwjJ';

  const TABLE_NAME = 'player_saves';
  const UPDATED_AT_KEY = 'gm_state_updated_at';
  const LAST_SYNC_KEY = 'gm_cloud_last_sync';
  const DIRTY_KEY = 'gm_cloud_dirty';
  const KNOWN_CATS = ['flags', 'capitals', 'shapes', 'map'];
  const DEFAULT_SETTINGS = {
    direction: 'mixed',
    optionsCount: 6,
    difficulty: 'all',
    confusion: true,
    region: 'all'
  };

  let ctx = null;
  let client = null;
  let currentUser = null;
  let authMode = 'login'; // 'login' | 'signup'
  let syncStatus = 'unconfigured'; // 'unconfigured' | 'logged_out' | 'synced' | 'syncing' | 'pending' | 'error'
  let lastErrorMsg = '';
  let pushTimer = null;
  let isSyncing = false;
  let pendingPush = false;
  let lastAutoPullAt = 0;

  function isConfigured() {
    return (
      SUPABASE_URL.startsWith('https://') &&
      !SUPABASE_URL.includes('DEINE_') &&
      SUPABASE_PUBLISHABLE_KEY.length > 20 &&
      !SUPABASE_PUBLISHABLE_KEY.includes('DEIN_')
    );
  }

  function toMs(iso) {
    if (!iso) return 0;
    const t = Date.parse(iso);
    return Number.isNaN(t) ? 0 : t;
  }

  function formatTime(iso) {
    if (!iso) return 'Noch nicht';
    try {
      const d = new Date(iso);
      const diffSec = Math.round((Date.now() - d.getTime()) / 1000);
      if (diffSec < 30 && diffSec >= 0) return 'Gerade eben';
      return d.toLocaleString('de-DE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return iso;
    }
  }

  function readPrefs() {
    return {
      globeTheme: localStorage.getItem('gm_globe_theme') || 'earth',
      atlasView: localStorage.getItem('gm_atlas_view') || 'progress'
    };
  }

  function writePrefs(prefs) {
    if (!prefs || typeof prefs !== 'object') return;
    if (['earth', 'colorful', 'oled'].includes(prefs.globeTheme)) {
      localStorage.setItem('gm_globe_theme', prefs.globeTheme);
    }
    if (['progress', 'earth', 'colorful'].includes(prefs.atlasView)) {
      localStorage.setItem('gm_atlas_view', prefs.atlasView);
    }
  }

  function normalizeCat(raw) {
    const def = ctx.defaultCatState();
    const rc = raw && typeof raw === 'object' ? raw : {};
    return {
      ...def,
      ...rc,
      levelBests: { ...(rc.levelBests || {}) },
      mistakes: { ...(rc.mistakes || {}) },
      mastered: { ...(rc.mastered || {}) },
      dailyResults: { ...(rc.dailyResults || {}) },
      endlessSeen: Array.isArray(rc.endlessSeen) ? rc.endlessSeen.slice() : []
    };
  }

  function normalizeState(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const cats = {};
    for (const catId of KNOWN_CATS) {
      cats[catId] = normalizeCat(src.categories?.[catId]);
    }
    return {
      activeCategory: KNOWN_CATS.includes(src.activeCategory) ? src.activeCategory : 'flags',
      settings: { ...DEFAULT_SETTINGS, ...(src.settings || {}) },
      categories: cats
    };
  }

  function hasAnyProgress(st) {
    if (!st || !st.categories) return false;
    for (const catId of KNOWN_CATS) {
      const cs = st.categories[catId];
      if (!cs) continue;
      if ((cs.bestStreak || 0) > 0) return true;
      if ((cs.unlockedLevel || 1) > 1) return true;
      if (Object.keys(cs.levelBests || {}).length > 0) return true;
      if (Object.keys(cs.mastered || {}).length > 0) return true;
      if (Object.keys(cs.mistakes || {}).length > 0) return true;
      if (Object.keys(cs.dailyResults || {}).length > 0) return true;
    }
    return false;
  }

  // Führt zwei Spielstände schlau zusammen, ohne Fortschritte oder frische Fehler zu verlieren
  function mergeStates(localRaw, remoteRaw, localTsMs, remoteTsMs) {
    const localState = normalizeState(localRaw);
    const remoteState = normalizeState(remoteRaw);
    const remoteIsNewer = remoteTsMs >= localTsMs;
    const newer = remoteIsNewer ? remoteState : localState;
    const older = remoteIsNewer ? localState : remoteState;

    const mergedCats = {};
    for (const catId of KNOWN_CATS) {
      const nCat = newer.categories[catId];
      const oCat = older.categories[catId];

      // Level-Bestwerte: immer höchster Score
      const levelBests = { ...oCat.levelBests };
      for (const [lvl, val] of Object.entries(nCat.levelBests)) {
        levelBests[lvl] = Math.max(Number(levelBests[lvl] || 0), Number(val || 0));
      }

      // Tages-Challenges: Vereinigung aller Tage (bei Gleichstand höherer Score)
      const dailyResults = { ...oCat.dailyResults };
      for (const [day, entry] of Object.entries(nCat.dailyResults)) {
        if (!dailyResults[day] || (entry?.score || 0) >= (dailyResults[day]?.score || 0)) {
          dailyResults[day] = entry;
        }
      }

      // Tages-Streak: neueres Datum entscheidet
      const nDate = nCat.lastDailyDate || '';
      const oDate = oCat.lastDailyDate || '';
      let lastDailyDate = null;
      let dailyStreak = 0;
      if (nDate && nDate === oDate) {
        lastDailyDate = nDate;
        dailyStreak = Math.max(nCat.dailyStreak || 0, oCat.dailyStreak || 0);
      } else if (nDate > oDate) {
        lastDailyDate = nDate;
        dailyStreak = nCat.dailyStreak || 0;
      } else if (oDate) {
        lastDailyDate = oDate;
        dailyStreak = oCat.dailyStreak || 0;
      }

      // Atlas-Status: Neuere Version gewinnt bei Konflikten (z. B. Land wieder falsch getippt),
      // unberührte Länder der älteren Version bleiben aber vollständig erhalten!
      const mastered = { ...nCat.mastered };
      const mistakes = { ...nCat.mistakes };

      for (const iso of Object.keys(oCat.mastered)) {
        if (!mastered[iso] && mistakes[iso] === undefined) {
          mastered[iso] = true;
        }
      }
      for (const iso of Object.keys(oCat.mistakes)) {
        if (!mastered[iso] && mistakes[iso] === undefined) {
          mistakes[iso] = oCat.mistakes[iso];
        }
      }

      // Endlos-Stapel: Vereinigung beider Geräte; neuere Fehler bleiben wieder offen
      const nSeenSet = new Set(nCat.endlessSeen || []);
      const endlessSeen = Array.from(
        new Set([...(oCat.endlessSeen || []), ...(nCat.endlessSeen || [])])
      ).filter((iso) => nSeenSet.has(iso) || nCat.mistakes[iso] === undefined);

      mergedCats[catId] = {
        bestStreak: Math.max(nCat.bestStreak || 0, oCat.bestStreak || 0),
        unlockedLevel: Math.max(nCat.unlockedLevel || 1, oCat.unlockedLevel || 1),
        levelBests,
        mistakes,
        mastered,
        endlessSeen,
        dailyStreak,
        lastDailyDate,
        dailyResults
      };
    }

    return {
      activeCategory: newer.activeCategory,
      settings: { ...DEFAULT_SETTINGS, ...newer.settings },
      categories: mergedCats
    };
  }

  function translateError(err) {
    const msg = String(err?.message || err || 'Unbekannter Fehler');
    if (msg.includes('Invalid login credentials')) {
      return 'E-Mail oder Passwort stimmt nicht.';
    }
    if (msg.includes('User already registered')) {
      return 'Diese E-Mail ist bereits registriert – bitte melde dich an.';
    }
    if (msg.includes('Email not confirmed')) {
      return 'Bitte bestätige zuerst den Link in deinem E-Mail-Postfach.';
    }
    if (msg.includes('Password should be at least 6 characters')) {
      return 'Das Passwort muss mindestens 6 Zeichen lang sein.';
    }
    if (msg.includes('Unable to validate email') || msg.includes('invalid format')) {
      return 'Bitte gib eine gültige E-Mail-Adresse ein.';
    }
    if (msg.includes('rate limit') || msg.includes('over_email_send_rate_limit')) {
      return 'Zu viele Versuche in kurzer Zeit. Bitte warte kurz.';
    }
    if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
      return 'Keine Internetverbindung – Spielstand bleibt lokal gespeichert.';
    }
    const code = String(err?.code || '');
    if (code === '42501' || msg.includes('permission denied')) {
      return `Keine Zugriffsrechte auf „${TABLE_NAME}“ – bitte GRANT-SQL in Supabase ausführen.`;
    }
    if (code === 'PGRST205' || msg.includes('Could not find the table')) {
      return `Tabelle „${TABLE_NAME}“ fehlt noch in Supabase (SQL-Schritt A2).`;
    }
    return msg;
  }

  function setStatus(nextStatus, errText = '') {
    syncStatus = nextStatus;
    lastErrorMsg = errText;
    refreshUI();
  }

  function setModalMessage(text, kind = 'info') {
    const el = document.getElementById('cloud-msg');
    if (!el) return;
    if (!text) {
      el.className = 'cloud-msg';
      el.textContent = '';
      return;
    }
    el.className = `cloud-msg show ${kind}`;
    el.textContent = text;
  }

  function refreshUI() {
    // 1. Top-Header Cloud-Button (mit kleinem Farbpunkt)
    const dot = document.getElementById('cloud-status-dot');
    if (dot) {
      dot.className = 'cloud-dot ' + syncStatus;
    }

    // 2. Eintrag in den Einstellungen
    const settingsBadge = document.getElementById('settings-cloud-status');
    const settingsDesc = document.getElementById('settings-cloud-desc');
    if (settingsBadge) {
      const map = {
        unconfigured: { text: 'Einrichten', cls: 'warn' },
        logged_out: { text: 'Nicht angemeldet', cls: 'muted' },
        synced: { text: 'Synchron ✓', cls: 'ok' },
        syncing: { text: 'Sync…', cls: 'sync' },
        pending: { text: 'Lokal offen', cls: 'warn' },
        error: { text: 'Sync-Fehler', cls: 'err' }
      };
      const info = map[syncStatus] || map.logged_out;
      settingsBadge.textContent = info.text;
      settingsBadge.className = `cloud-entry-status ${info.cls}`;
    }
    if (settingsDesc) {
      settingsDesc.textContent = currentUser
        ? currentUser.email
        : 'Automatisch auf PC & iPhone speichern';
    }

    // 3. Modal-Ansichten umschalten
    const boxUnconf = document.getElementById('cloud-unconfigured-box');
    const boxAuth = document.getElementById('cloud-auth-box');
    const boxLogged = document.getElementById('cloud-logged-box');
    if (!boxUnconf || !boxAuth || !boxLogged) return;

    if (!isConfigured()) {
      boxUnconf.style.display = 'flex';
      boxAuth.style.display = 'none';
      boxLogged.style.display = 'none';
      return;
    }

    boxUnconf.style.display = 'none';
    if (currentUser) {
      boxAuth.style.display = 'none';
      boxLogged.style.display = 'flex';

      const emailEl = document.getElementById('cloud-user-email');
      const statusEl = document.getElementById('cloud-sync-pill');
      const lastEl = document.getElementById('cloud-last-sync');

      if (emailEl) emailEl.textContent = currentUser.email || 'Angemeldet';
      if (lastEl) lastEl.textContent = formatTime(localStorage.getItem(LAST_SYNC_KEY));
      if (statusEl) {
        const labels = {
          synced: 'Synchronisiert ✓',
          syncing: 'Synchronisiere…',
          pending: 'Warte auf Upload…',
          error: 'Sync-Fehler'
        };
        statusEl.textContent = labels[syncStatus] || 'Bereit';
        statusEl.className = `cloud-status-pill ${syncStatus}`;
      }
      if (syncStatus === 'error' && lastErrorMsg) {
        setModalMessage(lastErrorMsg, 'err');
      }
    } else {
      boxAuth.style.display = 'flex';
      boxLogged.style.display = 'none';

      document.querySelectorAll('#cloud-auth-tabs .seg-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.mode === authMode);
      });
      const submitBtn = document.getElementById('cloud-btn-submit');
      const pwInput = document.getElementById('cloud-password');
      if (submitBtn) {
        submitBtn.textContent = authMode === 'login' ? 'Anmelden' : 'Konto erstellen';
      }
      if (pwInput) {
        pwInput.autocomplete = authMode === 'login' ? 'current-password' : 'new-password';
        pwInput.placeholder = authMode === 'login' ? 'Passwort' : 'Passwort (mind. 6 Zeichen)';
      }
    }
  }

  /* --------------------------------------------------------------------
     CLOUD UPLOAD & SYNC-ABLAUF
     -------------------------------------------------------------------- */
  async function pushStateToCloud(stateObj, prefsObj) {
    const nowIso = new Date().toISOString();
    const { data, error } = await client
      .from(TABLE_NAME)
      .upsert(
        {
          user_id: currentUser.id,
          state: stateObj,
          prefs: prefsObj,
          updated_at: nowIso
        },
        { onConflict: 'user_id' }
      )
      .select('updated_at')
      .single();

    if (error) throw error;
    const savedAt = data?.updated_at || nowIso;
    try {
      localStorage.setItem(UPDATED_AT_KEY, savedAt);
      localStorage.setItem(LAST_SYNC_KEY, savedAt);
      localStorage.setItem(DIRTY_KEY, '0');
    } catch {}
    return savedAt;
  }

  async function syncNow(opts = {}) {
    if (!client || !currentUser) return;
    if (!navigator.onLine) {
      setStatus(localStorage.getItem(DIRTY_KEY) === '1' ? 'pending' : 'synced');
      return;
    }
    if (isSyncing) {
      if (opts.pushOnly) pendingPush = true;
      return;
    }

    isSyncing = true;
    setStatus('syncing');

    try {
      const localState = normalizeState(ctx.getState());
      const localPrefs = readPrefs();
      const localDirty = localStorage.getItem(DIRTY_KEY) === '1';
      const localTsMs = toMs(localStorage.getItem(UPDATED_AT_KEY));
      const lastSyncMs = toMs(localStorage.getItem(LAST_SYNC_KEY));

      // Schneller Upload-Weg nach Spielzug
      if (opts.pushOnly && !localDirty) {
        setStatus('synced');
        return;
      }

      const { data: row, error: fetchErr } = await client
        .from(TABLE_NAME)
        .select('state, prefs, updated_at')
        .eq('user_id', currentUser.id)
        .maybeSingle();

      if (fetchErr) throw fetchErr;

      // Fall 1: Cloud ist noch leer (allererster Sync dieses Kontos)
      if (!row) {
        await pushStateToCloud(localState, localPrefs);
        setStatus('synced');
        if (opts.manual) ctx.showToast?.('Fortschritt in der Cloud gesichert ☁️');
        return;
      }

      const remoteTsMs = toMs(row.updated_at);
      const remoteHasNewer = remoteTsMs > lastSyncMs;

      // Fall 2: Lokal nichts ungespeichert & Cloud ist neuer → direkt übernehmen
      if (!localDirty && (remoteHasNewer || opts.forcePull)) {
        const remoteState = normalizeState(row.state);
        writePrefs(row.prefs);
        ctx.applyState(remoteState);
        try {
          localStorage.setItem(UPDATED_AT_KEY, row.updated_at);
          localStorage.setItem(LAST_SYNC_KEY, row.updated_at);
          localStorage.setItem(DIRTY_KEY, '0');
        } catch {}
        setStatus('synced');
        if (opts.manual || remoteHasNewer) {
          ctx.showToast?.('Cloud-Stand geladen ☁️✓');
        }
        return;
      }

      // Fall 3: Auf diesem Gerät frisch leer, Cloud hat Daten → direkt übernehmen
      if (!hasAnyProgress(localState) && hasAnyProgress(row.state)) {
        const remoteState = normalizeState(row.state);
        writePrefs(row.prefs);
        ctx.applyState(remoteState);
        try {
          localStorage.setItem(UPDATED_AT_KEY, row.updated_at);
          localStorage.setItem(LAST_SYNC_KEY, row.updated_at);
          localStorage.setItem(DIRTY_KEY, '0');
        } catch {}
        setStatus('synced');
        ctx.showToast?.('Spielstand aus der Cloud geladen ☁️✓');
        return;
      }

      // Fall 4: Sowohl lokal als auch Cloud haben Änderungen → schlau zusammenführen
      if (localDirty && remoteHasNewer) {
        const merged = mergeStates(localState, row.state, localTsMs, remoteTsMs);
        const chosenPrefs = remoteTsMs >= localTsMs ? (row.prefs || localPrefs) : localPrefs;
        writePrefs(chosenPrefs);
        ctx.applyState(merged);
        await pushStateToCloud(merged, chosenPrefs);
        setStatus('synced');
        if (opts.manual) ctx.showToast?.('PC & Handy zusammengeführt ☁️✓');
        return;
      }

      // Fall 5: Nur lokal geändert → einfach hochladen
      if (localDirty) {
        await pushStateToCloud(localState, localPrefs);
        setStatus('synced');
        if (opts.manual) ctx.showToast?.('In die Cloud gesichert ☁️✓');
        return;
      }

      // Fall 6: Alles schon identisch
      setStatus('synced');
      if (opts.manual) ctx.showToast?.('Alles bereits aktuell ☁️✓');
    } catch (err) {
      const msg = translateError(err);
      setStatus('error', msg);
      if (opts.manual) ctx.showToast?.(msg);
    } finally {
      isSyncing = false;
      if (pendingPush) {
        pendingPush = false;
        schedulePush(600);
      }
    }
  }

  function schedulePush(delayMs = 1500) {
    if (!currentUser || !client) return;
    clearTimeout(pushTimer);
    if (!navigator.onLine) {
      setStatus('pending');
      return;
    }
    pushTimer = setTimeout(() => {
      syncNow({ pushOnly: true });
    }, delayMs);
  }

  // Wird bei jedem lokalen saveState() in app.js aufgerufen
  function markLocalChange() {
    try {
      localStorage.setItem(UPDATED_AT_KEY, new Date().toISOString());
      localStorage.setItem(DIRTY_KEY, '1');
    } catch {}
    if (currentUser && client) {
      setStatus(navigator.onLine ? 'syncing' : 'pending');
      schedulePush(1500);
    }
  }

  /* --------------------------------------------------------------------
     AUTHENTIFIZIERUNG (LOGIN, REGISTRIERUNG, LOGOUT)
     -------------------------------------------------------------------- */
  async function handleAuthSubmit(e) {
    e.preventDefault();
    if (!client) {
      setModalMessage('Supabase konnte nicht geladen werden (offline?).', 'err');
      return;
    }
    const emailEl = document.getElementById('cloud-email');
    const pwEl = document.getElementById('cloud-password');
    const submitBtn = document.getElementById('cloud-btn-submit');

    const email = (emailEl?.value || '').trim();
    const password = pwEl?.value || '';

    if (!email || !password) {
      setModalMessage('Bitte E-Mail und Passwort eingeben.', 'err');
      return;
    }
    if (authMode === 'signup' && password.length < 6) {
      setModalMessage('Das Passwort muss mindestens 6 Zeichen lang sein.', 'err');
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    setModalMessage('Verbinde mit Supabase…', 'info');

    try {
      if (authMode === 'login') {
        const { data, error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        currentUser = data.user || data.session?.user || null;
        if (pwEl) pwEl.value = '';
        if (typeof Sound !== 'undefined') Sound.playMilestone();
        setModalMessage('Erfolgreich angemeldet! Synchronisiere…', 'ok');
        refreshUI();
        await syncNow({ manual: true });
      } else {
        const { data, error } = await client.auth.signUp({ email, password });
        if (error) throw error;
        if (pwEl) pwEl.value = '';

        if (data.session) {
          currentUser = data.user || data.session.user;
          if (typeof Sound !== 'undefined') Sound.playMilestone();
          setModalMessage('Konto erstellt! Dein aktueller Stand wird jetzt gesichert.', 'ok');
          refreshUI();
          await syncNow({ manual: true });
        } else {
          setModalMessage(
            'Fast geschafft! Bitte öffne dein E-Mail-Postfach, klicke auf den Bestätigungs-Link und melde dich danach hier an.',
            'ok'
          );
          authMode = 'login';
          refreshUI();
        }
      }
    } catch (err) {
      if (typeof Sound !== 'undefined') Sound.playWrong();
      setModalMessage(translateError(err), 'err');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async function handleLogout() {
    if (!client) return;
    clearTimeout(pushTimer);
    try {
      await client.auth.signOut();
    } catch {}
    currentUser = null;
    try {
      localStorage.removeItem(LAST_SYNC_KEY);
      localStorage.setItem(DIRTY_KEY, '0');
    } catch {}
    setModalMessage('Abgemeldet. Dein Fortschritt bleibt lokal auf diesem Gerät.', 'info');
    setStatus('logged_out');
    if (typeof Sound !== 'undefined') Sound.playClick();
  }

  function openModal() {
    const modal = document.getElementById('cloud-modal');
    if (!modal) return;
    setModalMessage('');
    refreshUI();
    modal.classList.add('open');
  }

  function closeModal() {
    document.getElementById('cloud-modal')?.classList.remove('open');
  }

  /* --------------------------------------------------------------------
     INITIALISIERUNG
     -------------------------------------------------------------------- */
  function bindEvents() {
    document.getElementById('btn-cloud-top')?.addEventListener('click', () => {
      if (typeof Sound !== 'undefined') Sound.playClick();
      openModal();
    });
    document.getElementById('btn-open-cloud')?.addEventListener('click', () => {
      if (typeof Sound !== 'undefined') Sound.playClick();
      ctx.onOpen?.();
      openModal();
    });
    document.getElementById('btn-close-cloud')?.addEventListener('click', () => {
      if (typeof Sound !== 'undefined') Sound.playClick();
      closeModal();
    });
    document.getElementById('cloud-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'cloud-modal') closeModal();
    });

    document.querySelectorAll('#cloud-auth-tabs .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (typeof Sound !== 'undefined') Sound.playClick();
        authMode = btn.dataset.mode;
        setModalMessage('');
        refreshUI();
      });
    });

    document.getElementById('cloud-auth-form')?.addEventListener('submit', handleAuthSubmit);

    document.getElementById('cloud-btn-sync-now')?.addEventListener('click', async () => {
      if (typeof Sound !== 'undefined') Sound.playClick();
      setModalMessage('');
      await syncNow({ manual: true });
    });

    document.getElementById('cloud-btn-logout')?.addEventListener('click', handleLogout);

    // Beim Wechsel in den Hintergrund sofort hochladen, beim Zurückkommen frischen Stand abrufen
    document.addEventListener('visibilitychange', () => {
      if (!currentUser || !client) return;
      if (document.visibilityState === 'hidden') {
        if (localStorage.getItem(DIRTY_KEY) === '1') {
          clearTimeout(pushTimer);
          syncNow({ pushOnly: true });
        }
      } else if (document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastAutoPullAt > 10000) {
          lastAutoPullAt = now;
          syncNow();
        }
      }
    });

    window.addEventListener('online', () => {
      if (currentUser && client) syncNow();
    });

    window.addEventListener('offline', () => {
      if (currentUser && client) setStatus('pending');
    });
  }

  async function init(options) {
    ctx = options;
    bindEvents();

    if (!isConfigured()) {
      setStatus('unconfigured');
      return;
    }

    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      setStatus('error', 'Supabase-Bibliothek konnte nicht geladen werden (offline?).');
      return;
    }

    try {
      client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false
        }
      });

      const { data } = await client.auth.getSession();
      currentUser = data?.session?.user || null;

      client.auth.onAuthStateChange((event, session) => {
        if (event === 'INITIAL_SESSION') return;
        if (event === 'SIGNED_OUT') {
          currentUser = null;
          setStatus('logged_out');
        } else if (session?.user) {
          currentUser = session.user;
          refreshUI();
        }
      });

      if (currentUser) {
        lastAutoPullAt = Date.now();
        await syncNow();
      } else {
        setStatus('logged_out');
      }
    } catch (err) {
      setStatus('error', translateError(err));
    }
  }

  return { init, markLocalChange, schedulePush, syncNow, openModal };
})();
