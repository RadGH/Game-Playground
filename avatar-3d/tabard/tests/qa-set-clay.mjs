// Tabard armour sets 2 (2026-12-03): the props of new sets on both bodies BEFORE painting (clay or painted, whatever
// models/props holds), worn over a plain outfit — one row per set: man front, man side, man back, woman front / side /
// back, then a head close-up of each. Catches pieces floating, poking or the wrong size before paying for paint.
//   node avatar-3d/tabard/tests/qa-set-clay.mjs [out.png] [sets] [port]      (dev server 8401)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const D = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const PR = JSON.parse(readFileSync(new URL('../data/props.json', import.meta.url), 'utf8')).props;
const [out = 'avatar-3d/tabard/build/set_clay.png', setList = '', port = '8401'] = process.argv.slice(2);
const SETS = setList ? setList.split(',') : Object.keys(D.sets).filter(s => /armour-sets-2/.test(D.sets[s].round || ''));
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 300, height: 400 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
const tiles = [];
for (const set of SETS) for (const body of ['male', 'female']) {
  await page.goto(`${PAGE}?tab=dress&body=${body}&set=ranger&wip=1`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  // props only (the gloves / boots also need their painting; with WITHPAINT=1 they are worn too, once painted)
  // a set whose preset is not written yet (G17: an old preset keeps its old items until --done): its items whose prop carries `set`
  const own = D.sets[set]?.items || Object.keys(D.items).filter(id => PR[[].concat(D.items[id].attach || [])[0]]?.set === set || (D.items[id].paint === set && !D.items[id].attach && !/^tunic_/.test(id)));
  const props = own.filter(id => (D.items[id]?.attach && !D.items[id].paint) || (process.env.WITHPAINT && D.items[id]?.paint));
  await page.evaluate(async pairs => { const a = window.__tabard.actors[0]; for (const [s, id] of pairs) await a.equip(s, id).catch(() => {}); }, props.map(id => [D.items[id].slot, id]));
  await page.waitForTimeout(400);
  for (const [yaw, dist, ty, lab] of [[0, 2.3, 1.0, 'front'], [Math.PI / 2, 2.3, 1.0, 'side'], [Math.PI, 2.3, 1.0, 'back'], [0.5, 0.85, 1.62, 'head']]) {
    await page.evaluate(([yaw, dist, ty]) => {
      const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
      a.play('idle', 0); for (let i = 0; i < 20; i++) a._upd(1 / 30);
      const v = window.__tabard.view; v.controls.target.set(0, ty * (a.group.scale.y || 1), 0);
      v.camera.position.set(Math.sin(yaw) * dist, ty + 0.15, Math.cos(yaw) * dist); v.controls.update();
    }, [yaw, dist, ty]);
    await page.waitForTimeout(120);
    tiles.push({ label: `${set} ${body === 'male' ? 'man' : 'woman'} · ${lab}`, b64: (await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64') });
  }
}
const cols = 8, w = 180, h = 240;
const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:11px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:3px;top:2px;background:#000b;padding:1px 5px">${t.label}</span></div>`).join('')}</div></body>`);
await p.screenshot({ path: out, fullPage: true });
console.log('shot', out, errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
