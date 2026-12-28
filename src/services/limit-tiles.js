// Map tiles with every street's speed limit, from the same server that plans routes.
import { SERVER, routingBusy } from './valhalla.js';

export const TILE_ZOOM = 14; // the most detailed the server offers; about 2 km across
const GAP = 400;             // milliseconds between requests, to stay polite to a shared server
const RANGE = 1.8;           // tiles from the focus; signs further off are too small to read
const RETRY_AFTER = 4000;
const KEEP = 60;             // tiles remembered, so redrawing the map does not ask again

const WANTED = { action: 'include', attributes: ['edge.speed_limit'] };
const cache = new Map(); // key -> tile bytes, oldest first
const jobs = new Map();  // key -> one download shared by everyone asking for that tile
let working = false;
let focus = () => [0, 0];

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** `where` returns the [lon, lat] being looked at. Streets near it are fetched, nearest first. */
export const focusTilesOn = (where) => { focus = where; };

/** Call when the focus has moved: tiles that were too far away may be close enough now. */
export function checkWaitingTiles() { if (jobs.size) work(); }

/** The closest tile not yet asked for, or null if the rest are out of range. */
function nearestJob() {
  const [lon, lat] = focus();
  const n = 2 ** TILE_ZOOM;
  const fx = ((lon + 180) / 360) * n, fy = ((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2) * n;
  let best = null, bestDistance = RANGE;
  for (const job of jobs.values()) {
    if (job.started) continue;
    const [, x, y] = job.key.split('/').map(Number);
    // Distance to the tile's edge, so the tile being stood on counts as zero.
    const d = Math.hypot(Math.max(x - fx, 0, fx - x - 1), Math.max(y - fy, 0, fy - y - 1));
    if (d < bestDistance) { best = job; bestDistance = d; }
  }
  return best;
}

async function work() {
  if (working) return;
  working = true;
  for (let job = nearestJob(); job; job = nearestJob()) {
    // Working out a route matters more than decorating the map.
    if (routingBusy()) { await wait(200); continue; }
    job.started = true;
    run(job);
    await wait(GAP);
  }
  working = false;
}

async function run(job) {
  const [z, x, y] = job.key.split('/').map(Number);
  const query = new URLSearchParams({ json: JSON.stringify({ tile: { z, x, y }, filters: WANTED }) });
  try {
    const res = await fetch(`${SERVER}/tile?${query}`, { signal: job.abort.signal });
    if (!res.ok) throw new Error(`Speed limit tile answered ${res.status}`);
    const data = await res.arrayBuffer();
    cache.set(job.key, data);
    if (cache.size > KEEP) cache.delete(cache.keys().next().value);
    jobs.delete(job.key);
    job.resolve(data);
  } catch (error) {
    if (job.abort.signal.aborted) return; // everyone who wanted it has gone
    if (job.retried) { jobs.delete(job.key); job.reject(error); return; }
    job.retried = true;
    await wait(RETRY_AFTER);
    job.started = false;
    work();
  }
}

function join(key) {
  let job = jobs.get(key);
  if (!job) {
    job = { key, waiting: 0, started: false, retried: false, abort: new AbortController() };
    job.done = new Promise((resolve, reject) => Object.assign(job, { resolve, reject }));
    job.done.catch(() => {}); // each caller handles its own copy
    jobs.set(key, job);
  }
  job.waiting++;
  return job;
}

/** key: "z/x/y". Resolves to vector tile bytes with an `edges` layer. */
export async function limitTile(key, signal) {
  const known = cache.get(key);
  if (known) return known.slice(0); // the map takes ownership of what it is given
  const job = join(key);
  work();
  const gone = new Promise((_, reject) => {
    signal.addEventListener('abort', () => {
      // Cancel the download only once nobody is waiting for it.
      if (--job.waiting === 0 && jobs.get(key) === job) { jobs.delete(key); job.abort.abort(); }
      reject(signal.reason);
    }, { once: true });
  });
  return (await Promise.race([job.done, gone])).slice(0);
}
