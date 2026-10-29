import { open } from './review-lib.mjs';
const g = await open();
const { page, shot, tapSel, st, toScreen, drag } = g;
const sess = () => 'window.gameEye.app.stage.session';
await page.evaluate(() => window.gameEye.startLevel('1-1'));
await page.waitForTimeout(600); await tapSel('.modal .big.go');
for (let k = 0; k < 60; k++) {
  const done = await page.evaluate(() => {
    const ge = window.gameEye; const s = ge.state().game; if (s.result) return true;
    const L = ge.app.stage.session.sim.creatures.list.filter(c => c.alive && ['mite','goblin'].includes(c.sp.id));
    if (L.length && s.mana.cur >= 40) { const c = L[0]; ge.use('spell:meteor', c.x | 0, c.y | 0); }
    return false;
  });
  if (done) break; await page.waitForTimeout(700);
}
for (let i = 0; i < 6; i++) { await page.waitForTimeout(1000); if ((await page.locator('#modal-root').innerText()).trim()) break; }
await shot('07-result-1-1');
console.log('RESULT MODAL:', await page.locator('#modal-root').innerText(), JSON.stringify((await st()).game.result));
console.log('buttons', await page.locator('#modal-root button').allInnerTexts());
// go to next level via a button
const nb = page.locator('#modal-root button', { hasText: /Next|1-2|Continue/ });
if (await nb.count()) { await nb.first().tap(); } else { await page.evaluate(() => window.gameEye.startLevel('1-2')); }
await page.waitForTimeout(900); await shot('08-intro-1-2');
console.log('INTRO 1-2:', await page.locator('#modal-root').innerText());
await tapSel('.modal .big.go'); await page.waitForTimeout(700);
await shot('09-1-2-start');
console.log('dock', await page.locator('#dock').innerText());
console.log('tool', (await st()).tool);
// speed
await tapSel('#btn-speed'); console.log('speed btn now', await page.locator('#btn-speed').innerText());
await page.waitForTimeout(4000); await shot('10-1-2-lava-coming');
// drag raise-earth line across valley, V shape
const a = await toScreen(30, 120), b = await toScreen(80, 150), c = await toScreen(130, 120);
await drag([a, b], 14); await page.waitForTimeout(150); await shot('11-1-2-after-drag1');
await drag([b, c], 14); await page.waitForTimeout(150);
console.log('mana after 2 drags', JSON.stringify((await st()).game.mana));
await page.waitForTimeout(2000); await shot('12-1-2-walls');
// keep dragging extra lines as mana allows
for (let k = 0; k < 8; k++) {
  await page.waitForTimeout(6000);
  const s = (await st()).game; if (s.result) break;
  const lav = await page.evaluate(() => { const ss = window.gameEye.app.stage.session.sim; const w = ss.world; let my = 0, mx = 0, n = 0; for (let i = 0; i < w.W * w.H; i++) if (w.mat[i] === ss.M?.ID?.lava) { } return null; });
  if (s.mana.cur > 40) { const y = 160 + k * 4; await drag([await toScreen(40, y), await toScreen(80, y + 15), await toScreen(120, y)], 10); }
  console.log('t', k, 'mana', s.mana.cur, 'lava', s.lava, s.goals.map(x => x.label).join(' | '));
  if (k === 3) await shot('13-1-2-mid');
}
for (let i = 0; i < 40; i++) { const s = (await st()).game; if (s.result) break; await page.waitForTimeout(2000); }
await page.waitForTimeout(2500);
await shot('14-1-2-end');
console.log('1-2 result', JSON.stringify((await st()).game.result), await page.locator('#modal-root').innerText());
console.log(g.errors.join('\n'));
await g.browser.close();
