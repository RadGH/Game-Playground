// Realm Kit R7 (2026-12-11; copy of r6-shots.mjs writing to shots/r7/) — rock, clouds, harbour, the same places every run (seed 1 by default):
//   harbour-high / harbour-boat / coast-high   the biggest harbour from above and from a boat; an open-sea coast from high
//   rock-near / rock-mid / rock-far            R5's mountain face from 45 m, 260 m and 1.2 km (does the rock repeat?)
//   bush-forest / bush-meadow / bush-dry       on foot at a forest edge, in a meadow and in dry scrub (bushes?)
//   clouds-ground / clouds-high                a high summit from a valley and from 2.8 km up, against the cloud deck
//                                              (run with WX=cloudy and WX=storm; the deck must not cut the peak flat)
//   frames                                     median frame time (render + read back, 30 frames) at harbour-high,
//                                              rock-mid, bush-forest and clouds-ground
//   node realmkit/tools/r6-shots.mjs     PHONE=1 (390 × 844, Low) TAG=before|after WX=cloudy|storm ONLY=a,b QUERY=&x=1
// → realmkit/shots/r6/<tag>[-phone]-<spot>.jpg + <tag>[-phone]-<wx>-info.json. Takes the heavy-job lock (Playwright).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../shots/r7/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 1), wx = process.env.WX || 'cloudy';
const tag = (process.env.TAG || 'after') + (phone ? '-phone' : '');
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const want = k => !only || only.includes(k);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 400)); });
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + `?seed=${seed}&time=${process.env.TIME || 15}&day=0&clock=0&wx=${wx}&fauna=0` + (process.env.QUERY || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
await page.evaluate(() => { const p = document.getElementById('panel'); if (p && !p.hidden) document.getElementById('panel-btn').click(); });
const settle = async (ms = 1500) => {
  await page.waitForTimeout(700);              // a frame or two after a jump, so the new tiles are asked for before "settled" is read
  for (let k = 0; k < 60; k++) { if (await page.evaluate(() => window.realmkit.settled)) break; await page.waitForTimeout(400); }
  await page.waitForTimeout(ms);
};
const info = { seed, phone, wx, spots: {}, frames: {}, errors: errs };
if (process.env.EVAL) await page.evaluate(process.env.EVAL);       // a look-up aid: EVAL='window.realmkit.detail.group.visible = false'
const camAt = (p, t) => page.evaluate(([p, t]) => {
  const K = window.realmkit; if (K.ctl.mode !== 'fly') K.setView('fly');
  K.camera.position.set(...p); K.ctl.fly.yaw = Math.atan2(-(t[0] - p[0]), -(t[2] - p[2])); K.ctl.fly.pitch = Math.atan2(t[1] - p[1], Math.hypot(t[0] - p[0], t[2] - p[2]));
}, [p, t]);
const shot = async (name, extra = {}) => { await settle(); await page.screenshot({ path: `${OUT}${tag}-${name}.jpg`, type: 'jpeg', quality: 85 }); info.spots[name] = { ...extra, cam: await page.evaluate(() => window.realmkit.camera.position.toArray().map(Math.round)) }; console.log('shot', name); };
const frameMs = () => page.evaluate(async () => {
  const K = window.realmkit, gl = K.renderer.getContext(), px = new Uint8Array(4), ms = [];
  for (let i = 0; i < 30; i++) { const t0 = performance.now(); K.shadows.update(K.camera); K.renderer.render(K.scene, K.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t0); await new Promise(r => requestAnimationFrame(r)); }
  ms.sort((a, b) => a - b); return { median: +ms[15].toFixed(2), p90: +ms[27].toFixed(2) };
});

const spots = await page.evaluate(() => {
  const R = window.realm, F = R.features, S = R.size;
  const harb = F.filter(f => f.kind === 'harbour').sort((a, b) => b.size - a.size)[0] || null;
  let sea = null;
  if (harb) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = harb.x + Math.cos(a) * 500, z = harb.z + Math.sin(a) * 500, g = R.groundAt(x, z); if (!sea || g < sea.g) sea = { a, g }; }
  let face = null;
  for (const s of F.filter(f => f.kind === 'summit').sort((a, b) => b.y - a.y).slice(0, 6)) {
    for (let r = 150; r < 1500 && !face; r += 60) for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r, e = 3;
      const gx = (R.groundAt(x + e, z) - R.groundAt(x - e, z)) / (2 * e), gz = (R.groundAt(x, z + e) - R.groundAt(x, z - e)) / (2 * e), sl = Math.hypot(gx, gz);
      if (sl > 1.1 && sl < 2.6 && R.groundAt(x, z) > 300) { face = { x, z, y: R.groundAt(x, z), nx: -gx / sl, nz: -gz / sl, slope: +sl.toFixed(2), summit: s.id }; break; }
    }
    if (face) break;
  }
  // a coast of the open sea (not a harbour): a dry point beside sea 300 m out, far from any harbour
  let coast = null;
  const W = R.world;
  for (let k = 0; k < 4000 && !coast; k++) {
    const x = (0.02 + 0.96 * ((k * 0.618034) % 1)) * S, z = (0.02 + 0.96 * ((k * 0.381966) % 1)) * S, g = R.groundAt(x, z);
    if (g < 2 || g > 40 || R.waterAt(x, z) != null) continue;
    if (F.some(f => f.kind === 'harbour' && Math.hypot(f.x - x, f.z - z) < 200)) continue;
    for (let q = 0; q < 8; q++) { const a = q / 8 * Math.PI * 2, sx = x + Math.cos(a) * 300, sz = z + Math.sin(a) * 300; const ww = R.waterAt(sx, sz); if (R.groundAt(sx, sz) < -8 && ww != null && Math.abs(ww) < 0.5) { coast = { x, z, a }; break; } }
  }
  // biomes on foot: a forest edge (forest here, open ground 40 m on), a meadow, dry scrub
  const so = R.newSurfaceOut(), bio = (x, z) => { const h = R.groundAt(x, z); R.surfaceAt(x, z, h, 0, so); return { b: so.biome, w: R.waterAt(x, z), h }; };
  const FOREST = /deciduous|mixed|taiga|autumn/, OPEN = /meadow|hills|shrubland|moor/, DRY = /savanna|shrubland|mediterranean|desert_xeric|tropical_dry|badlands/;
  let edge = null, meadow = null, dry = null;
  for (let k = 0; k < 20000 && (!edge || !meadow || !dry); k++) {
    const x = (0.08 + 0.84 * ((k * 0.7548776662) % 1)) * S, z = (0.08 + 0.84 * ((k * 0.5698402910) % 1)) * S, a = bio(x, z);
    if (a.w != null || a.h < 3) continue;
    const e = 3, sl = Math.hypot(R.groundAt(x + e, z) - R.groundAt(x - e, z), R.groundAt(x, z + e) - R.groundAt(x, z - e)) / (2 * e);
    if (sl > 0.25) continue;
    if (!meadow && /meadow/.test(a.b)) meadow = { x, z, b: a.b };
    if (!dry && DRY.test(a.b)) dry = { x, z, b: a.b };
    if (!edge && OPEN.test(a.b)) for (let q = 0; q < 8; q++) { const ang = q / 8 * Math.PI * 2, fx = x + Math.cos(ang) * 45, fz = z + Math.sin(ang) * 45; if (FOREST.test(bio(fx, fz).b)) { edge = { x, z, ang, b: a.b, to: bio(fx, fz).b }; break; } }
  }
  const top = F.filter(f => f.kind === 'summit').sort((a, b) => b.y - a.y)[0];
  return { harb, sea, face, coast, edge, meadow, dry, top, deck: window.realmkit.clouds.deckY };
});
info.places = spots;
console.log('places', JSON.stringify(spots));
const H = spots.harb;
if (H && want('harbour-high')) { const A = spots.sea.a; await camAt([H.x - Math.cos(A) * 120, 170, H.z - Math.sin(A) * 120], [H.x + Math.cos(A) * 120, 0, H.z + Math.sin(A) * 120]); await shot('harbour-high'); info.frames['harbour-high'] = await frameMs(); }
if (H && want('harbour-top')) { await camAt([H.x + 1, 900, H.z], [H.x, 0, H.z]); await shot('harbour-top'); }
if (H && want('harbour-boat')) {
  const A = spots.sea.a, w = await page.evaluate(h => window.realm.waterAt(h.x, h.z), H);
  await camAt([H.x - Math.cos(A) * 90, (w ?? 0) + 2.5, H.z - Math.sin(A) * 90], [H.x + Math.cos(A) * 400, (w ?? 0) - 6, H.z + Math.sin(A) * 400]);
  await shot('harbour-boat', { water: w });
}
const C = spots.coast;
if (C && want('coast-high')) { await camAt([C.x - Math.cos(C.a) * 300, 420, C.z - Math.sin(C.a) * 300], [C.x + Math.cos(C.a) * 500, 0, C.z + Math.sin(C.a) * 500]); await shot('coast-high'); }
if (C && want('coast-boat')) { await camAt([C.x + Math.cos(C.a) * 600, 3, C.z + Math.sin(C.a) * 600], [C.x, 0, C.z]); await shot('coast-boat'); }
const f = spots.face;
if (f) for (const [name, d, up] of [['rock-foot', 10, -1], ['rock-near', 45, 6], ['rock-mid', 260, 40], ['rock-far', 1200, 160]]) {
  if (!want(name)) continue;
  const cx = f.x + f.nx * d, cz = f.z + f.nz * d, g = await page.evaluate(([x, z]) => window.realm.groundAt(x, z), [cx, cz]);
  await camAt([cx, up < 0 ? g + 1.8 : Math.max(g + 4, f.y + up), cz], [f.x, up < 0 ? f.y + 4 : f.y + d * 0.08, f.z]);      // rock-foot: on foot 10 m from the face
  await shot(name, { d });
  if (name === 'rock-mid') info.frames['rock-mid'] = await frameMs();
}
for (const [name, p] of [['bush-forest', spots.edge], ['bush-meadow', spots.meadow], ['bush-dry', spots.dry]]) {
  if (!p || !want(name)) continue;
  const ang = p.ang ?? 0.7, g = await page.evaluate(([x, z]) => window.realm.groundAt(x, z), [p.x, p.z]);
  // stand 25 m back from the spot, looking across it (toward the wood at the edge)
  const bx = p.x - Math.cos(ang) * 25, bz = p.z - Math.sin(ang) * 25, gb = await page.evaluate(([x, z]) => window.realm.groundAt(x, z), [bx, bz]);
  await camAt([bx, gb + 1.8, bz], [p.x + Math.cos(ang) * 60, g + 1, p.z + Math.sin(ang) * 60]);
  await shot(name, { biome: p.b });
  if (name === 'bush-forest') info.frames['bush-forest'] = await frameMs();
}
const T = spots.top;
if (T && want('clouds-ground')) {
  // from a valley 9 km off, looking up at the summit through the deck
  let best = null;
  for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = T.x + Math.cos(a) * 9000, z = T.z + Math.sin(a) * 9000; const g = await page.evaluate(([x, z]) => window.realm.groundAt(x, z), [x, z]); if (g > 2 && (!best || g < best.g)) best = { x, z, g }; }
  if (best) { await camAt([best.x, best.g + 30, best.z], [T.x, T.y * 0.75, T.z]); await shot('clouds-' + wx + '-ground', { summit: T.y }); info.frames['clouds-' + wx + '-ground'] = await frameMs(); }
}
if (T && want('clouds-high')) { await camAt([T.x - 7000, 2800, T.z - 7000], [T.x, T.y * 0.7, T.z]); await shot('clouds-' + wx + '-high', { summit: T.y }); info.frames['clouds-' + wx + '-high'] = await frameMs(); }
if (T && want('clouds-side')) { await camAt([T.x + 5000, spots.deck + 60, T.z - 3000], [T.x, spots.deck, T.z]); await shot('clouds-' + wx + '-side', { summit: T.y }); }
writeFileSync(`${OUT}${tag}-${wx}-info.json`, JSON.stringify(info, null, 1));
console.log('errors', errs.length, errs.slice(0, 5));
console.log('frames', JSON.stringify(info.frames));
await browser.close();
