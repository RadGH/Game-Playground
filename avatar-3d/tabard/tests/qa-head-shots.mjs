// Tabard: head items close up on both bodies (F11 2026-12-03: the Nightjar head variants) — per item: front, 3/4 and
// side, man then woman, worn over a set (default nightjar) with its hair rule applied.
//   node avatar-3d/tabard/tests/qa-head-shots.mjs [out.png] [items] [set] [port]      (dev server 8401)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const D = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const [out = 'avatar-3d/tabard/shots/nightjar-heads/heads.png', list = 'mask_nightjar,mask_nightjar_red,mask_nightjar_black,mask_nightjar_face', set = 'nightjar', port = '8401'] = process.argv.slice(2);
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 300, height: 320 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
const tiles = [];
for (const id of list.split(',')) for (const body of ['male', 'female']) {
  await page.goto(`${PAGE}?tab=dress&body=${body}&set=${set}&wip=1`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.evaluate(async ([slot, id]) => { const a = window.__tabard.actors[0]; for (const s of ['back', 'mainhand', 'offhand']) await a.equip(s, null).catch(() => {}); await a.equip(slot, id); }, [D.items[id].slot, id]);
  await page.waitForTimeout(500);
  for (const [yaw, lab] of [[0, 'front'], [0.7, '3/4'], [Math.PI / 2, 'side']]) {
    await page.evaluate(yaw => {
      const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
      a.play('idle', 0); for (let i = 0; i < 20; i++) a._upd(1 / 30);
      const h = a.bones.Head.getWorldPosition(new (window.__tabard.view.camera.position.constructor)());
      const v = window.__tabard.view; v.controls.target.set(h.x, h.y + 0.08, h.z);
      v.camera.position.set(h.x + Math.sin(yaw) * 0.75, h.y + 0.12, h.z + Math.cos(yaw) * 0.75); v.controls.update();
    }, yaw);
    await page.waitForTimeout(150);
    tiles.push({ label: `${D.items[id].name} · ${body === 'male' ? 'man' : 'woman'} · ${lab}`, b64: (await page.screenshot({ type: 'jpeg', quality: 84 })).toString('base64') });
  }
}
const cols = 6, w = 220, h = 235;
const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:11px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:3px;top:2px;background:#000b;padding:1px 5px">${t.label}</span></div>`).join('')}</div></body>`);
await p.screenshot({ path: out, fullPage: true });
console.log('shot', out, errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
