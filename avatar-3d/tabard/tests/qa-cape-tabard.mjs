// Cape over a tabard (owner round G1, 2026-12-03; ref agent/refs/owner-g-5.png): with a cape worn, the tabard's hanging
// back flap is left off (js/tabard.js capeRule). Pictures of the Stag herald outfit on both bodies, back / side / front,
// "before" (the back flap forced on again, as it was) and "after"; and checks that the back flap is hidden only while a
// cape shows, the front flap always shows. Shots: shots/cape-tabard/.
//   node avatar-3d/tabard/tests/qa-cape-tabard.mjs     (dev server 8401; takes the browser lock)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const OUT = new URL('../shots/cape-tabard/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const VIEWS = [['back', [0.15, 1.3, -3.0]], ['side', [-2.6, 1.3, -1.2]], ['front', [0.4, 1.3, 3.0]]];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 300, height: 420 } });
page.on('pageerror', e => console.log('pageerror', e.message));
let bad = false;
const tiles = [];
for (const body of ['male', 'female']) {
  await page.goto(`http://localhost:8401/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=stagherald`);
  await page.waitForFunction(() => window.__tabard?.ready && window.__tabard.actors?.[0], null, { timeout: 120000 });
  const flapsShown = () => page.evaluate(() => {
    const a = window.__tabard.actors[0], out = { front: 0, back: 0 };
    a.group.traverse(o => { if (o.isMesh && o.userData.flapPart) { let v = true; for (let p = o; p; p = p.parent) if (p.visible === false) v = false; if (v) out[o.userData.flapPart]++; } });
    return out;
  });
  const withCape = await flapsShown();
  await page.evaluate(() => window.__tabard.actors[0].setDisplay({ showCape: false }));
  const noCape = await flapsShown();
  await page.evaluate(() => window.__tabard.actors[0].setDisplay({ showCape: true }));
  const again = await flapsShown();
  const ok = withCape.back === 0 && withCape.front > 0 && noCape.back > 0 && noCape.front > 0 && again.back === 0;
  console.log(body, 'flaps shown — cape on:', JSON.stringify(withCape), 'cape hidden:', JSON.stringify(noCape), 'cape on again:', JSON.stringify(again), ok ? 'OK' : 'FAIL');
  if (!ok) bad = true;
  for (const when of ['before', 'after']) {
    await page.evaluate(when => {
      const a = window.__tabard.actors[0];
      a.group.traverse(o => { if (o.userData.flapPart === 'back') o.visible = when === 'before' ? true : false; });
      a.group.rotation.y = 0; a.play('idle', 0); a.update(0.6); window.__tabard.__freeze = true;
    }, when);
    for (const [view, from] of VIEWS) {
      await page.evaluate(({ from }) => { const v = window.__tabard.view; v.controls.target.set(0, 1.0, 0); v.camera.position.set(...from); v.controls.update(); }, { from });
      await page.waitForTimeout(250);
      tiles.push({ label: `${body} ${when} ${view}`, png: (await page.locator('#stage canvas').first().screenshot()).toString('base64') });
    }
  }
}
const sheet = await browser.newPage({ viewport: { width: 6 * 230, height: 2 * 340 } });
await sheet.setContent(`<body style="margin:0;background:#14171d;display:grid;grid-template-columns:repeat(6,230px);font:12px sans-serif;color:#eee">${tiles.map(t => `<figure style="margin:0;padding:2px"><img src="data:image/png;base64,${t.png}" style="width:226px;height:316px;display:block;object-fit:cover"><figcaption>${t.label}</figcaption></figure>`).join('')}</body>`);
await sheet.screenshot({ path: new URL('stag_herald_before_after.png', OUT).pathname.replace(/^\/([A-Z]:)/, '$1'), fullPage: true });
console.log(bad ? 'CAPE + TABARD: FAIL' : 'CAPE + TABARD: OK');
await browser.close();
process.exitCode = bad ? 1 : 0;
