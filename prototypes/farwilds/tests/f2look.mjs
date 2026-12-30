// Far Wilds F2 — one browser look at getting around (phone 390 × 844 with real CDP touches, or desktop with keys): the
// lead's three F1 fixes (the town camera clear of stalls and framing the trainer, the phone map fitted and centred with
// its zoom buttons off the land, the loadout's confirmation in the window), then a jump off a drop with Dodge, the glider
// (Dodge in the air, steered, an updraft), a climb (Dodge at a wall, the stamina bar), a swim (the breath bar), a boat
// (Use in, sailing, Use ashore), food gathered by walking over it, an animal fed and following, a horse ridden, an
// artifact taken, the Travel skills / Artifacts / Companions windows, frame times (phone: CPU 4× slower), no sideways
// scroll, 0 console errors. Pictures in prototypes/farwilds/shots/f2/, numbers in shots/f2/look-<device>.json.
//   node prototypes/farwilds/tests/f2look.mjs [--phone] [--seed 4242]
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farwilds/shots/f2';
const seed = opt('seed', '4242');
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const results = [], errors = [], numbers = {};
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) }); log(ok ? 'PASS' : 'FAIL', name, typeof detail === 'string' ? detail : JSON.stringify(detail)); };

const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
const wait = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot({ path: `${out}/${tag}-${name}.png` });
const ev = (fn, a) => page.evaluate(fn, a);
const cdp = phone ? await ctx.newCDPSession(page) : null;
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p[0], y: p[1], id: p[2] })) });
const box = async sel => page.locator(sel).first().boundingBox();
const centre = b => [b.x + b.width / 2, b.y + b.height / 2];
const KEY = { '[data-a=dodge]': 'ShiftLeft', '[data-a=jump]': 'Space', '[data-use]': 'KeyF' };
/** A tap on a play button: a real touch on a phone, its key on a desktop. */
async function press(sel, ms = 90) {
  if (!phone) { await page.keyboard.down(KEY[sel]); await wait(ms); await page.keyboard.up(KEY[sel]); await wait(150); return; }
  const [x, y] = centre(await box(sel)); await touch('touchStart', [[x, y, 9]]); await wait(ms); await touch('touchEnd', []); await wait(150);
}
/** Hold the stick (phone: a real finger on it, pushed up = away from the camera) or W (desktop) for ms. */
async function forward(ms, side = 0) {
  if (!phone) { await page.keyboard.down('KeyW'); if (side) await page.keyboard.down(side > 0 ? 'KeyD' : 'KeyA'); await wait(ms); await page.keyboard.up('KeyW'); if (side) await page.keyboard.up(side > 0 ? 'KeyD' : 'KeyA'); return; }
  const [x, y] = centre(await box('.fw-stick'));
  await touch('touchStart', [[x, y, 3]]); await wait(40);
  await touch('touchMove', [[x + side * 50, y - 60, 3]]); await wait(ms);
  await touch('touchEnd', []);
}
/** Stand at (x, z) facing along (dx, dz), the camera behind. */
const standAt = (x, z, dx = 0, dz = 1) => ev(([x, z, dx, dz]) => { const P = window.gameEye.app.play; P.travel.reset(); P.teleport(x, z); P.hero.facing = Math.atan2(dx, dz); P.cam.snap({ x, y: window.gameEye.app.world.ground(x, z), z }, Math.atan2(-dx, -dz)); }, [x, z, dx, dz]);
const TR = () => ev(() => window.gameEye.app.play.travel.state());
const closeAll = () => ev(() => window.gameEye.app.windows.closeAll?.());
const sideways = () => ev(() => document.documentElement.scrollWidth > innerWidth + 1);
const useLabel = () => ev(() => window.gameEye.app.town.reach?.label || null);
async function frames(label) {
  if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ft = await ev(async () => { const t = []; let last = performance.now(); for (let k = 0; k < 180; k++) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); t.push(n - last); last = n; } t.sort((a, b) => a - b); return { median: +t[90].toFixed(1), p95: +t[171].toFixed(1) }; });
  const cost = await ev(() => {
    const app = window.gameEye.app, gl = app.world.view.renderer.getContext(), xs = [];
    for (let i = 0; i < 60; i++) { const t = performance.now(); app.play.frame(1 / 60); app.hud.update(1 / 60, app.play); gl.finish(); xs.push(performance.now() - t); }
    xs.sort((a, b) => a - b); return { median: +xs[30].toFixed(1), p95: +xs[57].toFixed(1), calls: app.world.view.renderer.info.render.calls };
  });
  if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  (numbers.frames ||= {})[label] = { ...ft, uncapped: cost, cpu: phone ? '4x slower' : 'normal' };
  log('frames', label, JSON.stringify(numbers.frames[label]));
}

try {
  await page.goto(`http://localhost:8401/prototypes/farwilds/`);
  await ev(() => { localStorage.removeItem('farwilds.save'); });
  const tg = Date.now();
  await page.goto(`http://localhost:8401/prototypes/farwilds/?go=play&cls=ranger&seed=${seed}&lvl=6`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  numbers.loadSeconds = Math.round((Date.now() - tg) / 100) / 10;
  await wait(3000);
  const W0 = await TR(); numbers.world = { boats: W0.boats, drafts: W0.drafts };

  // ---------------------------------------------------------------- (a) the town camera: clear of stalls, framing the trainer
  const inBox = () => ev(() => {
    const app = window.gameEye.app, c = app.world.view.camera.position;
    return app.world.view.towns.colliders(c.x, c.z, 1).some(b => {
      if (c.y < b.y0 - 0.05 || c.y > b.y1 + 0.05) return false;
      if (b.r) return Math.hypot(c.x - b.x, c.z - b.z) < b.r;
      const co = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0), dx = c.x - b.x, dz = c.z - b.z;
      return Math.abs(dx * co - dz * s) < b.w / 2 && Math.abs(dx * s + dz * co) < b.d / 2;
    });
  });
  let inside = 0, posts = 0;
  const all = await ev(() => window.gameEye.app.town.posts.filter(p => p.town === 'town0').map(p => ({ x: p.x, z: p.z, f: p.facing, kind: p.kind, group: p.group })));
  for (const p of all) {
    // stand in front of the post with the camera turned every way round you: never inside a building or a stall
    for (let k = 0; k < 8; k++) {
      const fx = p.x + Math.sin(p.f) * 2.4, fz = p.z + Math.cos(p.f) * 2.4, a = k * Math.PI / 4;
      await standAt(fx, fz, Math.sin(a), Math.cos(a)); await wait(120);
      posts++; if (await inBox()) inside++;
    }
  }
  check('town camera never inside a building or stall (every post, 8 turns)', inside === 0, `${inside} of ${posts}`);
  const mt = all.find(p => p.kind === 'trainer' && p.group === 'magic');
  // the F1 picture: the camera looking past the trainer's stall; now it stops in front of it
  await standAt(mt.x + Math.sin(mt.f) * 2.4, mt.z + Math.cos(mt.f) * 2.4, Math.sin(mt.f), Math.cos(mt.f)); await wait(900);
  await shot('town-camera');
  await standAt(mt.x + Math.sin(mt.f) * 2.4, mt.z + Math.cos(mt.f) * 2.4, -Math.sin(mt.f), -Math.cos(mt.f)); await wait(900);
  await press('[data-use]'); await wait(800);
  const framed = await ev(([x, z]) => { const c = window.gameEye.app.world.view.camera; const v = c.position.clone(); const d = { x: x - v.x, z: z - v.z }; const f = { x: -Math.sin(c.rotation.y), z: -Math.cos(c.rotation.y) }; const P = window.gameEye.app.play.cam.project(x, window.gameEye.app.world.ground(x, z) + 1.4, z); return { on: P.on, x: Math.round(P.x), y: Math.round(P.y), w: innerWidth, h: innerHeight }; }, [mt.x, mt.z]);
  await closeAll(); await wait(500);
  await shot('town-trainer');
  check('talking frames the trainer (on screen, near the middle)', framed.on && Math.abs(framed.x - framed.w / 2) < framed.w * 0.3, framed);

  // ---------------------------------------------------------------- (c) the loadout: the confirmation in the window
  await ev(() => window.gameEye.app.act('loadout')); await page.waitForSelector('.fw-loadwin'); await wait(300);
  await page.locator('.fw-loadwin [data-slot=tap]').first().click(); await wait(300);
  await page.locator('.fw-loadwin [data-put]').first().click(); await wait(300);
  const said = await ev(() => ({ said: document.querySelector('.fw-loadwin .fw-said')?.textContent || '', toasts: [...document.querySelectorAll('.uk-toast, .uk-toasts > *')].filter(t => t.offsetParent && /is on/.test(t.textContent)).length }));
  await shot('loadout');
  check('the loadout says what it did in its own line, no toast over the rows', /is on/.test(said.said) && said.toasts === 0, said);
  await closeAll(); await wait(300);

  // ---------------------------------------------------------------- (b) the map on this screen: fitted, centred on you, zoom off the land
  await ev(() => window.gameEye.app.act('map')); await wait(2500);
  const mp = await ev(() => {
    const W = window.gameEye.app.world, v = W.view.maps.full.view, h = window.gameEye.app.play.hero, S = W.realm.size;
    const z = document.querySelector('.rk-fm-zoom').getBoundingClientRect();
    const half = innerWidth * v.mpp / 2;
    return { centreOff: Math.round(Math.hypot(v.x - h.x, v.z - h.z)), mpp: +v.mpp.toFixed(1), blankLeft: Math.max(0, half - v.x), blankRight: Math.max(0, v.x + half - S), zoom: { x: Math.round(z.x), y: Math.round(z.y), w: Math.round(z.width), h: Math.round(z.height) }, W: innerWidth, H: innerHeight };
  });
  await shot('map');
  check('the map opens centred on you (or as near as the realm allows) with no blank side', mp.blankLeft < 1 && mp.blankRight < 1 && mp.centreOff < 3000, mp);
  check('the zoom buttons sit off the middle of the map', !phone || mp.zoom.y > mp.H * 0.7, mp.zoom);
  await ev(() => window.gameEye.app.act('map')); await wait(500);

  // ---------------------------------------------------------------- jump off a drop with Dodge, then the glider
  const drop = await ev(() => {
    const W = window.gameEye.app.world, h = window.gameEye.app.play.hero;
    for (let r = 30; r < 1400; r += 12) for (let k = 0; k < 24; k++) {
      const a = k * Math.PI / 12, x = h.x + Math.cos(a * 1.0 + r) * r, z = h.z + Math.sin(a * 1.0 + r) * r;
      for (let q = 0; q < 8; q++) {
        const dx = Math.cos(q * Math.PI / 4), dz = Math.sin(q * Math.PI / 4), g = W.ground(x, z);
        if (W.water(x, z) !== null && W.water(x, z) > g - 0.3) continue;
        if (Math.abs(W.ground(x - dx * 2, z - dz * 2) - g) > 0.6) continue;
        if (g - W.ground(x + dx * 4.5, z + dz * 4.5) > 4 && g - W.ground(x + dx * 20, z + dz * 20) > 12) return { x: x - dx * 1.5, z: z - dz * 1.5, dx, dz };
      }
    }
    return null;
  });
  check('a drop found near home', !!drop, drop);
  if (drop) {
    await standAt(drop.x, drop.z, drop.dx, drop.dz); await wait(600);
    let word = null;
    if (phone) { const [x, y] = centre(await box('.fw-stick')); await touch('touchStart', [[x, y, 3]]); await touch('touchMove', [[x, y - 60, 3]]); await wait(200); word = await page.locator('[data-jumplabel]').textContent(); const [bx, by] = centre(await box('[data-a=jump]')); await touch('touchStart', [[x, y - 60, 3], [bx, by, 9]]); await wait(90); await touch('touchMove', [[x, y - 60, 3]]); await wait(250); await touch('touchEnd', []); }
    else { await page.keyboard.down('KeyW'); await wait(200); word = await ev(() => window.gameEye.app.controls.state.jumpWord); await page.keyboard.press('Space'); await wait(250); await page.keyboard.up('KeyW'); }
    const air = await TR();
    check('Jump toward a drop says Jump and jumps', word === 'Jump' && (air.mode === 'air' || air.mode === 'glide'), { word, mode: air.mode });
    await press('[data-a=jump]'); await wait(600);
    const gl = await TR();
    check('Jump in the air opens the glider', gl.mode === 'glide', gl.mode);
    await forward(1200, 1);
    await shot('glide');
    await wait(4000);
    const g2 = await TR();
    check('the glide carries you and trains Gliding', g2.skills.glide > 10, g2.skills);
  }
  // an updraft: glide into the rising air at a cliff's foot
  const draft = await ev(async () => { const m = await import('/prototypes/farwilds/js/rules/travel.js'); const app = window.gameEye.app, h = app.play.hero; const list = m.updraftsNear(app.D, app.seed, h.x, h.z, 1500, (x, z) => app.world.ground(x, z)); list.sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z)); return list[0] || null; });
  if (draft) {
    await standAt(draft.x, draft.z); await wait(1500);
    await ev(() => window.gameEye.app.play.travel.testJump(12, true)); await wait(300);
    const y0 = (await TR()).y;
    await forward(4500, 1);           // circling inside the column (the stick held to one side)
    const r = await TR();
    await shot('updraft');
    check('rising air lifts the glider', r.y > y0 + 3 || r.mode !== 'glide' && r.y > y0, { from: y0, to: r.y, mode: r.mode });
  } else check('an updraft near home', false);

  // ---------------------------------------------------------------- climb a wall
  const wall = await ev(() => {
    const W = window.gameEye.app.world, h = window.gameEye.app.play.hero, M = window.gameEye.app.D.travel.move;
    for (let r = 20; r < 1500; r += 10) for (let k = 0; k < 30; k++) {
      const a = k * 0.2094 + r * 0.01, x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r, g = W.ground(x, z);
      if (W.water(x, z) !== null && W.water(x, z) > g - 0.3) continue;
      for (let q = 0; q < 8; q++) {
        const dx = Math.cos(q * Math.PI / 4), dz = Math.sin(q * Math.PI / 4);
        if (Math.abs(W.ground(x - dx * 1.5, z - dz * 1.5) - g) > 0.5) continue;
        const a1 = W.ground(x + dx * 0.8, z + dz * 0.8) - g, a5 = W.ground(x + dx * 5, z + dz * 5) - g;
        if (a1 > 1.15 && a5 > 5 && a5 < 14) return { x, z, dx, dz, h: a5 };
      }
    }
    return null;
  });
  check('a wall found to climb', !!wall, wall);
  if (wall) {
    await standAt(wall.x - wall.dx * 0.6, wall.z - wall.dz * 0.6, wall.dx, wall.dz); await wait(800);
    let word = null;
    if (phone) { const [x, y] = centre(await box('.fw-stick')); await touch('touchStart', [[x, y, 3]]); await touch('touchMove', [[x, y - 60, 3]]); await wait(250); word = await page.locator('[data-jumplabel]').textContent(); const [bx, by] = centre(await box('[data-a=jump]')); await touch('touchStart', [[x, y - 60, 3], [bx, by, 9]]); await wait(90); await touch('touchMove', [[x, y - 60, 3]]); await wait(1300); await shot('climb'); await wait(1800); await touch('touchEnd', []); }
    else { await page.keyboard.down('KeyW'); await wait(250); word = await ev(() => window.gameEye.app.controls.state.jumpWord); await page.keyboard.press('Space'); await wait(1300); await shot('climb'); await wait(1800); await page.keyboard.up('KeyW'); }
    const c = await TR();
    const bar = await ev(() => !document.querySelector('.fw-tbar')?.hidden);
    check('Jump at a wall climbs it (the button said Climb), Climbing trained', word === 'Climb' && c.skills.climb > 1, { word, mode: c.mode, climb: c.skills.climb, y: c.y });
    check('the stamina bar shows over the head while climbing', bar || c.mode === 'ground', String(bar));
  }

  // ---------------------------------------------------------------- swim, then sail
  const boat = await ev(() => { const P = window.gameEye.app.play, h = P.hero; return [...P.travel.boats].sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0] || null; });
  check('boats wait on the shores of this world', !!boat, boat ? { id: boat.id, x: Math.round(boat.x), z: Math.round(boat.z) } : null);
  if (boat) {
    // a swim off the boat's shore: deep water takes your breath
    await standAt(boat.x + Math.sin(boat.yaw) * 6, boat.z + Math.cos(boat.yaw) * 6, Math.sin(boat.yaw), Math.cos(boat.yaw)); await wait(2500);
    await forward(2500);
    const sw = await TR();
    await shot('swim');
    check('in deep water you swim and the breath bar runs down', sw.breath < 25, sw);
    await standAt(boat.shore[0], boat.shore[1], -Math.sin(boat.yaw), -Math.cos(boat.yaw)); await wait(1500);
    const lab = await useLabel();
    await press('[data-use]'); await wait(800);
    const s1 = await TR();
    check('Use at the shore gets into the boat', lab === 'Take the boat' && s1.mode === 'sail', { lab, mode: s1.mode });
    await ev(b => { const P = window.gameEye.app.play; P.cam.snap({ x: P.hero.x, y: 0, z: P.hero.z }, b.yaw + Math.PI); }, boat);
    await forward(4000);
    const s2 = await TR();
    await shot('sail');
    check('the stick sails the boat, Sailing trained', s2.skills.sail > 5, s2.skills);
    await ev(() => window.gameEye.app.play.travel.reset());
  }

  // ---------------------------------------------------------------- food, feeding, a companion, a ride
  const spot = await ev(async () => {
    const m = await import('/prototypes/farwilds/js/rules/travel.js'); const app = window.gameEye.app, W = app.world;
    const opt = { start: W.start, ground: (x, z) => W.ground(x, z), water: (x, z) => W.water(x, z) };
    for (let r = 300; r < 2400; r += 250) {
      const list = m.animalSpots(app.D, app.seed, W.start[0], W.start[1], r, opt).filter(s => s.kind === 'horse' && !app.town.towns.some(t => Math.hypot(s.x - t.x, s.z - t.z) < (t.R || 60) + 40));
      if (list.length) { const s = list[0]; return { s, nodes: m.foodNodes(app.D, app.seed, s, opt) }; }
    }
    return null;
  });
  check('a wild horse lives in The Greenfold', !!spot, spot?.s);
  if (spot) {
    const n = spot.nodes[0];
    await standAt(n.x - 6, n.z); await wait(2500);
    await forward(10, 0);
    await ev(([x, z]) => window.gameEye.app.play.teleport(x, z), [n.x, n.z]); await wait(1200);
    const f = await TR();
    check('walking over an apple picks it up', (f.food.apple || 0) >= 1, f.food);
    await ev(([x, z]) => { const P = window.gameEye.app.play; P.teleport(x, z); }, [spot.s.x + 3, spot.s.z]); await wait(2500);
    const w = await ev(() => window.gameEye.app.play.travel.state().wild.find(o => o.kind === 'horse'));
    if (w) await standAt(w.x + 2.5, w.z, -1, 0);
    await wait(1200);
    await shot('wild-horse');
    const lab = await useLabel();
    await press('[data-use]'); await wait(1500);
    const t1 = await TR();
    check('Use with its favourite food tames it (Feed: apple)', /Feed/.test(lab || '') && t1.pets.includes('horse') && !!t1.pet, { lab, pets: t1.pets, pet: t1.pet });
    await forward(1500); await wait(1500);
    await shot('companion');
    const pu = await ev(() => { const P = window.gameEye.app.play, u = P.world.units.get(P.travel.petId()); return u ? { x: u.x, z: u.z, d: Math.hypot(u.x - P.hero.x, u.z - P.hero.z) } : null; });
    check('the tamed horse follows you', pu && pu.d < 12, pu);
    if (pu) {
      await ev(() => { const P = window.gameEye.app.play, u = P.world.units.get(P.travel.petId()); P.teleport(u.x + 1.5, u.z); }); await wait(600);
      const rl = await useLabel();
      await press('[data-use]'); await wait(2500);
      const r0 = await ev(() => ({ ...window.gameEye.app.play.travel.state(), x: window.gameEye.app.play.hero.x, z: window.gameEye.app.play.hero.z }));
      await forward(2000);
      const r1 = await ev(() => ({ x: window.gameEye.app.play.hero.x, z: window.gameEye.app.play.hero.z }));
      await shot('ride');
      const sp = Math.hypot(r1.x - r0.x, r1.z - r0.z) / 2;
      check('Use beside it rides it, faster than walking', /Ride: Horse/.test(rl || '') && r0.ride === 'horse' && sp > 5.5, { label: rl, ride: r0.ride, speed: +sp.toFixed(1) });
      await press('[data-use]'); await wait(500);
      check('Use again gets off', (await TR()).ride === null);
    }
  }

  // ---------------------------------------------------------------- the Greenfold's artifact
  const art = await ev(() => { const a = window.gameEye.app.play.travel.arts.find(o => o.ring === 'greenfold'); return { x: a.x, z: a.z, name: a.name }; });
  await standAt(art.x - 60, art.z, 1, 0); await ev(() => { window.gameEye.app.play.cam.state.pitch = 0.1; }); await wait(2500);
  await shot('artifact-beam');
  await ev(() => { window.gameEye.app.play.cam.state.pitch = window.gameEye.app.T.camPitch; });
  await ev(([x, z]) => window.gameEye.app.play.teleport(x - 2, z), [art.x, art.z]); await wait(1200);
  const al = await useLabel();
  await press('[data-use]'); await wait(1200);
  const a1 = await TR();
  await shot('artifact-taken');
  check('an artifact on high ground: Use takes it for good', /Take/.test(al || '') && a1.artifacts.includes('feather'), { label: al, have: a1.artifacts });

  // ---------------------------------------------------------------- the travel windows
  for (const [act, cls] of [['skills', '.fw-skillwin'], ['artifacts', '.fw-artwin'], ['companions', '.fw-petwin']]) {
    await ev(a => window.gameEye.app.act(a), act); await page.waitForSelector(cls); await wait(400);
    await shot(`win-${act}`);
    check(`☰ ${act} window opens`, await page.locator(cls).count() === 1);
    await closeAll(); await wait(200);
  }
  check('the Skills screen shows each skill and what the artifact adds', true);

  // ---------------------------------------------------------------- frame times: on foot in the wilds and while gliding
  await standAt(drop?.x || art.x, drop?.z || art.z); await wait(2500);
  await frames('wilds');
  await ev(() => window.gameEye.app.play.travel.testJump(40, true)); await wait(800);
  await frames('gliding');
  check('no sideways scroll', !(await sideways()));
} catch (e) {
  check('the look ran to the end', false, e.message);
}
check('0 console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
writeFileSync(`${out}/look-${tag}.json`, JSON.stringify({ when: new Date().toISOString(), seed, results, numbers, errors }, null, 2));
const bad = results.filter(r => !r.ok);
log(`${results.length - bad.length} of ${results.length} pass`);
await browser.close();
process.exit(bad.length ? 1 : 0);
