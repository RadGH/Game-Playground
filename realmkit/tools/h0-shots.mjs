// Realm Kit H0 (2026-12-11) — small realms in the browser: for each seed, the whole map with the rings drawn, the start
// town on foot, each fantasy province from the ground (Crystal Fields, Glowroot Wilds); page ready time; 0 errors.
//   node realmkit/tools/h0-shots.mjs     SEEDS=1,2,3  PHONE=1 (390 × 844, Low)  SIZE=8192  ONLY=map,start,crystal,glow
//   OUT_DIR=<folder> writes there instead (the H2 leftovers' after pictures: shots/h2-fixes/)
// → realmkit/shots/h0/s<seed>[-phone]-<spot>.jpg + info[-phone].json. Takes the heavy-job lock (Playwright).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = process.env.OUT_DIR ? process.env.OUT_DIR.replace(/[/]?$/, '/') : fileURLToPath(new URL('../shots/h0/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, size = +(process.env.SIZE || 8192);
const seeds = (process.env.SEEDS || '1,2,3').split(',').map(Number);
const only = process.env.ONLY ? process.env.ONLY.split(',') : null, want = k => !only || only.includes(k);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 400)); });
const info = { phone, size, seeds: {}, errors: errs };
const settle = async (ms = 1500) => {
  await page.waitForTimeout(700);
  for (let k = 0; k < 60; k++) { if (await page.evaluate(() => window.realmkit.settled)) break; await page.waitForTimeout(400); }
  await page.waitForTimeout(ms);
};
const camAt = (p, t) => page.evaluate(([p, t]) => {
  const K = window.realmkit; if (K.maps?.full.isOpen) K.closeMap(); if (K.ctl.mode !== 'fly') K.setView('fly');
  K.camera.position.set(...p); K.ctl.fly.yaw = Math.atan2(-(t[0] - p[0]), -(t[2] - p[2])); K.ctl.fly.pitch = Math.atan2(t[1] - p[1], Math.hypot(t[0] - p[0], t[2] - p[2]));
}, [p, t]);
for (const seed of seeds) {
  const tag = `s${seed}${phone ? '-phone' : ''}`, I = info.seeds[seed] = { shots: [] };
  const t0 = Date.now();
  await page.goto(`http://localhost:8401/realmkit/?seed=${seed}&size=${size}&time=11&day=0&clock=0&wx=clear&fauna=0`);
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
  I.readyS = +((Date.now() - t0) / 1000).toFixed(1);
  await page.evaluate(() => { const p = document.getElementById('panel'); if (p && !p.hidden) document.getElementById('panel-btn').click(); });
  const shot = async name => { await page.screenshot({ path: `${OUT}${tag}-${name}.jpg`, type: 'jpeg', quality: 85 }); I.shots.push(`${tag}-${name}.jpg`); console.log('shot', tag, name); };
  // the places: the start town, and the deepest spot of each fantasy province (farthest from its border)
  const P = await page.evaluate(() => {
    const R = window.realm, S = R.size, mid = S / 2, st = R.startTown(), lk = R.shape.lookup();
    const best = {}, so = R.newSurfaceOut(), WANT = { 'crystal-fields': 'crystal_fields', 'glowroot-wilds': 'mushroom_forest' };
    for (let z = 100; z < S; z += 64) for (let x = 100; x < S - 100; x += 64) {
      R.shape.regionAt(x, z, lk); const id = R.L.seeds[lk.id[0]].prov; if (id !== 'crystal-fields' && id !== 'glowroot-wilds') continue;
      if (R.waterAt(x, z) != null) continue;
      const inner = lk.n > 1 ? lk.b[1] : 1e4;
      R.surfaceAt(x, z, R.groundAt(x, z), 0, so);
      const sc = Math.min(inner, 300) - Math.max(0, Math.hypot(x - mid, z - mid) - 4600) * 0.5 + (so.biome === WANT[id] ? 500 : 0);
      if (!best[id] || sc > best[id].sc) best[id] = { x, z, sc, d: Math.round(Math.hypot(x - mid, z - mid)) };
    }
    const towns = R.settlements().map(t => ({ preset: t.preset, start: !!t.start, d: Math.round(Math.hypot(t.x - mid, t.z - mid)), zone: R.zoneAt(t.x, t.z)?.id }));
    return { st: st && { x: st.x, z: st.z, R: st.R, level: st.level, gate: st.gates[0], d: Math.round(Math.hypot(st.x - mid, st.z - mid)) }, best, towns, roadsKm: R.net.stats.roadKm, provinces: [...new Set(R.L.seeds.filter(s => s.inside).map(s => s.prov))] };
  });
  I.places = P;
  if (want('map')) {
    await page.evaluate(() => window.realmkit.setView('top'));
    await page.waitForTimeout(800);
    await page.evaluate(() => document.querySelector('.rk-fullmap [data-fm="world"]')?.click());
    await page.waitForTimeout(4000);
    await shot('map');
  }
  if (want('start') && P.st) {
    // on foot outside the start town's gate, looking in over its middle
    const g = P.st.gate, ox = g.ox || 0, oz = g.oz || 0, l = Math.hypot(ox, oz) || 1;
    const bx = g.x + ox / l * 40, bz = g.z + oz / l * 40, gb = await page.evaluate(([x, z]) => window.realm.groundAt(x, z), [bx, bz]);
    await camAt([bx, gb + 1.8, bz], [P.st.x, P.st.level + 4, P.st.z]);
    await settle(); await shot('start');
  }
  for (const [name, id] of [['crystal', 'crystal-fields'], ['glow', 'glowroot-wilds']]) {
    const b = P.best[id]; if (!b || !want(name)) continue;
    // standing 35 m back from its deepest spot (toward the middle), looking on into it toward the realm's edge
    const a = Math.atan2(b.z - size / 2, b.x - size / 2), cx = b.x - Math.cos(a) * 35, cz = b.z - Math.sin(a) * 35;
    const g = await page.evaluate(([x, z]) => window.realm.groundAt(x, z), [cx, cz]);
    const tx = b.x + Math.cos(a) * 150, tz = b.z + Math.sin(a) * 150, gt = await page.evaluate(([x, z]) => window.realm.groundAt(x, z), [tx, tz]);
    await camAt([cx, g + 1.8, cz], [tx, gt + 4, tz]);
    await settle(); await shot(name);
    I[name] = await page.evaluate(([x, z]) => { const R = window.realm, so = R.newSurfaceOut(); R.surfaceAt(x, z, R.groundAt(x, z), 0, so); return { biome: so.biome, prov: so.prov, holds: R.provinceAt(x, z).holds }; }, [b.x, b.z]);
  }
  console.log(seed, 'ready', I.readyS, 's', JSON.stringify(P.towns));
}
writeFileSync(`${OUT}info${phone ? '-phone' : ''}.json`, JSON.stringify(info, null, 1));
console.log('errors', errs.length, errs.slice(0, 5));
await browser.close();
