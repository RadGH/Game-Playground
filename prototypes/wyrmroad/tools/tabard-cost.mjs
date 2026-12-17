// R2.7 — what the characters cost on a phone-sized page (the measure behind docs and the R3 checklist numbers):
//   node prototypes/wyrmroad/tools/tabard-cost.mjs [--base http://localhost:8401] [--q low] [--foes 16] [--crowd 12]
//        [--cpu 4] [--secs 8] [--label after] [--dir r3-r4] [--loose] [--profile] [--legacy-hd]
// The render demo (tests/render-demo.html) at 390×844, Graphics Low, Chrome's CPU slowed 4× (CDP — the Dungeon Kit F3
// emulation; the desktop GPU stays): 4 Tabard heroes + 16 fal enemies in the first Thornwood fight + a story crowd of
// 12 Tabard people (Tamsin and the Herald, the two story looks — repeated outfits that should share textures). The fight
// is held still (pause=1: the bodies keep animating, nothing moves on), every body is built first, then each frame's time
// is recorded for --secs seconds. Prints frame median / 90th percentile, draw calls, triangles, textures, geometries,
// JS heap, Tabard's shared-texture count; --label writes tests/shots/<--dir, r3-r2>/cost-<label>.json.
// R4: exactly --foes foes (the chapter's own are cleared, demo exact=1) unless --loose (R2's way: the extras on top of
// the chapter's first fight); --kinds a,b,c the foes' kinds (R4: a squad's mix); --live lets the fight run (bots, the
// beat, hits, damage numbers) instead of holding it still; --profile adds the top functions by self time over the measured frames (CDP profiler).
// R6: --ch <chapter> (default thornwood) measures another street; the result also counts the scene's visible objects and how
// many recompute their matrix every frame (objects, autoObjects).
// --legacy-hd: for measuring the code from before R2 (stable, 8400): asks for its high-detail models (models=hd) and
// gives the crowd its old-style look. Takes the machine-wide heavy lock through the Playwright hook (browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), Q = flag('--q', 'low'), FOES = +flag('--foes', 16), CROWD = +flag('--crowd', 12);
const CPU = +flag('--cpu', 4), SECS = +flag('--secs', 8), LABEL = flag('--label', null), OLD = args.includes('--legacy-hd');
const CH = flag('--ch', 'thornwood'), DIR = flag('--dir', 'r3-r2'), EXACT = !args.includes('--loose'), PROFILE = args.includes('--profile'), KINDS = flag('--kinds', null), LIVE = args.includes('--live');

const browser = await chromium.launch({ args: ['--enable-precise-memory-info'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const url = `${BASE}/prototypes/wyrmroad/tests/render-demo.html?ch=${CH}&n=4&skip=8&foes=${FOES}&q=${Q}${LIVE ? '&tough=1' : '&pause=1'}${EXACT ? '&exact=1' : ''}${KINDS ? '&kinds=' + KINDS : ''}${OLD ? '&models=hd' : ''}`;
const t0 = Date.now();
await page.goto(url);
await page.waitForFunction(() => window.demo?.ready, null, { timeout: 240000 });
// the story crowd: 12 Tabard people standing behind the fight (two looks, six each)
await page.evaluate(([n, old]) => {
  const { G, data } = window.demo;
  for (let i = 0; i < n; i++) {
    const speaker = i % 2 ? 'herald' : 'tamsin';
    const x = G.camX - 6 + (i % 6) * 2.2, z = -2.6 + Math.floor(i / 6) * 0.9;
    G.foes.push({ id: 9000 + i, side: 'npc', speaker, ...(old ? { lookDirect: data.story.speakers[speaker].look } : {}), kind: null, team: 0, state: 'idle', anim: 'idle', x, y: 0, z, px: x, py: 0, pz: z, dir: 1, hp: 1, max: 1, invT: 0, freezeT: 0, burnT: 0, height: 1.75 });
  }
}, [CROWD, OLD]);
// every body built (no stand-in capsules), then a moment for shaders and textures to settle
await page.waitForFunction(() => { const a = [...window.demo.view.actors.actors.values()]; return a.length > 0 && a.every(x => x.body && x.body.kind !== 'stand'); }, null, { timeout: 300000 });
const buildSecs = (Date.now() - t0) / 1000;
// Tabard far models (Low, P2) are made one a frame after the bodies settle: wait until none is still being made
await page.waitForFunction(() => [...window.demo.view.actors.actors.values()].every(a => { const t = a.body?.tabard; return !t?.lod || ['far', 'near'].includes(t.lodLevel); }), null, { timeout: 120000 }).catch(() => {});
await page.waitForTimeout(3000);
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
await page.waitForTimeout(1500);
if (PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
const res = await page.evaluate(secs => new Promise(done => {
  const times = []; let last = performance.now(); const end = last + secs * 1000;
  function f(now) { times.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else finish(); }
  function finish() {
    const s = [...times].sort((a, b) => a - b), q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))];
    const st = window.demo.view.stats(), A = [...window.demo.view.actors.actors.values()];
    const kinds = {}; for (const a of A) kinds[a.body?.kind || 'none'] = (kinds[a.body?.kind || 'none'] || 0) + 1;
    let objects = 0, autoObjects = 0; window.demo.view.scene.traverseVisible(o => { objects++; if (o.matrixAutoUpdate) autoObjects++; });
    done({ objects, autoObjects, frames: times.length, median: q(0.5), p90: q(0.9), worst: s.at(-1), calls: st.calls, triangles: st.triangles, textures: st.textures, geometries: st.geometries, programs: st.programs,
      sync: st.timing.actors, world: st.timing.world, render: st.timing.render, cpuMs: window.demo.stamp?.cpuMs ?? null, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, bodies: kinds });
  }
  requestAnimationFrame(f);
}), SECS);
let top = null;
if (PROFILE) {
  const { profile } = await cdp.send('Profiler.stop');
  const self = new Map(), dt = profile.timeDeltas || [], total = dt.reduce((a, b) => a + b, 0) || 1, byId = new Map(profile.nodes.map(n => [n.id, n]));
  profile.samples.forEach((id, i) => { const n = byId.get(id), cf = n.callFrame, k = `${cf.functionName || '(anon)'} ${(cf.url || '').split('/').slice(-2).join('/')}:${cf.lineNumber + 1}`; self.set(k, (self.get(k) || 0) + (dt[i] || 0)); });
  top = [...self].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => `${(v / total * 100).toFixed(1).padStart(5)}%  ${k}`);
}
let shared = null;
try { shared = await page.evaluate(async () => (await import('/avatar-3d/tabard/js/tabard.js')).sharedTextureStats()); } catch { /* old code: same module, still works */ }
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
const out = { url, quality: Q, cpuSlowdown: CPU, viewport: '390x844', foes: FOES, crowd: CROWD, buildSecs, ...res, sharedTextures: shared, ...(top ? { profile: top } : {}), errors: errors.slice(0, 10) };
console.log(JSON.stringify(out, null, 1));
if (LABEL) {
  const dir = fileURLToPath(new URL(`../tests/shots/${DIR}/`, import.meta.url)); mkdirSync(dir, { recursive: true });
  writeFileSync(dir + `cost-${LABEL}.json`, JSON.stringify(out, null, 1));
  await page.screenshot({ path: dir + `cost-${LABEL}.png` });
}
await browser.close();
