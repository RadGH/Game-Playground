// Realm Kit W4 — the maps at the same spots every run, with the numbers (open time, draw times, long main-thread steps).
//   node realmkit/tools/w4-shots.mjs                 desktop 1366 × 860 (PHONE=1: 390 × 844, touch, 2× pixels)
//   BEFORE=1 BASE=http://localhost:8400/realmkit/    the old map view (the 3D ground from above) at three heights
//   SEED=1 TAG=after OUT=dir
// Shots (→ test-results/realmkit/w4/<tag>[-phone]-<seed>-<name>.jpg) + <tag>…-numbers.json:
//   world        the full map opened (key 2): the whole realm
//   mid          the biggest river's middle at ~10 m a pixel
//   close        a lake shore / river at ~1 m a pixel (the deepest pieces)
//   region       the region map: the land under the middle of the realm framed
//   snow         the highest summit's range at ~12 m a pixel (names on snow)
//   card         a tap on a place: the card with Fly here / Walk here
//   mini-walk    walking, the minimap in the corner;  mini-god  flying, the minimap
//   panel        the Realm panel's map (the same picture, small)
// Takes the machine-wide heavy-job lock (browser guard).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = process.env.OUT || fileURLToPath(new URL('../../test-results/realmkit/w4/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 1), before = !!process.env.BEFORE;
const tag = (process.env.TAG || (before ? 'before' : 'after')) + (phone ? '-phone' : '') + '-' + seed;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
// long main-thread steps (over 50 ms: the browser's own "long task" record), kept with the time they ended
await page.addInitScript(() => { window.__long = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime + e.duration), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch { /* none */ } });
const t0 = Date.now();
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + `?seed=${seed}&time=11` + (process.env.QUERY || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
console.log('ready in', ((Date.now() - t0) / 1000).toFixed(1), 's');
const shot = async name => { await page.screenshot({ path: `${OUT}${tag}-${name}.jpg`, quality: 86 }); console.log('  ', name); };
const ev = (f, a) => page.evaluate(f, a);
const numbers = { ready: +((Date.now() - t0) / 1000).toFixed(1) };

if (before) {
  // the old map view: the 3D ground from above at 3 heights over the middle of the realm
  await ev(() => window.realmkit.setView('top'));
  for (const [name, alt] of [['world', 30000], ['mid', 6000], ['close', 900]]) {
    await ev(a => { window.realmkit.ctl.top.alt = a; }, alt);
    await page.waitForTimeout(600); await page.waitForFunction(() => window.realmkit.ground.settled, null, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(1500); await shot(name);
  }
} else {
  await page.waitForTimeout(3000);              // the far levels drawn ahead after the loading screen (maps.prefetch)
  const sharp = async (ms = 30000) => { await page.waitForFunction(() => { const M = window.realmkit.maps; return M.stats.sharpMs > 0 && !M.busy; }, null, { timeout: ms }).catch(() => console.log('   (not sharp in time)')); await page.waitForTimeout(250); };
  const longSince = async t => ev(t => window.__long.filter(([end]) => end >= t), t);
  const now = () => ev(() => performance.now());
  // ---- open the map with the key, as a player would
  let tA = await now();
  await page.keyboard.press('Digit2');
  await sharp();
  const st0 = await ev(() => ({ ...window.realmkit.maps.stats }));
  numbers.open = { openMs: st0.openMs, sharpMs: st0.sharpMs, drawMs: st0.drawMs, placeMs: st0.placeMs, longTasks: await longSince(tA) };
  await shot('world');
  // ---- the spots, found in the realm
  const spots = await ev(() => {
    const R = window.realm, W = R.water, F = R.features;
    const riv = F.filter(f => f.kind === 'river').sort((a, b) => b.size - a.size)[0];
    const lk = W.lakes.filter(l => !l.dry).sort((a, b) => b.area - a.area)[0];
    const shore = lk ? lk.ring[Math.floor(lk.ring.length / 3)] : [riv.x, riv.z];
    const S = R.size, mid = f => f.x > S * 0.15 && f.z > S * 0.15 && f.x < S * 0.85 && f.z < S * 0.85;
    // snow: the highest summit away from the edge (or a frozen land's middle)
    const summit = F.find(f => f.kind === 'land' && f.province === 'frost-wastes') || F.filter(f => f.kind === 'summit' && mid(f)).sort((a, b) => b.y - a.y)[0];
    const land = F.filter(f => f.kind === 'land').sort((a, b) => b.size - a.size)[0];
    // dry ground near the land's middle (to walk on)
    let dry = [land.x, land.z];
    for (let k = 0; k < 400; k++) { const a = k * 2.4, r = k * 25, x = land.x + Math.cos(a) * r, z = land.z + Math.sin(a) * r; if (R.waterAt(x, z) === null && R.heightAt(x, z, 8) > 2) { dry = [x, z]; break; } }
    return { riv: [riv.x, riv.z], shore, summit: summit ? [summit.x, summit.z] : shore, land: [land.x, land.z], dry };
  });
  const go = async (name, [x, z], mpp) => {
    tA = await now();
    await ev(([x, z, mpp]) => window.realmkit.maps.full.go({ x, z, mpp }), [x, z, mpp]);
    await sharp(40000);
    const st = await ev(() => ({ ...window.realmkit.maps.stats }));
    numbers[name] = { mpp, sharpMs: st.sharpMs, drawMs: st.drawMs, drawMax: st.drawMax, placeMs: st.placeMs, tileMs: Math.round(st.tileMs), tiles: st.tiles, longTasks: await longSince(tA) };
    await shot(name);
  };
  await go('mid', spots.riv, 10);
  await go('close', spots.shore, 1);
  await go('snow', spots.summit, phone ? 22 : 14);
  // ---- panning at the region zoom: drag for ~1.5 s, the worst draw and any long step
  await ev(() => { window.realmkit.maps.stats.drawMax = 0; });
  tA = await now();
  if (phone) {
    const cdp = await page.context().newCDPSession(page);
    for (let k = 0; k < 3; k++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y: 600 }] });
      for (let s = 1; s <= 20; s++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 300 - s * 10, y: 600 - s * 12 }] }); await page.waitForTimeout(16); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    // a pinch out and in
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 160, y: 420, id: 1 }, { x: 230, y: 420, id: 2 }] });
    for (let s = 1; s <= 15; s++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 160 - s * 5, y: 420, id: 1 }, { x: 230 + s * 5, y: 420, id: 2 }] }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(700, 450); await page.mouse.down();
    for (let s = 1; s <= 90; s++) { await page.mouse.move(700 - s * 4, 450 - s * 2); await page.waitForTimeout(16); }
    await page.mouse.up();
    for (let k = 0; k < 8; k++) { await page.mouse.wheel(0, k < 4 ? -240 : 240); await page.waitForTimeout(60); }
  }
  await page.waitForTimeout(300);
  numbers.pan = { drawMax: (await ev(() => window.realmkit.maps.stats.drawMax)), longTasks: await longSince(tA) };
  // ---- the region map
  tA = await now();
  await ev(([x, z]) => { const M = window.realmkit.maps.full; M.go({ x, z, mpp: 20 }); M.region(x, z); }, spots.land);
  await sharp(40000);
  numbers.region = { ...(await ev(() => ({ mpp: +window.realmkit.maps.full.view.mpp.toFixed(1), sharpMs: window.realmkit.maps.stats.sharpMs }))), longTasks: await longSince(tA) };
  await shot('region');
  // ---- a tap on a place: the card
  await ev(([x, z]) => window.realmkit.maps.full.go({ x, z, mpp: 12 }), spots.riv);
  await sharp();
  const tapAt = phone ? [195, 380] : [683, 400];
  if (phone) await page.touchscreen.tap(...tapAt); else await page.mouse.click(...tapAt);
  await page.waitForTimeout(400);
  await shot('card');
  // ---- back to the 3D view with 2 again (as it was), then the minimap walking and flying
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  numbers.closedTo = await ev(() => window.realmkit.ctl.mode);
  await ev(([x, z]) => window.realmkit.setView('walk', [x, z]), spots.dry);
  await page.waitForTimeout(1500); await page.waitForFunction(() => window.realmkit.settled, null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(2500);
  await shot('mini-walk');
  await ev(() => window.realmkit.setView('fly'));
  await page.waitForTimeout(1500); await page.waitForFunction(() => window.realmkit.settled, null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(2500);
  await shot('mini-god');
  // ---- the panel's map
  await ev(() => document.querySelector('#panel-btn').click());
  await page.waitForTimeout(2500);
  await shot('panel');
}
numbers.errors = errs;
writeFileSync(`${OUT}${tag}-numbers.json`, JSON.stringify(numbers, null, 1));
console.log(JSON.stringify(numbers, null, 1));
await browser.close();
