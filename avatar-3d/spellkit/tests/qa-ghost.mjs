// Pictures of the ghost weapons (Oathwild report #199): each ghost_* visual of prototypes/oathwild/data/spell-visuals.json
// played in the Spell Lab on its stepped clock (lab.manual / lab.advance) the way Oathwild plays it — kit.ghost falls
// onto the ground point over `fall` seconds, the impact goes off as it lands — caught falling, landing and fading.
//   node avatar-3d/spellkit/tests/qa-ghost.mjs   → test-results/spellkit-ghost/<visual>-<ms>.png   (dev server 8401)
//   OUT_DIR=<folder>/ ONLY=ghost_hammer,… to choose where and which
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const out = process.env.OUT_DIR || fileURLToPath(new URL('../../../test-results/spellkit-ghost/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
const errors = []; page.on('pageerror', e => errors.push(e.message));
const FALL = 0.4;
for (const v of (process.env.ONLY || 'ghost_hammer,ghost_hammer_big,ghost_sword_strike,ghost_mace_strike,ghost_axe_slam,ghost_sword_slash').split(',')) {
  await page.goto(`http://localhost:8401/avatar-3d/spellkit/index.html?spell=${v}&bare=1`);
  await page.waitForFunction(() => window.__lab?.ready, null, { timeout: 120000 });
  await page.evaluate(([id, fall]) => {
    const L = window.__lab, k = L.kit; L.manual(true); L.view([7, 3.5, 1.5], [0, 2.2, 7.5]);
    const at = new L.THREE.Vector3(0, L.heightAt(0, 7.5), 7.5);
    k.ghost(at, id, { fall, dir: new L.THREE.Vector3(0, 0, 1) });
    k.wait(fall).then(() => k.impact(at.clone().setY(at.y + 0.3), id, { radius: 4 }));
  }, [v, FALL]);
  let t = 0;
  for (const ms of [150, 300, 420, 600, 900]) {
    await page.evaluate(go => window.__lab.advance(go), ms / 1000 - t); t = ms / 1000;
    await page.waitForTimeout(60);
    await page.evaluate(() => window.__lab.advance(1 / 60));
    await page.screenshot({ path: `${out}${v}-${ms}.png`, clip: { x: 0, y: 70, width: 540, height: 530 } });
  }
}
await browser.close();
if (errors.length) { console.error(errors); process.exit(1); }
console.log('pictures in', out);
