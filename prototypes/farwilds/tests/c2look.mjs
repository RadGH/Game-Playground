// Far Wilds C2 — one browser look at C2 (phone 390 × 844 with real CDP touches, or desktop with keys):
//   look:     the look fixes up close and far: the Salt Barrens (salt crust, shallows, stone forest, dunes), the Gloamwood
//             (blight oaks, gloom willows, violet grass), the Ashen Reach (black ground, glowing cracks), from the ground
//             and from far away;
//   front:    a corruption front: its dark ground and violet haze, blighted packs, the Blight Heart's fight, a rift;
//   monsters: the nine new monsters and their ways (charger, burrower, flier, caster, swarmer) caught mid-move;
//   dungeons: the Blight Warren (the Rot Mother's pods) and the Drowned Vault (the Warden's waves); the Salt Tomb's walls;
//   season:   ☰ → Season (the month's theme, its numbers, hunts, the reward track claimed), a season hunt on the map;
//   frames:   the phone frame (CPU 4× slower) in the wilds, a fight, inside a corruption front and in a C2 dungeon;
// no sideways scroll, 0 console errors. Pictures + numbers in prototypes/farwilds/shots/c2/.
//   node prototypes/farwilds/tests/c2look.mjs [--phone] [--seed 4242] [--only look,front,monsters,dungeons,season,frames] [--tag after]
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farwilds/shots/c2';
const seed = opt('seed', '4242'), only = opt('only', '');
const want = k => !only || only.split(',').includes(k);
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const results = [], errors = [], numbers = {};
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) }); log(ok ? 'PASS' : 'FAIL', name, typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 400)); };

const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox|boards)|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
// the board API stubbed in the page (nothing goes to a real server from a test)
await page.route(/\/api\/(?!boards\/)/, r => r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: { code: 'signed_out', message: 'Not signed in' } }) }));
await page.route('**/api/boards/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r.request().method() === 'POST' ? { ok: true, improved: { best: true }, ranks: { best: 1 }, of: { best: 1 }, above: {}, entry: {} } : { measure: 'best', total: 0, totalVerified: 0, entries: [], me: null, above: null }) }));
const wait = ms => page.waitForTimeout(ms);
const ptag = opt('tag', '');
const shot = name => page.screenshot({ path: `${out}/${ptag ? ptag + '-' : ''}${tag}-${name}.png` });
const ev = (fn, a) => page.evaluate(fn, a);
const cdp = await ctx.newCDPSession(page);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p[0], y: p[1], id: p[2] })) });
const box = async sel => page.locator(sel).first().boundingBox();
const tap = async sel => { const L = page.locator(sel).first(); if (!(await L.count())) { log('no', sel); return false; } await L.scrollIntoViewIfNeeded().catch(() => {}); const b = await box(sel); if (!b) return false; if (phone) { await touch('touchStart', [[b.x + b.width / 2, b.y + b.height / 2, 7]]); await wait(60); await touch('touchEnd', []); } else await page.locator(sel).first().click(); await wait(300); return true; };
const standAt = (x, z, dx = 0, dz = 1) => ev(([x, z, dx, dz]) => { const P = window.gameEye.app.play; P.travel?.reset?.(); P.teleport(x, z); P.hero.facing = Math.atan2(dx, dz); P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.atan2(-dx, -dz)); }, [x, z, dx, dz]);
const sideways = () => ev(() => document.documentElement.scrollWidth > innerWidth + 1);
const clearMonsters = () => ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); P.bosses?.clear?.(); });
const closeAll = () => ev(() => window.gameEye.app.windows.closeAll?.());
const winText = () => ev(() => document.querySelector('.uk-win:last-of-type')?.innerText || '');
const toasts = () => ev(() => [...document.querySelectorAll('.uk-toast, .fw-toast, [class*=toast]')].map(e => e.innerText).join(' | '));
/** a dry spot `d` m from Hearthstead (tries directions round it until one is on dry land inside the realm) */
const ringSpot = d => ev(d => {
  const A = window.gameEye.app, P = A.play, W = A.world, st = P.start, S = W.realm.size;
  for (let k = 0; k < 48; k++) {
    const a = k * 0.61 + 0.3, x = st[0] + Math.cos(a) * d, z = st[1] + Math.sin(a) * d;
    if (x < 300 || z < 300 || x > S - 300 || z > S - 300) continue;
    const w = W.water(x, z), g = W.ground(x, z);
    if (w !== null && w > g - 0.3) continue;
    const g2 = W.ground(x + 6, z), g3 = W.ground(x, z + 6);
    if (Math.abs(g2 - g) > 2.5 || Math.abs(g3 - g) > 2.5) continue;
    return [x, z, a];
  }
  return null;
}, d);
/** a picture of the ring from far away: the camera held 650 m back toward Hearthstead and 260 m up, looking out over it */
async function farView(name, on = true) {
  await ev(on => { const A = window.gameEye.app, P = A.play, h = P.hero, st = P.start; if (!on) { P.cam.hold(null); return; } const dx = h.x - st[0], dz = h.z - st[1], l = Math.hypot(dx, dz) || 1, x = h.x - dx / l * 650, z = h.z - dz / l * 650; P.cam.hold({ pos: [x, Math.max(A.world.ground(x, z), A.world.ground(h.x, h.z)) + 260, z], at: [h.x + dx / l * 500, A.world.ground(h.x, h.z), h.z + dz / l * 500] }); }, on);
  if (on) { await wait(7000); await shot(name); }
}
async function frames(label, fight = false) {
  if (fight) await ev(() => { const P = window.gameEye.app.play; window.__c2fight = setInterval(() => { P.hero.mp = P.hero.maxMp; P.act('skill', 'down'); P.act('skill', 'up'); P.act('attack', 'down'); P.act('attack', 'up'); }, 450); });
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ft = await ev(async () => { const t = []; let last = performance.now(); for (let k = 0; k < 240; k++) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); t.push(n - last); last = n; } t.sort((a, b) => a - b); return { median: +t[120].toFixed(1), p95: +t[228].toFixed(1) }; });
  const cost = await ev(() => { const A = window.gameEye.app, gl = A.world.view.renderer.getContext(), xs = []; for (let i = 0; i < 60; i++) { const t = performance.now(); A.play.frame(1 / 60); A.hud.update(1 / 60, A.play); gl.finish(); xs.push(performance.now() - t); } xs.sort((a, b) => a - b); return { median: +xs[30].toFixed(1), p95: +xs[57].toFixed(1), calls: A.world.view.renderer.info.render.calls }; });
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  if (fight) await ev(() => clearInterval(window.__c2fight));
  (numbers.frames ||= {})[label] = { ...ft, uncapped: cost, cpu: phone ? '4x slower' : 'normal' };
  log('frames', label, JSON.stringify(numbers.frames[label]));
}
const spawnPack = (list, ahead = 7) => ev(([list, ahead]) => {
  const P = window.gameEye.app.play, h = P.hero, fx = Math.sin(h.facing), fz = Math.cos(h.facing), A = window.gameEye.app;
  const pack = { id: 'c2-' + Math.random().toString(36).slice(2, 7), home: [h.x + fx * ahead, h.z + fz * ahead], ring: 'greenfold', night: false };
  const us = list.map(([monster, level], i) => { const V = A.D.recolours[monster]; const a = i * 2.4; const s = P.spotNear(h.x + fx * ahead + Math.cos(a) * 1.6, h.z + fz * ahead + Math.sin(a) * 1.6); const u = P.spawnMember(V ? { monster: V.monster, level, name: V.name, recolour: V.recolour, kind: monster } : { monster, level }, s, pack, null); if (u) u.maxHp = u.hp = 99999; return u; }).filter(Boolean);
  P.adopt(us, pack.id, pack.home); for (const u of us) u.threat?.set?.('hero', 5);
  return us.map(u => u.id);
}, [list, ahead]);

async function boot(cls = 'warrior', lvl = 14, clear = true) {
  await page.goto('http://localhost:8401/prototypes/farwilds/');
  if (clear) await ev(() => { localStorage.removeItem('farwilds.save'); localStorage.removeItem('farwilds.profile'); localStorage.removeItem('farwilds.bests'); for (const k of Object.keys(localStorage)) if (k.startsWith('rgs.board.farwilds')) localStorage.removeItem(k); });
  const tb = Date.now();
  if (!clear) await ev(() => sessionStorage.setItem('farwilds.go', 'continue'));
  await page.goto(clear ? `http://localhost:8401/prototypes/farwilds/?go=play&cls=${cls}&seed=${seed}&lvl=${lvl}` : 'http://localhost:8401/prototypes/farwilds/');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  numbers[clear ? 'loadSeconds' : 'reloadSeconds'] = Math.round((Date.now() - tb) / 100) / 10;
  await wait(2500);
  await ev(() => { const A = window.gameEye.app; A.play.hero.maxHp = A.play.hero.hp = 99999; A.play.hero.safeUntil = A.play.world.t + 9e5; });
}

const ringsOf = () => ev(() => window.gameEye.app.D.bands.rings.map((r, i, a) => ({ id: r.id, name: r.name, from: i ? a[i - 1].to : 0, to: r.to })));
const settleOn = async (x, z, dx, dz, ms = 7000) => { await clearMonsters(); await standAt(x, z, dx, dz); await wait(ms); };

try {
  await boot('mage', 60);
  log('loaded in', numbers.loadSeconds, 's');
  await ev(() => { const A = window.gameEye.app; A.sky.forceWeather('clear'); A.sky.setHour(11); A.char.fw.hazard = {}; });

  // ---------------------------------------------------------------- the look fixes, up close and far
  if (want('look')) {
    const R = await ringsOf();
    for (const r of R.filter(q => ['saltbarrens', 'ashen', 'gloamwood'].includes(q.id))) {
      const d = r.to ? (r.from + r.to) / 2 : r.from + 700;
      const s = await ringSpot(d);
      if (!s) { check(`${r.name}: a dry spot`, false, { d }); continue; }
      // stay clear of a corruption front for the plain look
      await ev(() => { const fw = window.gameEye.app.char.fw; fw.fronts = {}; for (const f of window.gameEye.app.fronts.fronts) fw.fronts[f.ring] = { base: 20, since: 0, quietUntil: 1e9, hearts: 0, rifts: 0 }; });
      await settleOn(s[0], s[1], Math.cos(s[2]), Math.sin(s[2]), 9000);
      await ev(() => { const A = window.gameEye.app; A.char.fw.hazard = {}; });
      const st = await ev(() => { const A = window.gameEye.app, P = A.play; return { where: document.querySelector('[data-where]')?.innerText || '', prov: A.world.realm.provinceAt?.(P.hero.x, P.hero.z)?.id, biome: (() => { const so = A.world.realm.newSurfaceOut(); const h = A.world.ground(P.hero.x, P.hero.z); A.world.realm.surfaceAt(P.hero.x, P.hero.z, h, 0, so); return so.biome; })(), detail: A.world.view.detail?.stats || null }; });
      check(`${r.name}: up close on its own ground`, st.where.includes(r.name), st);
      await shot(`look-${r.id}-ground`);
      // a lower, closer look across the ground (the detail near the camera)
      await ev(() => { const P = window.gameEye.app.play, h = P.hero, f = h.facing; P.cam.hold({ pos: [h.x - Math.sin(f) * 7, P.heightAt(h.x, h.z) + 5, h.z - Math.cos(f) * 7], at: [h.x + Math.sin(f) * 20, P.heightAt(h.x, h.z) + 1, h.z + Math.cos(f) * 20] }); });
      await wait(3500); await shot(`look-${r.id}-close`);
      await ev(() => window.gameEye.app.play.cam.hold(null));
      await farView(`look-${r.id}-far`); await farView('', false);
    }
  }

  // ---------------------------------------------------------------- a corruption front: inside, the heart, a rift
  if (want('front')) {
    await clearMonsters();
    await ev(() => { const A = window.gameEye.app; A.char.fw.fronts = {}; A.char.fw.clock = 24 * 60 * 1.5; A.sky.setHour(11); });     // a day and a half in: grown past its start
    const F = await ev(() => { const A = window.gameEye.app, f = A.fronts.fronts.find(o => o.ring === 'deepwood') || A.fronts.fronts[0]; return { ...f, r: A.fronts.radius(f.ring) }; });
    check('every ring past the Greenfold has a front, creeping with the clock', F && F.r > F.start, F);
    // inside, 40 m from its heart toward Hearthstead
    const st0 = await ev(() => window.gameEye.app.play.start);
    const l = Math.hypot(st0[0] - F.x, st0[1] - F.z) || 1, ix = F.x + (st0[0] - F.x) / l * Math.min(F.r * 0.6, 120), iz = F.z + (st0[1] - F.z) / l * Math.min(F.r * 0.6, 120);
    await settleOn(ix, iz, (F.x - ix) / l, (F.z - iz) / l, 9000);
    let blighted = [];
    for (let k = 0; k < 12 && !blighted.length; k++) { await wait(1000); blighted = await ev(() => [...window.gameEye.app.play.world.units.values()].filter(u => u.kind === 'monster' && u.fwBlight).map(u => u.name)); }
    const fs0 = await ev(() => ({ fr: window.gameEye.app.fronts.state(), sky: window.gameEye.app.sky.state(), line: document.querySelector('[data-sky]')?.innerText || '' }));
    check('inside a front: the HUD says so, the blight haze is up, blighted growth round you', !!fs0.fr.here && fs0.sky.realm === 'blight' && /monsters \+\d+ levels/.test(fs0.line) && fs0.fr.props > 0, { here: fs0.fr.here, realm: fs0.sky.realm, line: fs0.line, props: fs0.fr.props });
    check('inside a front: the packs are blighted (stronger, violet)', blighted.length > 0 && blighted.every(n => /^Blighted/.test(n)), { blighted: blighted.slice(0, 5) });
    await shot('front-inside');
    await ev(() => { const P = window.gameEye.app.play, h = P.hero, f = h.facing; P.cam.hold({ pos: [h.x - Math.sin(f) * 7, P.heightAt(h.x, h.z) + 5, h.z - Math.cos(f) * 7], at: [h.x + Math.sin(f) * 20, P.heightAt(h.x, h.z) + 1, h.z + Math.cos(f) * 20] }); });
    await wait(3000); await shot('front-close'); await ev(() => window.gameEye.app.play.cam.hold(null));
    // from far away: the front's dark ground and its rim
    await ev(([fx, fz, r]) => { const A = window.gameEye.app, P = A.play, st = P.start, dx = fx - st[0], dz = fz - st[1], l = Math.hypot(dx, dz) || 1, x = fx - dx / l * (r + 420), z = fz - dz / l * (r + 420); P.cam.hold({ pos: [x, A.world.ground(x, z) + 230, z], at: [fx, A.world.ground(fx, fz), fz] }); }, [F.x, F.z, F.r]);
    await wait(7000); await shot('front-far'); await ev(() => window.gameEye.app.play.cam.hold(null));
    // the map: the fronts as shaded circles
    await ev(() => window.gameEye.app.act('map', {})); await wait(2500); await shot('front-map');
    await ev(() => window.gameEye.app.act('map', {})); await wait(800); await closeAll();
    // the Blight Heart
    await clearMonsters();
    await settleOn(F.x + 14, F.z + 6, -1, -0.4, 4000);
    let heart = null;
    for (let k = 0; k < 10 && !heart; k++) { await wait(800); heart = await ev(() => { const P = window.gameEye.app.play; const u = [...P.world.units.values()].find(v => v.fwSpecial === 'heart'); return u ? { id: u.id, name: u.name, level: u.level } : null; }); }
    check('the Blight Heart stands at the front\'s middle', !!heart, heart);
    if (heart) {
      await ev(id => { const P = window.gameEye.app.play, u = P.world.units.get(id); u.threat?.set?.('hero', 5); u.maxHp = u.hp = 99999999; }, heart.id);
      await page.waitForFunction(() => window.gameEye.app.play.state().bosses.some(b => b.kind === 'blightHeart' && b.pulses > 0), null, { timeout: 15000 }).catch(() => {});
      await wait(600);
      const b1 = await ev(() => ({ b: window.gameEye.app.play.state().bosses.find(b => b.kind === 'blightHeart'), bar: document.querySelector('[data-bossname]')?.textContent || '' }));
      check('the heart\'s fight: its bar, and its pulse marked round it', b1.b && b1.b.pulses > 0 && /Blight Heart/.test(b1.bar), b1);
      await shot('front-heart-fight');
      // to its second phase: waves run out from it
      await ev(id => { const u = window.gameEye.app.play.world.units.get(id); u.hp = Math.round(u.maxHp * 0.5); }, heart.id);
      await page.waitForFunction(() => window.gameEye.app.play.state().bosses.some(b => b.kind === 'blightHeart' && b.waves > 0), null, { timeout: 15000 }).catch(() => {});
      await wait(500); await shot('front-heart-waves');
      const r0 = await ev(f => window.gameEye.app.fronts.radius(f), F.ring);
      await ev(id => window.gameEye.app.play.smite(id), heart.id); await wait(2500);
      const fs1 = await ev(f => ({ st: window.gameEye.app.fronts.state(), r: window.gameEye.app.fronts.radius(f) }), F.ring);
      check('the heart destroyed: the front shrinks back and holds still', fs1.st.hearts === 1 && fs1.r < r0 && fs1.st.fronts.find(f => f.ring === F.ring).quiet > 0, { r: [r0, fs1.r], hearts: fs1.st.hearts });
      await shot('front-heart-down');
    }
    // a rift on the rim: three waves, then it closes and pushes the front back
    await clearMonsters();
    await ev(() => { const A = window.gameEye.app; A.char.fw.fronts = {}; });
    const F2 = await ev(() => { const A = window.gameEye.app, f = A.fronts.fronts.find(o => o.ring === 'redbreaks') || A.fronts.fronts[1]; return { ...f, r: A.fronts.radius(f.ring) }; });
    const ex = F2.x + F2.r + 12, ez = F2.z;
    await settleOn(ex, ez, -1, 0, 5000);
    await ev(() => window.gameEye.app.fronts.openRiftHere());
    await wait(3500);
    const rr0 = await ev(f => window.gameEye.app.fronts.radius(f), F2.ring);
    await shot('front-rift');
    for (let w = 0; w < 5; w++) {
      await wait(1500);
      await ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster' && u.fwBlight) P.smite(u.id); });
      await wait(5000);
      if (!(await ev(() => window.gameEye.app.fronts.state().rift))) break;
    }
    const rs = await ev(f => ({ st: window.gameEye.app.fronts.state(), r: window.gameEye.app.fronts.radius(f) }), F2.ring);
    check('a rift: its waves beaten, it closes and the front draws back', rs.st.rifts >= 1 && rs.r < rr0, { r: [rr0, rs.r], rifts: rs.st.rifts, rift: rs.st.rift });
    numbers.front = { start: F.start, grown: F.r, after: rs.st };
  }

  // ---------------------------------------------------------------- the new monsters and their ways
  if (want('monsters')) {
    const kinds = await ev(() => Object.entries(window.gameEye.app.D.behave.monsters).map(([id, m]) => ({ id, behave: m.behave, name: window.gameEye.app.D.recolours[id]?.name })));
    check('at least six new monster kinds in the rings, five ways of fighting', kinds.length >= 6 && new Set(kinds.map(k => k.behave)).size === 5, kinds.map(k => k.id + ':' + k.behave));
    const s = await ringSpot(3200);
    const WANT = { charger: ['wind', 'rush'], burrower: ['under', 'rise'], flier: ['up', 'swoop'], caster: null, swarmer: null };
    for (const k of kinds.filter((q, i, a) => a.findIndex(o => o.behave === q.behave) === i || ['salt-mole', 'hollow-seer', 'gloom-bat'].includes(q.id))) {
      await settleOn(s[0], s[1], 1, 0, 1500);
      const n = k.behave === 'swarmer' ? 6 : k.behave === 'flier' ? 3 : 1;
      await ev(([id, n]) => {
        const A = window.gameEye.app, P = A.play, h = P.hero, V = A.D.recolours[id];
        const pack = { id: 'c2m-' + id, home: [h.x + 10, h.z], ring: 'redbreaks', night: false }, us = [];
        for (let i = 0; i < n; i++) { const sp = P.spotNear(h.x + 10 + Math.cos(i * 2.4) * 2, h.z + Math.sin(i * 2.4) * 2); const u = P.spawnMember({ monster: V.monster, level: 60, name: V.name, recolour: V.recolour, kind: id }, sp, pack, null); if (u) { u.maxHp = u.hp = 999999; u.threat?.set?.('hero', 5); us.push(u); } }
        P.adopt(us, pack.id, pack.home);
      }, [k.id, n]);
      const want = WANT[k.behave], KEY = { charger: 'charges', burrower: 'bursts', flier: 'swoops', caster: 'pools' }[k.behave];
      const c0 = await ev(() => window.gameEye.app.play.behave.state().counts);
      // caught mid-move (polled every frame), then its count must have grown
      if (want) await page.waitForFunction(w => window.gameEye.app.play.behave.state().units.some(u => w.includes(u.st)), want, { timeout: 14000, polling: 'raf' }).catch(() => {});
      else await wait(k.behave === 'caster' ? 4500 : 3000);
      if (k.behave === 'caster') await page.waitForFunction(() => window.gameEye.app.play.behave.state().counts.pools > 0, null, { timeout: 12000 }).catch(() => {});
      await shot(`monster-${k.id}`);
      if (KEY) await page.waitForFunction(([key, n]) => window.gameEye.app.play.behave.state().counts[key] > n, [KEY, c0[KEY]], { timeout: 14000 }).catch(() => {});
      const st = await ev(() => window.gameEye.app.play.behave.state());
      const seen = (KEY ? st.counts[KEY] > c0[KEY] : st.units.filter(u => u.kind === 'swarmer').length >= 4) ? st : null;
      check(`${k.name} fights as a ${k.behave}`, !!seen, seen ? { units: seen.units.slice(0, 4), counts: seen.counts } : null);
      if (k.behave === 'charger' || k.behave === 'burrower' || k.behave === 'flier') { await wait(2500); await shot(`monster-${k.id}-b`); }
      await clearMonsters(); await ev(() => window.gameEye.app.play.behave.clear());
    }
    numbers.behave = await ev(() => window.gameEye.app.play.behave.state().counts);
  }

  // ---------------------------------------------------------------- the two new dungeons and the Salt Tomb's walls
  if (want('dungeons')) {
    await clearMonsters();
    for (const theme of ['blight-warren', 'drowned-vault', 'salt-tomb']) {
      const site = await ev(t => window.gameEye.app.dungeons.sites.find(s => s.theme === t), theme);
      check(`a ${theme} entrance stands in the wilds`, !!site, site && { id: site.id, ring: site.ring, name: site.name });
      if (!site) continue;
      await standAt(site.x + Math.sin(site.facing) * 9, site.z + Math.cos(site.facing) * 9, -Math.sin(site.facing), -Math.cos(site.facing));
      await wait(3000);
      // (packs wake round the door: none may be fighting you when you go in)
      for (let k = 0; k < 4; k++) { await clearMonsters(); const ok = await ev(id => window.gameEye.app.dungeons.enter(id), site.id); if (ok !== false) break; await wait(500); }
      await page.waitForFunction(() => window.gameEye.app.dungeons.inside && !window.gameEye.app.busyOn, null, { timeout: 120000 });
      await wait(3000);
      await shot(`dungeon-${theme}-inside`);
      if (theme !== 'salt-tomb') {
        const D0 = await ev(() => window.gameEye.app.dungeons.state());
        if (D0.bossAt) {
          await ev(b => { const P = window.gameEye.app.play; const s = P.place.standAt(b[0] + 8, b[2] + 8); P.teleport(s.x, s.z); }, D0.bossAt);
          await ev(() => { const P = window.gameEye.app.play; P.hero.maxHp = P.hero.hp = 9999999; });
          let fb = null;
          for (let t = 0; t < 30 && !fb; t++) { await wait(500); fb = await ev(() => window.gameEye.app.play.state().bosses.find(b => ['rotMother', 'drownedWarden'].includes(b.kind) && b.seen) || null); }
          if (fb) await ev(() => { const P = window.gameEye.app.play; const id = window.gameEye.app.dungeons.state().boss; const u = P.world.units.get(id); if (u) { if (u.maxHp < 5e8) u.maxHp = u.hp = 99999999; u.threat?.set?.('hero', 5); } });
          await wait(theme === 'drowned-vault' ? 4500 : 2500);
          fb = await ev(() => window.gameEye.app.play.state().bosses.find(b => ['rotMother', 'drownedWarden'].includes(b.kind)) || null);
          check(`${theme}: its boss fights its own way (${theme === 'blight-warren' ? 'pods shield it' : 'waves run out from it'})`, fb && (theme === 'blight-warren' ? fb.pods > 0 : fb.waves > 0), fb);
          await shot(`dungeon-${theme}-boss`);
          if (theme === 'blight-warren' && fb?.pods) {
            const hp0 = await ev(() => { const P = window.gameEye.app.play, id = window.gameEye.app.dungeons.state().boss, u = P.world.units.get(id), h = u.hp; P.smite(id, { keep: true }); return h; });
            await wait(400);
            const shielded = await ev(h0 => { const P = window.gameEye.app.play, id = window.gameEye.app.dungeons.state().boss; return { hp0: h0, hp1: P.world.units.get(id)?.hp, alive: !!P.world.units.get(id)?.alive, bar: document.querySelector('[data-bossname]')?.parentElement?.innerText || '' }; }, hp0);
            check('the Rot Mother cannot be hurt while her pods stand', shielded.alive && shielded.hp1 >= shielded.hp0 - 1, shielded);
            await ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.name === 'Blight Pod') P.smite(u.id); }); await wait(1500);
            const after = await ev(() => window.gameEye.app.play.state().bosses.find(b => b.kind === 'rotMother'));
            check('her pods down: the shield falls', after && after.pods === 0, after);
          }
        } else check(`${theme}: boss spot known`, false, D0);
      }
      await ev(() => window.gameEye.app.dungeons.leave()); await wait(3000);
      await clearMonsters();
    }
  }

  // ---------------------------------------------------------------- the season
  if (want('season')) {
    await clearMonsters(); await closeAll();
    const se = await ev(() => window.gameEye.app.seasons.state());
    check('the month\'s season runs (its theme, numbers, world number)', se.id && se.theme && Object.keys(se.mods).length > 0 && se.world >= 1000, se);
    await ev(() => { const A = window.gameEye.app; A.seasons.points(130, 'test'); });
    await ev(() => window.gameEye.app.act('season', {})); await wait(1200);
    const t1 = await winText();
    check('☰ → Season: plain words, what it changes, its hunt, the reward track with Claim', /What it changes/.test(t1) && /Reward track/.test(t1) && /Claim/.test(t1), t1.slice(0, 300));
    await shot('season-window');
    await tap('[data-claim="0"]'); await wait(800);
    const cl = await ev(() => ({ claimed: window.gameEye.app.char.fw.season.claimed, text: document.querySelector('.uk-win:last-of-type')?.innerText || '' }));
    check('a reward claimed (marked Claimed, given)', cl.claimed.includes(0) && /Claimed/.test(cl.text), cl.claimed);
    await ev(() => document.querySelector('.uk-win:last-of-type [data-board]')?.scrollIntoView()); await wait(300);
    await shot('season-window-end');
    await closeAll();
    const hunts = await ev(() => window.gameEye.app.seasons.hunts().map(h => ({ name: h.name, at: h.at.map(Math.round), level: h.level })));
    check('the season\'s hunts: one in every ring past the Greenfold, on the map', hunts.length >= 6, hunts.slice(0, 3));
    if (hunts[1]) {
      await settleOn(hunts[1].at[0] + 15, hunts[1].at[1], -1, 0, 5000);
      const hu = await ev(() => [...window.gameEye.app.play.world.units.values()].find(u => u.fwSpecial === 'season')?.name || null);
      check('a hunt stands where the map shows it', !!hu, hu);
      await shot('season-hunt');
    }
  }

  // ---------------------------------------------------------------- frames (phone: CPU 4× slower), measured as C1 measured them
  // (the same spots and packs: wilds with the monsters cleared, then a fight with a pack of four), plus inside a front
  if (want('frames')) {
    await closeAll(); await clearMonsters();
    await ev(() => { const A = window.gameEye.app; A.char.fw.fronts = {}; A.char.fw.clock = 24 * 60 * 1.5; A.sky.forceWeather('clear'); });
    const F0 = await ev(() => { const A = window.gameEye.app, f = A.fronts.fronts.find(o => o.ring === 'deepwood'); return { x: f.x, z: f.z, r: A.fronts.radius(f.ring) }; });
    const spots = [['greenfold', 320], ['front', null], ['saltbarrens', 7200], ['ashen', 8400], ['gloamwood', 9400]];
    for (const [id, d] of spots) {
      const s = d ? await ringSpot(d) : [F0.x + F0.r * 0.4, F0.z, 0]; if (!s) continue;
      await standAt(s[0], s[1], Math.cos(s[2]), Math.sin(s[2])); await wait(6000); await clearMonsters(); await wait(500);
      await frames(`${id} wilds`);
      await ev(() => { const P = window.gameEye.app.play; P.hero.maxHp = P.hero.hp = 99999; P.hero.safeUntil = P.world.t + 900; });
      const pack = id === 'greenfold' || id === 'front' ? [['goblin_warrior', 14], ['goblin_warrior', 14], ['orc_grunt', 14], ['barn_rat', 14]] : (await ev(id => window.gameEye.app.D.bands.rings.find(r => r.id === id).roster.slice(0, 4).map(e => [e.monster, 60]), id));
      await spawnPack(pack, 7); await wait(1200);
      await frames(`${id} fight`, true);
      await clearMonsters();
    }
    const F_ = numbers.frames || {};
    if (phone) check('phone frame near C1 (wilds ~20 ms, fight ~30 ms median; shadows on Low now)', Object.entries(F_).every(([k, v]) => v.median < (/fight/.test(k) ? 40 : 30)), F_);
  }

} catch (e) {
  errors.push('TEST ' + (e.stack || e.message).slice(0, 600));
  await shot('zz-error').catch(() => {});
}
check('no sideways scroll', !(await sideways().catch(() => false)));
check('0 console errors', errors.length === 0, errors.slice(0, 8));
writeFileSync(`${out}/look-${tag}${ptag ? '-' + ptag : ''}.json`, JSON.stringify({ when: new Date().toISOString(), seed, results, numbers, errors }, null, 1));
const fails = results.filter(r => !r.ok);
log(`${results.length - fails.length}/${results.length} passed`);
await browser.close();
process.exit(fails.length ? 1 : 0);
