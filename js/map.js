/* ======================================================================
   6. SHAPE- & 3D-GLOBUS-ENGINE (D3 V7 + WORLD-ATLAS – 60 FPS + SMART LOD)
   ====================================================================== */
const ShapeEngine = (() => {
  let loaded = false;
  let loadingPromise = null;
  let allFeatures = [];
  let lowResLand = null;
  let lowResBorders = null;
  let highResLand = null;
  let highResBorders = null;
  const featureByIso = new Map();
  const centroidByIso = new Map();

  async function load() {
    if (loaded) return;
    if (loadingPromise) return loadingPromise;
    loadingPromise = (async () => {
      // 50m für exakte Umrisse & alle Mini-Inseln + 110m parallel für 60-FPS-Drehung
      const [res50, res110] = await Promise.all([
        fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json'),
        fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json').catch(() => null)
      ]);
      if (!res50.ok) throw new Error('Kartendaten konnten nicht geladen werden');

      const topo50 = await res50.json();
      const fc50 = topojson.feature(topo50, topo50.objects.countries);
      allFeatures = fc50.features;

      // Bei doppelten ISO-Codes immer die flächenmäßig größte Landmasse behalten
      for (const f of allFeatures) {
        const numId = String(f.id).padStart(3, '0');
        const iso = NUMERIC_TO_ISO.get(numId);
        if (!iso) continue;
        const existing = featureByIso.get(iso);
        if (!existing || d3.geoArea(f) > d3.geoArea(existing)) {
          featureByIso.set(iso, f);
          centroidByIso.set(iso, d3.geoCentroid(f));
        }
      }

      // Scharfes 50m-Mesh (inkl. aller Karibik-, Pazifik- & Mikrostaaten)
      highResLand = topo50.objects.land
        ? topojson.feature(topo50, topo50.objects.land)
        : fc50;
      highResBorders = topojson.mesh(topo50, topo50.objects.countries, (a, b) => a !== b);

      // Leichtgewichtiges 110m-Mesh für flüssige 60-FPS-Bewegung
      if (res110 && res110.ok) {
        const topo110 = await res110.json();
        lowResLand = topo110.objects.land
          ? topojson.feature(topo110, topo110.objects.land)
          : topojson.feature(topo110, topo110.objects.countries);
        lowResBorders = topojson.mesh(topo110, topo110.objects.countries, (a, b) => a !== b);
      } else {
        lowResLand = highResLand;
        lowResBorders = highResBorders;
      }

      loaded = true;
    })();
    return loadingPromise;
  }

  function hasIso(iso) {
    return featureByIso.has(iso);
  }

  function getFeature(iso) {
    return featureByIso.get(iso);
  }

  function getCentroid(iso) {
    return centroidByIso.get(iso);
  }

  function getAllFeatures() {
    return allFeatures;
  }

  function getLowResLand() {
    return lowResLand;
  }

  function getLowResBorders() {
    return lowResBorders;
  }

  function getHighResLand() {
    return highResLand;
  }

  function getHighResBorders() {
    return highResBorders;
  }

  // Haversine-Entfernung in km + Kompassrichtung
  function distanceAndBearing(fromIso, toIso) {
    const c1 = centroidByIso.get(fromIso);
    const c2 = centroidByIso.get(toIso);
    if (!c1 || !c2) return { km: 0, arrow: '🧭', pct: 50 };

    const toRad = (d) => (d * Math.PI) / 180;
    const [lon1, lat1] = c1;
    const [lon2, lat2] = c2;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    const km = Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));

    const y = Math.sin(dLon) * Math.cos(toRad(lat2));
    const x =
      Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
      Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
    const brng = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
    const arrows = ['⬆️', '↗️', '➡️', '↘️', '⬇️', '↙️', '⬅️', '↖️'];
    const arrow = arrows[Math.round(brng / 45) % 8];
    const pct = Math.max(0, Math.min(99, Math.round((1 - km / 20000) * 100)));
    return { km, arrow, pct };
  }

  return {
    load,
    hasIso,
    getFeature,
    getCentroid,
    getAllFeatures,
    getLowResLand,
    getLowResBorders,
    getHighResLand,
    getHighResBorders,
    distanceAndBearing
  };
})();

/* ======================================================================
   6B. INTERAKTIVER 3D-OLED-GLOBUS (60 FPS + SMART LOD FÜR MINI-INSELN)
   ====================================================================== */
const GlobeMap = (() => {
  const graticule = d3.geoGraticule10();
  const SPHERE = { type: 'Sphere' };

  function render(targetIso, container) {
    const canvas = document.createElement('canvas');
    canvas.className = 'globe-canvas';
    container.insertBefore(canvas, container.firstChild);
    const ctx = canvas.getContext('2d', { alpha: true });

    const lowLand = ShapeEngine.getLowResLand();
    const lowBorders = ShapeEngine.getLowResBorders();
    const highLand = ShapeEngine.getHighResLand();
    const highBorders = ShapeEngine.getHighResBorders();

    const targetFeature = ShapeEngine.getFeature(targetIso);
    const targetCentroid = ShapeEngine.getCentroid(targetIso) || [0, 20];
    const targetArea = targetFeature ? d3.geoArea(targetFeature) : 0.01;
    const isTinyTarget = targetArea < 0.0025;

    const wrongIsos = new Set();
    let revealed = false;

    let width = container.clientWidth || 420;
    let height = container.clientHeight || 245;
    let baseScale = Math.min(width, height) * 0.44;
    const MAX_ZOOM_MULT = 14;

    function computeFocusScale() {
      if (targetArea < 0.00015) return baseScale * 4.6;
      if (targetArea < 0.0005) return baseScale * 3.8;
      if (targetArea < 0.003) return baseScale * 2.9;
      if (targetArea < 0.02) return baseScale * 2.1;
      if (targetArea < 0.08) return baseScale * 1.55;
      return baseScale * 1.18;
    }

    const focusRot = [-targetCentroid[0], Math.max(-75, Math.min(75, -targetCentroid[1]))];
    let currentRot = [focusRot[0] - 32, Math.max(-65, Math.min(65, focusRot[1] + 10))];
    let currentScale = baseScale * 0.96;
    let pulsePhase = 0;

    // Gecachte Gradients
    let cachedGradR = -1;
    let cachedGlow = null;
    let cachedOcean = null;

    // Interaktions-Status für Smart-LOD (110m beim Drehen, 50m im Stillstand & Nah-Zoom)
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
      if (Math.abs(r - cachedGradR) < 0.5 && cachedGlow && cachedOcean) return;
      cachedGradR = r;

      cachedGlow = ctx.createRadialGradient(cx, cy, r * 0.88, cx, cy, r * 1.16);
      cachedGlow.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      cachedGlow.addColorStop(0.55, 'rgba(14, 165, 233, 0.08)');
      cachedGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');

      cachedOcean = ctx.createRadialGradient(
        cx - r * 0.32,
        cy - r * 0.32,
        r * 0.1,
        cx,
        cy,
        r
      );
      cachedOcean.addColorStop(0, '#0f2744');
      cachedOcean.addColorStop(0.6, '#08162b');
      cachedOcean.addColorStop(1, '#030812');
    }

    function draw() {
      if (!canvas.isConnected) return;
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;
      const r = currentScale;
      ensureGradients(cx, cy, r);

      const isMoving = pointers.size > 0 || animId !== null || inertiaId !== null;
      // Smart-LOD: Scharfes 50m-Mesh im Stillstand oder ab 2.5× Zoom (zeigt alle Mini-Inseln!)
      const useHighRes = !isMoving || currentScale >= baseScale * 2.5;
      const landMesh = useHighRes ? highLand : lowLand;
      const borderMesh = useHighRes ? highBorders : lowBorders;

      // 1. Atmosphären-Glow
      ctx.fillStyle = cachedGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.16, 0, Math.PI * 2);
      ctx.fill();

      // 2. Ozean-Kugel
      ctx.beginPath();
      path(SPHERE);
      ctx.fillStyle = cachedOcean;
      ctx.fill();

      // 3. Dezentes Gradnetz
      ctx.beginPath();
      path(graticule);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
      ctx.lineWidth = 0.6;
      ctx.stroke();

      // 4. Alle Kontinente & Inseln in EINEM Draw-Call
      if (landMesh) {
        ctx.beginPath();
        path(landMesh);
        ctx.fillStyle = '#1c2a3f';
        ctx.fill();
        ctx.strokeStyle = '#0a1220';
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }

      // 5. Alle Ländergrenzen in EINEM Draw-Call
      if (borderMesh) {
        ctx.beginPath();
        path(borderMesh);
        ctx.strokeStyle = '#0a1220';
        ctx.lineWidth = 0.55;
        ctx.stroke();
      }

      // 6. Falsch geratene Länder rot hervorheben
      if (wrongIsos.size > 0) {
        for (const iso of wrongIsos) {
          const wf = ShapeEngine.getFeature(iso);
          if (!wf) continue;
          ctx.beginPath();
          path(wf);
          ctx.fillStyle = '#ef4444';
          ctx.fill();
          ctx.strokeStyle = '#fca5a5';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }

      // 7. Gesuchtes Zielland gestochen scharf (50m) obenauf
      if (targetFeature) {
        ctx.beginPath();
        path(targetFeature);
        ctx.fillStyle = revealed ? '#10b981' : '#38bdf8';
        ctx.fill();
        ctx.strokeStyle = revealed ? '#a7f3d0' : '#e0f2fe';
        ctx.lineWidth = 1.35;
        ctx.stroke();
      }

      // 8. Klarer Leuchtpunkt + Pulsring für Mini-Länder & Inseln
      if (isTinyTarget && targetCentroid) {
        const dist = d3.geoDistance(targetCentroid, [-currentRot[0], -currentRot[1]]);
        if (dist < Math.PI / 2 - 0.04) {
          const pt = projection(targetCentroid);
          if (pt) {
            // Dezenter Kernpunkt, solange man nicht extrem nah rangezoomt hat
            if (currentScale < baseScale * 6.5) {
              ctx.beginPath();
              ctx.arc(pt[0], pt[1], 3.2, 0, Math.PI * 2);
              ctx.fillStyle = revealed ? '#10b981' : '#38bdf8';
              ctx.fill();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1;
              ctx.stroke();
            }

            const ringR = 6 + pulsePhase * 16;
            ctx.beginPath();
            ctx.arc(pt[0], pt[1], ringR, 0, Math.PI * 2);
            ctx.strokeStyle = revealed
              ? `rgba(16, 185, 129, ${1 - pulsePhase})`
              : `rgba(56, 189, 248, ${1 - pulsePhase})`;
            ctx.lineWidth = 1.8;
            ctx.stroke();
          }
        }
      }

      // 9. Scharfer Kugel-Rand
      ctx.beginPath();
      path(SPHERE);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Frame-Sync: maximal 1× pro Bildschirm-Refresh zeichnen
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
      if (oldBase > 0) {
        currentScale = (currentScale / oldBase) * baseScale;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cachedGradR = -1;
      projection.translate([width / 2, height / 2]).scale(currentScale);
      scheduleDraw();
    }

    // Sanfte Kamera-Animation & Schwung-Physik (Inertia)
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
          scheduleDraw(); // Im Stillstand scharfes 50m-Mesh nachzeichnen
        }
      }
      inertiaId = requestAnimationFrame(glide);
    }

    function animateTo(targetRot, targetScale, duration = 560) {
      stopMotion();
      const startTime = performance.now();
      const startRot = currentRot.slice();
      const startScale = currentScale;

      let dLon = ((targetRot[0] - startRot[0] + 540) % 360) - 180;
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
          draw(); // Abschluss-Frame direkt in scharfem 50m
        }
      }
      animId = requestAnimationFrame(step);
    }

    // Puls-Animation für winzige Inseln
    if (isTinyTarget) {
      const startPulse = performance.now();
      function pulseLoop(now) {
        if (!canvas.isConnected) return;
        pulsePhase = ((now - startPulse) % 1500) / 1500;
        if (!animId && !inertiaId) scheduleDraw();
        requestAnimationFrame(pulseLoop);
      }
      requestAnimationFrame(pulseLoop);
    }

    // Touch- & Maus-Steuerung (1 Finger drehen + Schwung, 2 Finger Pinch-Zoom)
    let prevPinchDist = null;
    let lastMoveTime = 0;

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
      if (pointers.size === 2) {
        prevPinchDist = getPinchDist();
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      const prev = pointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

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
          const factor = dist / prevPinchDist;
          currentScale = Math.max(
            baseScale * 0.85,
            Math.min(baseScale * MAX_ZOOM_MULT, currentScale * factor)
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
      if (wasSingle && performance.now() - lastMoveTime < 90) {
        startInertia();
      } else {
        scheduleDraw(); // Scharfes 50m-Mesh nach Loslassen zeichnen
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

    // Steuer-Buttons
    const btnIn = document.getElementById('map-zoom-in');
    const btnOut = document.getElementById('map-zoom-out');
    const btnFocus = document.getElementById('map-focus');
    const btnWorld = document.getElementById('map-world');

    if (btnIn) {
      btnIn.addEventListener('click', () => {
        const nextScale = Math.min(baseScale * MAX_ZOOM_MULT, currentScale * 1.45);
        animateTo(currentRot, nextScale, 240);
      });
    }
    if (btnOut) {
      btnOut.addEventListener('click', () => {
        const nextScale = Math.max(baseScale * 0.85, currentScale / 1.45);
        animateTo(currentRot, nextScale, 240);
      });
    }
    if (btnFocus) {
      btnFocus.addEventListener('click', () => {
        animateTo(focusRot, computeFocusScale(), 480);
      });
    }
    if (btnWorld) {
      btnWorld.addEventListener('click', () => {
        animateTo(currentRot, baseScale, 420);
      });
    }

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
    animateTo(focusRot, computeFocusScale(), 650);

    return {
      markWrong(iso) {
        wrongIsos.add(iso);
        scheduleDraw();
      },
      revealCorrect() {
        revealed = true;
        animateTo(focusRot, computeFocusScale(), 450);
      }
    };
  }

  return { render };
})();
