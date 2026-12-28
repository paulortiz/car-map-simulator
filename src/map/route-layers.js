// Map layers for the route, its alternatives and the arrow at the next turn.
import { bearing, destination, pointAt, slice } from '../core/geo.js';
import { signPoints } from '../core/limits.js';

const EMPTY = { type: 'FeatureCollection', features: [] };
export const SOURCES = { alts: EMPTY, route: EMPTY, arrow: EMPTY, head: EMPTY, limits: EMPTY };

const line = (coordinates) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } });
const width = (k) => ['interpolate', ['exponential', 1.5], ['zoom'], 5, 3 * k, 12, 6 * k, 16, 14 * k, 19, 40 * k];
const round = { 'line-cap': 'round', 'line-join': 'round' };

/** Drawn above the road labels. The images come from signs.js. */
export const SIGN_LAYER = {
  id: 'limits', type: 'symbol', source: 'limits',
  layout: { 'icon-image': ['get', 'icon'], 'icon-anchor': 'left',
    'symbol-sort-key': ['get', 'order'], // where signs would overlap, changes win over repeats
    'icon-offset': [16, 0], 'icon-padding': 6,
    'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 0.7, 15, 1] },
};

export const LAYERS = [
  { id: 'alts', type: 'line', source: 'alts', layout: round, paint: { 'line-color': '#8d8896', 'line-width': width(0.9) } },
  { id: 'route-edge', type: 'line', source: 'route', layout: round, paint: { 'line-color': '#7d1670', 'line-width': width(1.3) } },
  { id: 'route', type: 'line', source: 'route', layout: round, paint: { 'line-color': '#e23cc4', 'line-width': width(1) } },
  { id: 'arrow-edge', type: 'line', source: 'arrow', minzoom: 13, layout: round, paint: { 'line-color': '#222', 'line-width': width(0.62) } },
  { id: 'head-edge', type: 'line', source: 'head', minzoom: 13, layout: round, paint: { 'line-color': '#222', 'line-width': 4 } },
  { id: 'arrow', type: 'line', source: 'arrow', minzoom: 13, layout: round, paint: { 'line-color': '#fff', 'line-width': width(0.45) } },
  { id: 'head', type: 'fill', source: 'head', minzoom: 13, paint: { 'fill-color': '#fff' } },
];

export const routeData = (routes, chosen) => ({
  alts: { type: 'FeatureCollection', features: routes.filter((r) => r !== chosen).map((r) => line(r.coords)) },
  route: chosen ? line(chosen.coords) : EMPTY,
  arrow: EMPTY,
  head: EMPTY,
  limits: EMPTY,
});

/** Speed limit signs along the route. `iconFor` names the image for a limit. */
export const limitData = (route, iconFor) => ({
  limits: { type: 'FeatureCollection', features: signPoints(route).map(({ s, limit, repeat }) => (
    { type: 'Feature', properties: { icon: iconFor(limit), order: repeat ? 1 : 0 }, geometry: { type: 'Point', coordinates: pointAt(route, s) } })) },
});

/** White arrow through the turn, drawn on top of the route. */
export function turnData(route, maneuver) {
  if (maneuver.type <= 6) return { arrow: EMPTY, head: EMPTY }; // departures and arrivals
  const path = slice(route, Math.max(0, maneuver.s - 28), Math.min(route.length, maneuver.s + 30));
  const tip = path.at(-1), dir = bearing(path.at(-2), tip);
  const ring = [destination(tip, dir, 15), destination(tip, dir + 115, 10), destination(tip, dir - 115, 10)];
  return {
    arrow: line(path),
    head: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] } },
  };
}
