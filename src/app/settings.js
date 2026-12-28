// Preferences and saved places, kept in this browser.
import { distance } from '../core/geo.js';

const KEY = 'gps';
const samePlace = (a, b) => distance(a.lngLat, b.lngLat) < 20;

const defaults = () => ({
  units: globalThis.navigator?.language === 'en-US' ? 'miles' : 'kilometers',
  volume: 0.8, theme: 'auto', view: '3d', alertSpeed: true, streetLimits: true,
  avoidTolls: false, avoidHighways: false, avoidFerries: false,
  start: { lngLat: [-94.7989, 38.8554], heading: 0 }, home: null, recent: [], saved: [],
});

export class Settings {
  constructor(storage) {
    this.storage = storage;
    Object.assign(this.values = defaults(), this.read());
  }

  read() {
    try { return JSON.parse(this.storage.getItem(KEY)) || {}; } catch { return {}; }
  }

  set(patch) {
    Object.assign(this.values, patch);
    try { this.storage.setItem(KEY, JSON.stringify(this.values)); } catch { /* private browsing */ }
  }

  addRecent(place) {
    this.set({ recent: [place, ...this.values.recent.filter((p) => !samePlace(p, place))].slice(0, 15) });
  }

  isSaved(place) { return this.values.saved.some((p) => samePlace(p, place)); }

  toggleSaved(place) {
    const { saved } = this.values;
    this.set({ saved: this.isSaved(place) ? saved.filter((p) => !samePlace(p, place)) : [place, ...saved] });
  }
}
