// Speed limit signs on every street in view, shown like the shop icons.
import { addProtocol } from 'maplibre-gl';
import { TILE_ZOOM, checkWaitingTiles, focusTilesOn, limitTile } from '../services/limit-tiles.js';

addProtocol('limits', async ({ url }, { signal }) => ({ data: await limitTile(url.replace('limits://', ''), signal) }));

const ID = 'street-limits';
const SERVICE_ROAD = 7; // driveways and car parks

/** Names an image drawn by signs.js. Tiles always give km/h. */
const icon = (units) => (units === 'miles'
  ? ['concat', 'limit-miles-', ['to-string', ['round', ['*', ['get', 'speed_limit'], 0.621371]]]]
  : ['concat', 'limit-kilometers-', ['to-string', ['get', 'speed_limit']]]);

/** Loads streets around `where()`, checking again as the map moves. */
export function focusStreetLimits(map, where) {
  focusTilesOn(where);
  let checked = 0;
  map.on('move', () => {
    if (Date.now() - checked < 500) return;
    checked = Date.now();
    checkWaitingTiles();
  });
  map.on('moveend', checkWaitingTiles);
}

/** Goes in at `index`, under the shop icons and street names, so those win where space is short. */
export function addStreetLimits(style, index, { on, units }) {
  style.sources[ID] = { type: 'vector', tiles: ['limits://{z}/{x}/{y}'], minzoom: TILE_ZOOM, maxzoom: TILE_ZOOM };
  style.layers.splice(index, 0, {
    id: ID, type: 'symbol', source: ID, 'source-layer': 'edges', minzoom: TILE_ZOOM,
    filter: ['all', ['>', ['get', 'speed_limit'], 0], ['<', ['get', 'speed_limit'], 200], ['<', ['get', 'road_class'], SERVICE_ROAD]],
    layout: {
      visibility: on ? 'visible' : 'none',
      'symbol-placement': 'line-center',
      'symbol-sort-key': ['get', 'road_class'], // main roads first
      'icon-image': icon(units),
      'icon-rotation-alignment': 'viewport',
      'icon-pitch-alignment': 'viewport',
      'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.55, 17, 0.75],
      // Keeps signs apart, so a block shows a few instead of one per corner.
      'icon-padding': ['interpolate', ['linear'], ['zoom'], 14, 18, 17, 34],
    },
  });
}

export function updateStreetLimits(map, { on, units }) {
  if (!map.getLayer(ID)) return; // the style is still loading and will include this
  map.setLayoutProperty(ID, 'visibility', on ? 'visible' : 'none');
  map.setLayoutProperty(ID, 'icon-image', icon(units));
}
