/* UrbanScope foundation — open-data access layer (class: "open").
 *
 * Datasets are plain scripts under data/open/*.js that set window.US_OPEN[name].
 * US.open.load() injects them (works from file://), then builds spatial indexes.
 * Every query returns null — never 0 — when its dataset is not loaded ("missing" != zero).
 */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  var G = function () { return US.geo; };

  var DATASETS = {
    taxonomy: { file: "taxonomy.js", label: "Place taxonomy" },
    khans: { file: "khans.js", label: "Khan boundaries" },
    places: { file: "places.js", label: "Places (OSM)" },
    popgrid: { file: "popgrid.js", label: "Population grid (WorldPop)" },
    roads: { file: "roads.js", label: "Major roads (OSM)" }
  };
  var BASE = "data/open/";
  var built = {};            // name -> derived structures
  var loading = null;

  function raw(name) { return root.US_OPEN && root.US_OPEN[name] ? root.US_OPEN[name] : null; }
  function has(name) { return !!raw(name); }

  // ---------- loading ----------
  function injectScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src; s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("Could not load " + src)); };
      document.head.appendChild(s);
    });
  }
  /** Load every dataset not yet present. Individual failures are reported, not thrown. */
  function load(names) {
    names = names || Object.keys(DATASETS);
    var failures = [];
    var jobs = names.filter(function (n) { return !has(n) && DATASETS[n]; }).map(function (n) {
      return injectScript(BASE + DATASETS[n].file).catch(function (e) { failures.push({ name: n, error: e.message }); });
    });
    loading = Promise.all(jobs).then(function () {
      names.forEach(build);
      return { loaded: names.filter(has), failures: failures };
    });
    return loading;
  }

  // ---------- derived structures ----------
  function build(name) {
    if (built[name] || !has(name)) return;
    var d = raw(name);
    if (name === "taxonomy") {
      built.taxonomy = d;
      if (US.types) US.types.setTaxonomy(d);
    } else if (name === "khans") {
      built.khans = d.features.map(function (f, i) {
        return { idx: i, id: f.properties.id, name: f.properties.name, nameKm: f.properties.name_km,
          lat: f.properties.lat, lng: f.properties.lng, bbox: f.properties.bbox, geometry: f.geometry };
      });
    } else if (name === "places") {
      var subs = d.manifest.subs, khanIds = d.manifest.khans;
      var tax = built.taxonomy || raw("taxonomy");
      var catOf = {};
      if (tax) tax.subs.forEach(function (s) { catOf[s.id] = s.cat; });
      var items = d.rows.map(function (r, i) {
        var sid = subs[r[2]];
        return { i: i, lat: r[0], lng: r[1], sub: sid, cat: catOf[sid] || null,
          khan: r[3] >= 0 ? khanIds[r[3]] : null, name: r[4] || "", osm: d.osm ? d.osm[i] : null };
      });
      var bySub = {};
      items.forEach(function (it) { (bySub[it.sub] = bySub[it.sub] || []).push(it); });
      built.places = { items: items, bySub: bySub, index: {} };
    } else if (name === "popgrid") {
      var map = new Map();
      d.cells.forEach(function (c) { map.set(c[1] * d.cols + c[0], c[2]); });
      built.popgrid = { map: map, o: d.origin, step: d.step, cols: d.cols, rows: d.rows };
    } else if (name === "roads") {
      var classes = d.manifest.classes, pieces = [];
      d.ways.forEach(function (w) {
        var cls = w[0], nm = w[1], pts = w[2];
        for (var i = 1; i < pts.length; i++) {
          var a = pts[i - 1], b = pts[i];                      // [lng,lat]
          var len = G().segLengthM(a[1], a[0], b[1], b[0]);
          var n = Math.max(1, Math.ceil(len / 200));
          for (var k = 0; k < n; k++) {
            var t0 = k / n, t1 = (k + 1) / n;
            var aLng = a[0] + (b[0] - a[0]) * t0, aLat = a[1] + (b[1] - a[1]) * t0;
            var bLng = a[0] + (b[0] - a[0]) * t1, bLat = a[1] + (b[1] - a[1]) * t1;
            pieces.push({ lat: (aLat + bLat) / 2, lng: (aLng + bLng) / 2, aLat: aLat, aLng: aLng, bLat: bLat, bLng: bLng,
              len: len / n, cls: cls, name: nm });
          }
        }
      });
      built.roads = { classes: classes, pieces: pieces, index: new (G().PointIndex)(pieces, 0.005) };
    }
  }

  // ---------- queries ----------
  function taxonomy() { return built.taxonomy || raw("taxonomy"); }
  function khans() { build("khans"); return built.khans || null; }

  function khanAt(lat, lng) {
    var ks = khans();
    if (!ks) return null;
    for (var i = 0; i < ks.length; i++) {
      var b = ks[i].bbox;
      if (lng < b[0] || lat < b[1] || lng > b[2] || lat > b[3]) continue;
      if (G().inGeometry(lat, lng, ks[i].geometry)) return { id: ks[i].id, name: ks[i].name, idx: i };
    }
    return null;
  }

  function subIndex(sub) {
    var p = built.places;
    if (!p.index[sub]) p.index[sub] = new (G().PointIndex)(p.bySub[sub] || [], 0.005);
    return p.index[sub];
  }

  /** Places within r metres. subs: array of sub ids, or null for all kinds. null if places missing. */
  function placesWithin(lat, lng, r, subs) {
    build("places");
    if (!built.places) return null;
    var list = subs && subs.length ? subs : Object.keys(built.places.bySub);
    var out = [];
    list.forEach(function (s) {
      subIndex(s).within(lat, lng, r).forEach(function (h) {
        var it = h.item;
        out.push({ lat: it.lat, lng: it.lng, sub: it.sub, cat: it.cat, khan: it.khan, name: it.name, osm: it.osm, d: h.d });
      });
    });
    out.sort(function (a, b) { return a.d - b.d; });
    return out;
  }
  function countWithin(lat, lng, r, subs) {
    var l = placesWithin(lat, lng, r, subs);
    return l === null ? null : l.length;
  }
  function nearest(lat, lng, subs, n, maxM) {
    var l = placesWithin(lat, lng, maxM || 3000, subs);
    return l === null ? null : l.slice(0, n || 1);
  }

  /** Estimated residents within r metres (partial cells area-weighted). null if grid missing. */
  function populationWithin(lat, lng, r) {
    build("popgrid");
    var g = built.popgrid;
    if (!g) return null;
    var kx = G().mPerDegLng(lat), ky = G().M_PER_DEG_LAT;
    var c0 = Math.floor((lng - r / kx - g.o[0]) / g.step), c1 = Math.floor((lng + r / kx - g.o[0]) / g.step);
    var r0 = Math.floor((lat - r / ky - g.o[1]) / g.step), r1 = Math.floor((lat + r / ky - g.o[1]) / g.step);
    var total = 0, S = 5;
    for (var rr = r0; rr <= r1; rr++) {
      for (var cc = c0; cc <= c1; cc++) {
        if (cc < 0 || rr < 0 || cc >= g.cols || rr >= g.rows) continue;
        var v = g.map.get(rr * g.cols + cc);
        if (!v) continue;
        var west = (g.o[0] + cc * g.step - lng) * kx, east = west + g.step * kx;
        var south = (g.o[1] + rr * g.step - lat) * ky, north = south + g.step * ky;
        var farX = Math.max(Math.abs(west), Math.abs(east)), farY = Math.max(Math.abs(south), Math.abs(north));
        if (farX * farX + farY * farY <= r * r) { total += v; continue; }
        var nearX = west > 0 ? west : (east < 0 ? -east : 0), nearY = south > 0 ? south : (north < 0 ? -north : 0);
        if (nearX * nearX + nearY * nearY > r * r) continue;
        var inside = 0;
        for (var i = 0; i < S; i++) {
          var x = west + (i + 0.5) / S * (east - west);
          for (var j = 0; j < S; j++) {
            var y = south + (j + 0.5) / S * (north - south);
            if (x * x + y * y <= r * r) inside++;
          }
        }
        total += v * inside / (S * S);
      }
    }
    return total;
  }

  /** Nearest major road within maxM. cls index: 0 motorway … 4 tertiary. null if roads missing. */
  function nearestRoad(lat, lng, maxM, maxClass) {
    build("roads");
    var rd = built.roads;
    if (!rd) return null;
    var max = maxM || 1500, best = null;
    rd.index.within(lat, lng, max + 120).forEach(function (h) {
      var p = h.item;
      if (maxClass !== undefined && p.cls > maxClass) return;
      var d = G().pointSegmentM(lat, lng, p.aLat, p.aLng, p.bLat, p.bLng);
      if (d <= max && (!best || d < best.d)) best = { d: d, cls: p.cls, clsName: rd.classes[p.cls], name: p.name };
    });
    return best || { d: null, cls: null, clsName: null, name: "" };   // loaded, but none within range
  }
  /** Approx. road length (m) of classes <= maxClass within r (piece midpoints; pieces <= 200 m). */
  function roadLengthWithin(lat, lng, r, maxClass) {
    build("roads");
    var rd = built.roads;
    if (!rd) return null;
    var len = 0;
    rd.index.within(lat, lng, r).forEach(function (h) {
      if (maxClass === undefined || h.item.cls <= maxClass) len += h.item.len;
    });
    return len;
  }

  /**
   * Deterministic sample of grid-cell centres, WEIGHTED BY RESIDENTS: each point stands for the same
   * number of people, so percentiles describe "where people actually live", not empty land.
   */
  function samplePoints(n, minResidents) {
    build("popgrid");
    var g = built.popgrid;
    if (!g) return null;
    var cells = [], total = 0;
    g.map.forEach(function (v, key) {
      if (v >= (minResidents || 5)) {
        var row = Math.floor(key / g.cols), col = key - row * g.cols;
        cells.push([g.o[1] + (row + 0.5) * g.step, g.o[0] + (col + 0.5) * g.step, v]);
        total += v;
      }
    });
    cells.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var want = n || 400, out = [], acc = 0, next = total / want / 2, step = total / want;
    for (var i = 0; i < cells.length && out.length < want; i++) {
      acc += cells[i][2];
      while (acc >= next && out.length < want) { out.push([cells[i][0], cells[i][1]]); next += step; }
    }
    return out;
  }

  /** Regular coverage of the inhabited city: every `stride`-th grid cell with at least minResidents people. */
  function gridPoints(stride, minResidents) {
    build("popgrid");
    var g = built.popgrid;
    if (!g) return null;
    var k = Math.max(1, stride || 4), out = [];
    for (var r = 0; r < g.rows; r += k) {
      for (var c = 0; c < g.cols; c += k) {
        var v = g.map.get(r * g.cols + c);
        if (v && v >= (minResidents || 5)) out.push([g.o[1] + (r + 0.5) * g.step, g.o[0] + (c + 0.5) * g.step]);
      }
    }
    return out;
  }

  /** Find named places and khans by text. Returns [{kind,label,sub,lat,lng,khan}] (best matches first). */
  function searchPlaces(query, limit) {
    var q = String(query || "").trim().toLowerCase();
    if (q.length < 2) return [];
    build("places"); build("khans");
    var out = [], max = limit || 8;
    (built.khans || []).forEach(function (k) {
      if (k.name.toLowerCase().indexOf(q) >= 0) out.push({ kind: "khan", label: k.name + " (khan)", sub: "khan", lat: k.lat, lng: k.lng, khan: k.id, rank: 0 });
    });
    if (built.places) {
      for (var i = 0; i < built.places.items.length && out.length < 400; i++) {
        var it = built.places.items[i];
        if (!it.name) continue;
        var at = it.name.toLowerCase().indexOf(q);
        if (at >= 0) out.push({ kind: "place", label: it.name, sub: it.sub, lat: it.lat, lng: it.lng, khan: it.khan, rank: at === 0 ? 1 : 2 });
      }
    }
    out.sort(function (a, b) { return a.rank - b.rank || a.label.length - b.label.length; });
    return out.slice(0, max);
  }

  function bounds() {
    var ks = khans();
    if (!ks) return null;
    var b = [Infinity, Infinity, -Infinity, -Infinity];
    ks.forEach(function (k) {
      b[0] = Math.min(b[0], k.bbox[0]); b[1] = Math.min(b[1], k.bbox[1]);
      b[2] = Math.max(b[2], k.bbox[2]); b[3] = Math.max(b[3], k.bbox[3]);
    });
    return { west: b[0], south: b[1], east: b[2], north: b[3] };
  }

  /** For the Data Sources panel: one honest row per dataset. */
  function status() {
    return Object.keys(DATASETS).map(function (n) {
      var d = raw(n), m = d && (d.manifest || null);
      return { id: n, label: DATASETS[n].label, loaded: !!d, manifest: m,
        retrieved: m && (m.retrieved || m.reference_year) || null, licence: m && m.licence || null };
    });
  }

  US.open = {
    DATASETS: DATASETS, load: load, has: has, build: build, status: status,
    taxonomy: taxonomy, khans: khans, khanAt: khanAt, bounds: bounds,
    placesWithin: placesWithin, countWithin: countWithin, nearest: nearest,
    populationWithin: populationWithin, nearestRoad: nearestRoad, roadLengthWithin: roadLengthWithin,
    samplePoints: samplePoints, gridPoints: gridPoints, searchPlaces: searchPlaces
  };
})(typeof window !== "undefined" ? window : globalThis);
