// Far Wilds — the owner's 2026-12-28/29 reports about the land itself, looked at in a real page:
//   door (343) the inn's front door · trunk (352) the cut end of a felled tree, falling and lying · town (356) what grows
//   in and round a town · air (364, 367) near trees and grass against the ground in dust · bridge (365, 366) walking on a
//   bridge and up its ends · snow (367) snow and blizzard on grass, near trees and far trees
//   node prototypes/farwilds/tests/r1-kits-look.mjs [--phone] [--tag before|after] [--only door,trunk,town,air,bridge,snow]
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs). Pictures: shots/r1/kits-*.jpg
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = args.includes('--phone'), tag = opt('tag', 'after'), only = opt('only', ''), want = k => !only || only.split(',').includes(k), after = tag !== 'before';
const out = 'prototypes/farwilds/shots/r1', dev = phone ? 'phone' : 'desktop', seed = Number(opt('seed', 4242));
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const results = [], errors = [], numbers = {};
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, JSON.stringify(detail).slice(0, 600)); };
const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (/realmkit towns/.test(m.text())) log(m.text()); if (m.type() === 'error' && /shader|program|GLSL/i.test(m.text())) errors.push(m.text().slice(0, 700)); });
await page.route(/\/api\//, r => r.fulfill({ status: 401, body: '{}' }));
const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
const shot = n => page.screenshot({ path: `${out}/kits-${tag}-${dev}-${n}.jpg`, quality: 82, type: 'jpeg' });
const hold = (pos, at) => ev(([pos, at]) => window.gameEye.app.play.cam.hold(pos ? { pos, at } : null), [pos, at]);
const settled = async (ms = 1500) => { await page.waitForFunction(() => { const V = window.gameEye.app.world.view; return V.ground.settled && V.trees.settled && V.detail.settled && !V.towns.stats.building; }, null, { timeout: 40000 }).catch(() => log('  (still building)')); await wait(ms); };
const go = async (x, z, ms) => { await hold(null); await ev(([x, z]) => { const A = window.gameEye.app, P = A.play; P.teleport(x, z); for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); P.hero.safeUntil = P.world.t + 9e5; }, [x, z]); await wait(1500); await settled(ms); };
const G = (x, z) => ev(([x, z]) => window.gameEye.app.world.realm.groundAt(x, z), [x, z]);
const weather = async (id, h = 11) => { await ev(([id, h]) => { const S = window.gameEye.app.sky; S.forceWeather(id); S.setHour(h); }, [id, h]); await wait(7000); };

try {
  await page.goto(`http://localhost:8401/prototypes/farwilds/?go=play&cls=warrior&seed=${seed}&lvl=20${phone ? '&shadows=low' : ''}`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  await wait(1500);
  await ev(() => { const A = window.gameEye.app; A.T.maxMonsters = 0; A.play.hero.maxHp = A.play.hero.hp = 99999; A.sky.forceWeather('clear'); A.sky.setHour(11); A.char.fw.hazard = {}; if (A.boards?.ui) { A.boards.ui.hidePrompt?.(); A.boards.ui.ask = () => {}; } for (const u of [...A.play.world.units.values()]) if (u.kind === 'monster') A.play.world.units.delete(u.id); });
  await page.addStyleTag({ content: 'body[data-mode="play"] [class*="hud"], .uk-toasts, .rk-mini { opacity: 0 !important; }' });
  log('in play');
  const world = await ev(async () => {
    const A = window.gameEye.app, R = A.world.realm;
    return { towns: R.net.towns.map(t => ({ id: t.id, preset: t.preset, x: t.x, z: t.z, yaw: t.yaw, R: t.R, tier: t.tier, start: !!t.start, look: t.look || null })),
      bridges: R.net.bridges.map((b, i) => { const s = b.spec, dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz); return { i, kind: b.kind, a: s.a, b: s.b, ya: s.ya, yb: s.yb, W: s.width, da: +(s.ya - R.groundAt(s.a[0] - dx / L, s.a[1] - dz / L)).toFixed(2), db: +(s.yb - R.groundAt(s.b[0] + dx / L, s.b[1] + dz / L)).toFixed(2), wet: b.kind === 'ford' || b.kind === 'stepping' }; }) };
  });
  const home = world.towns.find(t => t.start);
  numbers.bridges = world.bridges.filter(b => !b.wet).map(b => [b.i, b.kind, b.da, b.db]); log('bridges', JSON.stringify(numbers.bridges));

  if (want('door')) {
    const d = await ev(async id => {
      const R = window.gameEye.app.world.realm, { planSettlement } = await import('/housekit/js/settlement.js'), { HK_PRESETS } = await import('/realmkit/js/network.js'), { townSeed } = await import('/realmkit/js/townbuild.js');
      const S = await fetch('/housekit/data/styles.json').then(r => r.json()), t = R.net.towns.find(o => o.id === id);
      const P = planSettlement(t.preset, S, HK_PRESETS, { seed: townSeed(R, t), quality: 'medium', groundAt: () => t.level, tier: t.tier });
      const c = Math.cos(t.yaw), s = Math.sin(t.yaw), h = P.layout.houses.find(h => h.house.kind === 'inn') || P.layout.houses.find(h => h.house.kind), H = h.house, W = (x, z) => [t.x + x * c + z * s, t.z - x * s + z * c];
      return { kind: H.kind, at: W(...H.door.at), mid: W(...H.at), y: H.floorY, missing: [...(window.gameEye.app.world.view.towns.kit()?.kit.stats.missing || [])] };
    }, home.id);
    const dx = d.at[0] - d.mid[0], dz = d.at[1] - d.mid[1], l = Math.hypot(dx, dz);
    await go(d.at[0] + dx / l * 14, d.at[1] + dz / l * 14);
    await hold([d.at[0] + dx / l * 6, d.y + 1.9, d.at[1] + dz / l * 6], [d.at[0], d.y + 1.5, d.at[1]]); await wait(900); await shot('door');
    if (after) check('no wall piece is missing from the House Kit', d.missing.length === 0, d);
    else log('missing pieces', JSON.stringify(d.missing));
  }
  if (want('town')) {
    for (const t of [home, world.towns.find(t => t.preset !== home.preset), ...(phone ? [] : [world.towns.find(t => t.preset === 'hearth-village' && !t.start)])].filter(Boolean)) {
      await go(t.x + t.R * 0.5, t.z + t.R * 0.5, 2500);
      const y = await G(t.x, t.z), a = t.yaw + 0.7, k = t.R * 1.25;
      await hold([t.x - Math.sin(a) * k, y + t.R * 0.62, t.z - Math.cos(a) * k], [t.x, y, t.z]); await wait(1500); await shot(`town-${t.preset}`);
      await hold([t.x - Math.sin(a) * t.R * 0.95, y + 3, t.z - Math.cos(a) * t.R * 0.95], [t.x, y + 2, t.z]); await wait(1200); await shot(`town-${t.preset}-edge`);
    }
  }
  if (want('trunk')) {
    await go(home.x + home.R + 140, home.z + 60);
    const tr = await ev(() => { const A = window.gameEye.app, h = A.play.hero, V = A.world.view; let best = null, bd = 1e9; for (const t of V.trees.near(h.x, h.z, 90)) { if (/heather|gorse|bush|shrub|juniper|fern/.test(t.id + t.kind + t.sp) || t.shrub || (t.h || 9) < 7) continue; const d = Math.hypot(t.x - h.x, t.z - h.z); if (d < bd) { bd = d; best = t; } } return best && { id: best.id, x: best.x, z: best.z, y: best.y, h: best.h, sp: best.sp || best.species }; });
    log('tree', JSON.stringify(tr));
    if (tr) {
      const from = [tr.x - 6, tr.z];
      await ev(([id, from]) => { const V = window.gameEye.app.world.view; window.__chop = V.trees.chop(id, { power: 9999, from }); }, [tr.id, from]);
      const rec = await ev(id => { const r = window.gameEye.app.world.view.trees.edits.list().find(r => r.id === id); return r && { fall: r.fall, h: r.h, lie: r.lie }; }, tr.id); log('felled', JSON.stringify(rec));
      const f = rec?.fall ?? 0, dx = Math.sin(f), dz = Math.cos(f), pos = [tr.x - dx * 2.6 + dz * 2.4, tr.y + 2.5, tr.z - dz * 2.6 - dx * 2.4], at = [tr.x + dx * 0.8, tr.y + 0.6, tr.z + dz * 0.8];
      await hold(pos, at); await wait(1500); await shot('trunk-falling'); await wait(6500); await shot('trunk-lying');
    }
  }
  if (want('air')) {
    const spot = await ev(async () => { const A = window.gameEye.app, R = A.world.realm, st = A.world.start; let low = null; for (let k = 0; k < 4000; k++) { const a = k * 2.399, d = 2700 + (k % 60) * 12, x = st[0] + Math.cos(a) * d, z = st[1] + Math.sin(a) * d; if (R.waterAt(x, z) !== null) continue; const g = R.groundAt(x, z); if (low && g >= low.g) continue; let hi = -1e9; for (let r = 40; r <= 600; r += 40) hi = Math.max(hi, (R.groundAt(x + Math.cos(a) * r, z + Math.sin(a) * r) - g) / r); if (hi < 0.05) low = { x, z, a, g }; } return low; });
    log('air spot', JSON.stringify(spot)); await go(spot.x, spot.z);
    await hold([spot.x, spot.g + 5, spot.z], [spot.x + Math.cos(spot.a) * 60, spot.g + 3, spot.z + Math.sin(spot.a) * 60]);
    for (const w of ['dust', 'clear', 'fog']) { await weather(w); await shot('air-' + w); }
    await ev(() => window.gameEye.app.sky.forceWeather('clear'));
  }
  if (want('bridge')) {
    const dry = world.bridges.filter(b => !b.wet), pick = [...dry].sort((a, b) => Math.max(b.da, b.db) - Math.max(a.da, a.db)).filter((b, i, l) => l.findIndex(o => o.kind === b.kind) === i).slice(0, phone ? 1 : 3);
    for (const b of pick) {
      const dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, [e, y, s] = b.da >= b.db ? [b.a, b.ya, -1] : [b.b, b.yb, 1];
      await go(e[0] + ux * s * 6, e[1] + uz * s * 6);
      const mid = [(b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2];
      await page.waitForFunction(i => window.gameEye.app.world.view.towns.group.getObjectByName('bridge ' + i), b.i, { timeout: 60000 }).catch(async () => log('  bridge ' + b.i + ' never drawn', JSON.stringify(await ev(() => ({ s: window.gameEye.app.world.view.towns.stats, c: window.gameEye.app.world.view.camera.position.toArray(), f: window.gameEye.app.world.view.frames })))));
      // the hero walks the whole bridge the way the game moves a body: from the ground before one end to past the other
      const walk = await ev(([a, ux, uz, L]) => { const W = window.gameEye.app.world, run = (from, to, lat) => { let p = { x: a[0] + ux * from - uz * lat, z: a[1] + uz * from + ux * lat }; const dir = Math.sign(to - from), ys = []; let stuck = 0, jump = 0, wet = 0; for (let u = from; dir * (to - u) > 0; u += dir * 0.2) { const n = W.settle(p, { x: p.x + ux * dir * 0.2, z: p.z + uz * dir * 0.2 }, { r: 0.4, maxSlope: 1.1 }); if (Math.hypot(n.x - p.x, n.z - p.z) < 0.1) stuck++; if (n.swim) wet++; const y0 = W.standY(p.x, p.z), y1 = W.standY(n.x, n.z); jump = Math.max(jump, Math.abs(y1 - y0)); p = n; ys.push(+y1.toFixed(2)); } return { stuck, wet, jump: +jump.toFixed(2), end: +((p.x - a[0]) * ux + (p.z - a[1]) * uz).toFixed(1), mid: ys[ys.length >> 1] }; }; return [run(-9, L + 9, 0), run(L + 9, -9, 0), run(-9, L + 9, 0.5)]; }, [b.a, ux, uz, L]);
      numbers['walk-' + b.kind] = walk;
      if (after) check(`bridge ${b.i} (${b.kind}): walked end to end both ways, never stuck, dry`, walk.every(w => w.stuck === 0 && w.wet === 0 && w.jump < 0.6), { L, walk }); else log('walk', b.kind, JSON.stringify(walk));
      await ev(([x, z, f]) => { const P = window.gameEye.app.play; P.teleport(x, z); P.hero.facing = f; }, [mid[0], mid[1], Math.atan2(ux, uz)]); await wait(1200);
      await hold([mid[0] - uz * 9 - ux * 3, Math.max(b.ya, b.yb) + 3, mid[1] + ux * 9 - uz * 3], [mid[0], (b.ya + b.yb) / 2 + 0.6, mid[1]]); await wait(900); await shot(`bridge-${b.kind}-on`);
      await hold([e[0] + ux * s * 10 - uz * 6, y + 3.2, e[1] + uz * s * 10 + ux * 6], [e[0], y - 0.4, e[1]]); await wait(900); await shot(`bridge-${b.kind}-end`);
    }
  }
  if (want('snow')) {
    const at = [home.x - home.R - 120, home.z - 80], a = 2.2; await go(at[0], at[1]); const g = await G(at[0], at[1]);
    await hold([at[0], g + 6, at[1]], [at[0] + Math.cos(a) * 60, g + 2, at[1] + Math.sin(a) * 60]);
    for (const w of ['snow', 'blizzard']) { await weather(w); await wait(4000); await shot(w); }
  }
} catch (e) { errors.push('TEST ' + (e.stack || e.message).slice(0, 700)); }
check('0 page errors', errors.length === 0, errors.slice(0, 5));
writeFileSync(`${out}/kits-${tag}-${dev}.json`, JSON.stringify({ when: new Date().toISOString(), results, numbers, errors }, null, 1));
log(`${results.filter(r => r.ok).length}/${results.length} passed`);
await browser.close();
process.exit(results.some(r => !r.ok) ? 1 : 0);
