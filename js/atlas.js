/* ======================================================================
   ATLAS-MODUL: INTERAKTIVER 3D-WISSENS-ATLAS & FORTSCHRITTS-COCKPIT
   ====================================================================== */
const Atlas = (() => {
  const graticule = d3.geoGraticule10();
  const SPHERE = { type: 'Sphere' };
  const VIEW_MODES = ['progress', 'earth', 'colorful'];
  const VIEW_LABELS = {
    progress: '📊 Fortschritt',
    earth: '🌍 Erde',
    colorful: '🎨 Bunt'
  };

  const CONTINENT_CENTER = {
    EU: [15, 51, 2.05],
    AS: [95, 32, 1.45],
    AF: [20, 4, 1.55],
    NA: [-95, 36, 1.5],
    SA: [-60, -18, 1.7],
    OC: [140, -20, 1.8]
  };

  const CONTINENT_ORDER = ['EU', 'AS', 'AF', 'NA', 'SA', 'OC'];

  const PROGRESS_COLORS = {
    mistake: '#ef4444', // Rot: Fehler offen
    step1: '#f97316',   // Orange: 1/4
    step2: '#eab308',   // Gelb: 2/4
    step3: '#84cc16',   // Hellgrün: 3/4
    done: '#10b981'     // Smaragdgrün: 4/4 (oder in Einzelkategorie gemeistert)
  };

  let appState = null;
  let saveFn = null;
  let toastFn = null;

  let activeFilter = 'all'; // 'all' | 'flags' | 'capitals' | 'shapes' | 'map'
  let viewMode = localStorage.getItem('gm_atlas_view') || 'progress';
  if (!VIEW_MODES.includes(viewMode)) viewMode = 'progress';

  let selectedIso = null;
  let globeCtrl = null;
  let initialized = false;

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

  // Welche Kategorien sind für dieses Land spielbar? (Mikrostaaten ohne Polygon: 2 statt 4)
  function getRelevantCats(iso) {
    return ShapeEngine.hasIso(iso)
      ? ['flags', 'capitals', 'shapes', 'map']
      : ['flags', 'capitals'];
  }

  // Status eines Landes für den aktuellen Filter ermitteln
  function getCountryStatus(iso) {
    if (!appState) return { bucket: 'none', masteredCount: 0, totalCats: 4, hasMistake: false };

    if (activeFilter === 'all') {
      const cats = getRelevantCats(iso);
      let masteredCount = 0;
      let hasMistake = false;
      for (const cId of cats) {
        const cs = appState.categories[cId];
        if (!cs) continue;
        if (cs.mastered && cs.mastered[iso]) {
          masteredCount++;
        } else if (cs.mistakes && cs.mistakes[iso] !== undefined) {
          hasMistake = true;
        }
      }
      const totalCats = cats.length;
      if (masteredCount >= totalCats) {
        return { bucket: 'done', masteredCount, totalCats, hasMistake: false };
      }
      if (masteredCount === 0) {
        return {
          bucket: hasMistake ? 'mistake' : 'none',
          masteredCount: 0,
          totalCats,
          hasMistake
        };
      }
      const ratio = masteredCount / totalCats;
      let bucket = 'step1';
      if (ratio >= 0.75) bucket = 'step3';
      else if (ratio >= 0.5) bucket = 'step2';
      return { bucket, masteredCount, totalCats, hasMistake };
    } else {
      const cs = appState.categories[activeFilter];
      const isMastered = Boolean(cs && cs.mastered && cs.mastered[iso]);
      const isMistake = Boolean(cs && cs.mistakes && cs.mistakes[iso] !== undefined);
      if (isMastered) return { bucket: 'done', masteredCount: 1, totalCats: 1, hasMistake: false };
      if (isMistake) return { bucket: 'mistake', masteredCount: 0, totalCats: 1, hasMistake: true };
      return { bucket: 'none', masteredCount: 0, totalCats: 1, hasMistake: false };
    }
  }

  // Baut 5 schnelle FeatureCollections (1 Draw-Call pro Farbstufe → 60 FPS!)
  function buildProgressBuckets() {
    const buckets = {
      mistake: [],
      step1: [],
      step2: [],
      step3: [],
      done: []
    };
    for (const c of COUNTRIES) {
      const feat = ShapeEngine.getFeature(c.iso);
      if (!feat) continue;
      const st = getCountryStatus(c.iso);
      if (buckets[st.bucket]) {
        buckets[st.bucket].push(feat);
      }
    }
    const out = {};
    for (const [k, list] of Object.entries(buckets)) {
      out[k] = { type: 'FeatureCollection', features: list };
    }
    return out;
  }

  /* --------------------------------------------------------------------
     UI-RENDERING: FILTER, LEGENDE, STECKBRIEF, KONTINENTE
     -------------------------------------------------------------------- */
  function renderFilters() {
    const wrap = document.getElementById('atlas-filters');
    if (!wrap) return;
    const pills = [
      { id: 'all', label: '🌟 Gesamt' },
      { id: 'flags', label: '🏁 Flaggen' },
      { id: 'capitals', label: '🏛️ Städte' },
      { id: 'shapes', label: '🗺️ Umrisse' },
      { id: 'map', label: '🌍 Karte' }
    ];
    wrap.innerHTML = '';
    pills.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'atlas-pill' + (activeFilter === p.id ? ' active' : '');
      btn.textContent = p.label;
      btn.addEventListener('click', () => {
        if (typeof Sound !== 'undefined') Sound.playClick();
        activeFilter = p.id;
        renderFilters();
        renderLegend();
        renderContinents();
        if (selectedIso) renderDetailCard(selectedIso);
        if (globeCtrl) globeCtrl.refreshProgress();
      });
      wrap.appendChild(btn);
    });
  }

  function renderLegend() {
    const el = document.getElementById('atlas-legend');
    if (!el) return;
    if (viewMode !== 'progress') {
      el.innerHTML = `<span class="atlas-legend-hint">💡 Tippe ein beliebiges Land auf dem Globus an</span>`;
      return;
    }
    if (activeFilter === 'all') {
      el.innerHTML = `
        <span class="leg-item"><i style="background:#ef4444"></i>Fehler</span>
        <span class="leg-item"><i style="background:#f97316"></i>1/4</span>
        <span class="leg-item"><i style="background:#eab308"></i>2/4</span>
        <span class="leg-item"><i style="background:#84cc16"></i>3/4</span>
        <span class="leg-item"><i style="background:#10b981"></i>4/4 Fertig</span>
      `;
    } else {
      el.innerHTML = `
        <span class="leg-item"><i style="background:#10b981"></i>Gemeistert</span>
        <span class="leg-item"><i style="background:#ef4444"></i>Fehlerliste</span>
        <span class="leg-item"><i style="background:#1c2a3f;border:1px solid #475569"></i>Noch offen</span>
      `;
    }
  }

  function renderDetailCard(iso) {
    const card = document.getElementById('atlas-detail-card');
    if (!card) return;
    if (!iso || !COUNTRY_MAP.has(iso)) {
      card.innerHTML = `
        <div class="atlas-detail-empty">
          👆 Tippe ein Land auf dem 3D-Globus an oder nutze die Suche oben, um den Steckbrief zu öffnen.
        </div>
      `;
      return;
    }

    const c = COUNTRY_MAP.get(iso);
    const hasPoly = ShapeEngine.hasIso(iso);
    const catDefs = [
      { id: 'flags', emoji: '🏁', label: 'Flagge', available: true },
      { id: 'capitals', emoji: '🏛️', label: 'Hauptstadt', available: true },
      { id: 'shapes', emoji: '🗺️', label: 'Umriss', available: hasPoly },
      { id: 'map', emoji: '🌍', label: 'Globus', available: hasPoly }
    ];

    const chipsHtml = catDefs
      .map((cd) => {
        if (!cd.available) {
          return `<span class="atlas-cat-chip na">${cd.emoji} –</span>`;
        }
        const cs = appState.categories[cd.id];
        const ok = Boolean(cs && cs.mastered && cs.mastered[iso]);
        const err = Boolean(cs && cs.mistakes && cs.mistakes[iso] !== undefined);
        const cls = ok ? 'ok' : err ? 'err' : 'open';
        const sym = ok ? '✓' : err ? '✕' : '○';
        return `<span class="atlas-cat-chip ${cls}">${cd.emoji} ${cd.label} ${sym}</span>`;
      })
      .join('');

    // Prüfen, ob das Land in der gewählten Kategorie (oder überhaupt) auf der Fehlerliste steht
    const targetCats = activeFilter === 'all' ? getRelevantCats(iso) : [activeFilter];
    const isMarkedMistake = targetCats.every(
      (cId) => appState.categories[cId]?.mistakes?.[iso] !== undefined
    );

    card.innerHTML = `
      <div class="atlas-detail-top">
        <img class="atlas-detail-flag" src="${flagUrl(c.iso)}" alt="Flagge ${c.name}" />
        <div class="atlas-detail-head">
          <div class="atlas-detail-name">${c.name}</div>
          <div class="atlas-detail-meta">${REGION_NAMES[c.region] || c.region} · Stufe ${c.tier}</div>
          <div class="atlas-detail-cap">🏛️ Hauptstadt: <strong>${c.capital}</strong></div>
        </div>
      </div>
      <div class="atlas-cat-row">${chipsHtml}</div>
      <button type="button" id="atlas-btn-mark" class="atlas-mark-btn ${isMarkedMistake ? 'marked' : ''}">
        ${isMarkedMistake ? '✓ Auf Fehlerliste gemerkt (entfernen)' : '🎯 Auf Fehlerliste zum Üben merken'}
      </button>
    `;

    const markBtn = document.getElementById('atlas-btn-mark');
    if (markBtn) {
      markBtn.addEventListener('click', () => {
        if (typeof Sound !== 'undefined') Sound.playClick();
        targetCats.forEach((cId) => {
          const cs = appState.categories[cId];
          if (!cs) return;
          if (!cs.mistakes) cs.mistakes = {};
          if (!cs.mastered) cs.mastered = {};
          if (isMarkedMistake) {
            delete cs.mistakes[iso];
          } else {
            cs.mistakes[iso] = 0;
            delete cs.mastered[iso];
          }
        });
        if (saveFn) saveFn();
        if (toastFn) {
          toastFn(
            isMarkedMistake
              ? `${c.name} von der Fehlerliste entfernt`
              : `${c.name} auf Fehlerliste gemerkt!`
          );
        }
        renderDetailCard(iso);
        renderContinents();
        if (globeCtrl) globeCtrl.refreshProgress();
      });
    }
  }

  function renderContinents() {
    const listEl = document.getElementById('atlas-continents');
    if (!listEl) return;

    let totalDone = 0;
    let totalCount = 0;
    const rowsHtml = [];

    for (const reg of CONTINENT_ORDER) {
      const regCountries = COUNTRIES.filter((c) => {
        if (c.region !== reg) return false;
        if (activeFilter === 'shapes' || activeFilter === 'map') {
          return ShapeEngine.hasIso(c.iso);
        }
        return true;
      });
      let done = 0;
      for (const c of regCountries) {
        if (getCountryStatus(c.iso).bucket === 'done') done++;
      }
      totalDone += done;
      totalCount += regCountries.length;
      const pct = regCountries.length > 0 ? Math.round((done / regCountries.length) * 100) : 0;

      rowsHtml.push(`
        <button type="button" class="atlas-cont-row" data-reg="${reg}">
          <div class="atlas-cont-head">
            <span class="atlas-cont-name">${REGION_NAMES[reg]}</span>
            <span class="atlas-cont-stat">${done} / ${regCountries.length} (${pct}%)</span>
          </div>
          <div class="atlas-cont-track">
            <div class="atlas-cont-fill" style="width:${pct}%"></div>
          </div>
        </button>
      `);
    }

    const totalPct = totalCount > 0 ? Math.round((totalDone / totalCount) * 100) : 0;
    const headerEl = document.getElementById('atlas-total-badge');
    if (headerEl) {
      headerEl.textContent = `${totalDone} / ${totalCount} (${totalPct}%)`;
    }

    listEl.innerHTML = rowsHtml.join('');
    listEl.querySelectorAll('.atlas-cont-row').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (typeof Sound !== 'undefined') Sound.playClick();
        const cfg = CONTINENT_CENTER[btn.dataset.reg];
        if (cfg && globeCtrl) {
          globeCtrl.focusCoord(cfg[0], cfg[1], cfg[2]);
        }
      });
    });
  }

  /* --------------------------------------------------------------------
     SCHNELLSUCHE (FÜR MINI-INSELN & SCHNELLES NACHSCHLAGEN)
     -------------------------------------------------------------------- */
  function setupSearch() {
    const inputEl = document.getElementById('atlas-search-input');
    const acEl = document.getElementById('atlas-search-ac');
    if (!inputEl || !acEl) return;

    let matches = [];

    function updateAc() {
      const q = normalizeText(inputEl.value);
      acEl.innerHTML = '';
      if (!q) {
        acEl.classList.remove('open');
        matches = [];
        return;
      }

      const scored = [];
      for (const c of COUNTRIES) {
        const nn = normalizeText(c.name);
        const nc = normalizeText(c.capital);
        let score = 0;
        let sub = c.capital;

        if (nn.startsWith(q)) score = 4;
        else if (nn.includes(q)) score = 2.5;
        else if (nc.startsWith(q)) {
          score = 2;
          sub = `Hauptstadt: ${c.capital}`;
        } else if (c.aliases) {
          for (const al of c.aliases) {
            const na = normalizeText(al);
            if (na.startsWith(q)) {
              score = 3;
              sub = al;
              break;
            } else if (na.includes(q)) {
              score = 1.5;
              sub = al;
              break;
            }
          }
        }
        if (score > 0) scored.push({ country: c, score, sub });
      }

      scored.sort((a, b) => b.score - a.score || a.country.name.localeCompare(b.country.name, 'de'));
      matches = scored.slice(0, 7);

      if (matches.length === 0) {
        acEl.classList.remove('open');
        return;
      }

      matches.forEach((m) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'autocomplete-item';
        btn.innerHTML = `<span>${m.country.name}</span><span class="ac-alias">${m.sub}</span>`;
        btn.addEventListener('mousedown', (e) => e.preventDefault());
        btn.addEventListener('click', () => {
          selectCountry(m.country.iso, true);
          inputEl.value = '';
          inputEl.blur();
          acEl.classList.remove('open');
        });
        acEl.appendChild(btn);
      });
      acEl.classList.add('open');
    }

    inputEl.addEventListener('input', updateAc);
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && matches.length > 0) {
        e.preventDefault();
        selectCountry(matches[0].country.iso, true);
        inputEl.value = '';
        inputEl.blur();
        acEl.classList.remove('open');
      }
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.atlas-search-wrap')) {
        acEl.classList.remove('open');
      }
    });
  }

  function selectCountry(iso, shouldFocus = false) {
    selectedIso = iso;
    renderDetailCard(iso);
    if (globeCtrl) {
      globeCtrl.setSelected(iso, shouldFocus);
    }
  }

  /* --------------------------------------------------------------------
     INTERAKTIVER 3D-ATLAS-GLOBUS (60 FPS + SMART LOD + LAND-ANTIPPEN)
     -------------------------------------------------------------------- */
  function mountGlobe() {
    const container = document.getElementById('atlas-globe-box');
    if (!container) return null;
    container.innerHTML = `
      <button type="button" class="globe-theme-btn" id="atlas-view-btn">${VIEW_LABELS[viewMode]}</button>
      <div class="map-controls">
        <button type="button" class="map-ctrl-btn" id="atlas-zoom-in" aria-label="Hineinzoomen">+</button>
        <button type="button" class="map-ctrl-btn" id="atlas-zoom-out" aria-label="Herauszoomen">−</button>
        <button type="button" class="map-ctrl-btn" id="atlas-world" aria-label="Ganze Welt">🌍</button>
      </div>
    `;

    const canvas = document.createElement('canvas');
    canvas.className = 'globe-canvas';
    container.insertBefore(canvas, container.firstChild);
    const ctx = canvas.getContext('2d', { alpha: true });

    const lowLand = ShapeEngine.getLowResLand();
    const lowBorders = ShapeEngine.getLowResBorders();
    const highLand = ShapeEngine.getHighResLand();
    const highBorders = ShapeEngine.getHighResBorders();
    const lowRegions = ShapeEngine.getLowResRegions();
    const highRegions = ShapeEngine.getHighResRegions();

    let progressBuckets = buildProgressBuckets();

    let width = container.clientWidth || 420;
    let height = container.clientHeight || 275;
    let baseScale = Math.min(width, height) * 0.44;
    const MAX_ZOOM_MULT = 14;

    let currentRot = [-15, -35]; // Start-Blick auf Europa & Afrika
    let currentScale = baseScale * 1.15;

    let cachedGradR = -1;
    let cachedGradMode = null;
    let cachedGlow = null;
    let cachedOcean = null;

    let animId = null;
    let inertiaId = null;
    const pointers = new Map();

    const projection = d3
      .geoOrthographic()
      .clipAngle(90)
      .precision(0.6)
      .translate([width / 2, height / 2])
      .scale(currentScale)
      .rotate([currentRot[0], currentRot[1], 0]);

    const path = d3.geoPath(projection, ctx);

    function ensureGradients(cx, cy, r) {
      if (Math.abs(r - cachedGradR) < 0.5 && cachedGradMode === viewMode && cachedGlow && cachedOcean) {
        return;
      }
      cachedGradR = r;
      cachedGradMode = viewMode;

      if (viewMode === 'earth') {
        cachedGlow = ctx.createRadialGradient(cx, cy, r * 0.88, cx, cy, r * 1.16);
        cachedGlow.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
        cachedGlow.addColorStop(0.55, 'rgba(37, 99, 235, 0.14)');
        cachedGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        cachedOcean = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.32, r * 0.1, cx, cy, r);
        cachedOcean.addColorStop(0, '#2563eb');
        cachedOcean.addColorStop(0.6, '#1d4ed8');
        cachedOcean.addColorStop(1, '#0c2352');
      } else if (viewMode === 'colorful') {
        cachedGlow = ctx.createRadialGradient(cx, cy, r * 0.88, cx, cy, r * 1.16);
        cachedGlow.addColorStop(0, 'rgba(56, 189, 248, 0.3)');
        cachedGlow.addColorStop(0.55, 'rgba(14, 165, 233, 0.12)');
        cachedGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        cachedOcean = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.32, r * 0.1, cx, cy, r);
        cachedOcean.addColorStop(0, '#0ea5e9');
        cachedOcean.addColorStop(0.6, '#0284c7');
        cachedOcean.addColorStop(1, '#082f49');
      } else {
        cachedGlow = ctx.createRadialGradient(cx, cy, r * 0.88, cx, cy, r * 1.16);
        cachedGlow.addColorStop(0, 'rgba(16, 185, 129, 0.22)');
        cachedGlow.addColorStop(0.55, 'rgba(56, 189, 248, 0.08)');
        cachedGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        cachedOcean = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.32, r * 0.1, cx, cy, r);
        cachedOcean.addColorStop(0, '#0f2744');
        cachedOcean.addColorStop(0.6, '#08162b');
        cachedOcean.addColorStop(1, '#030812');
      }
    }

    function draw() {
      if (!canvas.isConnected) return;
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;
      const r = currentScale;
      ensureGradients(cx, cy, r);

      const isMoving = pointers.size > 0 || animId !== null || inertiaId !== null;
      const useHighRes = !isMoving || currentScale >= baseScale * 2.5;
      const landMesh = useHighRes ? highLand : lowLand;
      const borderMesh = useHighRes ? highBorders : lowBorders;
      const regionMeshes = useHighRes ? highRegions : lowRegions;

      // 1. Atmosphären-Glow
      ctx.fillStyle = cachedGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.16, 0, Math.PI * 2);
      ctx.fill();

      // 2. Ozean
      ctx.beginPath();
      path(SPHERE);
      ctx.fillStyle = cachedOcean;
      ctx.fill();

      // 3. Gradnetz
      ctx.beginPath();
      path(graticule);
      ctx.strokeStyle = viewMode === 'progress' ? 'rgba(148, 163, 184, 0.07)' : 'rgba(255, 255, 255, 0.11)';
      ctx.lineWidth = 0.6;
      ctx.stroke();

      // 4. Grund-Landmassen
      if (viewMode === 'colorful' && regionMeshes) {
        const regColors = {
          EU: '#6366f1', AF: '#ea580c', AS: '#10b981',
          NA: '#ec4899', SA: '#84cc16', OC: '#a855f7', OTHER: '#cbd5e1'
        };
        for (const [reg, color] of Object.entries(regColors)) {
          const fc = regionMeshes[reg];
          if (!fc || fc.features.length === 0) continue;
          ctx.beginPath();
          path(fc);
          ctx.fillStyle = color;
          ctx.fill();
        }
      } else if (landMesh) {
        ctx.beginPath();
        path(landMesh);
        ctx.fillStyle = viewMode === 'earth' ? '#2f855a' : '#1c2a3f';
        ctx.fill();
      }

      // 5. Fortschritts-Farbstufen (nur im Fortschritts-Modus, 1 Draw-Call pro Stufe!)
      if (viewMode === 'progress' && progressBuckets) {
        for (const [bucket, color] of Object.entries(PROGRESS_COLORS)) {
          const fc = progressBuckets[bucket];
          if (!fc || fc.features.length === 0) continue;
          ctx.beginPath();
          path(fc);
          ctx.fillStyle = color;
          ctx.fill();
        }
      }

      // 6. Ländergrenzen
      if (borderMesh) {
        ctx.beginPath();
        path(borderMesh);
        ctx.strokeStyle = viewMode === 'progress' ? '#09111f' : 'rgba(15, 23, 42, 0.55)';
        ctx.lineWidth = 0.55;
        ctx.stroke();
      }

      // 7. Ausgewähltes Land hervorheben
      if (selectedIso) {
        const sf = ShapeEngine.getFeature(selectedIso);
        const sc = ShapeEngine.getCentroid(selectedIso);
        if (sf) {
          ctx.beginPath();
          path(sf);
          if (viewMode !== 'progress') {
            ctx.fillStyle = '#fde047';
            ctx.fill();
          }
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.0;
          ctx.stroke();
        }
        if (sc) {
          const dist = d3.geoDistance(sc, [-currentRot[0], -currentRot[1]]);
          if (dist < Math.PI / 2 - 0.03) {
            const pt = projection(sc);
            if (pt && (!sf || d3.geoArea(sf) < 0.0025)) {
              ctx.beginPath();
              ctx.arc(pt[0], pt[1], 4.5, 0, Math.PI * 2);
              ctx.fillStyle = '#38bdf8';
              ctx.fill();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.4;
              ctx.stroke();
            }
          }
        }
      }

      // 8. Kugel-Rand
      ctx.beginPath();
      path(SPHERE);
      ctx.strokeStyle = viewMode === 'progress' ? 'rgba(56, 189, 248, 0.34)' : 'rgba(186, 230, 253, 0.55)';
      ctx.lineWidth = 1.15;
      ctx.stroke();
    }

    let drawScheduled = false;
    function scheduleDraw() {
      if (drawScheduled) return;
      drawScheduled = true;
      requestAnimationFrame(() => {
        drawScheduled = false;
        draw();
      });
    }

    function resize() {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const oldBase = baseScale;
      width = rect.width;
      height = rect.height;
      baseScale = Math.min(width, height) * 0.44;
      if (oldBase > 0) currentScale = (currentScale / oldBase) * baseScale;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cachedGradR = -1;
      projection.translate([width / 2, height / 2]).scale(currentScale);
      scheduleDraw();
    }

    let velLon = 0;
    let velLat = 0;

    function stopMotion() {
      cancelAnimationFrame(animId);
      cancelAnimationFrame(inertiaId);
      animId = null;
      inertiaId = null;
    }

    function startInertia() {
      if (Math.hypot(velLon, velLat) < 0.08) {
        scheduleDraw();
        return;
      }
      function glide() {
        if (!canvas.isConnected) return;
        currentRot[0] = (currentRot[0] + velLon) % 360;
        currentRot[1] = Math.max(-85, Math.min(85, currentRot[1] + velLat));
        projection.rotate([currentRot[0], currentRot[1], 0]);
        draw();

        velLon *= 0.92;
        velLat *= 0.92;
        if (Math.hypot(velLon, velLat) > 0.04) {
          inertiaId = requestAnimationFrame(glide);
        } else {
          inertiaId = null;
          scheduleDraw();
        }
      }
      inertiaId = requestAnimationFrame(glide);
    }

    function animateTo(targetRot, targetScale, duration = 540) {
      stopMotion();
      const startTime = performance.now();
      const startRot = currentRot.slice();
      const startScale = currentScale;
      const dLon = ((targetRot[0] - startRot[0] + 540) % 360) - 180;
      const dLat = targetRot[1] - startRot[1];

      function step(now) {
        if (!canvas.isConnected) return;
        const t = Math.min(1, (now - startTime) / duration);
        const ease = 1 - Math.pow(1 - t, 3);
        currentRot = [startRot[0] + dLon * ease, startRot[1] + dLat * ease];
        currentScale = startScale + (targetScale - startScale) * ease;
        projection.rotate([currentRot[0], currentRot[1], 0]).scale(currentScale);

        if (t < 1) {
          draw();
          animId = requestAnimationFrame(step);
        } else {
          animId = null;
          draw();
        }
      }
      animId = requestAnimationFrame(step);
    }

    // Hit-Testing: Welches Land wurde angetippt?
    function pickCountryAt(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;

      // Prüfen ob Klick innerhalb der Kugel liegt
      if (Math.hypot(x - width / 2, y - height / 2) > currentScale) return null;

      const geo = projection.invert([x, y]);
      if (!geo || Number.isNaN(geo[0]) || Number.isNaN(geo[1])) return null;

      // 1. Exakter Polygon-Treffer
      for (const c of COUNTRIES) {
        const feat = ShapeEngine.getFeature(c.iso);
        if (feat && d3.geoContains(feat, geo)) {
          return c.iso;
        }
      }

      // 2. Fallback für winzige Inseln (16px Toleranz um den Mittelpunkt)
      let bestIso = null;
      let bestDist = 16;
      for (const c of COUNTRIES) {
        const cent = ShapeEngine.getCentroid(c.iso);
        if (!cent) continue;
        if (d3.geoDistance(cent, [-currentRot[0], -currentRot[1]]) > Math.PI / 2 - 0.03) continue;
        const pt = projection(cent);
        if (!pt) continue;
        const d = Math.hypot(pt[0] - x, pt[1] - y);
        if (d < bestDist) {
          bestDist = d;
          bestIso = c.iso;
        }
      }
      return bestIso;
    }

    // Touch- & Maus-Steuerung (inkl. sauberer Unterscheidung: Tipp vs. Drehen)
    let prevPinchDist = null;
    let lastMoveTime = 0;
    let tapStart = null;
    let tapMoved = false;

    function getPinchDist() {
      const pts = Array.from(pointers.values());
      if (pts.length < 2) return null;
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }

    canvas.addEventListener('pointerdown', (e) => {
      stopMotion();
      velLon = 0;
      velLat = 0;
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 1) {
        tapStart = { x: e.clientX, y: e.clientY, t: performance.now() };
        tapMoved = false;
      } else {
        tapMoved = true;
        prevPinchDist = getPinchDist();
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      const prev = pointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (tapStart && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) > 7) {
        tapMoved = true;
      }

      if (pointers.size === 1) {
        const sens = 0.42 * (baseScale / currentScale);
        const stepLon = dx * sens;
        const stepLat = -dy * sens;
        currentRot[0] = (currentRot[0] + stepLon) % 360;
        currentRot[1] = Math.max(-85, Math.min(85, currentRot[1] + stepLat));
        projection.rotate([currentRot[0], currentRot[1], 0]);

        velLon = velLon * 0.55 + stepLon * 0.45;
        velLat = velLat * 0.55 + stepLat * 0.45;
        lastMoveTime = performance.now();
        scheduleDraw();
      } else if (pointers.size === 2) {
        velLon = 0;
        velLat = 0;
        const dist = getPinchDist();
        if (prevPinchDist && dist) {
          currentScale = Math.max(
            baseScale * 0.85,
            Math.min(baseScale * MAX_ZOOM_MULT, currentScale * (dist / prevPinchDist))
          );
          projection.scale(currentScale);
          scheduleDraw();
        }
        prevPinchDist = dist;
      }
    });

    function endPointer(e) {
      const wasSingle = pointers.size === 1;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) prevPinchDist = null;

      if (wasSingle && !tapMoved && tapStart && performance.now() - tapStart.t < 350) {
        const hitIso = pickCountryAt(e.clientX, e.clientY);
        if (hitIso) {
          if (typeof Sound !== 'undefined') Sound.playClick();
          selectCountry(hitIso, false);
        }
        return;
      }

      if (wasSingle && performance.now() - lastMoveTime < 90) {
        startInertia();
      } else {
        scheduleDraw();
      }
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);

    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        stopMotion();
        const factor = e.deltaY < 0 ? 1.15 : 0.87;
        currentScale = Math.max(
          baseScale * 0.85,
          Math.min(baseScale * MAX_ZOOM_MULT, currentScale * factor)
        );
        projection.scale(currentScale);
        scheduleDraw();
      },
      { passive: false }
    );

    // Buttons am Globus
    const viewBtn = document.getElementById('atlas-view-btn');
    if (viewBtn) {
      viewBtn.addEventListener('click', () => {
        if (typeof Sound !== 'undefined') Sound.playClick();
        const idx = VIEW_MODES.indexOf(viewMode);
        viewMode = VIEW_MODES[(idx + 1) % VIEW_MODES.length];
        localStorage.setItem('gm_atlas_view', viewMode);
        viewBtn.textContent = VIEW_LABELS[viewMode];
        cachedGradMode = null;
        renderLegend();
        scheduleDraw();
      });
    }

    document.getElementById('atlas-zoom-in')?.addEventListener('click', () => {
      animateTo(currentRot, Math.min(baseScale * MAX_ZOOM_MULT, currentScale * 1.45), 240);
    });
    document.getElementById('atlas-zoom-out')?.addEventListener('click', () => {
      animateTo(currentRot, Math.max(baseScale * 0.85, currentScale / 1.45), 240);
    });
    document.getElementById('atlas-world')?.addEventListener('click', () => {
      animateTo(currentRot, baseScale, 420);
    });

    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => {
        if (!canvas.isConnected) {
          ro.disconnect();
          return;
        }
        resize();
      });
      ro.observe(container);
    }

    resize();

    return {
      resize,
      refreshProgress() {
        progressBuckets = buildProgressBuckets();
        scheduleDraw();
      },
      setSelected(iso, shouldFocus) {
        if (shouldFocus) {
          const cent = ShapeEngine.getCentroid(iso);
          const feat = ShapeEngine.getFeature(iso);
          if (cent) {
            const area = feat ? d3.geoArea(feat) : 0.01;
            let zoomMult = 1.6;
            if (area < 0.0002) zoomMult = 4.5;
            else if (area < 0.001) zoomMult = 3.5;
            else if (area < 0.005) zoomMult = 2.6;
            else if (area < 0.03) zoomMult = 2.0;
            animateTo([-cent[0], Math.max(-75, Math.min(75, -cent[1]))], baseScale * zoomMult, 560);
            return;
          }
        }
        scheduleDraw();
      },
      focusCoord(lon, lat, zoomMult) {
        animateTo([-lon, -lat], baseScale * zoomMult, 520);
      }
    };
  }

  /* --------------------------------------------------------------------
     ÖFFENTLICHER EINSTIEGSPUNKT (VON APP.JS AUFGERUFEN)
     -------------------------------------------------------------------- */
  async function open(stateRef, saveStateFn, showToastFn) {
    appState = stateRef;
    saveFn = saveStateFn;
    toastFn = showToastFn;

    renderFilters();
    renderLegend();

    const globeBox = document.getElementById('atlas-globe-box');
    if (!globeCtrl && globeBox) {
      globeBox.innerHTML = `<div class="atlas-loading">3D-Wissens-Atlas wird geladen…</div>`;
    }

    try {
      await ShapeEngine.load();
    } catch {
      if (globeBox) globeBox.innerHTML = `<div class="atlas-loading">Kartendaten konnten nicht geladen werden.</div>`;
      return;
    }

    if (!initialized) {
      initialized = true;
      setupSearch();
    }

    if (!globeCtrl) {
      globeCtrl = mountGlobe();
    } else {
      globeCtrl.resize();
      globeCtrl.refreshProgress();
    }

    renderDetailCard(selectedIso);
    renderContinents();
  }

  return { open };
})();