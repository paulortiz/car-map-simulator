// Simulated car: follows a path, obeys limits, slows for corners, stops at the end.
import { angleDiff, headingAt, pointAt, segmentAt } from './geo.js';

const BRAKE = 2.2;   // comfortable braking, m/s^2
const LATERAL = 2.4; // comfortable cornering, m/s^2

export class Vehicle {
  constructor() {
    this.path = null;
    this.s = 0;
    this.v = 0;
    this.offset = 0; // how far above the limit the driver goes, m/s
  }

  setPath(path, s = 0) {
    this.path = path;
    this.s = s;
    const { coords, cum } = path;
    this.corner = new Float32Array(coords.length).fill(Infinity);
    for (let i = 1; i < coords.length - 1; i++) {
      const before = headingAt(path, cum[i] - 10, 5), after = headingAt(path, cum[i] + 10, 5);
      const turn = Math.abs(angleDiff(before, after)) * Math.PI / 180;
      if (turn > 0.12) this.corner[i] = Math.max(3.2, Math.sqrt((LATERAL * 20) / turn));
    }
    this.plan();
  }

  setOffset(offset) {
    this.offset = offset;
    if (this.path) this.plan();
  }

  segmentSpeed(i) {
    return Math.max(4, (this.path.limits[i] || this.path.cruise[i]) + this.offset);
  }

  /** Backward pass so the car starts braking early enough for whatever is ahead. */
  plan() {
    const { cum } = this.path;
    const n = cum.length;
    this.max = new Float32Array(n);
    for (let i = n - 2; i >= 0; i--) {
      const reach = Math.sqrt(this.max[i + 1] ** 2 + 2 * BRAKE * (cum[i + 1] - cum[i]));
      this.max[i] = Math.min(this.corner[i], this.segmentSpeed(i), reach);
    }
  }

  step(dt) {
    const { cum, length } = this.path;
    for (let left = dt; left > 0 && this.s < length; left -= 0.05) {
      const h = Math.min(0.05, left);
      const i = segmentAt(cum, this.s);
      const target = Math.max(0.8, Math.min(this.segmentSpeed(i),
        Math.sqrt(this.max[i + 1] ** 2 + 2 * BRAKE * (cum[i + 1] - this.s))));
      const accel = Math.max(0.7, 2.8 - this.v * 0.06);
      this.v = this.v < target ? Math.min(target, this.v + accel * h) : Math.max(target, this.v - 4 * h);
      this.s = Math.min(length, this.s + this.v * h);
    }
    if (this.s >= length) this.v = 0;
  }

  get done() { return !!this.path && this.s >= this.path.length; }
  get position() { return pointAt(this.path, this.s); }
  get heading() { return headingAt(this.path, this.s); }
  get limit() { return this.path ? this.path.limits[segmentAt(this.path.cum, this.s)] : 0; }
}
