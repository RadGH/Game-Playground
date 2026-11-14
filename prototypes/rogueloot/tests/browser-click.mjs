// Click-to-move check (desktop): click the ground -> walk there; click a monster -> walk up and fight it.
import { chromium } from 'playwright';
const [SP, BASE = 'http://localhost:8581'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto(BASE + '/prototypes/rogueloot/?zone=proving_meadow');
await p.waitForSelector('.create .nm'); await p.fill('.create .nm', 'Clicky'); await p.click('[data-class="fighter"]'); await p.click('[data-make]'); await p.waitForSelector('.hero.on'); await p.click('#solo');
await p.waitForFunction(() => gameEye.state().me?.bodyReady, null, { timeout: 30000 }); await p.waitForTimeout(800);
const s0 = await p.evaluate(() => gameEye.state().me);
await p.mouse.click(900, 360);                       // right of centre on screen = east
await p.waitForTimeout(2500);
const s1 = await p.evaluate(() => gameEye.state().me);
console.log('click east: moved', (s1.x - s0.x).toFixed(1), 'm east,', (s1.z - s0.z).toFixed(1), 'm south');
const st = await p.evaluate(() => gameEye.state());
const f = st.foes.filter(x => x.st !== 'dead').sort((a, c) => Math.hypot(a.x - st.me.x, a.z - st.me.z) - Math.hypot(c.x - st.me.x, c.z - st.me.z))[0];
let pt = null;
for (let i = 0; i < 30; i++) {
  pt = await p.evaluate(id => gameEye.screenOf(id), f.id);
  if (pt && pt.x > 80 && pt.x < 1200 && pt.y > 120 && pt.y < 600) break;
  const me = await p.evaluate(() => gameEye.state().me); const dx = f.x - me.x, dz = f.z - me.z, l = Math.hypot(dx, dz) || 1;
  await p.mouse.click(640 + dx / l * 250, 360 + dz / l * 180); await p.waitForTimeout(900);
}
await p.mouse.click(pt.x, pt.y);
let hit = false; for (let i = 0; i < 40 && !hit; i++) { await p.waitForTimeout(500); const s = await p.evaluate(id => gameEye.state().foes.find(x => x.id === id), f.id); hit = !s || s.hp < f.hp || s.st === 'dead'; const q = await p.evaluate(id => gameEye.screenOf(id), f.id); if (q && i % 4 === 3) await p.mouse.click(q.x, q.y); }
console.log('clicked', f.name, '-> fought it:', hit, 'target', (await p.evaluate(() => gameEye.state().target)));
await p.screenshot({ path: SP + '/click-fight.png' });
console.log('errors', errs.length, errs.slice(0, 3));
await b.close();
