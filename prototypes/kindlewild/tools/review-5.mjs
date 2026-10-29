import { open, touchDrag } from './review-lib.mjs';
const g = await open();
const { page, shot, tapSel, st, toScreen } = g;
await page.evaluate(() => window.gameEye.startLevel('1-3'));
await page.waitForTimeout(500); await tapSel('.modal .big.go');
console.log('cam', JSON.stringify(await page.evaluate(() => window.gameEye.app.stage.cam)));
await tapSel('#tabs [data-tab=material]');
await page.locator('#tiles > *', { hasText: 'Dirt' }).first().tap();
for (let i = 0; i < 4; i++) await tapSel('#brush-plus');
for (const y of [120, 132]) { const a = await toScreen(25, y), b = await toScreen(135, y); a.x = Math.max(4, a.x); b.x = Math.min(398, b.x); await touchDrag(page, [a, b], 25); }
console.log('mana', (await st()).game.mana.cur);
await tapSel('#tabs [data-tab=spell]');
await page.locator('#tiles > *', { hasText: 'Rain' }).first().tap();
for (let k = 0; k < 50; k++) {
  const s = (await st()).game; if (s.result) break;
  if (s.mana.cur >= 10) {
    const f = await page.evaluate(() => { const w = window.gameEye.app.stage.session.sim.world; let best = null; for (let i = 0; i < w.W * w.H; i++) if ((w.flag[i] & 1) && (!best || ((i / w.W) | 0) > best[1])) best = [i % w.W, (i / w.W) | 0]; return best; });
    if (f) { const p = await toScreen(f[0], f[1] - 4); if (p.y > 60 && p.y < 590 && p.x > 0 && p.x < 402) await page.touchscreen.tap(p.x, p.y); }
  }
  if (k === 8) await shot('23-1-3-firebreak');
  if (k % 8 === 0) console.log(k, s.burning, s.goals.map(x => x.label).join('|'), s.mana.cur);
  await page.waitForTimeout(2000);
}
await page.waitForTimeout(3000); await shot('24-1-3-end2');
console.log('result', JSON.stringify((await st()).game.result));
console.log(g.errors.join('\n'));
await g.browser.close();
