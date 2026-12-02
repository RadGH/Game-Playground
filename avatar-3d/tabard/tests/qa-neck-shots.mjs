// Neck / head-item before-after shots (2026-12-02, owner: shorter neck on the woman).
//   node avatar-3d/tabard/tests/qa-neck-shots.mjs <out.png> [body]
// One sheet: 6 looks (bare + short hair, leather, pilgrim hood + cape, mail coif, plate helm, footman kettle helm),
// each a 3/4 head-and-shoulders view (like the owner's mock-up) and a side view, idle clip frozen.
import { chromium } from 'playwright';
const [out = 'neck.png', body = 'female'] = process.argv.slice(2);
const LOOKS = [['leather', 'short'], ['bare', 'short'], ['pilgrim', 'long'], ['mail', 'long'], ['plate', 'ponytail'], ['footman', 'long'], ['ranger', 'bun']];
const W = 360, H = 420;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errs = [];
page.on('pageerror', e => errs.push(e.message));
const tiles = [];
for (const [set, hair] of LOOKS) {
  await page.goto(`http://localhost:8401/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=${set}&hair=${hair}&clip=idle`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.waitForTimeout(2500);
  for (const [cx, cz] of [[-0.55, 1.25], [1.3, 0.05]]) {
    await page.evaluate(([cx, cz]) => {
      const v = window.__tabard.view; v.controls.target.set(0, 1.47, 0); v.camera.position.set(cx, 1.62, cz); v.controls.update();
      document.querySelectorAll('body > *:not(canvas)').forEach(e => { if (!e.contains(v.renderer?.domElement)) e.style.visibility = 'hidden'; });
    }, [cx, cz]);
    await page.waitForTimeout(400);
    const cv = await page.$('canvas');
    tiles.push({ label: `${set} / ${hair}`, png: (await cv.screenshot()).toString('base64') });
  }
}
// stitch: one row per look (3/4 + side)
const cols = 4, rows = Math.ceil(tiles.length / cols);
await page.setViewportSize({ width: cols * W, height: rows * (H + 20) });
await page.setContent(`<body style="margin:0;background:#1b1f29;font:14px sans-serif;color:#ccc;display:grid;grid-template-columns:repeat(${cols},${W}px)">` +
  tiles.map(t => `<div><div style="height:20px">${t.label}</div><img src="data:image/png;base64,${t.png}" style="width:${W}px;height:${H}px;object-fit:cover"></div>`).join('') + '</body>');
await page.screenshot({ path: out, fullPage: true });
console.log('neck shots ->', out, errs.length ? 'ERRORS ' + errs.join(' | ') : 'no errors');
await browser.close();
