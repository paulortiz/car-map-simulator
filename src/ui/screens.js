// Content of each full-screen page. Every function returns HTML and changes nothing.
import { bearing, distance } from '../core/geo.js';
import { formatClock, formatDuration } from '../core/units.js';
import { header, note, segmented, stats, tile } from './components.js';
import { esc } from './dom.js';
import { compass, icon, turnIcon } from './icons.js';

/** Search categories: icon name -> [label, OpenStreetMap tags]. */
export const CATEGORIES = {
  fuel: ['Gas', ['amenity:fuel']],
  food: ['Food', ['amenity:restaurant', 'amenity:fast_food']],
  coffee: ['Coffee', ['amenity:cafe']],
  parking: ['Parking', ['amenity:parking']],
  bed: ['Lodging', ['tourism:hotel', 'tourism:motel']],
  hospital: ['Hospitals', ['amenity:hospital']],
};

const SETTINGS = [
  ['Units', 'units', [['miles', 'Miles'], ['kilometers', 'Kilometers']]],
  ['Map view', 'view', [['3d', '3-D'], ['2d', 'Track up'], ['north', 'North up']]],
  ['Colors', 'theme', [['auto', 'Auto'], ['day', 'Day'], ['night', 'Night']]],
  ['Voice', 'volume', [[0, 'Off'], [0.4, 'Quiet'], [0.8, 'Normal'], [1, 'Loud']]],
  ['Speed limits on streets', 'streetLimits', [[true, 'Show'], [false, 'Hide']]],
  ['Speeding chime', 'alertSpeed', [[true, 'On'], [false, 'Off']]],
  ['Toll roads', 'avoidTolls', [[false, 'Allow'], [true, 'Avoid']]],
  ['Highways', 'avoidHighways', [[false, 'Allow'], [true, 'Avoid']]],
  ['Ferries', 'avoidFerries', [[false, 'Allow'], [true, 'Avoid']]],
];

export function placeRows({ drive, format }, items, emptyNote) {
  if (!items.length) return note(emptyNote);
  return `<div class="list">${items.map((p, i) => `<button class="row" data-act="place" data-i="${i}">
    ${compass(bearing(drive.position, p.lngLat) - drive.heading)}<span><b>${esc(p.name)}</b><small>${esc(p.address)}</small></span>
    <em>${format.distance(distance(drive.position, p.lngLat))}</em></button>`).join('')}</div>`;
}

export const SCREENS = {
  home: ({ drive, settings }) => `<div class="status"><span>${formatClock(new Date())}</span><span>Simulated GPS</span></div>
    <div class="big">${tile('whereto', 'search', 'Where To?', 'data-tone="green"')}${tile('viewmap', 'map', 'View Map', 'data-tone="blue"')}</div>
    <div class="dock"><button data-act="volume">${icon(settings.volume ? 'sound' : 'mute')}${settings.volume ? 'Voice on' : 'Voice off'}</button>
      ${drive.active ? `<button data-act="stopnav">${icon('close')}Stop route</button>` : `<button data-act="locate">${icon('dot')}Use my location</button>`}
      <button data-act="settings">${icon('gear')}Settings</button></div>`,

  whereto: () => `${header('Where To?')}
    <form class="search"><label>${icon('search')}<input name="q" type="search" autocomplete="off" placeholder="Address, place or city" aria-label="Search for a place"></label></form>
    <div class="body"><div class="grid">
      ${tile('gohome', 'home', 'Go Home')}${tile('list', 'recent', 'Recent', 'data-list="recent"')}${tile('list', 'star', 'Saved', 'data-list="saved"')}
      ${Object.entries(CATEGORIES).map(([key, [label]]) => tile('cat', key, label, `data-cat="${key}"`)).join('')}</div>
      <div id="hits" hidden></div>
      <label class="import"><input type="file" id="gpx" accept=".gpx" hidden><span tabindex="0" role="button">${icon('map')}Load a Garmin route (GPX file)</span></label></div>`,

  list: (app, { title, items, note: emptyNote }) => `${header(title)}<div class="body">${placeRows(app, items, emptyNote)}</div>`,

  turns: ({ drive, format }) => `${header('Turns')}<div class="body list">${drive.route.maneuvers.slice(drive.guide.index).map((m) =>
    `<div class="row">${turnIcon(m)}<span><b>${esc(m.text)}</b></span><em>${format.distance(m.s - drive.along)}</em></div>`).join('')}</div>`,

  tripinfo: ({ drive, format }) => `${header('Trip Computer')}<div class="body">${stats([
    ['Speed', format.speed(drive.car.v)], ['Arrival', formatClock(drive.arrival)],
    ['Remaining', format.distance(drive.guide.remaining)], ['Driven', format.distance(drive.stats.distance)],
    ['Driving time', formatDuration(drive.stats.time)], ['Top speed', format.speed(drive.stats.top)]])}</div>`,

  summary: ({ format }, trip) => `${header('You have arrived')}<div class="body"><p class="where">${esc(trip.name)}</p>${stats([
    ['Distance', format.distance(trip.distance)], ['Driving time', formatDuration(trip.time)],
    ['Average speed', format.speed(trip.distance / Math.max(1, trip.time))], ['Top speed', format.speed(trip.top)]])}</div>`,

  settings: ({ settings }) => `${header('Settings')}<div class="body list">${SETTINGS.map(([label, key, options]) =>
    `<div class="setting"><span>${label}</span>${segmented('set', options, settings[key], `data-key="${key}"`)}</div>`).join('')}</div>`,
};
