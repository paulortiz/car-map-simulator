/** A short message over the screen. */
export class Toast {
  constructor(el) { this.el = el; }

  show(text, ms = 3500) {
    this.el.textContent = text;
    this.el.classList.add('show');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.hide(), ms);
  }

  hide() { this.el.classList.remove('show'); }
}
