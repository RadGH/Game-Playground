// Tabard QA turntable: every body x outfit from 6 angles (rest + mid-walk + close legs/hands), one contact sheet each.
// node --import ../../tests/three-register.mjs? no: plain node. Usage: node avatar-3d/tabard/tests/qa-shots.mjs [outDir] [bodies] [sets]
// Output: <outDir>/<body>_<set>.png (3x4 grid). Review these after every model change (README "QA round").
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out = 'shots/qa', bodies = 'male,female', sets = 'bare,cloth,leather,plate,mail,sage', port = '8401'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const ANGLES = [ // [label, camera xyz, target xyz]
  ['front', [0, 1.1, 3.2], [0, 0.95, 0]], ['3/4', [2.2, 1.3, 2.3], [0, 0.95, 0]], ['side', [3.2, 1.1, 0], [0, 0.95, 0]],
  ['back', [0, 1.3, -3.2], [0, 0.95, 0]], ['legs low', [0.9, 0.35, 1.5], [0, 0.55, 0]], ['legs back', [-0.7, 0.4, -1.5], [0, 0.55, 0]],
  ['hands', [0.9, 1.1, 1.3], [0.25, 0.95, 0]], ['head', [0.5, 1.75, 1.0], [0, 1.6, 0]], ['from above', [0.5, 3.4, 1.2], [0, 0.9, 0]],
];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
for (const body of bodies.split(',')) for (const set of sets.split(',')) for (const clip of ['idle', 'walk']) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=${set}&clip=${clip}`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(clip === 'walk' ? 900 : 400);
  const tiles = [];
  for (const [label, cam, tgt] of ANGLES) {
    await page.evaluate(([c, t]) => { const v = window.__tabard.view; v.controls.target.set(...t); v.camera.position.set(...c); v.controls.update(); }, [cam, tgt]);
    await page.waitForTimeout(150);
    tiles.push({ label, b64: (await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64') });
  }
  // contact sheet in the page itself
  await page.setContent(`<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(3,400px);gap:2px;font:14px sans-serif;color:#fff">${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=400 height=400><span style="position:absolute;left:6px;top:4px;background:#000a;padding:2px 6px">${body} ${set} ${clip} · ${t.label}</span></div>`).join('')}</body>`);
  await page.screenshot({ path: `${out}/${body}_${set}_${clip}.png`, fullPage: true });
  console.log('shot', body, set, clip);
}
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
