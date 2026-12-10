// Deepmark round D10 — a quick look at one spot of a zone (the Greymere slabs, the pools from above): stand the hero at
// the nearest Biome Kit rock of a kind (or a pond, or x,z), screenshot desktop + phone. Fails on any console error.
//   node prototypes/deepmark/tests/d10-look.mjs --zone greymere --rock slab [--pond] [--at x,z] [--name tag] [--phone|--desktop]
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const a = process.argv.slice(2), arg = (k, d) => a.includes(k) ? a[a.indexOf(k) + 1] : d;
const zone = arg('--zone', 'greymere'), rock = arg('--rock', null), pond = a.includes('--pond'), at = arg('--at', null), name = arg('--name', zone);
const devs = a.includes('--phone') ? ['phone'] : a.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const OUT = fileURLToPath(new URL('../shots/d10/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const DEV = { desktop: { viewport: { width: 1707, height: 791 } }, phone: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
let bad = false;
for (const dev of devs) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext(DEV[dev])).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
  await page.goto(`http://localhost:8401/prototypes/deepmark/index.html?go=${zone}&cls=mage&lvl=16&open=1&town=7`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play' && window.deepmark.play?.started(), null, { timeout: 300000 });
  const where = await page.evaluate(({ rock, pond, at }) => {
    const P = window.deepmark.play, h = P.hero; h.safeUntil = 1e9;
    for (const u of P.world.units.values()) if (u.kind === 'monster') u.aggroRange = 0;
    const F = P.place.plan;
    let x = h.x + 30, z = h.z, info = {};
    if (at) [x, z] = at.split(',').map(Number);
    else if (pond && F?.ponds?.length) { const p = F.ponds[0]; x = p.c[0] + p.r + 2; z = p.c[1]; info = { pond: { c: p.c, r: p.r, level: p.level } }; }
    else if (rock && F) { const rs = F.biome.rocks.filter(r => r.kind === rock); const r = rs.sort((p, q) => Math.hypot(p.x - h.x - 40, p.z - h.z) - Math.hypot(q.x - h.x - 40, q.z - h.z))[0]; if (r) { x = r.x + 2; z = r.z + 2; info = { rock: r, count: rs.length }; } }
    const s = P.walk.standAt(x, z); h.x = s.x; h.z = s.z;
    return { x: s.x, z: s.z, info: JSON.parse(JSON.stringify(info)), keys: Object.keys(P.place || {}).slice(0, 40) };
  }, { rock, pond, at });
  console.log(dev, JSON.stringify(where).slice(0, 600));
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}${dev}-${name}.png` });
  if (errors.length) { bad = true; console.log('ERRORS', errors.slice(0, 5)); } else console.log('ok', dev, '0 console errors');
  await browser.close();
}
process.exit(bad ? 1 : 0);
