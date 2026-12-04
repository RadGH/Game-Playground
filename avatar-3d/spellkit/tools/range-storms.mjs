// Recipe Range check for the two sky-storm recipes (2026-12-04): Blizzard (key 3) and Meteor Storm (key 4) cast at the
// golems on desktop (1366x860) and a phone (390x844): pictures mid-storm, golems hit, no page errors, no sideways scroll.
//   node avatar-3d/spellkit/tools/range-storms.mjs [--base http://localhost:8401]  → avatar-3d/spellkit/shots/range-storms/
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const OUT = fileURLToPath(new URL('../shots/range-storms/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
for (const [tag, opt] of [['desktop', { viewport: { width: 1366, height: 860 } }], ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  const page = await (await browser.newContext(opt)).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|GPU stall/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${base}/avatar-3d/spellkit/range/`);
  await page.waitForFunction(() => window.__range?.ready, null, { timeout: 120000 });
  await page.waitForTimeout(2500);   // the golems walk in
  const out = {};
  for (const id of ['blizzard', 'meteor_storm']) {
    const imp0 = await page.evaluate(() => window.__range.impacts);   // (golems respawn, so a health sum can go up: count impacts)
    const ok = await page.evaluate(id => window.__range.cast(id), id);
    await page.waitForTimeout(2600);
    await page.screenshot({ path: `${OUT}${tag}-${id}.png` });
    await page.waitForTimeout(3500);
    const st = await page.evaluate(() => window.__range.state());
    out[id] = { cast: ok, impacts: (await page.evaluate(() => window.__range.impacts)) - imp0, particlesAfter: st.stats.particles };
    await page.waitForTimeout(4000);   // its cooldown and the mana come back
  }
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const errs = [...errors, ...(await page.evaluate(() => window.__range.errors))];
  console.log(tag, JSON.stringify(out), 'sideways scroll', sideways, 'errors', errs.length ? errs : 0);
  if (errs.length || sideways || !out.blizzard.cast || !out.meteor_storm.cast || out.blizzard.impacts < 6 || out.meteor_storm.impacts < 8) bad++;
}
await browser.close();
process.exitCode = bad ? 1 : 0;
