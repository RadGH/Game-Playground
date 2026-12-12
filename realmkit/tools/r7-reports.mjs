// Realm Kit R7 (copy of r6-reports.mjs writing to shots/r7/) — the owner's reports realmkit 302–315 seen again from their own camera (seed 1, the camera position and
// look each report carried), for before / after pictures.   node realmkit/tools/r6-reports.mjs [tag] [ids…]
// → realmkit/shots/r6/report-<id>-<tag>.jpg
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../shots/r7/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const tag = process.argv[2] || 'after', only = process.argv.slice(3).map(Number);
const R = {
  305: [[16218.9, 78.9, 21248.6], [-0.446, -0.726, 0.523]], 306: [[23009.3, 179.8, 10756.1], [-0.011, -0.886, 0.464]],
  307: [[22927.7, 455.2, 10761.4], [0.938, -0.301, 0.173]], 308: [[22461.7, 163.3, 10914.6], [-0.692, -0.516, 0.504]],
  309: [[22457.9, 161.3, 10916.5], [-0.808, -0.418, 0.416]], 310: [[21001.3, 34.9, 10539.8], [-0.702, -0.509, -0.498]],
  311: [[20096.7, 43.9, 7688.8], [0.751, -0.659, 0.023]], 312: [[20095.5, 30.3, 7654.9], [0.674, -0.226, 0.703]],
  313: [[20106.5, 28.1, 7646.6], [0.58, -0.228, 0.782]], 314: [[18013.1, 34.1, 8193.5], [0.978, -0.181, -0.102]],
  315: [[7861, 771, 20393.4], [-0.528, -0.451, 0.72]],
  // R7: a close look at fall B of 308 (16 m, from the side)
  // R7 (report 305): crossings on seed 1 — the report's own, road2's (64° before) and trail3's (69° before), from 70 m
  // up looking down on the river where the bridge was ([x, z] → the camera set in the page from the ground there)
  3052: [[18116.5, 11880.9], 'look'], 3053: [[18011.5, 23421.7], 'look'],
  3081: [[22430.7 + 0.417 * 45, 128, 10934.5 + 0.909 * 45], [-0.38, -0.3, -0.87]],
};
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: 1366, height: 860 } })).newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto('http://localhost:8401/realmkit/?seed=1&time=15&day=0&clock=0&wx=cloudy');
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
await page.evaluate(() => { const p = document.getElementById('panel'); if (p && !p.hidden) document.getElementById('panel-btn').click(); });
for (const [id, [at, look]] of Object.entries(R)) {
  if (only.length && !only.includes(+id)) continue;
  await page.evaluate(([at, l]) => {
    const K = window.realmkit; K.setView('fly');
    if (l === 'look') { const g = window.realm.groundAt(at[0], at[1]), p = [at[0] - 55, g + 75, at[1] - 55], d = [55, -75, 55], n = Math.hypot(...d); at = p; l = d.map(v => v / n); }
    K.camera.position.set(...at); K.ctl.fly.yaw = Math.atan2(-l[0], -l[2]); K.ctl.fly.pitch = Math.asin(l[1]);
  }, [at, look]);
  await page.waitForTimeout(800);
  for (let k = 0; k < 60; k++) { if (await page.evaluate(() => window.realmkit.settled)) break; await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}report-${id}-${tag}.jpg`, type: 'jpeg', quality: 82 });
  console.log('shot', id);
}
console.log('errors', errs.length, errs.slice(0, 3));
await b.close();
