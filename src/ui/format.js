// Formatting that follows the units chosen in settings.
import { formatDistance, speedUnit, speedValue } from '../core/units.js';

export class Format {
  constructor(settings) { this.settings = settings; }
  get unit() { return speedUnit(this.settings.units); }
  distance(m) { return formatDistance(m, this.settings.units).join(' '); }
  distanceHtml(m) { const [n, unit] = formatDistance(m, this.settings.units); return `${n}<small>${unit}</small>`; }
  speedNumber(v) { return speedValue(v, this.settings.units); }
  speed(v) { return `${this.speedNumber(v)} ${this.unit}`; }
}
