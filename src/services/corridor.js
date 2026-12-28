// Finds points along a very long drive, using the public OSRM server.
import { bearing, cumulative, decodePolyline, pointAt } from '../core/geo.js';
import { HttpError, NoRoad, getJSON } from './http.js';

const OSRM = 'https://router.project-osrm.org';

/** Points that split the drive into sections of at most `section` metres, with the travel heading at each. */
export async function splitDrive(from, to, section) {
  let reply;
  try {
    reply = await getJSON(`${OSRM}/route/v1/driving/${from.join()};${to.join()}?overview=full&geometries=polyline6`);
  } catch (e) {
    throw e instanceof HttpError && e.status === 400 ? new NoRoad() : e;
  }
  // With no road between two places, OSRM quietly moves an end to another continent.
  if (reply.code !== 'Ok' || reply.waypoints.some((w) => w.distance > 20000)) throw new NoRoad();
  const coords = decodePolyline(reply.routes[0].geometry);
  const line = { coords, cum: cumulative(coords) };
  const length = line.cum[line.cum.length - 1];
  const n = Math.ceil(length / section);
  return Array.from({ length: n - 1 }, (_, i) => {
    const s = (length * (i + 1)) / n;
    // The heading keeps each joint on the correct side of a divided highway.
    return { lngLat: pointAt(line, s), heading: bearing(pointAt(line, s - 15), pointAt(line, s + 15)) };
  });
}
