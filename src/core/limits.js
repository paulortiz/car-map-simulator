import { segmentAt } from './geo.js';

const BLIP = 60; // metres; shorter stretches, such as junctions, are not worth a sign

/** Places where the posted limit changes: [{s, limit}], limit in m/s. Unknown stretches are passed over. */
export function limitChanges({ cum, limits }) {
  const changes = [];
  const last = cum.length - 1;
  for (let from = 0, to; from < last; from = to) {
    to = from + 1;
    while (to < last && limits[to] === limits[from]) to++;
    const known = limits[from] > 0 && cum[to] - cum[from] >= BLIP;
    if (known && changes.at(-1)?.limit !== limits[from]) changes.push({ s: cum[from], limit: limits[from] });
  }
  return changes;
}

/** Where to draw signs: at every change, then repeated every `spacing` metres until the next one. */
export function signPoints({ cum, limits, limitChanges: changes, limitsTo }, spacing = 2000) {
  const end = cum[limitsTo];
  return changes.flatMap(({ s, limit }, i) => {
    const signs = [{ s, limit, repeat: false }];
    const until = Math.min(end, changes[i + 1]?.s ?? end) - spacing / 2;
    for (let at = s + spacing; at < until; at += spacing) {
      // Say nothing where the limit is not actually known.
      if (limits[segmentAt(cum, at)] === limit) signs.push({ s: at, limit, repeat: true });
    }
    return signs;
  });
}

/** The next change within `range` metres that differs from the current limit, or null. */
export function nextChange(changes, s, current, range) {
  const next = changes.find((c) => c.s > s);
  return next && next.s - s <= range && next.limit !== current ? { limit: next.limit, distance: next.s - s } : null;
}
