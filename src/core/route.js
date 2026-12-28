// Turns a Valhalla trip into a route the navigator can follow, plus guidance logic.
import { cumulative, decodePolyline } from './geo.js';

const MI = 1609.344;
export const isArrival = (m) => m.type >= 4 && m.type <= 6;
const isStart = (m) => m.type >= 1 && m.type <= 3;

const signText = (list) => (list || []).map((e) => e.text);

export function buildRoute(trip) {
  const perUnit = trip.units === 'miles' ? MI : 1000;
  const coords = [];
  const raw = [];
  trip.legs.forEach((leg, li) => {
    const shape = decodePolyline(leg.shape);
    const offset = li ? coords.length - 1 : 0;
    for (let i = li ? 1 : 0; i < shape.length; i++) coords.push(shape[i]);
    for (const m of leg.maneuvers) {
      // Long trips are planned in sections: hide the made-up arrival and departure where they join.
      if (leg.joinsNext && isArrival(m)) continue;
      if (li && trip.legs[li - 1].joinsNext && isStart(m)) {
        const prev = raw.at(-1);
        prev.m = { ...prev.m, time: prev.m.time + m.time, length: prev.m.length + m.length };
        continue;
      }
      raw.push({ m, begin: m.begin_shape_index + offset, last: li === trip.legs.length - 1 });
    }
  });
  const cum = cumulative(coords);
  const maneuvers = raw.map(({ m, begin, last }) => ({
    s: cum[Math.min(begin, cum.length - 1)],
    type: m.type,
    text: m.instruction,
    alert: m.verbal_transition_alert_instruction || m.instruction,
    say: m.verbal_pre_transition_instruction || m.instruction,
    streets: m.street_names || m.begin_street_names || [],
    time: m.time,
    length: m.length * perUnit,
    bearingBefore: m.bearing_before,
    bearingAfter: m.bearing_after,
    exitCount: m.roundabout_exit_count,
    lanes: m.lanes || null,
    final: isArrival({ type: m.type }) && last,
    sign: m.sign && {
      exit: signText(m.sign.exit_number_elements),
      branch: signText(m.sign.exit_branch_elements),
      toward: signText(m.sign.exit_toward_elements),
      name: signText(m.sign.exit_name_elements),
    },
  }));

  // Until posted limits arrive, assume the average speed the router expects.
  const cruise = new Float32Array(coords.length);
  raw.forEach(({ m, begin }, k) => {
    const avg = m.time > 0 ? (m.length * perUnit) / m.time : 10;
    const end = raw[k + 1]?.begin ?? coords.length;
    cruise.fill(Math.max(8, Math.min(34, avg * 1.15)), begin, end);
  });

  // Looked up on every frame while driving, so worked out once here.
  const cues = maneuvers.flatMap((m, i) => (i > 0 && !isStart(m) ? [i] : []));
  const timeFrom = new Float64Array(maneuvers.length + 1);
  for (let i = maneuvers.length - 1; i >= 0; i--) timeFrom[i] = timeFrom[i + 1] + maneuvers[i].time;

  return {
    coords, cum, maneuvers, cruise, cues, timeFrom,
    arrivals: maneuvers.filter(isArrival).map((m) => m.s),
    limits: new Float32Array(coords.length), // posted limit in m/s per segment; 0 = unknown
    limitsTo: 0,       // limits are loaded up to this point
    limitChanges: [],  // see core/limits.js
    length: cum[cum.length - 1],
    time: trip.summary.time,
    toll: !!trip.summary.has_toll,
    highway: !!trip.summary.has_highway,
    ferry: !!trip.summary.has_ferry,
  };
}

/** What the navigator should show when the car is s metres along the route. */
export function guidance(route, s) {
  const { maneuvers, cues, timeFrom } = route;
  // Binary search for the first upcoming maneuver.
  let lo = 0, hi = cues.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (maneuvers[cues[mid]].s > s + 1) hi = mid; else lo = mid + 1;
  }
  const index = cues[lo];
  const next = maneuvers[index], current = maneuvers[index - 1], after = maneuvers[index + 1];
  const toNext = Math.max(0, next.s - s);
  return {
    index,
    next,
    then: after && after.s - next.s < 200 ? after : null,
    toNext,
    remaining: Math.max(0, route.length - s),
    time: current.time * Math.min(1, toNext / Math.max(1, next.s - current.s)) + timeFrom[index],
    street: current.streets[0] || '',
  };
}

/** How many stops, including the destination, are still ahead. */
export const stopsAhead = (route, s) => route.arrivals.reduce((n, at) => n + (at > s + 1), 0);

export function bannerText(m) {
  if (m.final) return 'Arrive at destination';
  if (isArrival(m)) return 'Arrive at stop';
  if (m.sign?.exit.length) return `Exit ${m.sign.exit.join(' / ')}`;
  if (m.type === 26) return `Roundabout${m.exitCount ? `, exit ${m.exitCount}` : ''}`;
  if (m.streets.length) return m.streets.slice(0, 2).join(' / ');
  if (m.sign?.toward.length) return m.sign.toward.slice(0, 2).join(' / ');
  return m.text.replace(/\.$/, '');
}

/** Short description of a route for the list of choices, such as "via M7, tolls". */
export function summarize(route) {
  const longest = route.maneuvers.reduce((best, m) => (m.streets.length && m.length > (best?.length ?? -1) ? m : best), null);
  return [longest && `via ${longest.streets[0]}`, route.toll && 'tolls', route.ferry && 'ferry'].filter(Boolean).join(', ');
}
