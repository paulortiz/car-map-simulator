import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Announcer } from '../src/core/announcer.js';
import { angleDiff, decodePolyline, encodePolyline, pointAt, project, sectionEnd } from '../src/core/geo.js';
import { parseGpx } from '../src/core/gpx.js';
import { limitChanges, nextChange, signPoints } from '../src/core/limits.js';
import { buildRoute, guidance, stopsAhead } from '../src/core/route.js';
import { isNight } from '../src/core/sun.js';
import { Vehicle } from '../src/core/vehicle.js';
import { formatDistance, spokenDistance } from '../src/core/units.js';

const { trip } = JSON.parse(readFileSync(new URL('./route-fixture.json', import.meta.url)));

test('polyline round trip', () => {
  const c = decodePolyline(trip.legs[0].shape);
  assert.deepEqual(decodePolyline(encodePolyline(c)), c);
});

test('geometry', () => {
  assert.equal(angleDiff(350, 10), 20);
  assert.equal(angleDiff(10, 350), -20);
  const r = buildRoute(trip);
  const hit = project(r, pointAt(r, 900));
  assert.ok(hit.dist < 0.5 && Math.abs(hit.s - 900) < 1);
  assert.equal(isNight(new Date('2026-06-21T18:00Z'), [-95, 39]), false);
  assert.equal(isNight(new Date('2026-06-21T06:00Z'), [-95, 39]), true);
});

test('route length agrees with the router', () => {
  const r = buildRoute(trip);
  assert.ok(Math.abs(r.length - trip.summary.length * 1609.344) < 30);
  assert.ok(Math.abs(guidance(r, 0).time - trip.summary.time) < 2);
});

test('two-leg trips join without a gap and only the last arrival is final', () => {
  const r = buildRoute({ ...trip, legs: [trip.legs[0], trip.legs[0]] });
  assert.equal(r.maneuvers.filter((m) => m.final).length, 1);
  assert.equal(r.maneuvers.filter((m) => m.type >= 4 && m.type <= 6).length, 2);
});

test('car drives the whole route, slows for turns, and every turn is announced', () => {
  const r = buildRoute(trip);
  const car = new Vehicle();
  car.setPath(r);
  const voice = new Announcer({ units: 'miles' });
  const said = new Set();
  let t = 0, top = 0;
  const cornerSpeed = new Map();
  while (!car.done && t < 2000) {
    car.step(0.1); t += 0.1; top = Math.max(top, car.v);
    const g = guidance(r, car.s);
    if (voice.update(g, car.v)) said.add(g.index);
    if (g.toNext < 3) cornerSpeed.set(g.index, car.v);
  }
  assert.ok(car.done, 'arrived');
  assert.ok(top > 8 && top < 35);
  assert.deepEqual([...said], r.maneuvers.map((_, i) => i).slice(1));
  assert.ok(cornerSpeed.get(1) < 7, `took a right angle at ${cornerSpeed.get(1)} m/s`);
});

test('distance wording', () => {
  assert.deepEqual(formatDistance(100, 'miles'), ['330', 'ft']);
  assert.deepEqual(formatDistance(1609.344, 'miles'), ['1.0', 'mi']);
  assert.equal(spokenDistance(410, 'miles'), 'a quarter mile');
  assert.equal(spokenDistance(850, 'kilometers'), '900 meters');
});

test('sections of a long trip join into one drive with no arrival in the middle', () => {
  const leg = trip.legs[0];
  const one = buildRoute(trip);
  const r = buildRoute({ ...trip, summary: { time: trip.summary.time * 2 }, legs: [{ ...leg, joinsNext: true }, leg] });
  assert.equal(r.maneuvers.filter((m) => m.type >= 4 && m.type <= 6).length, 1);
  assert.equal(r.maneuvers.filter((m) => m.type >= 1 && m.type <= 3).length, 1);
  assert.ok(Math.abs(guidance(r, 0).time - 2 * guidance(one, 0).time) < 2);
});

test('GPX: reads Garmin route points in order and spots files that only have stops', () => {
  const garmin = `<gpx><wpt lat="1" lon="1"/><rte><name>A &amp; B</name>
    <rtept lat="-34.0" lon="150.7"><name>Home</name><extensions><gpxx:RoutePointExtension>
      <gpxx:rpt lat="-33.9" lon="150.71"/><gpxx:rpt lon="150.72" lat="-33.8"/></gpxx:RoutePointExtension></extensions></rtept>
    <rtept lat="-33.7" lon="150.8"/></rte></gpx>`;
  const r = parseGpx(garmin);
  assert.equal(r.name, 'A & B');
  assert.equal(r.detailed, true);
  assert.deepEqual(r.coords, [[150.7, -34], [150.71, -33.9], [150.72, -33.8], [150.8, -33.7]]);
  assert.equal(parseGpx('<gpx><rte><rtept lat="1" lon="2"/><rtept lat="2" lon="3"/></rte></gpx>').detailed, false);
  assert.throws(() => parseGpx('<gpx></gpx>'), /no route/);
});

test('stops ahead count down as they are passed', () => {
  const r = buildRoute({ ...trip, legs: [trip.legs[0], trip.legs[0]] });
  assert.equal(stopsAhead(r, 0), 2);
  assert.equal(stopsAhead(r, r.length / 2 + 5), 1);
  assert.equal(guidance(r, r.length).next.final, true);
});

test('sections always advance and respect both limits', () => {
  const cum = [0, 10, 20, 500, 510];
  assert.equal(sectionEnd(cum, 0, 10, 100), 2);
  assert.equal(sectionEnd(cum, 0, 1, 100), 1);
  assert.equal(sectionEnd(cum, 2, 10, 100), 3);
  assert.equal(sectionEnd(cum, 3, 10, 100), 4);
});

test('speed limit changes skip unknown stretches, repeats and blips', () => {
  const cum = [0, 100, 200, 300, 320, 500, 700];
  const changes = limitChanges({ cum, limits: [10, 10, 0, 25, 10, 20, 0] });
  assert.deepEqual(changes, [{ s: 0, limit: 10 }, { s: 500, limit: 20 }]);
  assert.deepEqual(nextChange(changes, 300, 10, 250), { limit: 20, distance: 200 });
  assert.equal(nextChange(changes, 300, 10, 100), null, 'too far');
  assert.equal(nextChange(changes, 300, 20, 250), null, 'already that limit');
  assert.equal(nextChange(changes, 600, 20, 250), null, 'none left');
});

test('signs repeat along a long stretch, but not where the limit is unknown', () => {
  const cum = [0, 5000, 7000, 12000];
  const route = { cum, limits: [30, 0, 30, 0], limitChanges: [{ s: 0, limit: 30 }], limitsTo: 3 };
  assert.deepEqual(signPoints(route).map((p) => p.s), [0, 2000, 4000, 8000, 10000]);
  assert.deepEqual(signPoints({ ...route, limitsTo: 1 }).map((p) => p.s), [0, 2000]);
});
