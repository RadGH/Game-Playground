// Holding a pole weapon (staff / spear / two-hander) while idling, walking and running: the arm must never snap (most a
// right-arm bone turns in one 1/60 s frame, vs the same clip empty-handed). The upright look: tests/qa-pole-shots.mjs.
// Owner 2026-11-29: 1h spear "suddenly snaps backward at the end of the loop" (it was 39° in one frame in the run clip).
//   node avatar-3d/tabard/tests/qa-pole-walk.mjs      (dev server 8401 must be up)  — exits 1 on a snap
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', e => console.log('pageerror', e.message));
await page.goto('http://localhost:8401/avatar-3d/tabard/index.html?tab=dress');
await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
const res = await page.evaluate(async () => {
  const { createTabard } = await import('./js/tabard.js');
  const THREE = await import('three');
  const out = {}, watch = ['upperarm_r', 'lowerarm_r', 'hand_r'];
  for (const body of ['male', 'female']) for (const clip of ['idle', 'walk', 'run']) for (const items of [[], ['fal:guard-spear']]) {
    const t = await createTabard({ body, items, clip: 'idle', calm: 0.35 });
    t.play(clip, 0); for (let i = 0; i < 30; i++) t.update(1 / 60);
    let prev = null, worst = 0;
    for (let f = 0; f < 240; f++) {
      t.update(1 / 60); t.group.updateMatrixWorld(true);
      const s = watch.map(n => t.bones[n].getWorldQuaternion(new THREE.Quaternion()));
      if (prev) worst = Math.max(worst, ...s.map((q, i) => q.angleTo(prev[i]) * 57.3));
      prev = s;
    }
    out[`${body} ${clip} ${items[0] ? 'spear' : 'empty'}`] = +worst.toFixed(1);
    t.dispose?.();
  }
  return out;
});
console.log('most a right-arm bone turns in one frame (degrees):', JSON.stringify(res));
let bad = 0;
for (const k of Object.keys(res)) if (k.endsWith('spear')) {
  const e = res[k.replace('spear', 'empty')];
  if (res[k] > Math.max(12, e * 1.5)) { bad++; console.log('SNAP:', k, res[k], 'vs empty', e); }
}
await browser.close();
process.exit(bad ? 1 : 0);
