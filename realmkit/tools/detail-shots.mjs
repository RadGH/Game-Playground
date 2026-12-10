// Realm Kit — the ground detail (S2b) at each kind of place: a meadow, a forest floor, an alpine slope, a desert, a river
// bank, the taiga. For each: a NEAR shot (walk view, the traveller in the grass) and a MID shot (low god-view flight,
// ~35 m up). Same spots every run for a seed, so ?detail=0 gives the before pictures.
//   node realmkit/tools/detail-shots.mjs ["?query"]      TAG=before|after (default after), PHONE=1 phone-sized,
//   KINDS=meadow,forest only those; prints each spot, the frame time there (median of 30 drawn frames) and errors.
// Pictures: test-results/realmkit/detail/<tag>-<kind>-near.jpg / -mid.jpg. Takes the machine-wide heavy-job lock.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../../test-results/realmkit/detail/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, tag = (process.env.TAG || 'after') + (phone ? '-phone' : '');
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ' ' + m.text().slice(0, 300)); });
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + (process.argv[2] || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 240000 });
const spots = await page.evaluate(() => {
  const R = window.realm, S = R.size, so = R.newSurfaceOut();
  const KIND = {
    meadow: b => b === 'meadow', forest: b => /temperate_(deciduous|mixed)|elder_grove/.test(b), alpine: b => b === 'alpine_treeline' || b === 'mountain_rock',
    desert: b => /sand_desert|badlands|desert_xeric|ruin_desert/.test(b), taiga: b => b === 'boreal_taiga',
  };
  const best = {}, mid = [S / 2, S / 2];
  const steepAt = (x, z) => { const e = 2, h = R.heightAt(x, z, 4); return 1 - 1 / Math.hypot((R.heightAt(x + e, z, 4) - h) / e, 1, (R.heightAt(x, z + e, 4) - h) / e); };
  for (let z = 1500; z < S - 1500; z += 230) for (let x = 1500; x < S - 1500; x += 230) {
    const h = R.heightAt(x, z, 4), st = steepAt(x, z); R.surfaceAt(x, z, h, st, so);
    if (so.water > h - 0.5) continue;
    const d = Math.hypot(x - mid[0], z - mid[1]);
    for (const [k, f] of Object.entries(KIND)) {
      if (!f(so.biome)) continue;
      if (k === 'alpine' ? st < 0.06 || st > 0.3 : st > 0.12) continue;
      if (k === 'forest' && so.trees < 30) continue;
      if (k === 'taiga' && (so.trees < 8 || so.trees > 35)) continue;     // the edge of a stand: the camera not inside a tree
      // face uphill: the camera behind the traveller then stands on the low side, never inside the slope
      const gx = R.heightAt(x + 6, z, 4) - R.heightAt(x - 6, z, 4), gz = R.heightAt(x, z + 6, 4) - R.heightAt(x, z - 6, 4);
      if (!best[k] || d < best[k].d) best[k] = { x, z, d, biome: so.biome, yaw: Math.atan2(-gx, -gz) };
    }
  }
  // a river bank: a wet river 15 m+ wide, standing 6 m out from its edge on dry land, looking along the water
  for (const rv of R.water.rivers) {
    if (!rv.wet || best.riverbank) continue;
    for (let i = 20; i < rv.pts.length - 20; i += 15) {
      const p = rv.pts[i], q = rv.pts[i + 1]; if (p.w < 15) continue;
      const dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
      for (const sgn of [1, -1]) {
        const x = p.x + nx * sgn * (p.w / 2 + 6), z = p.z + nz * sgn * (p.w / 2 + 6), h = R.heightAt(x, z, 4);
        if (R.waterAt(x, z) !== null) continue;
        R.surfaceAt(x, z, h, 0, so);
        if (/desert|sand|badlands/.test(so.biome)) continue;
        best.riverbank = { x, z, biome: so.biome, yaw: Math.atan2(-dx, -dz) + sgn * 0.5 }; break;
      }
      if (best.riverbank) break;
    }
  }
  return best;
});
const want = process.env.KINDS ? process.env.KINDS.split(',') : ['meadow', 'forest', 'alpine', 'desert', 'riverbank', 'taiga'];
const settle = async () => { for (let k = 0; k < 60; k++) { if (await page.evaluate(() => window.realmkit.settled)) break; await page.waitForTimeout(400); } await page.waitForTimeout(1500); };
const frameMs = () => page.evaluate(async () => {
  const K = window.realmkit, gl = K.renderer.getContext(), px = new Uint8Array(4), ms = [];
  for (let i = 0; i < 30; i++) { const t0 = performance.now(); K.shadows.update(K.camera); K.renderer.render(K.scene, K.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t0); await new Promise(r => requestAnimationFrame(r)); }
  ms.sort((a, b) => a - b); return +ms[15].toFixed(1);
});
for (const k of want) {
  const s = spots[k]; if (!s) { console.log(k, 'no such place in this realm'); continue; }
  // near: walking, the camera a little lower than usual so the grass fills the foreground
  await page.evaluate(s => { const K = window.realmkit; K.setView('fly'); K.ctl.fly.yaw = s.yaw; K.setView('walk', [s.x, s.z]); K.ctl.walker.camYaw = s.yaw; K.ctl.walker.yaw = s.yaw; K.ctl.walker.camPitch = -0.16; }, s);
  await page.waitForTimeout(1200); await settle();
  const near = await frameMs();
  await page.screenshot({ path: `${OUT}${tag}-${k}-near.jpg`, type: 'jpeg', quality: 82 });
  // mid: low flight, ~35 m over the ground, looking ahead and down
  await page.evaluate(s => { const K = window.realmkit; K.setView('fly'); const g = Math.max(0, K.realm.heightAt(s.x, s.z, 4)); K.camera.position.set(s.x + Math.sin(s.yaw) * 40, g + 35, s.z + Math.cos(s.yaw) * 40); K.ctl.fly.yaw = s.yaw; K.ctl.fly.pitch = -0.3; }, s);
  await page.waitForTimeout(800); await settle();
  const mid = await frameMs();
  await page.screenshot({ path: `${OUT}${tag}-${k}-mid.jpg`, type: 'jpeg', quality: 82 });
  const st = await page.evaluate(() => { const d = window.realmkit.detail; return d ? { drawn: d.stats.drawn, draws: d.stats.meshes, grassDraws: d.cover.drawn, slots: d.cover.stats.slots, tileMs: Math.round(d.stats.tileMs), rebuildMs: +(d.stats.worstMs || 0).toFixed(1) } : null; });
  console.log(k, s.biome, Math.round(s.x), Math.round(s.z), 'frame near', near, 'ms, mid', mid, 'ms', JSON.stringify(st));
}
console.log('errors', errs.length); for (const e of errs.slice(0, 10)) console.log('  ', e);
await browser.close();
