// O16c (2026-12-06): long hair beside the trail cap's ear flaps while walking — close-ups from the side and back of the
// head at three moments, both bodies, blanked triangles counted per tile. Before: O16_OFF=1 (window.__tabardO16Off).
//   node avatar-3d/tabard/tests/o16-flap.mjs [outDir]   → <outDir>/o16_flap_<body>[_before].png
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out = 'avatar-3d/tabard/shots/hair-under-hats'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const SUF = process.env.O16_OFF ? '_before' : '';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 300, height: 320 } });
if (SUF) await page.addInitScript(() => { globalThis.__tabardO16Off = 1; });
const errs = []; page.on('pageerror', e => errs.push(e.message));
for (const body of ['female', 'male']) {
  await page.goto(`http://localhost:8401/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare&clip=idle`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs,.tb-stage-pause{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  const cells = [];
  for (const style of ['flowing_waves', 'elven_long', 'long']) {
    const tiles = []; let cut = 0;
    for (const [frames, deg] of [[70, 75], [85, 110], [100, 140], [115, -100]]) {
      const st = await page.evaluate(async ([style, frames, deg]) => {
        const T = window.__tabard, a = T.actors[0]; T.__freeze = true;
        if (a.worn?.head !== 'cap_trail') await a.equip('head', 'cap_trail');
        if (a.look?.hair?.id !== style) { await a.setLook({ ...(a.look || {}), hair: { id: style, color: '#6a4426' } }); await a.layers.hair.ready; }
        a._mixer.stopAllAction(); a.play('walk', 0); a._mixer.setTime(0); a.layers.hair.settle(); a.update(0);
        for (let i = 0; i < frames; i++) a.update(1 / 60);
        const v = T.view, p = a.bones.Head.position.clone(); a.bones.Head.getWorldPosition(p); const r = deg * Math.PI / 180;
        v.controls.target.set(p.x, p.y - 0.12, p.z); v.camera.position.set(p.x + Math.sin(r) * 0.75, p.y + 0.02, p.z + Math.cos(r) * 0.75); v.controls.update();
        return a.layers.hair.stats();
      }, [style, frames, deg]);
      cut += st.swingTrimmed;
      await page.waitForTimeout(60); tiles.push((await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
    }
    cells.push({ label: `${body} · ${style} · trail cap · walk · blanked ${cut} in 4 frames`, tiles });
  }
  const html = `<body style="margin:0;background:#111;color:#fff;font:13px sans-serif;display:grid;grid-template-columns:${4 * 301}px;gap:4px">${cells.map(c =>
    `<div style="position:relative;display:flex;gap:1px">${c.tiles.map(t => `<img src="data:image/jpeg;base64,${t}" width=300 height=320>`).join('')}<span style="position:absolute;left:4px;top:3px;background:#000b;padding:1px 6px">${c.label}</span></div>`).join('')}</body>`;
  const p = await browser.newPage({ viewport: { width: 4 * 305, height: 320 } });
  await p.setContent(html); await p.screenshot({ path: `${out}/o16_flap_${body}${SUF}.png`, fullPage: true }); await p.close();
  console.log('sheet', `${out}/o16_flap_${body}${SUF}.png`);
}
console.log(errs.length ? 'ERRORS ' + [...new Set(errs)].join(' | ') : 'no page errors');
await browser.close();
