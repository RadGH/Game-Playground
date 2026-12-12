// Realm Kit — lag report #319 (owner, RTX 3090 Ti, 2560 × 1186 at device pixel ratio 1.5, Medium, seed 47, 64 km realm,
// walking near [36767, 8263] and [24007, 23059]): the same two-minute run every time, the page's own lag recorder read
// at the end, plus what each part of the world costs.
//
//   node realmkit/tools/r319-perf.mjs [run] [breakdown] [shots]      (default: all three)   TAG=before|after
//     run        a fixed ~2 minute tour, uncapped (?fps=0, no vsync): walk at A while turning, fly low over A, climb, the
//                map view and back to walk at B (a view switch far away), walk B, every vehicle spawned (Jolt + models
//                load on the first), fly over B. Frame times from the lag recorder (median, p95, p99, worst, stalls of
//                100 ms+ with their notes), triangles + draw calls per frame (every pass: screen, shadows, clouds)
//     breakdown  at four fixed views (walk A, walk B, fly B 300 m, fly A 2 km): the whole frame (GPU time by timer
//                query, CPU time to submit it, draw calls, triangles) and what each system adds — the frame with it
//                hidden subtracted from the frame with it (ground, still water, rivers, trees near / far, grass and
//                rocks, towns, wildlife, traveller, clouds, sky, shadows)
//     shots      the four views as pictures: realmkit/shots/r319/<tag>-<view>.jpg
//   → realmkit/shots/r319/<tag>-perf.json (every number) and a short table on the console.
// Viewport 1707 × 791 at device scale 1.5 = a 2560 × 1186 canvas, as in the report. The realm is kept between runs in a
// browser profile (PROFILE=dir, default: the system temp folder) so only the first run makes it (~1 min).
// Takes the machine-wide heavy-job lock (Playwright is hooked by tools/browser-guard.cjs): never run two at once.
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../shots/r319/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const TAG = process.env.TAG || 'after';
const modes = process.argv.slice(2).filter(a => !a.startsWith('?'));
const want = m => !modes.length || modes.includes(m);
const extra = process.argv.find(a => a.startsWith('?'))?.slice(1) || '';
const A = [36767, 8263], B = [24007, 23059];
const BASE = (process.env.BASE || 'http://localhost:8401/realmkit/') + `?seed=47&size=65536&q=medium&fps=0&time=10.5&day=0&clock=0&wx=clear&edits=0${extra ? '&' + extra : ''}`;
const ctx = await chromium.launchPersistentContext(process.env.PROFILE || join(tmpdir(), 'realmkit-perf-profile'), {
  viewport: { width: 1707, height: 791 }, deviceScaleFactor: 1.5,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
});
const page = ctx.pages()[0] || await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
const ev = (f, a) => page.evaluate(f, a);
const wait = ms => page.waitForTimeout(ms);
const out = { tag: TAG, at: new Date().toISOString(), url: BASE, errors: errs };

async function open(at, view) {
  const t0 = Date.now();
  await page.goto(BASE + `&at=${at.join(',')}&view=${view}`);
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 900000 });
  await ev(() => { const p = document.getElementById('panel'); if (p && !p.hidden) document.getElementById('panel-btn').click(); });
  return (Date.now() - t0) / 1000;
}
async function settle(ms = 2500) {
  await wait(800);
  for (let k = 0; k < 120; k++) { if (await ev(() => window.realmkit.settled)) break; await wait(500); }
  await wait(ms);
}
const VIEWS = { 'walk-A': [A, 'walk'], 'walk-B': [B, 'walk'], 'fly-B-300m': [B, 'fly', 300], 'fly-A-2km': [A, 'fly', 2000] };
async function goView(name) {
  const [[x, z], mode, alt] = VIEWS[name];
  await ev(([x, z, mode, alt]) => {
    const K = window.realmkit; K.setView(mode, [x, z]);
    if (mode === 'fly') { K.camera.position.set(x, Math.max(0, K.realm.heightAt(x, z, 16)) + alt, z); K.ctl.fly.yaw = 0.6; K.ctl.fly.pitch = alt > 1000 ? -0.3 : -0.15; }
    else { K.ctl.walker.camYaw = 0.6; K.ctl.walker.yaw = 0.6; K.ctl.walker.camPitch = -0.12; K.ctl.walker.camDist = 7.5; }
  }, [x, z, mode, alt]);
  await settle();
}

// ------------------------------------------------------------------------------------------------ the two-minute run
if (want('run')) {
  out.loadS = await open(A, 'walk');
  await settle(3000);
  // every frame's triangles and draw calls over every pass (the clouds draw their own picture inside the frame, which
  // resets three's counters: so the counters are kept running and read + reset once a frame, after the page's frame)
  await ev(() => {
    const R = window.realmkit.renderer; R.info.autoReset = false; R.info.reset();
    const tris = [], calls = []; window.__r319 = { tris, calls, on: true };
    const loop = () => { if (!window.__r319.on) return; tris.push(R.info.render.triangles); calls.push(R.info.render.calls); R.info.reset(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  });
  const mark = await ev(() => ({ frames: window.realmkit.lag.frames().length, stalls: window.realmkit.lag.stalls().length, t: performance.now() }));
  const steps = [];
  const step = async what => steps.push([what, await ev(() => +((performance.now() - window.realmkit.lag.t0) / 1000).toFixed(1))]);
  const turnFor = async (ms, key, rate) => {          // hold a key while the view turns slowly
    if (key) await page.keyboard.down(key);
    for (let t = 0; t < ms; t += 250) { await ev(r => { const K = window.realmkit; if (K.ctl.mode === 'walk') K.ctl.walker.camYaw += r; else K.ctl.fly.yaw += r; }, rate); await wait(250); }
    if (key) await page.keyboard.up(key);
  };
  await step('walk A'); await turnFor(20000, 'w', 0.02);
  await step('fly A low'); await ev(([x, z]) => { const K = window.realmkit; K.setView('fly'); K.camera.position.set(x, Math.max(0, K.realm.heightAt(x, z, 16)) + 120, z); K.ctl.fly.pitch = -0.12; }, A);
  await turnFor(14000, 'w', 0.012);
  await step('climb'); await turnFor(3000, 'e', 0); await turnFor(6000, 'w', 0.01);
  await step('map'); await ev(() => window.realmkit.setView('top')); await wait(2500);
  await step('walk B (switch)'); await ev(B => window.realmkit.setView('walk', B), B);
  await turnFor(20000, 'w', -0.02);
  await step('vehicles');
  const spawnT = [];
  for (const v of ['jeep', 'bicycle', 'motorbike', 'boxtruck', 'rover']) {
    const t0 = Date.now();
    await ev(v => window.realmkit.drive ? window.realmkit.drive.spawn(v) : window.realmkit.startDrive(v), v);
    spawnT.push([v, Date.now() - t0]); await wait(2500);
  }
  out.spawnMs = spawnT;
  await step('fly B'); await ev(([x, z]) => { const K = window.realmkit; if (K.drive?.seated) K.drive.session.exit(true); K.setView('fly'); K.camera.position.set(x, Math.max(0, K.realm.heightAt(x, z, 16)) + 300, z); K.ctl.fly.pitch = -0.15; }, B);
  await turnFor(18000, 'w', 0.012);
  await step('end');
  const r = await ev(m => {
    const K = window.realmkit, L = K.lag; window.__r319.on = false; K.renderer.info.autoReset = true;
    const f = L.frames().slice(m.frames).filter(x => x > 0).sort((a, b) => a - b);
    const q = p => f[Math.min(f.length - 1, Math.floor(f.length * p))];
    const st = L.stalls().slice(m.stalls).filter(s => !s.gap);
    const { tris, calls } = window.__r319;
    const med = a => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
    const mx = a => a.reduce((x, y) => Math.max(x, y), 0);
    return {
      frames: f.length, seconds: Math.round((performance.now() - m.t) / 1000), median: q(0.5), p95: q(0.95), p99: q(0.99), worst: f[f.length - 1],
      over50: f.filter(x => x >= 50).length, over100: f.filter(x => x >= 100).length,
      tris: { median: med(tris), max: mx(tris) }, calls: { median: med(calls), max: mx(calls) },
      worstStalls: st.sort((a, b) => b.ms - a.ms).slice(0, 14).map(s => ({ at: s.at, ms: s.ms, update: s.update, render: s.render, outside: s.outside, programs: s.programs, notes: s.notes.slice(0, 6) })),
      held: K.warm,
    };
  }, mark);
  r.steps = steps;
  out.run = r;
  console.log(`run: ${r.frames} frames in ${r.seconds} s — median ${r.median} ms, p95 ${r.p95}, p99 ${r.p99}, worst ${r.worst}; frames ≥ 50 ms ${r.over50}, ≥ 100 ms ${r.over100}; triangles ${(r.tris.median / 1e6).toFixed(2)} M (max ${(r.tris.max / 1e6).toFixed(2)}), draw calls ${r.calls.median} (max ${r.calls.max})`);
  console.log('  vehicle spawns (ms, incl. the first one loading Jolt):', JSON.stringify(spawnT));
  for (const s of r.worstStalls) console.log(`  at ${s.at} s (${steps.filter(q => q[1] <= s.at).pop()?.[0] || 'start'})  ${s.ms} ms  upd ${s.update} rend ${s.render} out ${s.outside} progs ${s.programs}  ${JSON.stringify(s.notes)}`);
}

// ------------------------------------------------------------------------------------------------ per-system breakdown
if (want('breakdown') || want('shots')) {
  if (!out.loadS) out.loadS = await open(A, 'walk');
  out.views = {};
  for (const name of Object.keys(VIEWS)) {
    await goView(name);
    if (want('shots')) { await page.screenshot({ path: `${OUT}${TAG}-${name}.jpg`, type: 'jpeg', quality: 86 }); console.log('shot', name); }
    if (!want('breakdown')) continue;
    const r = await ev(async () => {
      const K = window.realmkit, R = K.renderer, gl = R.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      const raf = () => new Promise(r => requestAnimationFrame(r));
      const meas = async () => {
        const g = [], c = [];
        for (let i = 0; i < 15; i++) {
          const q = ext && gl.createQuery(); const t0 = performance.now();
          if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
          K.shadows.update(K.camera); R.render(K.scene, K.camera);
          if (q) gl.endQuery(ext.TIME_ELAPSED_EXT);
          c.push(performance.now() - t0); await raf();
          if (q) { for (let k = 0; k < 30 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); k++) await raf(); if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) g.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
        }
        g.sort((a, b) => a - b); c.sort((a, b) => a - b);
        return { gpu: g.length ? g[g.length >> 1] : NaN, cpu: c[c.length >> 1] };
      };
      const cnt = () => { R.info.autoReset = false; R.info.reset(); K.shadows.update(K.camera); R.render(K.scene, K.camera); const o = { calls: R.info.render.calls, tris: R.info.render.triangles }; R.info.autoReset = true; return o; };
      const f2 = n => Math.round(n * 100) / 100;
      const all0 = cnt(), m0 = await meas();
      const res = { frame: { calls: all0.calls, ktris: Math.round(all0.tris / 1000), gpu: f2(m0.gpu), cpu: f2(m0.cpu) }, parts: {} };
      const toggle = async (k, objs) => {
        if (!objs.length) return;
        const b = await meas(), c0 = cnt(); const v = objs.map(o => o.visible); objs.forEach(o => { o.visible = false; });
        const c = cnt(), m = await meas(); objs.forEach((o, i) => { o.visible = v[i]; });
        res.parts[k] = { calls: c0.calls - c.calls, ktris: Math.round((c0.tris - c.tris) / 1000), gpu: f2(b.gpu - m.gpu), cpu: f2(b.cpu - m.cpu) };
      };
      const kid = n => K.scene.children.filter(c => c.name === n);
      const tg = K.scene.getObjectByName('trees'), dg = K.scene.getObjectByName('ground detail');
      await toggle('ground', kid('ground'));
      await toggle('still water', kid('still water'));
      await toggle('rivers + falls', kid('water'));
      await toggle('trees near', tg ? tg.children.filter(m => m.isInstancedMesh) : []);
      await toggle('trees far', tg ? tg.children.filter(m => !m.isInstancedMesh) : []);
      await toggle('grass', dg ? dg.children.filter(m => m.name === 'realm ground cover') : []);
      await toggle('rocks + props', dg ? dg.children.filter(m => m.name !== 'realm ground cover') : []);
      await toggle('towns', kid('towns'));
      await toggle('wildlife', kid('wildlife'));
      await toggle('traveller', kid('planetkit-hero'));
      await toggle('clouds', kid('clouds'));
      await toggle('sky', kid('sky'));
      // the shadows: both maps off (the ground then reads none)
      { const lights = []; K.scene.traverse(o => { if (o.isLight && o.castShadow) lights.push(o); });
        const b = await meas(), c0 = cnt(); R.shadowMap.enabled = false; lights.forEach(l => { l.castShadow = false; });
        const c = cnt(), m = await meas(); R.shadowMap.enabled = true; lights.forEach(l => { l.castShadow = true; });
        res.parts.shadows = { calls: c0.calls - c.calls, ktris: Math.round((c0.tris - c.tris) / 1000), gpu: f2(b.gpu - m.gpu), cpu: f2(b.cpu - m.cpu) }; }
      let meshes = 0; K.scene.traverse(o => { if (o.isMesh) meshes++; });
      res.meshes = meshes; res.trees = { near: K.trees.stats.near, far: K.trees.stats.far }; res.groundPieces = K.ground.stats.drawn;
      return res;
    });
    out.views[name] = r;
    console.log(`${name}: frame GPU ${r.frame.gpu} ms, CPU submit ${r.frame.cpu} ms, ${r.frame.calls} draws, ${r.frame.ktris} k triangles, ${r.meshes} meshes, ground pieces ${r.groundPieces}, trees ${r.trees.near} near / ${r.trees.far} far`);
    for (const [k, v] of Object.entries(r.parts)) console.log(`   ${k.padEnd(14)} ${String(v.calls).padStart(4)} draws ${String(v.ktris).padStart(5)} k tris  GPU ${String(v.gpu).padStart(5)} ms  CPU ${String(v.cpu).padStart(5)} ms`);
  }
}
// (merged into the tag's file: a run alone keeps the breakdown of an earlier call, and the other way round)
const file = `${OUT}${TAG}-perf.json`, prev = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
writeFileSync(file, JSON.stringify({ ...prev, ...out }, null, 1));
console.log('errors', errs.length); for (const e of errs.slice(0, 8)) console.log('  ', e);
await ctx.close();
