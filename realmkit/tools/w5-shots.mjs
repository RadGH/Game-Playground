// Realm Kit W5 — sky + weather at the same spots every run, found in the realm itself (its weather model):
//   dawn noon sunset night   one wide view of the realm (the opening view) at 06:15, 12:00, 18:40, 23:30, weather clear
//   front        a storm front arriving: a place and time a cold front's rain band is ~12 km away, from low down,
//                looking the way it comes from (live weather)
//   rainclose    on foot in the rain (live: the time it rains hardest at a lowland place within four days)
//   snow         the mountains in snow (live: the highest summit at the time it snows most there; else picked)
//   fog          valley fog at dawn (live: the humid low place and morning with the most fog), from above it
//   longview     clear dry air, a long view toward the highest range from far away, high up
//   map          the full map with the weather layer at the front's time
//   look         the Realm panel's Look tab (time, day, clock, weather, clouds, the weather here)
//   node realmkit/tools/w5-shots.mjs     SEED=1 PHONE=1 ONLY=front,map TAG=w5 QUERY=&clouds=high PERF=1
// → test-results/realmkit/w5/<tag>[-phone]-<seed>-<spot>.jpg + <tag>…-info.json (the weather numbers per shot,
// frame times, console errors). PERF=1 also measures the frame (median of 60 drawn and waited-for frames) in clear
// weather, in rain and in snow, with ?wx=… as given. Takes the machine-wide heavy-job lock (browser guard).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = process.env.OUT || fileURLToPath(new URL('../../test-results/realmkit/w5/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 1), size = +(process.env.SIZE || 32768);
const tag = (process.env.TAG || 'w5') + (phone ? '-phone' : '') + '-' + seed;
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const KINDS = process.env.KINDS ? process.env.KINDS.split(',') : null;      // KINDS=cloudy,rain,storm: the opening view at noon with each kind picked
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 400)); });
const t0 = Date.now();
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + `?seed=${seed}&size=${size}&time=11&day=0&clock=0&wx=live` + (process.env.QUERY || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
const readyS = +((Date.now() - t0) / 1000).toFixed(1);
console.log('ready in', readyS, 's');

// ---- the spots, found from the realm's own weather
if (KINDS) await page.evaluate(k => { window.__kinds = k; }, KINDS);
const spots = await page.evaluate(() => {
  const K = window.realmkit, R = K.realm, W = R.weather, S = R.size, out = {};
  const cam = K.camera.position, pose0 = { x: cam.x, y: cam.y, z: cam.z, yaw: K.ctl.fly.yaw, pitch: K.ctl.fly.pitch };
  if (window.__kinds) for (const k of window.__kinds) out['kind-' + k] = { pose: pose0, t: 12, wx: k };
  for (const [k, h] of [['dawn', 6.25], ['noon', 12], ['sunset', 17.8], ['dusk', 18.35], ['night', 23.5]]) out[k] = { pose: pose0, t: h, wx: 'clear' };
  const lands = R.features.filter(f => f.kind === 'land');
  const lowLands = lands.filter(f => R.planH(f.x, f.z) < 700);
  // a storm front arriving: over the lowland centres, the next 6 days, the cold / squall front whose band is ~12 km off
  let best = null;
  for (const f of (lowLands.length ? lowLands : lands)) for (let t = 6; t < 24 * 6; t += 0.5) {
    const w = W.at(f.x, f.z, t);
    if (!w.front || w.front.type === 'warm' || w.front.d < 6000 || w.front.d > 16000 || w.precip > 0.05) continue;
    const sys = W.systems(t).find(s => s.k === w.front.k); if (!sys) continue;
    const pk = W.nextPeak(f.x, f.z, t, 3);
    const hr = t % 24, dayish = hr > 9 && hr < 17 ? 1 : 0;
    const score = pk.precip * (1 + sys.strength) + dayish;
    if (!best || score > best.score) best = { f, t, sys, score, pk };
  }
  if (best) {
    const { f, t, sys } = best, yaw = Math.atan2(sys.dir[0], sys.dir[1]);    // looking toward where it comes from (−dir): yaw faces −(sin, cos)
    out.front = { pose: { x: f.x, z: f.z, above: 90, yaw, pitch: 0.06 }, t, wx: 'live', note: `${sys.type} front, strength ${sys.strength}, peak ${best.pk.precip.toFixed(2)} at t ${best.pk.t}` };
    out.map = { map: true, t, wx: 'live', at: [f.x, f.z] };
  }
  // rain close: on foot, the hardest rain at a lowland place within four days
  let rb = null;
  for (const f of (lowLands.length ? lowLands : lands).slice(0, 8)) for (let dd = 0; dd < 6; dd++) { const pk = W.nextPeak(f.x, f.z, dd * 24 + 9, 7); if (pk.precip > 0.25 && W.at(f.x, f.z, pk.t).snow < 0.05 && (!rb || pk.precip > rb.pk.precip)) rb = { f, pk }; }
  // (on dry ground: the first spot near the land's middle that is not under water)
  const dryNear = (x, z) => { for (let r = 0; r < 3000; r += 150) for (let a = 0; a < 8; a++) { const px = x + Math.cos(a * 0.785) * r, pz = z + Math.sin(a * 0.785) * r; if (R.waterAt(px, pz) == null && R.heightAt(px, pz) > 2) return [px, pz]; if (!r) break; } return [x, z]; };
  if (rb) out.rainclose = { walk: dryNear(rb.f.x, rb.f.z), t: rb.pk.t, wx: 'live', note: `rain ${rb.pk.precip.toFixed(2)}` };
  else out.rainclose = { walk: [lands[0].x, lands[0].z], t: 14, wx: 'rain', note: 'picked (no live rain found)' };
  // snow: the highest summit at the time it snows most there (30 days)
  const top = R.features.filter(f => f.kind === 'summit').sort((a, b) => b.y - a.y)[0];
  if (top) {
    let sb = null; for (let t = 0; t < 24 * 30; t += 0.5) { const w = W.at(top.x + 700, top.z + 700, t); const sc = (w.snow + w.snowCover * 0.5) * (t % 24 > 9 && t % 24 < 16 ? 1 : 0.2); /* by day */ if (!sb || sc > sb.sc) sb = { t, sc, w }; }
    const live = sb && sb.w.snow + sb.w.snowCover > 0.25;
    out.snow = { pose: { x: top.x + 700, z: top.z + 700, above: 40, yaw: Math.atan2(700, 700), pitch: 0.05, absMin: top.y * 0.92 }, t: live ? sb.t : 12, wx: live ? 'live' : 'snow', note: live ? `snow ${sb.w.snow.toFixed(2)} cover ${sb.w.snowCover.toFixed(2)} at ${sb.w.tempC.toFixed(1)} °C` : 'picked (the peaks never snow in 30 days here)' };
  }
  // valley fog: the low humid place and morning with the most fog (10 days), seen from 250 m up
  let fb = null;
  for (const f of lands) for (let d = 0; d < 10; d++) { const t = d * 24 + 6.5; const w = W.at(f.x, f.z, t); if (!fb || w.fog > fb.w.fog) fb = { f, t, w }; }
  if (fb) out.fog = { pose: { x: fb.f.x + 900, z: fb.f.z + 900, above: 220, yaw: Math.atan2(900, 900), pitch: -0.12 }, t: fb.t, wx: fb.w.fog > 0.4 ? 'live' : 'fog', note: `fog ${fb.w.fog.toFixed(2)}` };
  // a long view in clear air: the driest land, at the clearest noon, toward the highest summit from 25 km
  const dry = lands.slice().sort((a, b) => R.fields.rainAt(a.x, a.z) - R.fields.rainAt(b.x, b.z))[0] || lands[0];
  if (top && dry) {
    let tb = 12; for (let d = 0; d < 10; d++) { const w = W.at(dry.x, dry.z, d * 24 + 12); if (w.cloud < 0.3 && w.precip < 0.01) { tb = d * 24 + 12; break; } }
    const dx = top.x - dry.x, dz = top.z - dry.z, L = Math.hypot(dx, dz) || 1, back = Math.max(0, L - 22000);
    out.longview = { pose: { x: dry.x + dx / L * back, z: dry.z + dz / L * back, above: 700, yaw: Math.atan2(-dx, -dz), pitch: -0.02 }, t: tb, wx: 'live', note: `dry ${R.fields.rainAt(dry.x, dry.z).toFixed(2)}, ${(L / 1000).toFixed(0)} km to the summit` };
  }
  out.look = { pose: pose0, t: 12, wx: 'live', panel: true };
  return out;
});
console.log('spots', Object.entries(spots).map(([k, s]) => k + (s.note ? ` (${s.note})` : '')).join(' · '));

const info = { seed, phone, readyS, spots: {}, perf: null, errors: errs };
const settle = async (ms = 1500) => {
  for (let k = 0; k < 60; k++) { if (await page.evaluate(() => window.realmkit.settled && !window.realmkit.clouds.building)) break; await page.waitForTimeout(400); }
  await page.waitForTimeout(ms);
};
for (const [k, s] of Object.entries(spots)) {
  if (only && !only.includes(k)) continue;
  await page.evaluate(async ([s]) => {
    const K = window.realmkit, R = K.realm;
    if (K.maps.full.isOpen) K.closeMap();
    K.weather.setMode(s.wx); K.weather.setDay(Math.floor(s.t / 24)); K.weather.setTime(s.t % 24); K.weather.setClock(0);
    const panel = document.getElementById('panel'); if (!panel.hidden) document.getElementById('panel-btn').click();
    if (s.map) { K.setView('top', s.at); K.maps.overlayOn = true; K.maps.full.world(); return; }
    K.maps.overlayOn = false;
    if (s.walk) { K.setView('walk', s.walk); return; }
    K.setView('fly');
    const p = s.pose, g = Math.max(0, R.heightAt(p.x, p.z, 16));
    K.camera.position.set(p.x, p.y ?? Math.max(g + p.above, p.absMin || 0), p.z); K.ctl.fly.yaw = p.yaw; K.ctl.fly.pitch = p.pitch;
  }, [s]);
  await settle(s.walk ? 3500 : 1800);
  if (s.panel) { await page.evaluate(() => { document.getElementById('panel-btn').click(); document.querySelector('[data-tab="look"]').click(); }); await page.waitForTimeout(900); }
  const st = await page.evaluate(() => ({ ...window.realmkit.weather.stats(), line: window.realmkit.weather.describe(), env: { sunUp: +window.realmkit.sky.env.sunUp.toFixed(2), night: +window.realmkit.sky.env.night.toFixed(2), fog: window.realmkit.sky.env.uFog.toArray().map(v => +v.toFixed(4)) } }));
  info.spots[k] = { ...s, weather: st };
  await page.screenshot({ path: `${OUT}${tag}-${k}.jpg`, type: 'jpeg', quality: 85 });
  console.log(k, '·', st.line, '·', JSON.stringify({ cloud: st.cloud, rain: st.rain, snow: st.snow, fog: st.fog, wet: st.wet, deck: st.clouds.deckY }));
}

// ---- frame cost: clear / rain / snow at the opening view (the same spot, the picked kind)
if (process.env.PERF) {
  info.perf = {};
  await page.evaluate(() => { const K = window.realmkit; if (K.maps.full.isOpen) K.closeMap(); const f = K.realm.features.find(q => q.kind === 'land'); K.setView('walk', [f.x, f.z]); K.weather.setMode('clear'); K.weather.setTime(12); });
  await settle(3000);
  for (const kind of ['clear', 'rain', 'snow', 'storm', 'live', 'clear']) {
    const r = await page.evaluate(async kind => {
      const K = window.realmkit;
      K.weather.setMode(kind); K.weather.setTime(12);
      for (let i = 0; i < 150; i++) await new Promise(r => requestAnimationFrame(r));
      const gl = K.renderer.getContext(), px = new Uint8Array(4), ms = [], steps = [];
      for (let i = 0; i < 60; i++) {
        const t0 = performance.now();
        const a = performance.now(); K.weather.update(1 / 60, K.camera); steps.push(performance.now() - a);
        K.shadows.update(K.camera); K.renderer.render(K.scene, K.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t0);
        await new Promise(r => requestAnimationFrame(r));
      }
      ms.sort((a, b) => a - b); steps.sort((a, b) => a - b);
      return { medianMs: +ms[30].toFixed(2), p90: +ms[54].toFixed(2), weatherStepMedianMs: +steps[30].toFixed(3), weatherStepWorstMs: +steps.at(-1).toFixed(2), fx: K.weather.precip.state };
    }, kind);
    info.perf[kind in info.perf ? kind + '2' : kind] = r;
    console.log('perf', kind, JSON.stringify(r));
  }
}
writeFileSync(`${OUT}${tag}-info.json`, JSON.stringify(info, null, 1));
console.log('errors', errs.length); for (const e of errs) console.log('  ', e);
await browser.close();
