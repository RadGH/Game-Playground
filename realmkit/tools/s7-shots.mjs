// Realm Kit S7 (2026-12-11, Water Kit / Tree Kit polish) — the spots the polish is about, same places every run:
//   harbour-high / harbour-low   a harbour basin from above (bed ridges through the sea?) and at its edge (plants under the water?)
//   shade                        a lake or river shore with trees between the sun and the water (tree shadows ON the water)
//   falls                        the biggest waterfall (and the water sound levels there)
//   wet                          grass in a downpour (wet grass)
//   node realmkit/tools/s7-shots.mjs     PHONE=1 SEED=1 TAG=after ONLY=harbour-low,shade
// → test-results/realmkit/s7/<tag>[-phone]-<seed>-<spot>.jpg + <tag>…-info.json (console errors, sound levels).
// Takes the machine-wide heavy-job lock (Playwright guard).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../../test-results/realmkit/s7/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 1);
const tag = (process.env.TAG || 'after') + (phone ? '-phone' : '') + '-' + seed;
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 400)); });
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + `?seed=${seed}&time=${process.env.TIME || 15}&day=0&clock=0&wx=clear` + (process.env.QUERY || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
await page.evaluate(() => { const p = document.getElementById('panel'); if (p && !p.hidden) document.getElementById('panel-btn').click(); });
const settle = async (ms = 1500) => {
  for (let k = 0; k < 40; k++) { if (await page.evaluate(() => window.realmkit.settled && (!window.realmkit.wildlife || !window.realmkit.wildlife.stats.loading))) break; await page.waitForTimeout(400); }
  await page.waitForTimeout(ms);
};
const info = { seed, phone, spots: {}, errors: errs };
/** camera at p looking at t (yaw / pitch of the fly view) */
const camAt = (p, t) => page.evaluate(([p, t]) => {
  const K = window.realmkit; if (K.ctl.mode !== 'fly') K.setView('fly');
  K.camera.position.set(...p); K.ctl.fly.yaw = Math.atan2(-(t[0] - p[0]), -(t[2] - p[2])); K.ctl.fly.pitch = Math.atan2(t[1] - p[1], Math.hypot(t[0] - p[0], t[2] - p[2]));
}, [p, t]);
const shot = async (name, extra = {}) => { await settle(); await page.screenshot({ path: `${OUT}${tag}-${name}.jpg`, type: 'jpeg', quality: 85 }); info.spots[name] = { ...extra, cam: await page.evaluate(() => window.realmkit.camera.position.toArray().map(Math.round)) }; console.log('shot', name); };
const want = k => !only || only.includes(k);

const spots = await page.evaluate(() => {
  const R = window.realm, F = R.features;
  const harb = F.filter(f => f.kind === 'harbour').sort((a, b) => b.size - a.size)[0] || null;
  const fall = F.filter(f => f.kind === 'waterfall').sort((a, b) => (b.h || 0) * (b.w || 1) - (a.h || 0) * (a.w || 1))[0] || null;
  const lake = F.filter(f => f.kind === 'lake').sort((a, b) => (b.area || 0) - (a.area || 0))[0] || null;
  return { harb, fall, lake };
});
// harbour: from above, then low at its edge (the water line)
if (spots.harb && (want('harbour-high') || want('harbour-low'))) {
  const h = spots.harb, gy = await page.evaluate(h => window.realm.heightAt(h.x, h.z, 4), h);
  if (want('harbour-high')) { await camAt([h.x + 60, Math.max(0, gy) + 160, h.z + 160], [h.x, 0, h.z]); await shot('harbour-high', { harbour: h.id, size: h.size }); }
  if (want('harbour-low')) {
    // walk out from the middle until dry land: the edge; look back over the water from 25 m inland, low
    const edge = await page.evaluate(h => { const R = window.realm; for (const a of [0, 1.57, 3.14, 4.71, 0.8, 2.4, 3.9, 5.5]) for (let d = 10; d < 600; d += 4) { const x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d, w = R.waterAt(x, z); if (w === null || w < R.groundAt(x, z)) return { x, z, a, g: R.groundAt(x, z) }; } return null; }, h);
    if (edge) { const bx = edge.x + Math.cos(edge.a) * 22, bz = edge.z + Math.sin(edge.a) * 22; await camAt([bx, edge.g + 6, bz], [edge.x - Math.cos(edge.a) * 30, edge.g - 1, edge.z - Math.sin(edge.a) * 30]); await shot('harbour-low', edge); }
  }
}
// tree shadows on the water: a river bank under trees, on the sun's side of the water (fly there, let the trees load,
// then frame the water just in the trees' shadow)
if (want('shade')) {
  const cand = await page.evaluate(() => {
    const R = window.realm, F = R.fauna, out = [];
    for (const rv of R.water.rivers) { if (!rv.wet) continue; for (let i = 0; i < rv.pts.length; i += 6) { const p = rv.pts[i]; if (p.w < 8 || p.w > 40) continue; const s = F.sample(p.x + p.w, p.z + p.w); if (s && s.trees >= 30) out.push({ x: p.x, z: p.z, w: p.w }); } }
    return out.slice(0, 12);
  });
  for (const c of cand) {
    await page.evaluate(c => { const K = window.realmkit; K.setView('fly'); K.camera.position.set(c.x + 40, window.realm.groundAt(c.x, c.z) + 60, c.z + 40); }, c);
    await settle(1500);
    const s = await page.evaluate(c => {
      const K = window.realmkit, R = window.realm, sun = K.sky.env.uSunDir, sl = Math.hypot(sun.x, sun.z) || 1, sx = sun.x / sl, sz = sun.z / sl;
      // a wet point with two trees over 6 m within 10 m of the point 8 m toward the sun
      for (let a = 0; a < 6.28; a += 0.4) for (const r of [0, c.w * 0.3, c.w * 0.5]) { const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, w = R.waterAt(x, z); if (w === null || w <= R.groundAt(x, z)) continue;
        const tr = K.trees.near(x + sx * 9, z + sz * 9, 10).filter(t => t.h > 6); if (tr.length >= 2) return { x, z, y: w, sx, sz }; }
      return null;
    }, c);
    if (s) { await camAt([s.x - s.sx * 26 + s.sz * 18, s.y + 14, s.z - s.sz * 26 - s.sx * 18], [s.x + s.sx * 4, s.y, s.z + s.sz * 4]); await shot('shade', s); break; }
  }
}
if (want('falls')) {
  // the strongest fall's foot, seen from downstream-ish (the lowest ground of 12 directions round it), level with its middle
  const v = await page.evaluate(() => {
    const K = window.realmkit, R = window.realm, F = [...K.water.falls].sort((a, b) => b.strength - a.strength)[0]; if (!F) return null;
    const [x, y, z] = F.foot, h = F.h || F.drop || 20; let best = null;
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, d = 55 + h, cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d, g = R.groundAt(cx, cz); if (!best || g < best.g) best = { cx, cz, g }; }
    return { p: [best.cx, Math.max(best.g + 8, y + h * 0.45), best.cz], t: [x, y + h * 0.4, z], h };
  });
  if (v) { await camAt(v.p, v.t); await settle(2500); await page.evaluate(() => window.realmkit.waterSound?.start?.()); await page.waitForTimeout(800); await shot('falls', { ...v, sound: await page.evaluate(() => window.realmkit.waterSound?.levels?.() || null) }); }
}
// perched birds: realmkit/tools/s3c-shots.mjs ONLY=perched (it finds a perching flock the same way every run)
if (want('wet')) {
  // a meadow: grassland round a grazing herd (as S3c finds it), on foot, in a storm
  const g = await page.evaluate(() => { const R = window.realm, F = R.fauna; const GRASS = new Set(['meadow', 'hills', 'savanna', 'shrubland', 'sky_meadow', 'moor']);
    for (const l of R.features.filter(f => f.kind === 'land')) for (let k = 0; k < 49; k++) { const x = l.x + (k % 7 - 3) * 350, z = l.z + (Math.floor(k / 7) - 3) * 350; if (x < 400 || z < 400 || x > R.size - 400 || z > R.size - 400) continue; const s = F.spawnsNear(x, z, 60, { time: 'day' }).find(q => GRASS.has(q.biome) && F.sample(q.x, q.z).steep < 0.2); if (s) return s; } return null; });
  if (g) await page.evaluate(g => { const K = window.realmkit; K.setView('fly'); K.camera.position.set(g.x, window.realm.groundAt(g.x, g.z) + 3, g.z); }, g);
  await page.evaluate(() => { window.realmkit.setView('walk'); });
  await page.evaluate(() => { window.realmkit.weather.setMode('storm'); });
  await page.waitForTimeout(9000);
  await shot('wet', { weather: await page.evaluate(() => window.realmkit.weather.stats()) });
}
writeFileSync(`${OUT}${tag}-info.json`, JSON.stringify(info, null, 1));
console.log('errors', errs.length, errs.slice(0, 6));
await browser.close();
