// Planet Kit — M7 pictures and numbers (takes the machine-wide browser lock):
//   1. the plan view for three seeds side by side (+ each seed's terrain shares, landmark kinds, relief) and on a phone;
//   2. the planet with the world plan: every landmark (Fly to), one view per terrain kind, roads over a pass and up to a
//      plateau — desktop Medium, frame cost per view, 0 errors;
//   3. a phone-sized look at two landmarks.
//   node planetkit/tools/m7shots.mjs [seed…]  → planetkit/shots/m7/*.png + m7.json
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
const out = process.env.OUT || 'planetkit/shots/m7/'; mkdirSync(out, { recursive: true });
const seeds = process.argv.slice(2).map(Number).filter(Boolean);
if (!seeds.length) seeds.push(20261204, 7, 99);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const res = { seeds: [], views: [], phone: [], errors: [] };
const watch = (page, tag) => { page.on('pageerror', e => res.errors.push(tag + ': ' + e.message)); page.on('console', m => { if (m.type() === 'error') res.errors.push(tag + ': ' + m.text().slice(0, 200)); }); };
// ---- 1. the plan view per seed
const planShots = [];
for (const seed of (process.env.ONLY ? [] : seeds)) {
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 980 } })).newPage(); watch(page, 'plan ' + seed);
  await page.goto(`http://localhost:8401/planetkit/plan.html?seed=${seed}`);
  await page.waitForFunction(() => window.planView?.ready, null, { timeout: 240000 });
  const st = await page.evaluate(() => ({ ...window.planView.stats, roads: window.planView.roads || null }));
  res.seeds.push(st); console.log('seed', seed, JSON.stringify({ land: st.landShare, peak: st.maxRelief, terrain: st.terrain, landmarks: st.landmarks, ms: st.ms }));
  const p = `${out}plan-${seed}.png`; await page.screenshot({ path: p, fullPage: true }); planShots.push(p);
  await page.locator('#map').screenshot({ path: `${out}plan-map-${seed}.png` });
  await page.close();
}
if (!process.env.ONLY) {
  const imgs = seeds.map(s => 'data:image/png;base64,' + readFileSync(`${out}plan-map-${s}.png`).toString('base64'));
  const strip = await browser.newPage({ viewport: { width: 2400, height: 460 } });
  await strip.setContent(`<body style="margin:0;background:#0b0f14;display:flex;gap:6px;padding:6px;font:600 15px system-ui;color:#eee">${imgs.map((s, i) => { const st = res.seeds[i]; return `<figure style="margin:0;flex:1;position:relative"><img src="${s}" style="width:100%;display:block;border-radius:6px"><figcaption style="padding:4px 2px">seed ${st.seed} · land ${Math.round(st.landShare * 100)} % · peak ${st.maxRelief} m · ${Object.entries(st.terrain).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => k + ' ' + Math.round(v * 100) + '%').join(', ')}<br>${st.landmarks.join(', ')}</figcaption></figure>`; }).join('')}</body>`);
  await strip.waitForTimeout(300); await strip.screenshot({ path: `${out}seeds-side-by-side.png`, fullPage: true }); await strip.close();
}
if (!process.env.ONLY) { // the plan view on a phone
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })).newPage(); watch(page, 'plan phone');
  await page.goto(`http://localhost:8401/planetkit/plan.html?seed=${seeds[0]}`);
  await page.waitForFunction(() => window.planView?.ready, null, { timeout: 240000 });
  res.phone.push({ page: 'plan', sideScroll: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1) });
  await page.screenshot({ path: `${out}plan-phone.png`, fullPage: true });
  await page.close();
}
// ---- 2. the planet with its plan
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); watch(page, 'planet');
await page.goto(`http://localhost:8401/planetkit/?plan=1&seed=${seeds[0]}`);
await page.waitForFunction(() => window.planetEye?.ready, null, { timeout: 300000 });
res.firstViewMs = await page.evaluate(() => Math.round(window.planetEye.state().firstViewMs));
res.pass = await page.evaluate(() => window.planetEye.passStats());
await page.evaluate(() => { document.getElementById('panel')?.classList.add('closed'); window.planetEye.ship({ sunMoves: false, hour: 15.5 }); });
const f = m => ({ ms: +m.workMs.toFixed(2), p95: +m.workP95.toFixed(2), calls: m.calls, tris: m.tris });
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
async function shot(name, fn, arg) {
  if (ONLY && !ONLY.test(name)) return;
  await page.evaluate(fn, arg);
  await page.evaluate(() => window.planetEye.settle(90000)); await page.waitForTimeout(2500);
  const m = await page.evaluate(() => window.planetEye.measure(2));
  await page.screenshot({ path: `${out}${name}.png` });
  res.views.push({ name, ...f(m) }); console.log(name, JSON.stringify(f(m)));
}
// the water (part 2): the sea from orbit, a coast from 1.2 km, the near sea at 40 m — one look, the Water Kit's styles
for (const [name, v] of [['water-orbit', { alt: 180000, pitch: -0.9 }], ['water-coast', { alt: 1200, pitch: -0.3 }], ['water-near', { alt: 40, pitch: -0.12 }]]) {
  await shot(name, o => { const t = window.planetEye.town(); window.planetEye.view({ ...o, heading: 1.2, hour: window.planetEye.hourFor(t ? t.dir : window.planetEye.shipPos()), cover: 0.15 }); }, v);
}
const lms = await page.evaluate(() => window.planetEye.landmarks());
res.landmarks = lms.map(l => ({ id: l.id, kind: l.kind, name: l.name, h: l.h, terrain: l.terrain }));
for (const l of lms) await shot(`landmark-${l.id}`, id => window.planetEye.flyToLandmark(id), l.id);
// one view per terrain kind (the province's middle, from 7 km off and 2.5 km up)
const provs = await page.evaluate(() => window.planetEye.provinces());
const kinds = new Map(); for (const p of provs) if (!kinds.has(p.kind)) kinds.set(p.kind, p);
for (const [kind, p] of kinds) await shot(`terrain-${kind}`, ([d]) => { const E = [d[2], 0, -d[0]], l = Math.hypot(...E), R = 600000, k = 7000 / R; const e = E.map(v => v / l); const q = d.map((v, i) => v - e[i] * k); const ql = Math.hypot(...q); window.planetEye.view({ dir: q.map(v => v / ql), alt: 2600, lookAt: d, hour: window.planetEye.hourFor(d), cover: 0.15 }); }, [p.dir]);
// roads: the highest pass any road crosses, and a road climbing onto a plateau
const passes = await page.evaluate(() => window.planetEye.roadPasses());
const pass = passes.filter(r => r.terrain && /mountain|glacial|highland|fjord/.test(r.terrain)).sort((a, b) => b.h - a.h)[0] || passes.sort((a, b) => b.h - a.h)[0];
const plateau = passes.filter(r => r.terrain === 'plateau' || r.terrain === 'canyonlands').sort((a, b) => b.h - a.h)[0];
res.roadViews = { pass, plateau };
for (const [name, r] of [['road-pass', pass], ['road-plateau', plateau]]) if (r) {
  await shot(name, ([d, alt]) => { const E = [d[2], 0, -d[0]], l = Math.hypot(...E), R = 600000, k = 1800 / R; const e = E.map(v => v / l); const q = d.map((v, i) => v - e[i] * k); const ql = Math.hypot(...q); window.planetEye.view({ dir: q.map(v => v / ql), alt, lookAt: d, hour: window.planetEye.hourFor(d), cover: 0.1 }); }, [r.dir, 700]);
  await shot(name + '-top', ([d]) => window.planetEye.view({ dir: d, alt: 2200, pitch: -1.45, hour: window.planetEye.hourFor(d), cover: 0.05 }), [r.dir]);
}
await page.close();
// ---- 3. phone-sized
{
  const pp = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })).newPage(); watch(pp, 'planet phone');
  await pp.goto(`http://localhost:8401/planetkit/?plan=1&seed=${seeds[0]}`);
  await pp.waitForFunction(() => window.planetEye?.ready, null, { timeout: 300000 });
  for (const id of ['spire', 'arch', 'summit']) {
    const ok = await pp.evaluate(i => window.planetEye.flyToLandmark(i), id); if (!ok) continue;
    await pp.evaluate(() => window.planetEye.settle(90000)); await pp.waitForTimeout(2500);
    const m = await pp.evaluate(() => window.planetEye.measure(2));
    await pp.screenshot({ path: `${out}phone-landmark-${id}.png` });
    res.phone.push({ id, ...f(m) }); console.log('phone', id, JSON.stringify(f(m)));
  }
  await pp.close();
}
console.log('errors', res.errors.length, res.errors.slice(0, 5));
if (!process.env.ONLY) writeFileSync(`${out}m7.json`, JSON.stringify(res, null, 1));
await browser.close();
