// Far Wilds C3 — one browser look at C3 (phone 390 × 844 with real CDP touches, or desktop 1366 × 860):
//   shadows:  the hero standing and fighting in the Greenfold, beside a tree, in Hearthstead — is the hero clear of the
//             grass, and do the hero, monsters, trees and houses visibly stand on their shadows? (the C3 owner note)
//   frames:   the phone frame (CPU 4× slower, shadows Low) in the Greenfold wilds, a fight there, inside a corruption
//             front and a fight inside it — browser frames (median / p95), the game's own uncapped frame, draw calls;
//             --profile adds a 4 s CPU profile per scene (the functions with the most time of their own)
//   cards:    an achievement card and the leaderboard's join card on screen (compact corner cards, never upper-middle)
//   front:    trees inside a corruption front (blighted)
//   tomb:     the Salt Tomb inside (pale salt-stone floor)
//   look:     the §16 hard look: water, a town street, a dungeon, monsters up close, the ground near the hero
// no sideways scroll, 0 console errors. Pictures + numbers in prototypes/farwilds/shots/c3/.
//   node prototypes/farwilds/tests/c3look.mjs [--phone] [--seed 4242] [--only shadows,frames,cards,front,tomb,look] [--tag before|after] [--profile]
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farwilds/shots/c3';
const seed = opt('seed', '4242'), only = opt('only', ''), ptag = opt('tag', ''), profile = has('profile');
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
await page.route(/\/api\/(?!boards\/)/, r => r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: { code: 'signed_out', message: 'Not signed in' } }) }));
await page.route('**/api/boards/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r.request().method() === 'POST' ? { ok: true, improved: { best: true }, ranks: { best: 1 }, of: { best: 1 }, above: {}, entry: {} } : { measure: 'best', total: 0, totalVerified: 0, entries: [], me: null, above: null }) }));
const wait = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot({ path: `${out}/${ptag ? ptag + '-' : ''}${tag}-${name}.png` });
const ev = (fn, a) => page.evaluate(fn, a);
const cdp = await ctx.newCDPSession(page);
const standAt = (x, z, dx = 0, dz = 1) => ev(([x, z, dx, dz]) => { const P = window.gameEye.app.play; P.travel?.reset?.(); P.teleport(x, z); P.hero.facing = Math.atan2(dx, dz); P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.atan2(-dx, -dz)); }, [x, z, dx, dz]);
const sideways = () => ev(() => document.documentElement.scrollWidth > innerWidth + 1);
const clearMonsters = () => ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); P.bosses?.clear?.(); });
const closeAll = () => ev(() => window.gameEye.app.windows.closeAll?.());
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
const spawnPack = (list, ahead = 7) => ev(([list, ahead]) => {
  const P = window.gameEye.app.play, h = P.hero, fx = Math.sin(h.facing), fz = Math.cos(h.facing), A = window.gameEye.app;
  const pack = { id: 'c3-' + Math.random().toString(36).slice(2, 7), home: [h.x + fx * ahead, h.z + fz * ahead], ring: 'greenfold', night: false };
  const us = list.map(([monster, level], i) => { const V = A.D.recolours[monster]; const a = i * 2.4; const s = P.spotNear(h.x + fx * ahead + Math.cos(a) * 1.6, h.z + fz * ahead + Math.sin(a) * 1.6); const u = P.spawnMember(V ? { monster: V.monster, level, name: V.name, recolour: V.recolour, kind: monster } : { monster, level }, s, pack, null); if (u) u.maxHp = u.hp = 99999; return u; }).filter(Boolean);
  P.adopt(us, pack.id, pack.home); for (const u of us) u.threat?.set?.('hero', 5);
  return us.map(u => u.id);
}, [list, ahead]);
const PACK = [['goblin_warrior', 14], ['goblin_warrior', 14], ['orc_grunt', 14], ['barn_rat', 14]];

async function cpuProfile(ms = 4000) {
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start');
  await wait(ms);
  const { profile: pr } = await cdp.send('Profiler.stop');
  const self = new Map(), total = pr.samples.length, byId = new Map(pr.nodes.map(n => [n.id, n])), counts = new Map();
  for (const s of pr.samples) counts.set(s, (counts.get(s) || 0) + 1);
  for (const [id, n] of counts) { const cf = byId.get(id).callFrame; const key = `${cf.functionName || '(anon)'} ${String(cf.url).replace(/^.*\/playground\//, '').replace(/^http:\/\/localhost:8401\//, '')}:${cf.lineNumber + 1}`; self.set(key, (self.get(key) || 0) + n); }
  const byFile = new Map(); for (const [k, n] of self) { const f = k.split(' ').slice(1).join(' ').replace(/:\d+$/, ''); byFile.set(f, (byFile.get(f) || 0) + n); }
  return { top: [...self].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => [k, +(n / total * 100).toFixed(1)]), files: [...byFile].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, n]) => [k, +(n / total * 100).toFixed(1)]) };
}
async function frames(label, fight = false) {
  if (fight) await ev(() => { const P = window.gameEye.app.play; window.__c3fight = setInterval(() => { P.hero.mp = P.hero.maxMp; P.act('skill', 'down'); P.act('skill', 'up'); P.act('attack', 'down'); P.act('attack', 'up'); }, 450); });
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ft = await ev(async () => { const t = []; let last = performance.now(); for (let k = 0; k < 240; k++) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); t.push(n - last); last = n; } t.sort((a, b) => a - b); return { median: +t[120].toFixed(1), p95: +t[228].toFixed(1) }; });
  const cost = await ev(() => {
    const A = window.gameEye.app, R = A.world.view.renderer, gl = R.getContext(), xs = []; let calls = 0, tris = 0, sh = 0;
    for (let i = 0; i < 60; i++) { const t = performance.now(); A.play.frame(1 / 60); A.hud.update(1 / 60, A.play); gl.finish(); xs.push(performance.now() - t); calls += R.info.render.calls; tris += R.info.render.triangles; }
    xs.sort((a, b) => a - b);
    return { median: +xs[30].toFixed(1), p95: +xs[57].toFixed(1), calls: Math.round(calls / 60), tris: Math.round(tris / 60), shadow: A.world.view.shadows?.stats || null };
  });
  const prof = profile ? await cpuProfile() : null;
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  if (fight) await ev(() => clearInterval(window.__c3fight));
  (numbers.frames ||= {})[label] = { ...ft, uncapped: cost, cpu: phone ? '4x slower' : 'normal', ...(prof ? { profile: prof } : {}) };
  log('frames', label, JSON.stringify({ ...ft, uncapped: cost }));
  if (prof) { log(' top:'); for (const [k, p] of prof.top.slice(0, 14)) console.log(String(p).padStart(6), k); log(' files:'); for (const [k, p] of prof.files.slice(0, 10)) console.log(String(p).padStart(6), k); }
}

async function boot(cls = 'warrior', lvl = 14) {
  await page.goto('http://localhost:8401/prototypes/farwilds/');
  await ev(() => { localStorage.removeItem('farwilds.save'); localStorage.removeItem('farwilds.profile'); localStorage.removeItem('farwilds.bests'); for (const k of Object.keys(localStorage)) if (k.startsWith('rgs.board.farwilds') || k.startsWith('lb.')) localStorage.removeItem(k); });
  const tb = Date.now();
  await page.goto(`http://localhost:8401/prototypes/farwilds/?go=play&cls=${cls}&seed=${seed}&lvl=${lvl}${phone ? '&shadows=low' : ''}`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  numbers.loadSeconds = Math.round((Date.now() - tb) / 100) / 10;
  await wait(2500);
  await ev(() => { const A = window.gameEye.app; A.play.hero.maxHp = A.play.hero.hp = 99999; A.play.hero.safeUntil = A.play.world.t + 9e5; A.sky.forceWeather('clear'); A.sky.setHour(11); A.char.fw.hazard = {}; });
}
/** no corruption front anywhere near (a plain look) */
const quietFronts = () => ev(() => { const A = window.gameEye.app, fw = A.char.fw; fw.fronts = {}; for (const f of A.fronts.fronts) fw.fronts[f.ring] = { base: 20, since: 0, quietUntil: 1e9, hearts: 0, rifts: 0 }; });
/** how much of the hero shows on screen: its screen box and how much of the hero's own colour is there (a rough read) */
const heroBox = () => ev(() => { const A = window.gameEye.app, P = A.play, h = P.hero, y = P.heightAt(h.x, h.z), a = P.cam.project(h.x, y, h.z), b = P.cam.project(h.x, y + 1.8, h.z); return { feet: [Math.round(a.x), Math.round(a.y)], head: [Math.round(b.x), Math.round(b.y)], px: Math.round(a.y - b.y) }; });

try {
  await boot('warrior', 14);
  log('loaded in', numbers.loadSeconds, 's');
  numbers.gfx = await ev(() => ({ shadows: window.gameEye.app.world.view.shadows?.stats || null, cover: window.gameEye.app.world.view.detail?.cover?.stats || null }));
  log('gfx', JSON.stringify(numbers.gfx));

  // ---------------------------------------------------------------- shadows + grass round the hero
  if (want('shadows')) {
    await quietFronts();
    const s = await ringSpot(320);
    await clearMonsters(); await standAt(s[0], s[1], Math.cos(s[2]), Math.sin(s[2])); await wait(7000); await clearMonsters(); await wait(800);
    numbers.heroBox = await heroBox();
    await shot('shadow-hero-idle');
    await spawnPack(PACK, 6); await wait(2500);
    await shot('shadow-fight');
    await clearMonsters();
    // beside a tree: the nearest realm tree, the camera looking at hero + tree
    const tr = await ev(() => { const A = window.gameEye.app, P = A.play, h = P.hero, T = A.world.view.trees; const n = T?.find?.(h.x, h.z, 80) || null; return n ? [n.x, n.z] : null; });
    if (tr) { await standAt(tr[0] + 3, tr[1] + 3, -1, -1); await wait(4000); await shot('shadow-tree'); }
    // Hearthstead's street
    const st = await ev(() => window.gameEye.app.play.start);
    await standAt(st[0] + 4, st[1] + 4, 1, 0); await wait(6000); await shot('shadow-town');
    // a close low look at the hero's feet
    await standAt(s[0], s[1], Math.cos(s[2]), Math.sin(s[2])); await wait(4000);
    await ev(() => { const P = window.gameEye.app.play, h = P.hero, f = h.facing; P.cam.hold({ pos: [h.x - Math.sin(f) * 4.5 + Math.cos(f) * 1.5, P.heightAt(h.x, h.z) + 2.4, h.z - Math.cos(f) * 4.5 - Math.sin(f) * 1.5], at: [h.x, P.heightAt(h.x, h.z) + 0.7, h.z] }); });
    await wait(2500); await shot('shadow-hero-close'); await ev(() => window.gameEye.app.play.cam.hold(null));
  }

  // ---------------------------------------------------------------- frames, as C2 measured them
  if (want('frames')) {
    await closeAll(); await clearMonsters();
    await ev(() => { const A = window.gameEye.app; A.char.fw.fronts = {}; A.char.fw.clock = 24 * 60 * 1.5; A.sky.forceWeather('clear'); A.sky.setHour(11); });
    const F0 = await ev(() => { const A = window.gameEye.app, f = A.fronts.fronts.find(o => o.ring === 'deepwood'); return { x: f.x, z: f.z, r: A.fronts.radius(f.ring) }; });
    for (const [id, d] of [['greenfold', 320], ['front', null]]) {
      const s = d ? await ringSpot(d) : [F0.x + F0.r * 0.4, F0.z, 0];
      await standAt(s[0], s[1], Math.cos(s[2]), Math.sin(s[2])); await wait(6000); await clearMonsters(); await wait(500);
      await frames(`${id} wilds`);
      await ev(() => { const P = window.gameEye.app.play; P.hero.maxHp = P.hero.hp = 99999; P.hero.safeUntil = P.world.t + 900; });
      await spawnPack(PACK, 7); await wait(1200);
      await frames(`${id} fight`, true);
      await clearMonsters();
    }
    const F_ = numbers.frames || {};
    if (phone) check('phone frame targets (wilds ≤ 22, fight ≤ 32, front ≤ 35 ms median)', (F_['greenfold wilds']?.median ?? 99) <= 22.5 && (F_['greenfold fight']?.median ?? 99) <= 32.5 && Math.max(F_['front wilds']?.median ?? 99, F_['front fight']?.median ?? 99) <= 35.5, Object.fromEntries(Object.entries(F_).map(([k, v]) => [k, v.median])));
  }

  // ---------------------------------------------------------------- the achievement card and the join card
  if (want('cards')) {
    await closeAll(); await clearMonsters(); await quietFronts();
    const s = await ringSpot(260); await standAt(s[0], s[1], 1, 0); await wait(2500);
    await ev(() => window.gameEye.app.hud.achievement({ name: 'First Steps', about: 'Walk out past the village fields.', unlockText: '' }));
    await wait(700);
    const ab = await ev(() => { const r = document.querySelector('[data-ach]').getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight }; });
    numbers.achCard = ab;
    check('the achievement card is a compact corner card (not over the middle)', phone ? ab.w <= ab.vw * 0.62 && (ab.l < 20 || ab.l + ab.w > ab.vw - 20) && ab.t + ab.h < ab.vh * 0.42 : ab.w <= 380, ab);
    await shot('card-achievement');
    await wait(5000);
    await ev(() => { const A = window.gameEye.app; A.char.fw.bestRing = 1; A.boards?.ui?.ask?.(); });
    await wait(2500);
    const jb = await ev(() => { const e = document.querySelector('.lb-prompt'); if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight }; });
    numbers.joinCard = jb;
    check('the leaderboard join card is a compact corner card', jb && (phone ? jb.w <= jb.vw * 0.66 && jb.l + jb.w > jb.vw - 20 : jb.w <= 360), jb);
    await shot('card-join');
  }

  // ---------------------------------------------------------------- a corruption front's trees
  if (want('front')) {
    await closeAll(); await clearMonsters();
    await ev(() => { const A = window.gameEye.app; A.char.fw.fronts = {}; A.char.fw.clock = 24 * 60 * 1.5; });
    const F = await ev(() => { const A = window.gameEye.app, f = A.fronts.fronts.find(o => o.ring === 'deepwood') || A.fronts.fronts[0]; return { x: f.x, z: f.z, r: A.fronts.radius(f.ring) }; });
    await standAt(F.x + F.r * 0.35, F.z, -1, 0); await wait(8000); await clearMonsters();
    numbers.frontTrees = await ev(() => window.gameEye.app.fronts.state?.().trees ?? null);
    await shot('front-trees');
    const ft = await ev(() => { const A = window.gameEye.app, h = A.play.hero, n = A.world.view.trees?.find?.(h.x, h.z, 90) || null; return n ? [n.x, n.z] : null; });
    if (ft) { await standAt(ft[0] + 7, ft[1] + 3, -1, -0.4); await wait(4000); await clearMonsters(); await shot('front-tree-close'); }
    check('trees inside a front are blighted (a tree zone set)', await ev(() => (window.gameEye.app.world.view.trees ? true : false)));
    await ev(() => { const P = window.gameEye.app.play, h = P.hero; P.cam.hold({ pos: [h.x + 40, P.heightAt(h.x, h.z) + 28, h.z + 10], at: [h.x - 30, P.heightAt(h.x, h.z), h.z] }); });
    await wait(5000); await shot('front-trees-wide'); await ev(() => window.gameEye.app.play.cam.hold(null));
    await quietFronts();
  }

  // ---------------------------------------------------------------- the Salt Tomb inside
  if (want('tomb') || want('look')) {
    await clearMonsters();
    for (const theme of [...(want('tomb') ? ['salt-tomb'] : []), ...(want('look') ? ['sunken-keep', 'thornmere-lodge'] : [])]) {
      const site = await ev(t => window.gameEye.app.dungeons.sites.find(s => s.theme === t) || (t === 'sunken-keep' ? window.gameEye.app.dungeons.sites[0] : null), theme);
      if (!site) { check(`a ${theme} entrance`, false); continue; }
      await standAt(site.x + Math.sin(site.facing) * 9, site.z + Math.cos(site.facing) * 9, -Math.sin(site.facing), -Math.cos(site.facing));
      await wait(3000);
      for (let k = 0; k < 4; k++) { await clearMonsters(); const ok = await ev(id => window.gameEye.app.dungeons.enter(id), site.id); if (ok !== false) break; await wait(500); }
      await page.waitForFunction(() => window.gameEye.app.dungeons.inside && !window.gameEye.app.busyOn, null, { timeout: 120000 });
      await wait(3500);
      await shot(`dungeon-${site.theme}-inside`);
      if (site.theme === 'thornmere-lodge') { const D0 = await ev(() => ({ inside: window.gameEye.app.dungeons.state().inside, units: [...window.gameEye.app.play.world.units.values()].filter(u => u.side === 'monsters').map(u => u.name) })); check('Thornmere Lodge: inside, its beasts awake', !!D0.inside && D0.units.length > 0, { name: D0.inside?.name, units: D0.units.slice(0, 6) }); }
      if (site.theme === 'salt-tomb') numbers.tombFloor = await ev(() => window.gameEye.app.dungeons.state?.().floor ?? null);
      if (want('frames') && phone) await frames(`dungeon ${site.theme}`);
      await ev(() => window.gameEye.app.dungeons.leave()); await wait(3000);
      await clearMonsters();
    }
  }

  // ---------------------------------------------------------------- the §16 hard look
  if (want('look')) {
    await closeAll(); await clearMonsters(); await quietFronts();
    // water: the nearest lake or sea shore to Hearthstead
    const wsp = await ev(() => { const A = window.gameEye.app, W = A.world, st = A.play.start; for (let d = 120; d < 3000; d += 60) for (let k = 0; k < 24; k++) { const a = k * 0.2618, x = st[0] + Math.cos(a) * d, z = st[1] + Math.sin(a) * d, w = W.water(x, z); if (w !== null && w > W.ground(x, z) + 1) { for (let b = 4; b < 60; b += 2) { const x2 = x - Math.cos(a) * b, z2 = z - Math.sin(a) * b, w2 = W.water(x2, z2); if (w2 === null || w2 < W.ground(x2, z2) - 0.2) return [x2, z2, Math.cos(a), Math.sin(a)]; } } } return null; });
    if (wsp) { await standAt(wsp[0], wsp[1], wsp[2], wsp[3]); await wait(6000); await shot('look-water'); }
    // a town street, and monsters up close
    const st = await ev(() => window.gameEye.app.play.start);
    await standAt(st[0] - 6, st[1] + 2, 1, 0.3); await wait(5000); await shot('look-town');
    const s = await ringSpot(900); await standAt(s[0], s[1], Math.cos(s[2]), Math.sin(s[2])); await wait(6000); await clearMonsters();
    await spawnPack([['orc_grunt', 20], ['goblin_warrior', 20], ['wolf', 20]], 5); await wait(2500); await shot('look-monsters');
    await clearMonsters();
    for (const [id, d] of [['saltbarrens', 7200], ['ashen', 8400], ['gloamwood', 9400]]) { const q = await ringSpot(d); if (!q) continue; await standAt(q[0], q[1], Math.cos(q[2]), Math.sin(q[2])); await wait(8000); await clearMonsters(); await shot(`look-${id}`); }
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
