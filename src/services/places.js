// Place search, using the public Photon server (OpenStreetMap data).
import { getJSON } from './http.js';

const PHOTON = 'https://photon.komoot.io';

function toPlace({ properties: p, geometry }) {
  const street = [p.housenumber, p.street].filter(Boolean).join(' ');
  const name = p.name || street || p.city || 'Unnamed place';
  const address = [street !== name && street, p.city !== name && p.city, p.state, !p.city && p.country]
    .filter(Boolean).join(', ');
  return { name, address, lngLat: geometry.coordinates };
}

async function query(path, params, signal) {
  const { features } = await getJSON(`${PHOTON}${path}?${new URLSearchParams(params)}`, { signal });
  return features.map(toPlace);
}

export async function search(q, [lon, lat], signal) {
  const found = await query('/api/', { q, lon, lat, limit: 12, lang: 'en' }, signal);
  return [...new Map(found.map((p) => [p.name + p.address, p])).values()];
}

export const nearby = (tags, [lon, lat]) => query('/reverse',
  [['lon', lon], ['lat', lat], ['limit', 20], ['radius', 25], ['lang', 'en'], ...tags.map((t) => ['osm_tag', t])]);

/** The nearest named place to a point, or null. */
export async function describe([lon, lat]) {
  const [place] = await query('/reverse', { lon, lat, limit: 1, lang: 'en' });
  return place ? { ...place, lngLat: [lon, lat] } : null;
}
