import { chromium } from 'playwright-core';

/** Set APP_URL to check a published copy instead of the local build. */
export const URL = process.env.APP_URL || 'http://localhost:4173';

/** Opens the app in headless Chrome with the given saved settings. */
export async function open(settings = {}, viewport = { width: 1280, height: 860 }) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] });
  const context = await browser.newContext({ viewport, locale: 'en-US' });
  await context.addInitScript((v) => { if (!localStorage.gps) localStorage.gps = v; }, JSON.stringify({ volume: 0, ...settings }));
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL);
  return {
    browser, page, errors,
    act: (name, extra = '') => page.locator(`[data-act="${name}"]${extra}`).last().click(),
    text: async (sel) => (await page.locator(sel).allInnerTexts()).join('|').replace(/\s+/g, ' ').trim(),
    ready: () => page.waitForSelector('[data-act="start"]:not([inert])', { timeout: 45000 }),
  };
}
