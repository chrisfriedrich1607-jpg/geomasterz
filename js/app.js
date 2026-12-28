    (() => {
      'use strict';

      /* ======================================================================
         0. RELEASE-VERSION & CHANGELOG („WAS IST NEU?“-POPUP)
         ====================================================================== */
      const SEEN_VERSION_KEY = 'gm_last_seen_version';
      const APP_RELEASE = {
        version: '1.6',
        title: 'Was ist neu?',
        subtitle: 'Ab sofort geht dein Fortschritt nie wieder verloren:',
        items: [
          {
            emoji: '☁️',
            title: 'Automatischer Cloud-Sync',
            desc: 'Melde dich oben rechts über das Wolken-Icon an – Punkte, Streaks, Level und dein 3D-Atlas bleiben ab sofort live zwischen PC & Handy synchron.'
          },
          {
            emoji: '🔀',
            title: 'Schlaues Zusammenführen (Smart-Merge)',
            desc: 'Beim ersten Login auf dem Handy werden dein lokaler Stand und die Cloud automatisch kombiniert – nichts wird versehentlich überschrieben.'
          },
          {
            emoji: '🟢',
            title: 'Live-Sync-Status oben rechts',
            desc: 'Der kleine Farbpunkt an der Wolke zeigt dir jederzeit sofort, ob alles sicher in der Cloud liegt (Grün = synchron).'
          },
          {
            emoji: '🔓',
            title: 'Weiterhin freiwillig',
            desc: 'Du kannst auch komplett ohne Konto weiterspielen – ein Account ist rein optional für die Synchronisierung über mehrere Geräte.'
          }
        ]
      };

      /* ======================================================================
         1. PWA ICON (GLOBUS + AUSGEDACHTE FLAGGE) & MANIFEST
         ====================================================================== */
      function buildAppIconCanvas(size) {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');

        // Hintergrund OLED-Navy-Gradient
        const bg = ctx.createLinearGradient(0, 0, size, size);
        bg.addColorStop(0, '#071526');
        bg.addColorStop(1, '#02060d');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, size, size);

        // Dezenter Smaragd-/Cyan-Glow
        const glow = ctx.createRadialGradient(size * 0.45, size * 0.48, size * 0.05, size * 0.5, size * 0.5, size * 0.48);
        glow.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
        glow.addColorStop(0.6, 'rgba(16, 185, 129, 0.14)');
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, size, size);

        // Globus
        const gx = size * 0.44;
        const gy = size * 0.54;
        const gr = size * 0.31;

        ctx.save();
        ctx.beginPath();
        ctx.arc(gx, gy, gr, 0, Math.PI * 2);
        const globeGrad = ctx.createLinearGradient(gx - gr, gy - gr, gx + gr, gy + gr);
        globeGrad.addColorStop(0, '#0ea5e9');
        globeGrad.addColorStop(1, '#0369a1');
        ctx.fillStyle = globeGrad;
        ctx.fill();
        ctx.clip();

        // Stilisierte Kontinente
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.ellipse(gx - gr * 0.32, gy - gr * 0.18, gr * 0.36, gr * 0.28, -0.3, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.ellipse(gx + gr * 0.3, gy + gr * 0.22, gr * 0.38, gr * 0.26, 0.25, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.ellipse(gx + gr * 0.18, gy - gr * 0.42, gr * 0.24, gr * 0.16, 0.1, 0, Math.PI * 2);
        ctx.fill();

        // Längen- & Breitengrade
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = Math.max(1.5, size * 0.008);
        ctx.beginPath();
        ctx.ellipse(gx, gy, gr * 0.5, gr, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(gx - gr, gy);
        ctx.lineTo(gx + gr, gy);
        ctx.stroke();
        ctx.restore();

        // Globus-Rahmen
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.lineWidth = Math.max(2, size * 0.012);
        ctx.beginPath();
        ctx.arc(gx, gy, gr, 0, Math.PI * 2);
        ctx.stroke();

        // Fahnenmast & ausgedachte GeoMasterz-Flagge (Smaragd, Gold & Cyan)
        const px = size * 0.56;
        const pyTop = size * 0.18;
        const pyBot = size * 0.64;

        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = Math.max(2.5, size * 0.022);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px, pyBot);
        ctx.lineTo(px, pyTop);
        ctx.stroke();

        // Flaggen-Tuch geschwungen
        const fw = size * 0.3;
        const fh = size * 0.2;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(px, pyTop + size * 0.01);
        ctx.bezierCurveTo(px + fw * 0.38, pyTop - fh * 0.15, px + fw * 0.68, pyTop + fh * 0.22, px + fw, pyTop + fh * 0.04);
        ctx.lineTo(px + fw, pyTop + fh);
        ctx.bezierCurveTo(px + fw * 0.68, pyTop + fh * 1.18, px + fw * 0.38, pyTop + fh * 0.8, px, pyTop + fh * 0.96);
        ctx.closePath();

        const flagGrad = ctx.createLinearGradient(px, pyTop, px + fw, pyTop + fh);
        flagGrad.addColorStop(0, '#f59e0b');
        flagGrad.addColorStop(0.5, '#10b981');
        flagGrad.addColorStop(1, '#38bdf8');
        ctx.fillStyle = flagGrad;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = Math.max(1.5, size * 0.008);
        ctx.stroke();

        // Kleiner goldener Stern auf der Flagge
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px + fw * 0.34, pyTop + fh * 0.48, size * 0.026, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Mastspitze
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(px, pyTop, size * 0.024, 0, Math.PI * 2);
        ctx.fill();

        return c;
      }

      function initPwaIconAndManifest() {
        try {
          const iconCanvas = buildAppIconCanvas(512);
          const pngUrl = iconCanvas.toDataURL('image/png');

          const appleLink = document.createElement('link');
          appleLink.rel = 'apple-touch-icon';
          appleLink.href = pngUrl;
          document.head.appendChild(appleLink);

          const favLink = document.createElement('link');
          favLink.rel = 'icon';
          favLink.type = 'image/png';
          favLink.href = pngUrl;
          document.head.appendChild(favLink);

          const manifest = {
            name: 'GeoMasterz by Chris',
            short_name: 'GeoMasterz',
            display: 'standalone',
            background_color: '#000000',
            theme_color: '#000000',
            icons: [{ src: pngUrl, sizes: '512x512', type: 'image/png' }]
          };
          const blob = new Blob([JSON.stringify(manifest)], { type: 'application/json' });
          const manLink = document.createElement('link');
          manLink.rel = 'manifest';
          manLink.href = URL.createObjectURL(blob);
          document.head.appendChild(manLink);

          const headerBox = document.getElementById('header-icon-box');
          if (headerBox) {
            const img = document.createElement('img');
            img.src = pngUrl;
            img.alt = 'GeoMasterz Icon';
            img.style.width = '100%';
            img.style.height = '100%';
            img.style.display = 'block';
            headerBox.appendChild(img);
          }
        } catch (err) {
          console.warn('PWA Icon Setup übersprungen:', err);
        }
      }






      /* ======================================================================
         7. PERSISTENTER SPIELSTAND (LOCALSTORAGE)
         ====================================================================== */
      const STORAGE_KEY = 'geomasterz_v1_state';

      function defaultCatState() {
        return {
          bestStreak: 0,
          unlockedLevel: 1,
          levelBests: {},
          mistakes: {}, // { iso: hits (0 oder 1) }
          mastered: {}, // { iso: true } -> 1x richtig gemeistert
          endlessSeen: [], // [ 'de', 'fr', ... ] -> im Endlos-Modus schon richtig beantwortet
          dailyStreak: 0,
          lastDailyDate: null,
          dailyResults: {} // { 'YYYY-MM-DD': { score, results: [bool...] } }
        };
      }

      function loadState() {
        const base = {
          activeCategory: 'flags',
          settings: {
            direction: 'mixed',
            optionsCount: 6,
            difficulty: 'all',
            confusion: true,
            region: 'all'
          },
          categories: {
            flags: defaultCatState(),
            capitals: defaultCatState(),
            shapes: defaultCatState(),
            map: defaultCatState()
          }
        };
        try {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (!raw) return base;
          const parsed = JSON.parse(raw);
          return {
            activeCategory: parsed.activeCategory && base.categories[parsed.activeCategory] ? parsed.activeCategory : 'flags',
            settings: { ...base.settings, ...(parsed.settings || {}) },
            categories: {
              flags: { ...defaultCatState(), ...(parsed.categories?.flags || {}) },
              capitals: { ...defaultCatState(), ...(parsed.categories?.capitals || {}) },
              shapes: { ...defaultCatState(), ...(parsed.categories?.shapes || {}) },
              map: { ...defaultCatState(), ...(parsed.categories?.map || {}) }
            }
          };
        } catch {
          return base;
        }
      }

      let state = loadState();
      function saveState(skipCloud = false) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (err) {
          console.warn('Speichern fehlgeschlagen:', err);
        }
        if (!skipCloud && typeof CloudSync !== 'undefined') {
          CloudSync.markLocalChange();
        }
      }

      function curCat() {
        return state.activeCategory;
      }

      function curCatState() {
        return state.categories[curCat()];
      }

      function isTextInputMode() {
        return curCat() === 'shapes' || curCat() === 'map';
      }

      /* ======================================================================
         8. HILFSFUNKTIONEN (DATUM, PRNG, NORMALISIERUNG, CLIPBOARD, TOAST)
         ====================================================================== */
      function todayKey() {
        const d = new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      }

      function yesterdayKey() {
        const d = new Date();
        d.setDate(d.getDate() - 1);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      }

      function hashString(str) {
        let h = 2166136261 >>> 0;
        for (let i = 0; i < str.length; i++) {
          h ^= str.charCodeAt(i);
          h = Math.imul(h, 16777619);
        }
        return h >>> 0;
      }

      function mulberry32(seed) {
        return function () {
          let t = (seed += 0x6d2b79f5);
          t = Math.imul(t ^ (t >>> 15), t | 1);
          t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
      }

      function shuffle(arr, rand = Math.random) {
        const copy = arr.slice();
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(rand() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
      }

      function normalizeText(str) {
        return String(str || '')
          .toLowerCase()
          .replace(/ä/g, 'a')
          .replace(/ö/g, 'o')
          .replace(/ü/g, 'u')
          .replace(/ß/g, 'ss')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[-.'’`]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
      }

      function flagUrl(iso) {
        return `https://flagcdn.com/w320/${iso}.png`;
      }

      let toastTimer = null;
      function showToast(msg) {
        const el = document.getElementById('toast');
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
      }

      function showFloatPop(text, isMilestone = false) {
        const div = document.createElement('div');
        div.className = 'float-pop' + (isMilestone ? ' milestone' : '');
        div.textContent = text;
        document.body.appendChild(div);
        setTimeout(() => div.remove(), 900);
      }

      function copyTextToClipboard(text) {
        let ok = false;
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.focus();
          ta.select();
          ok = document.execCommand('copy');
          ta.remove();
        } catch {
          ok = false;
        }
        return ok;
      }

      function computeTotalPoints() {
        let pts = 0;
        for (const catId of Object.keys(state.categories)) {
          const cs = state.categories[catId];
          pts += (cs.bestStreak || 0) * 6;
          pts += (cs.dailyStreak || 0) * 25;
          for (const lvl of Object.keys(cs.levelBests || {})) {
            pts += (cs.levelBests[lvl] || 0) * 10;
          }
          pts += Object.keys(cs.dailyResults || {}).length * 30;
        }
        return pts;
      }

      function getRankInfo(pts) {
        let idx = 0;
        for (let i = 0; i < RANKS.length; i++) {
          if (pts >= RANKS[i].min) idx = i;
        }
        const current = RANKS[idx];
        const next = RANKS[idx + 1] || null;
        const pct = next
          ? Math.min(100, Math.round(((pts - current.min) / (next.min - current.min)) * 100))
          : 100;
        return { idx, current, next, pct };
      }

      /* ======================================================================
         9. DOM-REFERENZEN
         ====================================================================== */
      const screens = {
        home: document.getElementById('screen-home'),
        categories: document.getElementById('screen-categories'),
        levels: document.getElementById('screen-levels'),
        atlas: document.getElementById('screen-atlas'),
        quiz: document.getElementById('screen-quiz'),
        summary: document.getElementById('screen-summary')
      };

      const elBottomNav = document.getElementById('bottom-nav');
      const elPromptArea = document.getElementById('prompt-area');
      const elOptionsGrid = document.getElementById('options-grid');
      const elTextQuizContainer = document.getElementById('text-quiz-container');
      const elFeedbackBar = document.getElementById('feedback-bar');
      const elTapHint = document.getElementById('tap-hint');
      const elProgressTrack = document.getElementById('progress-track');
      const elProgressFill = document.getElementById('progress-fill');
      const elQuizModeBadge = document.getElementById('quiz-mode-badge');
      const elQuizStreakBadge = document.getElementById('quiz-streak-badge');
      const elLevelsTabTitle = document.getElementById('levels-tab-title');
      const elSettingsModal = document.getElementById('settings-modal');

      function showScreen(name) {
        Object.entries(screens).forEach(([k, el]) => {
          el.classList.toggle('active', k === name);
        });
        const isMainTab = name === 'home' || name === 'categories' || name === 'levels' || name === 'atlas';
        elBottomNav.classList.toggle('hidden', !isMainTab);
        document.querySelectorAll('.nav-tab').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.tab === name);
        });
        if (name === 'home') renderHome();
        if (name === 'categories') renderCategories();
        if (name === 'levels') renderLevels();
        if (name === 'atlas' && typeof Atlas !== 'undefined') Atlas.open(state, saveState, showToast);
      }

      /* ======================================================================
         10. RENDERING: LOBBY, KATEGORIEN, LEVEL-PFAD
         ====================================================================== */
      function renderRegionBar() {
        const bar = document.getElementById('home-region-bar');
        if (!bar) return;
        const activeReg = state.settings.region || 'all';
        const items = [
          { id: 'all', label: '🌍 Alle' },
          { id: 'EU', label: 'Europa' },
          { id: 'AS', label: 'Asien' },
          { id: 'AF', label: 'Afrika' },
          { id: 'NA', label: 'Nordamerika' },
          { id: 'SA', label: 'Südamerika' },
          { id: 'OC', label: 'Ozeanien' }
        ];
        bar.innerHTML = '';
        items.forEach((it) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'region-pill' + (activeReg === it.id ? ' active' : '');
          btn.textContent = it.label;
          btn.addEventListener('click', () => {
            Sound.playClick();
            state.settings.region = it.id;
            saveState();
            renderHome();
          });
          bar.appendChild(btn);
        });
      }

      function renderHome() {
        const catMeta = CATEGORIES.find((c) => c.id === curCat());
        const cs = curCatState();
        const pts = computeTotalPoints();
        const rank = getRankInfo(pts);

        document.getElementById('brand-sub-cat').textContent = catMeta.name;
        document.getElementById('lobby-cat-emoji').textContent = catMeta.emoji;
        document.getElementById('lobby-cat-name').textContent = catMeta.name;

        document.getElementById('stat-points').textContent = pts;
        document.getElementById('stat-best-streak').textContent = `${cs.bestStreak || 0} 🔥`;
        document.getElementById('stat-daily-streak').textContent = `${cs.dailyStreak || 0} 📅`;

        document.getElementById('rank-emblem').textContent = rank.current.emoji;
        document.getElementById('rank-title').textContent = rank.current.name;
        document.getElementById('rank-sub').textContent = `Rang ${rank.idx + 1} von ${RANKS.length}`;
        document.getElementById('rank-progress-fill').style.width = `${rank.pct}%`;
        document.getElementById('rank-cur-pts').textContent = `${pts} Pkt`;
        document.getElementById('rank-next-pts').textContent = rank.next
          ? `Nächster Rang: ${rank.next.min} Pkt`
          : 'Höchster Rang erreicht!';

        // Endlos-Untertitel
        // Kontinent-Leiste & Endlos-Untertitel
        renderRegionBar();
        const activeReg = state.settings.region || 'all';
        const regLabel = activeReg === 'all' ? 'Alle Länder' : (REGION_NAMES[activeReg] || activeReg);
        const diffLabel =
          state.settings.difficulty === 'all'
            ? regLabel
            : state.settings.difficulty === 'medhard'
              ? `${regLabel} · Mittel+`
              : `${regLabel} · Schwer`;
        const deckPool = getPoolForCategory(curCat());
        let deckSuffix = '';
        if (deckPool.length > 0) {
          let regPool = activeReg === 'all' ? deckPool : deckPool.filter((c) => c.region === activeReg);
          let diffPool = regPool;
          if (state.settings.difficulty === 'medhard') diffPool = regPool.filter((c) => c.tier >= 4);
          else if (state.settings.difficulty === 'hard') diffPool = regPool.filter((c) => c.tier >= 7);
          if (diffPool.length < 3) diffPool = regPool;
          const seenSet = new Set(getEndlessSeen(cs));
          const seenCount = diffPool.filter((c) => seenSet.has(c.iso)).length;
          deckSuffix = ` · ${seenCount}/${diffPool.length}`;
        }
        if (isTextInputMode()) {
          document.getElementById('endless-subtitle').textContent = `${diffLabel}${deckSuffix} · Tippen mit Vorschlägen`;
        } else {
          const dirLabel =
            state.settings.direction === 'mixed'
              ? 'Gemischt'
              : state.settings.direction === 'toSymbol'
                ? curCat() === 'flags'
                  ? 'Land → Flagge'
                  : 'Land → Stadt'
                : curCat() === 'flags'
                  ? 'Flagge → Land'
                  : 'Stadt → Land';
          document.getElementById('endless-subtitle').textContent = `${diffLabel}${deckSuffix} · ${state.settings.optionsCount} Optionen · ${dirLabel}`;
        }

        // Tages-Challenge Slot
        const today = todayKey();
        const todayRes = cs.dailyResults?.[today];
        const dailyBadge = document.getElementById('daily-slot-badge');
        const dailyDesc = document.getElementById('daily-slot-desc');
        if (todayRes) {
          dailyBadge.textContent = `${todayRes.score} / 20 ✓`;
          dailyBadge.className = 'slot-badge green';
          dailyDesc.textContent = 'Heute erledigt · Ergebnis ansehen';
        } else {
          dailyBadge.textContent = '20 offen';
          dailyBadge.className = 'slot-badge gold';
          dailyDesc.textContent = `20 feste ${catMeta.name} heute`;
        }

        // Fehler-Training Slot
        const mistakeCount = Object.keys(cs.mistakes || {}).length;
        const mBadge = document.getElementById('mistakes-slot-badge');
        const mDesc = document.getElementById('mistakes-slot-desc');
        const mBtn = document.getElementById('btn-play-mistakes');
        mBadge.textContent = `${mistakeCount} offen`;
        if (mistakeCount > 0) {
          mBadge.className = 'slot-badge red';
          mDesc.textContent = '2× richtig zum Meistern';
          mBtn.classList.remove('disabled');
        } else {
          mBadge.className = 'slot-badge green';
          mDesc.textContent = 'Aktuell keine Fehler offen';
          mBtn.classList.add('disabled');
        }

        // Mute Button
        document.getElementById('btn-mute').textContent = Sound.isMuted() ? '🔇' : '🔊';
      }

      function renderCategories() {
        const list = document.getElementById('categories-list');
        list.innerHTML = '';
        CATEGORIES.forEach((cat) => {
          const isSel = cat.id === curCat();
          const btn = document.createElement('button');
          btn.className = 'cat-card' + (isSel ? ' selected' : '');
          btn.innerHTML = `
            <div class="cat-emoji">${cat.emoji}</div>
            <div class="cat-info">
              <div class="cat-name">${cat.name}</div>
              <div class="cat-desc">${cat.desc}</div>
            </div>
            <div class="cat-status">${isSel ? 'Aktiv' : 'Wählen'}</div>
          `;
          btn.addEventListener('click', () => {
            Sound.playClick();
            state.activeCategory = cat.id;
            saveState();
            if (cat.id === 'shapes' || cat.id === 'map') {
              ShapeEngine.load().catch(() => {});
            }
            showScreen('home');
          });
          list.appendChild(btn);
        });
      }

      function renderLevels() {
        const catMeta = CATEGORIES.find((c) => c.id === curCat());
        const cs = curCatState();
        elLevelsTabTitle.textContent = catMeta.pathTitle;

        const list = document.getElementById('levels-list');
        list.innerHTML = '';

        for (let lvl = 1; lvl <= 10; lvl++) {
          const unlocked = lvl <= (cs.unlockedLevel || 1);
          const best = cs.levelBests?.[lvl] || 0;
          const passed = best >= 8;
          const isCurrent = unlocked && !passed;

          const btn = document.createElement('button');
          btn.className =
            'level-card' + (passed ? ' passed' : isCurrent ? ' current' : '') + (!unlocked ? ' locked' : '');
          btn.innerHTML = `
            <div class="level-node">${passed ? '✓' : unlocked ? lvl : '🔒'}</div>
            <div>
              <div class="level-title">${LEVEL_NAMES[lvl - 1]}</div>
              <div class="level-sub">${unlocked ? '10 Fragen · ab 8/10 bestanden' : 'Schließe zuerst Stufe ' + (lvl - 1) + ' ab'}</div>
            </div>
            <div class="level-score">${best > 0 ? `${best}/10` : unlocked ? 'Start' : 'Gesperrt'}</div>
          `;
          btn.addEventListener('click', () => {
            if (!unlocked) {
              Sound.playWrong();
              showToast(`Schließe erst Stufe ${lvl - 1} ab!`);
              return;
            }
            Sound.playClick();
            startQuiz('level', { level: lvl });
          });
          list.appendChild(btn);
        }
      }

      /* ======================================================================
         11. QUIZ-LOGIK (ENDLOS, LEVEL, TAGES-CHALLENGE, FEHLER-TRAINING)
         ====================================================================== */
      let quiz = null;
      let nextTimer = null;

      function getPoolForCategory(catId) {
        if (catId === 'shapes' || catId === 'map') {
          return COUNTRIES.filter((c) => ShapeEngine.hasIso(c.iso));
        }
        return COUNTRIES.slice();
      }

      function pickDistractors(target, count, useConfusion, rand = Math.random) {
        const activeReg = quiz && quiz.mode === 'endless' ? (state.settings.region || 'all') : 'all';
        const pool = COUNTRIES.filter((c) => c.iso !== target.iso);
        const regPool = activeReg !== 'all' ? pool.filter((c) => c.region === activeReg) : pool;
        let candidates = [];

        if (useConfusion) {
          if (curCat() === 'flags') {
            const grp = CONFUSION_GROUPS.find((g) => g.includes(target.iso));
            if (grp) {
              candidates = grp
                .filter((iso) => iso !== target.iso)
                .map((iso) => COUNTRY_MAP.get(iso))
                .filter((c) => c && (activeReg === 'all' || c.region === activeReg));
            }
          } else if (curCat() === 'capitals') {
            candidates = pool.filter((c) => c.region === target.region);
          }
        }

        const chosen = [];
        const used = new Set([target.iso]);

        for (const c of shuffle(candidates, rand)) {
          if (chosen.length >= count) break;
          if (!used.has(c.iso)) {
            used.add(c.iso);
            chosen.push(c);
          }
        }

        for (const c of shuffle(regPool, rand)) {
          if (chosen.length >= count) break;
          if (!used.has(c.iso)) {
            used.add(c.iso);
            chosen.push(c);
          }
        }

        for (const c of shuffle(pool, rand)) {
          if (chosen.length >= count) break;
          if (!used.has(c.iso)) {
            used.add(c.iso);
            chosen.push(c);
          }
        }
        return chosen;
      }

      function getEndlessSeen(cs) {
        if (!Array.isArray(cs.endlessSeen)) cs.endlessSeen = [];
        return cs.endlessSeen;
      }

      function markEndlessSeen(cs, iso) {
        if (!iso) return;
        const seen = getEndlessSeen(cs);
        if (!seen.includes(iso)) {
          seen.push(iso);
        }
      }

      function unmarkEndlessSeen(cs, iso) {
        if (!iso || !Array.isArray(cs.endlessSeen)) return;
        cs.endlessSeen = cs.endlessSeen.filter((x) => x !== iso);
      }

      function resetEndlessSeenForPool(cs, pool) {
        const poolIsos = new Set(pool.map((c) => c.iso));
        cs.endlessSeen = getEndlessSeen(cs).filter((iso) => !poolIsos.has(iso));
        saveState();
      }

      function requeueEndlessCountryRandomly(country) {
        if (!quiz || !country) return;
        // Doppelten Eintrag im noch kommenden Teil der Queue verhindern
        const alreadyUpcoming = quiz.queue.slice(quiz.index).some((c) => c.iso === country.iso);
        if (alreadyUpcoming) return;

        const remaining = quiz.queue.length - quiz.index;
        if (remaining <= 0) {
          // Einziges noch offenes Land im Stapel: bleibt dran, bis es einmal sitzt
          quiz.queue.splice(quiz.index, 0, country);
          return;
        }
        // Mindestens 1 anderes Land dazwischen, sonst komplett zufällige Position
        const minIdx = quiz.index + 1;
        const maxIdx = quiz.queue.length;
        const insertIdx = minIdx + Math.floor(Math.random() * (maxIdx - minIdx + 1));
        quiz.queue.splice(insertIdx, 0, country);
      }

      async function startQuiz(mode, opts = {}) {
        clearTimeout(nextTimer);
        const catId = curCat();
        const cs = curCatState();

        // Wenn Shapes oder Weltkarte: erst Kartendaten laden
        if (catId === 'shapes' || catId === 'map') {
          showScreen('quiz');
          elPromptArea.innerHTML = `<div class="prompt-word-card"><div class="prompt-word-main">Weltkarte wird geladen…</div></div>`;
          elOptionsGrid.innerHTML = '';
          elTextQuizContainer.style.display = 'none';
          try {
            await ShapeEngine.load();
          } catch (err) {
            showToast('Kartendaten konnten nicht geladen werden');
            showScreen('home');
            return;
          }
        }

        const fullPool = getPoolForCategory(catId);
        let queue = [];
        let total = null;
        let dailySeedRand = Math.random;
        let endlessPool = null;

        if (mode === 'daily') {
          const today = todayKey();
          const existing = cs.dailyResults?.[today];
          if (existing) {
            showDailySummary(existing.score, existing.results);
            return;
          }
          dailySeedRand = mulberry32(hashString(`${today}_${catId}_gm_v1`));
          queue = shuffle(fullPool, dailySeedRand).slice(0, 20);
          total = queue.length;
        } else if (mode === 'level') {
          const lvl = opts.level || 1;
          let tierPool = fullPool.filter((c) => c.tier === lvl);
          if (tierPool.length < 10) {
            const extra = shuffle(fullPool.filter((c) => Math.abs(c.tier - lvl) <= 1 && c.tier !== lvl));
            tierPool = tierPool.concat(extra);
          }
          queue = shuffle(tierPool).slice(0, 10);
          total = queue.length;
        } else if (mode === 'mistakes') {
          const isos = Object.keys(cs.mistakes || {}).filter((iso) =>
            catId === 'shapes' || catId === 'map' ? ShapeEngine.hasIso(iso) : COUNTRY_MAP.has(iso)
          );
          if (isos.length === 0) {
            showToast('Keine Fehler zum Trainieren offen!');
            showScreen('home');
            return;
          }
          queue = shuffle(isos.map((iso) => COUNTRY_MAP.get(iso)).filter(Boolean));
          total = null;
        } else {
          // Endlos (inkl. Kontinent-Filter)
          const activeReg = state.settings.region || 'all';
          let regPool = activeReg === 'all'
            ? fullPool
            : fullPool.filter((c) => c.region === activeReg);

          let diffPool = regPool;
          if (state.settings.difficulty === 'medhard') {
            diffPool = regPool.filter((c) => c.tier >= 4);
          } else if (state.settings.difficulty === 'hard') {
            diffPool = regPool.filter((c) => c.tier >= 7);
          }

          if (diffPool.length < 3) {
            diffPool = regPool;
            if (activeReg !== 'all') {
              showToast(`Zeige alle Länder in ${REGION_NAMES[activeReg]}`);
            }
          }

          endlessPool = diffPool;
          const seenSet = new Set(getEndlessSeen(cs));
          let unseen = diffPool.filter((c) => !seenSet.has(c.iso));

          if (unseen.length === 0 && diffPool.length > 0) {
            resetEndlessSeenForPool(cs, diffPool);
            unseen = diffPool;
            showToast('Alle Länder durch – neu gemischt!');
          }

          queue = shuffle(unseen);
          total = null;
        }

        quiz = {
          mode,
          catId,
          level: opts.level || null,
          queue,
          endlessPool,
          index: 0,
          total,
          score: 0,
          streak: 0,
          results: [],
          locked: false,
          rand: dailySeedRand,
          current: null,
          guesses: [],
          hintStep: 0,
          mapController: null
        };

        showScreen('quiz');
        renderQuestion();
      }

      function getNextCountry() {
        if (quiz.mode === 'mistakes') {
          const cs = curCatState();
          const remaining = Object.keys(cs.mistakes || {})
            .map((iso) => COUNTRY_MAP.get(iso))
            .filter((c) => c && (quiz.catId === 'shapes' || quiz.catId === 'map' ? ShapeEngine.hasIso(c.iso) : true));
          if (remaining.length === 0) return null;
          // Vermeide zweimal dasselbe Land direkt hintereinander, wenn mehr als 1 offen ist
          const filtered = remaining.length > 1 && quiz.current
            ? remaining.filter((c) => c.iso !== quiz.current.iso)
            : remaining;
          return filtered[Math.floor(Math.random() * filtered.length)];
        }

        if (quiz.mode === 'endless') {
          const cs = curCatState();
          if (quiz.index >= quiz.queue.length) {
            const lastIso = quiz.current?.iso || quiz.queue[quiz.queue.length - 1]?.iso || null;
            const pool = quiz.endlessPool && quiz.endlessPool.length > 0 ? quiz.endlessPool : quiz.queue;
            resetEndlessSeenForPool(cs, pool);
            const nextQueue = shuffle(pool);
            if (nextQueue.length > 1 && lastIso && nextQueue[0].iso === lastIso) {
              const swapIdx = 1 + Math.floor(Math.random() * (nextQueue.length - 1));
              [nextQueue[0], nextQueue[swapIdx]] = [nextQueue[swapIdx], nextQueue[0]];
            }
            quiz.queue = nextQueue;
            quiz.index = 0;
            showToast('Alle Länder durch – neu gemischt!');
          }
          return quiz.queue[quiz.index++];
        }

        if (quiz.index >= quiz.queue.length) return null;
          return quiz.queue[quiz.index++];
      }

      function renderQuestion() {
        clearTimeout(nextTimer);
        const country = getNextCountry();
        if (!country) {
          finishQuiz();
          return;
        }

        quiz.current = country;
        quiz.locked = false;
        quiz.guesses = [];
        quiz.hintStep = 0;
        quiz.mapController = null;

        // Top-Badges & Fortschritt
        if (quiz.mode === 'daily') {
          elQuizModeBadge.textContent = `Tag ${quiz.index}/${quiz.total}`;
          elProgressTrack.classList.remove('hidden');
          elProgressFill.style.width = `${((quiz.index - 1) / quiz.total) * 100}%`;
        } else if (quiz.mode === 'level') {
          elQuizModeBadge.textContent = `Stufe ${quiz.level} · ${quiz.index}/${quiz.total}`;
          elProgressTrack.classList.remove('hidden');
          elProgressFill.style.width = `${((quiz.index - 1) / quiz.total) * 100}%`;
        } else if (quiz.mode === 'mistakes') {
          const left = Object.keys(curCatState().mistakes || {}).length;
          elQuizModeBadge.textContent = `Fehler (${left} offen)`;
          elProgressTrack.classList.add('hidden');
        } else {
          elQuizModeBadge.textContent = 'Endlos';
          elProgressTrack.classList.add('hidden');
        }
        elQuizStreakBadge.textContent = `${quiz.streak} 🔥`;

        elFeedbackBar.className = 'feedback-bar';
        elFeedbackBar.textContent = '';
        elTapHint.textContent = '';

        if (quiz.catId === 'shapes' || quiz.catId === 'map') {
          elOptionsGrid.style.display = 'none';
          elOptionsGrid.innerHTML = '';
          elTextQuizContainer.style.display = 'flex';
          renderTextInputQuestion(country);
        } else {
          elTextQuizContainer.style.display = 'none';
          elTextQuizContainer.innerHTML = '';
          elOptionsGrid.style.display = 'grid';
          renderMcQuestion(country);
        }
      }

      /* ----------------------------------------------------------------------
         11A. MULTIPLE-CHOICE (FLAGGEN & HAUPTSTÄDTE)
         ---------------------------------------------------------------------- */
      function renderMcQuestion(country) {
        const isDaily = quiz.mode === 'daily';
        const optCount = isDaily ? 6 : Number(state.settings.optionsCount || 6);
        const dirSetting = isDaily ? 'mixed' : state.settings.direction;
        const useConfusion = isDaily ? true : Boolean(state.settings.confusion);

        let dir = dirSetting;
        if (dir === 'mixed') {
          dir = quiz.rand() < 0.5 ? 'toSymbol' : 'toCountry';
        }

        const distractors = pickDistractors(country, optCount - 1, useConfusion, quiz.rand);
        const options = shuffle([country, ...distractors], quiz.rand);

        const mistakeHits = quiz.mode === 'mistakes' ? (curCatState().mistakes?.[country.iso] || 0) : null;
        const mistakeBadgeHtml =
          mistakeHits !== null ? `<div class="mistake-chip">Lernfortschritt: ${mistakeHits} / 2</div>` : '';

        if (quiz.catId === 'flags') {
          if (dir === 'toCountry') {
            // Flagge gezeigt → Land wählen
            elPromptArea.innerHTML = `
              <div class="prompt-kicker">Welches Land ist das?</div>
              <div class="flag-frame">
                <img src="${flagUrl(country.iso)}" alt="Flagge" />
              </div>
              ${mistakeBadgeHtml}
            `;
            elOptionsGrid.className = 'options-grid';
            elOptionsGrid.innerHTML = '';
            options.forEach((opt) => {
              const btn = document.createElement('button');
              btn.className = 'option-btn';
              btn.dataset.iso = opt.iso;
              btn.textContent = opt.name;
              btn.addEventListener('click', () => handleMcAnswer(opt, btn));
              elOptionsGrid.appendChild(btn);
            });
          } else {
            // Land gezeigt → Flagge wählen
            elPromptArea.innerHTML = `
              <div class="prompt-kicker">Wähle die passende Flagge</div>
              <div class="prompt-word-card">
                <div class="prompt-word-main">${country.name}</div>
              </div>
              ${mistakeBadgeHtml}
            `;
            elOptionsGrid.className = 'options-grid';
            elOptionsGrid.innerHTML = '';
            options.forEach((opt) => {
              const btn = document.createElement('button');
              btn.className = 'option-btn flag-option';
              btn.dataset.iso = opt.iso;
              btn.innerHTML = `<img src="${flagUrl(opt.iso)}" alt="Flaggen-Option" />`;
              btn.addEventListener('click', () => handleMcAnswer(opt, btn));
              elOptionsGrid.appendChild(btn);
            });
          }
        } else {
          // HAUPTSTÄDTE
          if (dir === 'toSymbol') {
            // Land → Hauptstadt
            elPromptArea.innerHTML = `
              <div class="prompt-kicker">Wie heißt die Hauptstadt von…</div>
              <div class="prompt-word-card">
                <img class="prompt-mini-flag" src="${flagUrl(country.iso)}" alt="" />
                <div class="prompt-word-main">${country.name}</div>
              </div>
              ${mistakeBadgeHtml}
            `;
            elOptionsGrid.className = 'options-grid';
            elOptionsGrid.innerHTML = '';
            options.forEach((opt) => {
              const btn = document.createElement('button');
              btn.className = 'option-btn';
              btn.dataset.iso = opt.iso;
              btn.textContent = opt.capital;
              btn.addEventListener('click', () => handleMcAnswer(opt, btn));
              elOptionsGrid.appendChild(btn);
            });
          } else {
            // Hauptstadt → Land
            elPromptArea.innerHTML = `
              <div class="prompt-kicker">Zu welchem Land gehört diese Hauptstadt?</div>
              <div class="prompt-word-card">
                <div class="prompt-word-main">${country.capital}</div>
              </div>
              ${mistakeBadgeHtml}
            `;
            elOptionsGrid.className = 'options-grid';
            elOptionsGrid.innerHTML = '';
            options.forEach((opt) => {
              const btn = document.createElement('button');
              btn.className = 'option-btn';
              btn.dataset.iso = opt.iso;
              btn.textContent = opt.name;
              btn.addEventListener('click', () => handleMcAnswer(opt, btn));
              elOptionsGrid.appendChild(btn);
            });
          }
        }
      }

      function handleMcAnswer(selected, btnEl) {
        if (quiz.locked) return;
        quiz.locked = true;

        const target = quiz.current;
        const isCorrect = selected.iso === target.iso;

        document.querySelectorAll('.option-btn').forEach((b) => {
          b.disabled = true;
          if (b.dataset.iso === target.iso) {
            b.classList.add('correct');
          }
        });

        if (!isCorrect) {
          btnEl.classList.add('wrong');
        }

        const revealText =
          quiz.catId === 'capitals'
            ? `${target.name} – ${target.capital}`
            : target.name;

        processResult(isCorrect, revealText);
      }

      /* ----------------------------------------------------------------------
         11B. TEXTEINGABE (LÄNDER-UMRISSE & INTERAKTIVE WELTKARTE)
         ---------------------------------------------------------------------- */
      function renderTextInputQuestion(country) {
        const mistakeHits = quiz.mode === 'mistakes' ? (curCatState().mistakes?.[country.iso] || 0) : null;
        const mistakeBadgeHtml =
          mistakeHits !== null ? `<div class="mistake-chip">Lernfortschritt: ${mistakeHits} / 2</div>` : '';

        if (quiz.catId === 'shapes') {
          elPromptArea.innerHTML = `
            <div class="shape-box" id="shape-box"></div>
            <div class="shape-hints-row" id="shape-hints-row"></div>
            ${mistakeBadgeHtml}
          `;
          renderSingleShape(country.iso, document.getElementById('shape-box'));
        } else {
          elPromptArea.innerHTML = `
            <div class="map-box" id="map-box">
              <div class="map-controls">
                <button type="button" class="map-ctrl-btn" id="map-zoom-in" aria-label="Hineinzoomen">+</button>
                <button type="button" class="map-ctrl-btn" id="map-zoom-out" aria-label="Herauszoomen">−</button>
                <button type="button" class="map-ctrl-btn" id="map-focus" aria-label="Auf Land fokussieren">🎯</button>
                <button type="button" class="map-ctrl-btn" id="map-world" aria-label="Ganze Welt">🌍</button>
              </div>
            </div>
            <div class="shape-hints-row" id="shape-hints-row"></div>
            ${mistakeBadgeHtml}
          `;
          quiz.mapController = GlobeMap.render(country.iso, document.getElementById('map-box'));
        }

        elTextQuizContainer.innerHTML = `
          <div class="input-wrap">
            <input
              id="shape-input"
              class="shape-input"
              type="text"
              autocomplete="off"
              autocorrect="off"
              spellcheck="false"
              placeholder="Land eintippen… (Versuch 1/6)"
            />
            <div id="autocomplete-list" class="autocomplete-list"></div>
          </div>
          <div class="shape-actions-row">
            <button type="button" id="btn-shape-hint" class="btn-hint">💡 Tipp (0/3)</button>
            <button type="button" id="btn-shape-giveup" class="btn-giveup">🏳️ Auflösen</button>
          </div>
          <div id="guesses-list" class="guesses-list"></div>
        `;

        const inputEl = document.getElementById('shape-input');
        const listEl = document.getElementById('autocomplete-list');
        const btnHint = document.getElementById('btn-shape-hint');
        const btnGiveUp = document.getElementById('btn-shape-giveup');

        let currentMatches = [];
        let lastSelectAt = 0;
        const availableCountries = getPoolForCategory(quiz.catId);

        function updateAutocomplete() {
          const q = normalizeText(inputEl.value);
          listEl.innerHTML = '';
          if (!q) {
            listEl.classList.remove('open');
            currentMatches = [];
            return;
          }

          const guessedSet = new Set(quiz.guesses.map((g) => g.iso));
          const scored = [];

          for (const c of availableCountries) {
            if (guessedSet.has(c.iso)) continue;
            const normName = normalizeText(c.name);
            let score = 0;
            let matchedAlias = null;

            if (normName.startsWith(q)) {
              score = 3;
            } else if (normName.includes(q)) {
              score = 2;
            } else if (c.aliases && c.aliases.length > 0) {
              for (const al of c.aliases) {
                const normAl = normalizeText(al);
                if (normAl.startsWith(q)) {
                  score = 2.5;
                  matchedAlias = al;
                  break;
                } else if (normAl.includes(q)) {
                  score = 1.5;
                  matchedAlias = al;
                  break;
                }
              }
            }

            if (score > 0) {
              scored.push({ country: c, score, matchedAlias });
            }
          }

          scored.sort((a, b) => b.score - a.score || a.country.name.localeCompare(b.country.name, 'de'));
          currentMatches = scored.slice(0, 8);

          if (currentMatches.length === 0) {
            listEl.classList.remove('open');
            return;
          }

          currentMatches.forEach((m) => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'autocomplete-item';
            item.innerHTML = `
              <span>${m.country.name}</span>
              ${m.matchedAlias ? `<span class="ac-alias">${m.matchedAlias}</span>` : ''}
            `;
            item.addEventListener('mousedown', (e) => {
              e.preventDefault();
            });
            item.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              lastSelectAt = Date.now();
              submitTextGuess(m.country);
            });
            listEl.appendChild(item);
          });
          listEl.classList.add('open');
        }

        inputEl.addEventListener('input', updateAutocomplete);
        inputEl.addEventListener('focus', () => {
          setTimeout(() => window.scrollTo(0, 0), 60);
          setTimeout(() => window.scrollTo(0, 0), 260);
        });
        inputEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && currentMatches.length > 0 && !quiz.locked) {
            e.preventDefault();
            submitTextGuess(currentMatches[0].country);
          }
        });

        btnHint.addEventListener('click', () => {
          if (quiz.locked || quiz.hintStep >= 3 || Date.now() - lastSelectAt < 350) return;
          Sound.playClick();
          quiz.hintStep++;
          btnHint.textContent = `💡 Tipp (${quiz.hintStep}/3)`;
          if (quiz.hintStep >= 3) btnHint.disabled = true;

          const row = document.getElementById('shape-hints-row');
          const chip = document.createElement('div');
          chip.className = 'hint-chip';
          if (quiz.hintStep === 1) {
            if (quiz.catId === 'map') {
              chip.textContent = `🔤 Beginnt mit „${country.name.charAt(0)}“`;
            } else {
              chip.textContent = `🌍 ${REGION_NAMES[country.region] || country.region}`;
            }
          } else if (quiz.hintStep === 2) {
            chip.textContent = `🏛️ ${country.capital}`;
          } else {
            chip.innerHTML = `<img src="${flagUrl(country.iso)}" alt="" /> Flagge`;
          }
          row.appendChild(chip);
          if (quiz.hintStep === 1) {
            showToast('Mit Tipp zählt diese Runde nicht als richtig');
          }
        });

        btnGiveUp.addEventListener('click', () => {
          if (quiz.locked || Date.now() - lastSelectAt < 350) return;
          quiz.locked = true;
          inputEl.disabled = true;
          inputEl.blur();
          listEl.classList.remove('open');
          btnHint.disabled = true;
          btnGiveUp.disabled = true;
          if (quiz.mapController) quiz.mapController.revealCorrect();
          processResult(false, `${country.name} (${country.capital})`);
        });

        function submitTextGuess(guessCountry) {
          if (quiz.locked) return;
          inputEl.value = '';
          listEl.classList.remove('open');

          const target = quiz.current;
          const isCorrect = guessCountry.iso === target.iso;
          const dist = ShapeEngine.distanceAndBearing(guessCountry.iso, target.iso);

          quiz.guesses.push({ iso: guessCountry.iso, name: guessCountry.name, isCorrect, dist });

          const usedHint = quiz.hintStep > 0;
          const gList = document.getElementById('guesses-list');
          const row = document.createElement('div');
          row.className = 'guess-row' + (isCorrect && !usedHint ? ' correct' : '');
          row.innerHTML = `
            <span>${guessCountry.name}</span>
            <span class="guess-meta">
              ${isCorrect ? (usedHint ? '💡 Mit Tipp' : '🎉 Treffer!') : `${dist.km.toLocaleString('de-DE')} km ${dist.arrow} · ${dist.pct}%`}
            </span>
          `;
          gList.prepend(row);

          if (isCorrect) {
            quiz.locked = true;
            inputEl.disabled = true;
            inputEl.blur();
            btnHint.disabled = true;
            btnGiveUp.disabled = true;
            if (quiz.mapController) quiz.mapController.revealCorrect();
            processResult(!usedHint, `${target.name} (${target.capital})`, usedHint);
          } else {
            Sound.playWrong();
            if (quiz.mapController) quiz.mapController.markWrong(guessCountry.iso);
            if (quiz.guesses.length >= 6) {
              quiz.locked = true;
              inputEl.disabled = true;
              inputEl.blur();
              btnHint.disabled = true;
              btnGiveUp.disabled = true;
              if (quiz.mapController) quiz.mapController.revealCorrect();
              processResult(false, `${target.name} (${target.capital})`);
            } else {
              inputEl.placeholder = `Land eintippen… (Versuch ${quiz.guesses.length + 1}/6)`;
            }
          }
        }
      }

      function renderSingleShape(iso, container) {
        const feature = ShapeEngine.getFeature(iso);
        if (!feature) return;
        const w = 360;
        const h = 200;
        const svg = d3.select(container).append('svg').attr('viewBox', `0 0 ${w} ${h}`);

        const projection = d3.geoMercator().fitExtent([[26, 22], [w - 26, h - 22]], feature);
        const path = d3.geoPath(projection);

        svg
          .append('path')
          .datum(feature)
          .attr('d', path)
          .attr('fill', '#38bdf8')
          .attr('fill-opacity', 0.25)
          .attr('stroke', '#38bdf8')
          .attr('stroke-width', 2.2)
          .attr('stroke-linejoin', 'round');
      }

      function renderWorldMap(targetIso, container) {
        const w = 420;
        const h = 235;
        const svg = d3.select(container).insert('svg', ':first-child').attr('viewBox', `0 0 ${w} ${h}`);
        const g = svg.append('g');

        const projection = d3.geoNaturalEarth1().fitExtent([[6, 6], [w - 6, h - 6]], { type: 'Sphere' });
        const path = d3.geoPath(projection);

        // Ozean-Hintergrund
        g.append('path')
          .datum({ type: 'Sphere' })
          .attr('d', path)
          .attr('fill', '#071120');

        const features = ShapeEngine.getAllFeatures();
        const targetFeature = ShapeEngine.getFeature(targetIso);

        const pathsByIso = new Map();
        let targetPath = null;
        features.forEach((f) => {
          const numId = String(f.id).padStart(3, '0');
          const iso = NUMERIC_TO_ISO.get(numId);
          const isTarget = f === targetFeature;
          const p = g
            .append('path')
            .datum(f)
            .attr('d', path)
            .attr('vector-effect', 'non-scaling-stroke')
            .attr('fill', isTarget ? '#38bdf8' : '#1b2638')
            .attr('stroke', isTarget ? '#bae6fd' : '#0b1220')
            .attr('stroke-width', isTarget ? 1.1 : 0.55);
          if (isTarget) targetPath = p;
          if (iso) {
            if (!pathsByIso.has(iso)) pathsByIso.set(iso, []);
            pathsByIso.get(iso).push(p);
          }
        });
        if (targetPath) targetPath.raise();

        // Zielring für winzige Länder/Inseln
        let focusTransform = d3.zoomIdentity;
        if (targetFeature) {
          const bounds = path.bounds(targetFeature);
          const dx = Math.max(1, bounds[1][0] - bounds[0][0]);
          const dy = Math.max(1, bounds[1][1] - bounds[0][1]);
          const cx = (bounds[0][0] + bounds[1][0]) / 2;
          const cy = (bounds[0][1] + bounds[1][1]) / 2;

          const scale = Math.max(1.4, Math.min(8, 0.28 / Math.max(dx / w, dy / h)));
          if (dx < 10 && dy < 10) {
            g.append('circle')
              .attr('cx', cx)
              .attr('cy', cy)
              .attr('r', Math.max(2.2, 11 / scale))
              .attr('class', 'target-pulse');
          }

          focusTransform = d3.zoomIdentity.translate(w / 2 - scale * cx, h / 2 - scale * cy).scale(scale);
        }

        const zoom = d3
          .zoom()
          .scaleExtent([1, 14])
          .translateExtent([[0, 0], [w, h]])
          .on('zoom', (event) => {
            g.attr('transform', event.transform);
          });

        svg.call(zoom);
        svg.call(zoom.transform, focusTransform);

        document.getElementById('map-zoom-in').addEventListener('click', () => {
          svg.transition().duration(200).call(zoom.scaleBy, 1.5);
        });
        document.getElementById('map-zoom-out').addEventListener('click', () => {
          svg.transition().duration(200).call(zoom.scaleBy, 0.67);
        });
        document.getElementById('map-focus').addEventListener('click', () => {
          svg.transition().duration(300).call(zoom.transform, focusTransform);
        });
        document.getElementById('map-world').addEventListener('click', () => {
          svg.transition().duration(300).call(zoom.transform, d3.zoomIdentity);
        });

        return {
          markWrong(iso) {
            const list = pathsByIso.get(iso);
            if (list) list.forEach((p) => p.attr('fill', '#ef4444'));
          },
          revealCorrect() {
            const list = pathsByIso.get(targetIso);
            if (list) list.forEach((p) => p.attr('fill', '#10b981').attr('stroke', '#a7f3d0'));
          }
        };
      }

      /* ----------------------------------------------------------------------
         11C. ERGEBNISVERARBEITUNG (STREAK, FEHLERLISTE, SOUND, KONFETTI)
         ---------------------------------------------------------------------- */
      function processResult(isCorrect, revealText, usedHint = false) {
        const cs = curCatState();
        const iso = quiz.current.iso;
        quiz.results.push(isCorrect);

        if (isCorrect) {
          quiz.score++;
          quiz.streak++;
          if (!cs.mastered) cs.mastered = {};
          cs.mastered[iso] = true;
          if (quiz.streak > (cs.bestStreak || 0)) {
            cs.bestStreak = quiz.streak;
          }

          // Fehler-Training: 2× richtig zum Meistern
          let extraMsg = '';
          if (quiz.mode === 'mistakes') {
            const prevHits = cs.mistakes[iso] || 0;
            if (prevHits + 1 >= 2) {
              delete cs.mistakes[iso];
              extraMsg = ' · Gemeistert! ✓';
            } else {
              cs.mistakes[iso] = prevHits + 1;
              extraMsg = ' · 1/2 richtig';
            }
          }

          // Sound & Animation (Variante 1: fester Ton + Akkord bei 5er & 10er Streak)
          if (quiz.streak > 0 && quiz.streak % 10 === 0) {
            Sound.playMilestone();
            Confetti.burst(55);
            showFloatPop(`🔥 ${quiz.streak}er Streak!`, true);
          } else if (quiz.streak === 5) {
            Sound.playMilestone();
            showFloatPop('🔥 5er Streak!', true);
          } else {
            Sound.playCorrect();
            showFloatPop('+1');
          }

          elFeedbackBar.className = 'feedback-bar show ok';
          elFeedbackBar.textContent = usedHint
            ? `💡 Mit Tipp gelöst (zählt nicht): ${revealText}`
            : `✕ Lösung: ${revealText}`;
          elQuizStreakBadge.textContent = `${quiz.streak} 🔥`;
          if (quiz.mode === 'endless') {
            markEndlessSeen(cs, iso);
          }
          saveState();

          nextTimer = setTimeout(() => renderQuestion(), 900);
        } else {
          quiz.streak = 0;
          // Automatisch in Fehlerliste eintragen (bzw. zurück auf 0/2)
          cs.mistakes[iso] = 0;
          if (cs.mastered) delete cs.mastered[iso];
          if (quiz.mode === 'endless') {
            unmarkEndlessSeen(cs, iso);
            requeueEndlessCountryRandomly(quiz.current);
          }
          saveState();

          Sound.playWrong();
          elFeedbackBar.className = 'feedback-bar show err';
          elFeedbackBar.textContent = `✕ Lösung: ${revealText}`;
          elQuizStreakBadge.textContent = `0 🔥`;
          elTapHint.textContent = 'Tippe hier zum Weitermachen';

          nextTimer = setTimeout(() => renderQuestion(), 2200);
        }
      }

      /* ----------------------------------------------------------------------
         11D. ABSCHLUSS & SUMMARY
         ---------------------------------------------------------------------- */
      function finishQuiz() {
        const cs = curCatState();
        const emojiEl = document.getElementById('summary-emoji');
        const titleEl = document.getElementById('summary-title');
        const subEl = document.getElementById('summary-sub');
        const gridEl = document.getElementById('daily-result-grid');
        const copyBtn = document.getElementById('btn-copy-daily');
        const retryBtn = document.getElementById('btn-summary-retry');

        gridEl.style.display = 'none';
        copyBtn.style.display = 'none';
        retryBtn.style.display = 'block';

        if (quiz.mode === 'daily') {
          const today = todayKey();
          const yest = yesterdayKey();
          if (cs.lastDailyDate === yest) {
            cs.dailyStreak = (cs.dailyStreak || 0) + 1;
          } else if (cs.lastDailyDate !== today) {
            cs.dailyStreak = 1;
          }
          cs.lastDailyDate = today;
          cs.dailyResults[today] = { score: quiz.score, results: quiz.results.slice() };
          saveState();

          Sound.playMilestone();
          Confetti.burst(70);
          showDailySummary(quiz.score, quiz.results);
          return;
        }

        if (quiz.mode === 'level') {
          const lvl = quiz.level;
          const passed = quiz.score >= 8;
          const prevBest = cs.levelBests[lvl] || 0;
          if (quiz.score > prevBest) cs.levelBests[lvl] = quiz.score;
          if (passed && lvl >= (cs.unlockedLevel || 1) && lvl < 10) {
            cs.unlockedLevel = lvl + 1;
          }
          saveState();

          if (passed) {
            Sound.playMilestone();
            Confetti.burst(65);
            emojiEl.textContent = '🏆';
            titleEl.textContent = `Stufe ${lvl} bestanden!`;
            subEl.textContent = `${quiz.score} von ${quiz.total} richtig.${lvl < 10 ? ` Stufe ${lvl + 1} ist jetzt freigeschaltet!` : ' Du hast den gesamten Pfad gemeistert!'}`;
          } else {
            Sound.playWrong();
            emojiEl.textContent = '💪';
            titleEl.textContent = `Stufe ${lvl} knapp verpasst`;
            subEl.textContent = `${quiz.score} von ${quiz.total} richtig. Ab 8/10 schaltest du die nächste Stufe frei.`;
          }
        } else if (quiz.mode === 'mistakes') {
          Sound.playMilestone();
          Confetti.burst(65);
          emojiEl.textContent = '🎯';
          titleEl.textContent = 'Fehlerliste geleert!';
          subEl.textContent = 'Stark! Du hast alle offenen Länder zweimal richtig gemeistert.';
          retryBtn.style.display = 'none';
        }

        showScreen('summary');
      }

      function showDailySummary(score, results) {
        const catMeta = CATEGORIES.find((c) => c.id === curCat());
        const cs = curCatState();

        document.getElementById('summary-emoji').textContent = score >= 16 ? '🏆' : score >= 10 ? '🌟' : '📅';
        document.getElementById('summary-title').textContent = `Tages-Challenge: ${score} / 20`;
        document.getElementById('summary-sub').textContent = `${catMeta.name} · Tages-Streak: ${cs.dailyStreak || 1} 🔥`;

        const gridEl = document.getElementById('daily-result-grid');
        gridEl.innerHTML = '';
        results.forEach((ok) => {
          const cell = document.createElement('div');
          cell.className = 'daily-cell ' + (ok ? 'ok' : 'err');
          gridEl.appendChild(cell);
        });
        gridEl.style.display = 'grid';

        const copyBtn = document.getElementById('btn-copy-daily');
        copyBtn.style.display = 'block';
        copyBtn.onclick = () => {
          const row1 = results.slice(0, 10).map((r) => (r ? '🟩' : '🟥')).join('');
          const row2 = results.slice(10, 20).map((r) => (r ? '🟩' : '🟥')).join('');
          const shareText = `GeoMasterz by Chris (${catMeta.name}) – ${todayKey()}\nErgebnis: ${score}/20 (Streak: ${cs.dailyStreak || 1}🔥)\n${row1}\n${row2}`;
          const copied = copyTextToClipboard(shareText);
          showToast(copied ? 'Ergebnis in Zwischenablage kopiert!' : 'Kopieren nicht unterstützt');
        };

        document.getElementById('btn-summary-retry').style.display = 'none';
        showScreen('summary');
      }

      /* ======================================================================
         12. EINSTELLUNGEN-MODAL & EVENT-LISTENER
         ====================================================================== */
      function bindSegmented(containerId, currentVal, onChange) {
        const container = document.getElementById(containerId);
        container.querySelectorAll('.seg-btn').forEach((btn) => {
          btn.classList.toggle('active', String(btn.dataset.val) === String(currentVal));
          btn.onclick = () => {
            Sound.playClick();
            onChange(btn.dataset.val);
            saveState();
            renderSettingsModal();
            renderHome();
          };
        });
      }

      function renderSettingsModal() {
        const isText = isTextInputMode();
        document.getElementById('setting-direction-block').style.display = isText ? 'none' : 'flex';
        document.getElementById('setting-options-block').style.display = isText ? 'none' : 'flex';
        document.getElementById('setting-confusion-block').style.display = isText ? 'none' : 'flex';

        if (!isText) {
          const segDir = document.getElementById('seg-direction').querySelectorAll('.seg-btn');
          if (curCat() === 'flags') {
            segDir[0].textContent = 'Land → Flagge';
            segDir[1].textContent = 'Flagge → Land';
            document.getElementById('confusion-desc').textContent = 'Ähnliche Flaggen bevorzugt mischen';
          } else {
            segDir[0].textContent = 'Land → Stadt';
            segDir[1].textContent = 'Stadt → Land';
            document.getElementById('confusion-desc').textContent = 'Hauptstädte derselben Region mischen';
          }
        }

        bindSegmented('seg-direction', state.settings.direction, (v) => {
          state.settings.direction = v;
        });
        bindSegmented('seg-options', state.settings.optionsCount, (v) => {
          state.settings.optionsCount = Number(v);
        });
        bindSegmented('seg-difficulty', state.settings.difficulty, (v) => {
          state.settings.difficulty = v;
        });

        const toggleBtn = document.getElementById('toggle-confusion');
        toggleBtn.classList.toggle('on', Boolean(state.settings.confusion));
      }

      // Navigation Tabs
      document.querySelectorAll('.nav-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
          Sound.playClick();
          showScreen(btn.dataset.tab);
        });
      });

      document.getElementById('btn-quick-cat').addEventListener('click', () => {
        Sound.playClick();
        showScreen('categories');
      });

      document.getElementById('btn-mute').addEventListener('click', () => {
        Sound.toggleMute();
        renderHome();
      });

      document.getElementById('btn-settings').addEventListener('click', () => {
        Sound.playClick();
        renderSettingsModal();
        elSettingsModal.classList.add('open');
      });

      document.getElementById('btn-close-settings').addEventListener('click', () => {
        Sound.playClick();
        elSettingsModal.classList.remove('open');
      });

      document.getElementById('btn-settings-done').addEventListener('click', () => {
        Sound.playClick();
        elSettingsModal.classList.remove('open');
      });

      elSettingsModal.addEventListener('click', (e) => {
        if (e.target === elSettingsModal) elSettingsModal.classList.remove('open');
      });

      document.getElementById('toggle-confusion').addEventListener('click', () => {
        Sound.playClick();
        state.settings.confusion = !state.settings.confusion;
        saveState();
        renderSettingsModal();
      });

      // Lobby Start-Buttons
      document.getElementById('btn-play-endless').addEventListener('click', () => {
        Sound.playClick();
        startQuiz('endless');
      });

      document.getElementById('btn-play-daily').addEventListener('click', () => {
        Sound.playClick();
        startQuiz('daily');
      });

      document.getElementById('btn-play-mistakes').addEventListener('click', () => {
        Sound.playClick();
        startQuiz('mistakes');
      });

      // Quiz & Summary Zurück / Weiter
      document.getElementById('btn-quiz-back').addEventListener('click', () => {
        clearTimeout(nextTimer);
        Sound.playClick();
        showScreen('home');
      });

      document.getElementById('btn-summary-back').addEventListener('click', () => {
        Sound.playClick();
        showScreen('home');
      });

      document.getElementById('btn-summary-home').addEventListener('click', () => {
        Sound.playClick();
        showScreen('home');
      });

      document.getElementById('btn-summary-retry').addEventListener('click', () => {
        Sound.playClick();
        if (quiz && quiz.mode === 'level') {
          startQuiz('level', { level: quiz.level });
        } else {
          startQuiz('endless');
        }
      });

      // Bei Fehler sofort weiter durch Tippen auf Feedback/Hinweis
      elFeedbackBar.addEventListener('click', () => {
        if (quiz && quiz.locked) {
          clearTimeout(nextTimer);
          renderQuestion();
        }
      });
      elTapHint.addEventListener('click', () => {
        if (quiz && quiz.locked) {
          clearTimeout(nextTimer);
          renderQuestion();
        }
      });

      /* ======================================================================
         13. IOS-TASTATUR-HANDLING (VISUAL VIEWPORT) & INITIALISIERUNG
         ====================================================================== */
      function syncVisualViewport() {
        const vv = window.visualViewport;
        if (!vv) return;
        document.documentElement.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
        const isKbOpen = vv.height < window.innerHeight * 0.8;
        document.body.classList.toggle('kb-open', isKbOpen);
        if (vv.offsetTop > 0 || window.scrollY > 0) {
          window.scrollTo(0, 0);
        }
      }

      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', syncVisualViewport);
        window.visualViewport.addEventListener('scroll', syncVisualViewport);
        syncVisualViewport();
      }

      /* ======================================================================
         14. WAS-IST-NEU-POPUP (CHANGELOG)
         ====================================================================== */
      const elChangelogModal = document.getElementById('changelog-modal');

      function renderChangelog() {
        const badge = document.getElementById('cl-version-badge');
        const title = document.getElementById('cl-title');
        const sub = document.getElementById('cl-subtitle');
        const list = document.getElementById('cl-list');
        const verLbl = document.getElementById('settings-version-label');

        if (verLbl) verLbl.textContent = APP_RELEASE.version;
        if (badge) badge.textContent = `v${APP_RELEASE.version}`;
        if (title) title.textContent = APP_RELEASE.title;
        if (sub) sub.textContent = APP_RELEASE.subtitle;
        if (list) {
          list.innerHTML = APP_RELEASE.items
            .map(
              (it) => `
                <li class="cl-item">
                  <span class="cl-item-emoji">${it.emoji}</span>
                  <div class="cl-item-body">
                    <div class="cl-item-title">${it.title}</div>
                    <div class="cl-item-desc">${it.desc}</div>
                  </div>
                </li>
              `
            )
            .join('');
        }
      }

      function openChangelog() {
        renderChangelog();
        if (elChangelogModal) elChangelogModal.classList.add('open');
      }

      function closeChangelog() {
        if (elChangelogModal) elChangelogModal.classList.remove('open');
        try {
          localStorage.setItem(SEEN_VERSION_KEY, APP_RELEASE.version);
        } catch {}
      }

      document.getElementById('btn-close-changelog')?.addEventListener('click', () => {
        Sound.playClick();
        closeChangelog();
      });
      document.getElementById('btn-changelog-ok')?.addEventListener('click', () => {
        Sound.playClick();
        closeChangelog();
      });
      elChangelogModal?.addEventListener('click', (e) => {
        if (e.target === elChangelogModal) closeChangelog();
      });
      document.getElementById('btn-open-changelog')?.addEventListener('click', () => {
        Sound.playClick();
        elSettingsModal.classList.remove('open');
        openChangelog();
      });

      function initChangelog() {
        renderChangelog();
        let lastSeen = null;
        try {
          lastSeen = localStorage.getItem(SEEN_VERSION_KEY);
        } catch {}
        if (lastSeen !== APP_RELEASE.version) {
          setTimeout(() => openChangelog(), 350);
        }
      }



      window.addEventListener('load', () => {
        initPwaIconAndManifest();
        if (isTextInputMode()) {
          ShapeEngine.load().then(() => renderHome()).catch(() => {});
        }
        renderHome();
        initChangelog();
        if (typeof CloudSync !== 'undefined') {
          CloudSync.init({
            getState: () => state,
            applyState: (newState) => {
              state = newState;
              saveState(true);
              renderSettingsModal();
              if (screens.home?.classList.contains('active')) renderHome();
              if (screens.categories?.classList.contains('active')) renderCategories();
              if (screens.levels?.classList.contains('active')) renderLevels();
              if (screens.atlas?.classList.contains('active') && typeof Atlas !== 'undefined') {
                Atlas.open(state, saveState, showToast);
              }
            },
            defaultCatState,
            showToast,
            onOpen: () => elSettingsModal.classList.remove('open')
          });
        }
      });
})();