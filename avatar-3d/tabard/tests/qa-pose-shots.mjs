// Tabard QA (round 5): frozen-pose sheets of the legs in motion, for before/after checks of robe / leg changes.
//   node avatar-3d/tabard/tests/qa-pose-shots.mjs <outDir> [bodies] [sets]   (dev server 8401)
// One sheet per body x set: rows = clip @ fraction, cols = front / side / back / legs-back.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out, bodies = 'male,female', sets = 'cloth,sage,leather'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const ANG = [['front', [0, 1.0, 3.0], [0, 0.85, 0]], ['side', [3.0, 1.0, 0], [0, 0.85, 0]], ['back', [0, 1.0, -3.0], [0, 0.85, 0]],
  ['legs back 3/4', [-1.1, 0.5, -1.6], [0, 0.55, 0]]];
const ROWS = [['sprint', 0.15], ['sprint', 0.65], ['run', 0.15], ['run', 0.65], ['walk', 0.3], ['walk', 0.8]];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 700, height: 700 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
for (const body of bodies.split(',')) for (const set of sets.split(',')) {
  await page.goto(`http://localhost:8401/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=${set}&clip=idle`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(800);
  const tiles = [];
  for (const [clip, f] of ROWS) {
    await page.evaluate(([clip, f]) => {
      const a = window.__tabard.actors[0];
      if (!a._upd) a._upd = a.update.bind(a);
      a.update = () => {};
      a.play(clip, 0); a._upd(0.001);
      const dur = a.duration?.() || 1.2; let t = 0; while (t < f * dur) { a._upd(1 / 60); t += 1 / 60; }
    }, [clip, f]);
    for (const [label, cam, tgt] of ANG) {
      await page.evaluate(([c, t]) => { const v = window.__tabard.view; v.controls.target.set(...t); v.camera.position.set(...c); v.controls.update(); }, [cam, tgt]);
      await page.waitForTimeout(250);
      tiles.push({ label: `${body} ${set} ${clip}@${f} · ${label}`, b64: (await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64') });
    }
  }
  await page.setContent(`<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(4,350px);gap:2px;font:13px sans-serif;color:#fff">${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=350 height=350><span style="position:absolute;left:4px;top:3px;background:#000a;padding:1px 5px">${t.label}</span></div>`).join('')}</body>`);
  await page.screenshot({ path: `${out}/${body}_${set}.png`, fullPage: true });
  console.log('sheet', body, set);
}
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
