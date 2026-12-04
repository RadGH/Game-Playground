// Recipe Range check (2026-12-04): the two sky-storm recipes — Blizzard (key 3) and Meteor Storm (key 4) — at the golems,
// then (K10) the Oathwild catalogue: every element tab and one spell of every delivery; desktop (1366x860) and a phone
// (390x844): pictures, no page errors, no sideways scroll. Then the Spell Lab still loads every visual.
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
  // K10: the Oathwild catalogue — an element tab each, and one spell of every delivery cast through playCatalogue
  const picks = await page.evaluate(() => {
    const c = window.__range.catalogue.recipes, seen = new Set(), out = [];
    for (const [id, r] of Object.entries(c)) if (!seen.has(r.delivery)) { seen.add(r.delivery); out.push(id); }
    return out;
  });
  const tabs = await page.$$eval('[data-el]', b => b.map(x => x.dataset.el));
  for (const el of tabs) { await page.click(`[data-el="${el}"]`); await page.waitForTimeout(150); }
  let shot = 0;
  for (const id of picks) {
    await page.evaluate(id => window.__range.castCatalogue(id), id);
    await page.waitForTimeout(1500);
    if (['storm', 'emitter', 'cone', 'projectile'].includes(await page.evaluate(id => window.__range.catalogue.recipes[id].delivery, id))) await page.screenshot({ path: `${OUT}${tag}-cat-${++shot}-${id}.png` });
  }
  await page.waitForTimeout(2500);
  out.catalogue = { tabs: tabs.length, deliveries: picks.length, listed: await page.$$eval('[data-cat]', b => b.length) };
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const errs = [...errors, ...(await page.evaluate(() => window.__range.errors))];
  console.log(tag, JSON.stringify(out), 'sideways scroll', sideways, 'errors', errs.length ? errs : 0);
  if (errs.length || sideways || out.catalogue.tabs < 9 || out.catalogue.deliveries < 10 || !out.blizzard.cast || !out.meteor_storm.cast || out.blizzard.impacts < 6 || out.meteor_storm.impacts < 8) bad++;
}
// the Spell Lab reads the kit's visuals + Oathwild's names (K10): it still loads every visual with 0 errors
{
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 860 } })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|GPU stall/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${base}/avatar-3d/spellkit/?spell=blizzard_storm`);
  const ok = await page.waitForFunction(() => window.__lab?.kit && Object.keys(window.__lab.kit.visuals).length > 70, null, { timeout: 120000 }).then(() => true).catch(() => false);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}lab-desktop.png` });
  const n = ok ? await page.evaluate(() => Object.keys(window.__lab.kit.visuals).length) : 0;
  console.log('lab', 'visuals', n, 'errors', errors.length ? errors : 0);
  if (!ok || errors.length) bad++;
}
await browser.close();
process.exitCode = bad ? 1 : 0;
