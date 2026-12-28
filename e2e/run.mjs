// npm run test:e2e [name ...]   Builds nothing: run `npm run build` first.
// Two at a time, because the public routing server refuses faster use. Set SHOTS=folder for screenshots.
import { preview } from 'vite';
import { checks } from './checks.mjs';

const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(checks);
const server = process.env.APP_URL ? null : await preview({ preview: { port: 4173, strictPort: true } });
const queue = [...names];
let failed = 0;

async function lane() {
  for (let name = queue.shift(); name; name = queue.shift()) {
    const started = Date.now();
    const shot = async ({ page }, label) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${label}.png` }); };
    let problem;
    try {
      const { browser, errors } = await checks[name]({ shot });
      await browser.close();
      if (errors.length) problem = errors.join('; ');
    } catch (e) { problem = e.message.split('\n').slice(0, 6).join('\n    '); }
    if (problem) failed++;
    console.log(`${problem ? '✖' : '✔'} ${name} (${((Date.now() - started) / 1000).toFixed(0)}s)${problem ? `\n    ${problem}` : ''}`);
  }
}
await Promise.all([lane(), lane()]);
await server?.close();
process.exit(failed ? 1 : 0);
