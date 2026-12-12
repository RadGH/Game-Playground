// Drive Kit H6 — the fleet in a real browser: each vehicle (bicycle, motorbike, jeep, rover, box truck) driven on the
// test track and in a Realm Kit realm, the Fleet and Tuning panels, a module switched on, a recover; numbers + every
// console error. Takes the machine-wide heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
//   node drivekit/tools/h6-shots.mjs [track,realm]      PHONE=1 phone-sized (390 × 844, touch) · BASE=http://localhost:8401/
// → drivekit/shots/h6/<desk|phone>-<track|realm>-<vehicle>.jpg, -fleet.jpg, -tuning-bicycle.jpg ; report-<tag>.json
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../shots/h6/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, tag = phone ? 'phone' : 'desk';
const BASE = process.env.BASE || 'http://localhost:8401/';
const parts = (process.argv[2] || 'track,realm').split(',');
const FLEET = ['bicycle', 'motorbike', 'jeep', 'rover', 'boxtruck'];
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 800 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message));
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text().slice(0, 300)); });
const report = { tag, track: {}, realm: {} };
const shot = async name => { await page.screenshot({ path: `${OUT}${tag}-${name}.jpg`, type: 'jpeg', quality: 82 }); console.log('  shot', `${tag}-${name}.jpg`); };
const hold = async (keys, ms) => { for (const k of keys) await page.keyboard.down(k); await page.waitForTimeout(ms); for (const k of keys) await page.keyboard.up(k); };
const drive = async (root, o, ms) => {
  // (the phone-sized page takes the same keys; the touch stick would otherwise need a finger held on it)
  const keys = [o.throttle > 0 ? 'KeyW' : null, o.steer > 0 ? 'KeyD' : o.steer < 0 ? 'KeyA' : null].filter(Boolean); return hold(keys, ms);
};
const state = root => page.evaluate(r => {
  const D = r === 'realm' ? window.realmkit.drive.drive : window.drivekit.drive, S = r === 'realm' ? window.realmkit.drive.session : window.drivekit.session, v = S.seated;
  return v && { model: v.preset, kmh: +(v.state.forward * 3.6).toFixed(1), tilt: +D.tilt(v).toFixed(1), contacts: v.state.contacts, surfaces: [...new Set(v.surfaces)], grip: [...v.phys.grip].map(g => +g.toFixed(2)), health: Math.round(v.health), mass: Math.round(v.phys.mass), safe: !!v.safe, phys: +D.stats.physicsMs.toFixed(3) };
}, root);

if (parts.includes('track')) {
  const t0 = Date.now();
  await page.goto(BASE + 'drivekit/');
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 180000 });
  report.track.readyS = (Date.now() - t0) / 1000;
  await page.waitForTimeout(1500);
  const where = { bicycle: 'surfaces', motorbike: 'surfaces', jeep: 'surfaces', rover: 'moguls', boxtruck: 'grade14' };
  for (const m of FLEET) {
    await page.evaluate(([mm, w]) => { window.drivekit.pick(mm); window.drivekit.goTo(w); }, [m, where[m]]);
    if (m === 'boxtruck') await page.evaluate(() => window.drivekit.drive.setCargo(window.drivekit.boxtruck, 1300));
    await page.waitForTimeout(800);
    await drive('track', { throttle: 1, steer: 0 }, m === 'boxtruck' ? 7000 : 3000);
    if (m === 'bicycle' || m === 'motorbike') await drive('track', { throttle: 0.7, steer: 0.5 }, 1200);
    report.track[m] = await state('track');
    await shot('track-' + m);
  }
  // the Fleet panel: a module on (low gearing II on the truck), a test hit; then the Tuning panel's lean group on the bicycle
  await page.evaluate(() => { window.drivekit.pick('boxtruck'); window.drivekit.goTo('grade14'); });
  await page.waitForTimeout(600);
  await page.click('#fleet');
  await page.waitForTimeout(300);
  await page.selectOption('.dk-fleet select[data-mod="lowGearing"]', '2');
  await page.waitForTimeout(300);
  await page.click('.dk-fleet [data-hit]');
  await page.waitForTimeout(400);
  report.track.fleetPanel = await page.evaluate(() => ({ modules: window.drivekit.boxtruck.modules, health: Math.round(window.drivekit.boxtruck.health), lines: [...document.querySelectorAll('.dk-f-lines.on li')].map(l => l.textContent) }));
  await shot('fleet');
  await page.click('.dk-fleet [data-close]');
  await page.evaluate(() => { window.drivekit.pick('bicycle'); window.drivekit.goTo('surfaces'); });
  await page.waitForTimeout(400);
  await page.click('#tune');
  await page.waitForTimeout(300);
  await page.evaluate(() => { const d = [...document.querySelectorAll('.dk-panel details')].find(x => x.dataset.g === 'Leaning'); if (d) { d.open = true; d.scrollIntoView(); } });
  await page.waitForTimeout(300);
  await shot('tuning-bicycle');
  await page.click('.dk-panel:not(.dk-fleet) [data-close]');
  // recover on the track: tip the jeep into the moguls, recover → the nearest track road
  report.track.recover = await page.evaluate(() => { const D = window.drivekit; D.session.remove(D.boxtruck); D.pick('jeep'); D.goTo('moguls'); const r = D.drive.recover(D.jeep); D.session.cam.snap(); return r; });
  await page.waitForTimeout(800);
  report.track.afterRecover = await state('track');
  await shot('track-recovered');
  report.track.noHorizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
}

if (parts.includes('realm')) {
  const t0 = Date.now();
  await page.goto(BASE + 'realmkit/?view=walk');
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 300000 });
  report.realm.readyS = (Date.now() - t0) / 1000;
  // a gentle open place beside a generated road (grip and recover both show)
  report.realm.at = await page.evaluate(() => {
    const R = window.realm, roads = R.roads(); let best = null;
    for (const r of roads) for (let i = 0; i < r.pts.length; i += 4 * 6) {
      const x = r.pts[i], z = r.pts[i + 1]; if (R.waterAt(x, z) != null) continue;
      let lo = 1e9, hi = -1e9; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const h = R.groundAt(x + a * 12, z + b * 12); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (!best || hi - lo < best.r) best = { x, z, r: hi - lo, tier: r.tier };
    }
    window.realmkit.setView('walk', [best.x + 14, best.z + 14]); return best;
  });
  await page.waitForTimeout(6000);
  await page.click('[data-drive]');
  await page.waitForFunction(() => window.realmkit?.drive?.session, null, { timeout: 60000 });
  await page.waitForTimeout(2000);
  for (const m of FLEET) {
    // one vehicle at a time (the spawn faces the walker's left: an earlier one could stand in the way)
    const v = await page.evaluate(async mm => { const D = window.realmkit.drive; const S = D.session; if (S.seated) S.exit(true); for (const o of [...D.drive.vehicles]) S.remove(o); const veh = await D.spawn(mm); return !!veh; }, m);
    if (!v) { report.realm[m] = 'no spawn'; continue; }
    await page.waitForTimeout(700);
    await page.evaluate(mm => { const D = window.realmkit.drive; const veh = D.drive.vehicles.find(o => o.preset === mm); D.session.enter(veh, 0); }, m);
    await page.waitForTimeout(500);
    await drive('realm', { throttle: 1, steer: m === 'boxtruck' ? 0 : 0.25 }, 3500);
    report.realm[m] = await state('realm');
    await shot('realm-' + m);
  }
  report.realm.recover = await page.evaluate(() => { const D = window.realmkit.drive, v = D.session.seated; const r = D.drive.recover(v); return { kind: r.kind, at: r.at.map(Math.round) }; });
  await page.waitForTimeout(1500);
  report.realm.afterRecover = await state('realm');
  await shot('realm-recovered');
  report.realm.lag = await page.evaluate(() => window.realmkit.lag.summary?.());
  report.realm.noHorizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
}

report.errors = errs;
writeFileSync(`${OUT}report-${tag}.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1).slice(0, 6000));
console.log(errs.length ? `${errs.length} console errors / warnings` : '0 console errors');
await browser.close();
