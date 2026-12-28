import { spokenDistance } from './units.js';

/** Decides when a voice prompt is due. Speeds are m/s; pace is the simulation multiplier. */
export class Announcer {
  /** settings.units is read each time, so a change applies straight away. */
  constructor(settings) {
    this.settings = settings;
    this.stage = new Map(); // maneuver index -> smallest stage already spoken
  }

  update(g, v, pace = 1) {
    const near = Math.max(35, v * 7 * Math.min(pace, 3));
    const stages = [near];
    if (v > 11) stages.push(420);
    if (v > 20 || (v > 11 && pace < 3)) stages.push(850);
    if (v > 22) stages.push(3300);
    const usable = stages.filter((d, i) => i === 0 || d > near * 1.6);
    const crossed = usable.filter((d) => g.toNext <= d);
    if (!crossed.length) return null;
    const stage = Math.min(...crossed);
    const done = this.stage.get(g.index) ?? Infinity;
    if (stage >= done || (done <= near)) return null;
    this.stage.set(g.index, stage);
    if (stage === near) return g.next.say;
    const alert = g.next.alert.replace(/^You (will arrive|have arrived)/, 'you will arrive');
    return `In ${spokenDistance(g.toNext, this.settings.units)}, ${alert[0].toLowerCase()}${alert.slice(1)}`;
  }
}
