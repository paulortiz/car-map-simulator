// Each check opens its own browser and can run on its own. They use the real map and routing services.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodePolyline } from '../src/core/geo.js';
import { open } from './browser.mjs';

const place = (name, lon, lat) => ({ name, address: '', lngLat: [lon, lat] });
const KANSAS_CITY = place('Union Station', -94.5859, 39.085);
const SYDNEY = { units: 'kilometers', theme: 'day', start: { lngLat: [150.77, -34.03], heading: 0 },
  saved: [place('Liverpool', 150.925, -33.921), place('Parramatta', 151.004, -33.815), place('Blacktown', 150.907, -33.769)] };

async function goHome({ act, ready }) {
  await act('whereto', '.tile');
  await act('gohome');
  await ready();
}

async function until(test, seconds, every = 150) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end;) {
    if (await test()) return true;
    await new Promise((done) => setTimeout(done, every));
  }
  return false;
}

export const checks = {
  async search({ shot }) {
    const app = await open({ theme: 'night' });
    const { page, act, text } = app;
    await shot(app, 'home');
    await act('whereto', '.tile');
    await act('cat', '[data-cat="fuel"]');
    await page.waitForSelector('.row');
    await act('back');
    await page.fill('input[name=q]', 'Union Station Kansas City');
    await page.waitForSelector('#hits .row');
    await page.click('#hits .row >> nth=0');
    assert.match(await text('.card h2'), /Union Station/);
    await page.waitForTimeout(1500);
    await shot(app, 'place');
    await act('save');
    assert.match(await text('.pair'), /Remove from saved/);
    await act('dismiss');
    assert.match(await text('.bottom'), /Where To/);
    return app;
  },

  async drive({ shot }) {
    const app = await open({ home: KANSAS_CITY, theme: 'day' });
    const { page, act, text } = app;
    await goHome(app);
    await act('start');
    await act('over', '[data-v="2"]');
    await act('pace', '[data-v="10"]');
    const seen = new Set();
    const parts = { limit: '#limit div', lanes: '#lanes svg', sign: '#sign b', speeding: '.speed.over' };
    let next = Date.now() + 8000;
    const arrived = await until(async () => {
      for (const [name, selector] of Object.entries(parts)) {
        if (!seen.has(name) && await page.locator(selector).count()) { seen.add(name); if (name === 'lanes') await shot(app, 'lanes'); }
      }
      if (Date.now() > next) { next = Date.now() + 1500; await page.evaluate(() => document.querySelector('[data-act=skip]')?.click()); }
      return page.locator('#page.summary').count();
    }, 60);
    assert.ok(arrived, 'arrived');
    assert.deepEqual([...seen].sort(), Object.keys(parts).sort());
    assert.match(await text('#page'), /You have arrived Union Station/);
    return app;
  },

  async missedTurn() {
    const app = await open({ home: KANSAS_CITY });
    const { page, act, text } = app;
    await goHome(app);
    await act('start');
    assert.ok(await until(async () => { await act('miss'); return /will miss/.test(await text('#toast')); }, 25, 3000), 'miss accepted');
    await page.waitForTimeout(2500);
    await act('pace', '[data-v="5"]');
    assert.ok(await until(async () => /Recalculating/.test(await text('.banner')), 30), 'left the route');
    assert.ok(await until(async () => !/Recalculating/.test(await text('.banner')), 20), 'got a new route');
    return app;
  },

  async planStops({ shot }) {
    const app = await open(SYDNEY);
    const { page, act, text, ready } = app;
    const add = async (i, action) => {
      await act('list', '[data-list="saved"]');
      await page.click(`button.row >> nth=${i}`);
      await act(action);
      await ready();
    };
    const stops = async () => (await text('.stops')).split(' ');
    await act('whereto', '.tile');
    await add(2, 'go');
    assert.ok(await page.locator('.routes button').count() >= 3, 'several ways offered');
    for (const i of [0, 1]) { await act('whereto', '.add'); await add(i, 'addstop'); }
    assert.deepEqual(await stops(), ['Blacktown', 'Liverpool', 'Parramatta']);
    await page.waitForTimeout(1000);
    await shot(app, 'trip');
    await act('up', '[data-i="1"]');
    await ready();
    assert.deepEqual(await stops(), ['Liverpool', 'Blacktown', 'Parramatta']);
    await act('remove', '[data-i="2"]');
    await ready();
    assert.deepEqual(await stops(), ['Liverpool', 'Blacktown']);
    await act('start');
    await act('turns');
    assert.equal((await page.locator('.row b').allInnerTexts()).filter((t) => /destination|arrive/i.test(t)).length, 2);
    return app;
  },

  async addStopWhileDriving() {
    const app = await open({ home: KANSAS_CITY });
    const { page, act } = app;
    await goHome(app);
    await act('start');
    await page.waitForTimeout(3000);
    await act('menu');
    await act('whereto', '.tile');
    await act('cat', '[data-cat="coffee"]');
    await page.waitForSelector('button.row');
    await page.click('button.row >> nth=2');
    await act('stop');
    const pins = () => page.locator('.maplibregl-marker:not(.car)').count();
    assert.ok(await until(async () => await page.locator('.banner').count() && await pins() === 2, 15), 'stop added');
    await act('pace', '[data-v="10"]');
    assert.ok(await until(async () => { await act('skip'); return await pins() === 1; }, 25, 900), 'stop passed');
    await act('stopnav');
    assert.equal(await page.locator('.banner').count(), 0);
    return app;
  },

  async garminFile({ shot }) {
    const { trip } = JSON.parse(readFileSync(new URL('../test/route-fixture.json', import.meta.url)));
    const points = decodePolyline(trip.legs[0].shape).map(([lon, lat]) => `<trkpt lat="${lat}" lon="${lon}"/>`).join('');
    const app = await open({ theme: 'day' });
    const { page, act, text, ready } = app;
    await act('whereto', '.tile');
    await page.setInputFiles('#gpx', { name: 'bad.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from('<gpx></gpx>') });
    assert.ok(await until(async () => /no route or track/.test(await text('#toast')), 3), 'empty file explained');
    await page.setInputFiles('#gpx', { name: 'a.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(`<gpx><trk><name>Denver</name><trkseg>${points}</trkseg></trk></gpx>`) });
    await ready();
    assert.match(await text('.card h2'), /Denver/);
    assert.match(await text('.routes button.on'), /1\.5 mi Garmin route/);
    await page.waitForTimeout(1000);
    await shot(app, 'garmin');
    await act('start');
    assert.ok(await until(async () => /Wynkoop/.test(await text('#street')), 5), 'driving the imported route');
    return app;
  },

  async speedLimits({ shot }) {
    const app = await open({ ...SYDNEY, home: SYDNEY.saved[2] });
    const { page, act, text } = app;
    await goHome(app);
    await page.waitForTimeout(4000);
    await shot(app, 'preview');
    await act('start');
    assert.ok(await until(async () => /^\d+$/.test(await text('#limit')), 10), 'sign beside the speed');
    await act('pace', '[data-v="5"]');
    assert.ok(await until(async () => /^\d+ in \d+ m$/.test(await text('#next-limit')), 40), 'next limit announced');
    await shot(app, 'next');
    return app;
  },

  async streetLimits({ shot }) {
    const app = await open({ ...SYDNEY, streetLimits: false });
    const { page, act } = app;
    const tiles = [];
    page.on('response', async (r) => { if (r.url().includes('/tile?json')) tiles.push([r.status(), (await r.body().catch(() => '')).length]); });
    await act('viewmap');
    await page.waitForTimeout(4000);
    assert.equal(tiles.length, 0, 'nothing fetched while hidden');
    await act('menu');
    await act('settings');
    await act('set', '[data-key="streetLimits"][data-v="true"]');
    await act('back');
    await act('viewmap');
    assert.ok(await until(() => tiles.some(([status, size]) => status === 200 && size > 5000), 15), 'street tiles arrive');
    await page.waitForTimeout(5000);
    await shot(app, 'parked');
    await act('zoomout');
    await act('zoomout');
    await page.waitForTimeout(7000);
    await shot(app, 'wide');
    assert.ok(tiles.length < 30, `${tiles.length} tiles for one place`);
    assert.ok(tiles.every(([status]) => status === 200), 'none refused');
    return app;
  },

  async longTrip() {
    const app = await open({ home: place('Los Angeles', -118.2437, 34.0522) });
    const { page, act } = app;
    await goHome(app);
    await act('start');
    await act('turns');
    const rows = await page.locator('.row').allInnerTexts();
    assert.equal(rows.filter((r) => /destination|arrive/i.test(r)).length, 1);
    assert.match(rows.at(-1), /15\d\d mi/);
    return app;
  },

  async noRoad() {
    const app = await open({ home: place('London', -0.1276, 51.5072) });
    const { page, act, text } = app;
    await act('whereto', '.tile');
    await act('gohome');
    await page.waitForSelector('[data-act="carhere"]:not([inert])');
    assert.match(await text('#toast'), /can’t drive there/);
    await act('carhere');
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.gps).start.lngLat), [-0.1276, 51.5072]);
    return app;
  },

  async phone({ shot }) {
    const app = await open({ home: KANSAS_CITY, theme: 'day' }, { width: 390, height: 844 });
    const { page, act } = app;
    await act('settings');
    await act('set', '[data-key="theme"][data-v=\'"night"\']');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'theme', 'focus kept after redraw');
    await act('back');
    await goHome(app);
    await page.waitForTimeout(1000);
    await shot(app, 'preview');
    await act('start');
    await page.waitForTimeout(4000);
    await shot(app, 'drive');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
    return app;
  },

  async parkedCarIsIdle() {
    const app = await open();
    const { page, act } = app;
    let lastReply = Date.now();
    page.on('response', () => { lastReply = Date.now(); });
    await act('viewmap');
    assert.ok(await until(() => Date.now() - lastReply > 3000, 40), 'map finishes loading');
    // Animation frames requested by the page over two seconds, with nothing moving.
    const frames = await page.evaluate(() => new Promise((done) => {
      const real = window.requestAnimationFrame;
      let n = 0;
      window.requestAnimationFrame = (f) => { n++; return real(f); };
      setTimeout(() => { window.requestAnimationFrame = real; done(n); }, 2000);
    }));
    assert.ok(frames < 5, `${frames} frames while parked`);
    return app;
  },
};
