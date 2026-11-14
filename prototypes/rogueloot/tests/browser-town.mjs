// Town + travel check: a new hero starts in Brightwater, walks to the Saltgrass Shore portal and steps through.
// node prototypes/rogueloot/tests/browser-town.mjs <shotDir> [baseUrl]
import { chromium } from 'playwright';
const [SP, BASE = 'http://localhost:8581'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto(BASE + '/prototypes/rogueloot/?zoom=22');
await p.waitForSelector('.create .nm'); await p.fill('.create .nm', 'Towny'); await p.click('[data-class="fighter"]'); await p.click('[data-make]'); await p.waitForSelector('.hero.on'); await p.click('#solo');
await p.waitForFunction(() => gameEye.state().me?.bodyReady, null, { timeout: 30000 }); await p.waitForTimeout(1500);
let s = await p.evaluate(() => gameEye.state()); console.log('area', s.area, 'at', JSON.stringify(s.me));
await p.screenshot({ path: SP + '/town.png' });
const portal = await p.evaluate(async () => { const z = await (await fetch('data/zones/brightwater.json')).json(); return z.markers.find(m => m.kind === 'portal' && m.to === 'saltgrass_shore'); });
console.log('portal at', JSON.stringify(portal));
for (let i = 0; i < 120; i++) {
  s = await p.evaluate(() => gameEye.state()); const dx = portal.x - s.me.x, dz = portal.z - s.me.z; if (Math.hypot(dx, dz) < 2) break;
  const keys = []; if (dz < -0.8) keys.push('KeyW'); if (dz > 0.8) keys.push('KeyS'); if (dx < -0.8) keys.push('KeyA'); if (dx > 0.8) keys.push('KeyD');
  for (const k of keys) await p.keyboard.down(k); await p.waitForTimeout(220); for (const k of keys) await p.keyboard.up(k);
  if (i % 10 === 9) { const s2 = await p.evaluate(() => gameEye.state().me); if (Math.hypot(s2.x - s.me.x, s2.z - s.me.z) < 0.2) { await p.keyboard.down('KeyD'); await p.waitForTimeout(400); await p.keyboard.up('KeyD'); } }
}
s = await p.evaluate(() => gameEye.state()); console.log('near portal', JSON.stringify(s.me), 'prompt', JSON.stringify(s.prompt));
await p.screenshot({ path: SP + '/portal.png' });
await p.keyboard.press('Space'); await p.waitForTimeout(2500);
s = await p.evaluate(() => gameEye.state()); console.log('after travel: area', s.area, 'at', JSON.stringify(s.me), 'foes', s.foes.length);
await p.screenshot({ path: SP + '/shore.png' });
console.log('errors', errs.length, errs.slice(0, 4));
await b.close();
