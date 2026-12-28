// The trip being planned: its stops, the routes on offer, and where they come from.
import { bearing, pointAt } from '../core/geo.js';
import { parseGpx } from '../core/gpx.js';
import { NoRoad } from '../services/http.js';
import { followTrack, getChoices, getRoutes, loadLimits } from '../services/routing.js';
import { LimitLoader } from './limits.js';

const PREVIEW_LIMITS = 200000; // metres; on longer routes signs load during the drive instead
const WAITING = 60000; // long enough for the slowest plan; hidden as soon as it finishes

export class Trip {
  constructor(app) {
    this.app = app;
    this.request = 0;  // raised to make replies to older requests be ignored
    this.clear();
  }

  clear() {
    this.request++;
    this.busy = false; // the card is locked while a trip is being worked out
    this.stops = [];
    this.options = [];
    this.choice = 0;
  }

  get chosen() { return this.options[this.choice]; }

  /** Shows the chosen route, with its speed limit signs once they arrive. */
  async showChosen() {
    const { chosen, options, app } = this;
    const show = () => { if (this.chosen === chosen) app.showLimits(chosen); };
    app.map.showRoutes(options, chosen);
    show();
    if (chosen.length > PREVIEW_LIMITS) return;
    const loader = new LimitLoader(chosen, loadLimits, show);
    while (!loader.done && !loader.failures && this.chosen === chosen) await loader.keepAhead(chosen.length);
  }

  offer(options, stops) {
    Object.assign(this, { options, stops, choice: 0, busy: false });
  }

  /** Runs one request with the card locked. Returns null if something newer replaced it. */
  async working(message, job) {
    const request = ++this.request;
    this.busy = true;
    this.app.render();
    this.app.toast.show(message, WAITING);
    try {
      const value = await job();
      return request === this.request ? { value } : null;
    } catch (error) {
      return request === this.request ? { error } : null;
    } finally {
      if (request === this.request) {
        this.busy = false;
        this.app.toast.hide();
      }
    }
  }

  origin() {
    const { position, heading, car } = this.app.drive;
    return { lngLat: position, heading: car.v > 1 ? heading : undefined };
  }

  /** Works out routes through `stops`. `added` is the place just chosen, if any. */
  async plan(stops, added) {
    const { app } = this;
    const done = await this.working('Calculating route…', () => getChoices([this.origin(), ...stops], app.settings));
    if (!done) return false;
    if (done.error) { this.failed(done.error, added); return false; }
    if (added) app.store.addRecent(added);
    app.showTrip(done.value, stops);
    return true;
  }

  /** Adds a stop in front of the others without ending the current drive. */
  async addToDrive(stop) {
    const { app } = this;
    const { drive } = app;
    const stops = [stop, ...drive.stops];
    const done = await this.working('Calculating route…', async () => {
      const [route] = await getRoutes([this.origin(), ...stops], { ...app.settings, style: drive.route.style });
      return route;
    });
    if (!done || !drive.active) return;
    if (done.error) { this.failed(done.error, stop); return; }
    app.store.addRecent(stop);
    drive.follow(done.value, stops);
    app.showDrive();
  }

  failed(error, added) {
    const { app } = this;
    // Bring the place back so moving the car there is one tap away.
    if (added) app.showPlace(added); else app.render();
    const canMoveCar = !app.drive.active && !this.options.length;
    app.toast.show(!(error instanceof NoRoad) ? 'The route service is not responding. Try again in a moment.'
      : `You can’t drive there from here.${canMoveCar ? ' Choose “Put car here” to start from that area.' : ''}`, 7000);
  }

  /** Loads a route that a real Garmin calculated, and offers the app's own routes next to it. */
  async importFile(file) {
    const { app } = this;
    let gpx;
    try {
      if (file.size > 40e6) throw new Error('That file is too large.');
      gpx = parseGpx(await file.text());
    } catch (e) {
      app.toast.show(e.message, 7000);
      return;
    }
    const [start, ...rest] = gpx.coords;
    const end = { name: gpx.name || file.name.replace(/\.gpx$/i, ''), address: 'From your GPX file', lngLat: rest.at(-1) };
    if (!gpx.detailed) {
      app.moveCar(start);
      const stops = [...rest.slice(0, -1).map((lngLat, i) => ({ name: `Stop ${i + 1}`, address: '', lngLat })), end];
      if (await this.plan(stops)) app.toast.show('This file only has the stops, not the roads Garmin chose, so these routes are estimates.', 9000);
      return;
    }

    const done = await this.working('Reading the route…', async () => {
      const own = await followTrack(gpx.coords, app.settings);
      return [own, ...await getChoices([{ lngLat: start }, end], app.settings).catch(() => [])];
    });
    if (!done) return;
    if (done.error) { app.render(); app.toast.show('That route could not be matched to roads. Try again in a moment.', 7000); return; }
    const [own] = done.value;
    app.moveCar(start, bearing(start, pointAt(own, 30)));
    app.showTrip(done.value, [end]);
    if (own.matched < 0.95) app.toast.show(`Only ${Math.round(own.matched * 100)}% of the file’s path could be matched to roads.`, 8000);
    else if (gpx.count > 1) app.toast.show(`The file has ${gpx.count} routes. This is the most detailed one.`, 5000);
  }
}
