    window.UrbanScope = window.UrbanScope || {};
    const UrbanScope = window.UrbanScope;

    function getFactorBundle() {
      if (typeof FACTOR_BUNDLE !== "undefined" && FACTOR_BUNDLE) return FACTOR_BUNDLE;
      if (window.FACTOR_BUNDLE) return window.FACTOR_BUNDLE;
      return null;
    }

    // ==================== 1. PHNOM PENH DATASET ====================
    const RAW_SITES = [
      {
        id: "bkk1-st282",
        name: "Street 282 & Pasteur Corner",
        district: "BKK1",
        address: "No. 44, St. 282 (near St. 51), BKK1, Chamkarmon",
        lat: 11.5528,
        lng: 104.9255,
        rent: 2350,
        sqm: 95,
        footTraffic: 4650,
        competitors: 7,
        parkingScore: 72,
        demographics: { "Specialty Café": 96, "Fast-Casual Dining": 90, "Boutique Retail": 92, "Co-working & Studio": 88 },
        strength: "Unmatched morning expat & office commuter flow; high average ticket size ($4.80+).",
        caution: "7 specialty cafés within 350m; requires strong brand differentiation and shaded moto parking."
      },
      {
        id: "ttp-st155",
        name: "Toul Tom Poung St. 155 Hub",
        district: "Toul Tom Poung",
        address: "No. 118, St. 155 (2 blocks south of Russian Market)",
        lat: 11.5385,
        lng: 104.9148,
        rent: 1650,
        sqm: 110,
        footTraffic: 3820,
        competitors: 4,
        parkingScore: 78,
        demographics: { "Specialty Café": 91, "Fast-Casual Dining": 89, "Boutique Retail": 86, "Co-working & Studio": 84 },
        strength: "30% lower rent than BKK1 with vibrant creative-class, NGO, and tourist weekend traffic.",
        caution: "Afternoon street congestion on St. 155; evening footfall tapers off after 8:30 PM."
      },
      {
        id: "tk-st315",
        name: "Toul Kork St. 315 Avenue",
        district: "Toul Kork",
        address: "No. 62, St. 315 (near TK Avenue), Boeung Kak 1",
        lat: 11.5762,
        lng: 104.8984,
        rent: 2100,
        sqm: 130,
        footTraffic: 3490,
        competitors: 3,
        parkingScore: 94,
        demographics: { "Specialty Café": 86, "Fast-Casual Dining": 92, "Boutique Retail": 85, "Co-working & Studio": 90 },
        strength: "Wide frontage with dedicated car & moto forecourt; strong affluent Cambodian family & student base.",
        caution: "More car-dependent than BKK1; lower spontaneous walk-in traffic outside lunch and weekend peaks."
      },
      {
        id: "riverside-st178",
        name: "Sisowath Quay & St. 178",
        district: "Daun Penh",
        address: "No. 19, St. 178 (near National Museum & Riverside)",
        lat: 11.5656,
        lng: 104.9312,
        rent: 2600,
        sqm: 88,
        footTraffic: 4850,
        competitors: 6,
        parkingScore: 58,
        demographics: { "Specialty Café": 85, "Fast-Casual Dining": 94, "Boutique Retail": 91, "Co-working & Studio": 68 },
        strength: "Highest raw pedestrian volume in Phnom Penh driven by tourists, museum visitors, and sunset strollers.",
        caution: "Limited car parking and seasonal tourism swings between Q2 green season and Q4 high season."
      },
      {
        id: "kohpich-elysee",
        name: "Koh Pich Riviera Promenade",
        district: "Koh Pich",
        address: "Unit R-12, Koh Pich (Diamond Island) Riverside",
        lat: 11.5515,
        lng: 104.9415,
        rent: 1950,
        sqm: 120,
        footTraffic: 2950,
        competitors: 2,
        parkingScore: 96,
        demographics: { "Specialty Café": 80, "Fast-Casual Dining": 86, "Boutique Retail": 78, "Co-working & Studio": 89 },
        strength: "Low direct competition, modern landlord lease terms, and effortless parking for office workers.",
        caution: "Weekday mornings are quiet until lunch; relies heavily on surrounding condo & event traffic."
      },
      {
        id: "norodom-st240",
        name: "Street 240 Heritage Walk",
        district: "Daun Penh",
        address: "No. 83, St. 240 (between Norodom & St. 19)",
        lat: 11.5594,
        lng: 104.9288,
        rent: 2450,
        sqm: 90,
        footTraffic: 3680,
        competitors: 5,
        parkingScore: 66,
        demographics: { "Specialty Café": 90, "Fast-Casual Dining": 85, "Boutique Retail": 96, "Co-working & Studio": 82 },
        strength: "Tree-lined boutique destination favored by diplomats, designers, and high-spending visitors.",
        caution: "Older shophouse layouts may require $15k–$25k electrical and plumbing renovation."
      },
      {
        id: "sensok-st1003",
        name: "Sen Sok St. 1003 Corridor",
        district: "Sen Sok",
        address: "No. 210, St. 1003 (800m from Aeon Mall Sen Sok)",
        lat: 11.5945,
        lng: 104.8832,
        rent: 1450,
        sqm: 140,
        footTraffic: 2780,
        competitors: 2,
        parkingScore: 95,
        demographics: { "Specialty Café": 79, "Fast-Casual Dining": 85, "Boutique Retail": 81, "Co-working & Studio": 84 },
        strength: "Lowest rent per sqm in the dataset with rapid residential borey expansion and ample parking.",
        caution: "Lower average spend per transaction compared to BKK1; longer ramp-up to build brand awareness."
      },
      {
        id: "bkk1-st57",
        name: "BKK1 Street 57 Courtyard",
        district: "BKK1",
        address: "No. 31, St. 57 (corner St. 306), BKK1",
        lat: 11.5489,
        lng: 104.9231,
        rent: 3100,
        sqm: 115,
        footTraffic: 4120,
        competitors: 6,
        parkingScore: 84,
        demographics: { "Specialty Café": 95, "Fast-Casual Dining": 93, "Boutique Retail": 90, "Co-working & Studio": 91 },
        strength: "Flagship-grade corner visibility with rare off-street courtyard parking in central BKK1.",
        caution: "Premium $3,100/mo lease requires high daily table turnover to protect net margins."
      }
    ];

    

    const state = {
      view: "overview",
      isLoggedIn: false,
      userEmail: "",
      userName: "",
      activeBusinessId: null,
      activeProjectId: null,
      settingsTab: "account",
      profile: { concept: "Specialty Café", maxBudget: 2500, trafficWeight: 4, lowCompWeight: 3, parkingNeed: "moderate" },
      compareIds: [],
      savedIds: [],
      savedNotes: {},
      filters: { district: "all", budget: "all", sort: "score", search: "", mapLayer: "all", mapConcept: "all", radius: 1000 },
      projects: [],
      activity: [],
      chatHistory: [],
      chatMode: "owner",
      plan: "free",
      osmPois: []
    };

    // ==================== 3. FROZEN 5-FACTOR SCORING ENGINE ====================
    // PROJECT_BRIEF 10.1 / FR-SCORE-001 -- FROZEN, never change these weights:
    //     S = 0.25P + 0.25T + 0.20C + 0.15A + 0.15F
    //   P  Population              WorldPop 2020 catchment sum      REAL (bundled)
    //   T  Target Customer Proximity  prototype concept-fit table   SYNTHETIC
    //   C  Competition             OSM mapped cafes in radius       REAL (bundled)
    //   A  Accessibility           hand-authored site rating        SYNTHETIC
    //   F  Commercial Facilities   OSM mapped premises in radius    REAL (bundled)
    //
    // FR-SCORE-005: a missing factor is NEVER zero-filled. It is excluded from
    // the sum, the remaining base weights are renormalised into *effective*
    // weights that are displayed, the confidence class drops, and the gap is
    // stated in the UI. Nothing is redistributed silently.
    // FR-SCORE-006: competition is scored as an inverted-U over mapped cafe
    // counts -- both a weak demand signal and saturation score lower.
    // FR-SCORE-008: the result is labelled a suitability score, never a
    // probability or a chance of success.
    const SCORE_MODEL = {
      id: "urbanscope-5f-v1",
      label: "UrbanScope 5-factor suitability",
      formula: "S = 0.25P + 0.25T + 0.20C + 0.15A + 0.15F",
      weights: { population: 0.25, target: 0.25, competition: 0.20, accessibility: 0.15, facilities: 0.15 }
    };

    const FACTOR_META = [
      { key: "population",    label: "Population",               data: "real",      badge: "WorldPop" },
      { key: "target",        label: "Target Customer Proximity", data: "synthetic", badge: "Demo Only" },
      { key: "competition",   label: "Competition",              data: "real",      badge: "OSM" },
      { key: "accessibility", label: "Accessibility",            data: "synthetic", badge: "Demo Only" },
      { key: "facilities",    label: "Commercial Facilities",    data: "real",      badge: "OSM" }
    ];

    // Raw evidence for the five factors at the currently selected radius.
    function buildFactors(site) {
      const bundle = getFactorBundle();
      const dataRadius = (bundle && Array.isArray(bundle.radii) && bundle.radii.length) ? bundle.radii : [500, 1000, 2000];
      // Never let a stale/absent radius silently drop every factor to missing.
      const radiusM = dataRadius.indexOf(state.filters.radius) > -1
        ? state.filters.radius
        : (bundle && bundle.default_radius) || dataRadius[0];
      const row = bundle && Array.isArray(bundle.sites)
        ? bundle.sites.find(s => s.id === site.id) : null;
      // Bundle v2 stores radii as direct keys on the site row; older builds
      // nested them under row.radius. Support both so a shape mismatch can
      // never throw (it would take down scoring for every site).
      const radiusData = row && row.radius && typeof row.radius === "object" ? row.radius : row;
      const r = radiusData ? radiusData[String(radiusM)] : null;
      const concept = state.profile.concept;
      const target = site.demographics ? site.demographics[concept] : undefined;
      const hasBundle = !!(row && r);

      const values = {
        population: hasBundle
          ? { value: r.p_score, status: "real",
              evidence: `${Math.round(r.population).toLocaleString()} residents within ${radiusM} m`,
              note: "WorldPop 2020, 3 arc-second grid, nodata masked" }
          : { value: null, status: "missing", evidence: "Population raster not bundled",
              note: "Factor excluded from the sum (FR-SCORE-005)" },
        target: (typeof target === "number")
          ? { value: target, status: "synthetic",
              evidence: `Concept-fit table: ${concept} = ${target}%`,
              note: "Prototype hand-written demo value, not measured demand" }
          : { value: null, status: "missing", evidence: `No concept-fit entry for "${concept}"`,
              note: "Factor excluded from the sum (FR-SCORE-005)" },
        competition: hasBundle
          ? { value: r.c_score, status: "real",
              evidence: `${r.comp} mapped cafes within ${radiusM} m`,
              note: "Inverted-U: weak demand signal and saturation both score lower" }
          : { value: null, status: "missing", evidence: "OSM competitor points not bundled",
              note: "Factor excluded from the sum (FR-SCORE-005)" },
        accessibility: (row && typeof row.accessibility === "number")
          ? { value: row.accessibility, status: "synthetic",
              evidence: `${row.accessibility}/100 — ${row.accessibility_note}`,
              note: "Hand-authored demonstration rating, not derived from road geometry" }
          : { value: null, status: "missing", evidence: "No authored accessibility rating",
              note: "Factor excluded from the sum (FR-SCORE-005)" },
        facilities: hasBundle
          ? { value: r.f_score, status: "real",
              evidence: `${r.fac} mapped commercial premises within ${radiusM} m`,
              note: "OSM shops, offices, crafts, marketplaces and food outlets" }
          : { value: null, status: "missing", evidence: "OSM facility points not bundled",
              note: "Factor excluded from the sum (FR-SCORE-005)" }
      };

      return FACTOR_META.map(m => Object.assign({
        key: m.key, label: m.label, badge: m.badge,
        weight: SCORE_MODEL.weights[m.key],
        effWeight: 0, contribution: 0
      }, values[m.key]));
    }

    function evaluateSite(site) {
      const factors = buildFactors(site);
      const present = factors.filter(f => f.status !== "missing");
      const presentWeight = present.reduce((s, f) => s + f.weight, 0);
      const missingCount = factors.length - present.length;
      const redistributed = missingCount > 0 && presentWeight > 0;

      // Effective weights are shown in the UI whenever they differ from base.
      factors.forEach(f => {
        if (f.status === "missing" || presentWeight === 0) {
          f.effWeight = 0;
          f.contribution = 0;
        } else {
          f.effWeight = f.weight / presentWeight;
          f.contribution = f.effWeight * f.value;
        }
      });

      const raw = factors.reduce((s, f) => s + f.contribution, 0);
      const score = presentWeight > 0
        ? Math.round(Math.max(0, Math.min(100, raw))) : null;

      const realCount = factors.filter(f => f.status === "real").length;
      const syntheticCount = factors.filter(f => f.status === "synthetic").length;

      // Confidence class: real evidence present AND no factor missing.
      let confidence, confidenceReason;
      if (missingCount === 0 && realCount >= 4) {
        confidence = "high";
        confidenceReason = `All 5 factors present, ${realCount} backed by real data`;
      } else if (missingCount === 0) {
        confidence = "medium";
        confidenceReason = `All 5 factors present, but ${syntheticCount} are synthetic demo values`;
      } else if (missingCount === 1 && realCount >= 3) {
        confidence = "medium";
        confidenceReason = `${missingCount} factor missing — effective weights renormalised over the remaining 4`;
      } else {
        confidence = "low";
        confidenceReason = `${missingCount} factors missing — result rests on partial evidence`;
      }

      // FR-SCORE-003: which factors lifted and which dragged the result.
      const positives = factors.filter(f => f.status !== "missing" && f.value >= 65).map(f => f.label);
      const negatives = factors.filter(f => f.status !== "missing" && f.value < 50).map(f => f.label);

      // Budget is a FILTER and a KPI, never an input to S (frozen model).
      const budget = state.profile.maxBudget;
      let budgetFit = 100;
      if (site.rent <= budget) {
        budgetFit = Math.min(100, Math.round(82 + ((budget - site.rent) / budget) * 35));
      } else {
        budgetFit = Math.max(25, Math.round(78 - ((site.rent - budget) / budget) * 130));
      }

      return {
        ...site,
        score,
        scoreKind: "suitability",          // FR-SCORE-008 wording guard
        configId: SCORE_MODEL.id,
        radius: state.filters.radius,
        factors,
        confidence,
        confidenceLabel: confidence.charAt(0).toUpperCase() + confidence.slice(1),
        confidenceReason,
        missingFactors: factors.filter(f => f.status === "missing").map(f => f.label),
        dataMix: `${realCount} real · ${syntheticCount} synthetic · ${missingCount} missing`,
        redistributed,
        positives,
        negatives,
        withinBudget: site.rent <= budget,
        budgetFit,                          // displayed as a KPI, excluded from S
        breakdown: factors.map(f => ({
          key: f.key, label: f.label, value: f.value, status: f.status,
          weight: f.weight, effWeight: f.effWeight, contribution: f.contribution,
          evidence: f.evidence, badge: f.badge,
          warn: f.status !== "missing" && f.value < 60
        }))
      };
    }

    function getScoredSites() {
      return RAW_SITES.map(evaluateSite).sort((a, b) => (b.score || 0) - (a.score || 0));
    }

    // Concept fit for any site. Returns null when the concept has no entry at
    // all -- callers must treat that as "no evidence", never as 0 and never as
    // an accidental match. Backed by demographics[], the same evidence the
    // Target Customer Proximity factor uses.
    function conceptFit(site, concept) {
      if (!site || !site.demographics) return null;
      const v = site.demographics[concept];
      return typeof v === "number" ? v : null;
    }

    

    // ==================== 4. LEAFLET MAP MANAGEMENT ====================
    let mainMap = null;
    let miniMap = null;
    let mainMarkersLayer = null;
    let miniMarkersLayer = null;
    let radiusLayer = null;

    function initMaps() {
      // Idempotent per map: renderAll runs this on every pass, and Leaflet
      // throws "Map container is already initialized" on a second L.map().
      // Also degrade gracefully if the Leaflet CDN has not arrived yet —
      // a missing map must never abort the rest of the render pass.
      if (typeof L === "undefined") return;
      const ppCenter = [11.5585, 104.9225];
      const tileUrl = "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";
      const tileAttr = '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>';

      // Main Explore Map
      if (!mainMap) {
        mainMap = L.map("leafletMap", { zoomControl: false }).setView(ppCenter, 13);
        L.tileLayer(tileUrl, { attribution: tileAttr, maxZoom: 19 }).addTo(mainMap);
        L.control.zoom({ position: "bottomright" }).addTo(mainMap);
        mainMarkersLayer = L.layerGroup().addTo(mainMap);
        radiusLayer = L.layerGroup().addTo(mainMap);
      }

      // Overview Mini Map
      if (!miniMap) {
        miniMap = L.map("miniLeafletMap", { zoomControl: false, attributionControl: false }).setView(ppCenter, 12);
        L.tileLayer(tileUrl, { maxZoom: 18 }).addTo(miniMap);
        miniMarkersLayer = L.layerGroup().addTo(miniMap);
      }
    }

    function renderMapMarkers(scoredSites) {
      if (!mainMap || !miniMap) return;

      mainMarkersLayer.clearLayers();
      miniMarkersLayer.clearLayers();
      let visibleOnMain = 0;

      // Imported live OSM POIs (supplementary grey markers) — toggleable
      const showPois = state.filters.showPois !== false;
      if (showPois && state.osmPois && state.osmPois.length > 0 && typeof L !== "undefined") {
        const osmIcon = L.divIcon({
          html: `<div class="us-marker" style="width:14px;height:14px;background:#9aa5a0;border-color:#7d8a83;font-size:0;"></div>`,
          className: "",
          iconSize: [14, 14],
          iconAnchor: [7, 7]
        });
        state.osmPois.forEach(p => {
          L.marker([p.lat, p.lng], { icon: osmIcon, opacity: 0.75 })
            .bindTooltip(`${p.name} (OSM)`, { direction: "top", offset: [0, -8] })
            .addTo(mainMarkersLayer);
        });
      }

      scoredSites.forEach((site) => {
        // Apply map pill filter on main map.
        // NOTE: sites carry no `concept` field. The map pill filters by the same
        // concept-fit evidence the scorer uses (demographics[concept]), so the
        // pill and the score can never contradict each other.
        let showOnMain = true;
        if (state.filters.mapLayer === "top" && scoreOrNull(site) !== null && site.score < 80) showOnMain = false;
        if (state.filters.mapConcept && state.filters.mapConcept !== "all") {
          const fit = conceptFit(site, state.filters.mapConcept);
          if (fit === null || fit < 80) showOnMain = false;
        }
        if (state.filters.mapLayer === "saved" && !state.savedIds.includes(site.id)) showOnMain = false;
        visibleOnMain += showOnMain ? 1 : 0;

        const isSelected = site.id === state.selectedSiteId;
        const isTop = scoreOrNull(site) !== null && site.score >= 85;

        const iconHtml = `<div class="us-marker ${isTop ? "top-match" : ""} ${isSelected ? "selected" : ""}">${scoreText(site)}</div>`;
        const customIcon = L.divIcon({
          html: iconHtml,
          className: "",
          iconSize: [38, 38],
          iconAnchor: [19, 19]
        });

        if (showOnMain) {
          const marker = L.marker([site.lat, site.lng], { icon: customIcon })
            .bindTooltip(`<strong>${site.name}</strong><br>$${site.rent.toLocaleString()}/mo · Score ${scoreText(site)}`, {
              direction: "top",
              offset: [0, -16]
            })
            .on("click", () => {
              state.selectedSiteId = site.id;
              renderAll();
            });
          mainMarkersLayer.addLayer(marker);
        }

        // Mini map marker
        const miniIcon = L.divIcon({
          html: `<div class="us-marker ${isTop ? "top-match" : ""}" style="width:30px;height:30px;font-size:11px;">${scoreText(site)}</div>`,
          className: "",
          iconSize: [30, 30],
          iconAnchor: [15, 15]
        });

        const miniMarker = L.marker([site.lat, site.lng], { icon: miniIcon })
          .bindTooltip(`${site.name} (${scoreText(site)})`)
          .on("click", () => {
            state.selectedSiteId = site.id;
            switchView("explore");
          });
        miniMarkersLayer.addLayer(miniMarker);
      });

      updateMapFilterNote(visibleOnMain, scoredSites.length);
      renderRadiusCircles(scoredSites);
    }

    // Decision 6.4 A+B: scored markers + radius catchment circles at the
    // three radii the scoring bundle carries (500 / 1000 / 2000 m).
    // The selected site gets all three rings (active radius emphasised);
    // other visible sites get a single subtle ring at the active radius.
    function renderRadiusCircles(scoredSites) {
      if (!radiusLayer || typeof L === "undefined") return;
      radiusLayer.clearLayers();
      if (state.filters.showRadiusCircles === false) return;

      const bundle = getFactorBundle();
      const radii = (bundle && Array.isArray(bundle.radii) && bundle.radii.length) ? bundle.radii : [500, 1000, 2000];
      const activeRadius = radii.indexOf(state.filters.radius) > -1 ? state.filters.radius : radii[0];
      const selected = scoredSites.find((s) => s.id === state.selectedSiteId);

      const ringColor = "#2563EB";
      scoredSites.forEach((site) => {
        if (selected && site.id === selected.id) return;
        L.circle([site.lat, site.lng], {
          radius: activeRadius,
          color: ringColor,
          weight: 1,
          opacity: 0.28,
          fillOpacity: 0.03,
          interactive: false
        }).addTo(radiusLayer);
      });

      if (selected) {
        radii.forEach((r) => {
          const isActive = r === activeRadius;
          L.circle([selected.lat, selected.lng], {
            radius: r,
            color: ringColor,
            weight: isActive ? 2 : 1,
            opacity: isActive ? 0.75 : 0.4,
            dashArray: isActive ? null : "5 5",
            fillOpacity: isActive ? 0.05 : 0,
            interactive: false
          }).bindTooltip(`${selected.name} — ${r} m catchment`, { sticky: true }).addTo(radiusLayer);
        });
      }
    }

    // A concept filter that hides every marker must say so, not silently blank
    // the map. Shows "Showing 3 of 8 sites" plus a one-click reset.
    function updateMapFilterNote(visible, total) {
      const note = document.getElementById("mapFilterNote");
      if (!note) return;
      const concept = state.filters.mapConcept;
      if (!concept || concept === "all") {
        note.classList.add("hidden");
        note.innerHTML = "";
        return;
      }
      note.classList.remove("hidden");
      note.innerHTML = visible === 0
        ? `<span>No site reaches an 80% fit for <strong>${htmlEscape(concept)}</strong>, so no markers are shown.</span>`
            + `<button class="btn btn-sm" onclick="UrbanScope.clearConceptFilter()">Show all sites</button>`
        : `<span>Concept filter: <strong>${htmlEscape(concept)}</strong> · showing ${visible} of ${total} sites</span>`
            + `<button class="btn btn-sm" onclick="UrbanScope.clearConceptFilter()">Clear filter</button>`;
    }

    // Keep the header concept pills in sync with filters.mapConcept (which is
    // now restored from storage, so the pills must not lie about the state).
    function renderMapFilterPills() {
      const active = state.filters.mapConcept || "all";
      document.querySelectorAll("#mapFilterPills button").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.concept === active);
      });
    }

    

    // ==================== 5. UI RENDER FUNCTIONS ====================
    function htmlEscape(str) {
      return String(str === null || str === undefined ? "" : str)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    // A missing factor has no numeric value. It must read as MISSING, never as
    // "null%" and never as 0 (FR-SCORE-005).
    function factorValueText(f) {
      if (!f || f.status === "missing" || typeof f.value !== "number") return "MISSING";
      return Math.round(f.value) + "%";
    }
    function factorBarWidth(f) {
      if (!f || f.status === "missing" || typeof f.value !== "number") return 0;
      return Math.max(0, Math.min(100, f.value));
    }
    function scoreText(site) {
      return (site && typeof site.score === "number") ? String(site.score) : "—";
    }
    function scoreOrNull(site) {
      return (site && typeof site.score === "number") ? site.score : null;
    }

    function debounce(func, wait) {

      let timeout;

      return function(...args) {

        clearTimeout(timeout);

        timeout = setTimeout(() => func.apply(this, args), wait);

      };

    }
    function showToast(msg) {
      const el = document.getElementById("toast");
      if (!el) return;
      el.textContent = msg;
      el.classList.add("show");
      clearTimeout(window._toastTimer);
      window._toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
    }

    function updateTopContext() {
      const p = state.profile;
      const trafficLabel = p.trafficWeight >= 4 ? "High Foot Traffic" : p.trafficWeight <= 2 ? "Low Traffic Need" : "Balanced Traffic";
      const activeBiz = US.business.get(US.business.getActiveId());
      const activeType = activeBiz ? US.types.get(activeBiz.typeId) : null;
      document.getElementById("topContextSummary").textContent = activeBiz
        ? `${activeBiz.name} · ${activeType ? activeType.label : "Business"} · ${US.business.describeBudget(activeBiz.budget)}`
        : "No business yet · create one to personalise everything";

      const realBiz = US.business.get(US.business.getActiveId());
      document.getElementById("navCompareCount").textContent = realBiz ? US.sites.getCompare(realBiz.id).length : 0;
      document.getElementById("navSavedCount").textContent = realBiz ? US.sites.list(realBiz.id).length : 0;

      // Update Compare Dock
      const dock = document.getElementById("compareDock");
      const chips = document.getElementById("compareDockChips");
      // The dock now lists the real compare set (saved sites), not the old sample ids.
      const dockIds = realBiz ? US.sites.getCompare(realBiz.id) : [];
      if (dockIds.length > 0 && state.view !== "compare") {
        dock.classList.add("visible");
        chips.innerHTML = dockIds.map(id => {
          const s = US.sites.get(id);
          return s ? `<span class="dock-chip">${htmlEscape(s.name)} <button type="button" onclick="removeFromDock('${s.id}')" title="Remove" aria-label="Remove ${htmlEscape(s.name)} from comparison">×</button></span>` : "";
        }).join("");
      } else {
        dock.classList.remove("visible");
      }
    }
    function removeFromDock(id) { US.sites.toggleCompare(id); renderAll(); if (US.ui.explore) US.ui.explore.refresh(); }

    function renderOverview(scoredSites) {
      const top = scoredSites[0];
      const avgRent = Math.round(scoredSites.reduce((acc, s) => acc + s.rent, 0) / scoredSites.length);
      const withinCount = scoredSites.filter(s => s.withinBudget).length;

      document.getElementById("kpiTopScore").textContent = scoreOrNull(top) === null
        ? "Not enough evidence" : `${top.score} / 100`;
      document.getElementById("kpiTopSite").textContent = `${top.name} (${top.district})`;
      document.getElementById("kpiAvgRent").textContent = `$${avgRent.toLocaleString()}`;
      document.getElementById("kpiWithinBudget").textContent = `${withinCount} of ${scoredSites.length} sites within $${state.profile.maxBudget.toLocaleString()}`;
      document.getElementById("kpiSavedCount").textContent = `${state.savedIds.length} Sites`;

      document.getElementById("heroHeadline").textContent = scoreOrNull(top) === null
        ? `${top.district} has the most evidence for your ${state.profile.concept} search`
        : `${top.district} leads your ${state.profile.concept} search with a ${top.score}/100 match`;
      document.getElementById("heroDesc").textContent =
        `${top.name} offers ${top.footTraffic.toLocaleString()} daily pedestrians at $${top.rent.toLocaleString()}/mo (${top.sqm} sqm). ${top.strength}`;

      // Top 4 Ranked Sites
      document.getElementById("overviewTopList").innerHTML = scoredSites.slice(0, 4).map((s, idx) => `
        <div class="mini-row" onclick="UrbanScope.selectAndExplore('${s.id}')">
          <div class="rank">#${idx + 1}</div>
          <div>
            <div class="mini-title">${htmlEscape(s.name)}</div>
            <div class="mini-sub">${s.district} · $${s.rent.toLocaleString()}/mo · ${s.footTraffic.toLocaleString()} daily footfall</div>
          </div>
          <div class="mini-score">${scoreText(s)}</div>
        </div>
      `).join("");

      // District Benchmarks
      const districts = [
        { name: "BKK1 (Chamkarmon)", range: "$2,350 – $3,100/mo", pct: 88, note: "Highest spending power" },
        { name: "Daun Penh / Riverside", range: "$2,450 – $2,600/mo", pct: 78, note: "Peak tourist & heritage walk" },
        { name: "Toul Kork (St. 315)", range: "$1,900 – $2,200/mo", pct: 66, note: "Best car & moto parking" },
        { name: "Toul Tom Poung (TTP)", range: "$1,550 – $1,800/mo", pct: 54, note: "Strong value & café culture" },
        { name: "Sen Sok Corridor", range: "$1,350 – $1,550/mo", pct: 44, note: "Fastest residential growth" }
      ];

      document.getElementById("districtBenchmarkList").innerHTML = districts.map(d => `
        <div style="margin-bottom:13px;">
          <div style="display:flex; justify-content:space-between; font-size:13px; font-weight:700; margin-bottom:4px;">
            <span>${d.name}</span>
            <span style="color:var(--green);">${d.range}</span>
          </div>
          <div class="factor-track"><div class="factor-fill" style="width:${d.pct}%;"></div></div>
          <div style="font-size:11.5px; color:var(--muted); margin-top:3px;">${d.note}</div>
        </div>
      `).join("");
    }

    function renderExplore(scoredSites) {
      // Filter sites
      let filtered = scoredSites.filter(s => {
        if (state.filters.district !== "all" && s.district !== state.filters.district) return false;
        if (state.filters.budget === "within" && !s.withinBudget) return false;
        if (state.filters.radius !== "all" && s.radius !== state.filters.radius) return false;
        if (state.filters.search) {
          const q = state.filters.search.toLowerCase();
          const match = s.name.toLowerCase().includes(q) || s.district.toLowerCase().includes(q) || s.address.toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      });

      if (state.filters.sort === "rent-asc") filtered.sort((a, b) => a.rent - b.rent);
      if (state.filters.sort === "traffic-desc") filtered.sort((a, b) => b.footTraffic - a.footTraffic);

      const listEl = document.getElementById("exploreResultList");
      if (filtered.length === 0) {
        listEl.innerHTML = `<div style="padding:28px; text-align:center; color:var(--muted);">No Phnom Penh sites match your current filter. Try clearing the district or budget filter.</div>`;
      } else {
        listEl.innerHTML = filtered.map((s, idx) => {
          const isSelected = s.id === state.selectedSiteId;
          const isSaved = state.savedIds.includes(s.id);
          const isCompared = state.compareIds.includes(s.id);
          return `
            <div class="result-card ${isSelected ? "selected" : ""}" onclick="UrbanScope.selectSite('${s.id}')">
              <div class="result-index">#${idx + 1}</div>
              <div class="result-main">
                <div class="result-title-row">
                  <div class="result-title">${htmlEscape(s.name)}</div>
                  <span class="pill ${s.withinBudget ? "green" : "amber"}">${htmlEscape(s.withinBudget ? "In Budget" : "Over Budget")}</span>
                </div>
                <div class="result-meta">${s.district} · $${s.rent.toLocaleString()}/mo · ${s.sqm} sqm</div>
                <div class="result-factors">
                  <span><i class="factor-dot"></i> ${s.footTraffic.toLocaleString()} daily footfall</span>
                  <span><i class="factor-dot ${s.competitors > 5 ? "warn" : ""}"></i> ${s.competitors} direct rivals</span>
                </div>
              </div>
              <div class="result-right">
                <div class="result-score">${s.score}</div>
                <div class="card-quick-actions">
                  <button class="icon-toggle ${isSaved ? "active-save" : ""}" onclick="UrbanScope.toggleSave('${s.id}', event)" title="Bookmark site">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="${isSaved ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2.2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
                  </button>
                  <button class="icon-toggle ${isCompared ? "active-compare" : ""}" onclick="UrbanScope.toggleCompare('${s.id}', event)" title="Compare site">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
                  </button>
                </div>
              </div>
            </div>
          `;
        }).join("");
      }

      // Phase 4: search beyond the 8 scored sites — surface imported OSM POIs
      // (cafes, restaurants, facilities) as additional candidate locations.
      const poiListEl = document.getElementById("explorePoiList");
      if (poiListEl) {
        const query = (state.filters.search || "").toLowerCase();
        const pois = (state.osmPois || []).filter((p) => {
          if (!query) return false;
          return String(p.name || "").toLowerCase().includes(query)
            || String(p.amenity || "").toLowerCase().includes(query);
        });
        poiListEl.innerHTML = pois.length
          ? `<div style="padding:10px 12px 4px; font-size:11.5px; font-weight:700; color:var(--muted); text-transform:uppercase; letter-spacing:0.05em;">Other candidate locations near you · ${pois.length} OpenStreetMap result${pois.length === 1 ? "" : "s"}</div>`
            + pois.map((p) => `
            <div class="result-card" onclick="UrbanScope.focusPoi('${p.id}')">
              <div class="result-index" style="background:var(--canvas); color:var(--muted);">◎</div>
              <div class="result-main">
                <div class="result-title-row">
                  <div class="result-title">${htmlEscape(p.name)}</div>
                  <span class="pill" style="background:var(--canvas); color:var(--muted); border:1px solid var(--line);">Not scored</span>
                </div>
                <div class="result-meta">${htmlEscape(p.amenity || "poi")} · OpenStreetMap · ${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}</div>
              </div>
              <div class="result-right">
                <div style="font-size:11px; color:var(--muted); text-align:center; max-width:74px;">Import a live POI layer or pick a scored site to evaluate</div>
              </div>
            </div>`).join("")
          : "";
      }

      // Render Detail Panel for Selected Site
      const selected = scoredSites.find(s => s.id === state.selectedSiteId) || scoredSites[0];
      const circumference = 2 * Math.PI * 38;
      const offset = circumference - (selected.score / 100) * circumference;
      const isSaved = state.savedIds.includes(selected.id);
      const isCompared = state.compareIds.includes(selected.id);

      document.getElementById("siteDetailPanel").innerHTML = `
        <div class="card card-body">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap; margin-bottom:14px;">
            <div>
              <div class="eyebrow">${selected.district} · Detailed Feasibility Breakdown</div>
              <h2 style="font-size:18px;">${selected.name}</h2>
              <div style="color:var(--muted); font-size:13px; margin-top:2px;">${selected.address}</div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button class="btn btn-sm ${isSaved ? "btn-soft" : ""}" onclick="UrbanScope.toggleSave('${selected.id}', event)">
                ${isSaved ? "★ Saved in Shortlist" : "☆ Save to Shortlist"}
              </button>
              <button class="btn btn-sm ${isCompared ? "btn-soft" : ""}" onclick="UrbanScope.toggleCompare('${selected.id}', event)">
                ${isCompared ? "✓ In Compare Queue" : "+ Add to Compare"}
              </button>
              <button class="btn btn-primary btn-sm" onclick="UrbanScope.askCopilotAboutSite('${selected.id}')">
                Ask AI Copilot →
              </button>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
              <a class="btn btn-soft btn-sm" target="_blank" rel="noopener noreferrer"
                 href="https://www.google.com/maps/search/?api=1&query=${selected.lat},${selected.lng}"
                 title="Open this location in Google Maps">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                Open in Google Maps
              </a>
              <a class="btn btn-soft btn-sm" target="_blank" rel="noopener noreferrer"
                 href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${selected.lat},${selected.lng}"
                 title="Open Street View at this location">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>
                Street View
              </a>
              <button class="btn btn-soft btn-sm" onclick="UrbanScope.copyAddress('${selected.id}')">
                Copy Address
              </button>
            </div>
          </div>

          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:12px; padding:9px 12px; background:var(--canvas); border:1px solid var(--line); border-radius:8px;">
            <span class="pill ${selected.confidence === "high" ? "green" : selected.confidence === "low" ? "amber" : ""}" style="font-weight:700;">${htmlEscape(selected.confidenceLabel)} Confidence</span>
            <span style="font-size:12px; color:var(--muted);">${htmlEscape(selected.confidenceReason)}</span>
            <span style="font-size:11.5px; color:var(--muted); margin-left:auto;">Evidence mix: ${htmlEscape(selected.dataMix)}</span>
          </div>

          <div class="factor-list">
            ${selected.breakdown.map(f => `
              <div class="factor-row ${f.status === "missing" ? "missing" : ""}">
                <div class="factor-name">${htmlEscape(f.label)}
                  ${f.badge ? `<span class="pill" style="font-size:9.5px; padding:1px 6px; margin-left:5px; background:${f.status === "synthetic" ? "#fcf6ea" : "#EFF6FF"}; color:${f.status === "synthetic" ? "#c98724" : "#2563EB"};">${htmlEscape(f.badge)}</span>` : ""}
                </div>
                <div class="factor-track"><div class="factor-fill ${f.warn ? "warn" : ""}" style="width:${factorBarWidth(f)}%;"></div></div>
                <div class="factor-value">${factorValueText(f)}</div>
                <div style="grid-column:1 / -1; font-size:11px; color:var(--muted); margin-top:-6px; display:flex; gap:10px; flex-wrap:wrap;">
                  <span>${htmlEscape(f.evidence || "")}</span>
                  <span style="margin-left:auto;">Weight ${Math.round(f.weight * 100)}%${f.status === "missing" ? " · excluded, renormalised" : (Math.abs(f.effWeight - f.weight) > 0.001 ? ` → effective ${Math.round(f.effWeight * 100)}%` : "")}</span>
                </div>
              </div>
            `).join("")}
          </div>

          <div class="analysis-cards">
            <div class="insight good">
              <h3>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2.4"><polyline points="20 6 9 17 4 12"/></svg>
                Key Commercial Advantage
              </h3>
              <p>${htmlEscape(selected.strength)}</p>
            </div>
            <div class="insight caution">
              <h3>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#c98724" stroke-width="2.4"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                Diligence &amp; Risk Note
              </h3>
              <p>${htmlEscape(selected.caution)}</p>
            </div>
          </div>
        </div>

        <div class="score-panel">
          <div class="score-panel-inner">
            <div class="score-top">
              <div class="score-ring">
                <svg viewBox="0 0 90 90">
                  <circle class="track" cx="45" cy="45" r="38" fill="none" stroke-width="7"/>
                  <circle class="progress" cx="45" cy="45" r="38" fill="none" stroke-width="7"
                    stroke-dasharray="${circumference}" stroke-dashoffset="${offset}"/>
                </svg>
                <div class="score-number">${selected.score}<small>MATCH</small></div>
              </div>
              <div class="score-summary">
                <span class="pill" style="background:rgba(255,255,255,0.16); color:var(--lime);">
                  ${htmlEscape(selected.score >= 85 ? "Strong Recommended Fit" : selected.score >= 72 ? "Solid Viable Option" : "Moderate Trade-offs")}
                </span>
                <h2>${htmlEscape(state.profile.concept)} Fit</h2>
                <p>Scored against your $${state.profile.maxBudget.toLocaleString()}/mo budget and foot-traffic priority.</p>
              </div>
            </div>
            <div class="score-footer">
              <div>Monthly Lease: <strong>$${selected.rent.toLocaleString()}</strong></div>
              <div>Floor Area: <strong>${selected.sqm} sqm</strong> ($${(selected.rent / selected.sqm).toFixed(1)}/sqm)</div>
              <div>Daily Footfall: <strong>${selected.footTraffic.toLocaleString()}</strong></div>
            </div>
          </div>
        </div>
      `;
    }

    function renderCompare(scoredSites) {
      const container = document.getElementById("compareTableContainer");
      const sites = state.compareIds.map(id => scoredSites.find(s => s.id === id)).filter(Boolean);

      if (sites.length === 0) {
        container.innerHTML = `<div style="padding:36px; text-align:center;">
          <h3>No sites selected for comparison yet</h3>
          <p style="color:var(--muted); margin:8px 0 16px;">Select 2 or 3 Phnom Penh locations from the Explore map to compare them side-by-side.</p>
          <button class="btn btn-primary" data-nav="explore">Select Sites on Map</button>
        </div>`;
        return;
      }

      const bestScore = Math.max(...sites.map(s => s.score));
      const lowestRent = Math.min(...sites.map(s => s.rent));
      const highestTraffic = Math.max(...sites.map(s => s.footTraffic));
      const fewestComp = Math.min(...sites.map(s => s.competitors));
      const bestParking = Math.max(...sites.map(s => s.parkingScore));

      container.innerHTML = `
        <table class="data-table">
          <thead>
            <tr>
              <th>Evaluation Metric</th>
              ${sites.map(s => `
                <th>
                  <div style="color:var(--ink); font-size:14px; text-transform:none; letter-spacing:0;">${htmlEscape(s.name)}</div>
                  <div style="font-weight:500; font-size:11.5px; margin-top:2px;">${htmlEscape(s.district)}</div>
                </th>
              `).join("")}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Overall Match Score</td>
              ${sites.map(s => `<td class="${s.score === bestScore ? "best-cell" : ""}">
                <span style="font:800 18px 'Manrope',sans-serif; color:var(--green);">${s.score} / 100</span>
                ${s.score === bestScore ? '<span class="pill green" style="margin-left:8px;">Top Pick</span>' : ""}
              </td>`).join("")}
            </tr>
            <tr>
              <td>Monthly Lease (USD)</td>
              ${sites.map(s => `<td class="${s.rent === lowestRent ? "best-cell" : ""}">
                $${s.rent.toLocaleString()}/mo <span style="color:var(--muted); font-size:12px;">($${(s.rent / s.sqm).toFixed(1)}/sqm)</span>
              </td>`).join("")}
            </tr>
            <tr>
              <td>Floor Area</td>
              ${sites.map(s => `<td>${s.sqm} sqm</td>`).join("")}
            </tr>
            <tr>
              <td>Estimated Daily Foot Traffic</td>
              ${sites.map(s => `<td class="${s.footTraffic === highestTraffic ? "best-cell" : ""}">
                ${s.footTraffic.toLocaleString()} pedestrians/day
              </td>`).join("")}
            </tr>
            <tr>
              <td>Direct Competitors (350m)</td>
              ${sites.map(s => `<td class="${s.competitors === fewestComp ? "best-cell" : ""}">
                ${s.competitors} competing venues
              </td>`).join("")}
            </tr>
            <tr>
              <td>Parking &amp; Access Score</td>
              ${sites.map(s => `<td class="${s.parkingScore === bestParking ? "best-cell" : ""}">
                ${s.parkingScore} / 100
              </td>`).join("")}
            </tr>
            <tr>
              <td>Primary Advantage</td>
              ${sites.map(s => `<td style="font-size:12.5px; line-height:1.5;">${htmlEscape(s.strength)}</td>`).join("")}
            </tr>
            <tr>
              <td>Key Risk / Trade-off</td>
              ${sites.map(s => `<td style="font-size:12.5px; line-height:1.5; color:#7a5824;">${htmlEscape(s.caution)}</td>`).join("")}
            </tr>
            <tr>
              <td>Actions</td>
              ${sites.map(s => `<td>
                <div style="display:flex; gap:8px;">
                  <button class="btn btn-sm" onclick="UrbanScope.selectAndExplore('${s.id}')">Inspect</button>
                  <button class="btn btn-sm" onclick="UrbanScope.toggleCompare('${s.id}', event)">Remove</button>
                </div>
              </td>`).join("")}
            </tr>
          </tbody>
        </table>
      `;
    }

    function renderSaved(scoredSites) {
      const grid = document.getElementById("savedSitesGrid");
      const saved = state.savedIds.map(id => scoredSites.find(s => s.id === id)).filter(Boolean);

      if (saved.length === 0) {
        grid.innerHTML = `<div class="card card-body" style="grid-column:1/-1; text-align:center; padding:40px;">
          <h3>Your shortlist is currently empty</h3>
          <p style="color:var(--muted); margin:8px 0 16px;">Bookmark promising locations while exploring the Phnom Penh map to organize site visits and notes here.</p>
          <button class="btn btn-primary" data-nav="explore">Explore Locations</button>
        </div>`;
        return;
      }

      grid.innerHTML = saved.map(s => `
        <div class="card saved-card">
          <div class="saved-card-top">
            <span class="pill green">Match ${s.score}/100</span>
            <span style="font-weight:800; font-size:14px; color:var(--green-dark);">$${s.rent.toLocaleString()}/mo</span>
          </div>
          <div class="saved-card-body">
            <h3>${s.name}</h3>
            <p>${s.district} · ${s.sqm} sqm · ${s.footTraffic.toLocaleString()} daily footfall</p>
            <label style="font-size:11.5px; font-weight:700; color:var(--muted); margin-bottom:4px;">Founder Field Notes</label>
            <input type="text" class="saved-note-input" aria-label="Field note for this saved site" value="${(state.savedNotes[s.id] || "").replace(/"/g, "&quot;")}"
              placeholder="Add landlord contact or visit notes..."
              onchange="UrbanScope.updateSiteNote('${s.id}', this.value)">
            <div class="saved-card-footer">
              <button class="btn btn-soft btn-sm" onclick="UrbanScope.selectAndExplore('${s.id}')">View on Map</button>
              <button class="btn btn-sm" onclick="UrbanScope.toggleSave('${s.id}', event)">Remove</button>
            </div>
          </div>
        </div>
      `).join("");
    }

    

    // ==================== 5d. ANALYTICS RENDER ====================
    function renderAnalytics() {
      const scored = getScoredSites();
      const stats = document.getElementById("analyticsStats");
      if (!stats) return;

      const avg = Math.round(scored.reduce((a, s) => a + s.score, 0) / scored.length);
      const within = scored.filter(s => s.withinBudget).length;
      const avgRent = Math.round(scored.reduce((a, s) => a + s.rent, 0) / scored.length);
      const best = scored[0];

      stats.innerHTML = `
        <div class="card stat-card"><div class="stat-label">Average Score</div><div class="stat-value">${avg}/100</div><div class="stat-note">Across ${scored.length} sites</div></div>
        <div class="card stat-card"><div class="stat-label">Within Budget</div><div class="stat-value">${within}/${scored.length}</div><div class="stat-note">Under $${state.profile.maxBudget.toLocaleString()}/mo</div></div>
        <div class="card stat-card"><div class="stat-label">Average Rent</div><div class="stat-value">$${avgRent.toLocaleString()}</div><div class="stat-note">Per month</div></div>
        <div class="card stat-card"><div class="stat-label">Top Match</div><div class="stat-value">${best.score}/100</div><div class="stat-note">${htmlEscape(best.name)}</div></div>`;

      // Score distribution (horizontal bars)
      const maxScore = Math.max(...scored.map(s => s.score)) || 1;
      const scoreEl = document.getElementById("analyticsScoreChart");
      if (scoreEl) {
        scoreEl.innerHTML = scored.map(s => `
          <div style="margin-bottom:9px;">
            <div style="display:flex; justify-content:space-between; font-size:12.5px; font-weight:700; margin-bottom:3px;">
              <span>${htmlEscape(s.name)}</span><span style="color:var(--green);">${s.score}</span>
            </div>
            <div class="factor-track"><div class="factor-fill" style="width:${(s.score / maxScore) * 100}%; background:${s.score >= 80 ? "var(--green)" : s.score >= 65 ? "#e8a33d" : "#d46a4f"};"></div></div>
          </div>`).join("");
      }

      // Rent vs foot traffic scatter (pure SVG, no deps)
      const scatterEl = document.getElementById("analyticsScatterChart");
      if (scatterEl) {
        const W = 340, H = 210, PAD = 34;
        const rents = scored.map(s => s.rent), flows = scored.map(s => s.footTraffic);
        const rMin = Math.min(...rents) * 0.9, rMax = Math.max(...rents) * 1.08;
        const fMin = Math.min(...flows) * 0.9, fMax = Math.max(...flows) * 1.08;
        const x = v => PAD + ((v - rMin) / (rMax - rMin)) * (W - PAD * 2);
        const y = v => H - PAD - ((v - fMin) / (fMax - fMin)) * (H - PAD * 2);
        const dots = scored.map(s => `
          <circle cx="${x(s.rent).toFixed(1)}" cy="${y(s.footTraffic).toFixed(1)}" r="${s.id === state.selectedSiteId ? 8 : 6}"
            fill="${s.withinBudget ? "#2563EB" : "#d46a4f"}" fill-opacity="0.82" stroke="#fff" stroke-width="1.5">
            <title>${htmlEscape(s.name)} — $${s.rent}/mo, ${s.footTraffic}/day</title>
          </circle>`).join("");
        scatterEl.innerHTML = `
          <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto;">
            <line x1="${PAD}" y1="${H - PAD}" x2="${W - PAD}" y2="${H - PAD}" stroke="#d8ded9" stroke-width="1"/>
            <line x1="${PAD}" y1="${PAD}" x2="${PAD}" y2="${H - PAD}" stroke="#d8ded9" stroke-width="1"/>
            <text x="${W / 2}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#7d8a83">Monthly rent (USD)</text>
            <text x="11" y="${H / 2}" text-anchor="middle" font-size="10" fill="#7d8a83" transform="rotate(-90 11 ${H / 2})">Daily foot traffic</text>
            <text x="${PAD}" y="${H - PAD + 13}" font-size="9" fill="#9aa5a0">$${Math.round(rMin)}</text>
            <text x="${W - PAD}" y="${H - PAD + 13}" text-anchor="end" font-size="9" fill="#9aa5a0">$${Math.round(rMax)}</text>
            ${dots}
          </svg>
          <div style="font-size:11px; color:var(--muted); margin-top:6px;">Green = within your budget · Red = over budget</div>`;
      }

      // District averages
      const distEl = document.getElementById("analyticsDistrictChart");
      if (distEl) {
        const byDist = {};
        scored.forEach(s => {
          if (!byDist[s.district]) byDist[s.district] = { scores: [], rents: [] };
          byDist[s.district].scores.push(s.score);
          byDist[s.district].rents.push(s.rent);
        });
        const rows = Object.keys(byDist).map(d => ({
          d: d,
          score: Math.round(byDist[d].scores.reduce((a, b) => a + b, 0) / byDist[d].scores.length),
          rent: Math.round(byDist[d].rents.reduce((a, b) => a + b, 0) / byDist[d].rents.length),
          n: byDist[d].scores.length
        })).sort((a, b) => b.score - a.score);
        distEl.innerHTML = rows.map(r => `
          <div style="margin-bottom:11px;">
            <div style="display:flex; justify-content:space-between; font-size:12.5px; font-weight:700; margin-bottom:3px;">
              <span>${htmlEscape(r.d)} <span style="color:var(--muted); font-weight:500;">(${r.n})</span></span>
              <span>${r.score}/100 · $${r.rent.toLocaleString()}/mo</span>
            </div>
            <div class="factor-track"><div class="factor-fill" style="width:${r.score}%;"></div></div>
          </div>`).join("");
      }

      // Factor breakdown for top site
      const factorEl = document.getElementById("analyticsFactorChart");
      if (factorEl) {
        factorEl.innerHTML = best.breakdown.map(f => `
          <div class="factor-row ${f.status === "missing" ? "missing" : ""}">
            <div class="factor-name">${htmlEscape(f.label)}</div>
            <div class="factor-track"><div class="factor-fill ${f.warn ? "warn" : ""}" style="width:${factorBarWidth(f)}%;"></div></div>
            <div class="factor-value">${factorValueText(f)}</div>
          </div>`).join("") +
          `<div style="font-size:11.5px; color:var(--muted); margin-top:10px;">Based on ${htmlEscape(best.name)} — your highest-scoring site under the current profile.</div>`;
      }

      // Budget bands: sites grouped by rent against your ceiling
      const budgetEl = document.getElementById("analyticsBudgetChart");
      if (budgetEl) {
        const ceil = state.profile.maxBudget;
        const bands = [
          { label: "Well under ceiling", test: r => r <= ceil * 0.75, color: "var(--green)" },
          { label: "Within budget", test: r => r > ceil * 0.75 && r <= ceil, color: "#60A5FA" },
          { label: "Just over", test: r => r > ceil && r <= ceil * 1.15, color: "#e8a33d" },
          { label: "Well over", test: r => r > ceil * 1.15, color: "#d46a4f" }
        ];
        budgetEl.innerHTML = bands.map(b => {
          const hits = scored.filter(s => b.test(s.rent));
          return `
          <div style="margin-bottom:11px;">
            <div style="display:flex; justify-content:space-between; font-size:12.5px; font-weight:700; margin-bottom:3px;">
              <span>${b.label}</span><span style="color:${b.color};">${hits.length} site${hits.length === 1 ? "" : "s"}</span>
            </div>
            <div class="factor-track"><div class="factor-fill" style="width:${(hits.length / scored.length) * 100}%; background:${b.color};"></div></div>
            <div style="font-size:11px; color:var(--muted); margin-top:2px;">${hits.length ? hits.map(s => htmlEscape(s.name)).join(", ") : "—"}</div>
          </div>`;
        }).join("") +
          `<div style="font-size:11.5px; color:var(--muted); margin-top:6px;">Your ceiling: <strong>$${ceil.toLocaleString()}/mo</strong></div>`;
      }
    }

    

    // ==================== 5e. SETTINGS RENDER ====================
    const DATA_SOURCES = [
      { name: "OpenStreetMap (OSM)", purpose: "Road network, POIs, building footprints", license: "ODbL 1.0 — attribution required", status: "Approved source" },
      { name: "WorldPop", purpose: "Population density grids for catchment analysis", license: "CC BY 4.0", status: "Approved source" },
      { name: "National Institute of Statistics (NIS), Cambodia", purpose: "Administrative boundaries and official statistics", license: "See NIS terms — review before redistribution", status: "Approved source" },
      { name: "Ministry of Economy and Finance (MEF)", purpose: "Economic indicators and district-level reference data", license: "See MEF terms", status: "Approved source" },
      { name: "UrbanScope demonstration dataset", purpose: "8 synthetic Phnom Penh commercial sites used for scoring demos", license: "Internal — clearly labelled as synthetic", status: "Synthetic — not real listings" }
    ];

    const ROLE_DESCRIPTIONS = {
      user: "User — standard account. Can manage own business profiles, research projects and saved locations.",
      admin: "Admin (demo preview) — would manage dataset records, business categories and moderate content. No admin actions exist in this prototype.",
      super: "Super Admin (demo preview) — would manage users, roles and system configuration. No privileged actions exist in this prototype."
    };

    const PLANS = [
      { id: "free", name: "Free", price: "$0", features: ["3 research projects", "8 evaluated sites", "CSV export", "AI Copilot (basic)"], current: true },
      { id: "pro", name: "Pro", price: "$12/mo", features: ["Unlimited projects", "Live OSM imports", "Advanced analytics", "Report history"], current: false },
      { id: "team", name: "Team", price: "$29/mo", features: ["Everything in Pro", "Shared projects", "Role-based access", "Priority support"], current: false }
    ];

    function renderSettings() {
      const emailEl = document.getElementById("settingsEmail");
      const nameEl = document.getElementById("settingsName");
      if (emailEl) emailEl.value = state.userEmail || "";
      if (nameEl && document.activeElement !== nameEl) nameEl.value = state.userName || "";

      document.querySelectorAll("#settingsTabs .choice").forEach(b => {
        b.classList.toggle("active", b.dataset.stab === state.settingsTab);
      });
      ["account", "plan", "data"].forEach(t => {
        const el = document.getElementById("settings-" + t);
        if (el) el.classList.toggle("hidden", state.settingsTab !== t);
      });

      // Business list in settings
      const bizList = document.getElementById("settingsBusinessList");
      if (bizList) {
        const businesses = loadBusinesses();
        bizList.innerHTML = businesses.length === 0
          ? `<p style="font-size:13px; color:var(--muted);">No business profiles yet.</p>`
          : businesses.map(b => `
            <div style="display:flex; justify-content:space-between; align-items:center; padding:9px 0; border-bottom:1px solid var(--line);">
              <div>
                <div style="font-weight:700; font-size:13.5px;">${htmlEscape(b.name)}</div>
                <div style="font-size:12px; color:var(--muted);">${htmlEscape(b.conceptLabel)} · ${htmlEscape(US.business.describeBudget(b.budget))}${b.id === state.activeBusinessId ? " · Active" : ""}</div>
              </div>
              <div style="display:flex; gap:6px;">
                <button class="btn btn-soft btn-sm" onclick="selectBusiness('${b.id}')">Activate</button>
                <button class="btn btn-sm" onclick="removeBusiness('${b.id}')">Remove</button>
              </div>
            </div>`).join("");
      }

      // Plan cards
      const planEl = document.getElementById("planCards");
      if (planEl) {
        planEl.innerHTML = PLANS.map(pl => {
          const active = state.plan === pl.id;
          return `
          <div class="card stat-card" style="text-align:left; ${active ? "border:2px solid var(--green);" : ""}">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div class="stat-label">${pl.name}</div>
              ${active ? '<span class="pill green">Current</span>' : ""}
            </div>
            <div class="stat-value" style="margin:6px 0;">${pl.price}</div>
            <ul style="font-size:12px; color:var(--muted); padding-left:16px; margin:8px 0 12px;">
              ${pl.features.map(f => `<li style="margin-bottom:3px;">${f}</li>`).join("")}
            </ul>
            <button class="btn ${active ? "btn-soft" : "btn-primary"} btn-sm" style="width:100%;"
              onclick="UrbanScope.choosePlan('${pl.id}')">${active ? "Current Plan" : "Switch (demo)"}</button>
          </div>`;
        }).join("") + `
          <div class="card stat-card" style="text-align:left; display:flex; flex-direction:column; justify-content:center;">
            <div class="stat-label">Note</div>
            <p style="font-size:12px; color:var(--muted); margin-top:8px;">
              Demo plans only — no billing, payment or subscription processing exists in this prototype.
            </p>
          </div>`;
      }

      // Role selector
      document.querySelectorAll("#roleChoices .choice").forEach(b => {
        b.classList.toggle("active", b.dataset.role === state.role);
      });
      const roleDesc = document.getElementById("roleDescription");
      if (roleDesc) roleDesc.textContent = ROLE_DESCRIPTIONS[state.role] || "";

      // Data sources
      const dsEl = document.getElementById("dataSourceList");
      if (dsEl) {
        dsEl.innerHTML = DATA_SOURCES.map(d => `
          <div style="padding:11px 0; border-bottom:1px solid var(--line);">
            <div style="display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap;">
              <strong style="font-size:13.5px;">${htmlEscape(d.name)}</strong>
              <span class="pill ${d.status.indexOf("Synthetic") === 0 ? "amber" : "green"}" style="font-size:11px;">${htmlEscape(d.status)}</span>
            </div>
            <div style="font-size:12.5px; color:var(--muted); margin-top:3px;">${htmlEscape(d.purpose)}</div>
            <div style="font-size:11.5px; color:var(--muted); margin-top:2px;">License: ${htmlEscape(d.license)}</div>
          </div>`).join("");
      }
    }

    

    // ==================== 5f. ACTIVITY FEED ====================
    function timeAgo(iso) {
      const diff = Date.now() - new Date(iso).getTime();
      if (!isFinite(diff)) return "";
      const mins = Math.floor(diff / 60000);
      if (mins < 1) return "just now";
      if (mins < 60) return mins + "m ago";
      const hrs = Math.floor(mins / 60);
      if (hrs < 24) return hrs + "h ago";
      const days = Math.floor(hrs / 24);
      if (days < 30) return days + "d ago";
      return new Date(iso).toLocaleDateString();
    }

    function renderRecentActivity() {
      const el = document.getElementById("recentActivityList");
      if (!el) return;
      if (state.activity.length === 0) {
        el.innerHTML = `<p style="font-size:13px; color:var(--muted);">No activity yet — save a site or adjust your profile and it will show up here.</p>`;
        return;
      }
      const icons = {
        save: "★", compare: "⇄", project: "▤", profile: "⚙", chat: "💬", report: "⎙", osm: "◍"
      };
      el.innerHTML = state.activity.slice(0, 6).map(a => `
        <div style="display:flex; gap:9px; align-items:flex-start; padding:7px 0; border-bottom:1px solid var(--line); font-size:13px;">
          <span style="color:var(--green); font-weight:800; width:16px; flex:none; text-align:center;">${icons[a.kind] || "•"}</span>
          <span style="flex:1;">${htmlEscape(a.text)}</span>
          <span style="color:var(--muted); font-size:11.5px; flex:none;">${timeAgo(a.at)}</span>
        </div>`).join("");
    }

    

    // ==================== 6. AI COPILOT ENGINE ====================
    // Chat history is scoped to the active research project when one is open
    // (decision: per-project chat history), and falls back to the global
    // session log otherwise.
    function getChatLog() {
      const p = getActiveProject();
      if (p) {
        if (!Array.isArray(p.chatHistory)) p.chatHistory = [];
        return p.chatHistory;
      }
      if (!Array.isArray(state.chatHistory)) state.chatHistory = [];
      return state.chatHistory;
    }

    function getChatMode() {
      const p = getActiveProject();
      if (p && (p.chatMode === "preowner" || p.chatMode === "owner")) return p.chatMode;
      return state.chatMode === "preowner" ? "preowner" : "owner";
    }

    function persistChat() {
      const p = getActiveProject();
      if (p) { saveProjects(); return; }
      storeSet("urbanChat", JSON.stringify({ mode: state.chatMode, history: state.chatHistory }));
    }

    function initChatIfEmpty(scoredSites) {
      const log = getChatLog();
      if (log.length > 0) return;
      const top = scoredSites[0];
      if (getChatMode() === "preowner") {
        const cheapest = [...scoredSites].sort((a, b) => a.rent - b.rent)[0];
        log.push({
          role: "ai",
          text: `Welcome! You haven't set up a business profile yet, so here's where to start. The most affordable entry point in our Phnom Penh dataset is **${cheapest.name}** in **${cheapest.district}** at **$${cheapest.rent.toLocaleString()}/mo** (${cheapest.sqm} sqm). Ask me which districts to consider, what business types fit a given budget, or what to check before signing a lease.`,
          chips: [`Lowest rent: $${cheapest.rent}/mo`, `${cheapest.district}`, "No profile needed"]
        });
        return;
      }
      log.push({
        role: "ai",
        text: `Welcome! Based on your **${state.profile.concept}** profile (max rent **$${state.profile.maxBudget.toLocaleString()}/mo**), your #1 match in Phnom Penh is **${top.name}** in **${top.district}** with a score of **${top.score}/100**. Ask me to compare districts, inspect lease risks, or analyze any of the 8 evaluated sites.`,
        chips: [`Top Score: ${top.score}/100`, `Budget: $${state.profile.maxBudget}/mo`, "8 Phnom Penh Sites"]
      });
    }

    // Pre-owner guidance: never assumes the user has a business or claims outcomes.
    function generatePreownerReply(promptText, scoredSites) {
      const q = promptText.toLowerCase();
      const byRent = [...scoredSites].sort((a, b) => a.rent - b.rent);
      const byScore = [...scoredSites].sort((a, b) => b.score - a.score);

      if (q.includes("district") || q.includes("start") || q.includes("consider")) {
        const districts = [];
        byScore.forEach(s => { if (!districts.includes(s.district)) districts.push(s.district); });
        return {
          text: `For a first-time founder with no business yet, I'd shortlist in this order:\n• **${districts[0]}** — strongest overall match scores, but higher rents.\n• **${districts[1]}** — good balance of traffic and cost.\n• **${byRent[0].district}** — lowest entry cost (${byRent[0].district === districts[0] ? byRent[1] : byRent[0]} at $${(byRent[0].district === districts[0] ? byRent[1] : byRent[0]).rent.toLocaleString()}/mo).\nVisit each in person at morning and evening peaks before deciding — our scores are decision support, not a guarantee.`,
          chips: [`Top district: ${districts[0]}`, `Cheapest: ${byRent[0].district}`, "Verify on foot"]
        };
      }

      if (q.includes("budget") || q.includes("1500") || q.includes("2500") || q.includes("business type") || q.includes("fit my")) {
        const inBudget = byRent.filter(s => s.rent <= 2500 && s.rent >= 1200);
        return {
          text: `With a **$1,200–$2,500/mo** budget in Phnom Penh, ${inBudget.length} of the ${scoredSites.length} evaluated sites are reachable: ${inBudget.map(s => `**${s.name}** ($${s.rent.toLocaleString()})`).join(", ")}.\nBusiness types that typically work at this level: **specialty café, bakery, small retail, pharmacy, or a co-working studio** — each has different foot-traffic needs, so tell me which direction interests you and I'll narrow it.`,
          chips: [`${inBudget.length} sites in range`, "$1,200–$2,500/mo", "4 candidate types"]
        };
      }

      if (q.includes("cheapest") || q.includes("beginner") || q.includes("first-time") || q.includes("three")) {
        const three = byRent.slice(0, 3);
        return {
          text: `The three most affordable sites for a first-time founder:\n${three.map((s, i) => `${i + 1}. **${s.name}** (${s.district}) — **$${s.rent.toLocaleString()}/mo**, ${s.sqm} sqm, ${s.competitors} direct rivals, score ${s.score}/100`).join("\n")}\nLower rent usually means lower footfall, so weigh the trade-off against your customer acquisition plan.`,
          chips: three.map(s => `${s.district}: $${s.rent}/mo`)
        };
      }

      if (q.includes("lease") || q.includes("check") || q.includes("sign") || q.includes("first commercial")) {
        return {
          text: `Before signing your first commercial lease in Phnom Penh, verify:\n• **Lease term & escalation** — annual rent increase clause and deposit (typically 1–2 months).\n• **Fit-out permission** — who pays for electrical/plumbing changes, and is subletting allowed?\n• **Actual foot traffic** — count pedestrians yourself at 8 AM, 12 PM and 6 PM on a weekday and a weekend.\n• **Parking reality** — moto/car capacity as it actually exists, not as advertised.\n• **Neighbour mix** — direct competitors within 350m can make or break a café.\nI can pull the competitor and footfall numbers for any site in the dataset.`,
          chips: ["Lease terms", "Fit-out costs", "Count traffic yourself"]
        };
      }

      const top = byScore[0];
      return {
        text: `Since you don't have a business profile yet, here's a neutral starting point: **${top.name}** in **${top.district}** scores highest (${top.score}/100) under default weights at **$${top.rent.toLocaleString()}/mo**. Tell me your rough budget and the kind of business you're considering, and I'll give you a grounded shortlist — no success predictions, just the data.`,
        chips: [`#1 ${top.name} (${top.score})`, `$${top.rent}/mo`, "Tell me your budget"]
      };
    }

    function generateCopilotReply(promptText, scoredSites) {
      const q = promptText.toLowerCase();
      const top = scoredSites[0];
      const runnerUp = scoredSites[1];
      const selected = scoredSites.find(s => s.id === state.selectedSiteId) || top;

      if (q.includes("risk") || q.includes("caution") || q.includes("selected")) {
        return {
          text: `For **${selected.name}** (${selected.district}, $${selected.rent.toLocaleString()}/mo), the primary operational risk is: **${selected.caution}** Meanwhile, its strongest upside is: ${selected.strength}`,
          chips: [`${selected.district}`, `Parking Score: ${selected.parkingScore}/100`, `${selected.competitors} Rivals`]
        };
      }

      if (q.includes("toul tom poung") || q.includes("ttp") || q.includes("compare")) {
        const bkk = scoredSites.find(s => s.district === "BKK1");
        const ttp = scoredSites.find(s => s.district === "Toul Tom Poung");
        return {
          text: `**BKK1 vs. Toul Tom Poung (TTP):**\n• **${bkk.name}** scores **${bkk.score}/100** with higher pedestrian density (${bkk.footTraffic.toLocaleString()}/day) and stronger weekday office spend, at **$${bkk.rent.toLocaleString()}/mo**.\n• **${ttp.name}** scores **${ttp.score}/100** and saves you **$${(bkk.rent - ttp.rent).toLocaleString()}/mo** in rent ($${ttp.rent.toLocaleString()}/mo) with lower direct competition (${ttp.competitors} vs ${bkk.competitors} rivals).`,
          chips: [`BKK1: ${bkk.score}/100`, `TTP: ${ttp.score}/100`, `Rent Delta: $${bkk.rent - ttp.rent}/mo`]
        };
      }

      if (q.includes("value") || q.includes("rent") || q.includes("traffic")) {
        const bestRatio = [...scoredSites].sort((a, b) => (b.footTraffic / b.rent) - (a.footTraffic / a.rent))[0];
        return {
          text: `On a pure **pedestrians-per-dollar** basis, **${bestRatio.name}** (${bestRatio.district}) delivers the strongest value at **${(bestRatio.footTraffic / bestRatio.rent).toFixed(2)} daily pedestrians per $1 of rent** (${bestRatio.footTraffic.toLocaleString()} daily footfall at $${bestRatio.rent.toLocaleString()}/mo).`,
          chips: [`Best Value: ${bestRatio.name}`, `$${bestRatio.rent}/mo`, `${bestRatio.footTraffic} daily footfall`]
        };
      }

      return {
        text: `**${top.name}** ranks #1 (${top.score}/100) ahead of **${runnerUp.name}** (${runnerUp.score}/100) because it aligns best with your **${state.profile.concept}** demographic fit (${top.demographics[state.profile.concept]}%) while staying ${top.withinBudget ? "comfortably inside" : "close to"} your $${state.profile.maxBudget.toLocaleString()}/mo lease ceiling.`,
        chips: [`#1 ${top.name} (${top.score})`, `#2 ${runnerUp.name} (${runnerUp.score})`]
      };
    }

    // Renders the chat into whichever panel(s) are mounted: the global
    // Copilot view (#chatMessages) and/or the project-workspace panel
    // (#projectChatMessages).
    function chatHistoryHTML(log) {
      return log.map(m => `
        <div class="chat-message ${m.role === "user" ? "user" : ""}">
          <div class="chat-bubble">
            ${m.text.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>")}
            ${m.chips ? `<div class="chat-evidence">${m.chips.map(c => `<span class="evidence-chip">${c}</span>`).join("")}</div>` : ""}
          </div>
        </div>`).join("");
    }

    function renderChat(scoredSites) {
      const log = getChatLog();
      initChatIfEmpty(scoredSites);
      const selected = scoredSites.find(s => s.id === state.selectedSiteId) || scoredSites[0];
      const focusLabel = `Active Focus: ${selected.name}`;
      const html = chatHistoryHTML(log);

      ["chatContextBadge", "projectChatBadge"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.textContent = focusLabel;
      });
      ["chatMessages", "projectChatMessages"].forEach((id) => {
        const body = document.getElementById(id);
        if (!body) return;
        body.innerHTML = html;
        body.scrollTop = body.scrollHeight;
      });
      syncChatModeControls();
    }

    // Keeps the mode toggle + suggestion chips consistent across both panels.
    function syncChatModeControls() {
      const mode = getChatMode();
      const label = mode === "preowner" ? "Mode: Pre-Owner" : "Mode: Business Owner";
      document.querySelectorAll(".chat-mode-toggle").forEach((b) => { b.textContent = label; });
      document.querySelectorAll(".chat-sug-owner").forEach((el) => el.classList.toggle("hidden", mode === "preowner"));
      document.querySelectorAll(".chat-sug-preowner").forEach((el) => el.classList.toggle("hidden", mode !== "preowner"));
    }

    function sendUserMessage(text) {
      const trimmed = String(text || "").trim();
      if (!trimmed) return;
      const scored = getScoredSites();
      const log = getChatLog();
      const mode = getChatMode();
      log.push({ role: "user", text: trimmed });
      const reply = mode === "preowner"
        ? generatePreownerReply(trimmed, scored)
        : generateCopilotReply(trimmed, scored);
      log.push({ role: "ai", text: reply.text, chips: reply.chips });
      persistChat();
      const activeProject = state.projects.find(p => p.id === state.activeProjectId);
      if (activeProject) logProjectActivity(activeProject, `Asked the copilot: "${trimmed.slice(0, 60)}${trimmed.length > 60 ? "…" : ""}"`);
      renderChat(scored);
    }

    function setChatMode(mode) {
      const next = mode === "preowner" ? "preowner" : "owner";
      state.chatMode = next;
      const p = getActiveProject();
      if (p) {
        p.chatMode = next;
        p.chatHistory = [];   // restart the project transcript
      } else {
        state.chatHistory = []; // restart the global transcript
      }
      persistChat();
      renderChat(getScoredSites());
      showToast(next === "preowner" ? "Copilot switched to pre-owner guidance" : "Copilot switched to business-owner mode");
    }

    // Phase 5: "Reset chat" clears the transcript for the current project
    // (or the global session log when no project is open).
    function resetChat() {
      const p = getActiveProject();
      if (p) p.chatHistory = [];
      else state.chatHistory = [];
      persistChat();
      renderChat(getScoredSites());
      if (p) logProjectActivity(p, "Reset the Copilot conversation");
      showToast(p ? "Copilot reset for this project" : "Copilot conversation reset");
    }

    

    // --- Persistence & Criteria Sync ---
    function syncCriteriaControls() {
      const p = state.profile;
      document.getElementById("criteriaBudgetSlider").value = p.maxBudget;
      document.getElementById("criteriaBudgetVal").textContent = `$${p.maxBudget.toLocaleString()}`;
      document.getElementById("criteriaTrafficSlider").value = p.trafficWeight;
      document.getElementById("criteriaTrafficVal").textContent = `${p.trafficWeight}/5`;
      document.getElementById("criteriaCompSlider").value = p.lowCompWeight;
      document.getElementById("criteriaCompVal").textContent = `${p.lowCompWeight}/5`;
      document.getElementById("criteriaParkingSelect").value = p.parkingNeed;

      document.querySelectorAll("#criteriaConceptChoices .choice").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.concept === p.concept);
      });

      // Save profile to localStorage
      storeSet("urbanProfile", JSON.stringify(p));
    }

    function syncFilterControls() {
      const sf = document.getElementById("sortFilter");
      const rf = document.getElementById("radiusFilter");
      const search = document.getElementById("globalSearchInput");
      document.querySelectorAll(".district-filter").forEach((el) => { if (state.filters.district) el.value = state.filters.district; });
      document.querySelectorAll(".budget-filter").forEach((el) => { if (state.filters.budget) el.value = state.filters.budget; });
      if (sf && state.filters.sort) sf.value = state.filters.sort;
      if (rf && state.filters.radius) rf.value = String(state.filters.radius);
      if (search && state.filters.search) search.value = state.filters.search;
      document.querySelectorAll("#mapLayerToggle button").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.mapfilter === (state.filters.mapLayer || "all"));
      });
      if (typeof syncMapToggleButtons === "function") syncMapToggleButtons();
      renderMapFilterPills();
    }

    function persistWorkingSet() {
      storeSet("urbanSavedIds", JSON.stringify(state.savedIds));
      storeSet("urbanCompareIds", JSON.stringify(state.compareIds));
      storeSet("urbanSavedNotes", JSON.stringify(state.savedNotes));
    }

    function loadWorkingSet() {
      try {
        const saved = JSON.parse(storeGet("urbanSavedIds", "null"));
        if (Array.isArray(saved)) state.savedIds = saved.filter(id => RAW_SITES.some(s => s.id === id));
      } catch (e) { /* ignore corrupt shortlist */ }
      try {
        const cmp = JSON.parse(storeGet("urbanCompareIds", "null"));
        if (Array.isArray(cmp)) state.compareIds = cmp.filter(id => RAW_SITES.some(s => s.id === id)).slice(0, 3);
      } catch (e) { /* ignore corrupt compare queue */ }
      try {
        const notes = JSON.parse(storeGet("urbanSavedNotes", "null"));
        if (notes && typeof notes === "object" && !Array.isArray(notes)) state.savedNotes = notes;
      } catch (e) { /* ignore corrupt notes */ }
    }

    function loadFilters() {
      try {
        const f = JSON.parse(storeGet("urbanFilters", "null"));
        if (f && typeof f === "object") {
          const radius = Number(f.radius);
          Object.assign(state.filters, f);
          // Radius is constrained to the radii the scoring bundle actually
          // carries; anything else makes every factor fall back to missing.
          const bundle = getFactorBundle();
          const allowed = (bundle && bundle.radii) || [500, 1000, 2000];
          state.filters.radius = allowed.indexOf(radius) > -1 ? radius : (allowed[0] || 500);
        }
      } catch (e) { /* ignore corrupt filters */ }
    }

    function storeFilters() { persistFilters(); }
    function isEmail(value) {
      return /^[^\s@]+@[^\s@]+$/.test(String(value).trim());
    }

    function isEmail(value) {
      return /^[^\s@]+@[^\s@]+$/.test(String(value).trim());
    }

    function persistProfile() {
      storeSet("urbanProfile", JSON.stringify(state.profile));
    }



    // Persistence goes through the per-user storage adapter (js/core/storage.js):
    // every key except the session identity is namespaced to the signed-in user.
    function storeGet(key, fallback) { return US.storage.get(key, fallback); }
    function storeSet(key, value) { US.storage.set(key, value); }
    function storeRemove(key) { US.storage.remove(key); }
    // Businesses live in the per-user repository (js/core/business.js). Older code still reads the
    // flat shape, so hand it the legacy projection. No sample business is ever seeded.
    function loadBusinesses() {
      try {
        US.business.migrateLegacy();
        return US.business.list().map(US.business.toLegacy);
      } catch (e) { return []; }
    }
    function loadProjects() {
      try { const value = JSON.parse(storeGet("urbanProjects", "[]")); return Array.isArray(value) ? value : []; }
      catch (e) { return []; }
    }
    function saveProjects() {
      storeSet("urbanProjects", JSON.stringify(state.projects || []));
    }
    function createProject(name, description, businessId) {
      const project = {
        id: "project-" + Date.now(),
        name: name,
        description: description || "",
        status: "draft",
        businessId: businessId || state.activeBusinessId || null,
        weights: {
          trafficWeight: state.profile.trafficWeight,
          lowCompWeight: state.profile.lowCompWeight,
          parkingNeed: state.profile.parkingNeed
        },
        savedIds: [],
        compareIds: [],
        notes: "",
        history: [],
        filters: null,
        createdAt: new Date().toISOString()
      };
      state.projects.push(project);
      state.activeProjectId = project.id;
      saveProjects();
      logProjectActivity(project, "Created research project “" + name + "”");
      return project;
    }
    function getActiveProject() {
      return (state.projects || []).find((project) => project.id === state.activeProjectId) || null;
    }
    let phase1ConfirmHandler = null;
    function openPhase1Confirm(title, message, onConfirm) {
      const modal = document.getElementById("phase1ConfirmModal");
      const titleEl = document.getElementById("phase1ConfirmTitle");
      const messageEl = document.getElementById("phase1ConfirmMessage");
      if (!modal) return;
      titleEl.textContent = title;
      messageEl.textContent = message;
      phase1ConfirmHandler = onConfirm;
      modal.classList.remove("hidden");
      document.getElementById("phase1ConfirmCancel").focus();
    }
    function loadActivity() {
      try { const value = JSON.parse(storeGet("urbanActivity", "[]")); return Array.isArray(value) ? value : []; }
      catch (e) { return []; }
    }
    function persistWorkingSet() {
      storeSet("urbanCompareIds", JSON.stringify(state.compareIds));
      storeSet("urbanSavedIds", JSON.stringify(state.savedIds));
      storeSet("urbanSavedNotes", JSON.stringify(state.savedNotes));
    }
    function persistFilters() {
      storeSet("urbanFilters", JSON.stringify(state.filters));
    }
    function logActivity(type, text) {
      state.activity.unshift({ type: type, text: text, at: new Date().toISOString() });
      state.activity = state.activity.slice(0, 30);
      storeSet("urbanActivity", JSON.stringify(state.activity));
    }

    const PHASE1_VIEWS = new Set([
      "overview", "explore", "compare", "saved", "copilot",
      "criteria", "research", "analytics", "settings", "businesses", "business"
    ]);
    const VIEW_LABELS = {
      overview: "Location Feasibility Overview",
      explore: "Explore & Map",
      compare: "Compare Sites",
      saved: "Saved Shortlist",
      copilot: "AI Site Copilot",
      criteria: "Scoring Criteria",
      research: "My Research",
      analytics: "Analytics",
      settings: "Settings",
      businesses: "My Businesses",
      business: "Business workspace"
    };

    function updatePhase1Chrome(viewName) {
      document.querySelectorAll("[data-nav]").forEach((element) => {
        if (!element.classList.contains("nav-item")) return;
        const active = element.dataset.nav === viewName;
        element.classList.toggle("active", active);
        if (active) element.setAttribute("aria-current", "page");
        else element.removeAttribute("aria-current");
      });

      document.querySelectorAll(".wf-step").forEach((step) => {
        step.classList.remove("done", "current");
      });
      const wfMap = {
        overview: "wfStep1",
        explore: "wfStep2",
        compare: "wfStep3",
        copilot: "wfStep4"
      };
      const wfId = wfMap[viewName];
      if (wfId) {
        const step = document.getElementById(wfId);
        if (step) step.classList.add("current");
      }

      const compareCount = document.getElementById("navCompareCount");
      const savedCount = document.getElementById("navSavedCount");
      const siteCount = document.getElementById("navSiteCount");
      const projectCount = document.getElementById("navProjectCount");
      if (compareCount) compareCount.textContent = (state.compareIds || []).length;
      if (savedCount) savedCount.textContent = (state.savedIds || []).length;
      if (siteCount) {
        let count = 8;
        if (typeof getScoredSites === "function") {
          count = getScoredSites().length;
        }
        siteCount.textContent = count;
      }
      if (projectCount) projectCount.textContent = (state.projects || []).length;

      const projectName = document.querySelector(".project-name");
      const businessType = document.querySelector(".business-type");
      if (projectName) projectName.textContent = state.activeProjectId ? "Research Project" : "New Project";
      {
        const ab = US.business.get(US.business.getActiveId());
        const at = ab ? US.types.get(ab.typeId) : null;
        if (businessType) businessType.textContent = at ? at.label : "";
        if (projectName && !state.activeProjectId) projectName.textContent = ab ? ab.name : "No business yet";
      }

      ["renameProjectBtn", "duplicateProjectBtn", "archiveProjectBtn", "deleteProjectBtn"].forEach((id) => {
        const button = document.getElementById(id);
        if (button) button.disabled = !state.activeProjectId;
      });
    }

    function switchView(viewName, options) {
      const normalized = PHASE1_VIEWS.has(viewName) ? viewName : "overview";
      const settings = options || {};
      state.view = normalized;
      storeSet("urbanView", normalized);

      document.querySelectorAll(".app-view").forEach((view) => view.classList.add("hidden"));
      // Leaving for another view must dismiss the full-screen welcome overlay,
      // otherwise it sits above the header (z-index 101) and traps every click.
      const welcomeOverlay = document.getElementById("welcomeScreen");
      if (welcomeOverlay) welcomeOverlay.classList.add("hidden");
      const target = document.getElementById(normalized === "businesses"
        ? "businessesScreen"
        : "view-" + normalized);
      if (target) target.classList.remove("hidden");
      if (normalized === "explore" && typeof mainMap !== "undefined" && mainMap) {
        window.requestAnimationFrame(() => { mainMap.invalidateSize(); });
      }

      updatePhase1Chrome(normalized);
      try { updateTopContext(); } catch (e) { /* chrome not ready yet */ }
      try { document.dispatchEvent(new CustomEvent("us:view", { detail: { view: normalized } })); } catch (e) { /* old browser */ }
      if (!settings.historyOnly) {
        try { history.pushState({ view: normalized }, "", "#view-" + normalized); } catch (e) {}
      }

      const announcer = document.getElementById("viewAnnouncer");
      if (announcer) announcer.textContent = "Opened " + (VIEW_LABELS[normalized] || normalized);
      // Close the mobile sidebar after navigating from it
      const sidebarEl = document.getElementById("sidebar");
      if (sidebarEl && sidebarEl.classList.contains("open")) {
        sidebarEl.classList.remove("open");
        document.querySelectorAll("#mobileMenuBtn, #sidebarToggleBtn").forEach((btn) => {
          if (btn) btn.setAttribute("aria-expanded", "false");
        });
      }
      if (!settings.skipFocus) {
        window.requestAnimationFrame(() => {
          const heading = target && target.querySelector("h1, h2");
          if (heading) {
            if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
            heading.focus({ preventScroll: true });
            target.scrollIntoView({ block: "start", behavior: "smooth" });
          }
        });
      }
    }
    window.switchView = switchView;

    document.querySelectorAll("[data-nav]").forEach((element) => {
      element.addEventListener("click", (event) => {
        if (element.tagName === "A") event.preventDefault();
        switchView(element.dataset.nav);
      });
    });

    window.addEventListener("popstate", () => {
      const match = String(location.hash).match(/^#(?:view-|)([a-z-]+)$/);
      switchView(match ? match[1] : storeGet("urbanView", "overview"), { historyOnly: true, skipFocus: false });
    });

    window.addEventListener("hashchange", () => {
      const match = String(location.hash).match(/^#(?:view-|)([a-z-]+)$/);
      if (match && PHASE1_VIEWS.has(match[1])) {
        switchView(match[1], { historyOnly: true });
      }
    });

    const phase1ConfirmCancel = document.getElementById("phase1ConfirmCancel");
    const phase1ConfirmOk = document.getElementById("phase1ConfirmOk");
    if (phase1ConfirmCancel) phase1ConfirmCancel.addEventListener("click", () => {
      phase1ConfirmHandler = null;
      document.getElementById("phase1ConfirmModal").classList.add("hidden");
    });
    if (phase1ConfirmOk) phase1ConfirmOk.addEventListener("click", () => {
      const handler = phase1ConfirmHandler;
      phase1ConfirmHandler = null;
      document.getElementById("phase1ConfirmModal").classList.add("hidden");
      if (typeof handler === "function") handler();
    });

    document.querySelectorAll(".district-filter").forEach((select) => {
      select.addEventListener("change", () => {
        state.filters.district = select.value;
        persistFilters();
        document.querySelectorAll(".district-filter").forEach((item) => { item.value = select.value; });
        renderAll();
      });
    });
    document.querySelectorAll(".budget-filter").forEach((select) => {
      select.addEventListener("change", () => {
        state.filters.budget = select.value;
        persistFilters();
        document.querySelectorAll(".budget-filter").forEach((item) => { item.value = select.value; });
        renderAll();
      });
    });

    // --- Phase 4: search, sort, radius, map layer pills, map toggles ---
    const globalSearchInput = document.getElementById("globalSearchInput");
    if (globalSearchInput) {
      let searchDebounce = null;
      globalSearchInput.addEventListener("input", () => {
        clearTimeout(searchDebounce);
        searchDebounce = setTimeout(() => {
          state.filters.search = globalSearchInput.value.trim();
          persistFilters();
          renderAll();
        }, 180);
      });
    }

    const sortFilter = document.getElementById("sortFilter");
    if (sortFilter) sortFilter.addEventListener("change", () => {
      state.filters.sort = sortFilter.value;
      persistFilters();
      renderAll();
    });

    const radiusFilter = document.getElementById("radiusFilter");
    if (radiusFilter) radiusFilter.addEventListener("change", () => {
      const value = Number(radiusFilter.value);
      const bundle = getFactorBundle();
      const allowed = (bundle && bundle.radii) || [500, 1000, 2000];
      state.filters.radius = allowed.indexOf(value) > -1 ? value : allowed[0];
      persistFilters();
      renderAll();
      showToast("Catchment radius: " + state.filters.radius + " m");
    });

    document.querySelectorAll("#mapLayerToggle button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filters.mapLayer = btn.dataset.mapfilter || "all";
        persistFilters();
        renderAll();
      });
    });

    const searchToggleBtn = document.getElementById("searchToggleBtn");
    if (searchToggleBtn) searchToggleBtn.addEventListener("click", () => {
      const wrap = document.getElementById("topSearch");
      const expanded = wrap ? wrap.classList.toggle("expanded") : false;
      searchToggleBtn.setAttribute("aria-expanded", String(expanded));
      if (expanded && globalSearchInput) globalSearchInput.focus();
    });

    const recenterMapBtn = document.getElementById("recenterMapBtn");
    if (recenterMapBtn) recenterMapBtn.addEventListener("click", () => {
      if (mainMap) mainMap.setView([11.5585, 104.9225], 13);
      showToast("Map centered on Phnom Penh");
    });

    // Mobile / narrow-viewport sidebar toggle (both triggers share one state)
    function toggleSidebar() {
      const sidebar = document.getElementById("sidebar");
      if (!sidebar) return;
      const open = sidebar.classList.toggle("open");
      document.querySelectorAll("#mobileMenuBtn, #sidebarToggleBtn").forEach((btn) => {
        if (btn) btn.setAttribute("aria-expanded", String(open));
      });
      if (open) {
        const firstNavItem = sidebar.querySelector(".nav-item");
        if (firstNavItem) firstNavItem.focus();
      }
    }
    ["mobileMenuBtn", "sidebarToggleBtn"].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.addEventListener("click", toggleSidebar);
    });
    // ---- Modal accessibility (restored) ----------------------------------
    // Every .modal-backdrop gets role=dialog / aria-modal, closes on Escape,
    // closes on backdrop click, and traps Tab focus inside the open dialog.
    const MODAL_DISMISS = {
      authModal: "closeAuth",
      signUpModal: "closeAuth",
      onboardingModal: "closeOnboarding",
      reportModal: "closeReportModal",
      phase1ConfirmModal: "closePhase1Confirm"
    };
    const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    function closeOnboarding() {
      const m = document.getElementById("onboardingModal");
      if (m) m.classList.add("hidden");
    }
    function closePhase1Confirm() {
      phase1ConfirmHandler = null;
      const m = document.getElementById("phase1ConfirmModal");
      if (m) m.classList.add("hidden");
    }

    function openModal() {
      const list = Object.keys(MODAL_DISMISS);
      for (let i = list.length - 1; i >= 0; i--) {
        const el = document.getElementById(list[i]);
        if (el && !el.classList.contains("hidden")) return el;
      }
      return null;
    }

    function dismissModal(id) {
      const fn = MODAL_DISMISS[id];
      if (fn && typeof window[fn] === "function") window[fn]();
      else {
        const el = document.getElementById(id);
        if (el) el.classList.add("hidden");
      }
    }

    function wireModalA11y() {
      Object.keys(MODAL_DISMISS).forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        if (!el.getAttribute("role")) el.setAttribute("role", "dialog");
        el.setAttribute("aria-modal", "true");
        // Backdrop click closes only when the click landed on the backdrop
        // itself, never on the card floating above it.
        el.addEventListener("mousedown", (e) => {
          if (e.target === el) dismissModal(el.id);
        });
      });
    }
    wireModalA11y();

    document.addEventListener("keydown", (e) => {
      const modal = openModal();
      if (!modal) return;

      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        dismissModal(modal.id);
        return;
      }

      if (e.key === "Tab") {
        const nodes = Array.from(modal.querySelectorAll(FOCUSABLE))
          .filter(n => n.offsetParent !== null || n === document.activeElement);
        if (nodes.length === 0) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        } else if (!modal.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        // A modal owns Escape while it is open (handled above).
        if (openModal()) return;
        const sidebar = document.getElementById("sidebar");
        if (sidebar && sidebar.classList.contains("open")) toggleSidebar();
      }
    });
    document.querySelectorAll("#sidebar .nav-item").forEach((item) => {
      item.addEventListener("click", () => {
        const sidebar = document.getElementById("sidebar");
        if (sidebar && sidebar.classList.contains("open")) toggleSidebar();
      });
    });

    function syncMapToggleButtons() {
      const radiusBtn = document.getElementById("radiusCirclesBtn");
      const poiBtn = document.getElementById("poiToggleBtn");
      if (radiusBtn) {
        const on = state.filters.showRadiusCircles !== false;
        radiusBtn.setAttribute("aria-pressed", String(on));
        radiusBtn.style.opacity = on ? "1" : "0.55";
      }
      if (poiBtn) {
        const on = state.filters.showPois !== false;
        poiBtn.setAttribute("aria-pressed", String(on));
        poiBtn.style.opacity = on ? "1" : "0.55";
      }
    }

    const radiusCirclesBtn = document.getElementById("radiusCirclesBtn");
    if (radiusCirclesBtn) radiusCirclesBtn.addEventListener("click", () => {
      state.filters.showRadiusCircles = state.filters.showRadiusCircles === false;
      persistFilters();
      syncMapToggleButtons();
      renderMapMarkers(getScoredSites());
      showToast(state.filters.showRadiusCircles === false ? "Radius rings hidden" : "Radius rings shown (500 / 1000 / 2000 m)");
    });

    const poiToggleBtn = document.getElementById("poiToggleBtn");
    if (poiToggleBtn) poiToggleBtn.addEventListener("click", () => {
      state.filters.showPois = state.filters.showPois === false;
      persistFilters();
      syncMapToggleButtons();
      renderMapMarkers(getScoredSites());
      showToast(state.filters.showPois === false ? "OSM POI layer hidden" : "OSM POI layer shown");
    });

    function renderAll() {
      // Score once per render pass; every renderer consumes the same array.
      const scoredSites = getScoredSites();
      updatePhase1Chrome(state.view || "overview");
      updateTopContext();
      if (US.ui.sites) US.ui.sites.renderDash();
      if (typeof renderBusinesses === "function") renderBusinesses();
    loadWorkingSet();
    loadFilters();
    syncFilterControls();
    syncCriteriaControls();
    if (typeof initMaps === "function") initMaps();
      if (typeof renderOverview === "function") renderOverview(scoredSites);
      if (typeof renderExplore === "function") renderExplore(scoredSites);
      if (typeof renderCompare === "function") renderCompare(scoredSites);
      if (typeof renderSaved === "function") renderSaved(scoredSites);
      if (typeof renderChat === "function") renderChat(scoredSites);
      if (typeof renderMapMarkers === "function") renderMapMarkers(scoredSites);
      if (typeof renderMapFilterPills === "function") renderMapFilterPills();
      if (typeof renderResearch === "function") renderResearch();
      if (typeof renderAnalytics === "function") renderAnalytics();
      if (typeof renderSettings === "function") renderSettings();
      if (typeof renderRecentActivity === "function") renderRecentActivity();
      // (legacy initCharts() removed: it appended an unstyled sample-score block under every view; real analytics arrive in Phase D)
    }

      document.getElementById("sendChatBtn").addEventListener("click", () => {
        const input = document.getElementById("chatInput");
        sendUserMessage(input.value);
        input.value = "";
      });

      document.getElementById("chatInput").addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          sendUserMessage(e.target.value);
          e.target.value = "";
        }
      });

      // Bind both owner and pre-owner suggestion chip sets (pre-owner chips
      // were previously unwired and did nothing when clicked).
      document.querySelectorAll(".chat-sug-owner button, .chat-sug-preowner button").forEach(btn => {
        btn.addEventListener("click", () => sendUserMessage(btn.dataset.prompt));
      });

      // Phase 5: "Reset chat" clears the current transcript.
      const resetChatBtn = document.getElementById("resetChatBtn");
      if (resetChatBtn) resetChatBtn.addEventListener("click", resetChat);

      // Reset Sample Data. NOTE: the analysis radius is part of the scoring
      // contract, not sample data -- wiping it left every factor `missing`.
      document.getElementById("resetSampleBtn").addEventListener("click", () => {
        state.profile = { concept: "Specialty Café", maxBudget: 2500, trafficWeight: 4, lowCompWeight: 3, parkingNeed: "moderate" };
        state.compareIds = ["bkk1-st282", "ttp-st155"];
        state.savedIds = ["bkk1-st282", "tk-st315"];
        state.savedNotes = {
          "bkk1-st282": "Visited Tuesday 8:30 AM — strong commuter queue next door. Check landlord 3-year lease cap.",
          "tk-st315": "Great car parking and wide glass frontage. Negotiating 1-month fit-out grace period."
        };
        state.filters = Object.assign({}, state.filters, {
          district: "all", budget: "all", sort: "score", search: "", mapLayer: "all", mapConcept: "all"
        });
        const bundle = getFactorBundle();
        const allowedRadii = (bundle && bundle.radii) || [500, 1000, 2000];
        if (allowedRadii.indexOf(state.filters.radius) === -1) {
          state.filters.radius = (bundle && bundle.default_radius) || allowedRadii[0];
        }
        persistWorkingSet();
        persistFilters();
        syncCriteriaControls();
        syncFilterControls();
        renderAll();
        showToast("Reset to default Phnom Penh sample dataset");
      });

    // Authentication modal functionality
    const authModal = document.getElementById("authModal");
    const signUpModal = document.getElementById("signUpModal");
    const signOutBtn = document.getElementById("signOutBtn");
    const showSignUp = document.getElementById("showSignUp");
    const showSignIn = document.getElementById("showSignIn");
    const authClose = document.getElementById("authClose");
    const signUpClose = document.getElementById("signUpClose");
    const signInSubmit = document.getElementById("signInSubmit");
    const signUpSubmit = document.getElementById("signUpSubmit");
    const googleSignIn = document.getElementById("googleSignIn");
    const googleSignUp = document.getElementById("googleSignUp");
    const authEmail = document.getElementById("authEmail");
    const authPassword = document.getElementById("authPassword");

    function openSignIn() {
      if (signUpModal) signUpModal.classList.add("hidden");
      if (authModal) authModal.classList.remove("hidden");
      setTimeout(() => { if (authEmail) authEmail.focus(); }, 60);
    }

    function openSignUp() {
      const typed = authEmail ? authEmail.value.trim() : "";
      const upEmail = document.getElementById("signUpEmail");
      if (upEmail && typed && !upEmail.value) upEmail.value = typed;
      if (authModal) authModal.classList.add("hidden");
      if (signUpModal) signUpModal.classList.remove("hidden");
    }

    function closeAuth() {
      if (authModal) authModal.classList.add("hidden");
      if (signUpModal) signUpModal.classList.add("hidden");
    }

    // Sign In is the default screen
    if (signUpModal) signUpModal.classList.add("hidden");
    openSignIn();

    if (authClose) authClose.addEventListener("click", closeAuth);
    if (signUpClose) signUpClose.addEventListener("click", closeAuth);

    // P0 fix #9: dead "Forgot your password?" link -> functional demo action
    const forgotPasswordLink = document.getElementById("forgotPasswordLink");
    if (forgotPasswordLink) forgotPasswordLink.addEventListener("click", (e) => {
      e.preventDefault();
      showToast("Password reset needs an email service, which this prototype does not have. Create a new account with a different email if you are locked out.");
    });

    // Open sign up from sign in
    if (showSignUp) {
      showSignUp.addEventListener("click", (e) => {
        e.preventDefault();
        openSignUp();
      });
    }

    // Open sign in from sign up
    if (showSignIn) {
      showSignIn.addEventListener("click", (e) => {
        e.preventDefault();
        openSignIn();
      });
    }

    // Shared completion helpers
    function updateAccountActionLabel() {
      if (!signOutBtn) return;
      const label = state.isLoggedIn ? "Sign out" : "Sign in";
      signOutBtn.setAttribute("aria-label", label);
      signOutBtn.title = label;
      const nameEl = document.querySelector(".user-chip .user-name");
      const roleEl = document.querySelector(".user-chip .user-role");
      if (state.isLoggedIn) {
        const initials = String(state.userName || state.userEmail).trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("") || "U";
        signOutBtn.textContent = initials;
        if (nameEl) nameEl.textContent = state.userName || state.userEmail;
        if (roleEl) roleEl.textContent = ({ free: "Free plan", pro: "Pro plan", team: "Team plan" })[state.plan] || "Free plan";
      } else {
        signOutBtn.textContent = "?";
        if (nameEl) nameEl.textContent = "Not signed in";
        if (roleEl) roleEl.textContent = "Sign in to save your work";
      }
    }

    function showWelcome(name) {
      closeAuth();
      updateAccountActionLabel();
      const welcome = document.getElementById("welcomeScreen");
      if (welcome) welcome.classList.remove("hidden");
      showToast(name);
      syncCriteriaControls();
      renderAll();
    }

    function signOut() {
      state.isLoggedIn = false;
      state.userEmail = "";
      state.userName = "";
      state.activeBusinessId = null;
      state.activeProjectId = null;
      state.profile = { concept: "Specialty Café", maxBudget: 2500, trafficWeight: 4, lowCompWeight: 3, parkingNeed: "moderate" };
      updateAccountActionLabel();
      storeRemove("userEmail");
      storeRemove("userName");

      const welcome = document.getElementById("welcomeScreen");
      const businessesScreen = document.getElementById("businessesScreen");
      if (welcome) welcome.classList.add("hidden");
      if (businessesScreen) businessesScreen.classList.add("hidden");
      // Clear hardcoded user role chip on sign-out
      const roleChip = document.querySelector(".user-role");
      if (roleChip) roleChip.textContent = "";
      const chipName = document.querySelector(".user-chip .user-name");
      if (chipName) chipName.textContent = "Sign in";
      document.querySelectorAll(".app-view").forEach((view) => view.classList.add("hidden"));
      switchView("overview", { historyOnly: false, skipFocus: true });
      renderAll();
      closeAuth();
      // In-memory state belongs to the user who just left; reload so the next
      // session is rebuilt purely from its own namespace (no cross-user leakage).
      US.flash.set("toast", "Signed out successfully.");
      location.reload();
    }

    if (signOutBtn) {
      signOutBtn.addEventListener("click", () => {
        if (state.isLoggedIn) signOut();
        else openSignIn();
      });
    }

    // ---- sign in / sign up (js/core/auth.js) ----
    const AUTH_FIELDS_IN = { email: "authEmail", password: "authPassword" };
    const AUTH_FIELDS_UP = { name: "signUpName", email: "signUpEmail", password: "signUpPassword", confirm: "signUpConfirm" };
    let authBusy = false;

    function setAuthError(boxId, message, fields, focusId) {
      const box = document.getElementById(boxId);
      if (box) { box.textContent = message || ""; box.hidden = !message; }
      Object.keys(fields).forEach((k) => {
        const input = document.getElementById(fields[k]);
        if (input) input.setAttribute("aria-invalid", "false");
      });
      if (message && focusId) {
        const bad = document.getElementById(focusId);
        if (bad) { bad.setAttribute("aria-invalid", "true"); bad.focus(); }
      }
    }

    // Identity changes reload the page so in-memory state is rebuilt from this user's namespace only.
    function enterSession(result, welcomeText) {
      storeSet("userEmail", result.email);
      storeSet("userName", result.name);
      US.storage.accounts.touch(result.email);
      US.flash.set("welcome", welcomeText);
      location.reload();
    }

    async function submitSignIn() {
      if (authBusy) return;
      authBusy = true; signInSubmit.disabled = true;
      setAuthError("signInError", "", AUTH_FIELDS_IN);
      try {
        const r = await US.auth.login({ email: authEmail.value, password: authPassword.value });
        if (!r.ok) {
          setAuthError("signInError", r.error, AUTH_FIELDS_IN, AUTH_FIELDS_IN[r.field] || "authEmail");
          return;
        }
        enterSession(r, "Welcome back, " + r.name + "!");
      } catch (e) {
        setAuthError("signInError", "Something went wrong signing in. Please try again.", AUTH_FIELDS_IN);
      } finally { authBusy = false; signInSubmit.disabled = false; }
    }

    async function submitSignUp() {
      if (authBusy) return;
      authBusy = true; signUpSubmit.disabled = true;
      setAuthError("signUpError", "", AUTH_FIELDS_UP);
      try {
        const input = {
          name: document.getElementById("signUpName").value, email: document.getElementById("signUpEmail").value,
          password: document.getElementById("signUpPassword").value, confirm: document.getElementById("signUpConfirm").value
        };
        const r = await US.auth.register(input);
        if (!r.ok) {
          setAuthError("signUpError", r.error, AUTH_FIELDS_UP, AUTH_FIELDS_UP[r.field] || "signUpEmail");
          return;
        }
        enterSession(r, "Account created. Welcome, " + r.name + "!");
      } catch (e) {
        setAuthError("signUpError", "Something went wrong creating the account. Please try again.", AUTH_FIELDS_UP);
      } finally { authBusy = false; signUpSubmit.disabled = false; }
    }

    if (signInSubmit) signInSubmit.addEventListener("click", submitSignIn);
    if (signUpSubmit) signUpSubmit.addEventListener("click", submitSignUp);

    // Enter key submits the active form
    function bindEnter(inputId, submitId) {
      const input = document.getElementById(inputId);
      const submit = document.getElementById(submitId);
      if (!input || !submit) return;
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          submit.click();
        }
      });
    }
    bindEnter("authEmail", "signInSubmit");
    bindEnter("authPassword", "signInSubmit");
    bindEnter("signUpName", "signUpSubmit");
    bindEnter("signUpConfirm", "signUpSubmit");
    bindEnter("signUpEmail", "signUpSubmit");
    bindEnter("signUpPassword", "signUpSubmit");

    // Get Started button — now opens the 5-step Profile Wizard.
    // (Previous handler showed the raw businesses screen; that screen remains
    // reachable from Settings → Account → Business Profiles.)

    // Add Business — now opens the 5-step Profile Wizard (prompt() removed)
    // Wizard consolidated into onboardingModal; openWizard removed

    // Render businesses list across Overview Dashboard & Business Management section
    function renderBusinesses() {
      US.ui.businesses.render();
    }
    const renderBusinessesList = renderBusinesses;

    function evaluateLocation(bizId) {
      let businesses = loadBusinesses();
      const biz = businesses.find(b => b.id === bizId);
      if (!biz) return;
      
      state.activeBusinessId = bizId;
      state.profile = {
        concept: biz.concept,
        maxBudget: biz.maxBudget,
        trafficWeight: biz.trafficWeight,
        lowCompWeight: biz.lowCompWeight,
        parkingNeed: biz.parkingNeed || "moderate"
      };
      storeSet("urbanProfile", JSON.stringify(state.profile));
      const existing = (state.projects || []).find((project) =>
        project.businessId === bizId && project.status !== "archived"
      );
      const project = existing || createProject(
        biz.name + " — Location Research",
        "Location research for " + biz.name,
        bizId
      );
      state.activeProjectId = project.id;
      saveProjects();
      syncCriteriaControls();
      renderResearch();
      renderBusinesses();
      renderAll();
      switchView("explore");
      
      showToast("Research project opened for " + biz.name);
    }

    function selectBusiness(bizId) { US.ui.businesses.activate(bizId); }
    function removeBusiness(bizId) { US.ui.businesses.remove(bizId); }

    // Generate business report
    function generateReport() {
      const businesses = loadBusinesses();
      const activeBiz = businesses.find(b => b.id === state.activeBusinessId);
      const concept = state.profile.concept;
      const maxBudget = state.profile.maxBudget;
      // Single source of truth: the same frozen-model evaluation used by the
      // map, the explore list and the compare view (no duplicate scoring).
      const scoredSites = getScoredSites();
      const radius = state.filters.radius;

      let report = 'UrbanScope Business Report\n';
      report += '========================\n';
      report += 'Generated: ' + new Date().toLocaleDateString() + '\n\n';
      report += 'Scoring configuration: ' + SCORE_MODEL.id + ' (' + SCORE_MODEL.formula + ')\n';
      report += 'Analysis radius: ' + radius + ' m\n';
      report += 'Suitability score only - not a probability of success.\n\n';
      report += 'Active Business: ' + (activeBiz ? activeBiz.name : 'None') + '\n';
      report += 'Profile Concept: ' + concept + '\n';
      report += 'Max Monthly Budget: $' + maxBudget.toLocaleString() + '/mo (filter + KPI, not a scoring factor)\n';
      report += 'Profile preferences: traffic ' + state.profile.trafficWeight + '/5, competition ' +
                state.profile.lowCompWeight + '/5, parking ' + state.profile.parkingNeed +
                ' (narrative only - scoring weights are frozen)\n\n';

      report += 'Your Businesses:\n';
      if (businesses.length > 0) {
        businesses.forEach(biz => {
          report += '- ' + biz.name + ' (' + biz.concept + ') - Created: ' + new Date(biz.createdAt).toLocaleDateString() + '\n';
        });
      } else {
        report += '  (No businesses yet)\n';
      }
      report += '\n';

      report += 'Suitability Score Summary (Top 8 Phnom Penh Locations):\n';
      report += '------------------------------------------------\n';
      scoredSites.forEach((site, i) => {
        report += (i + 1) + '. ' + site.name + ' (' + site.district + ') - Score: ' + site.score + '/100\n';
        report += '   Confidence: ' + site.confidenceLabel + ' (' + site.dataMix + ') - ' + site.confidenceReason + '\n';
        report += '   Rent: $' + site.rent.toLocaleString() + '/mo | Budget fit KPI: ' + site.budgetFit + '/100\n';
        site.factors.forEach(f => {
          const val = f.status === 'missing' ? 'MISSING' : f.value + '/100';
          report += '   - ' + f.label + ': ' + val + ' x ' + Math.round(f.effWeight * 100) +
                    '% = ' + f.contribution.toFixed(1) + ' [' + f.status + '] ' + f.evidence + '\n';
        });
      });
      report += '\n';

      report += 'Recommendation:\n';
      const topSite = scoredSites[0];
      report += '• Top recommendation: ' + topSite.name + ' in ' + topSite.district +
                ' with suitability score ' + topSite.score + '/100 (' + topSite.confidenceLabel + ' confidence)\n';
      if (topSite.missingFactors.length) {
        report += '• Missing evidence: ' + topSite.missingFactors.join(', ') +
                  ' - excluded from the sum, remaining weights renormalised.\n';
      }

      const reportContent = document.getElementById('reportContent');
      if (reportContent) {
        reportContent.innerHTML = report.replace(/\n/g, '<br>');
        reportContent.style.display = 'block';
      }
      showToast('Report generated for ' + concept);
    }
    
    // Download report as text file
    function downloadReport() {
      const contentElement = document.getElementById('reportContent');
      if (!contentElement || !contentElement.innerText.trim()) {
        showToast('No report to download. Generate a report first.');
        return;
      }
      const content = contentElement.innerText;
      const blob = new Blob([content], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'UrbanScope_Business_Report_' + new Date().toISOString().split('T')[0] + '.txt';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Report downloaded successfully');
    }
    
    // Open report modal
    function openReportModal() {
      const modal = document.getElementById('reportModal');
      if (modal) modal.classList.remove('hidden');
      generateReport();
    }
    
    // Close report modal
    function closeReportModal() {
      const modal = document.getElementById('reportModal');
      if (modal) modal.classList.add('hidden');
    }
    
    // Filter map markers by business concept
    function filterMapByConcept(concept) {
      // The header pills are a VIEW filter, so they re-render the map through
      // the normal pipeline. Recolouring stale Leaflet layers cannot work here
      // because the previous bug read window.urbanScopeMap, which is never set.
      state.filters.mapConcept = concept;
      storeFilters();
      renderAll();
    }

    UrbanScope.clearConceptFilter = function () {
      filterMapByConcept("all");
      showToast("Concept filter cleared — all sites shown");
    };

    // ---- Public site actions (bound from inline onclick handlers) ---------
    UrbanScope.selectSite = function (id) {
      state.selectedSiteId = id;
      renderAll();
      const s = RAW_SITES.find(x => x.id === id);
      if (s && mainMap) mainMap.panTo([s.lat, s.lng], { animate: true });
    };

    UrbanScope.selectAndExplore = function (id) {
      state.selectedSiteId = id;
      switchView("explore");
      const s = RAW_SITES.find(x => x.id === id);
      if (s && mainMap) setTimeout(() => mainMap.setView([s.lat, s.lng], 14), 80);
    };

    UrbanScope.toggleSave = function (id, e) {
      if (e) e.stopPropagation();
      const s = RAW_SITES.find(x => x.id === id);
      const idx = state.savedIds.indexOf(id);
      if (idx > -1) {
        state.savedIds.splice(idx, 1);
        logActivity("save", `Removed ${s ? s.name : id} from shortlist`);
        showToast("Removed from saved shortlist");
      } else {
        state.savedIds.push(id);
        logActivity("save", `Saved ${s ? s.name : id} to shortlist`);
        showToast("Saved to your shortlist");
      }
      persistWorkingSet();
      renderAll();
    };

    UrbanScope.toggleCompare = function (id, e) {
      if (e) e.stopPropagation();
      const s = RAW_SITES.find(x => x.id === id);
      const idx = state.compareIds.indexOf(id);
      if (idx > -1) {
        state.compareIds.splice(idx, 1);
        logActivity("compare", `Removed ${s ? s.name : id} from comparison`);
      } else {
        if (state.compareIds.length >= 3) {
          showToast("Maximum 3 sites can be compared at once");
          return;
        }
        state.compareIds.push(id);
        logActivity("compare", `Added ${s ? s.name : id} to comparison`);
        showToast("Added to side-by-side comparison");
      }
      persistWorkingSet();
      renderAll();
    };

    UrbanScope.updateSiteNote = function (id, val) {
      state.savedNotes[id] = val;
      persistWorkingSet();
      showToast("Field note saved");
    };

    UrbanScope.copyAddress = function (id) {
      const s = RAW_SITES.find(x => x.id === id);
      if (!s) return;
      const text = `${s.name} — ${s.address} (${s.lat}, ${s.lng})`;
      // P0 fix #8: prefer the async Clipboard API, fall back to execCommand.
      const fallback = () => {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        showToast(ok ? "Address copied" : "Copy not supported in this browser");
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text)
          .then(() => showToast("Address copied"))
          .catch(fallback);
      } else {
        fallback();
      }
    };

    UrbanScope.choosePlan = function (planId) {
      state.plan = planId;
      storeSet("userPlan", planId);
      renderSettings();
      const names = { free: "Free", pro: "Pro", team: "Team" };
      showToast(`Plan switched to ${names[planId] || planId} (demo — no billing)`);
      logActivity("profile", `Switched demo plan to ${names[planId] || planId}`);
      renderRecentActivity();
    };

    UrbanScope.askCopilotAboutSite = function (id) {
      state.selectedSiteId = id;
      const s = RAW_SITES.find(x => x.id === id);
      switchView("copilot");
      sendUserMessage(`Analyze the strengths and lease risks for ${s ? s.name : id} in ${s ? s.district : "Phnom Penh"}.`);
    };

    // Phase 4: focus an imported OSM POI candidate on the map.
    UrbanScope.focusPoi = function (poiId) {
      const poi = (state.osmPois || []).find((p) => p.id === poiId);
      if (!poi) return;
      if (mainMap) {
        switchView("explore");
        mainMap.setView([poi.lat, poi.lng], 16);
      }
      showToast("Focused on " + poi.name + " (OpenStreetMap POI — not scored)");
    };
    
    // Initialize report modal handlers
    document.getElementById('closeReportModal').addEventListener('click', closeReportModal);
    document.getElementById('downloadReportBtn').addEventListener('click', downloadReport);
    document.getElementById('generateReportBtn').addEventListener('click', generateReport);
    
    // Initialize map filter state
    state.filters.mapConcept = "all";


        
    // Initialize charts
    function initCharts() {
      const businesses = loadBusinesses();
      if (businesses.length === 0) return;
      renderScoreDistributionChart();
      renderBusinessSummary();
    }
    
    function renderScoreDistributionChart() {
      const RAW_SITES = getScoredSites().slice(0, 8).map(s => ({
        id: s.id,
        name: s.name,
        district: s.district,
        score: s.score
      }));

      const maxScore = Math.max(...RAW_SITES.map(s => s.score)) || 1;
      
      let chartDiv = document.getElementById("scoreChart");
      if (!chartDiv) {
        chartDiv = document.createElement("div");
        chartDiv.id = "scoreChart";
        chartDiv.style = "max-width: 900px; margin: 20px auto; font-family: var(--font);";
        // Keep the chart inside the app shell: appending it to <body> would end
        // .app-shell early and leave an empty gap under the sticky sidebar.
        (document.querySelector(".main-content") || document.body).appendChild(chartDiv);
      }
      
      let barHTML = '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px;">';
      RAW_SITES.forEach(site => {
        const barPercent = (site.score / maxScore) * 100;
        const barColor = site.score >= 80 ? "var(--green)" : site.score >= 60 ? "#fbc02d" : "#e53935";
        barHTML += '<div style="background: var(--paper); border-radius: 8px; padding: 12px; text-align: center; box-shadow: 0 2px 6px rgba(0,0,0,0.1);">' +
          '<div style="font-weight: bold; color: var(--ink); font-size: 13px; margin-bottom: 4px;">' + site.name + '</div>' +
          '<div style="color: var(--muted); font-size: 12px; margin-bottom: 4px;">' + site.district + '</div>' +
          '<div style="width: 100%; height: 20px; background: var(--line); border-radius: 3px; overflow: hidden;">' +
          '<div style="width: ' + barPercent + '%; height: 100%; background: ' + barColor + '; transition: width 0.3s ease;"></div></div>' +
          '<div style="font-size: 11px; color: var(--muted);">' + site.score + '/100</div></div>';
      });
      barHTML += '</div>';
      chartDiv.innerHTML = '<h3 style="color: var(--green);">Site Score Distribution</h3>' + barHTML;
    }
    
    function renderBusinessSummary() {
      const businesses = loadBusinesses();
      const concept = state.profile.concept;
      
      let chartDiv = document.getElementById("businessSummary");
      if (!chartDiv) {
        chartDiv = document.createElement("div");
        chartDiv.id = "businessSummary";
        chartDiv.style = "max-width: 900px; margin: 30px auto; font-family: var(--font);";
        (document.querySelector(".main-content") || document.body).appendChild(chartDiv);
      }
      
      const conceptCounts = {};
      businesses.forEach(biz => { conceptCounts[biz.concept] = (conceptCounts[biz.concept] || 0) + 1; });
      
      let summaryHTML = '<h3 style="color: var(--green);">Business Dashboard</h3>' +
        '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 15px; margin-bottom: 20px;">' +
        '<div style="background: var(--paper); padding: 20px; border-radius: 8px; text-align: center; box-shadow: 0 2px 6px rgba(0,0,0,0.1);">' +
        '<div style="font-size: 24px; color: var(--green);">' + businesses.length + '</div>' +
        '<div style="font-size: 12px; color: var(--muted); margin-top: 4px;">Total Businesses</div></div>' +
        '<div style="background: var(--paper); padding: 20px; border-radius: 8px; text-align: center; box-shadow: 0 2px 6px rgba(0,0,0,0.1);">' +
        '<div style="font-size: 24px; color: var(--green);">' + Object.values(conceptCounts).reduce((a, b) => a + b, 0) + '</div>' +
        '<div style="font-size: 12px; color: var(--muted); margin-top: 4px;">Total Concepts</div></div>' +
        '<div style="background: var(--paper); padding: 20px; border-radius: 8px; text-align: center; box-shadow: 0 2px 6px rgba(0,0,0,0.1);">' +
        '<div style="font-size: 24px; color: var(--green);">' + concept + '</div>' +
        '<div style="font-size: 12px; color: var(--muted); margin-top: 4px;">Your Primary Concept</div></div></div>';
      
      let conceptHTML = '<ul style="padding-left: 16px;">';
      for (const [conceptType, count] of Object.entries(conceptCounts)) {
        conceptHTML += '<li style="margin-bottom: 6px;">' + conceptType + ': ' + count + ' business' + (count !== 1 ? 'es' : '') + '</li>';
      }
      conceptHTML += '</ul>';
      
      chartDiv.innerHTML = summaryHTML + conceptHTML;
    }
    
    // Export CSV
    function exportCSV() {
      const businesses = loadBusinesses();
      const profile = state.profile;
      
      let csv = "UrbanScope Business Data Export\n";
      csv += "======================\n\n";
      csv += "Export Date: " + new Date().toLocaleDateString() + "\n\n";
      csv += "Active Profile Concept: " + profile.concept + "\n";
      csv += "Max Budget: $" + profile.maxBudget.toLocaleString() + "/mo\n";
      csv += "Traffic Weight: " + profile.trafficWeight + "/5\n";
      csv += "Competition Weight: " + profile.lowCompWeight + "/5\n";
      csv += "Parking Need: " + profile.parkingNeed + "\n\n";
      
      csv += "Your Businesses:\n";
      csv += "ID,Name,Concept,Max Budget,Traffic Weight,Competition Weight,Parking Need,Created Date\n";
      
      businesses.forEach(biz => {
        const createdDate = new Date(biz.createdAt).toLocaleDateString();
        csv += biz.id + "," + biz.name + "," + biz.concept + "," + biz.maxBudget + "," + biz.trafficWeight + "," + biz.lowCompWeight + "," + biz.parkingNeed + "," + createdDate + "\n";
      });
      
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "UrbanScope_Business_Data_" + new Date().toISOString().split("T")[0] + ".csv";
      a.click();
      URL.revokeObjectURL(url);
      showToast("CSV exported successfully");
    }
    
    // (exportCSVBtn lived in the removed #chartsSection; analyticsExportBtn is now the Export CSV entry point)

    // ==================== NEW FEATURE WIRING ====================

    // Copy brief handler
    const copyBriefBtn = document.getElementById("copyBriefBtn");
    if (copyBriefBtn) {
      copyBriefBtn.addEventListener("click", () => {
        const brief = "Decision brief for Phnom Penh business location analysis";
        if (navigator.clipboard) {
          navigator.clipboard.writeText(brief).then(() => {
            showToast("Site comparison brief copied to clipboard!");
          }).catch(() => {
            showToast("Copy failed — please copy manually");
          });
        } else {
          const ta = document.createElement("textarea");
          ta.value = brief;
          document.body.appendChild(ta);
          ta.select();
          try {
            document.execCommand("copy");
            showToast("Site comparison brief copied to clipboard!");
          } catch (e) {
            showToast("Copy not supported in this browser");
          }
          document.body.removeChild(ta);
        }
      });
    }


    // Welcome screen flow
    document.getElementById("getStartedBtn").addEventListener("click", () => openWizard());
    const welcomeExploreBtn = document.getElementById("welcomeExploreBtn");
    if (welcomeExploreBtn) welcomeExploreBtn.addEventListener("click", () => {
      document.getElementById("welcomeScreen").classList.add("hidden");
      switchView("explore");
    });
    ["gsStep1", "gsStep2", "gsStep3"].forEach((id, i) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("click", () => {
        document.getElementById("welcomeScreen").classList.add("hidden");
        if (i === 0) openWizard(); // opens the business wizard
        else if (i === 1) switchView("explore");
        else switchView("research");
      });
    });

    // Replace prompt()-based Add Business with the wizard
    const addBusinessBtn = document.getElementById("addBusinessBtn");
    
    const settingsAddBusinessBtn = document.getElementById("settingsAddBusinessBtn");
    if (settingsAddBusinessBtn) settingsAddBusinessBtn.addEventListener("click", () => openWizard());
    const openWizardSidebarBtn = document.getElementById("openWizardSidebarBtn");
    if (openWizardSidebarBtn) openWizardSidebarBtn.addEventListener("click", () => openWizard());
    const openWizardHeaderBtn = document.getElementById("openWizardHeaderBtn");
    if (openWizardHeaderBtn) openWizardHeaderBtn.addEventListener("click", () => openWizard());

    // --- Tier A: Research Projects ---
    function showNewProjectDialog() {
      const wrap = document.getElementById("projectListView");
      if (!wrap || document.getElementById("newProjectInlineForm")) {
        const existing = document.getElementById("newProjectInlineForm");
        if (existing) existing.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      const form = document.createElement("div");
      form.id = "newProjectInlineForm";
      form.className = "card card-body";
      form.style.cssText = "max-width:640px; margin-bottom:16px;";
      form.innerHTML = `
        <div class="field" style="margin-bottom:12px;">
          <label for="npName">Project Name</label>
          <input type="text" id="npName" class="field-input" placeholder="e.g., Q1 Café Launch — BKK1 vs Toul Kork">
        </div>
        <div class="field" style="margin-bottom:12px;">
          <label for="npDesc">Description (optional)</label>
          <input type="text" id="npDesc" class="field-input" placeholder="What question is this research trying to answer?">
        </div>
        <div style="display:flex; gap:8px;">
          <button class="btn btn-primary btn-sm" id="npCreateBtn">Create Project</button>
          <button class="btn btn-sm" id="npCancelBtn">Cancel</button>
        </div>`;
      wrap.insertBefore(form, wrap.firstChild);
      document.getElementById("npName").focus();
      document.getElementById("npCancelBtn").addEventListener("click", () => form.remove());
      document.getElementById("npCreateBtn").addEventListener("click", () => {
        const name = document.getElementById("npName").value.trim();
        if (!name) { showToast("Please enter a project name."); document.getElementById("npName").focus(); return; }
        const desc = document.getElementById("npDesc").value.trim();
        createProject(name, desc);
        form.remove();
        renderResearch();
        renderAll();
        showToast("Research project created");
      });
      document.getElementById("npName").addEventListener("keydown", (e) => {
        if (e.key === "Enter") document.getElementById("npCreateBtn").click();
      });
    }

    const newProjectBtn = document.getElementById("newProjectBtn");
    if (newProjectBtn) newProjectBtn.addEventListener("click", showNewProjectDialog);

    const PROJECT_STATUSES = ["draft", "researching", "shortlisted", "decided", "archived"];

    function logProjectActivity(project, text) {
      if (!project) return;
      if (!Array.isArray(project.history)) project.history = [];
      project.history.unshift({ text: text, at: new Date().toISOString() });
      project.history = project.history.slice(0, 20);
      logActivity("project", text);
    }

    function applyProjectFilters(project) {
      if (project && project.filters && typeof project.filters === "object") {
        Object.assign(state.filters, project.filters);
        persistFilters();
      }
    }

    function openProject(projectId) {
      const project = (state.projects || []).find((item) => item.id === projectId);
      if (!project) return;
      state.activeProjectId = projectId;
      state.projectTab = "overview";
      applyProjectFilters(project);
      // Project carries its own criteria weights (decision: per-project profile)
      if (project.weights && typeof project.weights === "object") {
        state.profile = Object.assign({}, state.profile, {
          trafficWeight: project.weights.trafficWeight,
          lowCompWeight: project.weights.lowCompWeight,
          parkingNeed: project.weights.parkingNeed
        });
        persistProfile();
        if (typeof syncCriteriaControls === "function") syncCriteriaControls();
      }
      renderResearch();
      renderAll();
    }

    function renderProjectTab(project) {
      const el = document.getElementById("projectTabContent");
      if (!el || !project) return;
      const activeTab = state.projectTab || "overview";
      document.querySelectorAll("#projectTabs .choice").forEach((b) => {
        b.classList.toggle("active", b.dataset.ptab === activeTab);
      });
      const sites = (typeof getScoredSites === "function") ? getScoredSites() : [];
      const resolve = (ids) => (ids || []).map((id) => sites.find((s) => s.id === id)).filter(Boolean);
      const savedSites = resolve(project.savedIds);
      const compareSites = resolve(project.compareIds);
      const biz = loadBusinesses().find((b) => b.id === project.businessId);

      if (activeTab === "overview") {
        const statusOptions = PROJECT_STATUSES.map((s) =>
          `<option value="${s}"${(project.status || "draft") === s ? " selected" : ""}>${s.charAt(0).toUpperCase() + s.slice(1)}</option>`
        ).join("");
        const history = Array.isArray(project.history) && project.history.length
          ? project.history.slice(0, 8).map((h) =>
              `<li style="font-size:12.5px; color:var(--muted); margin-bottom:5px;"><strong style="color:var(--ink);">${new Date(h.at).toLocaleDateString()}</strong> — ${h.text}</li>`
            ).join("")
          : '<li style="font-size:12.5px; color:var(--muted);">No project activity recorded yet.</li>';
        el.innerHTML = `
          <div class="card card-body" style="margin-bottom:14px;">
            <div style="display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end;">
              <div class="field" style="margin:0; min-width:190px;">
                <label for="projectStatusSelect">Project Status</label>
                <select id="projectStatusSelect" class="filter-select" style="width:100%; padding:7px 10px; font-size:13px;">${statusOptions}</select>
              </div>
              <div style="font-size:12.5px; color:var(--muted); padding-bottom:7px;">
                Business: <strong style="color:var(--ink);">${biz ? htmlEscape(biz.name) : "—"}</strong><br>
                Criteria: Traffic ${project.weights ? project.weights.trafficWeight : "?"}/5 · Competition ${project.weights ? project.weights.lowCompWeight : "?"}/5
              </div>
              <button type="button" class="btn btn-soft btn-sm" id="projectSaveCriteriaBtn" style="margin-left:auto;">Save Current Search Criteria</button>
            </div>
            <p style="font-size:12px; color:var(--muted); margin-top:10px;">
              ${project.filters ? "Saved search criteria: district <strong>" + htmlEscape(project.filters.district || "all") + "</strong>, radius <strong>" + (project.filters.radius || 1000) + "m</strong>." : "No saved search criteria yet — adjust the map filters, then click Save."}
            </p>
          </div>
          <div class="card card-body" style="margin-bottom:14px;">
            <div style="display:flex; gap:22px; flex-wrap:wrap;">
              <div><div class="stat-label">Saved sites</div><div class="stat-value">${savedSites.length}</div></div>
              <div><div class="stat-label">In comparison</div><div class="stat-value">${compareSites.length}</div></div>
              <div><div class="stat-label">Notes</div><div class="stat-value">${(project.notes || "").trim() ? "✓" : "—"}</div></div>
              <div><div class="stat-label">Created</div><div class="stat-value" style="font-size:15px;">${new Date(project.createdAt).toLocaleDateString()}</div></div>
            </div>
          </div>
          <div class="card card-body">
            <h3 style="font-size:14px; margin-bottom:10px;">Research History</h3>
            <ul style="list-style:none; padding:0; margin:0;">${history}</ul>
          </div>`;
        const statusSelect = document.getElementById("projectStatusSelect");
        if (statusSelect) statusSelect.addEventListener("change", () => {
          project.status = statusSelect.value;
          saveProjects();
          logProjectActivity(project, "Status changed to " + project.status);
          renderResearch();
          renderAll();
          showToast("Project status: " + project.status);
        });
        const saveCriteriaBtn = document.getElementById("projectSaveCriteriaBtn");
        if (saveCriteriaBtn) saveCriteriaBtn.addEventListener("click", () => {
          project.filters = JSON.parse(JSON.stringify(state.filters));
          saveProjects();
          logProjectActivity(project, "Saved search criteria (district " + (state.filters.district || "all") + ")");
          renderProjectTab(project);
          showToast("Search criteria saved to project");
        });
        return;
      }

      if (activeTab === "saved") {
        el.innerHTML = savedSites.length
          ? `<div class="saved-grid">${savedSites.map((s) => `
              <div class="card saved-card">
                <div class="saved-card-top">
                  <span class="pill green">Match ${s.score}/100</span>
                  <span style="font-weight:800; font-size:14px; color:var(--green-dark);">$${s.rent.toLocaleString()}/mo</span>
                </div>
                <div class="saved-card-body">
                  <h3>${s.name}</h3>
                  <p>${s.district} · ${s.sqm} sqm · ${s.footTraffic.toLocaleString()} daily footfall</p>
                </div>
                <div style="padding:0 14px 14px; display:flex; gap:8px;">
                  <button type="button" class="btn btn-soft btn-sm" onclick="switchView('explore')">View on Map</button>
                  <button type="button" class="btn btn-sm" style="color:#ef4444;" data-proj-remove-saved="${s.id}">Remove</button>
                </div>
              </div>`).join("")}</div>`
          : `<div class="card card-body" style="text-align:center; padding:32px;">
              <h3 style="margin-bottom:6px;">No sites shortlisted in this project</h3>
              <p style="color:var(--muted); font-size:13px; margin-bottom:14px;">Bookmark sites on the Explore map, then use <em>Save Current Selection</em> to add them here.</p>
              <button type="button" class="btn btn-primary btn-sm" data-nav="explore">Explore Locations</button>
            </div>`;
        el.querySelectorAll("[data-proj-remove-saved]").forEach((btn) => {
          btn.addEventListener("click", () => {
            project.savedIds = (project.savedIds || []).filter((id) => id !== btn.dataset.projRemoveSaved);
            saveProjects();
            logProjectActivity(project, "Removed a site from the project shortlist");
            renderProjectTab(project);
            renderAll();
          });
        });
        el.querySelectorAll("[data-nav]").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.nav)));
        return;
      }

      if (activeTab === "compare") {
        el.innerHTML = compareSites.length
          ? `<div class="card"><div class="table-wrap"><table class="data-table">
              <thead><tr><th>Site</th><th>District</th><th>Score</th><th>Rent</th><th>Footfall</th><th></th></tr></thead>
              <tbody>${compareSites.map((s) => `
                <tr>
                  <td><strong>${s.name}</strong></td>
                  <td>${s.district}</td>
                  <td>${s.score}/100</td>
                  <td>$${s.rent.toLocaleString()}/mo</td>
                  <td>${s.footTraffic.toLocaleString()}</td>
                  <td><button type="button" class="btn btn-sm" style="color:#ef4444;" data-proj-remove-cmp="${s.id}">Remove</button></td>
                </tr>`).join("")}</tbody>
            </table></div></div>`
          : `<div class="card card-body" style="text-align:center; padding:32px;">
              <h3 style="margin-bottom:6px;">No sites in this project's comparison</h3>
              <p style="color:var(--muted); font-size:13px; margin-bottom:14px;">Select sites to compare on the Explore map, then use <em>Save Current Selection</em>.</p>
              <button type="button" class="btn btn-primary btn-sm" data-nav="explore">Select Sites on Map</button>
            </div>`;
        el.querySelectorAll("[data-proj-remove-cmp]").forEach((btn) => {
          btn.addEventListener("click", () => {
            project.compareIds = (project.compareIds || []).filter((id) => id !== btn.dataset.projRemoveCmp);
            saveProjects();
            logProjectActivity(project, "Removed a site from the project comparison");
            renderProjectTab(project);
            renderAll();
          });
        });
        el.querySelectorAll("[data-nav]").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.nav)));
        return;
      }

      // Copilot in the project workspace (Phase 5) — transcript is scoped to
      // this project via getChatLog().
      if (activeTab === "copilot") {
        el.innerHTML = `
          <div class="card chat-shell">
            <div class="chat-head">
              <div class="ai-avatar">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 2a2 2 0 0 1 2 2v1.73A7 7 0 0 1 13 8h-2a7 7 0 0 1-1-2.27V4a2 2 0 0 1 2-2z"/><path d="M4 9a8 8 0 0 1 16 0v3a8 8 0 0 1-16 0z"/></svg>
              </div>
              <div>
                <div class="chat-title">Copilot — ${htmlEscape(project.name)}</div>
                <div class="chat-subtitle">Transcript saved with this research project</div>
              </div>
              <div class="chat-context" id="projectChatBadge">Active Focus</div>
              <div style="margin-left:auto; display:flex; gap:8px; flex-wrap:wrap;">
                <button class="btn btn-soft btn-sm chat-mode-toggle" id="projectChatModeToggle" type="button" title="Switch between business-owner and pre-owner guidance">Mode: Business Owner</button>
                <button class="btn btn-soft btn-sm chat-reset" id="projectResetChatBtn" type="button" title="Clear this project's conversation">Reset chat</button>
              </div>
            </div>
            <div class="chat-body" id="projectChatMessages" aria-live="polite"></div>
            <div class="suggestions chat-sug-owner" id="projectChatSuggestions">
              <button data-prompt="Why is my #1 ranked location outperforming the others?">Why is my #1 site ranked highest?</button>
              <button data-prompt="Compare BKK1 vs Toul Tom Poung for my budget and concept.">Compare BKK1 vs Toul Tom Poung</button>
              <button data-prompt="What are the main lease or parking risks at my selected site?">Analyze risks at selected site</button>
              <button data-prompt="Which site offers the best rent-to-foot-traffic value?">Best rent-to-traffic value?</button>
            </div>
            <div class="suggestions hidden chat-sug-preowner" id="projectChatSuggestionsPreowner">
              <button data-prompt="I don't have a business yet. Which Phnom Penh district should I consider first?">Which district should I start with?</button>
              <button data-prompt="Suggest business types that fit a $1,500 to $2,500 monthly budget in Phnom Penh.">What business fits my budget?</button>
              <button data-prompt="I have no business yet. Compare the cheapest three sites for a first-time founder.">Cheapest 3 sites for a beginner?</button>
              <button data-prompt="What should I check before signing my first commercial lease in Phnom Penh?">First-lease checklist</button>
            </div>
            <div class="chat-compose">
              <div class="compose-box">
                <textarea id="projectChatInput" rows="1" aria-label="Message the Copilot for this research project" placeholder="Ask about this project's sites, rents, risks, or trade-offs..."></textarea>
                <button class="btn btn-primary btn-sm" id="projectSendChatBtn">Send</button>
              </div>
            </div>
          </div>`;

        const send = document.getElementById("projectSendChatBtn");
        const input = document.getElementById("projectChatInput");
        if (send && input) {
          send.addEventListener("click", () => { sendUserMessage(input.value); input.value = ""; });
          input.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendUserMessage(e.target.value); e.target.value = ""; }
          });
        }
        el.querySelectorAll("#projectChatSuggestions button, #projectChatSuggestionsPreowner button").forEach((btn) => {
          btn.addEventListener("click", () => sendUserMessage(btn.dataset.prompt));
        });
        const modeBtn = document.getElementById("projectChatModeToggle");
        if (modeBtn) modeBtn.addEventListener("click", () => setChatMode(getChatMode() === "preowner" ? "owner" : "preowner"));
        const resetBtn = document.getElementById("projectResetChatBtn");
        if (resetBtn) resetBtn.addEventListener("click", resetChat);

        renderChat(getScoredSites());
        return;
      }

      // Notes & Decision Record
      el.innerHTML = `
        <div class="card card-body">
          <h3 style="font-size:14px; margin-bottom:4px;">Notes &amp; Decision Record</h3>
          <p style="font-size:12.5px; color:var(--muted); margin-bottom:10px;">Record site-visit findings, landlord conversations, and your final rationale. Saved with this project only.</p>
          <textarea id="projectNotesInput" rows="7" style="width:100%; padding:10px 12px; font-size:13px; font-family:inherit; border:1px solid var(--line); border-radius:6px; background:var(--paper); color:var(--ink); resize:vertical;" placeholder="e.g., 12 Nov — Visited BKK1 site at 8am; footfall strong but parking poor. Landlord asking $2,900, flexible on 12-month term.">${htmlEscape(project.notes || "")}</textarea>
          <div style="display:flex; gap:8px; margin-top:10px; align-items:center;">
            <button type="button" class="btn btn-primary btn-sm" id="projectSaveNotesBtn">Save Notes</button>
            <span style="font-size:12px; color:var(--muted);">${(project.notes || "").trim() ? "Last saved with project" : "Not yet saved"}</span>
          </div>
        </div>`;
      const saveNotesBtn = document.getElementById("projectSaveNotesBtn");
      if (saveNotesBtn) saveNotesBtn.addEventListener("click", () => {
        project.notes = document.getElementById("projectNotesInput").value;
        saveProjects();
        logProjectActivity(project, "Updated project notes / decision record");
        renderProjectTab(project);
        renderAll();
        showToast("Notes saved to project");
      });
    }

    function renderResearch() {
      const projectListGrid = document.getElementById("projectListGrid");
      const projectStatsGrid = document.getElementById("projectStatsGrid");
      const projectListView = document.getElementById("projectListView");
      const projectDetailView = document.getElementById("projectDetailView");
      if (!projectListGrid || !projectStatsGrid) return;

      const active = getActiveProject();
      if (active) {
        if (projectListView) projectListView.classList.add("hidden");
        if (projectDetailView) projectDetailView.classList.remove("hidden");
        document.getElementById("projectDetailTitle").textContent = active.name;
        document.getElementById("projectDetailDesc").textContent = active.description || "Research project";
        document.getElementById("projectDetailBadge").textContent = active.status || "draft";
        document.getElementById("projectDetailMeta").textContent =
          "Created " + new Date(active.createdAt).toLocaleDateString();
        document.querySelector(".project-name").textContent = active.name;
        renderProjectTab(active);
        return;
      }

      if (projectListView) projectListView.classList.remove("hidden");
      if (projectDetailView) projectDetailView.classList.add("hidden");
      document.querySelector(".project-name").textContent = "New Project";
      projectStatsGrid.innerHTML =
        '<div class="stat-card card"><div class="stat-label">Projects</div><div class="stat-value">' + state.projects.length + '</div></div>';
      projectListGrid.innerHTML = state.projects.length
        ? state.projects.map((project) => `
          <button type="button" class="card" data-project-open="${project.id}" style="text-align:left; cursor:pointer; width:100%;">
            <div class="card-body">
              <h2 style="font-size:16px;">${project.name}</h2>
              <p style="font-size:12.5px; color:var(--muted);">${project.description || "Research project"}</p>
              <span class="pill green">${project.status || "draft"}</span>
            </div>
          </button>`).join("")
        : '<div class="card card-body" style="grid-column:1/-1;">No research projects yet.</div>';
      projectListGrid.querySelectorAll("[data-project-open]").forEach((button) => {
        button.addEventListener("click", () => {
          openProject(button.dataset.projectOpen);
        });
      });
    }

    const renameProjectBtn = document.getElementById("renameProjectBtn");
    if (renameProjectBtn) renameProjectBtn.addEventListener("click", () => {
      const project = getActiveProject();
      const nextName = project ? window.prompt("Rename project", project.name) : "";
      if (!project || !nextName || !nextName.trim()) return;
      project.name = nextName.trim();
      saveProjects();
      renderResearch();
      renderAll();
      showToast("Project renamed");
    });

    const duplicateProjectBtn = document.getElementById("duplicateProjectBtn");
    if (duplicateProjectBtn) duplicateProjectBtn.addEventListener("click", () => {
      const project = getActiveProject();
      if (!project) {
        showToast("Open a research project first");
        return;
      }
      const duplicate = Object.assign({}, project, {
        id: "project-" + Date.now(),
        name: project.name + " (Copy)",
        status: "draft",
        createdAt: new Date().toISOString()
      });
      state.projects.push(duplicate);
      state.activeProjectId = duplicate.id;
      saveProjects();
      renderResearch();
      renderAll();
      showToast("Project duplicated");
    });

    const archiveProjectBtn = document.getElementById("archiveProjectBtn");
    if (archiveProjectBtn) archiveProjectBtn.addEventListener("click", () => {
      const project = getActiveProject();
      if (!project) {
        showToast("Open a research project first");
        return;
      }
      project.status = project.status === "archived" ? "draft" : "archived";
      saveProjects();
      renderResearch();
      renderAll();
      showToast(project.status === "archived" ? "Project archived" : "Project restored");
    });

    const deleteProjectBtn = document.getElementById("deleteProjectBtn");
    if (deleteProjectBtn) deleteProjectBtn.addEventListener("click", () => {
      const project = getActiveProject();
      if (!project) {
        showToast("Open a research project first");
        return;
      }
      openPhase1Confirm("Delete project?", "Delete \"" + project.name + "\"? This action cannot be undone.", () => {
        state.projects = state.projects.filter((item) => item.id !== project.id);
        state.activeProjectId = null;
        saveProjects();
        renderResearch();
        renderAll();
        showToast("Project deleted");
      });
    });

    const backToProjectsBtn = document.getElementById("backToProjectsBtn");
    if (backToProjectsBtn) backToProjectsBtn.addEventListener("click", () => {
      state.activeProjectId = null;
      renderResearch();
      renderAll();
    });

    document.querySelectorAll("#projectTabs .choice").forEach(b => {
      b.addEventListener("click", () => {
        state.projectTab = b.dataset.ptab;
        const active = getActiveProject();
        if (active) renderProjectTab(active);
      });
    });

    const projectSaveSnapshotBtn = document.getElementById("projectSaveSnapshotBtn");
    if (projectSaveSnapshotBtn) projectSaveSnapshotBtn.addEventListener("click", () => {
      const p = getActiveProject();
      if (!p) return;
      state.savedIds.forEach(id => { if (!p.savedIds.includes(id)) p.savedIds.push(id); });
      state.compareIds.forEach(id => { if (!p.compareIds.includes(id)) p.compareIds.push(id); });
      saveProjects();
      logProjectActivity(p, `Snapshotted ${state.savedIds.length} saved site(s) into “${p.name}”`);
      renderAll();
      showToast("Current selection saved to project");
    });

    const projectReportBtn = document.getElementById("projectReportBtn");
    if (projectReportBtn) projectReportBtn.addEventListener("click", () => {
      const p = getActiveProject();
      if (p) {
        // Pull project sites into the shortlist so the report reflects them
        p.savedIds.forEach(id => { if (!state.savedIds.includes(id)) state.savedIds.push(id); });
        logActivity("report", `Opened report for project “${p.name}”`);
      }
      openReportModal();
    });

    const saveAccountBtn = document.getElementById("saveAccountBtn");
    if (saveAccountBtn) saveAccountBtn.addEventListener("click", () => {
      const nameEl = document.getElementById("settingsName");
      const newName = nameEl ? nameEl.value.trim() : "";
      if (!newName) { showToast("Please enter a display name."); return; }
      state.userName = newName;
      storeSet("userName", newName);
      const chipName = document.querySelector(".user-chip .user-name");
      if (chipName) chipName.textContent = newName;
      logActivity("profile", "Updated account display name");
      renderAll();
      showToast("Account details saved");
    });

    const settingsSignOutBtn = document.getElementById("settingsSignOutBtn");
    if (settingsSignOutBtn) settingsSignOutBtn.addEventListener("click", () => signOut());

    document.querySelectorAll("#settingsTabs .choice").forEach(b => {
      b.addEventListener("click", () => {
        state.settingsTab = b.dataset.stab;
        renderSettings();
      });
    });

    document.querySelectorAll("#roleChoices .choice").forEach(b => {
      b.addEventListener("click", () => {
        state.role = b.dataset.role;
        renderSettings();
        showToast("Role preview: " + b.textContent + " (demo only)");
      });
    });

    // --- Tier B: Chat pre-owner mode toggle ---
    const chatModeToggle = document.getElementById("chatModeToggle");
    if (chatModeToggle) chatModeToggle.addEventListener("click", () => {
      setChatMode(getChatMode() === "owner" ? "preowner" : "owner");
    });

    // --- Tier C: Live OSM import ---
    const fetchOsmBtn = document.getElementById("fetchOsmBtn");
    if (fetchOsmBtn) {
      let osmFetchInProgress = false;
      fetchOsmBtn.addEventListener("click", async () => {
        if (osmFetchInProgress) return; // prevent double-submit
        osmFetchInProgress = true;
        fetchOsmBtn.disabled = true;
        fetchOsmBtn.textContent = "Fetching…";
        const status = document.getElementById("osmStatus");
        if (status) status.textContent = "Querying OpenStreetMap Overpass API…";
        try {
          const query = `[out:json][timeout:25];
(
  node["amenity"~"cafe|restaurant|bar"](11.48,104.80,11.65,105.00);
  way["amenity"~"cafe|restaurant|bar"](11.48,104.80,11.65,105.00);
);
out center 60;`;
          const res = await fetch("https://overpass-api.de/api/interpreter", {
            method: "POST",
            body: "data=" + encodeURIComponent(query),
            headers: { "Content-Type": "application/x-www-form-urlencoded" }
          });
          if (!res.ok) throw new Error("HTTP " + res.status);
          const data = await res.json();
          const pois = (data.elements || []).filter(e => e.lat != null && e.lng != null).slice(0, 60).map(e => ({
            id: "osm-" + e.id,
            lat: e.lat,
            lng: e.lng,
            name: (e.tags && (e.tags.name || e.tags["name:en"])) || "Unnamed " + ((e.tags && e.tags.amenity) || "POI"),
            amenity: (e.tags && e.tags.amenity) || "poi"
          }));
          state.osmPois = pois;
          storeSet("urbanOsmPois", JSON.stringify(pois));
          if (status) status.textContent = `Imported ${pois.length} live POIs from OpenStreetMap (shown as small grey markers on the map).`;
          renderMapMarkers(getScoredSites());
          logActivity("osm", `Imported ${pois.length} live POIs from OpenStreetMap`);
          renderRecentActivity();
          showToast(`Imported ${pois.length} live OSM points of interest`);
        } catch (err) {
          if (status) status.textContent = "Could not reach the Overpass API (" + err.message + ").";
          showToast("Live OSM import failed — using built-in data");
        } finally {
          osmFetchInProgress = false;
          fetchOsmBtn.disabled = false;
          fetchOsmBtn.textContent = "Fetch Live OSM Data";
          // re-enable after a brief delay so user can re-trigger if desired
          setTimeout(() => { fetchOsmBtn.disabled = false; }, 100);
        }
      });
    }

    const clearOsmBtn = document.getElementById("clearOsmBtn");
    if (clearOsmBtn) clearOsmBtn.addEventListener("click", () => {
      state.osmPois = [];
      storeRemove("urbanOsmPois");
      const status = document.getElementById("osmStatus");
      if (status) status.textContent = "Imported POIs cleared.";
      renderMapMarkers(getScoredSites());
      showToast("Imported POIs cleared");
    });

    // --- Analytics / report shortcuts ---
    const analyticsExportBtn = document.getElementById("analyticsExportBtn");
    if (analyticsExportBtn) analyticsExportBtn.addEventListener("click", exportCSV);
    const analyticsReportBtn = document.getElementById("analyticsReportBtn");
    if (analyticsReportBtn) analyticsReportBtn.addEventListener("click", () => {
      logActivity("report", "Generated a business report from Analytics");
      renderRecentActivity();
      openReportModal();
    });

    // --- Load persisted businesses, projects, activity, chat on startup ---
    const startupBusinesses = loadBusinesses();
    state.activeBusinessId = US.business.getActiveId();
    if (!state.activeBusinessId && startupBusinesses.length > 0) {
      state.activeBusinessId = startupBusinesses[0].id;
    }
    const currentBiz = startupBusinesses.find(b => b.id === state.activeBusinessId);
    if (currentBiz) {
      state.profile = {
        concept: currentBiz.concept,
        maxBudget: currentBiz.maxBudget,
        trafficWeight: currentBiz.trafficWeight,
        lowCompWeight: currentBiz.lowCompWeight,
        parkingNeed: currentBiz.parkingNeed || "moderate"
      };
    }
    state.projects = loadProjects();
    state.activity = loadActivity();
    // Restore the demo plan choice (Settings -> Choose Plan).
    try {
      const savedPlan = storeGet("userPlan", null);
      if (savedPlan && ["free", "pro", "team"].indexOf(savedPlan) > -1) state.plan = savedPlan;
    } catch (e) { /* ignore */ }
    renderResearch();
    renderBusinesses();
    try {
      const savedChat = JSON.parse(storeGet("urbanChat", "null"));
      if (savedChat && Array.isArray(savedChat.history) && savedChat.history.length > 0) {
        state.chatHistory = savedChat.history;
        state.chatMode = savedChat.mode === "preowner" ? "preowner" : "owner";
        syncChatModeControls();
      }
    } catch (e) { /* ignore corrupt chat */ }
    try {
      const osm = JSON.parse(storeGet("urbanOsmPois", "[]"));
      if (Array.isArray(osm)) state.osmPois = osm;
    } catch (e) { /* ignore */ }

    // Restore signed-in session
    try {
      const savedEmail = storeGet("userEmail", null);
      const savedName = storeGet("userName", null);
      if (savedEmail) {
        state.isLoggedIn = true;
        state.userEmail = savedEmail;
        state.userName = savedName || savedEmail.split("@")[0];
        const authM = document.getElementById("authModal");
        if (authM) authM.classList.add("hidden");
        updateAccountActionLabel();
        const chipName = document.querySelector(".user-chip .user-name");
        if (chipName) chipName.textContent = state.userName;
        const chipBtn = document.getElementById("signOutBtn");
        if (chipBtn) { chipBtn.setAttribute("aria-label", "Sign out"); chipBtn.title = "Sign out"; }
      }
    } catch (e) { /* ignore */ }

    // Recompute project badge
    const navPc = document.getElementById("navProjectCount");
    if (navPc) navPc.textContent = state.projects.length;

    const hashMatch = String(location.hash).match(/^#(?:view-|)([a-z-]+)$/);
    const restoredView = hashMatch && PHASE1_VIEWS.has(hashMatch[1])
      ? hashMatch[1]
      : storeGet("urbanView", "overview");
    switchView(restoredView, { historyOnly: true, skipFocus: true });
    renderAll();
    {
      const flashWelcome = US.flash.take("welcome");
      const flashToast = US.flash.take("toast");
      if (state.isLoggedIn) {
        if (flashWelcome) showWelcome(flashWelcome);
        else if (flashToast) showToast(flashToast);
      } else {
        openSignIn();
        if (flashToast) showToast(flashToast);
      }
    }
