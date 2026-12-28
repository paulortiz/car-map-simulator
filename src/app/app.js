// Puts the parts together and moves between showing a place, a trip and a drive.
import { isNight } from '../core/sun.js';
import { GpsMap } from '../map/gps-map.js';
import { describe } from '../services/places.js';
import { getRoutes, loadLimits } from '../services/routing.js';
import { $ } from '../ui/dom.js';
import { Format } from '../ui/format.js';
import { Hud } from '../ui/hud.js';
import { Pages } from '../ui/pages.js';
import { renderSimBar } from '../ui/sim-bar.js';
import { Toast } from '../ui/toast.js';
import { chime, hush, speak } from '../ui/voice.js';
import { listen } from './actions.js';
import { Drive } from './drive.js';
import { Loop } from './loop.js';
import { Settings } from './settings.js';
import { Trip } from './trip.js';

const HUD_EVERY = 100, PAGE_EVERY = 1000, THEME_EVERY = 5000; // milliseconds

export class App {
  constructor() {
    this.screen = $('#screen');
    this.store = new Settings(globalThis.localStorage);
    this.settings = this.store.values;
    this.place = null; // the place on the card, if one is open
    this.format = new Format(this.settings);
    this.toast = new Toast($('#toast'));
    this.trip = new Trip(this);
    this.loop = new Loop((seconds, now) => this.frame(seconds, now));
    this.drive = new Drive(this.settings, { getRoutes, loadLimits }, {
      say: (text) => speak(text, this.settings.volume),
      notice: (text) => this.toast.show(text),
      routeChanged: (route) => { this.map.showRoutes([], route); this.showLimits(route); },
      limitsLoaded: (route) => this.showLimits(route),
      turnChanged: (route, maneuver) => this.map.showTurn(route, maneuver),
      stopsChanged: () => this.showPins(),
      speeding: () => { if (this.settings.alertSpeed) chime(this.settings.volume); },
      arrived: (summary) => { this.leaveDrive(); this.pages.open('summary', summary); },
    });
    this.map = new GpsMap($('#map'), this.drive.position, {
      tap: (lngLat) => this.tapped(lngLat),
      followChanged: () => { this.hud.render(); this.loop.wake(); },
      resized: () => this.loop.wake(),
    });
    this.hud = new Hud($('#hud'), this);
    this.pages = new Pages($('#page'), this, {
      onFile: (file) => this.trip.importFile(file),
      // Covered buttons should not be reachable with the keyboard.
      onToggle: (open) => { this.hud.el.inert = open; this.loop.wake(); },
    });
    listen(this);
  }

  start() {
    this.applyStreetLimits();
    this.applyTheme();
    this.render();
    this.pages.open('home');
    setInterval(() => this.applyTheme(), THEME_EVERY);
    this.map.load().catch(() => this.toast.show('The map could not load. Check your internet connection and reload.', 8000));
    this.loop.wake();
  }

  /** One screen refresh. Returns whether another is needed. */
  frame(seconds, now) {
    const { drive, map, pages } = this;
    if (drive.running) drive.tick(seconds);
    map.setCar(drive.position, drive.heading);
    // Nobody can see the camera move behind a page, so leave it until the page closes.
    const hidden = pages.current && drive.active;
    const moving = !hidden && map.chase(drive.position, drive.heading, {
      speed: drive.car.v, toNext: drive.active ? drive.guide.toNext : Infinity, view: this.settings.view, dt: seconds,
    });
    if (drive.active && !(now - this.hudAt < HUD_EVERY)) { this.hudAt = now; this.hud.update(); }
    if (drive.active && pages.current === 'tripinfo' && !(now - this.pageAt < PAGE_EVERY)) { this.pageAt = now; pages.open('tripinfo'); }
    return drive.running || moving;
  }

  render() {
    this.hud.render();
    renderSimBar($('#sim'), this);
  }

  applyTheme() {
    const { theme } = this.settings;
    const when = this.drive.active ? new Date(this.drive.clock) : new Date();
    const shown = theme === 'auto' ? (isNight(when, this.drive.position) ? 'night' : 'day') : theme;
    this.screen.dataset.theme = shown;
    this.map.setTheme(shown);
  }

  applyStreetLimits() { this.map.setStreetLimits(this.settings.streetLimits, this.settings.units); }

  // ---------- what is on screen ----------
  get wide() { return this.screen.clientWidth > this.screen.clientHeight; }

  /** Stops of the drive, or of the trip being planned. */
  get stops() { return this.drive.active ? this.drive.stops : this.trip.stops; }

  showLimits(route) { this.map.showLimits(route, this.settings.units); }

  showPins() { this.map.setPins(this.place ? [...this.stops, this.place] : this.stops); }

  showPlace({ name, address, lngLat }) {
    this.place = { name, address, lngLat };
    this.pages.close();
    this.showPins();
    const { clientWidth: w, clientHeight: h } = this.screen;
    this.map.showPlace(lngLat, this.wide ? [w * 0.18, 0] : [0, -h * 0.18]);
    this.render();
  }

  /** Closes the place card and goes back to whatever was behind it. */
  dismissPlace() {
    this.place = null;
    this.showPins();
    this.render();
    if (this.trip.options.length) this.frameTrip(); else this.map.setFollow(true);
  }

  showTrip(options, stops) {
    if (this.drive.active) this.endDrive();
    this.place = null;
    this.trip.offer(options, stops);
    this.pages.close();
    this.showPins();
    this.render();
    this.trip.showChosen();
    this.frameTrip();
  }

  frameTrip() {
    const card = this.hud.cardSize();
    this.map.fit(this.trip.options, this.wide
      ? { top: 60, bottom: 60, left: card.width + 60, right: 90 }
      : { top: 50, bottom: card.height + 40, left: 40, right: 80 });
  }

  showDrive() {
    this.place = null;
    this.pages.close();
    this.showPins();
    this.map.recenter();
    this.render();
    this.loop.wake();
  }

  startDrive() {
    const { chosen, stops } = this.trip;
    this.trip.clear();
    this.drive.start(chosen, stops);
    this.showDrive();
  }

  endDrive() {
    this.drive.stop();
    hush();
    this.leaveDrive();
  }

  /** Clears everything about a trip or drive from the screen. */
  leaveDrive() {
    this.trip.clear();
    this.place = null;
    this.toast.hide();
    this.store.set({ start: { lngLat: this.drive.position, heading: this.drive.heading } });
    this.map.showRoutes([], null);
    this.showPins();
    this.map.setFollow(true);
    this.render();
    this.loop.wake();
  }

  moveCar(lngLat, heading = this.drive.heading) {
    this.drive.stop();
    this.drive.place(lngLat, heading);
    this.pages.close();
    this.leaveDrive();
  }

  async tapped(lngLat) {
    // While following the car, taps are more likely an accident than a choice.
    if (this.trip.busy || (this.drive.active && this.map.follow)) return;
    this.showPlace({ name: 'Dropped pin', address: `${lngLat[1].toFixed(5)}, ${lngLat[0].toFixed(5)}`, lngLat });
    const { place } = this;
    const found = await describe(lngLat).catch(() => null);
    if (found && this.place === place) { Object.assign(place, found); this.hud.render(); }
  }
}
