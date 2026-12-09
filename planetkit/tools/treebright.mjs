// Planet Kit — near vs far tree brightness at the hand-over (M7b): from 600 m up, the trees alone on black (ground, sky,
// clouds, water hidden), once with only the near ring (real trees + impostors) and once with only the far forest. The
// mean luminance (0–255, Rec. 709) of tree pixels in the 60 screen rows on each side of where they meet — the far trees
// should match the near ones there.   node planetkit/tools/treebright.mjs <tag> [PHONE=1]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const tag = process.argv[2] || 'now', phone = !!process.env.PHONE, dev = phone ? 'phone' : 'desk';
const out = 'test-results/planetkit/m7b/'; mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 720 }, deviceScaleFactor: phone ? 3 : 1 })).newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto('http://localhost:8401/planetkit/' + (process.argv[3] || ''));
await page.waitForFunction(() => window.planetEye?.ready, null, { timeout: 300000 });
await page.evaluate(() => { document.getElementById('panel')?.classList.add('closed'); window.planetEye.ship({ sunMoves: false }); });
// a forested spot: the land landmark-free province of the most forest near the pad (hills / plains / basin / highlands)
await page.evaluate(([a, l]) => { window.__ALT = a; window.__LIFT = l; }, [+(process.env.ALT || 600), process.env.LIFT != null ? +process.env.LIFT : null]);
await page.evaluate(() => {
  const ps = window.planetEye.provinces().filter(p => /hills|plains|basin|highlands|mountains/.test(p.kind) && p.h < 1500);
  const p = ps[0] || window.planetEye.provinces()[0];
  window.planetEye.view({ dir: p.dir, alt: +(window.__ALT || 600), pitch: window.__ALT > 1500 ? -0.45 : -0.32, heading: 0.6, hour: window.planetEye.hourFor(p.dir), cover: 0 });
});
await page.evaluate(() => window.planetEye.settle(90000)); await page.waitForTimeout(9000);
await page.evaluate(([g, a]) => { const u = window.planetNear.imp.material.uniforms; if (g != null) u.uMipGain.value = g; if (a != null) u.uMipAlpha.value = a; if (window.__LIFT != null) u.uFarLift.value = window.__LIFT; }, [process.env.GAIN != null ? +process.env.GAIN : null, process.env.MIPALPHA != null ? +process.env.MIPALPHA : null]);
const grab = async name => {
  await page.evaluate(() => window.planetEye.ship({ pause: true }));
  const rows = await page.evaluate(() => {
    window.planetEye.draw();                      // (drawn and read in one task: the canvas keeps no copy of its picture)
    const c = document.getElementById('view'), w = 320, h = Math.round(320 * c.height / c.width), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); g.drawImage(c, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, out = [];
    for (let y = 0; y < h; y++) { let s = 0, n = 0; for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, L = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; if (L > 6 && d[i + 1] >= d[i + 2]) { s += L; n++; } } out.push([s, n]); }
    return out;
  });
  await page.screenshot({ path: `${out}${tag}-${dev}-${name}.png` });
  await page.evaluate(() => window.planetEye.ship({ pause: false }));
  return rows;
};
await page.evaluate(() => window.planetEye.tune({ ground: false, sky: false, clouds: false, stars: false, lines: false, towns: false, crossings: false, ship: false, moon: false, forest: false }));
const near = await grab('near-only');
await page.evaluate(() => window.planetEye.tune({ forest: true, near: false }));
const far = await grab('far-only');
await page.evaluate(() => window.planetEye.tune({ ground: true, forest: false, near: false }));
const ground = await grab('ground-only');
await page.evaluate(() => window.planetEye.tune({ ground: true, sky: true, clouds: true, near: true, forest: true, lines: true, towns: true }));
await page.screenshot({ path: `${out}${tag}-${dev}-both.png` });
// where they meet: the lowest row the far forest covers well vs the highest row the near ring covers well
const cov = r => r[1] / 320;
let meet = 0; for (let y = 0; y < far.length; y++) if (cov(far[y]) > 0.05) meet = y;
const band = (rows, y0, y1) => { let s = 0, n = 0; for (let y = Math.max(0, y0); y < Math.min(rows.length, y1); y++) { s += rows[y][0]; n += rows[y][1]; } return n ? +(s / n).toFixed(1) : null; };
const H = 18;
const groundAll = band(ground, 0, ground.length);
const res0 = 0; void res0;
const res = { tag, dev, alt: +(process.env.ALT || 600), groundAll, treeToGround: groundAll ? +(band(far, 0, far.length) / groundAll).toFixed(2) : null, meetRow: meet, nearMean: band(near, meet - H * 3, meet + H), farMean: band(far, meet - H * 3, meet + H), nearAll: band(near, 0, near.length), farAll: band(far, 0, far.length), errors: errs };
console.log(JSON.stringify(res));
writeFileSync(`${out}${tag}-${dev}-bright.json`, JSON.stringify(res, null, 1));
await browser.close();
