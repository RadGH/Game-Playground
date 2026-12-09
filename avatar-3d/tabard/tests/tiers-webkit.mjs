// O20: the Clothing tiers tab loads in WebKit with an iPhone profile (lessons rule 105) — the ladder of ten people dressed,
// no page error, no sideways scroll.   node avatar-3d/tabard/tests/tiers-webkit.mjs [--base http://localhost:8401]
// -> shots/clothing-tiers/webkit-iphone.png. Takes the machine-wide heavy-job lock through the Playwright hook.
import { webkit, devices } from 'playwright';
const base = process.argv.find(a => a.startsWith('--base='))?.split('=')[1] || 'http://localhost:8401';
const browser = await webkit.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const page = await ctx.newPage(), errs = [];
page.on('pageerror', e => errs.push(e.message));
page.on('requestfailed', r => { if (/\.m?js($|\?)/.test(r.url())) errs.push('failed ' + r.url()); });
await page.goto(`${base}/avatar-3d/tabard/index.html?tab=tiers`);
let ok = true;
try { await page.waitForFunction(() => window.__tabard?.tab === 'tiers' && window.__tabard.ready, null, { timeout: 240000 }); } catch { ok = false; errs.push('stuck loading'); }
const res = ok ? await page.evaluate(() => ({ people: window.__tabard.actors.length, tiers: window.__tabard.actors.map(a => a.cast.tier), sideways: document.documentElement.scrollWidth > innerWidth + 1 })) : null;
if (res?.sideways) errs.push('sideways scroll');
await page.screenshot({ path: 'avatar-3d/tabard/shots/clothing-tiers/webkit-iphone.png' });
await browser.close();
console.log(JSON.stringify({ ...res, errors: errs }));
process.exit(errs.length || !res || res.people !== 10 ? 1 : 0);
