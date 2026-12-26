      /* ======================================================================
         6. SHAPE- & WELTKARTEN-ENGINE (D3 V7 + WORLD-ATLAS)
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

            // Bei doppelten ISO-Codes (z. B. Australien 036 vs. Ashmore-Inseln 036)
            // immer die flächenmäßig größte Landmasse behalten!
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