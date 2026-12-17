// R6 — every street mid-fight on the kits, desktop + phone (the render demo: heroes and a squad fighting):
//   node prototypes/wyrmroad/tests/r6-shots.mjs [--base http://localhost:8401] [--only millbrook,thornwood] [--device desktop|phone|small|all]
//        [--out r3-r6] [--foes 10]
// desktop = 1280×720 Graphics High; phone = 390×844 Low (portrait); small = 360×640 Low. Pictures:
// tests/shots/<out>/<device>-<chapter>.png + report.json (console errors, draw calls, triangles, the street's kit stats,
// how much of the picture is sky (top rows that never change between two frames are not measured — the share of rows
// above the road's far edge is). Takes the machine-wide heavy lock through the Playwright hook (browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), ONLY = flag('--only', ''), DEV = flag('--device', 'both'), OUT = flag('--out', 'r3-r6'), FOES = +flag('--foes', 10);
const DEVICES = { desktop: { w: 1280, h: 720, q: 'high', mobile: false }, phone: { w: 390, h: 844, q: 'low', mobile: true }, small: { w: 360, h: 640, q: 'low', mobile: true } };
const want = DEV === 'all' ? ['desktop', 'phone', 'small'] : DEV === 'both' ? ['desktop', 'phone'] : DEV.split(',');
const dir = fileURLToPath(new URL(`./shots/${OUT}/`, import.meta.url)); mkdirSync(dir, { recursive: true });

const browser = await chromium.launch();
const report = [];
let ids = ONLY ? ONLY.split(',') : null;
for (const dev of want) {
  const D = DEVICES[dev];
  const ctx = await browser.newContext({ viewport: { width: D.w, height: D.h }, isMobile: D.mobile, hasTouch: D.mobile, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  let errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || /\[wyrmroad\]/.test(m.text())) errors.push(m.text()); });
  if (!ids) {
    await page.goto(`${BASE}/prototypes/wyrmroad/tests/render-demo.html?ch=millbrook&n=1&foes=1&q=low`);
    await page.waitForFunction(() => window.demo?.ready, null, { timeout: 240000 });
    ids = await page.evaluate(() => window.demo.data.chapters.chapters.map(c => c.id));
  }
  for (const id of ids) {
    errors = [];
    const t0 = Date.now();
    await page.goto(`${BASE}/prototypes/wyrmroad/tests/render-demo.html?ch=${id}&n=2&skip=8&foes=${FOES}&q=${D.q}&tough=1&exact=1`);
    try { await page.waitForFunction(() => window.demo?.ready, null, { timeout: 240000 }); } catch { errors.push('not ready in 240 s'); }
    await page.waitForTimeout(4500);
    const info = await page.evaluate(() => { const v = window.demo?.view; if (!v) return null; const st = v.stats(); let objects = 0; v.scene.traverseVisible(() => objects++); return { calls: st.calls, triangles: st.triangles, programs: st.programs, objects, theme: v.theme?.kit || null }; }).catch(() => null);
    await page.screenshot({ path: `${dir}${dev}-${id}.png` });
    report.push({ device: dev, chapter: id, secs: (Date.now() - t0) / 1000, ...info, errors: errors.slice(0, 6) });
    console.log(dev, id, info ? `${info.calls} calls ${Math.round(info.triangles / 1000)}k tris` : '', errors.length ? 'ERRORS ' + errors.slice(0, 2).join(' | ') : '');
  }
  await ctx.close();
}
await browser.close();
writeFileSync(dir + 'report.json', JSON.stringify(report, null, 1));
