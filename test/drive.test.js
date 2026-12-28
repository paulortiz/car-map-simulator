import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LimitLoader } from '../src/app/limits.js';
import { destination } from '../src/core/geo.js';
import { buildRoute } from '../src/core/route.js';
import { Drive } from '../src/app/drive.js';
import { Settings } from '../src/app/settings.js';

const { trip } = JSON.parse(readFileSync(new URL('./route-fixture.json', import.meta.url)));
const settle = () => new Promise((done) => setImmediate(done));
const place = (name, route) => ({ name, lngLat: route.coords.at(-1) });

function setup(route, getRoutes = async () => { throw new Error('offline'); }) {
  const log = [];
  const hooks = Object.fromEntries(['say', 'notice', 'routeChanged', 'turnChanged', 'stopsChanged', 'limitsLoaded', 'speeding', 'arrived']
    .map((name) => [name, (value) => log.push([name, value])]));
  const settings = { units: 'miles', start: { lngLat: route.coords[0], heading: 0 } };
  const loadLimits = async (r) => { r.limits.fill(11); return r.coords.length - 1; };
  return { log, count: (n) => log.filter(([k]) => k === n).length, drive: new Drive(settings, { getRoutes, loadLimits }, hooks) };
}

/** A road that runs straight, away from the fixture's first turn. */
function detourFrom(route) {
  const turn = route.maneuvers[2].s;
  const i = route.cum.findIndex((s) => s >= turn);
  const straight = [1, 2, 3, 4, 5, 6].map((n) => destination(route.coords[i], route.maneuvers[2].bearingBefore, n * 40));
  const coords = [...route.coords.slice(0, i + 1), ...straight];
  const cum = new Float64Array(coords.length);
  cum.set(route.cum.slice(0, i + 1));
  straight.forEach((_, k) => { cum[i + 1 + k] = route.cum[i] + (k + 1) * 40; });
  return { ...route, coords, cum, length: cum.at(-1), limits: new Float32Array(coords.length).fill(11), cruise: new Float32Array(coords.length).fill(11) };
}

test('drives to the destination, announces it once, and reports the trip', async () => {
  const route = buildRoute(trip);
  const { drive, log, count } = setup(route);
  drive.pace = 10;
  drive.start(route, [place('Capitol', route)]);
  await settle();
  for (let i = 0; i < 2000 && drive.active; i++) { drive.tick(0.05); if (i % 50 === 0) await settle(); }
  assert.equal(count('arrived'), 1);
  const summary = log.find(([k]) => k === 'arrived')[1];
  assert.equal(summary.name, 'Capitol');
  assert.ok(Math.abs(summary.distance - route.length) < 5);
  assert.equal(count('turnChanged'), route.maneuvers.length - 1);
});

test('passed stops are forgotten', () => {
  const route = buildRoute({ ...trip, legs: [trip.legs[0], trip.legs[0]] });
  const { drive, count } = setup(route);
  drive.pace = 10;
  drive.start(route, [place('A', route), place('B', route)]);
  while (drive.along < route.length / 2 + 20) drive.tick(0.05);
  assert.deepEqual(drive.stops.map((s) => s.name), ['B']);
  assert.equal(count('stopsChanged'), 1);
});

test('a missed turn takes the car off the route and leads to a new one', async () => {
  const route = buildRoute(trip);
  const detour = detourFrom(route);
  const asked = [];
  const { drive, log } = setup(route, async (points, settings, options) => { asked.push(options); return [detour]; });
  drive.start(route, [place('Capitol', route)]);
  while (drive.guide.index < 2) drive.tick(0.05);
  await drive.missTurn();
  assert.equal(asked[0].exclude.length, 1);
  assert.equal(drive.car.path, detour);
  for (let i = 0; i < 9000 && drive.route === route; i++) { drive.tick(0.05); if (drive.lost) await settle(); }
  assert.equal(drive.route, detour);
  assert.equal(drive.lost, false);
  assert.ok(log.some(([k, v]) => k === 'notice' && /Recalculating/.test(v)));
});

test('a reply that arrives after stopping is ignored', async () => {
  const route = buildRoute(trip);
  let reply;
  const { drive } = setup(route, () => new Promise((done) => { reply = done; }));
  drive.start(route, [place('Capitol', route)]);
  while (drive.guide.index < 2) drive.tick(0.05);
  const missed = drive.missTurn();
  drive.stop();
  reply([route]);
  await missed;
  assert.equal(drive.active, false);
  assert.equal(drive.car.path, null);
});

test('settings survive a reload, and broken storage falls back to defaults', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const place1 = { name: 'X', lngLat: [1, 2] };
  const a = new Settings(storage);
  a.addRecent(place1); a.addRecent(place1); a.toggleSaved(place1);
  const b = new Settings(storage);
  assert.equal(b.values.recent.length, 1);
  assert.equal(b.isSaved(place1), true);
  b.toggleSaved(place1);
  assert.equal(b.isSaved(place1), false);
  store.set('gps', '{oops');
  assert.equal(new Settings(storage).values.theme, 'auto');
});

test('a failed speed limit request is tried again instead of skipping the road', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1e6 });
  const route = buildRoute(trip);
  let calls = 0, loaded = 0;
  const loader = new LimitLoader(route, async (r) => {
    if (++calls === 1) throw new Error('busy');
    r.limits.fill(14);
    return r.coords.length - 1;
  }, () => { loaded++; });
  await loader.keepAhead(0);
  assert.equal(route.limitsTo, 0);
  await loader.keepAhead(0);
  assert.equal(calls, 1, 'waits before asking again');
  t.mock.timers.tick(5001);
  await loader.keepAhead(0);
  assert.equal(loaded, 1);
  assert.equal(loader.done, true);
  assert.equal(route.limitChanges.length, 1);
});
