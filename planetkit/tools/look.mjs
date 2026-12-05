// Planet Kit — a quick look (M3.5): first-view time, the pad frame cost, forests from 1 / 3 / 12 / 40 km and orbit, the near
// sea from 6 and 120 m, the bridge nearest the launch site from above and from the side; 0 errors expected.
//   node planetkit/tools/look.mjs ["?query"] [cost]     (PHONE=1 for a phone-sized page) → test-results/planetkit/m35-*.png
import { chromium } from 'playwright';
const base = 'file:///D:/playground/playground/planetkit/js/';
const { BODIES } = await import(base + 'data.js'); const { makePlanetGen } = await import(base + 'planetgen.js'); const { makePlanetPass } = await import(base + 'planetpass.js'); const { launchSite } = await import(base + 'spot.js');
const gen = makePlanetGen(BODIES.planet), pass = makePlanetPass(gen); gen.setFeatures(pass); const site = launchSite(gen, pass);
// a spot over the sea ~300 m off the nearest coast, looking at the shore
let coast = null; for (let a = 0; a < 64 && !coast; a++) for (let k = 1; k < 400; k++) { const ang = a / 64 * Math.PI * 2, step = k * 100 / BODIES.planet.radius; const E = [site.dir[2], 0, -site.dir[0]], l = Math.hypot(...E); const e = E.map(v => v / l); const n = [site.dir[1] * e[2] - site.dir[2] * e[1], site.dir[2] * e[0] - site.dir[0] * e[2], site.dir[0] * e[1] - site.dir[1] * e[0]]; const d = site.dir.map((v, i) => v + (e[i] * Math.cos(ang) + n[i] * Math.sin(ang)) * step); const dl = Math.hypot(...d); const q = d.map(v => v / dl); if (gen.heightAt(q, 2) < -4) { const d2 = site.dir.map((v, i) => v + (e[i] * Math.cos(ang) + n[i] * Math.sin(ang)) * (step + 300 / BODIES.planet.radius)); const l2 = Math.hypot(...d2); coast = { at: d2.map(v => v / l2), shore: q }; break; } }
console.log('coast found', !!coast);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const phone = !!process.env.PHONE;
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 720 }, deviceScaleFactor: phone ? 3 : 1 })).newPage();
const errs = [];
page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
await page.goto('http://localhost:8401/planetkit/' + (process.argv[2] || ''));
await page.waitForFunction(() => window.planetEye?.ready, null, { timeout: 180000 });
const tag = phone ? 'phone' : 'desk';
console.log('first view', await page.evaluate(() => Math.round(window.planetEye.state().firstViewMs)), JSON.stringify(await page.evaluate(() => window.planetEye.state().startLog)));
await page.evaluate(() => document.getElementById('panel').classList.add('closed'));
await page.screenshot({ path: `test-results/planetkit/m35-${tag}-first.png` });
await page.evaluate(() => window.planetEye.ship({ sunMoves: false, hour: 15.5 }));
await page.evaluate(() => window.planetEye.settle(90000));
for (let k = 0; k < 60; k++) { const n = await page.evaluate(() => window.planetEye.near()); if (!n.building && k > 8) break; await page.waitForTimeout(1000); }
const f = m => `work ${m.workMs.toFixed(1)} (upd ${m.updMs.toFixed(1)} sub ${m.submitMs.toFixed(1)}) p95 ${m.workP95.toFixed(1)} calls ${m.calls} tris ${(m.tris / 1e6).toFixed(2)}M`;
for (let r = 0; r < 2; r++) console.log('pad', f(await page.evaluate(() => window.planetEye.measure(3))));
console.log(JSON.stringify(await page.evaluate(() => window.planetEye.near())).slice(0, 400));
await page.screenshot({ path: `test-results/planetkit/m35-${tag}-pad.png` });
const shots = process.argv[3] === 'cost' ? [] : [['forest-1k', { alt: 1000, pitch: -0.35 }], ['forest-3k', { alt: 3000, pitch: -0.4 }], ['forest-12k', { alt: 12000, pitch: -0.5 }], ['forest-40k', { alt: 40000, pitch: -0.6 }], ['orbit', { alt: 180000, pitch: -0.9 }]];
for (const [name, v] of shots) {
  await page.evaluate(o => window.planetEye.view({ ...o, hour: 15.5, cover: 0.25 }), v);
  await page.evaluate(() => window.planetEye.settle(90000)); await page.waitForTimeout(2500);
  const m = await page.evaluate(() => window.planetEye.measure(2));
  console.log(name, f(m));
  await page.screenshot({ path: `test-results/planetkit/m35-${tag}-${name}.png` });
}
if (coast && process.argv[3] !== 'cost') for (const [k, v] of [['sea-low', { alt: 6, lookUp: 0 }], ['sea-high', { alt: 120 }]]) {
  await page.evaluate(([d, s2, o]) => window.planetEye.view({ dir: d, lookAt: s2, ...o, hour: 15 }), [coast.at, coast.shore, v]);
  await page.evaluate(() => window.planetEye.settle(60000)); await page.waitForTimeout(3000);
  console.log(k, f(await page.evaluate(() => window.planetEye.measure(2))));
  await page.screenshot({ path: `test-results/planetkit/m35-${tag}-${k}.png` });
}
if (process.argv[3] !== 'cost') {
  const cs = await page.evaluate(() => window.planetEye.crossings());
  console.log('crossings', cs.length, JSON.stringify(cs.slice(0, 2).map(c => ({ id: c.id, d: Math.round(c.d), w: c.width, a: c.angle }))));
  const c0 = cs[0], R0 = BODIES.planet.radius;
  const side = (() => { const rd = c0.roadDir; const ax = [c0.dir[1] * rd[2] - c0.dir[2] * rd[1], c0.dir[2] * rd[0] - c0.dir[0] * rd[2], c0.dir[0] * rd[1] - c0.dir[1] * rd[0]]; const d = c0.dir.map((v, i) => v + ax[i] * 140 / R0); const l = Math.hypot(...d); return d.map(v => v / l); })();
  for (const [k, v] of [['top', { dir: c0.dir, alt: 260, pitch: -1.35 }], ['low', { dir: side, lookAt: c0.dir, alt: 22 }]]) {
    await page.evaluate(o => window.planetEye.view({ ...o, hour: 14 }), v);
    for (let k2 = 0; k2 < 40; k2++) { await page.waitForTimeout(1000); const n = await page.evaluate(() => window.planetEye.near().crossings); if (n && n.built > 0 && k2 > 5) break; }
    await page.evaluate(() => window.planetEye.settle(60000)); await page.waitForTimeout(2000);
    console.log('bridge', k, JSON.stringify(await page.evaluate(() => window.planetEye.near().crossings)));
    await page.screenshot({ path: `test-results/planetkit/m35-${tag}-bridge-${k}.png` });
  }
}
console.log('errors', errs.length, errs.slice(0, 5));
await browser.close();
