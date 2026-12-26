/* ======================================================================
   6. SHAPE- & 3D-GLOBUS-ENGINE (D3 V7 + WORLD-ATLAS)
   ====================================================================== */
const ShapeEngine = (() => {
  let loaded = false;
  let loadingPromise = null;
  let allFeatures = [];
  const featureByIso = new Map();
  const centroidByIso = new Map();

  async function load() {
    if (loaded) return;
    if (loadingPromise) return loadingPromise;
    loadingPromise = (async () => {
      const res = await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json');
      if (!res.ok) throw new Error('Kartendaten konnten nicht geladen werden');
      const topo = await res.json();
      const fc = topojson.feature(topo, topo.objects.countries);
      allFeatures = fc.features;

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

  return { load, hasIso, getFeature, getCentroid, getAllFeatures, distanceAndBearing };
})();

/* ======================================================================
   6B. INTERAKTIVER 3D-OLED-GLOBUS (RETINA CANVAS + D3 ORTHOGRAPHIC)
   ====================================================================== */
const GlobeMap = (() => {
  const graticule = d3.geoGraticule10();

  function render(targetIso, container) {
    const canvas = document.createElement('canvas');
    canvas.className = 'globe-canvas';
    container.insertBefore(canvas, container.firstChild);
    const ctx = canvas.getContext('2d');

    const features = ShapeEngine.getAllFeatures();
    const targetFeature = ShapeEngine.getFeature(targetIso);
    const targetCentroid = ShapeEngine.getCentroid(targetIso) || [0, 20];
    const targetArea = targetFeature ? d3.geoArea(targetFeature) : 0.01;
    const isTinyTarget = targetArea < 0.0025;

    const wrongIsos = new Set();
    let revealed = false;

    let width = container.clientWidth || 420;
    let height = container.clientHeight || 245;
    let baseScale = Math.min(width, height) * 0.44;

    function computeFocusScale() {
      if (targetArea < 0.0004) return baseScale * 3.4;
      if (targetArea < 0.003) return baseScale * 2.7;
      if (targetArea < 0.02) return baseScale * 2.1;
      if (targetArea < 0.08) return baseScale * 1.55;
      return baseScale * 1.18;
    }

    const focusRot = [-targetCentroid[0], Math.max(-75, Math.min(75, -targetCentroid[1]))];
    let currentRot = [focusRot[0] - 32, Math.max(-65, Math.min(65, focusRot[1] + 10))];
    let currentScale = baseScale * 0.96;

    const projection = d3
      .geoOrthographic()
      .clipAngle(90)
      .translate([width / 2, height / 2])
      .scale(currentScale)
      .rotate([currentRot[0], currentRot[1], 0]);

    const path = d3.geoPath(projection, ctx);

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

      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      projection.translate([width / 2, height / 2]).scale(currentScale);
      draw();
    }

    function draw(pulsePhase = 0) {
      if (!canvas.isConnected) return;
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;
      const r = currentScale;

      // 1. Subtiler Atmosphären-Glow hinter der Kugel
      const glow = ctx.createRadialGradient(cx, cy, r * 0.88, cx, cy, r * 1.16);
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      glow.addColorStop(0.55, 'rgba(14, 165, 233, 0.08)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.16, 0, Math.PI * 2);
      ctx.fill();

      // 2. Ozean-Kugel mit 3D-Lichtverlauf
      const oceanGrad = ctx.createRadialGradient(
        cx - r * 0.32,
        cy - r * 0.32,
        r * 0.1,
        cx,
        cy,
        r
      );
      oceanGrad.addColorStop(0, '#0f2744');
      oceanGrad.addColorStop(0.6, '#08162b');
      oceanGrad.addColorStop(1, '#030812');

      ctx.beginPath();
      path({ type: 'Sphere' });
      ctx.fillStyle = oceanGrad;
      ctx.fill();

      // 3. Gradnetz (Längen- & Breitengrade)
      ctx.beginPath();
      path(graticule);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 0.6;
      ctx.stroke();

      // 4. Alle Länder zeichnen
      for (const f of features) {
        const numId = String(f.id).padStart(3, '0');
        const iso = NUMERIC_TO_ISO.get(numId);
        const isTarget = f === targetFeature;
        if (isTarget) continue; // Zielland zeichnen wir zuletzt obenauf

        const isWrong = iso && wrongIsos.has(iso);
        ctx.beginPath();
        path(f);
        ctx.fillStyle = isWrong ? '#ef4444' : '#1c2a3f';
        ctx.fill();
        ctx.strokeStyle = isWrong ? '#fca5a5' : '#0a1220';
        ctx.lineWidth = 0.55;
        ctx.stroke();
      }

      // 5. Zielland leuchtend obenauf
      if (targetFeature) {
        ctx.beginPath();
        path(targetFeature);
        ctx.fillStyle = revealed ? '#10b981' : '#38bdf8';
        ctx.fill();
        ctx.strokeStyle = revealed ? '#a7f3d0' : '#e0f2fe';
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      // 6. Pulsierender Zielring für kleine Länder & Inseln
      if (isTinyTarget && targetCentroid) {
        const dist = d3.geoDistance(targetCentroid, [-currentRot[0], -currentRot[1]]);
        if (dist < Math.PI / 2 - 0.04) {
          const pt = projection(targetCentroid);
          if (pt) {
            const ringR = 5 + pulsePhase * 15;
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

      // 7. Scharfer Kugel-Rand (Atmosphären-Kante)
      ctx.beginPath();
      path({ type: 'Sphere' });
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Sanfte Kamera-Animation (kürzester Weg über den Globus)
    let animId = null;
    function animateTo(targetRot, targetScale, duration = 620) {
      cancelAnimationFrame(animId);
      const startTime = performance.now();
      const startRot = currentRot.slice();
      const startScale = currentScale;

      // Kürzester Drehweg entlang der Längengrade
      let dLon = ((targetRot[0] - startRot[0] + 540) % 360) - 180;
      const dLat = targetRot[1] - startRot[1];

      function step(now) {
        if (!canvas.isConnected) return;
        const t = Math.min(1, (now - startTime) / duration);
        const ease = 1 - Math.pow(1 - t, 3); // Cubic Ease-Out

        currentRot = [startRot[0] + dLon * ease, startRot[1] + dLat * ease];
        currentScale = startScale + (targetScale - startScale) * ease;
        projection.rotate([currentRot[0], currentRot[1], 0]).scale(currentScale);
        draw();

        if (t < 1) {
          animId = requestAnimationFrame(step);
        } else {
          animId = null;
        }
      }
      animId = requestAnimationFrame(step);
    }

    // Puls-Animation für winzige Inseln
    let pulseRaf = null;
    if (isTinyTarget) {
      const startPulse = performance.now();
      function pulseLoop(now) {
        if (!canvas.isConnected) return;
        const phase = ((now - startPulse) % 1500) / 1500;
        draw(phase);
        pulseRaf = requestAnimationFrame(pulseLoop);
      }
      pulseRaf = requestAnimationFrame(pulseLoop);
    }

    // Touch- & Maus-Steuerung (1 Finger drehen, 2 Finger Pinch-Zoom, Mausrad)
    const pointers = new Map();
    let prevPinchDist = null;

    function getPinchDist() {
      const pts = Array.from(pointers.values());
      if (pts.length < 2) return null;
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }

    canvas.addEventListener('pointerdown', (e) => {
      cancelAnimationFrame(animId);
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
        currentRot[0] = (currentRot[0] + dx * sens) % 360;
        currentRot[1] = Math.max(-85, Math.min(85, currentRot[1] - dy * sens));
        projection.rotate([currentRot[0], currentRot[1], 0]);
        draw();
      } else if (pointers.size === 2) {
        const dist = getPinchDist();
        if (prevPinchDist && dist) {
          const factor = dist / prevPinchDist;
          currentScale = Math.max(baseScale * 0.85, Math.min(baseScale * 8, currentScale * factor));
          projection.scale(currentScale);
          draw();
        }
        prevPinchDist = dist;
      }
    });

    function endPointer(e) {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) prevPinchDist = null;
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);

    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        cancelAnimationFrame(animId);
        const factor = e.deltaY < 0 ? 1.15 : 0.87;
        currentScale = Math.max(baseScale * 0.85, Math.min(baseScale * 8, currentScale * factor));
        projection.scale(currentScale);
        draw();
      },
      { passive: false }
    );

    // Steuer-Buttons (+, −, 🎯 Fokus, 🌍 Globus-Übersicht)
    const btnIn = document.getElementById('map-zoom-in');
    const btnOut = document.getElementById('map-zoom-out');
    const btnFocus = document.getElementById('map-focus');
    const btnWorld = document.getElementById('map-world');

    if (btnIn) {
      btnIn.addEventListener('click', () => {
        const nextScale = Math.min(baseScale * 8, currentScale * 1.45);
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

    // Automatisch scharf bleiben, wenn sich die iPhone-Tastatur öffnet/schließt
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
    // Sanfter Start-Spin direkt auf das gesuchte Land
    animateTo(focusRot, computeFocusScale(), 700);

    return {
      markWrong(iso) {
        wrongIsos.add(iso);
        draw();
      },
      revealCorrect() {
        revealed = true;
        animateTo(focusRot, computeFocusScale(), 450);
      }
    };
  }

  return { render };
})();