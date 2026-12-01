// Pictures of the roof styles and the trades & farm workyards (2026-11-30), GPU Chromium, desktop + phone:
//   node housekit/tests/roofs-shots.mjs [only…]   → housekit/shots/roofs-*.png, trades-*.png
// One house in every roof shape (front three-quarter + straight down), the worn barrel tiles close up, a southern-coast
// village and a stone town from above (variety from above), the Trades & farm tab from above and a few close-ups.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const only = process.argv.slice(2);
const OUT = new URL('../shots/', import.meta.url);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [];
async function open(viewport, q) {
  const page = await (await browser.newContext({ viewport })).newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://localhost:8401/housekit/?${q}`);
  await page.waitForFunction(() => window.__hk?.ready, null, { timeout: 180000 });
  return page;
}
const cam = (page, c) => page.evaluate(c => { const { camera, controls } = window.__hk; camera.position.set(c[0], c[1], c[2]); controls.target.set(c[3], c[4], c[5]); controls.update(); }, c);
async function shot(page, name, phone = false) {
  await page.waitForTimeout(900);
  const f = fileURLToPath(new URL(name + '.png', OUT));
  if (phone) await page.screenshot({ path: f }); else await page.screenshot({ path: f, clip: { x: 0, y: 115, width: 920, height: 605 } });
  console.log(name);
}
const want = n => !only.length || only.some(o => n.includes(o));

const d = await open({ width: 1280, height: 720 }, 'mode=one');
for (const [shape, roofKind, style] of [['classic', 'barrel-worn', 'plaster'], ['shallow', 'barrel', 'plaster'], ['shallow-hip', 'barrel', 'stone'], ['flat', 'clay', 'plaster'], ['mansard', 'leadslate', 'stone'], ['saltbox', 'shingles', 'wood'], ['cross', 'clay', 'timber'], ['turret', 'slate', 'stone'], ['classic', 'sod', 'wood']]) {
  const n = `roofs-${shape}-${roofKind}`;
  if (!want(n)) continue;
  await d.evaluate(o => window.__hk.set(o), { mode: 'one', kind: 'house', style, roofKind, roofShape: shape === 'classic' ? '' : shape, wc: 4, dc: 3, storeys: 2, slope: 0, seed: 21, hculture: '' });
  await d.waitForTimeout(500);
  await cam(d, [-13, 12, -15, 0, 6, 0]); await shot(d, n);
  await cam(d, [0.5, 30, -0.5, 0, 6, 0]); await shot(d, n + '-above');
}
if (want('roofs-worn-close')) {
  await d.evaluate(o => window.__hk.set(o), { mode: 'one', kind: 'house', style: 'plaster', roofKind: 'barrel-worn', roofShape: 'shallow', wc: 4, dc: 3, storeys: 2, slope: 0, seed: 21 });
  await d.waitForTimeout(500); await cam(d, [-4, 6.5, -7.5, -1, 6.2, -4]); await shot(d, 'roofs-worn-close');
}
if (want('roofs-flat-close')) {
  await d.evaluate(o => window.__hk.set(o), { mode: 'one', kind: 'house', style: 'plaster', roofKind: 'clay', roofShape: 'flat', wc: 4, dc: 3, storeys: 2, slope: 0, seed: 22 });
  await d.waitForTimeout(500); await cam(d, [-6, 11, -9, 0, 6.5, 0]); await shot(d, 'roofs-flat-close');
}
for (const culture of ['southern-coast', 'stone-town', 'market-town', 'timber-village']) {
  const n = `roofs-village-${culture}`;
  if (!want(n)) continue;
  await d.evaluate(o => window.__hk.set(o), { mode: 'village', culture, vseed: 3 });
  await d.waitForTimeout(2500); await cam(d, [8, 70, -30, 8, 0, 4]); await shot(d, n);
}
if (want('trades')) {
  await d.evaluate(o => window.__hk.set(o), { mode: 'trades', tgroup: 'all' });
  await d.waitForTimeout(2500); await shot(d, 'trades-above');
  for (const [n, c] of [['trades-forge', [-6, 6, 13, -1, 1.5, 0]], ['trades-charcoal', [15, 6, 12, 22, 1, 0]], ['trades-butcher', [37, 6, 12, 42, 1.5, 0]], ['trades-farm', [42, 9, 50, 52, 0, 38]]]) { await cam(d, c); await shot(d, n); }
  for (const kind of ['butcher', 'byre', 'pottery']) { await d.evaluate(o => window.__hk.set(o), { mode: 'one', kind, seed: 5, slope: 0 }); await d.waitForTimeout(600); await cam(d, [-9, 5, -12, 0, 1.5, 0]); await shot(d, 'trades-' + kind); }
}
if (want('phone')) {
  const p = await open({ width: 390, height: 844 }, 'mode=trades');
  await p.waitForTimeout(2500); await shot(p, 'trades-phone', true);
  await p.evaluate(o => window.__hk.set(o), { mode: 'one', kind: 'house', style: 'plaster', roofKind: 'barrel-worn', roofShape: 'flat', wc: 3, dc: 3, storeys: 2, seed: 9 });
  await p.waitForTimeout(1500); await shot(p, 'roofs-phone', true);
  await p.evaluate(() => window.scrollTo(0, 600)); await shot(p, 'roofs-phone-panel', true);
}
if (errors.length) console.log('errors:', errors.join(' | '));
await browser.close();
