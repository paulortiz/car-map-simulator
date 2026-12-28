// The public Valhalla routing server. Everything here speaks its request and reply format.
import { encodePolyline, sectionEnd } from '../core/geo.js';
import { HttpError, NoRoad, getJSON } from './http.js';

export const SERVER = 'https://valhalla1.openstreetmap.de';
const SPACING = 1100; // the server allows about one request a second
const COSTING = {
  main: { maneuver_penalty: 45, use_living_streets: 0, service_penalty: 120 },
  short: { shortest: true },
};

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
let nextSlot = 0, pending = 0;

/** True while a route or its limits are being fetched. */
export const routingBusy = () => pending > 0;

async function send(path, body) {
  const at = Math.max(Date.now(), nextSlot);
  nextSlot = at + SPACING;
  await wait(at - Date.now());
  return getJSON(SERVER + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
}

async function post(path, body) {
  pending++;
  try {
    return await send(path, body);
  } catch (e) {
    if (/No path could be found|No suitable edges/i.test(e.message)) throw new NoRoad();
    // A rate-limit refusal arrives without CORS headers, which fetch reports as a TypeError.
    const refused = e instanceof TypeError || (e instanceof HttpError && e.status === 429);
    if (!refused) throw e;
    await wait(2000);
    return await send(path, body);
  } finally {
    pending--;
  }
}

/** points: [{lngLat, heading?}]. Returns the best trip first, then alternates. */
export async function requestTrips(points, settings, { alternates = 0, exclude } = {}) {
  const reply = await post('/route', {
    locations: points.map(({ lngLat: [lon, lat], heading }) => ({
      lon, lat, type: 'break',
      ...(heading != null && { heading: Math.round(heading) % 360, heading_tolerance: 50 }),
    })),
    costing: 'auto',
    costing_options: { auto: {
      use_tolls: settings.avoidTolls ? 0 : 0.5,
      use_highways: settings.avoidHighways ? 0 : 1,
      use_ferry: settings.avoidFerries ? 0 : 0.5,
      ...COSTING[settings.style],
    } },
    units: settings.units,
    language: 'en-US',
    turn_lanes: true,
    ...(alternates && points.length === 2 && { alternates }),
    ...(exclude && { exclude_locations: exclude.map(([lon, lat]) => ({ lon, lat })) }),
  });
  return [reply.trip, ...(reply.alternates || []).map((a) => a.trip)];
}

/** A trip with guidance that follows the given path. */
export async function matchTrack(coords, units) {
  const { trip } = await post('/trace_route', {
    encoded_polyline: encodePolyline(coords),
    costing: 'auto', shape_match: 'map_snap', units, language: 'en-US', turn_lanes: true,
  });
  return trip;
}

/** Fills in posted speed limits for the stretch starting at point `from`; returns where it ends. */
export async function loadLimits(route, from) {
  const to = sectionEnd(route.cum, from, 6000, 80000);
  const { edges = [] } = await post('/trace_attributes', {
    encoded_polyline: encodePolyline(route.coords.slice(from, to + 1)),
    costing: 'auto', shape_match: 'walk_or_snap', units: 'kilometers',
    filters: { action: 'include', attributes: ['edge.speed_limit', 'edge.begin_shape_index', 'edge.end_shape_index'] },
  });
  for (const e of edges) {
    if (e.speed_limit > 0 && e.speed_limit < 200) {
      route.limits.fill(e.speed_limit / 3.6, from + e.begin_shape_index, from + e.end_shape_index);
    }
  }
  return to;
}
