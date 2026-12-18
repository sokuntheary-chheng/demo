/* Where2Open foundation — geometry helpers (pure, no DOM). */
(function (root) {
  "use strict";
  var US = root.US = root.US || {};
  var M_PER_DEG_LAT = 110540.0;
  var M_PER_DEG_LNG_EQ = 111320.0;

  function mPerDegLng(lat) { return M_PER_DEG_LNG_EQ * Math.cos(lat * Math.PI / 180); }

  /** Great-circle distance in metres. */
  function haversine(lat1, lng1, lat2, lng2) {
    var R = 6371008.8, rad = Math.PI / 180;
    var dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  /** Distance from point to segment in metres (local equirectangular; fine at city scale). */
  function pointSegmentM(lat, lng, aLat, aLng, bLat, bLng) {
    var kx = mPerDegLng(lat), ky = M_PER_DEG_LAT;
    var px = 0, py = 0;
    var ax = (aLng - lng) * kx, ay = (aLat - lat) * ky;
    var bx = (bLng - lng) * kx, by = (bLat - lat) * ky;
    var dx = bx - ax, dy = by - ay;
    var len2 = dx * dx + dy * dy;
    var t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    var cx = ax + t * dx, cy = ay + t * dy;
    return Math.sqrt(cx * cx + cy * cy);
  }

  function segLengthM(aLat, aLng, bLat, bLng) {
    var kx = mPerDegLng((aLat + bLat) / 2);
    var dx = (bLng - aLng) * kx, dy = (bLat - aLat) * M_PER_DEG_LAT;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /** Ray-casting point-in-ring. ring = [[lng,lat],...] */
  function inRing(lat, lng, ring) {
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if (((yi > lat) !== (yj > lat)) && (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  /** GeoJSON Polygon / MultiPolygon containment (holes respected). */
  function inGeometry(lat, lng, geom) {
    var polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
    for (var p = 0; p < polys.length; p++) {
      var rings = polys[p];
      if (!inRing(lat, lng, rings[0])) continue;
      var hole = false;
      for (var h = 1; h < rings.length; h++) if (inRing(lat, lng, rings[h])) { hole = true; break; }
      if (!hole) return true;
    }
    return false;
  }

  /** Bucketed point index for fast radius queries. items need .lat/.lng. */
  function PointIndex(items, cellDeg) {
    this.cell = cellDeg || 0.005;
    this.buckets = new Map();
    this.size = items.length;
    for (var i = 0; i < items.length; i++) {
      var k = this._key(items[i].lat, items[i].lng);
      var b = this.buckets.get(k);
      if (!b) { b = []; this.buckets.set(k, b); }
      b.push(items[i]);
    }
  }
  PointIndex.prototype._key = function (lat, lng) {
    return Math.floor(lat / this.cell) + "|" + Math.floor(lng / this.cell);
  };
  /** Items within r metres of (lat,lng), each tagged with ._d (metres). Sorted by distance. */
  PointIndex.prototype.within = function (lat, lng, r) {
    var c = this.cell;
    var dLat = r / M_PER_DEG_LAT, dLng = r / mPerDegLng(lat);
    var i0 = Math.floor((lat - dLat) / c), i1 = Math.floor((lat + dLat) / c);
    var j0 = Math.floor((lng - dLng) / c), j1 = Math.floor((lng + dLng) / c);
    var out = [];
    for (var i = i0; i <= i1; i++) {
      for (var j = j0; j <= j1; j++) {
        var b = this.buckets.get(i + "|" + j);
        if (!b) continue;
        for (var n = 0; n < b.length; n++) {
          var it = b[n];
          var d = haversine(lat, lng, it.lat, it.lng);
          if (d <= r) out.push({ item: it, d: d });
        }
      }
    }
    out.sort(function (a, b2) { return a.d - b2.d; });
    return out;
  };

  US.geo = {
    M_PER_DEG_LAT: M_PER_DEG_LAT, mPerDegLng: mPerDegLng,
    haversine: haversine, pointSegmentM: pointSegmentM, segLengthM: segLengthM,
    inRing: inRing, inGeometry: inGeometry, PointIndex: PointIndex
  };
})(typeof window !== "undefined" ? window : globalThis);
