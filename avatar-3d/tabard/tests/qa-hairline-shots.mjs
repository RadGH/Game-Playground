// Hairline close-ups (owner O10, 2026-12-05: "lol the hairline" + the afro's back). Every hair style on both bodies:
// front, three-quarter, side, from above (like his screenshot), back and three-quarter back in the main colour, plus
// the above + back views in three more colours (the dye pipeline tints the shell AND the painted hairline).
// Usage: node avatar-3d/tabard/tests/qa-hairline-shots.mjs <outDir> [bodies] [port]   (QA_STYLES=a,b to limit)
// Writes <outDir>/hairline_<body>_<n>.jpg (sheets of 12 styles). Dev server 8401.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out = 'avatar-3d/tabard/shots/hairline/after', bodies = 'male,female', port = '8401'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const COLORS = ['#c0642a', '#1c1410', '#d8c08a', '#8a8f96'];   // ginger (his shot), near-black, blond, grey
// [name, yaw° round the head (0 = face), camera height over the head centre (m), distance (m), colours]
const VIEWS = [['front', 0, 0.02, 0.36, 1], ['3/4', 38, 0.03, 0.36, 1], ['side', 90, 0.02, 0.36, 1], ['above', 8, 0.17, 0.33, 4],
  ['back', 180, 0.04, 0.38, 2], ['3/4 back', 140, 0.06, 0.38, 1]];
const W = 210, H = 230;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
for (const body of bodies.split(',')) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare&clip=idle`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs,#stage-pause{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  const styles = (await page.evaluate(() => Object.entries(window.__tabard.actors[0].layers.hair.styles).map(([id, s]) => [id, s.name])))
    .filter(([id]) => !process.env.QA_STYLES || process.env.QA_STYLES.split(',').includes(id));
  const rows = [];
  for (const [id, name] of styles) {
    const tiles = [];
    for (let ci = 0; ci < COLORS.length; ci++) {
      const head = await page.evaluate(async ([id, color, body]) => {
        const T = window.__tabard, a = T.actors[0]; T.__freeze = true;
        await a.equip('head', null);
        await a.setLook({ ...(a.look || {}), hair: { id, color }, facialHair: { id: body === 'male' ? 'short_beard' : 'none' } });
        await a.layers.hair.ready;
        a._mixer.stopAllAction(); a.play('idle', 0); a._mixer.setTime(0); a.layers.hair.settle();
        for (let i = 0; i < 60; i++) a.update(1 / 60);
        a.group.updateMatrixWorld(true);
        const h = a.bones.Head.getWorldPosition(new (T.view.camera.position.constructor)());
        return [h.x, h.y, h.z];
      }, [id, COLORS[ci], body]);
      for (const [vn, yaw, up, dist, nc] of VIEWS) {
        if (ci >= nc) continue;
        await page.evaluate(([head, yaw, up, dist]) => {
          const v = window.__tabard.view, r = yaw * Math.PI / 180, t = [head[0], head[1] + 0.1, head[2] + 0.01];
          v.controls.minDistance = 0.05;
          v.controls.target.set(...t); v.camera.position.set(t[0] + Math.sin(r) * dist, t[1] + up, t[2] + Math.cos(r) * dist); v.controls.update();
        }, [head, yaw, up, dist]);
        await page.waitForTimeout(60);
        tiles.push({ label: ci ? `${vn} · ${COLORS[ci]}` : vn, img: (await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64') });
      }
    }
    rows.push({ id, name, tiles });
  }
  for (let s = 0; s * 12 < rows.length; s++) {
    const part = rows.slice(s * 12, s * 12 + 12);
    const html = `<body style="margin:0;background:#111;color:#fff;font:12px sans-serif">${part.map(r => `<div style="display:flex;gap:1px;margin-bottom:2px;position:relative">${r.tiles.map(t =>
      `<div style="position:relative"><img src="data:image/jpeg;base64,${t.img}" width=${W} height=${H}><span style="position:absolute;left:3px;bottom:3px;background:#000a;padding:0 4px">${t.label}</span></div>`).join('')}<span style="position:absolute;left:4px;top:3px;background:#000b;padding:1px 6px">${body} · ${r.name}</span></div>`).join('')}</body>`;
    const sheet = await browser.newPage({ viewport: { width: (W + 1) * rows[0].tiles.length, height: 300 } });
    await sheet.setContent(html); await sheet.screenshot({ path: `${out}/hairline_${body}_${s + 1}.jpg`, type: 'jpeg', quality: 86, fullPage: true }); await sheet.close();
    console.log('hairline sheet', `${out}/hairline_${body}_${s + 1}.jpg`);
  }
}
if (errs.length) console.log('ERRORS', errs.slice(0, 5));
await browser.close();
