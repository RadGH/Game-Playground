// Ground probe: enters a private world at a spot on a chosen quality setting, then reports draw calls, triangles and a
// rough frame time (renderer.info over 60 timed frames), shader errors, the grass / field counts, and saves a picture.
//   node prototypes/oathwild/tests/ui/ground-probe.mjs [--quality low|medium|high] [--at -255,-8] [--yaw 3.14]
//        [--phone] [--tag probe] [--base http://localhost:8401]
// Writes test-results/oathwild-look/<tag>-<quality>.png. Software rendering (swiftshader) — the frame time is only good
// for comparing two runs on this machine, not for what a phone does. One browser at a time:
//   flock /tmp/oathwild-browser.lock systemd-run --user --scope -q -p MemoryMax=4G -p MemorySwapMax=0 node …
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const quality = arg('quality', 'medium');
const at = arg('at', '-255,-8').split(',').map(Number);
const yaw = Number(arg('yaw', String(Math.PI)));
const phone = process.argv.includes('--phone');
const tag = arg('tag', 'probe');
const out = fileURLToPath(new URL('../../../../test-results/oathwild-look/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } })).newPage();
const problems = [];
page.on('pageerror', e => problems.push('page error ' + e.message));
page.on('console', m => { if (m.type() === 'error' || /Shader Error|WebGLProgram|THREE\.WebGL/.test(m.text())) problems.push(m.type() + ' ' + m.text().slice(0, 600)); });
await page.goto(`${base}/prototypes/${arg('game', 'oathwild')}/`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
await page.evaluate(async q => {
  const app = window.app;
  app.settings.quality = q;
  const c = await app.net.request({ t: 'charNew', name: 'Ground Probe', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Probe', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
}, quality);
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 });
await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), at);
await page.waitForTimeout(6000);
await page.evaluate(y => window.app.play.cam.setYaw(y), yaw);
await page.waitForTimeout(2500);
const stats = await page.evaluate(async () => {
  const app = window.app, r = app.view.renderer;
  r.info.autoReset = false;
  const frames = []; let last = performance.now();
  await new Promise(res => { let n = 0; const tick = () => { const t = performance.now(); frames.push(t - last); last = t; if (++n < 60) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });
  r.info.reset(); app.view.render();
  const info = { calls: r.info.render.calls, triangles: r.info.render.triangles };
  r.info.autoReset = true;
  frames.sort((a, b) => a - b);
  // a forced frame time: render and read one pixel back (waits for the GPU), best of 5
  const gl = r.getContext(), px = new Uint8Array(4); let best = Infinity;
  for (let i = 0; i < 5; i++) { const t = performance.now(); app.view.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); best = Math.min(best, performance.now() - t); }
  // who draws what: visible meshes in the view, by name (ground / water / field / grass / everything else)
  const by = {};
  const vis = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  app.view.scene.traverse(o => {
    if (!o.isMesh || !vis(o)) return;
    const k = /^ground/.test(o.name) ? 'ground' : /^water/.test(o.name) ? 'water' : /^field/.test(o.name) ? 'fields' : /^grass/.test(o.name) ? 'grass' : /^road/.test(o.name) ? 'roads' : /^tree /.test(o.name) ? 'trees+plants' : /^scatter /.test(o.name) ? 'rocks+decor' : /^kit|^part|^shape/.test(o.name) ? 'kit' : /^ambient/.test(o.name) ? 'ambient' : 'other';
    const g = o.geometry, tris = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? g.instanceCount : 1);
    by[k] = by[k] || { meshes: 0, triangles: 0 }; by[k].meshes++; by[k].triangles += Math.round(tris);
  });
  info.byName = by; info.forcedFrameMs = Math.round(best);
  const wv = app.worldView;
  return { quality: app.view.quality, ...info, rafMsMedian: Math.round(frames[30]), programs: r.info.programs?.length, grass: wv.grass?.stats, fieldParts: wv.ground?.fields.parts.length, fenceParts: wv.ground?.fields.fences.length, textures: r.info.memory.textures };
});
console.log(JSON.stringify(stats));
for (const p of problems.slice(0, 8)) console.log(p);
const f = `${out}${tag}-${quality}${phone ? '-phone' : ''}.png`;
await page.screenshot({ path: f, timeout: 120000 });
console.log(f);
await browser.close();
