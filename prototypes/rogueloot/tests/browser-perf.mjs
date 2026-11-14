// Phone performance check (M30): a phone-sized touch page in each zone, Low graphics, reads draws / triangles / frames
// (swiftshader is a software GPU, so fps here is far below a real phone; draws and triangles are the numbers to watch).
import { chromium } from 'playwright';
const [SP, BASE = 'http://localhost:8581'] = process.argv.slice(2);
const ZONES = (process.argv[4] || 'saltgrass_shore,windmill_fields,tidecaves').split(',');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const zone of ZONES) {
  const ctx = await b.newContext({ viewport: { width: 402, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + '/prototypes/rogueloot/?zone=' + zone);
  await p.waitForSelector('.create .nm'); await p.fill('.create .nm', 'Phone'); await p.click('[data-class="fighter"]'); await p.click('[data-make]'); await p.waitForSelector('.hero.on'); await p.click('#solo');
  await p.waitForFunction(() => gameEye.state().me?.bodyReady, null, { timeout: 40000 }); await p.waitForTimeout(3000);
  const perf = await p.evaluate(() => gameEye.perf());
  if (SP) await p.screenshot({ path: `${SP}/perf-${zone}.png` });
  console.log(zone.padEnd(16), JSON.stringify(perf), 'errors', errs.length, errs.slice(0, 2));
  await ctx.close();
}
await b.close();
