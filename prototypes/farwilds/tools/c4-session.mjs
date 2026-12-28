// Far Wilds C4 — the long-session check. A scripted ~20-minute-equivalent session on a phone-sized page (390 × 844,
// shadows Low): 10 dungeons in and out (a fight inside each), fights in the wilds (spells, kills, corpses, loot, marks,
// debris), travel out through the rings and back, town visits — with the counts that should stay flat (renderer.info
// geometries / textures / programs, scene objects, lights, JS heap after a garbage collection, DOM nodes, listeners)
// and the wilds frame (CPU 4× slower) at the same spot at the start, half way and the end.
//   node prototypes/farwilds/tools/c4-session.mjs [--dungeons 10] [--census] [--profile] [--skip dungeons,fights,travel,towns] [--base http://localhost:8400] [--out shots/c4/session-<tag>.json] [--tag before|after]
// --census: every geometry / texture made is stamped with where it was made; the report lists what grew (slower; the
//           heap numbers then include the census itself).
// Takes the heavy-job lock (Playwright is hooked). Pass = end frame within 10 % (+1 ms) of the start, counts flat.
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const skip = new Set(String(arg('--skip', '')).split(',').filter(Boolean));   // dungeons, fights, travel, towns
const BASE = arg('--base', 'http://localhost:8401');   // --base http://localhost:8400: the stable (live) build, for a before
const N = Number(arg('--dungeons', 10)), census = process.argv.includes('--census'), profile = process.argv.includes('--profile'), tag = arg('--tag', 'now');
const HERE = dirname(fileURLToPath(import.meta.url));
const out = resolve(HERE, '..', arg('--out', `shots/c4/session-${tag}.json`));
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message); });
await page.route(/\/api\//, r => r.fulfill({ status: 401, body: '{}' }));
await page.goto(`${BASE}/prototypes/farwilds/`);
await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('farwilds') || k.startsWith('rgs.board') || k.startsWith('lb.')) localStorage.removeItem(k); });
// (census: every listener added is counted by where it was added, minus the ones taken off; DOM nodes by class)
if (census) await page.addInitScript(() => {
  const L = window.__listeners = new Map(), key = new WeakMap();
  const where = () => new Error().stack.split('\n').slice(3, 6).map(x => x.trim().replace(/^at /, '').replace(/https?:\/\/[^/]+\//g, '')).join(' < ');
  const add = EventTarget.prototype.addEventListener, rem = EventTarget.prototype.removeEventListener;
  EventTarget.prototype.addEventListener = function (t, f, o) { if (f) { const w = where(); let m = key.get(this); if (!m) key.set(this, m = new Map()); const k = t + '|' + (typeof f === 'function' ? f.toString().length : 'o'); if (!m.has(k)) { m.set(k, w); L.set(w, (L.get(w) || 0) + 1); } } return add.call(this, t, f, o); };
  EventTarget.prototype.removeEventListener = function (t, f, o) { const m = key.get(this), k = t + '|' + (typeof f === 'function' ? f.toString().length : 'o'); if (m?.has(k)) { const w = m.get(k); L.set(w, L.get(w) - 1); m.delete(k); } return rem.call(this, t, f, o); };
});
await page.goto(`${BASE}/prototypes/farwilds/?go=play&cls=mage&seed=4242&lvl=60&shadows=low`);
if (census) await page.evaluate(async () => {
  const T = await import(new URL('/vendor/three/three.module.js', location.href).href);
  const reg = window.__census = { geo: new Set(), tex: new Set() };
  const where = () => new Error().stack.split('\n').slice(3).filter(l => !/three\.module|census/.test(l)).slice(0, 3).map(s => s.trim().replace(/^at /, '').replace(/https?:\/\/[^/]+\//g, '').replace(/\?[^:)]*/, '')).join(' < ');
  const sa = T.BufferGeometry.prototype.setAttribute;
  T.BufferGeometry.prototype.setAttribute = function (n, a) { if (!this.__st) { this.__st = where(); reg.geo.add(this); } return sa.call(this, n, a); };
  const gd = T.BufferGeometry.prototype.dispose;
  T.BufferGeometry.prototype.dispose = function () { reg.geo.delete(this); return gd.call(this); };
  const nd = Object.getOwnPropertyDescriptor(T.Texture.prototype, 'needsUpdate');
  Object.defineProperty(T.Texture.prototype, 'needsUpdate', { configurable: true, get: nd.get, set(v) { if (v && !this.__st) { this.__st = where(); reg.tex.add(this); } nd.set.call(this, v); } });
  const td = T.Texture.prototype.dispose;
  T.Texture.prototype.dispose = function () { reg.tex.delete(this); return td.call(this); };
});
await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
await page.waitForTimeout(2500);
const ev = (f, a) => page.evaluate(f, a);
const wait = ms => page.waitForTimeout(ms);
const cdp = await ctx.newCDPSession(page);
await cdp.send('HeapProfiler.enable');
const t0 = Date.now();
await ev(() => { const A = window.gameEye.app, P = A.play; A.sky.forceWeather('clear'); P.hero.maxHp = P.hero.hp = 9e6; P.hero.safeUntil = P.world.t + 9e7; A.char.fw.hazard = {}; window.gameEye.app.boards?.later?.(); });
const clear = () => ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); P.bosses?.clear?.(); });
const teleport = (x, z) => ev(([x, z]) => { const P = window.gameEye.app.play; P.travel?.reset?.(); P.teleport(x, z); P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.PI); }, [x, z]);
const homeAt = await ev(() => { const P = window.gameEye.app.play, st = P.start; return [st[0] + Math.cos(0.3) * 320, st[1] + Math.sin(0.3) * 320]; });
async function fight(seconds = 5, list = [['goblin_warrior', 30], ['orc_grunt', 30], ['wolf', 30], ['barn_rat', 30]]) {
  await ev(list => {
    const A = window.gameEye.app, P = A.play, h = P.hero, fx = Math.sin(h.facing), fz = Math.cos(h.facing);
    const pack = { id: 'c4-' + Math.random().toString(36).slice(2, 7), home: [h.x + fx * 6, h.z + fz * 6], ring: 'greenfold', night: false };
    const us = list.map(([monster, level], i) => { const a = i * 2.4; const s = P.spotNear(h.x + fx * 6 + Math.cos(a) * 1.6, h.z + fz * 6 + Math.sin(a) * 1.6); return P.spawnMember({ monster, level }, s, pack, null); }).filter(Boolean);
    P.adopt(us, pack.id, pack.home); for (const u of us) u.threat?.set?.('hero', 5);
    window.__c4pack = us.map(u => u.id);
    window.__c4fight = setInterval(() => { P.hero.mp = P.hero.maxMp; P.hero.hp = P.hero.maxHp; P.act('skill', 'down'); P.act('skill', 'up'); P.act('attack', 'down'); P.act('attack', 'up'); }, 400);
  }, list);
  await wait(seconds * 1000);
  // everyone falls (corpses, drops, marks, tumbles), then the loot is walked over
  await ev(() => { const P = window.gameEye.app.play; for (const id of window.__c4pack || []) P.smite(id); });
  await wait(2500);
  await ev(() => { clearInterval(window.__c4fight); const P = window.gameEye.app.play; P.ultimate?.(); });
  await wait(1500);
}
async function measure(label) {
  await clear();
  await teleport(...homeAt); await wait(6000); await clear(); await wait(800);
  await cdp.send('HeapProfiler.collectGarbage'); await wait(300); await cdp.send('HeapProfiler.collectGarbage');
  const heap = await cdp.send('Runtime.getHeapUsage');
  const dom = await cdp.send('Memory.getDOMCounters');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  if (profile) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
  const r = await ev(() => {
    const A = window.gameEye.app, R = A.world.view.renderer, gl = R.getContext(), xs = []; let c = 0;
    for (let i = 0; i < 80; i++) { const t = performance.now(); A.play.frame(1 / 60); A.hud.update(1 / 60, A.play); gl.finish(); xs.push(performance.now() - t); c += R.info.render.calls; }
    xs.sort((a, b) => a - b);
    let n = 0, vis = 0, lights = 0; const top = {};
    A.world.view.scene.traverse(o => { n++; if (o.visible) vis++; if (o.isLight) lights++; });
    // per top-level child: how many meshes it draws now (visible all the way up) and how many objects it holds
    for (const o of A.world.view.scene.children) { const k = (o.name || o.type).replace(/\s.*$/, ''); const t = top[k] ||= { n: 0, objects: 0, drawn: 0 }; t.n++; o.traverse(() => t.objects++); o.traverseVisible(q => { if (q.isMesh || q.isPoints || q.isLine || q.isSprite) t.drawn++; }); }
    return { median: +xs[40].toFixed(1), p90: +xs[72].toFixed(1), calls: Math.round(c / 80), objects: n, visible: vis, lights, programs: R.info.programs?.length, geometries: R.info.memory.geometries, textures: R.info.memory.textures, sceneKids: A.world.view.scene.children.length, top, plates: document.querySelectorAll('.fw-plate').length, units: A.play.world.units.size, actors: A.play.actors?.count?.() ?? null };
  });
  if (profile) {
    const { profile: pr } = await cdp.send('Profiler.stop');
    const self = new Map(), byId = new Map(pr.nodes.map(n => [n.id, n])), total = pr.samples.length;
    for (const id of pr.samples) { const cf = byId.get(id).callFrame; const k = `${cf.functionName || '(anon)'} ${String(cf.url).replace(/^https?:\/\/[^/]+\//, '')}:${cf.lineNumber + 1}`; self.set(k, (self.get(k) || 0) + 1); }
    r.profile = Object.fromEntries([...self].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([k, n]) => [k, +(n / total * 100).toFixed(2)]));
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  r.heapMB = +(heap.usedSize / 1048576).toFixed(1); r.domNodes = dom.nodes; r.listeners = dom.jsEventListeners; r.minutes = +((Date.now() - t0) / 60000).toFixed(1);
  if (census) r.census = await ev(() => { const g = {}, t = {}, li = Object.fromEntries(window.__listeners || []), dom = {}; for (const e of document.querySelectorAll('*')) { const k = e.tagName.toLowerCase() + '.' + (typeof e.className === 'string' ? e.className.split(' ')[0] : ''); dom[k] = (dom[k] || 0) + 1; } for (const o of window.__census.geo) g[o.__st] = (g[o.__st] || 0) + 1; for (const o of window.__census.tex) t[o.__st] = (t[o.__st] || 0) + 1; return { geo: g, tex: t, li, dom }; });
  const { census: cz, top, profile: pz, ...show } = r;
  console.log(label.padEnd(18), JSON.stringify(show));
  return r;
}

const report = { tag, when: new Date().toISOString(), dungeons: N, steps: [] };
const rec = async label => { const m = await measure(label); report.steps.push({ label, ...m }); return m; };
await rec('start');
const sites = await ev(() => { const A = window.gameEye.app, st = A.play.start; return A.dungeons.sites.map(s => ({ id: s.id, theme: s.theme, x: s.x, z: s.z, facing: s.facing, d: Math.hypot(s.x - st[0], s.z - st[1]) })).sort((a, b) => a.d - b.d); });
const towns = await ev(() => window.gameEye.app.town?.state?.().towns || []);
const rings = [1400, 3200, 5200, 7600, 9800];
// themes spread round: the nearest of each theme first, then the rest by distance
const order = []; const seen = new Set(); for (const s of sites) if (!seen.has(s.theme)) { seen.add(s.theme); order.push(s); } for (const s of sites) if (!order.includes(s)) order.push(s);
for (let i = 0; i < N; i++) {
  const s = order[i % order.length];
  await clear();
  await teleport(s.x + Math.sin(s.facing) * 9, s.z + Math.cos(s.facing) * 9); await wait(2500);
  let ok = skip.has('dungeons');
  for (let k = 0; k < 4 && !ok; k++) { await clear(); ok = (await ev(id => window.gameEye.app.dungeons.enter(id), s.id)) !== false; if (!ok) await wait(500); }
  if (ok && !skip.has('dungeons')) {
    await page.waitForFunction(() => window.gameEye.app.dungeons.inside && !window.gameEye.app.busyOn, null, { timeout: 120000 });
    await wait(1500);
    await fight(4, [['skeleton_warrior', 30], ['skeleton_warrior', 30], ['goblin_warrior', 30]]);
    await ev(() => window.gameEye.app.dungeons.leave()); await wait(2000);
  } else console.log('could not enter', s.id);
  // the wilds: a fight where you came out, then out through a ring and a town
  if (!skip.has('fights')) await fight(4);
  const d = rings[i % rings.length];
  const spot = await ev(d => { const A = window.gameEye.app, P = A.play, W = A.world, st = P.start, S = W.realm.size; for (let k = 0; k < 48; k++) { const a = k * 0.61 + 0.3, x = st[0] + Math.cos(a) * d, z = st[1] + Math.sin(a) * d; if (x < 300 || z < 300 || x > S - 300 || z > S - 300) continue; const w = W.water(x, z), g = W.ground(x, z); if (w !== null && w > g - 0.3) continue; return [x, z]; } return null; }, d);
  if (spot && !skip.has('travel')) { await teleport(...spot); await wait(4000); if (!skip.has('fights')) await fight(3); }
  const t = towns[i % Math.max(1, towns.length)];
  if (t && !skip.has('towns')) { await teleport(t.x + 6, t.z + 6); await wait(4000); }
  console.log(`  round ${i + 1}/${N} done (${s.theme}) ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  if (i === Math.floor(N / 2) - 1) await rec('half');
}
const end = await rec('end');
const start = report.steps[0];
report.errors = errors;
report.verdict = {
  frame: { start: start.median, end: end.median, ok: end.median <= start.median * 1.1 + 1 },
  geometries: { start: start.geometries, end: end.geometries }, textures: { start: start.textures, end: end.textures },
  programs: { start: start.programs, end: end.programs }, objects: { start: start.objects, end: end.objects },
  lights: { start: start.lights, end: end.lights }, heapMB: { start: start.heapMB, end: end.heapMB },
  domNodes: { start: start.domNodes, end: end.domNodes }, listeners: { start: start.listeners, end: end.listeners },
};
{
  const a = start.top, z = end.top, d = [];
  for (const k of new Set([...Object.keys(a), ...Object.keys(z)])) { const x = a[k] || { n: 0, objects: 0, drawn: 0 }, y = z[k] || { n: 0, objects: 0, drawn: 0 }; if (x.n !== y.n || x.objects !== y.objects || x.drawn !== y.drawn) d.push([k, x, y]); }
  report.topGrew = d; console.log('SCENE PARTS THAT CHANGED'); for (const [k, x, y] of d) console.log(' ', k, JSON.stringify(x), '->', JSON.stringify(y));
}
if (profile) {
  const a = start.profile, z = end.profile, d = [];
  for (const k of new Set([...Object.keys(a), ...Object.keys(z)])) d.push([+(((z[k] || 0) * end.median - (a[k] || 0) * start.median) / 100).toFixed(2), k]);
  report.profileGrew = d.sort((x, y) => y[0] - x[0]).slice(0, 25);
  console.log('PROFILE: ms of the frame that grew (self time)'); for (const [n, k] of report.profileGrew) console.log(String(n).padStart(7), k);
}
if (census) {
  const grow = k => { const a = start.census[k], z = end.census[k], o = []; for (const s of new Set([...Object.keys(a), ...Object.keys(z)])) { const n = (z[s] || 0) - (a[s] || 0); if (n > 0) o.push([n, s]); } return o.sort((x, y) => y[0] - x[0]).slice(0, 30); };
  report.grew = { geo: grow('geo'), tex: grow('tex'), li: grow('li'), dom: grow('dom') };
  console.log('LISTENERS GREW'); for (const [n, s] of report.grew.li) console.log(String(n).padStart(6), s);
  console.log('DOM GREW'); for (const [n, s] of report.grew.dom) console.log(String(n).padStart(6), s);
  console.log('GEOMETRIES GREW'); for (const [n, s] of report.grew.geo) console.log(String(n).padStart(6), s);
  console.log('TEXTURES GREW'); for (const [n, s] of report.grew.tex) console.log(String(n).padStart(6), s);
  for (const s of report.steps) delete s.census;
}
console.log('VERDICT', JSON.stringify(report.verdict));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(report, null, 1));
console.log('wrote', out);
await b.close();
