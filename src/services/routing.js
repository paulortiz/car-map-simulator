// Plans routes. The rest of the app uses this and never talks to a routing server directly.
import { cumulative, distance, project, sectionEnd } from '../core/geo.js';
import { buildRoute } from '../core/route.js';
import { splitDrive } from './corridor.js';
import { matchTrack, requestTrips } from './valhalla.js';

export { loadLimits } from './valhalla.js';

export const STYLES = {
  fast: 'Faster time', main: 'Main roads', short: 'Shorter distance', garmin: 'Garmin route (your file)',
};

// Valhalla refuses requests over 1500 km, so longer trips are planned in sections.
const MAX_REQUEST = 1400000, SECTION = 900000;
const TRACK_POINTS = 6000, TRACK_METRES = 90000;

const isLong = (points) => points.slice(1)
  .reduce((sum, p, i) => sum + distance(points[i].lngLat, p.lngLat), 0) > MAX_REQUEST;

/** points: [{lngLat, heading?}]. Returns the best route first, then alternates. */
export async function getRoutes(points, settings, options = {}) {
  const trips = isLong(points)
    ? [await planLong(points, settings, options.exclude)]
    : await requestTrips(points, settings, options);
  return trips.map((trip) => ({ ...buildRoute(trip), style: settings.style }));
}

/** The same trip calculated several ways, leaving out ones that come back identical. */
export async function getChoices(points, settings) {
  const plan = (style, options) => getRoutes(points, { ...settings, style }, options);
  const [best, ...alternates] = await plan('fast', { alternates: 1 });
  // The other styles are extras, so a failure there should not lose the main route.
  const extras = isLong(points) ? [] : await Promise.allSettled([plan('main'), plan('short')]);
  const candidates = [
    ...extras.flatMap((r) => r.value ?? []),
    ...alternates.map((r) => ({ ...r, alternate: true })),
  ];
  const same = (a, b) => Math.abs(a.length - b.length) < 60 && Math.abs(a.time - b.time) < 20;
  return candidates.reduce((kept, r) => (kept.some((k) => same(k, r)) ? kept : [...kept, r]), [best]);
}

/** Turns a recorded or exported path into a route with guidance along that same path. */
export async function followTrack(coords, { units }) {
  const cum = cumulative(coords);
  const sections = [];
  for (let from = 0; from < coords.length - 1;) {
    const to = sectionEnd(cum, from, TRACK_POINTS, TRACK_METRES);
    sections.push({ trip: await matchTrack(coords.slice(from, to + 1), units), joinsNext: to < coords.length - 1 });
    from = to;
  }
  const route = buildRoute(joinSections(sections, units));
  return { ...route, style: 'garmin', matched: coverage(route, coords, cum) };
}

/** Share of the original path that the route really follows, from 0 to 1. */
function coverage(route, coords, cum) {
  const step = Math.max(1, Math.floor(coords.length / 300));
  let on = 0, total = 0, near = 0;
  for (let i = 0; i < coords.length; i += step) {
    // Look close to where this point should be before searching the whole route.
    let hit = project(route, coords[i], near - 2000, near + 2000);
    if (hit.dist >= 40) hit = project(route, coords[i]);
    if (hit.dist < 40) on++;
    total++;
    near = hit.s + ((cum[Math.min(i + step, cum.length - 1)] - cum[i]) || 0);
  }
  return on / total;
}

async function planLong(points, settings, exclude) {
  const sections = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [from, to] = [points[i], points[i + 1]];
    const joints = distance(from.lngLat, to.lngLat) > SECTION ? await splitDrive(from.lngLat, to.lngLat, SECTION) : [];
    const chain = [from, ...joints, to];
    for (let k = 0; k < chain.length - 1; k++) {
      const [trip] = await requestTrips([chain[k], chain[k + 1]], settings, sections.length ? {} : { exclude });
      sections.push({ trip, joinsNext: k < chain.length - 2 });
    }
  }
  return joinSections(sections, settings.units);
}

/** One trip out of several. `joinsNext` marks sections that continue without a real stop. */
function joinSections(sections, units) {
  const any = (key) => sections.some(({ trip }) => trip.summary[key]);
  return {
    units,
    legs: sections.flatMap(({ trip, joinsNext }) => trip.legs.map((leg, i) => (
      // A matched track can come back in pieces; those are never real stops either.
      { ...leg, joinsNext: joinsNext || i < trip.legs.length - 1 }))),
    summary: {
      time: sections.reduce((sum, { trip }) => sum + trip.summary.time, 0),
      has_toll: any('has_toll'), has_highway: any('has_highway'), has_ferry: any('has_ferry'),
    },
  };
}
