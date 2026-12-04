// Tabard: an outfit set from the front, 3/4, side and back on both bodies, idle — quick before / after pictures for a
// set's look (round G 2026-12-03: Starweaver and Hooded pilgrim presets, Stormvane / Thornbloom repaints).
//   node avatar-3d/tabard/tests/qa-set-views.mjs [out.png] [sets] [port]      (dev server 8401; ?wip=1 so unfinished sets show)
import { chromium } from 'playwright';
const [out = 'avatar-3d/tabard/build/set_views.png', list = 'wizard,pilgrim', port = '8401'] = process.argv.slice(2);
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 260, height: 400 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
const tiles = [];
for (const set of list.split(',')) for (const body of ['male', 'female']) {
  await page.goto(`${PAGE}?tab=dress&body=${body}&set=${set}&wip=1`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(400);
  for (const [yaw, lab] of [[0, 'front'], [0.8, '3/4'], [Math.PI / 2, 'side'], [Math.PI, 'back']]) {
    await page.evaluate(yaw => {
      const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
      a.play('idle', 0); for (let i = 0; i < 30; i++) a._upd(1 / 30);
      const v = window.__tabard.view; v.controls.target.set(0, 0.95, 0);
      v.camera.position.set(Math.sin(yaw) * 3.1, 1.25, Math.cos(yaw) * 3.1); v.controls.update();
    }, yaw);
    await page.waitForTimeout(150);
    tiles.push({ label: `${set} · ${body === 'male' ? 'man' : 'woman'} · ${lab}`, b64: (await page.screenshot({ type: 'jpeg', quality: 85 })).toString('base64') });
  }
}
const cols = 8, w = 200, h = 308;
const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:10px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:2px;top:2px;background:#000b;padding:1px 4px">${t.label}</span></div>`).join('')}</div></body>`);
await p.screenshot({ path: out, fullPage: true });
console.log('shot', out, errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
