// Far Wilds C3 dev probe: does the phone frame grow over a long session? The Greenfold wilds frame (390 × 844, CPU 4×
// slower, shadows Low) measured, then after each step of a session (dungeons in and out, a corruption front, fights),
// with scene counts — to find what is left behind.
//   node prototypes/farwilds/tools/c3-session.mjs
// Takes the heavy-job lock (Playwright is hooked).
import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.route(/\/api\//, r => r.fulfill({ status: 401, body: '{}' }));
await page.goto('http://localhost:8401/prototypes/farwilds/');
await page.evaluate(() => { localStorage.removeItem('farwilds.save'); localStorage.removeItem('farwilds.profile'); });
await page.goto('http://localhost:8401/prototypes/farwilds/?go=play&cls=mage&seed=4242&lvl=60&shadows=low');
await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
await page.waitForTimeout(2500);
const ev = (f, a) => page.evaluate(f, a);
const wait = ms => page.waitForTimeout(ms);
const cdp = await ctx.newCDPSession(page);
await ev(() => { const A = window.gameEye.app, P = A.play; A.sky.forceWeather('clear'); P.hero.maxHp = P.hero.hp = 9e6; P.hero.safeUntil = P.world.t + 9e5; A.char.fw.hazard = {}; });
const clear = () => ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); });
const home = async () => { await ev(() => { const P = window.gameEye.app.play, st = P.start, x = st[0] + Math.cos(0.3) * 320, z = st[1] + Math.sin(0.3) * 320; P.travel?.reset?.(); P.teleport(x, z); P.hero.facing = 0; P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.PI); }); await wait(6000); await clear(); await wait(500); };
async function measure(label) {
  await home();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const r = await ev(() => { const A = window.gameEye.app, R = A.world.view.renderer, gl = R.getContext(), xs = []; let c = 0; for (let i = 0; i < 50; i++) { const t = performance.now(); A.play.frame(1 / 60); A.hud.update(1 / 60, A.play); gl.finish(); xs.push(performance.now() - t); c += R.info.render.calls; } xs.sort((a, b) => a - b);
    let n = 0, vis = 0, lights = 0; A.world.view.scene.traverse(o => { n++; if (o.visible) vis++; if (o.isLight) lights++; });
    const kidsNow = A.world.view.scene.children.map(o => o.uuid); window.__kids0 ||= new Set(kidsNow); const extra = A.world.view.scene.children.filter(o => !window.__kids0.has(o.uuid)).map(o => { let c = 0; o.traverse(() => c++); return `${o.name || o.type}:${c}:${o.visible ? 'shown' : 'hidden'}`; });
    const top = {}; for (const o of A.world.view.scene.children) { const k = o.name || o.type; top[k] = (top[k] || 0) + 1; }
    return { median: +xs[25].toFixed(1), calls: Math.round(c / 50), objects: n, visible: vis, lights, programs: R.info.programs?.length, geos: R.info.memory.geometries, tex: R.info.memory.textures, kids: A.world.view.scene.children.length, plates: document.querySelectorAll('.fw-plate').length, dom: document.getElementsByTagName('*').length, units: A.play.world.units.size, extra }; });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log(label.padEnd(26), JSON.stringify(r));
}
await measure('start');
for (const theme of ['salt-tomb', 'blight-warren']) {
  const site = await ev(t => window.gameEye.app.dungeons.sites.find(s => s.theme === t), theme);
  await ev(s => { const P = window.gameEye.app.play; P.teleport(s.x + Math.sin(s.facing) * 9, s.z + Math.cos(s.facing) * 9); }, site); await wait(3000);
  for (let k = 0; k < 4; k++) { await clear(); const ok = await ev(id => window.gameEye.app.dungeons.enter(id), site.id); if (ok !== false) break; await wait(500); }
  await page.waitForFunction(() => window.gameEye.app.dungeons.inside && !window.gameEye.app.busyOn, null, { timeout: 120000 });
  await wait(4000);
  await ev(() => window.gameEye.app.dungeons.leave()); await wait(3000);
  await measure(`after ${theme}`);
}
await b.close();
