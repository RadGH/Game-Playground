import { open } from './review-lib.mjs';
const g = await open();
const { page, shot, tapSel, st, toScreen } = g;
await page.evaluate(() => window.gameEye.startLevel('1-1'));
await page.waitForTimeout(600);
await tapSel('.modal .big.go'); await page.waitForTimeout(500);
const t0 = Date.now(); const tick0 = (await st()).game.tick;
let n = 0;
const hostiles = () => page.evaluate(() => {
  const L = window.gameEye.app.stage.session.sim.creatures.list.filter(c => c.alive && c.team !== 'village' && ['mite','goblin','imp'].includes(c.sp.id));
  if (!L.length) return null;
  let x = 0, y = 0, vx = 0, vy = 0; for (const c of L) { x += c.x; y += c.y; vx += c.vx; vy += c.vy; }
  return { n: L.length, x: x / L.length, y: y / L.length, vx: vx / L.length, vy: vy / L.length, kinds: [...new Set(L.map(c=>c.sp.id))] };
});
for (let k = 0; k < 40; k++) {
  const s = await st();
  if (s.game.result) { console.log('RESULT', JSON.stringify(s.game.result)); break; }
  const h = await hostiles();
  if (h && s.game.mana.cur >= 40) {
    const p = await toScreen(h.x + h.vx * 60, h.y + h.vy * 60);
    await page.touchscreen.tap(p.x, p.y);
    n++;
    await page.waitForTimeout(120); if (n <= 3) await shot(`05-meteor-tap${n}`);
    await page.waitForTimeout(900); if (n <= 3) await shot(`05-meteor-impact${n}`);
    console.log('tap', n, JSON.stringify(h), 'goal', JSON.stringify(s.game.goals[0].label), 'mana', s.game.mana.cur);
  } else await page.waitForTimeout(1000);
}
const s = await st();
console.log('ticks/sec', ((s.game.tick - tick0) / ((Date.now() - t0) / 1000)).toFixed(1));
console.log(JSON.stringify(s.game).slice(0, 900));
await shot('06-end-1-1');
console.log('MODAL:', await page.locator('#modal-root').innerText().catch(()=>''));
console.log(g.errors.join('\n'));
await g.browser.close();
