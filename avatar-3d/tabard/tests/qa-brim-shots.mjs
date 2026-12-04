// Hair under brimmed hats (P2c, 2026-12-04): before (the hat hid all the hair) / after (js/hair.js tucks it under the
// brim and trims only the triangles that would cross the hat) for the straw hat, sun hat, wide-brim hat, Redfern hat
// and Seawarden kettle hat, on both bodies, a dozen styles each, seen from the side-back and the front.
// Sheets: shots/brim-hair/<hat>.png, numbers (triangles trimmed per style) in shots/brim-hair/trim.json.
//   node avatar-3d/tabard/tests/qa-brim-shots.mjs [port]      (dev server 8401; takes the browser lock)
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const port = process.argv[2] || '8401';
const OUT = fileURLToPath(new URL('../shots/brim-hair/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const HATS = ['hat_farm_straw', 'hat_farm_sun', 'hat_farm_widebrim', 'redfern_head', 'seawarden_head'];
const STYLES = ['short', 'bangs', 'bob', 'long', 'wavy', 'ponytail', 'braids', 'twin_tails', 'locs', 'long_braid', 'wild_mane', 'flowing_waves'];
const COLOR = { male: '#3b2618', female: '#6a4426' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 220, height: 260 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const cells = {}, trim = [];
for (const body of ['male', 'female']) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare&clip=idle`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  for (const hat of HATS) for (const style of STYLES) {
    const tiles = [];
    for (const before of [true, false]) {
      const st = await page.evaluate(async ([hat, style, color, before]) => {
        const T = window.__tabard, a = T.actors[0]; T.__freeze = true;
        await a.equip('head', hat);
        await a.setLook({ ...(a.look || {}), hair: before ? null : { id: style, color } });
        await a.layers.hair.ready;
        a._mixer.stopAllAction(); a.play('idle', 0); a._mixer.setTime(0); a.layers.hair.settle();
        for (let i = 0; i < 60; i++) a.update(1 / 60);
        return a.layers.hair.stats();
      }, [hat, style, COLOR[body], before]);
      if (!before) trim.push({ body, hat, style, triangles: st.triangles, trimmed: st.trimmed, swingTrimmed: st.swingTrimmed });
      for (const deg of [150, 35]) {
        await page.evaluate(deg => { const v = window.__tabard.view, r = deg * Math.PI / 180, d = 0.85, t = [0, 1.6, 0];
          v.controls.target.set(...t); v.camera.position.set(Math.sin(r) * d, t[1] + (deg > 90 ? -0.02 : 0.1), Math.cos(r) * d); v.controls.update(); }, deg);
        await page.waitForTimeout(60);
        tiles.push((await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64'));
      }
    }
    (cells[hat] ||= []).push({ body, style, tiles });
  }
}
for (const hat of HATS) {
  const html = `<body style="margin:0;background:#111;color:#fff;font:13px sans-serif;display:grid;grid-template-columns:repeat(3,${4 * 220 + 12}px);gap:6px">${cells[hat].map(c =>
    `<div style="position:relative;display:flex;gap:2px">${c.tiles.map((t, i) => `<img src="data:image/jpeg;base64,${t}" width=220 height=260 style="${i === 2 ? 'margin-left:6px' : ''}">`).join('')}
     <span style="position:absolute;left:4px;top:3px;background:#000b;padding:1px 6px">${c.body} · ${c.style} — before (hidden) | after (tucked)</span></div>`).join('')}</body>`;
  const sheet = await browser.newPage({ viewport: { width: 3 * (4 * 220 + 12) + 12, height: 260 } });
  await sheet.setContent(html); await sheet.screenshot({ path: `${OUT}${hat}.png`, fullPage: true }); await sheet.close();
  console.log('sheet', hat);
}
writeFileSync(`${OUT}trim.json`, JSON.stringify({ _doc: 'qa-brim-shots.mjs: triangles left out per style under each brimmed hat (static at build, swinging at the pictured moment)', rows: trim }, null, 1));
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
process.exit(errs.length ? 1 : 0);
