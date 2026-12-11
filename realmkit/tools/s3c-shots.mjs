// Realm Kit S3c — the living ground at the same spots every run, found from the realm's own animals (realm.fauna):
//   herd       a grazing herd on open grassland (on foot, a little way off); forest / flock / perched / water from a low
//              flying camera with a clear line of sight
//   forest     a forest animal under the trees
//   flock      birds flocking in the sky (looking up from low down)
//   perched    birds perched in the crowns (crows / owls / parrots, or a flock landed)
//   water      water birds on a lake or river
//   flee       the herd running from the walker (the walker walked at it)
//   rain       a herd in the rain: walked in under the trees
//   look       the Realm panel's Look tab: the Wildlife switch and its count in the frame numbers
//   node realmkit/tools/s3c-shots.mjs     PHONE=1 SEED=1 ONLY=herd,flee TAG=s3c PERF=1 QUERY=&q=high
// → test-results/realmkit/s3c/<tag>[-phone]-<seed>-<spot>.jpg + …-info.json (what was live, frame times, console errors).
// PERF=1: at the herd spot on foot — the drawing with the wildlife shown vs hidden (same frames, median of 120 each) +
// the page's own wildlife step (running average, worst) = what the wildlife adds to a frame. Takes the machine-wide heavy-job lock.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = process.env.OUT || fileURLToPath(new URL('../../test-results/realmkit/s3c/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const SHOTS = fileURLToPath(new URL('../shots/s3c/', import.meta.url)); mkdirSync(SHOTS, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 1);
const tag = (process.env.TAG || 's3c') + (phone ? '-phone' : '') + '-' + seed;
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 400)); });
const t0 = Date.now();
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + `?seed=${seed}&time=10&day=0&clock=0&wx=clear` + (process.env.QUERY || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
console.log('ready in', ((Date.now() - t0) / 1000).toFixed(1), 's');
await page.evaluate(() => { const p = document.getElementById('panel'); if (!p.hidden) document.getElementById('panel-btn').click(); });

// ---- the spots, from the realm's own animals (day, fair weather)
const spots = await page.evaluate(() => {
  const R = window.realm, F = R.fauna, out = {}, C = F.CELL;
  const lands = R.features.filter(f => f.kind === 'land');
  const GRASS = new Set(['meadow', 'hills', 'savanna', 'tundra', 'shrubland', 'sky_meadow', 'moor']);
  const FOREST = new Set(['temperate_deciduous', 'temperate_mixed', 'boreal_taiga', 'temperate_rainforest', 'tropical_rainforest', 'elder_grove', 'autumn_deciduous', 'frostwood']);
  const pts = []; for (const l of lands) for (let k = 0; k < 49; k++) pts.push([l.x + (k % 7 - 3) * 350, l.z + (Math.floor(k / 7) - 3) * 350]);
  // (gentle ground round it, so the camera is not inside a slope)
  const gentle = s => { let n = 0; for (const [dx, dz] of [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]]) if (F.sample(s.x + dx, s.z + dz).steep < 0.2) n++; return n >= 4; };
  const find = (...fs) => { for (const f of fs) for (const [x, z] of pts) { if (x < 400 || z < 400 || x > R.size - 400 || z > R.size - 400) continue; const s = F.spawnsNear(x, z, 60, { time: 'day' }).find(q => f(q) && gentle(q)); if (s) return s; } return null; };
  const treesBy = s => { const i = Math.floor(s.x / C), j = Math.floor(s.z / C); let n = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) for (const q of F.cell(i + di, j + dj).samples) if (q && !q.wet && q.trees >= 25) n++; return n; };
  out.herd = find(s => s.drawn === 'model' && s.hab === 'open' && s.count >= 3 && s.move === 'herd' && GRASS.has(s.biome) && s.biome !== 'tundra', s => s.drawn === 'model' && s.hab === 'open' && s.count >= 3 && s.move === 'herd' && GRASS.has(s.biome));
  out.forest = find(s => s.drawn === 'model' && s.hab === 'trees' && FOREST.has(s.biome) && treesBy(s) >= 12, s => s.drawn === 'model' && s.hab === 'trees');
  out.flock = find(s => s.drawn === 'bird' && s.water === null && s.kind === 'goose' && s.count >= 5, s => s.drawn === 'bird' && s.water === null && ['crow', 'gull'].includes(s.kind) && s.count >= 6 && ['circle', 'murmuration', 'v-formation'].includes(s.move), s => s.drawn === 'bird' && s.water === null && s.kind === 'songbird' && s.count >= 14);
  out.perched = find(s => s.drawn === 'bird' && ['crow', 'parrot', 'owl'].includes(s.kind) && GRASS.has(s.biome) && treesBy(s) >= 3, s => s.drawn === 'bird' && ['crow', 'parrot', 'owl'].includes(s.kind) && s.hab === 'trees' && treesBy(s) >= 12, s => s.drawn === 'bird' && ['crow', 'parrot'].includes(s.kind));
  out.water = find(s => s.drawn === 'bird' && s.hab === 'water' && s.kind === 'duck' && s.count >= 3, s => s.drawn === 'bird' && s.hab === 'water' && s.kind === 'goose' && s.count >= 3, s => s.drawn === 'bird' && s.kind === 'heron', s => s.drawn === 'bird' && s.hab === 'water' && s.count >= 3);
  out.flee = find(s => s.drawn === 'model' && s.hab === 'open' && s.count >= 3 && s.move === 'herd' && s.temper === 'skittish') || out.herd;
  out.rain = find(s => s.drawn === 'model' && s.hab === 'open' && s.count >= 3 && s.move === 'herd' && treesBy(s) >= 8, s => s.drawn === 'model' && s.count >= 2 && s.move === 'herd' && treesBy(s) >= 3) || out.herd;
  return out;
});
console.log('spots', Object.entries(spots).map(([k, s]) => s ? `${k}: ${s.kind} ×${s.count} (${s.biome}, ${s.hab}) at ${Math.round(s.x)},${Math.round(s.z)}` : `${k}: none`).join(' · '));

const info = { seed, phone, spots: {}, perf: null, errors: errs };
const settle = async (ms = 1500) => {
  for (let k = 0; k < 40; k++) { if (await page.evaluate(() => window.realmkit.settled && !window.realmkit.wildlife.stats.loading && !window.realmkit.wildlife.stats.cellsPending)) break; await page.waitForTimeout(400); }
  await page.waitForTimeout(ms);
};
/** The live group of this spot's kind nearest to it: { at: [x, y, z], … } */
const groupOf = s => page.evaluate(s => window.realmkit.wildlife.live().filter(e => e.kind === s.kind && e.at).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0] || null, s);
/** A low flying camera `back` m from (x, y, z), from the side with the clearest line of sight, looking at it. */
const flyAt = (t, back, lift) => page.evaluate(([t, back, lift]) => {
  const K = window.realmkit, R = K.realm;
  let best = null;
  for (let k = 0; k < 16; k++) {
    const a = k * Math.PI / 8, cx = t[0] + Math.cos(a) * back, cz = t[2] + Math.sin(a) * back;
    let need = t[1] + lift;
    for (let f = 0.15; f <= 1.001; f += 0.085) { const gx = t[0] + (cx - t[0]) * f, gz = t[2] + (cz - t[2]) * f; need = Math.max(need, R.groundAt(gx, gz) + 2.5 + (lift * 0.2) * f); }
    if (!best || need < best.need) best = { need, cx, cz };
  }
  if (!K.ctl.mode || K.ctl.mode !== 'fly') K.setView('fly');
  K.camera.position.set(best.cx, best.need, best.cz);
  K.ctl.fly.yaw = Math.atan2(-(t[0] - best.cx), -(t[2] - best.cz));
  K.ctl.fly.pitch = Math.atan2(t[1] - best.need, back);
  return best;
}, [t, back, lift]);
const FLY = { forest: [20, 4], flock: [40, 3], perched: [24, 3], water: [24, 9] };
for (const [k, s] of Object.entries(spots)) {
  if (!s || (only && !only.includes(k))) continue;
  await page.evaluate(k => { const K = window.realmkit; K.weather.setMode(k === 'rain' ? 'rain' : 'clear'); K.weather.setTime(k === 'rain' ? 13 : 10); }, k);
  if (FLY[k]) {
    const [back, lift] = FLY[k];
    await flyAt([s.x, s.y + (k === 'flock' ? 8 : 1), s.z], back, lift);
    await settle(2500);
    let g = await groupOf(s);
    // (perched: wait for a bird to sit up on a crown)
    for (let w = 0; k === 'perched' && g && !g.perch && w < 40; w++) { await page.waitForTimeout(500); g = await groupOf(s); }
    if (g) {
      // birds aloft: look at the middle of the flock; perched / swimming / walking: at the group, from a little closer
      const t = k === 'perched' && g.perch ? [g.perch[0], g.perch[1] + 0.2, g.perch[2]] : k === 'flock' && g.flying ? g.flying : g.at, h = k === 'flock' || k === 'perched' ? 0 : 0.8;
      await flyAt([t[0], t[1] + h, t[2]], k === 'flock' ? (s.kind === 'songbird' ? 7 : 14) : k === 'perched' && g.perch ? 7 : k === 'water' ? 16 : back * 0.8, k === 'perched' ? 2.5 : k === 'flock' ? -2 : k === 'water' ? 4 : lift);
      await page.waitForTimeout(900);
    }
  } else {
    // on foot, `back` m off, facing it
    const back = { herd: 34, flee: 30, rain: 34 }[k];
    await page.evaluate(([s, back]) => {
      const K = window.realmkit;
      let at = null;
      for (let a = 0; a < 16 && !at; a++) { const ang = 3.93 + a * 0.39, x = s.x + Math.cos(ang) * back, z = s.z + Math.sin(ang) * back; if (K.realm.waterAt(x, z) == null) at = [x, z]; }
      at ||= [s.x - back, s.z];
      K.setView('walk', at);
      const W = K.ctl.walker; W.yaw = W.camYaw = Math.atan2(-(s.x - at[0]), -(s.z - at[1])); W.camPitch = -0.12; W.camDist = 9;
    }, [s, back]);
    await settle(k === 'rain' ? 4000 : 2500);
    if (k === 'rain') {
      // the rain sends the herd in under the trees: wait for it to get there, then look at it from where the walker is
      for (let w = 0; w < 70; w++) { const g = await groupOf(s); if (Array.isArray(g?.shelter) && g.state === 'graze') break; await page.waitForTimeout(1000); }
      const g = await groupOf(s); if (g) { await flyAt([g.at[0], g.at[1] + 0.8, g.at[2]], 11, 2.5); await page.waitForTimeout(1200); }
    }
    if (k === 'flee') {
      // walk straight at it: the herd runs together
      await page.evaluate(s => { const K = window.realmkit, W = K.ctl.walker, g = K.wildlife.live().find(e => e.kind === s.kind && e.type === 'herd'); const tx = g ? g.at[0] : s.x, tz = g ? g.at[2] : s.z, d = Math.hypot(tx - W.x, tz - W.z); const nx = tx - (tx - W.x) / d * 10, nz = tz - (tz - W.z) / d * 10; K.setView('walk', [nx, nz]); W.yaw = W.camYaw = Math.atan2(-(tx - nx), -(tz - nz)); W.camPitch = -0.1; W.camDist = 9; }, s);
      await page.waitForTimeout(1400);
    } else if (k !== 'rain') {
      // (the herd from a low camera off to its side: on foot the traveller and the bushes stood in front of it)
      const g = await groupOf(s);
      if (g) await flyAt([g.at[0], g.at[1] + 0.6, g.at[2]], 12, 4);
      await page.waitForTimeout(900);
    }
  }
  const st = await page.evaluate(() => ({ stats: { ...window.realmkit.wildlife.stats, spawnLog: undefined, slow: undefined }, live: window.realmkit.wildlife.live().map(({ members, ...e }) => e), wx: window.realmkit.weather.describe() }));
  const g = await groupOf(s);
  info.spots[k] = { spot: s, group: g, ...st };
  const file = `${tag}-${k}.jpg`;
  await page.screenshot({ path: OUT + file, type: 'jpeg', quality: 85 });
  copyFileSync(OUT + file, SHOTS + file);
  console.log(k, '·', st.stats.animals, 'animals,', st.stats.herds, 'herds,', st.stats.flocks, 'flocks,', st.stats.critters, 'small; fleeing', st.stats.fleeing, '· sheltering', st.stats.sheltering, '·', g ? `${g.kind} ${g.state || g.style || ''}${g.aloft != null ? ' aloft ' + g.aloft + '/' + g.count + ' swimming ' + g.swimming : ''}${g.shelter ? ' shelter ' + JSON.stringify(g.shelter) : ''}` : 'not live', '·', st.wx);
}

// ---- the Look tab: the Wildlife switch and the count in the frame numbers (at the herd)
if (spots.herd && (!only || only.includes('look'))) {
  await page.evaluate(s => { const K = window.realmkit; K.weather.setMode('clear'); K.weather.setTime(10); K.setView('walk', [s.x - 30, s.z - 10]); }, spots.herd);
  await settle(2500);
  await page.evaluate(() => { document.getElementById('panel-btn').click(); document.querySelector('[data-tab="look"]').click(); });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { const b = document.querySelector('[data-fauna]'); b.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(600);
  const line = await page.evaluate(() => [...document.querySelectorAll('#perf dt')].find(d => d.textContent === 'Wildlife')?.nextElementSibling?.textContent || null);
  info.spots.look = { line };
  const file = `${tag}-look.jpg`; await page.screenshot({ path: OUT + file, type: 'jpeg', quality: 85 }); copyFileSync(OUT + file, SHOTS + file);
  console.log('look · Wildlife line:', line);
  await page.evaluate(() => document.getElementById('panel-btn').click());
}

// ---- frame cost with the wildlife on / off (same spot, same page)
if (process.env.PERF && spots.herd) {
  info.perf = {};
  await page.evaluate(s => { const K = window.realmkit; K.weather.setMode('clear'); K.weather.setTime(10); K.setView('walk', [s.x - 30, s.z - 10]); const W = K.ctl.walker; W.yaw = W.camYaw = Math.atan2(-30, -10); }, spots.herd);
  await settle(3000);
  // the page runs as usual (the wildlife moving every frame); between frames, the same scene is drawn with the wildlife
  // shown and hidden, alternately (so both see the same ground, trees, light): the drawing's own cost. The step (crowd,
  // gaits, flocks, the planner) is the page's own measurement of it (its running average and its worst).
  for (const round of [1, 2]) {
    const r = await page.evaluate(async () => {
      const K = window.realmkit, L = K.wildlife, gl = K.renderer.getContext(), px = new Uint8Array(4), on = [], off = [];
      if (!L.on) L.setOn(true);
      for (let i = 0; i < 240; i++) await new Promise(r => requestAnimationFrame(r));
      L.stats.worstMs = 0;
      for (let i = 0; i < 240; i++) await new Promise(r => requestAnimationFrame(r));
      const step = L.stepMedian();      // (plain frames: the page as it runs)
      const draw = () => { const t = performance.now(); K.shadows.update(K.camera); K.renderer.render(K.scene, K.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
      for (let i = 0; i < 120; i++) {
        await new Promise(r => requestAnimationFrame(r));
        if (i % 2) { L.group.visible = false; off.push(draw()); L.group.visible = true; on.push(draw()); }
        else { on.push(draw()); L.group.visible = false; off.push(draw()); L.group.visible = true; }
      }
      on.sort((a, b) => a - b); off.sort((a, b) => a - b);
      const m = a => +a[a.length >> 1].toFixed(2);
      return { animals: L.stats.animals, groups: L.stats.groups, large: L.stats.large, drawOnMs: m(on), drawOffMs: m(off), drawP90On: +on[Math.floor(on.length * 0.9)].toFixed(2), drawP90Off: +off[Math.floor(off.length * 0.9)].toFixed(2), parts: { crowd: +L.stats.msCrowd.toFixed(3), herds: +L.stats.msHerds.toFixed(3), flocksAndSmall: +L.stats.msSims.toFixed(3), plan: +L.stats.msPlan.toFixed(3) }, kinds: L.live().map(e => e.kind + ":" + e.count).join(" "), stepMedianMs: step.median, stepP90Ms: step.p90, stepWorstMs: step.worst, frameDeltaMs: +(m(on) - m(off) + step.median).toFixed(2) };
    });
    info.perf['round' + round] = r;
    console.log('perf', JSON.stringify(r));
  }
  await page.evaluate(() => window.realmkit.wildlife.setOn(true));
  info.lag = await page.evaluate(() => { const S = window.realmkit.lag.summary(); return { stalls: S.stalls, frameMs: S.frameMs }; });
  console.log('lag', JSON.stringify(info.lag));
}
writeFileSync(`${OUT}${tag}-info.json`, JSON.stringify(info, null, 1));
console.log('errors', errs.length); for (const e of errs) console.log('  ', e);
await browser.close();
