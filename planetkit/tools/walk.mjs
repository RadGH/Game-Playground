// Planet Kit — the on-foot run (M4): land → step out → walk into the home town → over the nearest bridge → into the
// river (wade, swim) → back to the ship → board → take off. Every metre the feet are checked against the drawn ground
// under them; pictures at each stage; frame times while walking; zero errors expected. Takes the browser lock.
//   node planetkit/tools/walk.mjs [--device desktop|phone|both] [--tag walk]
// Writes test-results/planetkit/<tag>-<device>-<nn>-<stage>.png and <tag>-<device>.json.
import { chromium } from 'playwright';
import fs from 'node:fs';
const base = 'file:///D:/playground/playground/planetkit/js/';
const { BODIES } = await import(base + 'data.js'); const { makePlanetGen } = await import(base + 'planetgen.js'); const { makePlanetPass } = await import(base + 'planetpass.js'); const { launchSite } = await import(base + 'spot.js');
const gen = makePlanetGen(BODIES.planet), pass = makePlanetPass(gen); gen.setFeatures(pass); const site = launchSite(gen, pass);
// a spot over the sea ~300 m off the nearest coast, looking at the shore
let coast = null; for (let a = 0; a < 64 && !coast; a++) for (let k = 1; k < 400; k++) { const ang = a / 64 * Math.PI * 2, step = k * 100 / BODIES.planet.radius; const E = [site.dir[2], 0, -site.dir[0]], l = Math.hypot(...E); const e = E.map(v => v / l); const n = [site.dir[1] * e[2] - site.dir[2] * e[1], site.dir[2] * e[0] - site.dir[0] * e[2], site.dir[0] * e[1] - site.dir[1] * e[0]]; const d = site.dir.map((v, i) => v + (e[i] * Math.cos(ang) + n[i] * Math.sin(ang)) * step); const dl = Math.hypot(...d); const q = d.map(v => v / dl); if (gen.heightAt(q, 2) < -4) { const d2 = site.dir.map((v, i) => v + (e[i] * Math.cos(ang) + n[i] * Math.sin(ang)) * (step + 300 / BODIES.planet.radius)); const l2 = Math.hypot(...d2); coast = { at: d2.map(v => v / l2), shore: q, land: (() => { const d3 = site.dir.map((v, i) => v + (e[i] * Math.cos(ang) + n[i] * Math.sin(ang)) * (step - 40 / BODIES.planet.radius)); const l3 = Math.hypot(...d3); return d3.map(v => v / l3); })() }; break; } }


const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const tag = arg('tag', 'walk'), devices = arg('device', 'both') === 'both' ? ['desktop', 'phone'] : [arg('device')];
const R = 600000;
const out = 'test-results/planetkit'; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const offset = (d, v, m) => { const p = d.map((x, k) => x + v[k] * m / R), l = Math.hypot(...p); return p.map(x => x / l); };
for (const dev of devices) {
  const phone = dev === 'phone';
  const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 720 }, deviceScaleFactor: phone ? 3 : 1, hasTouch: phone, isMobile: phone })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message + ' @ ' + (e.stack || '').split(String.fromCharCode(10)).slice(1, 3).join(' | '))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  await page.goto('http://localhost:8401/planetkit/' + (phone ? '?quality=low' : '?quality=medium'));
  await page.waitForFunction(() => window.planetEye?.ready, null, { timeout: 180000 });
  await page.evaluate(() => { document.getElementById('panel').classList.add('closed'); window.planetEye.ship({ sunMoves: false, hour: 14.5 }); });
  await page.evaluate(() => window.planetEye.settle(90000));
  let n = 0; const rows = [], stages = [];
  const shot = async name => { await page.waitForTimeout(400); await page.screenshot({ path: `${out}/${tag}-${dev}-${String(++n).padStart(2, '0')}-${name}.png` }); };
  const measure = async () => page.evaluate(() => window.planetEye.measure(2.5));
  const stage = async (name, fn) => {
    const t0 = Date.now(); const r = await fn(); const st = await page.evaluate(() => window.planetEye.foot.state());
    stages.push({ name, ms: Date.now() - t0, ...r, on: st?.on, swim: st?.swim, wade: st?.wade, hero: st?.hero });
    console.log(dev, name.padEnd(14), JSON.stringify(r || {}).slice(0, 160));
    await shot(name);
  };
  const walkTo = (dir, o = {}) => page.evaluate(([d, oo]) => window.planetEye.foot.walkTo(d, oo), [dir, o]);
  await page.evaluate(() => window.planetEye.foot.log(true));
  await stage('step-out', async () => ({ ok: await page.evaluate(() => window.planetEye.foot.leave()) }));
  for (let k = 0; k < 40; k++) { if (await page.evaluate(() => window.planetEye.foot.state()?.hero)) break; await page.waitForTimeout(500); }
  // the step-out walk down the gangway (~4 s) before the controls are ours
  for (let k = 0; k < 40; k++) { if (!(await page.evaluate(() => window.planetEye.foot.state()?.busy))) break; await page.waitForTimeout(250); }
  await page.waitForTimeout(500);
  // where the gangway put us down: we come back here to board
  const exitDir = await page.evaluate(() => { const p = window.planetEye.foot.state().pos, l = Math.hypot(...p); return p.map(v => v / l); });
  const town = await page.evaluate(() => window.planetEye.town());
  // walk into the town: measure frame times on the way
  await stage('into-town', async () => {
    const p = walkTo(town.dir, { near: Math.max(6, town.radius * 0.3), max: 300, run: true });
    await page.waitForTimeout(4000); const m = await measure(); const r = await p;
    return { ...r, workMs: +m.workMs.toFixed(1), workP95: +m.workP95.toFixed(1) };
  });
  await stage('in-town', async () => { const m = await measure(); return { workMs: +m.workMs.toFixed(1), workP95: +m.workP95.toFixed(1), folk: (await page.evaluate(() => window.planetEye.near().towns))?.folkTabard }; });
  // the nearest bridge: to one end of its road, over the deck, to the far side
  const cs = await page.evaluate(() => window.planetEye.crossings());
  // the nearest crossing with a real deck (a ford or stepping stones has none)
  const c = cs.find(x => x.built && x.kind && !/ford|stepping/.test(x.kind)) || cs[0];
  console.log(dev, 'bridge', c?.id, c?.kind, Math.round(c?.d || 0), 'm away');
  if (c) {
    const a = offset(c.dir, c.roadDir, -80), b = offset(c.dir, c.roadDir, 80);
    // (a long way from the town: stand 40 m short of the road's start, then walk the last of it)
    await stage('bridge-start', async () => { await page.evaluate(d => window.planetEye.foot.place(d), offset(c.dir, c.roadDir, -120)); await page.waitForTimeout(2500); await page.evaluate(() => window.planetEye.settle(30000)); return walkTo(a, { near: 3, max: 120 }); });
    // onto the deck: stop in the middle of the bridge for the picture (the camera behind, looking along the deck), then on
    await stage('on-bridge', async () => { const r = await walkTo(c.dir, { near: 1.5, max: 120 }); const st = await page.evaluate(() => window.planetEye.foot.state()); const m = await measure(); return { ...r, on: st.on, workMs: +m.workMs.toFixed(1), workP95: +m.workP95.toFixed(1) }; });
    await stage('over-bridge', async () => walkTo(b, { near: 3, max: 200 }));
    // into the river beside the bridge (downstream): wade, then swim
    const side = [c.dir[1] * c.roadDir[2] - c.dir[2] * c.roadDir[1], c.dir[2] * c.roadDir[0] - c.dir[0] * c.roadDir[2], c.dir[0] * c.roadDir[1] - c.dir[1] * c.roadDir[0]];
    const bank = offset(offset(c.dir, c.roadDir, 55), side, 60), mid = offset(c.dir, side, 60);
    await stage('river-bank', async () => walkTo(bank, { near: 3, max: 200 }));
    await stage('in-river', async () => walkTo(mid, { near: 4, max: 120 }));
  }
  // the sea: from the beach out into deep water (wade, then swim)
  if (coast) await stage('into-sea', async () => { await page.evaluate(d => window.planetEye.foot.place(d), coast.land); await page.waitForTimeout(2500); await page.evaluate(() => window.planetEye.settle(30000)); return walkTo(coast.at, { near: 120, max: 120 }); });
  // back to the ship, board, take off
  const ship = await page.evaluate(() => { const s = window.planetEye.state().ship; return s; });
  const shipDir = await page.evaluate(() => { const p = window.planetEye.shipPos?.(); return p; });
  await stage('back-to-ship', async () => { const side = offset(exitDir, [0, 1, 0], 30); await page.evaluate(d => window.planetEye.foot.place(d), side); await page.waitForTimeout(2500); return walkTo(exitDir, { near: 1.5, max: 120 }); });   // (to the gangway's foot)   // (the hull is solid now: 6.5 m from its middle is beside it)
  await stage('board', async () => ({ ok: await page.evaluate(() => window.planetEye.foot.board()) }));
  await stage('take-off', async () => { await page.evaluate(() => window.planetEye.ship({ autopilot: 'orbit' })); await page.waitForTimeout(12000); const h = await page.evaluate(() => window.planetEye.state().ship); return { alt: Math.round(h.alt), speed: Math.round(h.speed) }; });
  void ship;
  rows.push(...(await page.evaluate(() => window.planetEye.foot.log(false)) || []));
  // the feet against the drawn ground, every metre: on the ground → equal; on a deck / swimming → above it
  const onGround = rows.filter(r => r.on === 'ground' && r.swim === 0 && !r.air);   // (a fall after being put down somewhere is not standing)
  const worst = onGround.reduce((m, r) => Math.max(m, Math.abs(r.h - r.ground)), 0);
  const finest = rows.filter(r => r.level === r.finest).length;
  const res = { device: dev, metres: rows.length, onGround: onGround.length, worstFeetVsDrawn: +worst.toFixed(4), finestShare: rows.length ? +(finest / rows.length).toFixed(3) : 0, deck: rows.filter(r => r.on === 'deck').length, swim: rows.filter(r => r.swim >= 1).length, wade: rows.filter(r => r.wade > 0 && r.swim < 1).length, stages, errors: [...new Set(errors)].slice(0, 20), errorCount: errors.length, worstRows: onGround.map((r, i) => ({ ...r, i, off: r.h - r.ground })).sort((a, b) => Math.abs(b.off) - Math.abs(a.off)).slice(0, 8) };
  console.log(dev, 'metres', res.metres, 'worst feet vs drawn', res.worstFeetVsDrawn, 'finest share', res.finestShare, 'deck', res.deck, 'wade', res.wade, 'swim', res.swim, 'errors', errors.length, errors.slice(0, 3));
  fs.writeFileSync(`${out}/${tag}-${dev}.json`, JSON.stringify(res, null, 1));
  await page.close();
}
await browser.close();
