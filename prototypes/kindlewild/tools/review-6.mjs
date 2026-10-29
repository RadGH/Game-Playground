import { open, touchDrag, longPress } from './review-lib.mjs';
const g = await open();
const { page, shot, tapSel, st, toScreen } = g;
await tapSel('#go-sandbox'); await shot('30-sandbox-setup');
console.log(await page.locator('#sandbox-setup').innerText());
await tapSel('#start-sandbox'); await page.waitForTimeout(2500); await shot('31-sandbox-start');
console.log('cam', JSON.stringify(await page.evaluate(() => window.gameEye.app.stage.cam)));
for (const tab of ['spell', 'material', 'creature', 'tool']) {
  await tapSel(`#tabs [data-tab=${tab}]`);
  let p = 0; const seen = [];
  while (p < 8) {
    seen.push((await page.locator('#tiles').innerText()).replace(/\n/g, ' '));
    if (p < 2) await shot(`32-tab-${tab}-p${p}`);
    const nx = page.locator('#page-next');
    const dis = await nx.evaluate(e => e.disabled || getComputedStyle(e).opacity < 0.5 || e.classList.contains('off'));
    if (dis) break; await nx.tap(); await page.waitForTimeout(200); p++;
    if (seen.includes((await page.locator('#tiles').innerText()).replace(/\n/g, ' '))) break;
  }
  console.log(tab, 'pages', seen.length, '|', seen.join(' || '));
  console.log('dots', await page.locator('#page-dots').evaluate(e => e.children.length));
}
// long press a tile
await tapSel('#tabs [data-tab=spell]');
const tb = await page.locator('#tiles > *').first().boundingBox();
await longPress(page, tb.x + tb.width / 2, tb.y + tb.height / 2, 800);
await page.waitForTimeout(400); await shot('33-longpress-card');
console.log('CARD:', await page.locator('#modal-root').innerText());
await page.locator('#modal-root button').last().tap().catch(() => {}); await page.waitForTimeout(300);
await shot('33b-after-card-close');
console.log(g.errors.join('\n'));
await g.browser.close();
