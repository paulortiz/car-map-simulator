// The card beside the map: one place, or a trip with its stops and route choices.
import { distance } from '../core/geo.js';
import { summarize } from '../core/route.js';
import { formatDuration } from '../core/units.js';
import { STYLES } from '../services/routing.js';
import { esc } from './dom.js';
import { icon } from './icons.js';

const card = (closeAct, closeLabel, body) => `<div class="card">
  <button class="x" data-act="${closeAct}" aria-label="${closeLabel}">${icon('close')}</button>${body}</div>`;

export function placeCard({ place, drive, trip, store, format }) {
  const planning = trip.options.length > 0;
  const main = planning
    ? '<button class="go" data-act="addstop">Add to trip</button><button data-act="go">Go here only</button>'
    : '<button class="go" data-act="go">Go!</button>';
  const second = drive.active ? '<button data-act="stop">Add as next stop</button>'
    : planning ? '' : '<button data-act="carhere">Put car here</button>';
  return card('dismiss', 'Close', `
    <h2>${esc(place.name)}</h2><p>${esc(place.address)}</p>
    <p class="far">${format.distance(distance(drive.position, place.lngLat))} away in a straight line</p>
    ${main}${second}
    <div class="pair"><button data-act="save">${store.isSaved(place) ? 'Remove from saved' : 'Save'}</button>
      <button data-act="sethome">Set as home</button></div>`);
}

const stopRow = (stop, i) => `<li><span>${esc(stop.name)}</span>
  <button data-act="up" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Move ${esc(stop.name)} earlier">${icon('up')}</button>
  <button data-act="remove" data-i="${i}" aria-label="Remove ${esc(stop.name)}">${icon('close')}</button></li>`;

export function tripCard({ trip, format }) {
  const { stops, options, choice } = trip;
  const many = stops.length > 1;
  const routeRow = (r, i) => `<button data-act="pick" data-i="${i}" class="${i === choice ? 'on' : ''}" aria-pressed="${i === choice}">
    <b>${formatDuration(r.time)}</b><span>${format.distance(r.length)}</span>
    <em><strong>${r.alternate ? 'Alternative' : STYLES[r.style] || ''}</strong> ${esc(summarize(r))}</em></button>`;
  return card('cancel', 'Cancel', `
    <h2>${many ? `Trip with ${stops.length} stops` : esc(stops[0].name)}</h2>
    ${many ? `<ol class="stops">${stops.map(stopRow).join('')}</ol>` : ''}
    <button class="add" data-act="whereto">${icon('plus')}Add stop</button>
    <div class="routes">${options.map(routeRow).join('')}</div>
    ${options.some((r) => r.style === 'garmin') ? '' : '<p class="est">Estimates from OpenStreetMap, not Garmin’s own route. To see the real one, load a Garmin file from Where To?</p>'}
    <button class="go" data-act="start">Start</button>`);
}
