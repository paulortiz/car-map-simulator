import { sectionEnd } from '../core/geo.js';

const AHEAD = 15000; // metres of posted limits to keep loaded in front of the car

/** Loads speed limits for one route, a stretch at a time, as the car gets close to them. */
export class LimitLoader {
  constructor(route, load, onLoaded) {
    Object.assign(this, { route, load, onLoaded, loadedTo: 0, loading: false });
  }

  async keepAhead(s) {
    const { cum } = this.route;
    if (this.loading || this.loadedTo >= cum.length - 1 || cum[this.loadedTo] > s + AHEAD) return;
    this.loading = true;
    try {
      this.loadedTo = await this.load(this.route, this.loadedTo);
      this.onLoaded();
    } catch {
      // Posted limits are optional: skip this stretch and drive at the router's expected speed.
      this.loadedTo = sectionEnd(cum, this.loadedTo, Infinity, 80000);
    }
    this.loading = false;
  }
}
