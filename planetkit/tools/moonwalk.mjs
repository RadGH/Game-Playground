// Planet Kit — M6: stepping out by the hatch gangway, and walking on the moon. Takes the browser lock.
//   node planetkit/tools/moonwalk.mjs [--device desktop|phone|both] [--sea 0]
// 1. Tellmor, at the launch site: step out (the door swings open, the gangway swings down and slides out, the traveller
//    walks down it), then board again (up it and in, the gangway closes, the chase camera again) — pictures all the way.
// 2. Tellmor, the ship on the sea: step out into the water (swim), board again.
// 3. Ossel: the ship put down on the near side (planetEye.ship({ teleport: { body: 'moon', alt: 0 } })), step out, walk
//    ~100 m, a standing jump (low gravity: long and high), walk back, board. Every metre the feet against the drawn ground.
// Writes test-results/planetkit/stepout-<device>-NN-*.png, moonwalk-<device>-NN-*.png and moonwalk-<device>.json.
import { chromium } from 'playwright';
import fs from 'node:fs';
const base = 'file:///D:/playground/playground/planetkit/js/';
const { BODIES } = await import(base + 'data.js'); const { makePlanetGen } = await import(base + 'planetgen.js'); const { makePlanetPass } = await import(base + 'planetpass.js'); const { launchSite } = await import(base + 'spot.js');
const gen = makePlanetGen(BODIES.planet), pass = makePlanetPass(gen); gen.setFeatures(pass); const site = launchSite(gen, pass);
const RP = BODIES.planet.radius, RM = BODIES.moon.radius;
const offset = (d, v, m, R) => { const p = d.map((x, k) => x + v[k] * m / R), l = Math.hypot(...p); return p.map(x => x / l); };
const eastOf = d => { const e = [d[2], 0, -d[0]], l = Math.hypot(...e); return e.map(v => v / l); };
// open sea ~300 m off the nearest coast (deep enough to swim at the gangway's foot)
let sea = null;
for (let a = 0; a < 64 && !sea; a++) for (let k = 1; k < 400; k++) {
  const ang = a / 64 * Math.PI * 2, e = eastOf(site.dir), n = [site.dir[1] * e[2] - site.dir[2] * e[1], site.dir[2] * e[0] - site.dir[0] * e[2], site.dir[0] * e[1] - site.dir[1] * e[0]];
  const v = e.map((x, i) => x * Math.cos(ang) + n[i] * Math.sin(ang)), q = offset(site.dir, v, k * 100, RP);
  if (gen.heightAt(q, 2) < -4) { const s = offset(site.dir, v, k * 100 + 300, RP); if (gen.heightAt(s, 2) < -8) sea = s; break; }
}

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const devices = arg('device', 'both') === 'both' ? ['desktop', 'phone'] : [arg('device')];
const doSea = arg('sea', '1') !== '0';
const out = 'test-results/planetkit'; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const all = [];
for (const dev of devices) {
  const phone = dev === 'phone';
  const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 720 }, deviceScaleFactor: phone ? 3 : 1, hasTouch: phone, isMobile: phone })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 3).join(' | '))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  await page.goto('http://localhost:8401/planetkit/' + (phone ? '?quality=low' : '?quality=medium'));
  await page.waitForFunction(() => window.planetEye?.ready, null, { timeout: 180000 });
  await page.evaluate(() => { document.getElementById('panel').classList.add('closed'); window.planetEye.ship({ sunMoves: false, hour: 14.5 }); });
  await page.evaluate(() => window.planetEye.settle(90000));
  await page.waitForFunction(() => window.planetEye.foot.state ? true : false);
  const res = { device: dev, stepout: [], sea: null, moon: {} };
  const pic = { stepout: 0, moonwalk: 0 };
  const shot = async (kind, name) => page.screenshot({ path: `${out}/${kind}-${dev}-${String(++pic[kind]).padStart(2, '0')}-${name}.png` });
  const fs_ = () => page.evaluate(() => { const s = window.planetEye.foot.state(); return s && { busy: s.busy, gangway: s.gangway, on: s.on, swim: s.swim, h: s.h, air: s.air, canBoard: s.canBoard, hero: s.hero, pos: s.pos }; });
  const waitFor = async (fn, max = 20000) => { const t0 = Date.now(); for (;;) { const s = await fs_(); if (fn(s) || Date.now() - t0 > max) return s; await page.waitForTimeout(60); } };
  const mode = () => page.evaluate(() => window.planetEye.state().mode);
  // the hero is loaded on its own: wait for it so the pictures show the traveller
  for (let k = 0; k < 60; k++) { if (await page.evaluate(() => !!window.planetEye.foot.hero())) break; await page.waitForTimeout(500); }

  /** step out with pictures at the door, the swing, the slide, on the planks and at the foot */
  async function stepOut(kind, tag) {
    const t0 = Date.now();
    const ok = await page.evaluate(() => window.planetEye.foot.leave());
    const st = [];
    let s = await waitFor(s => s?.gangway > 0.2); await shot(kind, tag + 'door'); st.push(['door', s.gangway]);
    s = await waitFor(s => s?.gangway > 0.6); await shot(kind, tag + 'swing'); st.push(['swing', s.gangway]);
    s = await waitFor(s => s?.gangway >= 1); await page.waitForTimeout(500); await shot(kind, tag + 'planks'); st.push(['open', s.gangway]);
    await page.waitForTimeout(700); await shot(kind, tag + 'walking-down');
    s = await waitFor(s => s && !s.busy, 30000); const wall = Date.now() - t0;
    await page.waitForTimeout(300); await shot(kind, tag + 'stepped-out');
    const g = await page.evaluate(() => window.planetEye.foot.gangway());
    return { ok, wallMs: wall, busy: s.busy, on: s.on, swim: s.swim, gangway: s.gangway, slope: +(g.fit.angle * 180 / Math.PI).toFixed(1), length: +g.fit.length.toFixed(2), tipErr: +g.fit.err.toFixed(4), stages: st };
  }
  /** board (not awaited: pictures while walking in and while the gangway closes) */
  async function board(kind, tag) {
    const t0 = Date.now();
    const can = (await fs_())?.canBoard;
    await page.evaluate(() => { window.__boarded = null; const p = window.planetEye.foot.board(); window.__boarded = p === false ? false : 'going'; if (p && p.then) p.then(v => { window.__boarded = v; }); });
    await waitFor(s => s?.on === 'ship' && s.h > 0, 3000);
    await page.waitForTimeout(900); await shot(kind, tag + 'boarding');
    await waitFor(s => s && s.gangway < 0.6, 30000); await shot(kind, tag + 'closing');
    await page.waitForFunction(() => window.__boarded !== 'going', null, { timeout: 60000 }).catch(() => {});
    const done = await page.evaluate(() => window.__boarded);
    await page.waitForTimeout(300); await shot(kind, tag + 'inside');
    return { canBoard: can, boarded: done, mode: await mode(), wallMs: Date.now() - t0 };
  }

  // ---- 1. Tellmor, at the launch site
  res.stepout.push({ where: 'launch site', out: await stepOut('stepout', ''), back: null });
  res.stepout[0].back = await board('stepout', '');
  console.log(dev, 'tellmor', JSON.stringify(res.stepout[0]).slice(0, 400));

  // ---- 2. Tellmor, afloat on the sea: step out into the water, then board again
  if (doSea && sea) {
    await page.evaluate(d => window.planetEye.ship({ teleport: { body: 'planet', alt: 0, dir: d }, cam: { yaw: 2.4, pitch: 0.35, dist: 26 } }), sea);
    await page.waitForTimeout(1500); await page.evaluate(() => window.planetEye.settle(60000));
    const o = await stepOut('stepout', 'sea-');
    await page.waitForTimeout(1500); const s = await fs_();
    const b = await board('stepout', 'sea-');
    res.sea = { out: o, swimAfter: s.swim, onAfter: s.on, back: b };
    console.log(dev, 'sea', JSON.stringify(res.sea).slice(0, 400));
  }

  // ---- 3. Ossel
  await page.evaluate(() => window.planetEye.ship({ teleport: { body: 'moon', alt: 0 }, cam: { yaw: 2.4, pitch: 0.35, dist: 26 } }));
  await page.waitForTimeout(1500); await page.evaluate(() => window.planetEye.settle(90000));
  await shot('moonwalk', 'landed');
  await page.evaluate(() => window.planetEye.foot.log(true));
  res.moon.out = await stepOut('moonwalk', 'step-');
  const start = (await fs_()).pos, sl = Math.hypot(...start), sd = start.map(v => v / sl);
  const far = offset(sd, eastOf(sd), 100, RM);
  // walk ~100 m (a picture on the way)
  const t0 = Date.now();
  const walk = page.evaluate(d => window.planetEye.foot.walkTo(d, { near: 2, max: 150 }), far);
  await page.waitForTimeout(15000); await shot('moonwalk', 'walking');
  res.moon.walk = { ...(await walk), wallMs: Date.now() - t0 };
  const there = (await fs_()).pos; res.moon.walked = +Math.hypot(there[0] - start[0], there[1] - start[1], there[2] - start[2]).toFixed(1);
  // a standing jump: sample the height every frame until down again
  const jump = page.evaluate(() => new Promise(res => {
    const s0 = window.planetEye.foot.state(), h0 = s0.h; let top = 0, airT = 0, t0 = performance.now(), last = t0, left = null, landed = null;
    window.planetEye.foot.jump();
    const tick = () => {
      const s = window.planetEye.foot.state(), now = performance.now();
      if (s.air) { airT += (now - last) / 1000; if (left == null) left = now; }
      else if (left != null && landed == null) landed = now;
      top = Math.max(top, s.h - h0); last = now;
      if (landed != null || now - t0 > 12000) res({ top: +top.toFixed(2), airS: +((landed ?? now) - (left ?? t0)) / 1000, h0, hEnd: s.h });
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
  await page.waitForTimeout(1500); await shot('moonwalk', 'jump');
  res.moon.jump = await jump;
  res.moon.jump.airS = +res.moon.jump.airS.toFixed(2);
  res.moon.jump.expected = { top: +(4.2 * 4.2 / 2 / (BODIES.moon.gravity ?? 1.63)).toFixed(2), airS: +(2 * 4.2 / (BODIES.moon.gravity ?? 1.63)).toFixed(2) };
  // back to the ship (running), board
  const shipDir = await page.evaluate(() => window.planetEye.shipPos());
  const g = await page.evaluate(() => window.planetEye.foot.gangway());
  void g;
  res.moon.back = await page.evaluate(d => window.planetEye.foot.walkTo(d, { near: 5, max: 120, run: true }), shipDir);
  await shot('moonwalk', 'back');
  const rows = await page.evaluate(() => window.planetEye.foot.log(false)) || [];
  res.moon.board = await board('moonwalk', 'board-');
  const onGround = rows.filter(r => r.on === 'ground' && !r.air);
  res.moon.metres = rows.length; res.moon.onGround = onGround.length;
  res.moon.worstFeetVsDrawn = +onGround.reduce((m, r) => Math.max(m, Math.abs(r.h - r.ground)), 0).toFixed(4);
  res.moon.airRows = rows.filter(r => r.air).length; res.moon.onShip = rows.filter(r => r.on === 'ship' || r.on === 'deck').length;
  res.errors = [...new Set(errors)].slice(0, 20); res.errorCount = errors.length;
  console.log(dev, 'moon', JSON.stringify(res.moon).slice(0, 700));
  console.log(dev, 'errors', errors.length, errors.slice(0, 3));
  fs.writeFileSync(`${out}/moonwalk-${dev}.json`, JSON.stringify(res, null, 1));
  all.push(res);
  await page.close();
}
await browser.close();
const bad = all.filter(r => r.errorCount || r.moon.worstFeetVsDrawn > 0.01 || r.moon.board?.boarded !== true || r.stepout[0].back?.boarded !== true);
console.log(bad.length ? 'PROBLEMS: ' + bad.map(r => r.device).join(', ') : 'all good');
process.exitCode = bad.length ? 1 : 0;
