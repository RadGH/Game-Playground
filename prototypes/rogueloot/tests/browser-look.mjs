// Screenshots of the town at desktop and phone size (ground, portals, the guide arrow, the phone skill arc).
import { chromium } from 'playwright';
const [SP, BASE = 'http://localhost:8581'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const [w, h, mob] of [[1280, 720, false], [402, 780, true]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob, deviceScaleFactor: mob ? 2 : 1 });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/prototypes/rogueloot/');
  await p.waitForSelector('.create .nm'); await p.fill('.create .nm', 'Look'); await p.click('[data-class="fighter"]'); await p.click('[data-make]'); await p.waitForSelector('.hero.on'); await p.click('#solo');
  await p.waitForFunction(() => gameEye.state().me?.bodyReady, null, { timeout: 40000 }); await p.waitForTimeout(1500);
  for (const m of await p.$$('.modal.welcome [data-close]')) await m.click();
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${SP}/town-${w}.png` });
  // walk toward the portals and look at them
  for (let i = 0; i < 14; i++) {
    const st = await p.evaluate(() => gameEye.state()); if (!st.guide || st.area !== 'brightwater') break;
    const d = Math.hypot(st.guide.x - st.me.x, st.guide.z - st.me.z); if (d < 5) break;
    const k = Math.min(1, 7 / d), sc = await p.evaluate(g => gameEye.screenOfPoint(g.x, g.z), { x: st.me.x + (st.guide.x - st.me.x) * k, z: st.me.z + (st.guide.z - st.me.z) * k });
    if (mob) await p.touchscreen.tap(sc.x, sc.y); else await p.mouse.click(sc.x, sc.y);
    await p.waitForTimeout(1300);
  }
  await p.screenshot({ path: `${SP}/portals-${w}.png` });
  console.log(w, 'errors', errs.length, errs.slice(0, 2));
  await ctx.close();
}
await b.close();
