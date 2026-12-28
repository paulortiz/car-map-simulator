// One simulated drive: the car, the route the navigator expects, and what happens when they differ.
// Knows nothing about the page. It reports through `hooks`, so it can be tested on its own.
import { Announcer } from '../core/announcer.js';
import { pointAt, project } from '../core/geo.js';
import { nextChange } from '../core/limits.js';
import { guidance, isArrival, stopsAhead } from '../core/route.js';
import { Vehicle } from '../core/vehicle.js';
import { LimitLoader } from './limits.js';

const OFF_ROUTE = 30;  // metres from the route before it counts as missed
const RETRY_WAIT = 1200;

export class Drive {
  /**
   * hooks: say(text), notice(text), routeChanged(route), turnChanged(route, maneuver), stopsChanged(stops),
   *        limitsLoaded(route), speeding(), arrived({name, distance, time, top})
   */
  constructor(settings, routing, hooks) {
    Object.assign(this, { settings, routing, hooks });
    this.car = new Vehicle();
    this.position = settings.start.lngLat;
    this.heading = settings.start.heading;
    this.route = null;
    this.stops = [];       // places still ahead; the last one is the destination
    this.pace = 1;
    this.paused = false;
    this.request = 0;      // raised to make replies to older requests be ignored
    this.setDriver(0);
  }

  get active() { return !!this.route; }
  get running() { return this.active && !this.paused; }
  get lost() { return this.offRoute || this.rerouting; }
  get speeding() { return this.car.limit > 0 && this.car.v > this.car.limit + 0.9; }
  /** The limit coming up, shown about 15 seconds ahead. */
  get nextLimit() {
    return this.lost ? null : nextChange(this.route.limitChanges, this.along, this.car.limit, Math.max(250, this.car.v * 15));
  }
  get arrival() { return new Date(this.clock + this.guide.time * 1000); }

  /** Driver habit: how many steps above (or below) the limit to drive. */
  setDriver(steps) {
    this.driver = steps;
    this.car.setOffset(steps * (this.settings.units === 'miles' ? 5 / 2.236936 : 10 / 3.6));
  }

  /** Moves the parked car. */
  place(lngLat, heading = this.heading) {
    this.position = lngLat;
    this.heading = heading;
  }

  start(route, stops) {
    this.car.v = 0;
    this.paused = false;
    this.clock = Date.now();
    this.stats = { distance: 0, time: 0, top: 0 };
    this.follow(route, stops);
    this.hooks.say(route.maneuvers[0].say);
  }

  /** Makes `route` the one to guide along, with the car driving it too. */
  follow(route, stops = this.stops, s = project(route, this.position, 0, 1500).s) {
    this.request++;
    this.route = route;
    this.stops = stops;
    this.along = s;
    this.offRoute = this.rerouting = false;
    this.shownTurn = -1;
    this.announcer = new Announcer(this.settings);
    this.limits = new LimitLoader(route, this.routing.loadLimits, () => {
      if (this.car.path === route) this.car.plan();
      if (this.route === route) this.hooks.limitsLoaded(route);
    });
    this.car.setPath(route, s);
    this.guide = guidance(route, s);
    this.hooks.routeChanged(route);
  }

  stop() {
    this.request++;
    this.route = this.car.path = null;
    this.stops = [];
    this.car.v = 0;
    this.offRoute = this.rerouting = false;
  }

  tick(seconds) {
    const { car } = this;
    // Hold real time while recalculating, so the car does not outrun the network.
    const pace = this.rerouting ? 1 : this.pace;
    const dt = seconds * pace, before = car.s;
    car.step(dt);
    this.clock += dt * 1000;
    this.stats.time += dt;
    this.stats.distance += car.s - before;
    this.stats.top = Math.max(this.stats.top, car.v);
    this.position = car.position;
    this.heading = car.heading;

    this.locate();
    this.limits.keepAhead(this.along);
    if (car.done && car.path === this.route) return this.arrive();
    if (!this.offRoute) {
      this.passStops();
      this.guide = guidance(this.route, this.along);
      const line = this.announcer.update(this.guide, car.v, pace);
      if (line) this.hooks.say(line);
      if (this.shownTurn !== this.guide.index) {
        this.shownTurn = this.guide.index;
        this.hooks.turnChanged(this.route, this.guide.next);
      }
    }
    if (this.speeding && !this.wasSpeeding) this.hooks.speeding();
    this.wasSpeeding = this.speeding;
  }

  /** Works out where the car is on the expected route, or that it has left it. */
  locate() {
    if (this.car.path === this.route) { this.along = this.car.s; return; }
    const hit = project(this.route, this.position, this.along - 60, this.along + 400);
    if (hit.dist < OFF_ROUTE) this.along = Math.max(this.along, hit.s);
    else if (!this.offRoute) this.recalculate();
  }

  /** Forgets stops already passed, so a later recalculation does not go back to them. */
  passStops() {
    const ahead = Math.max(1, stopsAhead(this.route, this.along));
    if (this.stops.length <= ahead) return;
    this.stops = this.stops.slice(-ahead);
    this.hooks.stopsChanged(this.stops);
  }

  arrive() {
    const summary = { name: this.stops.at(-1)?.name, ...this.stats };
    this.stop();
    this.hooks.say('You have arrived at your destination');
    this.hooks.arrived(summary);
  }

  requestRoute(options) {
    return this.routing.getRoutes([{ lngLat: this.position, heading: this.heading }, ...this.stops],
      { ...this.settings, style: this.route.style }, options);
  }

  async recalculate() {
    this.offRoute = this.rerouting = true;
    const request = ++this.request;
    this.hooks.notice('Recalculating…');
    this.hooks.say('Recalculating');
    for (let attempt = 0; attempt < 3; attempt++) {
      const [route] = await this.requestRoute().catch(() => []);
      if (request !== this.request) return;
      const hit = route && project(route, this.position, 0, 2000);
      if (hit?.dist < 20) { this.resume(route, hit.s); return; }
      await new Promise((done) => setTimeout(done, RETRY_WAIT));
      if (request !== this.request) return;
    }
    // The car's own path is a valid route to the same place, so fall back to it.
    this.resume(this.car.path, this.car.s);
  }

  resume(route, s) {
    this.follow(route, this.stops, s);
    this.hooks.notice('New route ready');
  }

  /** Sends the car straight past the next turn while the navigator still expects it. */
  async missTurn() {
    const { route, guide: { next, index, toNext }, hooks } = this;
    if (this.car.path !== route || this.rerouting) return;
    if (isArrival(next)) { hooks.notice('The next maneuver is a stop, so there is no turn to miss.'); return; }
    if (toNext < 50) { hooks.notice('Too close to this turn. Try again before the next one.'); return; }
    const request = ++this.request;
    const following = route.maneuvers[index + 1]?.s ?? route.length;
    const pastTurn = pointAt(route, next.s + Math.min(25, (following - next.s) / 2));
    hooks.notice('The driver will miss the next turn.');
    const [detour] = await this.requestRoute({ exclude: [pastTurn] }).catch(() => []);
    if (request !== this.request) return;
    if (!detour) { hooks.notice('There is no other way to go from here.'); return; }
    const hit = project(detour, this.position, 0, 2000);
    if (hit.dist > 25 || this.along > next.s - 5) { hooks.notice('Too late, the car already took the turn.'); return; }
    this.car.setPath(detour, hit.s);
  }

  /** Jumps to just before the next turn. The skipped stretch does not count as driven. */
  skipAhead() {
    if (this.car.path !== this.route) { this.hooks.notice('Wait for the new route first.'); return; }
    if (this.guide.toNext < 200) { this.hooks.notice('The next turn is right ahead.'); return; }
    this.car.s = this.along = this.guide.next.s - 180;
    this.car.v = Math.min(this.car.v, 12);
  }
}
