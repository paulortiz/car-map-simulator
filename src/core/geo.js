// Geometry helpers. Coordinates are [lon, lat]; distances are metres.
const R = 6371008.8;
const rad = Math.PI / 180;

export function distance(a, b) {
  const dLat = (b[1] - a[1]) * rad;
  const dLon = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearing(a, b) {
  const dLon = (b[0] - a[0]) * rad;
  const y = Math.sin(dLon) * Math.cos(b[1] * rad);
  const x = Math.cos(a[1] * rad) * Math.sin(b[1] * rad) -
    Math.sin(a[1] * rad) * Math.cos(b[1] * rad) * Math.cos(dLon);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

export function destination(p, brg, d) {
  const dLat = (d * Math.cos(brg * rad)) / R / rad;
  const dLon = (d * Math.sin(brg * rad)) / (R * Math.cos(p[1] * rad)) / rad;
  return [p[0] + dLon, p[1] + dLat];
}

/** Signed smallest rotation from a to b, in (-180, 180]. */
export function angleDiff(a, b) {
  const d = (((b - a) % 360) + 360) % 360;
  return d > 180 ? d - 360 : d;
}

export function decodePolyline(str, precision = 6) {
  const f = 10 ** precision;
  const out = [];
  let i = 0, lat = 0, lon = 0;
  const next = () => {
    let shift = 0, result = 0, byte;
    do {
      byte = str.charCodeAt(i++) - 63;
      result |= (byte & 31) << shift;
      shift += 5;
    } while (byte >= 32);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < str.length) {
    lat += next();
    lon += next();
    out.push([lon / f, lat / f]);
  }
  return out;
}

export function encodePolyline(coords, precision = 6) {
  const f = 10 ** precision;
  let out = '', pLat = 0, pLon = 0;
  const put = (v) => {
    v = v < 0 ? ~(v << 1) : v << 1;
    while (v >= 32) { out += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; }
    out += String.fromCharCode(v + 63);
  };
  for (const [lon, lat] of coords) {
    const a = Math.round(lat * f), b = Math.round(lon * f);
    put(a - pLat); put(b - pLon);
    pLat = a; pLon = b;
  }
  return out;
}

export function cumulative(coords) {
  const cum = new Float64Array(coords.length);
  for (let i = 1; i < coords.length; i++) cum[i] = cum[i - 1] + distance(coords[i - 1], coords[i]);
  return cum;
}

/** Index i of the segment [i, i+1] that contains distance s. */
export function segmentAt(cum, s) {
  let lo = 0, hi = cum.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cum[mid] <= s) lo = mid; else hi = mid - 1;
  }
  return Math.max(0, lo);
}

export function pointAt(line, s) {
  const { coords, cum } = line;
  s = Math.max(0, Math.min(s, cum[cum.length - 1]));
  const i = segmentAt(cum, s);
  const len = cum[i + 1] - cum[i];
  const t = len ? (s - cum[i]) / len : 0;
  const a = coords[i], b = coords[i + 1];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Heading of travel at s, averaged over a few metres so corners look smooth. */
export function headingAt(line, s, span = 7) {
  const a = pointAt(line, s - span), b = pointAt(line, s + span);
  return distance(a, b) < 0.5 ? 0 : bearing(a, b);
}

/** Closest point on the line to p, searching only distances [from, to]. */
export function project(line, p, from = 0, to = Infinity) {
  const { coords, cum } = line;
  const kx = Math.cos(p[1] * rad) * R * rad, ky = R * rad;
  let best = { s: 0, dist: Infinity };
  for (let i = segmentAt(cum, Math.max(0, from)); i < coords.length - 1 && cum[i] <= to; i++) {
    const ax = (coords[i][0] - p[0]) * kx, ay = (coords[i][1] - p[1]) * ky;
    const dx = (coords[i + 1][0] - coords[i][0]) * kx, dy = (coords[i + 1][1] - coords[i][1]) * ky;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    const d = Math.hypot(ax + dx * t, ay + dy * t);
    if (d < best.dist) best = { s: cum[i] + (cum[i + 1] - cum[i]) * t, dist: d };
  }
  return best;
}

export function slice(line, a, b) {
  const out = [pointAt(line, a)];
  for (let i = segmentAt(line.cum, a) + 1; i < line.coords.length && line.cum[i] < b; i++) out.push(line.coords[i]);
  out.push(pointAt(line, b));
  return out;
}

/** Last index of a section starting at `from` that stays within both limits (always advances). */
export function sectionEnd(cum, from, maxPoints, maxMetres) {
  const last = cum.length - 1;
  let to = Math.min(from + 1, last);
  while (to < last && to - from < maxPoints && cum[to + 1] - cum[from] < maxMetres) to++;
  return to;
}
