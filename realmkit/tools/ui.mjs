// Realm Kit — the side panel on desktop and phone: each tab, a tap on the map, a walk by a river.
//   node realmkit/tools/ui.mjs          PHONE=1 for a phone → test-results/realmkit/ui-*.png
import { chromium } from 'playwright';
const phone = !!process.env.PHONE, tag = phone ? 'phone' : 'desk';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
const t0 = Date.now();
await page.goto('http://localhost:8401/realmkit/' + (process.argv[2] || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 240000 });
console.log('ready', ((Date.now() - t0) / 1000).toFixed(1), 's', JSON.stringify(await page.evaluate(() => window.realmkit.ground.stats)));
const shot = async n => { console.log(n, JSON.stringify(await page.evaluate(() => window.realmkit.camera.position.toArray().map(Math.round)))); return page.screenshot({ path: `test-results/realmkit/ui-${tag}-${n}.png` }); };
await shot('0-start');
await page.click('#panel-btn'); await page.waitForTimeout(4000); await shot('1-map');
for (const t of ['places', 'make', 'look']) { await page.click(`[data-tab="${t}"]`); await page.waitForTimeout(500); await shot('2-' + t); }
// sideways scroll check (nothing wider than the screen)
console.log('page wider than screen:', await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
// fly to a river and walk beside it
const at = await page.evaluate(() => { const rv = window.realm.water.rivers.filter(r => r.wet && r.pts[0].w > 12).sort((a, b) => b.pts.length - a.pts.length)[0]; const p = rv.pts[Math.floor(rv.pts.length / 2)], q = rv.pts[Math.floor(rv.pts.length / 2) + 3]; return { x: p.x + (q.z - p.z) / 60 * (p.w * 0.5 + 12), z: p.z - (q.x - p.x) / 60 * (p.w * 0.5 + 12), style: rv.style, w: p.w }; });
console.log('river', JSON.stringify(at));
await page.evaluate(() => { document.getElementById('panel').hidden = true; });
await page.evaluate(a => window.realmkit.setView('walk', [a.x, a.z]), at);
await page.waitForTimeout(12000);
await page.evaluate(() => { const W = window.realmkit.ctl.walker; W.camYaw += 1.4; });
await page.waitForTimeout(1500); await shot('3-river');
// a big river: swim in the middle, wade at the edge (S2)
const big = await page.evaluate(() => { const rv = window.realm.water.rivers.filter(r => r.wet).flatMap(r => r.pts.slice(2, -2).map((p, i) => ({ p, q: r.pts[i + 3] }))).filter(o => o.p.w > 40 && o.p.w < 200 && o.p.y > 1).sort((a, b) => b.p.w - a.p.w)[0]; if (!rv) return null; const { p, q } = rv, l = Math.hypot(q.x - p.x, q.z - p.z) || 1; const R = window.realm, nx = (q.z - p.z) / l, nz = -(q.x - p.x) / l; let o = 0; for (; o < 400; o += 1) { const x = p.x + nx * o, z = p.z + nz * o, w = R.waterAt(x, z); if (w === null || w - R.groundAt(x, z) < 0.9) break; } return { x: p.x, z: p.z, ex: p.x + nx * (o - 2), ez: p.z + nz * (o - 2), w: p.w, d: p.d, edge: o }; });   // wade: 2 m in from where the water gets under 0.9 m
if (big) {
  for (const [name, x, z] of [['swim', big.x, big.z], ['wade', big.ex, big.ez]]) {
    await page.evaluate(([x, z]) => window.realmkit.setView('walk', [x, z]), [x, z]);
    await page.waitForTimeout(5000);
    const w = await page.evaluate(() => { const W = window.realmkit.ctl.walker; return { swim: +W.swim.toFixed(2), depth: +W.depth.toFixed(2) }; });
    console.log('big river', name, JSON.stringify({ w: big.w, d: big.d, ...w }));
    await shot('5-' + name);
  }
}
await page.evaluate(() => window.realmkit.setView('top')); await page.waitForTimeout(6000); await shot('4-top');
console.log('errors', errs.length); for (const e of errs.slice(0, 12)) console.log('  ', e);
await browser.close();
