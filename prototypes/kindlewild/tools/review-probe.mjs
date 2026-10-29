import { open } from './review-lib.mjs';
const g = await open();
const { page, shot, tapSel, toScreen, drag, st } = g;
await page.evaluate(() => window.gameEye.startLevel('1-3'));
await page.waitForTimeout(500);
await tapSel('.modal .big.go');
await tapSel('#tabs [data-tab=material]');
await page.locator('#tiles > *', { hasText: 'Dirt' }).first().tap(); await page.waitForTimeout(300);
const count = () => page.evaluate(() => { const w = window.gameEye.app.stage.session.sim.world; let n = 0; for (let x = 0; x < w.W; x++) for (let y = 140; y < 160; y++) if (w.ground[y * w.W + x] === 3) n++; return n; });
console.log('dirt before', await count(), (await st()).game.mana.cur);
const a = await toScreen(10, 150), b = await toScreen(150, 150); console.log(a, b);
await drag([a, b], 25);
console.log('dirt after mouse drag', await count(), (await st()).game.mana.cur);
// CDP touch drag
const cdp = await page.context().newCDPSession(page);
const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
const c = await toScreen(10, 145), d = await toScreen(150, 145);
await tp('touchStart', c.x, c.y); await page.waitForTimeout(150);
for (let k = 1; k <= 20; k++) { await tp('touchMove', c.x + (d.x - c.x) * k / 20, c.y); await page.waitForTimeout(30); }
await tp('touchEnd'); 
console.log('dirt after touch drag', await count(), (await st()).game.mana.cur);
await page.waitForTimeout(1500); await shot('22-dirt-probe');
await g.browser.close();
