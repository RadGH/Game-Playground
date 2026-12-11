// Realm Kit — V2 tree felling in a real realm (browser run, takes the heavy-job lock):
//   1. walk into a wood, look at one tree from near, mid (~150 m) and far (~700 m);
//   2. chop it with the F key (Tree Kit's rules), film the fall, then look again from near, mid and far: it must be gone
//      at every distance (near instance scaled to 0 / skipped, far card size 0 / skipped) with its stump drawn;
//   3. reload the page: the felled tree is still gone (the edits list saved with the cached realm);
//   4. the jeep into a small tree (snaps, drives on), into a big one (stops dead); the rover into a small one.
//   node realmkit/tools/fell-look.mjs        PHONE=1 phone-sized · BASE=http://localhost:8401/ · SEED=1
// → test-results/realmkit/fell/<desk|phone>-*.jpg + report.json
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../../test-results/realmkit/fell/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, tag = phone ? 'phone' : 'desk';
const BASE = process.env.BASE || 'http://localhost:8401/';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 800 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message));
page.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ' ' + m.text().slice(0, 300)); });
const report = { tag };
const shots = [];
const shot = async (name, clip = null) => { const p = `${OUT}${tag}-${name}.jpg`; await page.screenshot({ path: p, type: 'jpeg', quality: 82, ...(clip ? { clip } : {}) }); shots.push(p); console.log('  shot', `${tag}-${name}.jpg`); };
const hold = async (keys, ms) => { for (const k of keys) await page.keyboard.down(k); await page.waitForTimeout(ms); for (const k of keys) await page.keyboard.up(k); };
const settle = async (ms = 0) => { await page.waitForFunction(() => window.realmkit?.settled, null, { timeout: 120000 }).catch(() => {}); if (ms) await page.waitForTimeout(ms); };
const open = async q => {
  const t0 = Date.now();
  await page.goto(BASE + 'realmkit/?' + q);
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 300000 });
  return (Date.now() - t0) / 1000;
};
/** Fly the camera to look at (x, z) from d metres away, h metres up. */
const lookAt = (x, z, d, h, ang = 0.6) => page.evaluate(([x, z, d, h, ang]) => {
  const R = window.realmkit, gx = x + Math.sin(ang) * d, gz = z + Math.cos(ang) * d;
  R.setView('fly');
  const gy = window.realm.groundAt(x, z), cy = Math.max(window.realm.groundAt(gx, gz) + 4, gy + h);
  R.camera.position.set(gx, cy, gz);
  R.ctl.fly.yaw = Math.atan2(gx - x, gz - z);
  R.ctl.fly.pitch = Math.atan2(gy + 6 - cy, d);
}, [x, z, d, h, ang]);

const SEED = process.env.SEED || '1';
report.readyS = await open(`seed=${SEED}&view=walk&edits=0`);
// a wood: the land in a friendly province with the most trees standing near its middle
report.site = await page.evaluate(async () => {
  const R = window.realmkit, lands = window.realm.features.filter(f => f.kind === 'land');
  const KIND = ['old-forest', 'green-lowlands', 'taiga', 'jungle', 'savanna'];
  const pick = lands.filter(l => KIND.includes(l.province)).concat(lands).slice(0, 6);
  return pick.map(l => ({ x: l.x, z: l.z, province: l.province, name: l.name }));
});
let site = null;
for (const s of report.site) {
  await page.evaluate(([x, z]) => window.realmkit.setView('walk', [x, z]), [s.x, s.z]);
  await settle(2500);
  const c = await page.evaluate(() => {
    const R = window.realmkit, W = R.ctl.walker, list = R.trees.near(W.x, W.z, 120);
    const solid = list.filter(t => !t.soft), small = list.filter(t => t.soft || t.h < 11);
    return { n: list.length, solid: solid.length, small: small.length, at: [W.x, W.z] };
  });
  if (c.solid >= 8 && c.small >= 2) { site = { ...s, ...c }; break; }
}
report.wood = site;
if (!site) throw new Error('no wood found');

if (process.env.ONLY !== 'rams') {
// ---------------------------------------------------------------- 1 + 2: chop a tree, near / mid / far before and after
const target = await page.evaluate(() => {
  const R = window.realmkit, W = R.ctl.walker;
  // a tree of 12–24 m on gentle ground, the fewest swings (a pine falls sooner than an oak)
  const list = R.trees.near(W.x, W.z, 100).filter(t => !t.soft && t.h > 12 && t.h < 26);
  const hp = t => { const f = R.trees.felling; return f ? 0 : 0; };
  let best = null;
  for (const t of list) {
    const g = window.realm, slope = Math.abs(g.groundAt(t.x + 3, t.z) - g.groundAt(t.x - 3, t.z)) + Math.abs(g.groundAt(t.x, t.z + 3) - g.groundAt(t.x, t.z - 3));
    if (slope > 2.5 || g.waterAt(t.x, t.z) != null) continue;
    const sp = t.id.split('@')[0], soft = /pine|fir|spruce|larch|birch|aspen|poplar|willow|cedar|cypress/.test(sp) ? 0 : 10;
    const score = soft + Math.abs(t.h - 17) * 0.3;
    if (!best || score < best.score) best = { ...t, score };
  }
  return best;
});
report.chopTree = target;
await lookAt(target.x, target.z, 150, 45); await settle(1500); await shot('1-mid-before');
await lookAt(target.x, target.z, 700, 160); await settle(1500); await shot('1-far-before');
// stand at the trunk (south side), facing it
await page.evaluate(t => { const R = window.realmkit; R.setView('walk', [t.x, t.z + t.r + 1.0]); const W = R.ctl.walker; W.x = t.x; W.z = t.z + t.r + 1.0; W.y = window.realm.groundAt(W.x, W.z); W.camYaw = 0.5; W.yaw = 0; }, target);
await settle(2500);
await page.waitForFunction(() => window.realmkit.chop.target, null, { timeout: 20000 }).catch(() => {});
report.inReach = await page.evaluate(() => window.realmkit.chop.target && { id: window.realmkit.chop.target.id, label: window.realmkit.chop.target.label });
await shot('2-chop-prompt');
report.drawnBefore = await page.evaluate(id => window.realmkit.trees.drawnAt(id), target.id);
// swing with the real key (F) until it falls; record frame times through the fall
await page.evaluate(() => { window.__ft = []; let last = performance.now(); const f = t => { window.__ft.push(t - last); last = t; if (window.__ft.length < 4000) requestAnimationFrame(f); }; requestAnimationFrame(f); });
let swings = 0;
for (; swings < 90; swings++) {
  if (phone) await page.click('.rk-chop-b').catch(() => {}); else await page.keyboard.press('KeyF');
  await page.waitForTimeout(760);
  if (await page.evaluate(id => !!window.realmkit.edits.get(id), target.id)) break;
  if (swings === 3) await shot('2-chopping');
}
report.swings = swings + 1;
report.felled = await page.evaluate(id => window.realmkit.edits.get(id), target.id);
// the walker's camera: pull back a little to see it fall
await page.evaluate(() => { const W = window.realmkit.ctl.walker; W.camDist = 16; W.camPitch = -0.15; });
for (const [t, n] of [[700, 'a'], [1500, 'b'], [2600, 'c'], [3800, 'd'], [6000, 'e']]) { await page.waitForTimeout(t - (n === 'a' ? 0 : 0)); await shot('3-fall-' + n); }
const ft = await page.evaluate(() => window.__ft.slice(1).sort((a, b) => a - b));
report.fallFrames = { n: ft.length, median: +ft[ft.length >> 1].toFixed(1), p95: +ft[Math.floor(ft.length * 0.95)].toFixed(1), worst: +ft[ft.length - 1].toFixed(1), over50: ft.filter(v => v > 50).length };
report.fx = await page.evaluate(() => ({ ...window.realmkit.trees.fx.stats }));
report.drawnAfterNear = await page.evaluate(id => window.realmkit.trees.drawnAt(id), target.id);
await lookAt(target.x, target.z, 22, 8); await settle(800); await shot('4-near-after');
await lookAt(target.x, target.z, 150, 45); await settle(1500); await shot('4-mid-after');
report.drawnAfterMid = await page.evaluate(id => window.realmkit.trees.drawnAt(id), target.id);
await lookAt(target.x, target.z, 700, 160); await settle(1500); await shot('4-far-after');
report.drawnAfterFar = await page.evaluate(id => window.realmkit.trees.drawnAt(id), target.id);
// walk away 1.2 km and come back: tiles dropped and planted again, still gone
await page.evaluate(t => window.realmkit.setView('walk', [t.x + 1200, t.z]), target);
await settle(2500);
await page.evaluate(t => window.realmkit.setView('walk', [t.x + 4, t.z + 4]), target);
await settle(2500);
report.drawnAfterReturn = await page.evaluate(id => ({ ...window.realmkit.trees.drawnAt(id), stumps: window.realmkit.trees.stats.stumps }), target.id);
await page.waitForTimeout(1500);     // the edits list saved (1.2 s after the change)

// ---------------------------------------------------------------- 3: reload — still gone, stump still there
report.reloadS = await open(`seed=${SEED}&view=walk&at=${Math.round(target.x + 6)},${Math.round(target.z + 6)}`);
await page.evaluate(t => window.realmkit.setView('walk', [t.x + 6, t.z + 6]), target);
await settle(3000);
report.afterReload = await page.evaluate(id => ({ saved: window.realmkit.edits.size, rec: !!window.realmkit.edits.get(id), drawn: window.realmkit.trees.drawnAt(id), stumps: window.realmkit.trees.stats.stumps }), target.id);
await lookAt(target.x, target.z, 18, 6, 2.2); await settle(800); await shot('5-reload-near');

}
// ---------------------------------------------------------------- 4: vehicles into small and big trees
/** A clear run-up to a tree: the direction with no other trunk within 3 m of the 28 m lane and gentle ground. */
const runUp = (t) => page.evaluate(t => {
  const R = window.realmkit, g = window.realm, near = R.trees.near(t.x, t.z, 45).filter(o => o.id !== t.id && !o.soft);
  let best = null;
  for (let k = 0; k < 24; k++) {
    const a = k / 24 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
    let ok = true;
    for (const o of near) { const rx = o.x - t.x, rz = o.z - t.z, along = rx * dx + rz * dz, side = Math.abs(rx * dz - rz * dx); if (along > -16 && along < 30 && side < 3.0 + o.r) { ok = false; break; } }   // clear on the run-up and beyond the tree
    if (!ok) continue;
    let lo = 1e9, hi = -1e9, wet = false;
    for (let s = -12; s <= 28; s += 4) { const h = g.groundAt(t.x + dx * s, t.z + dz * s); lo = Math.min(lo, h); hi = Math.max(hi, h); if (g.waterAt(t.x + dx * s, t.z + dz * s) != null) wet = true; }
    if (wet) continue;
    if (!best || hi - lo < best.rise) best = { a, dx, dz, rise: hi - lo };
  }
  return best;
}, t);
async function ram(model, pick, label) {
  const BUSH = /bush|shrub|fern|elder|holly|lilac|heather|gorse|rose|berry|boxwood|hydrangea|rhodo|juniper|bamboo/;
  const t = await page.evaluate(([pick, done, bush]) => {
    const R = window.realmkit, W = R.ctl.walker, B = new RegExp(bush);
    const list = R.trees.near(W.x, W.z, pick === 'small' ? 320 : 160).filter(o => !done.includes(o.id) && !window.realmkit.edits.get(o.id));
    const f = pick === 'small' ? (o => o.h < 9 && o.h > 2.5 && !B.test(o.id) && !/dead/.test(o.id)) : (o => !o.soft && o.h > 18 && /oak|beech|maple|walnut/.test(o.id));
    return list.filter(f).sort((a, b) => (b.soft - a.soft) * 1000 + Math.hypot(a.x - W.x, a.z - W.z) - Math.hypot(b.x - W.x, b.z - W.z)).slice(0, 60);
  }, [pick, report.rams.map(r => r.tree?.id), BUSH.source]);
  let tree = null, lane = null;
  for (const c of t) { lane = await runUp(c); if (lane && lane.rise < 2.5) { tree = c; break; } }
  if (!tree) return { label, skipped: 'no clear run-up' };
  // the vehicle 22 m out along the lane facing the tree, a test driver in its seat (the page's own driver input is
  // left alone), steered at the trunk every 50 ms; the camera off to the side, watching the trunk
  const RUN = 22;
  await page.evaluate(async ([tree, lane, model, RUN]) => {
    const R = window.realmkit;
    await R.startDrive(model);
    const D = R.drive;
    if (D.seated) D.session.exit(true);
    let v = D.drive.vehicles.find(x => x.model === model);
    if (!v) v = await D.spawn(model);
    for (const o of D.drive.vehicles) for (const s of o.seats.list) if (s.who === 'bot') D.drive.exit('bot');
    const x = tree.x + lane.dx * RUN, z = tree.z + lane.dz * RUN;
    v.place([x, window.realm.groundAt(x, z) + 0.6, z], Math.atan2(-lane.dx, -lane.dz));
    D.drive.enter(v, 'bot', 0);
    window.__ram = { v, tree };
  }, [tree, lane, model, RUN]);
  // the camera: 24 m to the side of the lane's middle, looking at the trunk
  // the camera beyond the tree, a little to the side and low: the vehicle comes at it down the clear lane
  await page.evaluate(([tree, lane]) => {
    const R = window.realmkit, g = window.realm; R.setView('fly');
    const cx = tree.x - lane.dx * 11 + lane.dz * 3.5, cz = tree.z - lane.dz * 11 - lane.dx * 3.5, cy = g.groundAt(cx, cz) + 2.6;
    const tx = tree.x + lane.dx * 7, tz = tree.z + lane.dz * 7, ty = g.groundAt(tx, tz) + 1.6;
    R.camera.position.set(cx, cy, cz); R.ctl.fly.yaw = Math.atan2(cx - tx, cz - tz); R.ctl.fly.pitch = Math.atan2(ty - cy, Math.hypot(tx - cx, tz - cz));
  }, [tree, lane]);
  await page.waitForTimeout(1500);
  const out = { label, model, tree: { id: tree.id, h: +tree.h.toFixed(1), soft: tree.soft } };
  await page.evaluate(() => {
    const { v, tree } = window.__ram;
    window.__ramT = setInterval(() => {
      const q = v.state.quat, fx = 2 * (q[0] * q[2] + q[3] * q[1]), fz = 1 - 2 * (q[0] * q[0] + q[1] * q[1]);
      const tx = tree.x - v.state.pos[0], tz = tree.z - v.state.pos[2], l = Math.hypot(tx, tz) || 1;
      const cross = (fx * tz - fz * tx) / l, ahead = fx * tx + fz * tz;
      // steer at the trunk until it is reached or passed, then straight on (no hard turn at speed after a snap)
      if (window.__ram.past || ahead < 2.5 || window.realmkit.edits.get(tree.id)) { window.__ram.past = true; v.drive({ throttle: 0.5, steer: 0, brake: 0, handbrake: 0 }); return; }
      v.drive({ throttle: 1, steer: Math.max(-1, Math.min(1, cross * 6)), brake: 0, handbrake: 0 });
    }, 50);
  });
  const sample = () => page.evaluate(id => { const D = window.realmkit.drive, v = window.__ram.v; return { speed: +(v.state.speed * 3.6).toFixed(1), dist: +Math.hypot(window.__ram.tree.x - v.state.pos[0], window.__ram.tree.z - v.state.pos[2]).toFixed(1), felled: !!window.realmkit.edits.get(id), broken: D.drive.stats.broken || 0 }; }, tree.id);
  const film = [];
  const t0 = Date.now();
  for (let k = 0; k < 20; k++) {
    await page.waitForTimeout(380);
    const s = await sample(); film.push({ t: +((Date.now() - t0) / 1000).toFixed(2), ...s });
    if (s.dist < 16 || k > 12) await shot(`6-${label}-${String(k).padStart(2, '0')}`);
  }
  await page.evaluate(() => { clearInterval(window.__ramT); const { v } = window.__ram; v.drive({ throttle: 0, steer: 0, brake: 1, handbrake: 1 }); });
  out.film = film;
  out.felled = film[film.length - 1].felled;
  out.closest = Math.min(...film.map(f => f.dist));
  const hit = film.findIndex(f => f.felled);
  out.speedAtHit = hit > 0 ? film[hit - 1].speed : null; out.speedAfter = hit >= 0 ? film[hit].speed : null;
  out.topSpeed = Math.max(...film.map(f => f.speed));
  out.endSpeed = film[film.length - 1].speed;
  out.hits = await page.evaluate(() => window.realmkit.drive.drive.stats.hits?.slice(-3));
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.realmkit.drive.drive.exit('bot'));
  return out;
}
report.rams = [];
if (process.env.ONLY === 'rams') await page.evaluate(([x, z]) => window.realmkit.setView('walk', [x, z]), site.at);
report.rams.push(await ram('jeep', 'small', 'jeep-small'));
report.rams.push(await ram('jeep', 'big', 'jeep-big'));
report.rams.push(await ram('rover', 'small', 'rover-small'));
report.rams.push(await ram('rover', 'big', 'rover-big'));
report.lag = await page.evaluate(() => window.realmkit.lag.summary?.());
report.errors = errs;
writeFileSync(`${OUT}${tag}-report.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ ready: report.readyS, swings: report.swings, fallFrames: report.fallFrames, fx: report.fx, near: report.drawnAfterNear, mid: report.drawnAfterMid, far: report.drawnAfterFar, back: report.drawnAfterReturn, reload: report.afterReload, rams: report.rams.map(r => ({ label: r.label, tree: r.tree, hits: r.hits, felled: r.felled, closest: r.closest, hitAt: r.speedAtHit, after: r.speedAfter, end: r.endSpeed, skipped: r.skipped })), errors: report.errors }, null, 1));
await browser.close();
