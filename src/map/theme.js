// Day and night colors for the base map.
const THEMES = {
  day: {
    land: '#f4eedc', urban: '#ece4cf', green: '#cfe0b4', water: '#93c3e6', building: '#ddd3bd',
    minor: '#ffffff', major: '#ffe48a', highway: '#f5a53c', casing: '#b9ab8b', rail: '#a89f8c',
    text: '#2b2a26', halo: '#fffaf0', sky: '#8fc3ee', fog: '#e9eef0',
  },
  night: {
    land: '#141a24', urban: '#19202c', green: '#17291f', water: '#0d2b4a', building: '#232c3a',
    minor: '#4a5568', major: '#6d7686', highway: '#a4722c', casing: '#0a0e15', rail: '#39414f',
    text: '#d8dee8', halo: '#0b0f17', sky: '#060a12', fog: '#121925',
  },
};
const CLUTTER = ['parking', 'garden', 'bicycle_parking', 'gate', 'lift_gate', 'bollard', 'toilets', 'waste_basket', 'office', 'information'];

// Layers a driver does not need. Each one costs drawing time on every frame, so this is also what keeps driving smooth.
const HIDDEN = /^(natural_earth|road_area_pattern|park_outline|boundary_disputed|poi_r20|poi_transit)$|path_pedestrian|hatching|transit_rail|highway-name-path|service_track_casing|waterway_tunnel|landuse_(pitch|track)/;

/** The base map style in this device's colors, without the clutter. */
export function recolor(base, theme) {
  const c = THEMES[theme];
  const style = structuredClone(base);
  style.sky = { 'sky-color': c.sky, 'horizon-color': c.fog, 'fog-color': c.fog, 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.75 };
  style.layers = style.layers.filter((l) => !HIDDEN.test(l.id));
  for (const l of style.layers) {
    if (/^poi_r/.test(l.id)) l.filter = ['all', l.filter, ['!', ['in', ['get', 'class'], ['literal', CLUTTER]]]];
    const { id } = l;
    const p = (l.paint ||= {});
    if (l.type === 'background') p['background-color'] = c.land;
    else if (l.type === 'fill') {
      delete p['fill-pattern'];
      p['fill-color'] = /water/.test(id) ? c.water : /building/.test(id) ? c.building
        : /park|wood|grass|wetland|pitch|cemetery/.test(id) ? c.green : c.urban;
      if (/park/.test(id)) p['fill-opacity'] = 0.8;
    } else if (l.type === 'fill-extrusion') {
      p['fill-extrusion-color'] = c.building;
      p['fill-extrusion-opacity'] = 0.55;
    } else if (l.type === 'line' && /^(road|bridge|tunnel)_/.test(id)) {
      p['line-color'] = /casing/.test(id) ? c.casing : /rail/.test(id) ? c.rail
        : /motorway/.test(id) ? c.highway : /trunk|primary|secondary/.test(id) ? c.major : c.minor;
    } else if (l.type === 'line' && /waterway/.test(id)) p['line-color'] = c.water;
    else if (l.type === 'symbol' && !/shield/.test(id)) {
      p['text-color'] = c.text;
      p['text-halo-color'] = c.halo;
      p['text-halo-width'] = 1.6;
    }
  }
  return style;
}
