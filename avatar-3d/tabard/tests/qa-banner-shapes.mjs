// Banner shapes (F5, 2026-12-03): one faction banner in every shape on a cape (back), a full tabard (front), the chest
// crest and a kite shield (which must keep its own kite outline), plus the editor's Shape card on desktop and phone.
// Dev server 8401; one browser (machine-wide lock via browser-guard).
//   node avatar-3d/tabard/tests/qa-banner-shapes.mjs [outDir] [port]
// Output: <outDir>/shapes_<body>.png (rows = cape / tabard / crest / shield, columns = item's own + each shape),
//         <outDir>/editor_desktop.png, editor_phone.png. Exit 1 on a page error, sideways scroll or a lost shape.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
const [out = 'avatar-3d/tabard/shots/banner-shapes', port = '8401'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const F = JSON.parse(readFileSync(new URL('../data/factions.json', import.meta.url), 'utf8'));
const SHAPES = [null, 'heater', 'kite', 'square', 'round', 'pennant', 'swallowtail', 'gonfalon'];
const URL0 = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const browser = await chromium.launch();
const errs = [], bad = [];
const watch = p => { p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); };

// ---- the 3D sheet
// view: [label, gear to put on, camera [target, distance, degrees round from the front, height above target]]
const VIEWS = [
  ['cape (back)', { back: 'cape_split_kestrel', tabard: null, offhand: null }, [[0, 1.1, 0], 2.1, 180, 0.15]],
  ['tabard (front)', { back: null, tabard: 'tabard_tower', offhand: null }, [[0, 1.05, 0], 1.9, 0, 0.12]],
  ['chest crest', { back: null, tabard: null, offhand: null }, [[0, 1.33, 0], 1.05, 0, 0.05]],
  ['kite shield', { back: null, tabard: null, offhand: 'shield_bluefield' }, [[0.22, 1.0, 0.05], 1.5, 50, 0.1]],
];
for (const body of ['male', 'female']) {
  const page = await browser.newPage({ viewport: { width: 380, height: 380 } }); watch(page);
  await page.goto(`${URL0}?tab=dress&body=${body}&set=highmoor&clip=idle`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  const rows = [];
  for (const [label, gear, cam] of VIEWS) {
    await page.evaluate(async gear => {
      const a = window.__tabard.actors[0]; await a.equip('mainhand', null); await a.equip('shoulders', null);
      for (const [slot, id] of Object.entries(gear)) await a.equip(slot, id);
    }, gear);
    const tiles = [];
    for (const shape of SHAPES) {
      await page.evaluate(([b, cam]) => {
        const T = window.__tabard, a = T.actors[0]; a.setBanner(b);
        a.group.rotation.y = 0; a.play('idle', 0); for (let i = 0; i < 90; i++) a.update(1 / 60);
        T.__freeze = true;
        const [t, d, deg, up] = cam, r = deg * Math.PI / 180, vw = T.view; vw.controls.minDistance = 0.05;
        vw.controls.target.set(...t); vw.camera.position.set(t[0] + Math.sin(r) * d, t[1] + up, t[2] + Math.cos(r) * d); vw.controls.update();
      }, [{ ...F.factions.redmarch.banner, ...(shape ? { shape } : {}) }, cam]);
      await page.waitForTimeout(200);
      tiles.push((await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
      await page.evaluate(() => { window.__tabard.__freeze = false; });
    }
    rows.push({ label, tiles });
  }
  await page.close();
  const tw = 200, cols = SHAPES.map(s => s || "item's own");
  const html = `<body style="margin:0;background:#111;color:#fff;font:12px sans-serif">${rows.map(r => `<div style="display:flex;gap:2px;margin-bottom:2px">${r.tiles.map((t, i) => `<div style="position:relative"><img src="data:image/jpeg;base64,${t}" width=${tw} height=${tw}><span style="position:absolute;left:4px;top:3px;background:#000a;padding:1px 5px">${i === 0 ? r.label + ' · ' : ''}${cols[i]}</span></div>`).join('')}</div>`).join('')}</body>`;
  const s = await browser.newPage({ viewport: { width: (tw + 2) * cols.length, height: 300 } });
  await s.setContent(html); await s.screenshot({ path: `${out}/shapes_${body}.png`, fullPage: true }); await s.close();
  console.log(`${out}/shapes_${body}.png`);
}

// ---- the editor: pick a shape, the code carries it, the saved look keeps it after a reload; no sideways scroll
for (const [name, vp] of [['desktop', { width: 1366, height: 860 }], ['phone', { width: 390, height: 844 }]]) {
  const ctx = await browser.newContext({ viewport: vp, ...(name === 'phone' ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const page = await ctx.newPage(); watch(page);
  await page.goto(`${URL0}?tab=banner`);
  await page.waitForFunction(() => window.__tabard?.banner && document.querySelector('#b-shape button'), null, { timeout: 120000 });
  const n = await page.locator('#b-shape button').count();
  if (n !== SHAPES.length) bad.push(`${name}: ${n} shape tiles`);
  await page.locator('[data-k="shape:swallowtail"]').scrollIntoViewIfNeeded();
  await page.locator('[data-k="shape:swallowtail"]').click();
  await page.waitForTimeout(400);
  const code = await page.locator('#b-code').textContent();
  if (!/\.sw_/.test(code)) bad.push(`${name}: code without the shape (${code})`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (wide > 1) bad.push(`${name}: ${wide}px sideways scroll`);
  await page.locator('#b-shape').screenshot({ path: `${out}/editor_shape_card_${name}.png` });
  await page.screenshot({ path: `${out}/editor_${name}.png` });
  await page.reload();
  await page.waitForFunction(() => window.__tabard?.banner && document.querySelector('#b-shape button'), null, { timeout: 120000 });
  const kept = await page.locator('[data-k="shape:swallowtail"]').evaluate(e => e.classList.contains('on'));
  if (!kept) bad.push(`${name}: shape lost after a reload`);
  await page.locator('[data-k="shape:own"]').click();                                        // back to the item's own outline
  await page.waitForTimeout(300);
  if (/\.sw_/.test(await page.locator('#b-code').textContent())) bad.push(`${name}: "Item's own" kept the shape`);
  console.log(`${name}: ${n} shapes, code ${code}, kept after reload: ${kept}`);
  await ctx.close();
}
await browser.close();
if (errs.length) console.log('page errors:', [...new Set(errs)].slice(0, 6));
console.log(bad.length ? 'PROBLEMS: ' + bad.join(' | ') : 'banner shapes OK');
process.exit(bad.length || errs.length ? 1 : 0);
