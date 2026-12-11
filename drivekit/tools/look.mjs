// Drive Kit — a browser run: open the review page (or Realm Kit with ?drive), drive both vehicles over the test track with
// the real keys, take pictures, print frame / physics numbers and every console error or warning.
//   node drivekit/tools/look.mjs [steps]        PHONE=1 phone-sized (touch) · BASE=http://localhost:8401/
//   steps: start, jeep, rover, bumps, ramp, climb, logs, seats, tuning, strip, realm (comma list; default all but realm)
// → test-results/drivekit/<desk|phone>-*.png ; the suspension frame strip → test-results/drivekit/strip-*.png
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../../test-results/drivekit/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, tag = phone ? 'phone' : 'desk';
const BASE = process.env.BASE || 'http://localhost:8401/';
const steps = (process.argv[2] || 'start,jeep,bumps,ramp,climb,rover,logs,seats,tuning,strip').split(',');
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 800 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
const page = await ctx.newPage();
// THROTTLE=4: the main thread 4× slower (closer to a phone; set before the page loads, so Jolt's load is throttled too)
if (process.env.THROTTLE) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +process.env.THROTTLE }); }
const tag2 = process.env.THROTTLE ? '-x' + process.env.THROTTLE : '';
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message));
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text().slice(0, 300)); });
const report = { tag, steps: {} };
const shot = async name => { await page.screenshot({ path: `${OUT}${tag}-${name}.png` }); console.log('  shot', `${tag}-${name}.png`); };
const st = () => page.evaluate(() => { const D = window.drivekit, v = D.session.seated; return v ? { model: v.model, speed: +(v.state.forward * 3.6).toFixed(1), gear: v.state.gear, rpm: Math.round(v.state.rpm), y: +v.state.pos[1].toFixed(2), contacts: v.state.contacts, phys: +D.drive.stats.physicsMs.toFixed(3), swaps: D.drive.stats.patchSwaps } : { walking: true }; });
const hold = async (keys, ms) => { for (const k of keys) await page.keyboard.down(k); await page.waitForTimeout(ms); for (const k of keys) await page.keyboard.up(k); };
const frames = async ms => { await page.evaluate(() => { window.drivekit.frameMs.length = 0; }); await page.waitForTimeout(ms); return page.evaluate(() => { const a = [...window.drivekit.frameMs].sort((x, y) => x - y); return { median: +a[a.length >> 1].toFixed(1), p95: +a[Math.floor(a.length * 0.95)].toFixed(1), worst: +a[a.length - 1].toFixed(1) }; }); };

if (steps.includes('realm')) {
  // Realm Kit: the Drive button spawns the jeep in front of the walker, walk in, drive, rover too
  const t0 = Date.now();
  await page.goto(BASE + 'realmkit/?view=walk' + (process.env.RQ || ''));
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 300000 });
  report.realmReadyS = (Date.now() - t0) / 1000;
  // walk on the flattest open land among the named lands (a gentle place to drive)
  report.realmAt = await page.evaluate(() => { const R = window.realm; let best = null;
    for (const f of R.features.filter(f => f.kind === 'land' || f.kind === 'saltflat')) { let lo = 1e9, hi = -1e9; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const h = R.groundAt(f.x + i * 30, f.z + j * 30); lo = Math.min(lo, h); hi = Math.max(hi, h); } const wet = R.waterAt(f.x, f.z) != null; if (!wet && (!best || hi - lo < best.r)) best = { x: f.x, z: f.z, r: hi - lo, name: f.name || f.kind }; }
    window.realmkit.setView('walk', [best.x, best.z]); return best; });
  await page.waitForTimeout(6000);
  await page.click('[data-drive]');
  await page.waitForFunction(() => window.realmkit?.drive?.session, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { const v = window.realmkit.drive.drive.vehicles[0], W = window.realmkit.ctl.walker; W.x = v.state.pos[0] + 5; W.z = v.state.pos[2] + 5; W.y = window.realm.groundAt(W.x, W.z); });
  await page.waitForTimeout(1200);
  await shot('realm-spawned');
  await page.evaluate(() => window.realmkit.drive.getIn());
  await page.waitForTimeout(800);
  report.realmIn = await page.evaluate(() => !!window.realmkit.drive.session.seated);
  await hold(['KeyW'], 4000);
  await shot('realm-jeep');
  report.realmJeep = await page.evaluate(() => { const D = window.realmkit.drive; const v = D.session.seated; return v && { speed: +(v.state.forward * 3.6).toFixed(1), contacts: v.state.contacts, phys: +D.drive.stats.physicsMs.toFixed(3), trees: D.drive.stats.trees, swaps: D.drive.stats.patchSwaps, jolt: Math.round(D.joltMs) }; });
  await hold(['KeyS'], 3000); await hold(['Space'], 800);
  await page.keyboard.press('KeyE'); await page.waitForTimeout(600);
  report.realmOut = await page.evaluate(() => !window.realmkit.drive.session.seated);
  await page.evaluate(() => window.realmkit.drive.spawn('rover'));
  await page.waitForTimeout(800);
  await page.evaluate(() => { const D = window.realmkit.drive; D.session.enter(D.drive.vehicles.find(v => v.model === 'rover'), 0); });
  await page.waitForTimeout(500);
  await hold(['KeyW', 'KeyD'], 3500);
  await shot('realm-rover');
  report.realmRover = await page.evaluate(() => { const v = window.realmkit.drive.session.seated; return v && { model: v.model, speed: +(v.state.forward * 3.6).toFixed(1), contacts: v.state.contacts }; });
  await page.waitForTimeout(3000);
  report.realmLag = await page.evaluate(() => window.realmkit.lag.summary());
  report.realmPatch = await page.evaluate(() => { const D = window.realmkit.drive, v = D.drive.vehicles[0], p = v.state.pos, t0 = performance.now(); v.patch.at(p[0] + 0.5, p[2]); const ms = performance.now() - t0;
    // the patch's own heights against the walked ground (groundAt) at random points inside it
    const J = D.drive.J, hs = J.castObject(v.patch.body.GetShape(), J.HeightFieldShape), c = v.patch.centre, o = D.drive.world.origin; let worst = 0;
    for (let k = 0; k < 200; k++) { const i = 1 + Math.floor(Math.random() * 127), j = 1 + Math.floor(Math.random() * 127), x = c[0] - 128 + i * 2, z = c[1] - 128 + j * 2; const pv = hs.GetPosition(i, j); worst = Math.max(worst, Math.abs(pv.GetY() + o[1] - window.realm.groundAt(x, z))); }
    return { buildMs: +ms.toFixed(1), samples: v.patch.stats.samples, followBudgetMs: 2, worstGapM: +worst.toFixed(3) }; });
  report.realmDriveStalls = await page.evaluate(() => window.realmkit.lag.stalls().filter(s => JSON.stringify(s.notes || '').includes('drive')).map(s => ({ ms: s.ms, programs: s.programs, notes: (s.notes || []).join(' | ').slice(0, 200) })));
  report.lagNotes = await page.evaluate(() => JSON.stringify(window.realmkit.lag.report()).match(/drive[^"]{0,80}/g)?.slice(-12));
} else {
  const t0 = Date.now();
  await page.goto(BASE + 'drivekit/' + (process.env.Q || ''));
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 120000 });
  report.readyS = (Date.now() - t0) / 1000;
  report.joltMs = await page.evaluate(() => Math.round(window.drivekit.drive.stats.joltLoadMs || 0));
  report.joltLoad = await page.evaluate(async () => (await import('./js/jolt.js')).joltLoadMs());
  await page.waitForTimeout(1500);
  if (steps.includes('perf')) {
    await page.evaluate(() => window.drivekit.pick('rover')); await page.evaluate(() => window.drivekit.goTo('moguls')); await page.waitForTimeout(500);
    await page.keyboard.down('KeyW');
    const ph = []; for (let i = 0; i < 40; i++) { ph.push(await page.evaluate(() => window.drivekit.drive.stats.physicsMs)); await page.waitForTimeout(100); }
    report.perf = { physicsMsAvg: +(ph.reduce((a, b) => a + b) / ph.length).toFixed(3), physicsMsMax: +Math.max(...ph).toFixed(3), frames: await frames(2000) };
    await page.keyboard.up('KeyW');
    report.perf.patchBuildMs = await page.evaluate(() => { const v = window.drivekit.session.seated, p = v.state.pos, t0 = performance.now(); v.patch.at(p[0] + 0.5, p[2]); return +(performance.now() - t0).toFixed(1); });
  }
  if (steps.includes('start')) { await shot('start'); report.steps.start = await st(); }
  if (steps.includes('jeep')) { await hold(['KeyW'], 3000); await shot('jeep-going'); report.steps.jeep = await st(); report.framesJeep = await frames(2000); await hold(['KeyS'], 2500); }
  if (steps.includes('bumps')) { await page.evaluate(() => window.drivekit.goTo('bumps')); await page.waitForTimeout(800); await hold(['KeyW'], 3800); await shot('jeep-bumps'); report.steps.bumps = await st(); }
  if (steps.includes('ramp')) { await page.evaluate(() => window.drivekit.goTo('ramp')); await page.waitForTimeout(500); await page.evaluate(() => { const v = window.drivekit.session.seated; }); await hold(['KeyW'], 2600); await shot('jeep-ramp'); report.steps.ramp = await st(); await page.waitForTimeout(1500); report.steps.rampAfter = await st(); }
  if (steps.includes('climb')) {
    for (const [m, spot] of [['jeep', 'slope50'], ['rover', 'slope50']]) {
      await page.evaluate(m => window.drivekit.pick(m), m); await page.waitForTimeout(300);
      // the other vehicle out of the way (back at the start pad)
      await page.evaluate(m => { const D = window.drivekit, o = m === 'jeep' ? D.rover : D.jeep, s = D.track.spots.start; o.place([s.at[0], D.track.heightAt(s.at[0], s.at[1] + 8) + 0.4, s.at[1] + 8], 0); }, m);
      await page.evaluate(s => window.drivekit.goTo(s), spot); await page.waitForTimeout(800);
      const y0 = (await st()).y; let top = y0; await page.keyboard.down('KeyW'); for (let k = 0; k < 40; k++) { await page.waitForTimeout(250); top = Math.max(top, (await st()).y); } await page.keyboard.up('KeyW'); const r = await st(); report.steps['climb50-' + m] = { ...r, climbed: +(top - y0).toFixed(1), endUp: +(r.y - y0).toFixed(1) };
      await shot('climb50-' + m);
    }
    await page.evaluate(() => window.drivekit.pick('jeep'));
  }
  if (steps.includes('rover')) { await page.evaluate(() => window.drivekit.pick('rover')); await page.evaluate(() => window.drivekit.goTo('moguls')); await page.waitForTimeout(600); await hold(['KeyW'], 4000); await shot('rover-moguls'); report.steps.rover = await st(); report.framesRover = await frames(2000); }
  if (steps.includes('logs')) { await page.evaluate(() => window.drivekit.pick('rover')); await page.evaluate(() => window.drivekit.goTo('logs')); await page.waitForTimeout(800); await hold(['KeyW'], 2200); await shot('rover-logs'); report.steps.logs = await st(); await hold(['KeyW'], 2500); report.steps.logsAfter = await st(); }
  if (steps.includes('seats')) {
    await page.click('#riders'); await page.waitForTimeout(6000);
    await page.evaluate(() => window.drivekit.goTo('start')); await page.waitForTimeout(1500);
    await shot('seats-full');
    await page.keyboard.press('KeyE'); await page.waitForTimeout(800);
    report.steps.out = await st();
    await shot('seats-out');
    await page.keyboard.press('KeyE'); await page.waitForTimeout(800);
    report.steps.backIn = await page.evaluate(() => ({ seated: !!window.drivekit.session.seated, seat: window.drivekit.session.seat }));
    await page.keyboard.press('KeyC'); await page.waitForTimeout(500); await shot('seat-view'); await page.keyboard.press('KeyC');
  }
  if (steps.includes('tuning')) {
    if (phone) await page.click('#tune'); else await page.keyboard.press('KeyT');
    await page.waitForTimeout(600);
    await page.click('.dk-panel details[data-g="Front suspension"] summary');
    await page.waitForTimeout(300);
    await shot('tuning');
    // a live change: the front spring much stiffer → the car sits higher at the front
    report.steps.tuneBefore = await page.evaluate(() => window.drivekit.session.seated.state.wheels.map(w => +w.len.toFixed(3)));
    await page.evaluate(() => { const i = document.querySelector('.dk-panel input[data-id="s0f"]'); i.value = 4; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForTimeout(1500);
    report.steps.tuneAfter = await page.evaluate(() => window.drivekit.session.seated.state.wheels.map(w => +w.len.toFixed(3)));
    await page.click('.dk-panel [data-reset]'); await page.waitForTimeout(300);
    await page.click('.dk-panel [data-close]');
  }
  if (steps.includes('strip')) {
    // the rover over the log pile, seen from a fixed spot at the side: 10 frames 160 ms apart (each wheel rides up and over)
    await page.evaluate(() => window.drivekit.pick('rover'));
    await page.evaluate(() => { const D = window.drivekit, s = D.track.spots.logs; D.session.seated.place([s.at[0], D.track.heightAt(s.at[0], s.at[1] + 4) + 0.3, s.at[1] + 4], 0); });
    await page.waitForTimeout(1000);
    await page.evaluate(() => { const D = window.drivekit, s = D.track.spots.logs, x = s.at[0], z = s.at[1] + 13, y = D.track.heightAt(x, z);
      D.session.cam.update = () => { D.camera.position.set(x + 13, y + 3.2, z - 1); D.camera.lookAt(x, y + 1.0, z - 1); D.camera.fov = 42; D.camera.updateProjectionMatrix(); }; });
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(900);
    for (let i = 0; i < 10; i++) { await page.screenshot({ path: OUT + 'strip-' + tag + '-' + i + '.png', clip: phone ? { x: 0, y: 260, width: 390, height: 300 } : { x: 283, y: 200, width: 800, height: 400 } }); await page.waitForTimeout(160); }
    await page.keyboard.up('KeyW');
    report.steps.strip = await st();
  }

}
report.errors = errs;
console.log(JSON.stringify(report, null, 1));
writeFileSync(`${OUT}${tag}${tag2}${steps.includes('realm') ? '-realm' : ''}-report.json`, JSON.stringify(report, null, 1));
await browser.close();
