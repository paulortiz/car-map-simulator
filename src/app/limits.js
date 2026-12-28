import { sectionEnd } from '../core/geo.js';
import { limitChanges } from '../core/limits.js';

const AHEAD = 15000;       // metres of posted limits to keep loaded in front of the car
const RETRY_AFTER = 5000;  // milliseconds
const TRIES = 4;

/**
 * Loads speed limits for one route, a stretch at a time. Progress is kept on the route itself,
 * so a drive carries on from whatever was loaded while choosing it.
 */
export class LimitLoader {
  constructor(route, load, onLoaded) {
    Object.assign(this, { route, load, onLoaded, loading: false, failures: 0, retryAt: 0 });
  }

  get done() { return this.route.limitsTo >= this.route.cum.length - 1; }

  async keepAhead(s) {
    const { route } = this;
    if (this.loading || this.done || route.cum[route.limitsTo] > s + AHEAD || Date.now() < this.retryAt) return;
    this.loading = true;
    try {
      route.limitsTo = await this.load(route, route.limitsTo);
      route.limitChanges = limitChanges(route);
      this.failures = 0;
      this.onLoaded(route);
    } catch {
      // Limits are optional, so keep driving at the router's expected speed and ask again shortly.
      this.retryAt = Date.now() + RETRY_AFTER;
      if (++this.failures >= TRIES) {
        route.limitsTo = sectionEnd(route.cum, route.limitsTo, Infinity, 5000);
        this.failures = 0;
      }
    }
    this.loading = false;
  }
}
