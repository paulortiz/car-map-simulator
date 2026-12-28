/**
 * Runs `frame(seconds, now)` on each screen refresh for as long as it returns true, then sleeps
 * until wake(). A parked car with a still camera therefore costs nothing.
 */
export class Loop {
  constructor(frame) {
    this.frame = frame;
    this.running = false;
  }

  wake() {
    this.again = true;
    if (this.running) return;
    this.running = true;
    this.last = null;
    requestAnimationFrame(this.step);
  }

  step = (now) => {
    // Cap the step, so returning to a background tab does not jump the car ahead.
    const seconds = this.last === null ? 1 / 60 : Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.again = false;
    const more = this.frame(seconds, now);
    this.running = more || this.again;
    if (this.running) requestAnimationFrame(this.step);
  };
}
