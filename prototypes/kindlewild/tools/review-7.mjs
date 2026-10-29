import { open, touchDrag, longPress } from './review-lib.mjs';
const g = await open();
const { page, shot, tapSel, st, toScreen } = g;
await tapSel('#go-sandbox');
await page.locator('#everything').check();
await tapSel('#start-sandbox'); await page.waitForTimeout(2500);
const cam = await page.evaluate(() => window.gameEye.app.stage.cam);
const W = (dx, dy) => toScreen(cam.x + dx, cam.y + dy);
const pick = async (tab, name) => {
  await tapSel(`#tabs [data-tab=${tab}]`);
  for (let p = 0; p < 10; p++) { if (await page.locator('#page-prev').isDisabled()) break; await page.locator('#page-prev').tap(); await page.waitForTimeout(100); }
  for (let p = 0; p < 12; p++) {
    const idx = await page.evaluate((n) => [...document.querySelectorAll('#tiles > *')].findIndex(t => t.innerText.trim().split('\n').pop().trim() === n), name);
    if (idx >= 0) { await page.locator('#tiles > *').nth(idx).tap(); await page.waitForTimeout(150); return true; }
    if (await page.locator('#page-next').isDisabled()) break; await page.locator('#page-next').tap(); await page.waitForTimeout(150);
  }
  console.log('NOT FOUND', tab, name); return false;
};
for (const tab of ['spell', 'material', 'creature', 'tool']) {
  await tapSel(`#tabs [data-tab=${tab}]`); const all = [];
  for (let p = 0; p < 10; p++) { const t = (await page.locator('#tiles').innerText()).replace(/\n/g, ' '); if (all.includes(t)) break; all.push(t); if (await page.locator('#page-next').isDisabled()) break; await page.locator('#page-next').tap(); await page.waitForTimeout(120); }
  console.log(tab, all.length, 'pages:', all.join(' || '));
  for (let p = 0; p < 10; p++) { if (await page.locator('#page-prev').isDisabled()) break; await page.locator('#page-prev').tap(); }
}
await pick('tool', 'Look'); { const p = await W(0, 0); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(300); await shot('40-look'); console.log('LOOK:', await page.locator('#inspect').innerText()); }
await pick('material', 'Water'); await touchDrag(page, [await W(-20, -30), await W(20, -30)], 15, 150); await page.waitForTimeout(800); await shot('41-water');
await pick('material', 'Lava'); await touchDrag(page, [await W(-20, -10), await W(0, -15)], 10, 150); await page.waitForTimeout(1500); await shot('42-lava');
await pick('material', 'Oak'); await touchDrag(page, [await W(-25, 15), await W(25, 15)], 15, 150); await page.waitForTimeout(500); await shot('43-trees');
await pick('creature', 'Sheep'); for (let k = 0; k < 4; k++) { const p = await W(-10 + k * 6, 30); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(100); }
await pick('creature', 'Goblin'); for (let k = 0; k < 3; k++) { const p = await W(-10 + k * 6, 38); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(100); }
await page.waitForTimeout(400); await shot('44-creatures');
console.log('creatures', JSON.stringify((await st()).game.creatures));
await pick('tool', 'Grab'); { const sh = await page.evaluate(() => { const c = window.gameEye.app.stage.session.sim.creatures.list.find(c => c.alive && c.sp.id === 'sheep'); return c && [c.x, c.y]; }); if (sh) { const a = await toScreen(sh[0], sh[1]); await touchDrag(page, [a, { x: a.x + 60, y: a.y - 120 }], 6, 120); await page.waitForTimeout(300); await shot('45-grab'); } }
await pick('tool', 'Torch'); await touchDrag(page, [await W(-25, 15), await W(0, 15)], 8, 150); await page.waitForTimeout(2500); await shot('46-torch');
await pick('spell', 'Meteor'); { const p = await W(15, 15); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(700); await shot('47-meteor-fall'); await page.waitForTimeout(1300); await shot('47b-meteor-hit'); await page.waitForTimeout(2000); await shot('47c-meteor-after'); }
await pick('spell', 'Lightning'); { const p = await W(0, -30); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(150); await shot('48-lightning'); }
await pick('tool', 'Clear'); await touchDrag(page, [await W(-20, -10), await W(0, -15)], 8, 150); await page.waitForTimeout(300); await shot('49-clear');
await pick('material', 'Sand'); await tapSel('#brush-minus'); await tapSel('#brush-minus'); console.log('brush', await page.locator('#brush-size').innerText());
// menu
await tapSel('#btn-menu'); await shot('50-menu'); console.log('MENU:', await page.locator('#modal-root').innerText());
console.log(g.errors.join('\n'));
await g.browser.close();
