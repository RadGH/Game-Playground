// Far Wilds C3 dev probe: the phone frame (390 × 844, CPU 4× slower, shadows Low) in one spot with parts switched off
// one at a time, plus what the Realm Kit's shader guard asks to build every frame.
//   node prototypes/farwilds/tools/c3-probe.mjs [--spot greenfold|front] [--fight] [--shadows low]
// Takes the heavy-job lock (Playwright is hooked).
import { chromium } from 'playwright';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const has = k => process.argv.includes('--' + k);
const spot = arg('spot', 'front'), sh = arg('shadows', 'low');
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.route(/\/api\//, r => r.fulfill({ status: 401, body: '{}' }));
await page.goto('http://localhost:8401/prototypes/farwilds/');
await page.evaluate(() => { localStorage.removeItem('farwilds.save'); localStorage.removeItem('farwilds.profile'); });
await page.goto(`http://localhost:8401/prototypes/farwilds/?go=play&cls=warrior&seed=4242&lvl=14&shadows=${sh}`);
await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
await page.waitForTimeout(2500);
const ev = (f, a) => page.evaluate(f, a);
await ev(spot => {
  const A = window.gameEye.app, P = A.play; A.sky.forceWeather('clear'); A.sky.setHour(11); P.hero.maxHp = P.hero.hp = 99999; P.hero.safeUntil = P.world.t + 9e5;
  A.char.fw.fronts = {}; A.char.fw.clock = 24 * 60 * 1.5;
  let x, z;
  if (spot === 'front') { const f = A.fronts.fronts.find(o => o.ring === 'deepwood'); x = f.x + A.fronts.radius(f.ring) * 0.4; z = f.z; }
  else { const st = P.start; x = st[0] + Math.cos(0.3) * 320; z = st[1] + Math.sin(0.3) * 320; }
  P.teleport(x, z); P.hero.facing = 0; P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.PI);
}, spot);
await page.waitForTimeout(7000);
await ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); });
if (has('fight')) await ev(() => {
  const P = window.gameEye.app.play, h = P.hero, fx = Math.sin(h.facing), fz = Math.cos(h.facing);
  const pack = { id: 'probe', home: [h.x + fx * 7, h.z + fz * 7], ring: 'greenfold', night: false };
  const us = [['goblin_warrior', 14], ['goblin_warrior', 14], ['orc_grunt', 14], ['barn_rat', 14]].map(([monster, level], i) => { const a = i * 2.4; const s = P.spotNear(h.x + fx * 7 + Math.cos(a) * 1.6, h.z + fz * 7 + Math.sin(a) * 1.6); const u = P.spawnMember({ monster, level }, s, pack, null); if (u) u.maxHp = u.hp = 99999; return u; }).filter(Boolean);
  P.adopt(us, pack.id, pack.home); for (const u of us) u.threat?.set?.('hero', 5);
  window.__f = setInterval(() => { P.hero.mp = P.hero.maxMp; P.act('skill', 'down'); P.act('skill', 'up'); P.act('attack', 'down'); P.act('attack', 'up'); }, 450);
});
await page.waitForTimeout(1500);
// what the shader guard re-asks every frame: wrap renderer.compile / compileAsync and count by object name
const asks = await ev(async () => {
  const R = window.gameEye.app.world.view.renderer, seen = new Map(), stk = new Map();
  const wrap = k => { const f = R[k].bind(R); R[k] = (o, ...a) => { const n = (o.name || o.type) + ' | ' + (o.material?.name || o.material?.type || ''); seen.set(n, (seen.get(n) || 0) + 1); if (!stk.has(n)) stk.set(n, (new Error().stack || '').split('\n').slice(2, 7).map(l => l.trim().replace(/^.*\/playground\//, '')).join(' < ')); return f(o, ...a); }; return f; };
  const f1 = wrap('compile'), f2 = wrap('compileAsync');
  for (let i = 0; i < 30; i++) await new Promise(r => requestAnimationFrame(r));
  R.compile = f1; R.compileAsync = f2;
  return [...seen].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([n, c]) => [n, c, stk.get(n)]);
});
console.log('compile asks in 30 frames:'); for (const a of asks) console.log(' ', a[1], a[0], '\n     ', a[2]);
const kf = await ev(async () => {
  const A = window.gameEye.app, R = A.world.view.renderer, out = [];
  let kfm = null; A.world.view.scene.traverse(o => { if (o.name === 'knife-fan' && o.material?.type === 'MeshBasicMaterial') kfm = o; });
  for (let i = 0; i < 5; i++) { const p0 = R.info.programs.length; await new Promise(r => requestAnimationFrame(r)); out.push({ v: kfm.material.version, progs: [p0, R.info.programs.length], mask: kfm.layers.mask, vis: kfm.visible, ic: !!kfm.instanceColor, r: kfm.receiveShadow, cast: kfm.castShadow }); }
  return out;
});
console.log('knife-fan over frames:', JSON.stringify(kf));
const kf2 = await ev(async () => {
  const A = window.gameEye.app, st = new Map();
  let kfm = null; A.world.view.scene.traverse(o => { if (o.name === 'knife-fan' && o.material?.type === 'MeshBasicMaterial') kfm = o; });
  const m = kfm.material; let v = m.version;
  Object.defineProperty(m, 'version', { configurable: true, get() { return v; }, set(x) { v = x; const s = (new Error().stack || '').split('\n').slice(2, 6).map(l => l.trim().replace(/^.*\/playground\//, '')).join(' < '); st.set(s, (st.get(s) || 0) + 1); } });
  for (let i = 0; i < 5; i++) await new Promise(r => requestAnimationFrame(r));
  return [...st];
});
console.log('version bumps:', JSON.stringify(kf2, null, 1));
const cdp = await ctx.newCDPSession(page);
if (has('casters')) {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const cs = await ev(async () => {
    const A = window.gameEye.app, R = A.world.view.renderer, SM = R.shadowMap, orig = SM.render.bind(SM), rbd = R.renderBufferDirect.bind(R);
    let inSh = false, t = 0, n = 0, frames = 0; const by = new Map();
    SM.render = (...a) => { inSh = true; const t0 = performance.now(); orig(...a); t += performance.now() - t0; inSh = false; frames++; };
    R.renderBufferDirect = (cam, sc, geo, mat, obj, grp) => { if (inSh) { n++; let top = obj; while (top.parent && top.parent.type !== 'Scene') top = top.parent; const k = (top.name || top.type) + ' > ' + (obj.name || obj.type) + (obj.isSkinnedMesh ? ' (skinned)' : obj.isInstancedMesh ? ` (inst ${obj.count})` : ''); by.set(k, (by.get(k) || 0) + 1); } return rbd(cam, sc, geo, mat, obj, grp); };
    for (let i = 0; i < 20; i++) await new Promise(r => requestAnimationFrame(r));
    SM.render = orig; R.renderBufferDirect = rbd;
    return { msPerShadowRender: +(t / Math.max(1, frames)).toFixed(2), renders: frames, drawsPerRender: +(n / Math.max(1, frames)).toFixed(1), top: [...by].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, c]) => [k, +(c / frames).toFixed(1)]) };
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('shadow pass:', JSON.stringify(cs, null, 1));
}
async function measure(label) {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const r = await ev(() => { const A = window.gameEye.app, R = A.world.view.renderer, gl = R.getContext(), xs = []; let c = 0; for (let i = 0; i < 50; i++) { const t = performance.now(); A.play.frame(1 / 60); A.hud.update(1 / 60, A.play); gl.finish(); xs.push(performance.now() - t); c += R.info.render.calls; } xs.sort((a, b) => a - b); return { median: +xs[25].toFixed(1), calls: Math.round(c / 50), tris: R.info.render.triangles }; });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log(label.padEnd(30), JSON.stringify(r));
}
const steps = [
  ['all on', null],
  ['no corruption props', () => { const s = window.gameEye.app.world.view.ov?.scene || window.gameEye.app.play.world; window.gameEye.app.world.ov.scene.traverse(o => { if (o.name === 'corruption props') o.visible = false; }); }],
  ['no contact shadows', () => window.gameEye.app.world.ov.scene.traverse(o => { if (o.name === 'contact shadows') o.visible = false; })],
  ['no ground cover', () => { const c = window.gameEye.app.world.view.detail?.cover; if (c) c.group.visible = false; }],
  ['sun shadow off', () => { const v = window.gameEye.app.world.view; v.sky.sun.castShadow = false; }],
  ['no hud update', () => { window.gameEye.app.hud.update = () => {}; }],
];
if (has('fight')) steps.splice(1, steps.length - 1,
  ['ground casts nothing', () => { window.gameEye.app.world.view.scene.traverse(o => { if (o.isMesh && /^ground /.test(o.name)) o.castShadow = false; }); }],
  ['trees cast nothing', () => { window.gameEye.app.world.view.scene.traverse(o => { if (o.isMesh && /^tree /.test(o.name)) o.castShadow = false; }); }],
  ['no monster shadows', () => { const P = window.gameEye.app.play; for (const u of P.world.units.values()) { if (u.side !== 'monsters') continue; const a = P.actors?.get?.(u.id); a?.root?.traverse(o => { if (o.isMesh) { o.userData.owCast = false; o.castShadow = false; } }); } }],
  ['no plates', () => { const A = window.gameEye.app; A.hud.plates = () => {}; document.querySelectorAll('.fw-plate').forEach(e => e.remove()); }],
  ['no fx update', () => { const P = window.gameEye.app.play; P.fx.update = () => {}; }],
  ['no fight input', () => clearInterval(window.__f)],
  ['sun shadow off', () => { const v = window.gameEye.app.world.view; v.sky.sun.castShadow = false; }],
);
for (const [label, f] of steps) { if (f) await ev(f); await measure(label); }
// scene object counts
console.log('objects:', JSON.stringify(await ev(() => { const A = window.gameEye.app; let n = 0, v = 0, cast = 0; A.world.view.scene.traverse(o => { n++; if (o.visible) v++; if (o.castShadow) cast++; }); let m = 0; A.world.ov?.scene?.traverse?.(() => m++); return { scene: n, visible: v, casters: cast, ovScene: m, same: A.world.ov?.scene === A.world.view.scene }; })));
if (has('fight')) await ev(() => clearInterval(window.__f));
await b.close();
