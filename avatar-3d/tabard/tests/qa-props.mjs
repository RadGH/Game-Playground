// Tabard QA close-ups of every attached item (helms, hats, pauldrons, capes, shields, weapons incl. fal.ai ones):
// one contact sheet per slot per body, a row per item, columns = front / 3-4 / side / back.
// Usage: node avatar-3d/tabard/tests/qa-props.mjs [outDir] [bodies] [slots] [port]
// Output: <outDir>/props_<slot>_<body>.png. LOOK at them: floating props, heads through helms, paint smears.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out = 'avatar-3d/tabard/shots/qa', bodies = 'male,female', slots = 'head,shoulders,back,tabard,belt,bracers,offhand,mainhand', port = '8401'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const VIEW = { // slot -> [target xyz, distance, clip]
  head: [[0, 1.66, 0], 0.85, 'idle'], hair: [[0, 1.6, 0], 0.9, 'idle'], shoulders: [[0, 1.42, 0], 1.4, 'idle'],
  back: [[0, 1.05, 0], 2.7, 'walk'], belt: [[0, 1.0, 0], 1.25, 'idle'], bracers: [[0, 1.0, 0], 1.7, 'idle'], tabard: [[0, 1.0, 0], 2.5, 'walk'], offhand: [[0, 1.0, 0], 2.5, 'idle'], mainhand: [[0, 1.05, 0], 2.7, 'ready'],
};
const ANG = [['front', 0], ['3/4', 45], ['side', 90], ['back', 180]];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 520, height: 520 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
for (const body of bodies.split(',')) for (const slot of slots.split(',')) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare&clip=${VIEW[slot][2]}`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  const ids = await page.evaluate(s => Object.entries(window.__tabard.data.items.items).filter(([, it]) => it.slot === s).map(([id]) => id), slot);
  const rows = [];
  for (const id of ids) {
    await page.evaluate(async ([s, i]) => { const a = window.__tabard.actors[0]; await a.equip(s, i); }, [slot, id]);
    await page.waitForTimeout(700);
    const tiles = [];
    for (const [label, deg] of ANG) {
      await page.evaluate(([t, d, deg]) => {
        const v = window.__tabard.view, r = deg * Math.PI / 180;
        v.controls.target.set(...t); v.camera.position.set(t[0] + Math.sin(r) * d, t[1] + d * 0.12, t[2] + Math.cos(r) * d); v.controls.update();
      }, [VIEW[slot][0], VIEW[slot][1], deg]);
      await page.waitForTimeout(120);
      tiles.push({ label, b64: (await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64') });
    }
    const tris = await page.evaluate(() => window.__tabard.actors[0].stats().triangles);
    rows.push({ id, tris, tiles });
  }
  const html = `<body style="margin:0;background:#111;color:#fff;font:13px sans-serif">${rows.map(r => `<div style="display:flex;gap:2px;margin-bottom:2px">${r.tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=260 height=260><span style="position:absolute;left:4px;top:3px;background:#000a;padding:1px 5px">${r.id} · ${t.label}${t.label === 'front' ? ` · ${r.tris} tris total` : ''}</span></div>`).join('')}</div>`).join('')}</body>`;
  const sheet = await browser.newPage({ viewport: { width: 1048, height: 300 } });
  await sheet.setContent(html);
  await sheet.screenshot({ path: `${out}/props_${slot}_${body}.png`, fullPage: true });
  await sheet.close();
  console.log('props', body, slot, rows.length);
}
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
