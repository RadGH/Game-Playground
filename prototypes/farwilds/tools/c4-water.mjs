// Far Wilds C4 dev probe: the nearest lake to Hearthstead — how deep it is along a line from the shore, which still-water
// style it wears, pictures from the shore and from higher up (phone), and the Water Kit's own review page for comparison.
//   node prototypes/farwilds/tools/c4-water.mjs [--tag x] [--desktop]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const tag = arg('--tag', 'water'), desktop = process.argv.includes('--desktop');
const out = 'prototypes/farwilds/shots/c4'; mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const ctx = await b.newContext(desktop ? { viewport: { width: 1366, height: 860 } } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.route(/\/api\//, r => r.fulfill({ status: 401, body: '{}' }));
const dev = desktop ? 'desktop' : 'phone';
if (process.argv.includes('--kit')) {
  await page.goto('http://localhost:8401/waterkit/');
  await page.waitForTimeout(9000);
  await page.screenshot({ path: `${out}/${tag}-${dev}-waterkit-review.png` });
}
await page.goto('http://localhost:8401/prototypes/farwilds/');
await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('farwilds')) localStorage.removeItem(k); });
await page.goto(`http://localhost:8401/prototypes/farwilds/?go=play&cls=warrior&seed=4242&lvl=14${desktop ? '' : '&shadows=low'}`);
await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
await page.waitForTimeout(2000);
const ev = (f, a) => page.evaluate(f, a);
await ev(() => { const A = window.gameEye.app; A.play.hero.maxHp = A.play.hero.hp = 99999; A.play.hero.safeUntil = A.play.world.t + 9e5; A.sky.forceWeather('clear'); A.char.fw.hazard = {}; });
const wsp = await ev(() => { const A = window.gameEye.app, W = A.world, st = A.play.start; for (let d = 120; d < 3000; d += 60) for (let k = 0; k < 24; k++) { const a = k * 0.2618, x = st[0] + Math.cos(a) * d, z = st[1] + Math.sin(a) * d, w = W.water(x, z); if (w !== null && w > W.ground(x, z) + 1) { for (let b = 4; b < 60; b += 2) { const x2 = x - Math.cos(a) * b, z2 = z - Math.sin(a) * b, w2 = W.water(x2, z2); if (w2 === null || w2 < W.ground(x2, z2) - 0.2) return [x2, z2, Math.cos(a), Math.sin(a)]; } } } return null; });
console.log('shore', wsp);
const depth = await ev(([x, z, dx, dz]) => { const W = window.gameEye.app.world, o = []; for (let s = 0; s <= 200; s += 10) { const px = x + dx * s, pz = z + dz * s, w = W.water(px, pz), g = W.ground(px, pz); o.push([s, w === null ? null : +(w - g).toFixed(2)]); } return o; }, wsp);
console.log('depth along the line (m from shore, m deep)', JSON.stringify(depth));
const style = await ev(([x, z]) => { try { const A = window.gameEye.app, v = A.world.view, R = A.world.realm; const lakes = (R.water?.lakes || []).map(l => ({ style: l.style, province: l.province, level: Math.round(l.level), x: Math.round(l.x ?? l.cx ?? 0), z: Math.round(l.z ?? l.cz ?? 0) })); let mat = null; v.scene.traverse(o => { const u = o.material?.uniforms; if (!mat && u?.uWsShallow) mat = u; }); const hex = c => c && c.getHexString ? c.getHexString() : c; const so = { w: new Float32Array(8), wf: new Float32Array(8), r0: 0.3, tint: [1, 1, 1], rock: [1, 1, 1] }; const sx = x + (A.play.hero ? 0 : 0); let here = null; try { R.surfaceAt(x + 60 * Math.sign(x - A.play.start[0]), z + 60 * Math.sign(z - A.play.start[1]), R.groundAt(x + 60 * Math.sign(x - A.play.start[0]), z + 60 * Math.sign(z - A.play.start[1])), 0, so); here = { still: so.still, stillStyle: so.stillStyle, seaT: so.seaT, biome: so.biome, prov: so.prov }; } catch (e) { here = { err: e.message }; } void sx; return { here, quality: A.world.quality, lakes: lakes.slice(0, 40), uSunCol: hex(mat?.uSunCol?.value), uSkyCol: hex(mat?.uSkyCol?.value), uWsVar: mat?.uWsVar?.value, exposure: v.renderer.toneMappingExposure, styles: mat?.uWsShallow?.value?.map(hex) }; } catch (e) { return { error: e.message, keys: Object.keys(window.gameEye.app.world.realm || {}).slice(0, 30) }; } }, wsp);
console.log('style', JSON.stringify(style));
await ev(([x, z, dx, dz]) => { const P = window.gameEye.app.play; P.teleport(x, z); P.hero.facing = Math.atan2(dx, dz); P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.atan2(-dx, -dz)); }, wsp);
await page.waitForTimeout(7000);
await page.screenshot({ path: `${out}/${tag}-${dev}-shore.png` });
await ev(([x, z, dx, dz]) => { const P = window.gameEye.app.play, y = P.heightAt(x, z); P.cam.hold({ pos: [x - dx * 6, y + 12, z - dz * 6], at: [x + dx * 40, y, z + dz * 40] }); }, wsp);
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/${tag}-${dev}-high.png` });
// --depth: the still water drawn as its depth (black 0 m … white 30 m) and its style colour mix, to see what the shader gets
if (process.argv.includes('--depth')) {
  const n = await ev(() => { let n = 0; window.gameEye.app.world.view.scene.traverse(o => { const m = o.material; if (m?.uniforms?.uWsShallow && !m.__dbg) { m.__dbg = 1; m.fragmentShader = m.fragmentShader.replace(/#include <colorspace_fragment>\s*}\s*$/, '#include <colorspace_fragment>\n  gl_FragColor = vec4(clamp(vDepth / 30.0, 0.0, 1.0), clamp(vDepth / 3.0, 0.0, 1.0), 0.0, 1.0);\n}'); m.needsUpdate = true; n++; } }); return n; });
  console.log('patched', n); await page.waitForTimeout(2500); await page.screenshot({ path: `${out}/${tag}-${dev}-depth.png` });
}
await b.close();
