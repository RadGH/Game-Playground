// Far Wilds C2 dev probe: the phone frame (390 × 844, CPU 4× slower) in one Greenfold spot with C2's parts switched off
// one at a time — what costs what. node prototypes/farwilds/tools/c2-perf.mjs [--shadows low]
import { chromium } from 'playwright';
const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : null; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
await page.route(/\/api\//, r => r.fulfill({ status: 401, body: '{}' }));
const sh = arg('shadows') || 'off';
await page.goto(`http://localhost:8401/prototypes/farwilds/?go=play&cls=mage&seed=4242&lvl=${arg("lvl") || 14}&shadows=${sh}&mm=${arg('mm') || 0}`);
await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
await page.waitForTimeout(3000);
const ev = (f, a) => page.evaluate(f, a);
await ev(() => { const A = window.gameEye.app, P = A.play, st = P.start; A.sky.forceWeather('clear'); A.sky.setHour(11); const x = st[0] + 900, z = st[1] + 200; P.teleport(x, z); P.cam.snap({ x, y: P.heightAt(x, z), z }, 0); for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); A.T.maxMonsters = Number(new URL(location.href).searchParams.get('mm') ?? 0); });
await page.waitForTimeout(8000);
const cdp = await ctx.newCDPSession(page);
async function measure(label) {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const r = await ev(() => { const A = window.gameEye.app, gl = A.world.view.renderer.getContext(), xs = []; for (let i = 0; i < 50; i++) { const t = performance.now(); A.play.frame(1 / 60); A.hud.update(1 / 60, A.play); gl.finish(); xs.push(performance.now() - t); } xs.sort((a, b) => a - b); return { median: +xs[25].toFixed(1), calls: A.world.view.renderer.info.render.calls, tris: A.world.view.renderer.info.render.triangles }; });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log(label.padEnd(28), JSON.stringify(r));
}
await measure(`all on (shadows ${sh})`);
await ev(() => window.gameEye.app.world.view.look.setZones([]));
await measure('no ground zones');
await ev(() => { window.gameEye.app.play.S.started = false; });
await measure('sim stopped');
await ev(() => { const s = window.gameEye.app.world.view.scene; s.traverse(o => { if (o.name === 'contact shadows') o.visible = false; }); });
await measure('no contact shadows');
await ev(() => { window.gameEye.app.world.view.detail.cover && (window.gameEye.app.world.view.detail.cover.group.visible = false); });
await measure('no ground cover');
await b.close();
