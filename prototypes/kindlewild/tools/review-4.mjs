import { open } from './review-lib.mjs';
const g = await open();
const { page, shot, tapSel, st, toScreen, drag } = g;
await page.evaluate(() => window.gameEye.startLevel('1-3'));
await page.waitForTimeout(600); await tapSel('.modal .big.go');
await page.waitForTimeout(3000); await shot('15-1-3-start');
// pick dirt: Elements tab
await tapSel('#tabs [data-tab=material]'); await shot('16-1-3-elements');
console.log('tiles', await page.locator('#tiles').innerText());
await page.locator('#tiles > *', { hasText: 'Dirt' }).first().tap(); await page.waitForTimeout(300);
console.log('tool', (await st()).tool, 'sel', await page.locator('.dock-info').innerText());
for (let i = 0; i < 3; i++) await tapSel('#brush-plus');
console.log('brush', await page.locator('#brush-size').innerText());
const m0 = (await st()).game.mana.cur;
await drag([await toScreen(2, 150), await toScreen(80, 150), await toScreen(158, 150)], 20);
await page.waitForTimeout(200); await shot('17-1-3-dirt');
console.log('mana before/after dirt', m0, (await st()).game.mana.cur);
// rain on the fire
await tapSel('#tabs [data-tab=spell]');
await page.locator('#tiles > *', { hasText: 'Rain' }).first().tap(); await page.waitForTimeout(200);
const fireAt = await page.evaluate(() => { const ss = window.gameEye.app.stage.session.sim, w = ss.world; let x = 0, y = 0, n = 0; for (let i = 0; i < w.W * w.H; i++) if (w.flag[i] & 1) { x += i % w.W; y += (i / w.W) | 0; n++; } return n ? [x / n, y / n, n] : null; });
console.log('fire centroid', fireAt);
if (fireAt) { const p = await toScreen(fireAt[0], fireAt[1] + 10); await page.touchscreen.tap(p.x, p.y); }
await page.waitForTimeout(1500); await shot('18-1-3-rain');
await page.waitForTimeout(8000); await shot('19-1-3-fire');
for (let i = 0; i < 60; i++) { const s = (await st()).game; if (s.result) break; if (i % 10 === 0) console.log(s.burning, s.goals.map(x=>x.label).join('|'), s.mana.cur); if (i===20) await shot('20-1-3-mid'); await page.waitForTimeout(2000); }
await page.waitForTimeout(3000);
await shot('21-1-3-end');
console.log('1-3 result', JSON.stringify((await st()).game.result));
console.log(g.errors.join('\n'));
await g.browser.close();
