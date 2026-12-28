// Everything drawn over the map.
import { bannerText } from '../core/route.js';
import { formatClock, formatDuration } from '../core/units.js';
import { placeCard, tripCard } from './cards.js';
import { roundButton } from './components.js';
import { $, esc, swap } from './dom.js';
import { icon, laneIcon, turnIcon } from './icons.js';

const LIVE = ['b-icon', 'b-dist', 'b-text', 'b-then', 'lanes', 'sign', 'speed', 'limit', 'next-limit', 'street', 'eta', 'left'];
const SHOW_LANES = 900; // metres before a turn

export class Hud {
  constructor(el, app) {
    Object.assign(this, { el, app });
  }

  render() {
    const { app } = this;
    const { drive, trip, place, map } = app;
    const tools = `<div class="zoom">${roundButton('zoomin', 'plus', 'Zoom in')}${roundButton('zoomout', 'minus', 'Zoom out')}
      ${roundButton('street', 'person', 'Open Google Street View in a new tab')}${document.fullscreenEnabled ? roundButton('full', 'expand', 'Full screen') : ''}</div>`;
    const recenter = map.follow ? '' : `<button class="recenter" data-act="center">${icon('center')}Re-center</button>`;
    this.live = null;
    if (place) swap(this.el, tools + placeCard(app));
    else if (trip.options.length) swap(this.el, tools + tripCard(app));
    else if (drive.active) this.renderDriving(tools + recenter);
    else {
      swap(this.el, `${tools}${recenter}<div class="bottom idle">
        <button class="wide" data-act="whereto">${icon('search')}Where To?</button>
        <span class="hint">Tap the map to choose a place</span>${roundButton('menu', 'menu', 'Menu', 'flat')}</div>`);
    }
    // While a trip is being worked out its card can only be closed.
    if (trip.busy) this.el.querySelectorAll('.card > :not(.x)').forEach((part) => { part.inert = true; });
  }

  renderDriving(extras) {
    swap(this.el, `<button class="banner" data-act="turns" aria-label="Show turn list"><span id="b-icon"></span><span id="b-dist"></span><span id="b-text"></span><span id="b-then"></span></button>
      <div id="lanes"></div><div id="sign"></div><div id="next-limit"></div>${extras}
      ${roundButton('stopnav', 'close', 'Stop navigation', 'stop')}
      <div class="bottom"><button class="speed" data-act="tripinfo" aria-label="Trip computer"><b id="speed"></b><small>${this.app.format.unit}</small></button>
        <div id="limit"></div><div id="street"></div>
        <div class="eta"><small>Arrival</small><b id="eta"></b><span id="left"></span></div>
        ${roundButton('menu', 'menu', 'Menu', 'flat')}</div>`);
    this.live = new Map(LIVE.map((id) => [id, { el: $(`#${id}`, this.el), html: '' }]));
    this.speedBox = $('.speed', this.el);
    this.update();
  }

  /** Changes one live value, touching the page only when it really differs. */
  put(id, html) {
    const slot = this.live.get(id);
    if (slot.html !== html) slot.el.innerHTML = slot.html = html;
  }

  /** Refreshes the live values while driving. */
  update() {
    if (!this.live) return;
    const { drive, format } = this.app;
    const { next, then, toNext, time, remaining, street } = drive.guide;
    const { lost } = drive;
    this.put('b-icon', lost ? icon('recent') : turnIcon(next));
    this.put('b-dist', lost ? '' : format.distanceHtml(toNext));
    this.put('b-text', lost ? 'Recalculating' : esc(bannerText(next)));
    this.put('b-then', !lost && then ? `then ${turnIcon(then)}` : '');
    const close = !lost && toNext < SHOW_LANES;
    this.put('lanes', close && next.lanes ? next.lanes.map(laneIcon).join('') : '');
    this.put('sign', close ? signHtml(next.sign) : '');
    this.put('speed', String(format.speedNumber(drive.car.v)));
    this.put('limit', this.limitHtml(drive.car.limit));
    const change = drive.nextLimit;
    this.put('next-limit', change ? `${this.limitHtml(change.limit)}<span>in ${format.distance(change.distance)}</span>` : '');
    this.put('street', esc(street));
    this.put('eta', formatClock(drive.arrival));
    this.put('left', `${formatDuration(time)} · ${format.distance(remaining)}`);
    this.speedBox.classList.toggle('over', drive.speeding);
  }

  limitHtml(limit) {
    const number = limit ? this.app.format.speedNumber(limit) : '–';
    return this.app.settings.units === 'miles'
      ? `<div class="us"><small>SPEED LIMIT</small><b>${number}</b></div>`
      : `<div class="eu"><b>${number}</b></div>`;
  }

  /** Space the card takes up, so the map can frame things beside it. */
  cardSize() {
    const { offsetWidth: width = 0, offsetHeight: height = 0 } = $('.card', this.el) ?? {};
    return { width, height };
  }
}

function signHtml(sign) {
  if (!sign || !(sign.exit.length || sign.toward.length)) return '';
  const exit = sign.exit.length ? `<i>EXIT ${esc(sign.exit.join(' '))}</i>` : '';
  return `${exit}<b>${esc([...sign.branch, ...sign.toward].slice(0, 3).join(' · '))}</b>`;
}
