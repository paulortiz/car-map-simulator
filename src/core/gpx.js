// Reads the route or track out of a GPX file, including Garmin's detailed route points.
const attr = (tag, name) => Number(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`).exec(tag)?.[1] ?? NaN);
const decode = (s) => s.replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
const nameOf = (xml) => decode(/<name>(.*?)<\/name>/s.exec(xml)?.[1] || '');

function points(xml) {
  const out = [];
  // Garmin nests the calculated path (gpxx:rpt) inside each planned point (rtept).
  for (const [tag] of xml.matchAll(/<(?:\w+:)?(?:trkpt|rtept|rpt)\b[^>]*>/g)) {
    const p = [attr(tag, 'lon'), attr(tag, 'lat')];
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    const q = out.at(-1);
    if (!q || q[0] !== p[0] || q[1] !== p[1]) out.push(p);
  }
  return out;
}

/** Returns {name, coords, detailed, count}. `detailed` is false when only the stops were saved. */
export function parseGpx(xml) {
  const found = [...xml.matchAll(/<(rte|trk)>.*?<\/\1>/gs)].map(([block, kind]) => ({
    name: nameOf(block),
    coords: points(block),
    detailed: kind === 'trk' || /<(?:\w+:)?rpt\b/.test(block),
  })).filter((r) => r.coords.length > 1);
  if (!found.length) throw new Error('This file has no route or track in it.');
  found.sort((a, b) => b.detailed - a.detailed || b.coords.length - a.coords.length);
  return { ...found[0], count: found.length };
}
