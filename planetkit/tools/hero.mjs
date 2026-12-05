// A look at the Planet Kit hero (js/hero.js) in a real browser: idle → walk → run → a turn → jump (in the air, landing)
// → wade → swim → treading water, on desktop and phone-sized; foot slide measured on the walk and run; then the cost of
// the hero alone and with 1 / 4 / 8 Tabard townsfolk (createTabardFolk).
// Takes the machine-wide lock through the patched Playwright. Needs the dev page server (8401).
//   node planetkit/tools/hero.mjs [--base http://localhost:8401] [--q medium|low|high] [--only desktop|phone] [--folk 0]
//   -> test-results/planetkit/hero-<device>-<phase>.png  (+ numbers printed)
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), qual = arg('q', 'medium'), only = arg('only', ''), doFolk = arg('folk', '1') !== '0';
const out = fileURLToPath(new URL('../../test-results/planetkit/', import.meta.url)); mkdirSync(out, { recursive: true });
const DEVICES = {
  desktop: { viewport: { width: 1280, height: 720 } },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};
// [name, phase, seconds into the phase]
const SHOTS = [['idle', 'idle', 1.5], ['walk', 'walk', 2.2], ['run', 'run', 2.0], ['turn', 'turn', 1.5], ['jump-air', 'jump', 0.75],
  ['jump-land', 'jump', 1.56], ['runjump-air', 'runjump', 0.9], ['wade', 'wade', 2.0], ['swim', 'swim', 2.0], ['tread', 'tread', 2.0]];
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let failed = false;
for (const [dev, opts] of Object.entries(DEVICES)) {
  if (only && only !== dev) continue;
  const page = await (await browser.newContext(opts)).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('error: ' + m.text()); });
  const t0 = Date.now();
  await page.goto(`${base}/planetkit/tools/hero.html?q=${qual}`);
  await page.waitForFunction(() => window.heroLook?.ready, null, { timeout: 180000 });
  console.log(`\n== ${dev} (${qual}) ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`, JSON.stringify(await page.evaluate(() => window.heroLook.stats())));
  for (const [name, ph, sec] of SHOTS) {
    const r = await page.evaluate(([p, s]) => window.heroLook.show(p, s), [ph, sec]);
    await page.screenshot({ path: `${out}hero-${dev}-${name}.png` });
    console.log(name.padEnd(12), JSON.stringify(r));
  }
  for (const ph of ['walk', 'run']) console.log('slide', ph, JSON.stringify(await page.evaluate(p => window.heroLook.slideRun(p, 6), ph)));
  await page.evaluate(() => window.heroLook.show('walk', 1));
  console.log('cost hero alone (walking)', JSON.stringify(await page.evaluate(() => window.heroLook.measure(240))));
  if (doFolk) for (const n of [1, 4, 8]) {
    const s = await page.evaluate(k => window.heroLook.setFolk(k), n);
    await page.evaluate(() => window.heroLook.show('idle', 0.5));
    const m = await page.evaluate(() => window.heroLook.measure(240));
    await page.screenshot({ path: `${out}hero-${dev}-folk${n}.png` });
    console.log(`cost + ${n} folk`, 'build', JSON.stringify(s), 'frame', JSON.stringify(m));
  }
  if (doFolk) await page.evaluate(() => window.heroLook.setFolk(0));
  console.log('errors', errors.length, errors.slice(0, 8));
  if (errors.length) failed = true;
  await page.close();
}
await browser.close();
process.exitCode = failed ? 1 : 0;
