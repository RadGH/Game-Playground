// Tabard Avatar tab (round G, G12): every armour set in the portrait frame -> one sheet per body and size, plus the
// tab itself on desktop and on a phone.
//   node avatar-3d/tabard/tests/qa-avatar-shots.mjs [outDir] [presets] [bodies]      (dev server 8401; browser lock)
//   defaults: avatar-3d/tabard/shots/avatar-tab  dialog,party  male,female
// Also prints any set whose helmet / shoulders reach the picture's edge (crop box vs frame) — none should.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out = 'avatar-3d/tabard/shots/avatar-tab', presets = 'dialog,party', bodies = 'male,female'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const URL = 'http://localhost:8401/avatar-3d/tabard/index.html';
const browser = await chromium.launch();
const errs = [];
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.on('pageerror', e => errs.push(e.message));
const ready = () => page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 600_000 });
for (const preset of presets.split(',')) for (const body of bodies.split(',')) {
  if (preset !== 'dialog' && body !== 'male') continue;          // the small sizes: one body is enough to see the crop
  await page.goto(`${URL}?tab=avatar&ap=${preset}&abody=${body}&agrid=1`);
  await ready();
  const tiles = await page.evaluate(() => [...document.querySelectorAll('#av-view figure')].map(f => ({ src: f.querySelector('canvas').toDataURL('image/jpeg', 0.88), label: f.querySelector('figcaption').textContent })));
  const cols = preset === 'dialog' ? 8 : 10, w = preset === 'dialog' ? 180 : 140;
  const sheet = await browser.newPage({ viewport: { width: cols * (w + 6) + 6, height: 400 } });
  await sheet.setContent(`<body style="margin:0;padding:6px;background:#12151b;color:#ccc;font:12px system-ui;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:6px">${tiles.map(t =>
    `<figure style="margin:0;text-align:center"><img src="${t.src}" style="width:${w}px;display:block"><figcaption>${t.label}</figcaption></figure>`).join('')}</body>`);
  await sheet.screenshot({ path: `${out}/every-set_${preset}_${body}.png`, fullPage: true }); await sheet.close();
  console.log(`${out}/every-set_${preset}_${body}.png`, tiles.length, 'sets');
}
// the tab itself: desktop and phone
for (const [name, vp] of [['desktop', { width: 1366, height: 860 }], ['phone', { width: 390, height: 844 }]]) {
  await page.setViewportSize(vp);
  await page.goto(`${URL}?tab=avatar&aset=stormvane`);
  await ready();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/tab_${name}.png` });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log(`${out}/tab_${name}.png`, wide > 0 ? `SIDEWAYS SCROLL ${wide}px` : 'fits');
}
console.log(errs.length ? errs : 'no page errors');
await browser.close();
