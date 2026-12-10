// Realm Kit — the owner's 2026-12-10 spots (S2c), the same camera every run, so before / after line up:
//   node realmkit/tools/s2c-shots.mjs [only,these]     TAG=after (default) · BASE=https://games.radgh.com/playground/realmkit/ (the
//   published build: "before") · PHONE=1 · OUT=dir (default test-results/realmkit/s2c/)
// Spots (seed 1): far alpine mountains, the desert oasis by the sea and its dry wash, a savanna oasis from 700 / 300 /
// 150 m up (the trees from above), a red canyon from its floor, a canyon lake from above (map view), a river from
// above, a mountain sheet seen from afar. The poses come from fixed numbers (not the realm's own lists), so a build with
// different rivers still looks at the same spot. Takes the machine-wide heavy-job lock (the browser guard).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = process.env.OUT || fileURLToPath(new URL('../../test-results/realmkit/s2c/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, tag = process.env.TAG || 'after';
// [name, camera x, z, height above the ground, look-at x, z, pitch]
const SPOTS = [
  ['alpine-far', 26558, 5442, 900, 26558, -2000, -0.08],
  ['alpine-sheet', 21000, 9000, 1400, 26000, 2000, -0.12],
  ['desert-wash', 28200, 28200, 380, 28900, 31200, -0.36],
  ['desert-oasis', 28600, 31300, 230, 29024, 31968, -0.5],
  ['desert-oasis-near', 28800, 31700, 90, 29024, 31968, -0.35],
  ['oasis-700', 25312, 30036, 700, 25312, 29536, -1.05],
  ['oasis-300', 25312, 29836, 300, 25312, 29536, -0.75],
  ['oasis-150', 25312, 29736, 150, 25312, 29536, -0.6],
  ['trees-top', 24400, 29000, 420, 24400, 28600, -1.25],
  ['canyon-floor', 25716, 22862, 14, 23755, 26190, 0.1],
  ['canyon-lake', 18144, 18900, 1500, 18144, 18656, -1.45],
  ['river-top', 24807, 6109, 900, 24807, 6009, -1.5],
];
const only = process.argv[2] ? process.argv[2].split(',') : null;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + '?seed=1&size=32768');
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 240000 });
for (const [name, x, z, alt, tx, tz, pitch] of SPOTS) {
  if (only && !only.includes(name)) continue;
  await page.evaluate(([x, z, alt, tx, tz, pitch]) => {
    const K = window.realmkit;
    K.setView('fly'); K.ctl.setMode('fly', [x, z]);
    K.camera.position.set(x, Math.max(0, K.realm.heightAt(x, z, 8)) + alt, z);
    K.ctl.fly.yaw = Math.atan2(-(tx - x), -(tz - z)); K.ctl.fly.pitch = pitch;
  }, [x, z, alt, tx, tz, pitch]);
  await page.waitForTimeout(1500);
  for (let k = 0; k < 60; k++) { if (await page.evaluate(() => window.realmkit.settled)) break; await page.waitForTimeout(500); }
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}${tag}-${name}.jpg`, type: 'jpeg', quality: 82 });
  console.log(name);
}
console.log('errors', errs.length); for (const e of errs.slice(0, 10)) console.log('  ', e);
await browser.close();
