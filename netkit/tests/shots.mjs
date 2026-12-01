// Net Kit — pictures to look at (not a test gate): the map and the 3D view on desktop and phone, and a close-up of every
// bridge kind the chosen seeds produce. node netkit/tests/shots.mjs [seed…]  → test-results/netkit/*.png (+ netkit/shots/
// copies of the README pictures with --readme). Uses the dev server (8401) and the real GPU (d3d11).
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync, copyFileSync } from 'node:fs';

const args = process.argv.slice(2), readme = args.includes('--readme');
const seeds = args.filter(a => /^\d+$/.test(a)).map(Number);
const out = fileURLToPath(new URL('../../test-results/netkit/', import.meta.url)); mkdirSync(out, { recursive: true });
const keep = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(keep, { recursive: true });
const BASE = process.env.NK_URL || 'http://localhost:8401/netkit/';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const wait = page => page.waitForFunction(() => window.__nk?.ready, null, { timeout: 120000 });
const shot = async (page, name) => { const f = out + name + '.png'; await page.screenshot({ path: f }); if (readme) copyFileSync(f, keep + name + '.png'); console.log(name); };

for (const seed of seeds.length ? seeds : [7, 22]) {
  // desktop: map, 3D overview, every crossing close
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await page.goto(`${BASE}?seed=${seed}`); await wait(page);
  await shot(page, `s${seed}-map-desktop`);
  await page.evaluate(() => window.__nk.view('3d')); await page.waitForTimeout(1500);
  await shot(page, `s${seed}-3d-overview`);
  await page.evaluate(() => window.__nk.view('map')); await page.waitForTimeout(300);
  const kinds = await page.evaluate(() => window.__nk.net.crossings.map(c => ({ id: c.id, kind: c.kind })));
  await page.evaluate(id => window.__nk.select(id), kinds[0].id); await page.waitForTimeout(300);
  await shot(page, `s${seed}-map-picked`);
  await page.evaluate(() => window.__nk.view('3d')); await page.waitForTimeout(500);
  await page.waitForTimeout(800);
  await shot(page, `s${seed}-3d-desktop`);
  const seen = new Set();
  for (const { id, kind } of kinds) {
    if (seen.has(kind)) continue; seen.add(kind);
    await page.evaluate(i => window.__nk.fly(i, { instant: true }), id); await page.waitForTimeout(700);
    await shot(page, `s${seed}-bridge-${kind}`);
  }
  console.log('errors', seed, errs.length ? errs.slice(0, 5) : 'none', await page.evaluate(() => window.__nk.stats()));
  await page.close();
  // phone
  const ph = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ph.goto(`${BASE}?seed=${seed}`); await wait(ph);
  await shot(ph, `s${seed}-map-phone`);
  await ph.evaluate(id => window.__nk.select(id), kinds[0].id); await ph.waitForTimeout(300);
  await ph.screenshot({ path: out + `s${seed}-phone-full.png`, fullPage: true });
  await ph.evaluate(id => window.__nk.fly(id, { instant: true }), kinds[kinds.length - 1].id); await ph.waitForTimeout(900);
  await shot(ph, `s${seed}-3d-phone`);
  await ph.close();
}
await browser.close();

// every bridge kind, close (the Bridge kinds tab), desktop + one on a phone
{
  const browser2 = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser2.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${BASE}?seed=7&view=kinds`); await wait(page); await page.waitForTimeout(1200);
  await shot(page, 'kinds-overview');
  const n = await page.evaluate(async () => (await import('./js/gallery.js')).SITES.length);
  for (let i = 0; i < n; i++) { await page.evaluate(i => window.__nk.kind(i), i); await page.waitForTimeout(400); await shot(page, `kind-${String(i).padStart(2, '0')}`); }
  const ph = await browser2.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ph.goto(`${BASE}?seed=7&view=kinds`); await wait(ph); await ph.evaluate(() => window.__nk.kind(5)); await ph.waitForTimeout(800);
  await shot(ph, 'kinds-phone');
  await browser2.close();
}
