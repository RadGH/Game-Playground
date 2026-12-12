// Realm Kit H9 (2026-12-12, Farhaul) — a growing town in a realm, in the browser: an 8 km realm whose start town is the
// House Kit's frontier town (?start=frontier-town&tier=1), seen from one spot at tier 1, grown to tier 3 with the tier-4
// buildings as sites at the frame stage, then tier 5 (towns.setTier / setStage); 0 console errors; the frame time with
// the tier-5 town in view. → realmkit/shots/h9/<desk|phone>-*.jpg + info-<desk|phone>.json. Takes the heavy-job lock.
//   node realmkit/tools/h9-shots.mjs     PHONE=1 (390 × 844, Low)  SEED=4242
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../shots/h9/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 4242), tag = phone ? 'phone' : 'desk';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 400)); });
const info = { phone, seed, steps: [], errors: errs };
try {
  await page.goto(`http://localhost:8401/realmkit/?seed=${seed}&size=8192&start=frontier-town&tier=1&time=11&day=0&clock=0&wx=clear&fauna=0${phone ? '&q=low' : ''}`);
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
  await page.evaluate(() => { const p = document.getElementById('panel'); if (p && !p.hidden) document.getElementById('panel-btn').click(); });
  const st = await page.evaluate(() => { const t = window.realm.startTown(); return { id: t.id, x: t.x, z: t.z, yaw: t.yaw, level: t.level, preset: t.preset, tier: t.tier }; });
  info.town = st;
  // one spot: south-west of the middle, 150 m out, 80 m up, looking at the middle
  const spot = [st.x - 120, st.level + 85, st.z + 140];
  const look = async () => page.evaluate(([p, t]) => {
    const K = window.realmkit; if (K.maps?.full.isOpen) K.closeMap(); if (K.ctl.mode !== 'fly') K.setView('fly');
    K.camera.position.set(...p); K.ctl.fly.yaw = Math.atan2(-(t[0] - p[0]), -(t[2] - p[2])); K.ctl.fly.pitch = Math.atan2(t[1] - p[1], Math.hypot(t[0] - p[0], t[2] - p[2]));
  }, [spot, [st.x, st.level, st.z]]);
  const built = async () => { for (let k = 0; k < 150; k++) { if (await page.evaluate(id => { const s = window.realmkit.towns.towns.find(o => o.t.id === id); return !!s.near && !s.job; }, st.id)) return true; await page.waitForTimeout(400); } return false; };
  const shot = async (name, extra = {}) => {
    await page.waitForTimeout(1500);
    const n = await page.evaluate(id => { const T = window.realmkit.towns, s = T.towns.find(o => o.t.id === id); return { boxes: s.boxes?.length || 0, siteBoxes: s.siteBoxes.length, sites: T.sites(id).length, tris: window.realmkit.renderer.info.render.triangles, calls: window.realmkit.renderer.info.render.calls }; }, st.id);
    await page.screenshot({ path: `${OUT}${tag}-${name}.jpg`, type: 'jpeg', quality: 85 });
    info.steps.push({ name, ...n, ...extra }); console.log(tag, name, JSON.stringify(n));
  };
  await look(); await built(); await shot('tier1');
  await page.evaluate(id => window.realmkit.towns.setTier(id, 3, { sites: true }), st.id); await look(); await built();
  const boxes = await page.evaluate(id => { const T = window.realmkit.towns; let n = 0; for (const s of T.sites(id)) n += T.setStage(id, s, 3).length; return n; }, st.id);
  await shot('tier3-sites-frame', { stageBoxes: boxes });
  await page.evaluate(id => window.realmkit.towns.setTier(id, 5), st.id); await look(); await built(); await shot('tier5');
  // frame time with the tier-5 town in view: a slow turn round it
  info.perf = await page.evaluate(async ([c, p0]) => {
    const K = window.realmkit, gaps = []; let last = performance.now();
    for (let i = 0; i < 180; i++) {
      const a = i / 180 * Math.PI * 2, R = Math.hypot(p0[0] - c[0], p0[2] - c[2]);
      K.camera.position.set(c[0] + Math.sin(a) * R, p0[1], c[2] + Math.cos(a) * R); K.ctl.fly.yaw = a; K.ctl.fly.pitch = -0.45;
      await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); gaps.push(n - last); last = n;
    }
    gaps.shift(); const s = gaps.sort((x, y) => x - y), q = p => Math.round(s[Math.floor(p * (s.length - 1))] * 10) / 10;
    return { frame50: q(0.5), frame95: q(0.95), tris: K.renderer.info.render.triangles, calls: K.renderer.info.render.calls };
  }, [[st.x, st.level, st.z], spot]);
  console.log(tag, 'PERF', JSON.stringify(info.perf));
} finally {
  writeFileSync(`${OUT}info-${tag}.json`, JSON.stringify(info, null, 1));
  await browser.close();
}
console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no console errors');
