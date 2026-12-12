// Realm Kit look fix (2026-12-12): pale blue-white blotches on meadows. The same camera spots before and after, each with
// the ground's weather layers alone (?debug=weather: red wet ground, green lying snow, blue puddles) and the weather
// numbers at the spot:
//   farhaul  — Farhaul's Landing meadow (a new debug world, seed 4242), the view of tools/h10-check's landing shots
//   meadow   — a Realm Kit seed 1 meadow (open grass near the middle)
//   snow     — a snowy mountain (the highest ground with snow lying on it, seed 1)
//   road     — a generated road on flat ground (seed 1): puddles still stand on it
//   river    — a river bank (seed 1)
// The Realm Kit spots run with live weather at a fixed day + hour (wx=live&day=3&time=11) so it is raining or has
// rained somewhere; WX=rain forces rain everywhere (the worst case for puddles).
//   node realmkit/tools/blotch-shots.mjs [--phone] [--tag before|after] [--only farhaul,meadow,road,snow,river] [--wx rain] [--seed 1]
// → realmkit/shots/blotch/<tag>-<desk|phone>-<spot>[-debug].jpg + numbers-<tag>-<desk|phone>.json
// Takes the heavy-job lock (Playwright is hooked).
import { chromium } from 'playwright';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = has('phone'), dev = phone ? 'phone' : 'desk', tag = opt('tag', 'after'), wx = opt('wx', 'live');
const rkSeed = +opt('seed', 1), sTag = rkSeed === 1 ? '' : '-s' + rkSeed;
const only = opt('only', 'farhaul,meadow,road,snow,river').split(',');
const OUT = fileURLToPath(new URL('../shots/blotch/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const N = { phone, tag, wx, errors: [], spots: {} };
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const opts = phone ? { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } };
const watch = page => {
  page.on('console', m => { if (m.type() === 'error') N.errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => N.errors.push('PAGEERROR ' + e.message));
};
const wait = (page, ms) => page.waitForTimeout(ms);
/** The ground material(s) of the scene (the one with the weather picture) → set its debug view. */
const setDebug = (page, v, scenePath) => page.evaluate(([v, sp]) => {
  const scene = sp.split('.').reduce((o, k) => o?.[k], window);
  let n = 0;
  scene.traverse(o => { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) if (m?.uniforms?.uDebug && m.uniforms.uCovDom) { m.uniforms.uDebug.value = v; n++; } });
  return n;
}, [v, scenePath]);

// ------------------------------------------------------------------------------------------------ Farhaul's Landing
async function farhaul() {
  const profile = `test-results/farhaul/profile-blotch-${dev}`;
  rmSync(profile, { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(profile, opts);
  const page = ctx.pages()[0] || await ctx.newPage(); watch(page);
  const S = () => page.evaluate(() => window.gameEye.state());
  const tap = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
  try {
    await page.goto('http://localhost:8401/prototypes/farhaul/?debug=1');
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
    await wait(page, 500);
    await tap('[data-act=new]'); await page.waitForSelector('.fa-new');
    await page.locator('.fa-new input').fill('4242');
    await tap('[data-act=start]');
    await wait(page, 800);
    if (await page.locator('.gdlg-ok').count()) await page.locator('.gdlg-ok').first().click();
    for (let k = 0; k < 200 && (await S()).mode !== 'play'; k++) await wait(page, 2500);
    for (let k = 0; k < 40 && !(await S()).settled; k++) await wait(page, 500);
    log('farhaul playing');
    const T = await page.evaluate(() => { const t = window.gameEye.app.world.realm.startTown(); return { x: t.x, z: t.z, yaw: t.yaw }; });
    const townPt = (lx, lz) => { const c = Math.cos(T.yaw), s = Math.sin(T.yaw); return [T.x + lx * c + lz * s, T.z - lx * s + lz * c]; };
    const view = townPt(30, 5), look = townPt(-26, -10);
    const settle = async (ms = 1200) => {
      for (let k = 0; k < 160; k++) { if (await page.evaluate(() => { const w = window.gameEye.app.world; return w.settled && !w.editLayer?.busy && w.ground.settled && w.trees.settled; })) break; await wait(page, 250); }
      await wait(page, ms);
    };
    await page.evaluate(async ([x, z, f, pitch, dist]) => {
      const app = window.gameEye.app, w = app.world; w.placeWalker([x, w.realm.groundAt(x, z), z], { face: f });
      w.ctl.walker.camPitch = pitch; w.ctl.walker.camDist = dist;
      await app.link.send('move', { at: [x, w.realm.groundAt(x, z), z] });
    }, [view[0], view[1], look, -0.5, phone ? 34 : 28]);
    await settle(2500);
    await page.evaluate(() => window.gameEye.app.world.towns.update(window.gameEye.app.world.camera));
    await wait(page, 2500);
    N.spots.farhaul = { at: view.map(Math.round), weather: await page.evaluate(() => window.gameEye.app.world.weather.stats()) };
    log('farhaul weather', JSON.stringify(N.spots.farhaul.weather));
    await page.screenshot({ path: `${OUT}${tag}-${dev}-farhaul.jpg`, type: 'jpeg', quality: 88 });
    N.spots.farhaul.debugMats = await setDebug(page, 5, 'gameEye.app.world.scene');
    await wait(page, 600);
    await page.screenshot({ path: `${OUT}${tag}-${dev}-farhaul-debug.jpg`, type: 'jpeg', quality: 88 });
  } finally { await ctx.close(); }
}

// ------------------------------------------------------------------------------------------------ Realm Kit seed 1
async function realmkit(spots) {
  const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage(); watch(page);
  try {
    await page.goto(`http://localhost:8401/realmkit/?seed=${rkSeed}&size=8192&time=11&day=3&clock=0&wx=${wx}&fauna=0&edits=0`);
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
    await page.evaluate(() => { const p = document.getElementById('panel'); if (p && !p.hidden) document.getElementById('panel-btn').click(); });
    log('realmkit ready');
    const settle = async (ms = 1500) => {
      await wait(page, 600);
      for (let k = 0; k < (phone ? 240 : 80); k++) { if (await page.evaluate(() => window.realmkit.settled)) break; await wait(page, 300); }
      await wait(page, phone ? ms * 3 : ms);
      await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (/No thanks/.test(b.textContent) && b.offsetParent) b.click(); });
    };
    const camAt = (p, t) => page.evaluate(([p, t]) => {
      const K = window.realmkit; if (K.maps?.full.isOpen) K.closeMap(); if (K.ctl.mode !== 'fly') K.setView('fly');
      K.camera.position.set(...p); K.ctl.fly.yaw = Math.atan2(-(t[0] - p[0]), -(t[2] - p[2])); K.ctl.fly.pitch = Math.atan2(t[1] - p[1], Math.hypot(t[0] - p[0], t[2] - p[2]));
    }, [p, t]);
    // the spots (found once, the same every run: same seed, same search)
    const P = await page.evaluate(() => {
      const R = window.realm, S = R.size, so = R.newSurfaceOut();
      const at = (x, z) => { const h = R.heightAt(x, z); R.surfaceAt(x, z, h, 0, so); return { h, ...so }; };
      const out = {};
      // a meadow: open, gentle, grass (no trees, town, road or water within 40 m)
      search: for (let r = 200; r < 3000; r += 60) for (let k = 0; k < 32; k++) {
        const a = k / 32 * 6.283 + r * 0.011, cx = S / 2 + Math.cos(a) * r, cz = S / 2 + Math.sin(a) * r;
        let lo = 1e9, hi = -1e9, ok = true;
        for (let i = -40; i <= 40 && ok; i += 10) for (let j = -40; j <= 40 && ok; j += 10) {
          if (R.waterAt(cx + i, cz + j) !== null) { ok = false; break; }
          const s = at(cx + i, cz + j), n = R.netAt(cx + i, cz + j); if (s.town > 0.02 || n.road < 30 || s.trees > 30) ok = false; lo = Math.min(lo, s.h); hi = Math.max(hi, s.h);
        }
        if (ok && hi - lo < 5) { out.meadow = [cx, cz]; break search; }
      }
      // a snowy mountain: the highest ground found on a coarse sweep
      let best = -1e9; for (let x = 200; x < S - 200; x += 96) for (let z = 200; z < S - 200; z += 96) { const h = R.heightAt(x, z); if (h > best) { best = h; out.snow = [x, z]; } }
      // a river bank: a point on a river near the middle
      let bd = 1e9; for (const rv of R.water.rivers) { if (!rv.wet) continue; for (const q of rv.pts) { const d = Math.hypot(q.x - S / 2, q.z - S / 2); if (d < bd && (q.w || 0) > 8 && q.x > 300 && q.z > 300 && q.x < S - 300 && q.z < S - 300) { bd = d; out.river = [q.x, q.z]; } } }
      // a generated road on flat ground (puddles still stand in its ruts)
      let rd = 1e9; for (const r of R.roads()) { const p = r.pts; for (let i = 0; i + 4 < p.length; i += 4) { const x = p[i], z = p[i + 1]; if (p[i + 3] !== 0 || R.waterAt(x, z) !== null) continue; const d = Math.hypot(x - S / 2, z - S / 2); if (d < rd && Math.abs(R.heightAt(x + 6, z) - R.heightAt(x - 6, z)) < 0.4 && Math.abs(R.heightAt(x, z + 6) - R.heightAt(x, z - 6)) < 0.4) { rd = d; out.road = [x, z]; } } }
      return out;
    });
    log('spots', JSON.stringify(P));
    const views = {
      meadow: P.meadow && (g => [[P.meadow[0] - 60, g + 6, P.meadow[1] - 10], [P.meadow[0] + 20, g, P.meadow[1] + 5]]),
      snow: P.snow && (g => [[P.snow[0] - 260, g + 60, P.snow[1] - 160], [P.snow[0], g - 20, P.snow[1]]]),
      road: P.road && (g => [[P.road[0] - 14, g + 5, P.road[1] - 10], [P.road[0], g, P.road[1]]]),
      river: P.river && (g => [[P.river[0] - 40, g + 7, P.river[1] - 25], [P.river[0], g, P.river[1]]]),
    };
    for (const name of spots) {
      if (!views[name]) { log('no spot', name); N.spots[name] = null; continue; }
      const [x, z] = P[name], g = await page.evaluate(([x, z]) => window.realm.groundAt(x, z), [x, z]);
      const [p, t] = views[name](g);
      await camAt(p, t); await settle();
      N.spots[name] = { at: [x, z].map(Math.round), weather: await page.evaluate(() => window.realmkit.weather?.stats?.() ?? null) };
      log(name, JSON.stringify(N.spots[name]));
      await setDebug(page, 0, 'realmkit.scene'); await wait(page, 400);
      await page.screenshot({ path: `${OUT}${tag}-${dev}-${name}${sTag}${wx === 'live' ? '' : '-' + wx}.jpg`, type: 'jpeg', quality: 88 });
      await setDebug(page, 5, 'realmkit.scene'); await wait(page, 600);
      await page.screenshot({ path: `${OUT}${tag}-${dev}-${name}${sTag}${wx === 'live' ? '' : '-' + wx}-debug.jpg`, type: 'jpeg', quality: 88 });
      await setDebug(page, 0, 'realmkit.scene');
    }
  } finally { await browser.close(); }
}

try {
  if (only.includes('farhaul')) await farhaul();
  const rk = only.filter(s => s !== 'farhaul');
  if (rk.length) await realmkit(rk);
} catch (e) { N.errors.push('RUN ' + e.message); console.error(e); }
writeFileSync(`${OUT}numbers-${tag}-${dev}.json`, JSON.stringify(N, null, 1));
log('errors', N.errors.length, N.errors.slice(0, 5));
process.exit(0);
