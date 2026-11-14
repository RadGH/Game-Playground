// A first-time player (owner 2026-11-11): new hero -> welcome card -> the gold arrow points at the open Saltgrass
// portal -> walk there by clicking -> Space -> Saltgrass Shore, and the guide now says to fight.
import { chromium } from 'playwright';
const [SP, BASE = 'http://localhost:8581'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto(BASE + '/prototypes/rogueloot/');
await p.waitForSelector('.create .nm'); await p.fill('.create .nm', 'Newbie'); await p.click('[data-class="fighter"]'); await p.click('[data-make]'); await p.waitForSelector('.hero.on'); await p.click('#solo');
await p.waitForFunction(() => gameEye.state().me?.bodyReady, null, { timeout: 40000 }); await p.waitForTimeout(1200);
const welcome = await p.$('.modal.welcome'); console.log('welcome card:', !!welcome);
if (SP) await p.screenshot({ path: SP + '/first-welcome.png' });
if (welcome) await p.click('.modal.welcome [data-close]');
let st = await p.evaluate(() => gameEye.state()); console.log('area', st.area, 'guide', JSON.stringify(st.guide));
console.log('tracker:', await p.$eval('.quest-track .qg', e => e.textContent).catch(() => '-'));
if (SP) await p.screenshot({ path: SP + '/first-arrow.png' });
// walk to the guide target by clicking the ground at it
for (let i = 0; i < 20; i++) {
  st = await p.evaluate(() => gameEye.state()); if (st.area !== 'brightwater' || !st.guide) break;
  const d = Math.hypot(st.guide.x - st.me.x, st.guide.z - st.me.z); if (d < 3.2) break;
  const k = Math.min(1, 8 / d), aim = { x: st.me.x + (st.guide.x - st.me.x) * k, z: st.me.z + (st.guide.z - st.me.z) * k };
  const sc = await p.evaluate(g => gameEye.screenOfPoint(g.x, g.z), aim);
  if (!sc) { console.log('no screenOfPoint'); break; }
  await p.mouse.click(sc.x, sc.y); await p.waitForTimeout(1500);
}
st = await p.evaluate(() => gameEye.state()); console.log('at portal: dist', Math.hypot(st.guide.x - st.me.x, st.guide.z - st.me.z).toFixed(1), 'prompt', JSON.stringify(st.prompt));
if (SP) await p.screenshot({ path: SP + '/first-portal.png' });
await p.keyboard.press('Space'); await p.waitForTimeout(5000);
st = await p.evaluate(() => gameEye.state()); console.log('after Space: area', st.area, 'guide hint', st.guide?.hint, '| tracker', await p.$eval('.quest-track .qg', e => e.textContent).catch(() => '-'));
console.log('errors', errs.length, errs.slice(0, 3));
await b.close();
