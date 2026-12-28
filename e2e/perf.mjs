// Prints main-thread cost in several situations. Run with a preview server on port 4173.
import { open } from './browser.mjs';

const { browser, page, act, ready } = await open({ theme: 'day', home: { name: 'Los Angeles', address: '', lngLat: [-118.2437, 34.0522] } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');
const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));

async function measure(label, seconds = 4) {
  const a = await metrics();
  await page.waitForTimeout(seconds * 1000);
  const b = await metrics();
  const per = (key) => ((b[key] - a[key]) / seconds * 1000).toFixed(0).padStart(4);
  console.log(`${label.padEnd(20)} script ${per('ScriptDuration')} ms/s   all work ${per('TaskDuration')} ms/s   heap ${(b.JSHeapUsedSize / 1e6).toFixed(0)} MB`);
}

await page.waitForTimeout(6000); await measure('home screen');
await act('viewmap'); await page.waitForTimeout(4000); await measure('map, parked');
await act('menu'); await act('whereto', '.tile'); await act('gohome'); await ready();
await page.waitForTimeout(3000); await measure('route preview');
await act('start'); await page.waitForTimeout(6000); await measure('driving, 1550 mi', 6);
await act('pause'); await page.waitForTimeout(4000); await measure('paused');
await browser.close();
