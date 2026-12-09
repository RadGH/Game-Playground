// Planet Kit — the tree LOD check (M7, owner 2026-12-08: "very flickery LODs … the close and far LODs overlap at medium zoom
// … looks like twice the trees … the lods are bright green"). In a browser (takes the machine-wide browser lock):
//   1. a slow orbit at medium zoom (250 m, 600 m, 1.2 km up, the camera jittering ±0.4 m like a hand on a stick): trees
//      drawn by two tiers at once outside a crossfade, LOD switches per tree per second, far-forest clumps drawn over
//      ground the per-tree tiers already cover, frame time; a frame strip of the 600 m orbit;
//   2. a fly-in from 150 km to 20 m in 40 s: the same counts, frame time, pictures on the way down.
//   node planetkit/tools/treelod.mjs <tag> ["?query"]      (PHONE=1 phone-sized Low) → test-results/planetkit/m7/<tag>-*.png + .json
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
const tag = process.argv[2] || 'now', query = process.argv[3] || '';
const phone = !!process.env.PHONE, dev = phone ? 'phone' : 'desk';
const out = 'test-results/planetkit/m7/'; mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 720 }, deviceScaleFactor: phone ? 3 : 1 })).newPage();
const errs = [];
page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
await page.goto((process.env.BASE || 'http://localhost:8401') + '/planetkit/' + query);
await page.waitForFunction(() => window.planetEye?.ready, null, { timeout: 240000 });
await page.evaluate(() => document.getElementById('panel')?.classList.add('closed'));
await page.evaluate(() => window.planetEye.ship({ sunMoves: false, hour: 15.5 }));
const res = { tag, dev, query, orbit: {}, flyin: null };
const f = m => ({ ms: +m.workMs.toFixed(2), p95: +m.workP95.toFixed(2), calls: m.calls, tris: m.tris });
async function waitTrees(max = 60) {
  await page.evaluate(() => window.planetEye.settle(90000));
  for (let k = 0; k < max; k++) { const n = await page.evaluate(() => window.planetEye.near()); if (!n.building && k > 6) break; await page.waitForTimeout(1000); }
}
// a slow orbit: the heading turns ~25° in `secs`, the height jitters ±0.4 m every frame
const orbit = (alt, secs) => page.evaluate(([alt, secs]) => new Promise(res => {
  const E = window.planetEye, h0 = E.state().heading, t0 = performance.now();
  const step = () => { const t = (performance.now() - t0) / 1000; if (t > secs) return res(); E.view({ heading: h0 + t / secs * 0.45, alt: alt + 0.4 * Math.sin(t * 37) }); requestAnimationFrame(step); };
  step();
}), [alt, secs]);
const shots = [];
for (const [alt, pitch] of [[250, -0.3], [600, -0.35], [1200, -0.4]]) {
  await page.evaluate(([a, p]) => window.planetEye.view({ alt: a, pitch: p, heading: 0.6, hour: 15.5, cover: 0.2 }), [alt, pitch]);
  await waitTrees();
  await orbit(alt, 2);                      // let the first sorts happen before counting
  await page.evaluate(() => window.planetEye.treeLod?.({ reset: true, on: true }));
  const run = orbit(alt, 8);
  const m = await page.evaluate(() => window.planetEye.measure(3));
  if (alt === 600) for (let k = 0; k < 6; k++) { await page.waitForTimeout(500); const p = `${out}${tag}-${dev}-orbit600-${k}.png`; await page.screenshot({ path: p }); shots.push(p); }
  await run;
  const p = await page.evaluate(() => window.planetEye.treeLod?.({ on: false }));
  res.orbit[alt] = { ...p, frame: f(m) };
  console.log('orbit', alt, JSON.stringify(res.orbit[alt]));
  await page.screenshot({ path: `${out}${tag}-${dev}-orbit${alt}.png` });
}
// the frame strip of the 600 m orbit
{
  const imgs = shots.map(s => 'data:image/png;base64,' + readFileSync(s).toString('base64'));
  const strip = await browser.newPage({ viewport: { width: phone ? 1400 : 2400, height: 300 } });
  await strip.setContent(`<body style="margin:0;background:#0b0f14;display:flex;gap:4px;padding:4px;font:600 14px system-ui;color:#eee">${imgs.map((s, i) => `<figure style="margin:0;flex:1;position:relative"><img src="${s}" style="width:100%;display:block"><figcaption style="position:absolute;left:6px;top:4px;text-shadow:0 1px 3px #000">${tag} · 600 m · +${(i + 1) * 0.5}s</figcaption></figure>`).join('')}</body>`);
  await strip.waitForTimeout(300); await strip.screenshot({ path: `${out}${tag}-${dev}-orbit600-strip.png`, fullPage: true }); await strip.close();
}
// the fly-in
await page.evaluate(() => window.planetEye.view({ alt: 150000, pitch: -0.6, heading: 0.6, hour: 15.5 }));
await page.evaluate(() => window.planetEye.settle(60000));
await page.evaluate(() => window.planetEye.treeLod?.({ reset: true, on: true }));
await page.evaluate(() => { window.planetEye.flyTo(20, 40, { p1: -0.2 }); });
const legs = [];
const t0 = Date.now();
for (const at of [10, 20, 28, 34, 38]) {
  while (Date.now() - t0 < at * 1000) await page.waitForTimeout(200);
  const m = await page.evaluate(() => window.planetEye.measure(1));
  const st = await page.evaluate(() => window.planetEye.state().alt);
  await page.screenshot({ path: `${out}${tag}-${dev}-flyin-${Math.round(st)}m.png` });
  legs.push({ alt: Math.round(st), ...f(m) });
}
while (Date.now() - t0 < 44000) await page.waitForTimeout(250);
res.flyin = { ...(await page.evaluate(() => window.planetEye.treeLod?.({ on: false }))), legs };
console.log('fly-in', JSON.stringify(res.flyin));
res.errors = errs;
console.log('errors', errs.length, errs.slice(0, 5));
writeFileSync(`${out}${tag}-${dev}.json`, JSON.stringify(res, null, 1));
await browser.close();
