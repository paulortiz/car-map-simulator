import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { angleDiff } from '../core/geo.js';
import { LAYERS, SIGN_LAYER, SOURCES, limitData, routeData, turnData } from './route-layers.js';
import { drawSign, signName } from './signs.js';
import { addStreetLimits, focusStreetLimits, updateStreetLimits } from './street-limits.js';
import { recolor } from './theme.js';

// Bundled builds cannot find the worker on their own.
maplibregl.setWorkerUrl(workerUrl);

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const CAR = '<svg viewBox="0 0 64 64"><path d="M32 3l25 57-25-13L7 60z" fill="#1d63d8" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="M32 8v37L12 56z" fill="#5fa0ff"/></svg>';
const FLAT = { pitch: 0, bearing: 0 };
const NO_PADDING = { top: 0, bottom: 0, left: 0, right: 0 };

export class GpsMap {
  /** events: tap(lngLat), followChanged(on), resized() */
  constructor(container, center, events) {
    this.events = events;
    this.sources = { ...SOURCES };
    this.streetLimits = { on: false, units: 'kilometers' };
    this.follow = true;
    this.zoomBias = 0;
    this.pins = [];
    this.map = new maplibregl.Map({
      container, center, zoom: 15, pitch: 0, maxPitch: 75, attributionControl: { compact: true },
      style: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#d8d3c4' } }] },
    });
    this.map.on('dragstart', () => this.setFollow(false));
    this.map.on('click', (e) => events.tap(e.lngLat.toArray()));
    focusStreetLimits(this.map, () => (this.follow ? this.car.getLngLat() : this.map.getCenter()).toArray());
    // Speed signs are drawn when first needed. The base style also names icons its own image set
    // lacks; leave those blank instead of warning about each.
    this.map.setMissingStyleImageResolver((id) => {
      const sign = drawSign(id);
      if (sign) this.map.addImage(id, sign, { pixelRatio: 2 });
      else this.map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) });
    });

    const element = document.createElement('div');
    element.className = 'car';
    element.innerHTML = CAR;
    this.car = new maplibregl.Marker({ element, rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat(center).addTo(this.map);

    new ResizeObserver(([entry]) => {
      this.height = entry.contentRect.height;
      this.map.resize();
      events.resized();
    }).observe(container);
    this.height = container.clientHeight;
  }

  async load() {
    const res = await fetch(STYLE_URL);
    if (!res.ok) throw new Error('Map style did not load');
    this.base = await res.json();
    this.applyTheme();
  }

  setTheme(theme) {
    if (this.theme === theme) return;
    this.theme = theme;
    if (this.base) this.applyTheme();
  }

  applyTheme() {
    const style = recolor(this.base, this.theme);
    for (const [id, data] of Object.entries(this.sources)) style.sources[id] = { type: 'geojson', data, tolerance: 0.2 };
    const firstLabel = style.layers.findIndex((l) => l.type === 'symbol' && !l.id.startsWith('road_one_way_arrow'));
    style.layers.splice(firstLabel, 0, ...LAYERS);
    addStreetLimits(style, firstLabel + LAYERS.length, this.streetLimits);
    style.layers.push(SIGN_LAYER);
    this.map.setStyle(style, { diff: false });
  }

  /** Data set before the style is ready waits here and is included by applyTheme. */
  setSources(changes) {
    Object.assign(this.sources, changes);
    for (const [id, data] of Object.entries(changes)) this.map.getSource(id)?.setData(data);
  }

  showRoutes(routes, chosen) { this.setSources(routeData(routes, chosen)); }
  showTurn(route, maneuver) { this.setSources(turnData(route, maneuver)); }

  /** Signs on every street in view, or not. */
  setStreetLimits(on, units) {
    this.streetLimits = { on, units };
    updateStreetLimits(this.map, this.streetLimits);
  }

  showLimits(route, units) { this.setSources(limitData(route, (limit) => signName(limit, units))); }

  setPins(places) {
    this.pins.forEach((pin) => pin.remove());
    this.pins = places.map((p) => new maplibregl.Marker({ color: '#d8232a' }).setLngLat(p.lngLat).addTo(this.map));
  }

  setCar(lngLat, heading) { this.car.setLngLat(lngLat).setRotation(heading); }

  setFollow(on) {
    if (this.follow === on) return;
    this.follow = on;
    this.events.followChanged(on);
  }

  recenter() {
    this.zoomBias = 0;
    this.setFollow(true);
  }

  zoomBy(steps) {
    if (this.follow) this.zoomBias = Math.max(-5, Math.min(3, this.zoomBias + steps));
    else this.map.zoomTo(this.map.getZoom() + steps, { duration: 200 });
  }

  /** Moves the camera one step towards the car. Returns false once there is nothing left to move. */
  chase(position, heading, { speed, toNext, view, dt }) {
    if (!this.follow) return false;
    const { map } = this;
    const tilted = view === '3d', north = view === 'north';
    const cruising = 17.4 - Math.min(2.4, speed * 0.075);
    const target = (toNext < 220 ? Math.max(cruising, 17.2) : cruising) + this.zoomBias - (tilted ? 0 : 0.8);
    const turn = angleDiff(map.getBearing(), north ? 0 : heading);
    const zoom = target - map.getZoom();
    const pitch = (tilted ? 60 : 0) - map.getPitch();
    const settled = Math.abs(turn) < 0.05 && Math.abs(zoom) < 0.003 && Math.abs(pitch) < 0.05;
    const k = settled ? 1 : 1 - Math.exp(-dt * 3.2);
    map.jumpTo({
      center: position,
      bearing: map.getBearing() + turn * k,
      zoom: map.getZoom() + zoom * (settled ? 1 : k * 0.6),
      pitch: map.getPitch() + pitch * k,
      padding: { ...NO_PADDING, top: north ? 0 : this.height * 0.42 },
    });
    return !settled;
  }

  /** Frames whole routes, leaving room for the card. */
  fit(routes, padding) {
    this.setFollow(false);
    this.clearPadding();
    const bounds = new maplibregl.LngLatBounds();
    for (const { coords } of routes) for (const c of coords) bounds.extend(c);
    this.map.fitBounds(bounds, { ...FLAT, padding, duration: 700, maxZoom: 16 });
  }

  showPlace(lngLat, offset) {
    this.setFollow(false);
    this.clearPadding();
    this.map.easeTo({ ...FLAT, center: lngLat, zoom: Math.max(14, this.map.getZoom()), duration: 600, offset });
  }

  // jumpTo's padding is sticky, so it has to go before framing anything else.
  clearPadding() { this.map.jumpTo({ padding: NO_PADDING }); }
}
