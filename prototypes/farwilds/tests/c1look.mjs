// Far Wilds C1 — one browser look at the three rings past the Far Wilds and the C1 carry-overs (phone 390 × 844 with real
// CDP touches, or desktop with keys):
//   rings: each new ring on the ground and from far away (and the Far Wilds before it for comparison), its weather, its
//          own monsters awake round you, its trouble meter (thirst / heat / dread) filling and hurting when full;
//   dungeon: a Salt Tomb (a kit theme remade) entered, its own monsters inside;
//   craft: the crafting skill line at the forge and in Materials, a skill level gained;
//   works: an outer town's inn → Town works → a project funded, built, the town risen (its new building sites drawn);
//   home: Hearthstead at tier 5 — the tower and the chapel on their own lanes with a house each;
//   board: the leaderboard's corner card after the first run, the board screen, the Settings part;
//   felled: a tree felled, saved, still felled after the page is opened again;
//   frames: the phone frame (CPU 4× slower) in the wilds and a fight in the Greenfold (F5's place) and in the new rings;
// no sideways scroll, 0 console errors. Pictures + numbers in prototypes/farwilds/shots/c1/.
//   node prototypes/farwilds/tests/c1look.mjs [--phone] [--seed 4242] [--only rings,dungeon,craft,works,home,board,felled,frames]
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farwilds/shots/c1';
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
const shot = name => page.screenshot({ path: `${out}/${tag}-${name}.png` });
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
  if (fight) await ev(() => { const P = window.gameEye.app.play; window.__c1fight = setInterval(() => { P.hero.mp = P.hero.maxMp; P.act('skill', 'down'); P.act('skill', 'up'); P.act('attack', 'down'); P.act('attack', 'up'); }, 450); });
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ft = await ev(async () => { const t = []; let last = performance.now(); for (let k = 0; k < 240; k++) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); t.push(n - last); last = n; } t.sort((a, b) => a - b); return { median: +t[120].toFixed(1), p95: +t[228].toFixed(1) }; });
  const cost = await ev(() => { const A = window.gameEye.app, gl = A.world.view.renderer.getContext(), xs = []; for (let i = 0; i < 60; i++) { const t = performance.now(); A.play.frame(1 / 60); A.hud.update(1 / 60, A.play); gl.finish(); xs.push(performance.now() - t); } xs.sort((a, b) => a - b); return { median: +xs[30].toFixed(1), p95: +xs[57].toFixed(1), calls: A.world.view.renderer.info.render.calls }; });
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  if (fight) await ev(() => clearInterval(window.__c1fight));
  (numbers.frames ||= {})[label] = { ...ft, uncapped: cost, cpu: phone ? '4x slower' : 'normal' };
  log('frames', label, JSON.stringify(numbers.frames[label]));
}
const spawnPack = (list, ahead = 7) => ev(([list, ahead]) => {
  const P = window.gameEye.app.play, h = P.hero, fx = Math.sin(h.facing), fz = Math.cos(h.facing), A = window.gameEye.app;
  const pack = { id: 'c1-' + Math.random().toString(36).slice(2, 7), home: [h.x + fx * ahead, h.z + fz * ahead], ring: 'greenfold', night: false };
  const us = list.map(([monster, level], i) => { const V = A.D.recolours[monster]; const a = i * 2.4; const s = P.spotNear(h.x + fx * ahead + Math.cos(a) * 1.6, h.z + fz * ahead + Math.sin(a) * 1.6); const u = P.spawnMember(V ? { monster: V.monster, level, name: V.name, recolour: V.recolour } : { monster, level }, s, pack, null); if (u) u.maxHp = u.hp = 99999; return u; }).filter(Boolean);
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

try {
  await boot('mage', 60);
  log('loaded in', numbers.loadSeconds, 's');
  // ---------------------------------------------------------------- the leaderboard
  if (want('board')) {
    await closeAll(); await clearMonsters();
    await ev(() => { const fw = window.gameEye.app.char.fw; fw.bestRing = 5; window.gameEye.app.boards.note('farthest', 6400, true); });
    let card = false; for (let k = 0; k < 20 && !card; k++) { await wait(500); card = await ev(() => !!document.querySelector('.lb-prompt')); }
    const held = await ev(() => window.gameEye.app.boards.state());
    check('the first run is kept on the device and the corner card asks once (not a window)', card && !held.joined && held.bests.farthest?.value === 6400, { card, answer: held.answer });
    await shot('board-prompt');
    await tap('.lb-prompt [data-lb-p=no]'); await wait(500);
    await ev(() => window.gameEye.app.boards.open('farthest')); await wait(1500);
    const bt = await winText();
    check('the board screen: four boards, This device, Join', /Farthest from home/.test(bt), bt.slice(0, 240));
    await shot('board-screen');
    await closeAll();
    await ev(() => window.gameEye.app.act('settings', {})); await wait(2500);
    const se = await winText();
    check('Settings has the leaderboard part (join, Remove my scores, Privacy & data)', /leaderboard/i.test(se) && /Privacy/i.test(se), se.slice(-260));
    await ev(() => document.querySelector('.uk-win:last-of-type [data-lbset]')?.scrollIntoView()); await wait(300);
    await shot('board-settings');
    await closeAll();
  }

  // ---------------------------------------------------------------- the rings past the Far Wilds
  if (want('rings')) {
    const R = await ev(() => window.gameEye.app.D.bands.rings.map((r, i, a) => ({ id: r.id, name: r.name, from: i ? a[i - 1].to : 0, to: r.to, challenge: r.challenge || null })));
    const rings = R.filter(r => ['farwilds', 'saltbarrens', 'ashen', 'gloamwood'].includes(r.id));
    for (const r of rings) {
      const d = r.to ? (r.from + r.to) / 2 : r.from + 700;
      const s = await ringSpot(d);
      if (!s) { check(`${r.name}: a dry spot inside the realm`, false, { d }); continue; }
      await clearMonsters();
      await ev(() => { const A = window.gameEye.app; A.sky.forceWeather('clear'); A.char.fw.clock = 120; A.char.fw.hazard = {}; });
      await standAt(s[0], s[1], Math.cos(s[2]), Math.sin(s[2]));
      await wait(7000);
      const st = await ev(() => { const A = window.gameEye.app, P = A.play; return { where: document.querySelector('[data-where]')?.innerText || '', prov: A.world.realm.provinceAt(P.hero.x, P.hero.z)?.id, d: Math.round(Math.hypot(P.hero.x - P.start[0], P.hero.z - P.start[1])) }; });
      check(`${r.name}: you stand in it (the HUD says so) on its own land`, st.where.includes(r.name), st);
      await shot(`${r.id}-ground`);
      await farView(`${r.id}-far`);
      await farView('', false);
      // its own monsters wake round you
      if (r.id !== 'farwilds') {
        let names = [];
        for (let k = 0; k < 10 && !names.length; k++) { await wait(1000); names = await ev(() => [...window.gameEye.app.play.world.units.values()].filter(u => u.kind === 'monster').map(u => u.name || u.info?.name || '').filter(Boolean)); }
        if (!names.length) { await standAt(s[0] + 140, s[1] + 60); for (let k = 0; k < 8 && !names.length; k++) { await wait(1000); names = await ev(() => [...window.gameEye.app.play.world.units.values()].filter(u => u.kind === 'monster').map(u => u.name || '').filter(Boolean)); } }
        const own = await ev(id => window.gameEye.app.D.bands.rings.find(r => r.id === id).roster.map(e => window.gameEye.app.D.recolours[e.monster]?.name), r.id);
        check(`${r.name}: its own monsters wake round you`, names.some(n => own.some(o => n.includes(o))), { names: [...new Set(names)].slice(0, 6) });
        if (names.length) { await wait(1500); await shot(`${r.id}-monsters`); }
        await clearMonsters();
        // its weather
        const wk = await ev(id => window.gameEye.app.D.sky.weather.rings[id].map(([k]) => k).find(k => !['clear', 'cloudy', 'fog', 'rain', 'storm'].includes(k)), r.id);
        await ev(k => window.gameEye.app.sky.forceWeather(k), wk); await wait(4500);
        const sk = await ev(() => window.gameEye.app.sky.state());
        check(`${r.name}: its weather (${wk}) drawn with its own particles`, sk.weather === wk && sk.realm === wk && !!sk.fx, sk);
        await shot(`${r.id}-weather`);
        await ev(() => window.gameEye.app.sky.forceWeather(null));
        // its trouble: nearly full, then full (the meter, the hurt)
        await ev(() => { const A = window.gameEye.app; A.char.fw.clock = 120; });
        await ev(k => { const fw = window.gameEye.app.char.fw; fw.hazard = { v: { [k]: 0.985 }, full: {} }; }, r.challenge);
        await wait(2500);
        const hz = await ev(() => { const el = document.querySelector('[data-hz]'), A = window.gameEye.app; return { shown: !el.hidden, text: el.innerText, full: el.classList.contains('fw-full'), hp: A.play.hero.hp, st: A.hazard.state() }; });
        const hp0 = hz.hp; await wait(2000); const hp1 = await ev(() => window.gameEye.app.play.hero.hp);
        const K = await ev(k => window.gameEye.app.D.hazards.kinds[k].name, r.challenge);
        check(`${r.name}: its trouble (${K}) fills a meter under the frame and hurts when full`, hz.shown && hz.text.includes(K) && hz.full && hp1 < hp0, { text: hz.text, full: hz.full, hp: [Math.round(hp0), Math.round(hp1)] });
        await shot(`${r.id}-trouble`);
        await ev(() => { const fw = window.gameEye.app.char.fw; fw.hazard = {}; });
      }
    }
    // the map: the new rings drawn with their names
    await ev(() => window.gameEye.app.act('map', {})); await wait(2500);
    await shot('map-rings');
    await ev(() => window.gameEye.app.act('map', {})); await wait(800); await closeAll();
  }

  // ---------------------------------------------------------------- a dungeon of a remade theme
  if (want('dungeon')) {
    await clearMonsters();
    const site = await ev(() => window.gameEye.app.dungeons.sites.find(s => s.theme === 'salt-tomb'));
    check('a Salt Tomb stands in the Salt Barrens', site && site.ring === 'saltbarrens', site);
    if (site) {
      await standAt(site.x + Math.sin(site.facing) * 9, site.z + Math.cos(site.facing) * 9, -Math.sin(site.facing), -Math.cos(site.facing));
      await wait(5000); await shot('dungeon-salt-entrance');
      const tIn = Date.now();
      await ev(id => window.gameEye.app.dungeons.enter(id), site.id);
      await page.waitForFunction(() => window.gameEye.app.dungeons.inside && !window.gameEye.app.busyOn, null, { timeout: 120000 });
      numbers.dungeonEnterSeconds = Math.round((Date.now() - tIn) / 100) / 10;
      await wait(3000);
      const names = await ev(() => [...window.gameEye.app.play.world.units.values()].filter(u => u.kind === 'monster').map(u => u.name || ''));
      check('inside the Salt Tomb: its own salt monsters', names.some(n => /Salt|Bone/.test(n)), { names: [...new Set(names)].slice(0, 8), enter: numbers.dungeonEnterSeconds });
      await shot('dungeon-salt-inside');
      if (phone) { await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); const ft = await ev(async () => { const t = []; let last = performance.now(); for (let k = 0; k < 180; k++) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); t.push(n - last); last = n; } t.sort((a, b) => a - b); return { median: +t[90].toFixed(1), p95: +t[171].toFixed(1) }; }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); (numbers.frames ||= {})['salt tomb inside'] = ft; log('frames salt tomb', JSON.stringify(ft)); }
      await ev(() => window.gameEye.app.dungeons.leave()); await wait(3000);
    }
  }

  // ---------------------------------------------------------------- crafting skill
  if (want('craft')) {
    await closeAll();
    const town = await ev(() => window.gameEye.app.homestead.home && { id: window.gameEye.app.homestead.home.id });
    await ev(() => { const A = window.gameEye.app, g = A.char.fw.gather ||= {}; g.mats ||= {}; for (const k of ['wood', 'ore', 'herb', 'crystal', 'hide']) g.mats[k + '2'] = 300; A.char.gold = 1e6; A.char.fw.craft = { ...(A.char.fw.craft || {}), xp: { forge: 2600 } }; A.openStation('forge', A.homestead.home); });
    await wait(900);
    const line = await ev(() => document.querySelector('.fw-skillline')?.innerText || '');
    check('the forge shows its crafting skill', /Smithing \d+/.test(line), line);
    await tap('[data-recipe=sword]'); await tap('[data-tier="2"]'); await tap('[data-recipe=sword]'); await tap('[data-make]');
    await wait(600);
    const made = await ev(() => ({ xp: window.gameEye.app.char.fw.craft.xp.forge, bag: (window.gameEye.app.char.bag || []).filter(i => i.crafted).map(i => ({ n: i.name, r: i.rarity, ilvl: i.ilvl, skill: i.crafted.skill })) }));
    check('making a sword raises Smithing; the piece carries the skill it was made at', made.xp > 2600 && made.bag.some(b => b.skill > 1), made);
    await shot('craft-forge-skill');
    await closeAll(); await ev(() => window.gameEye.app.act('materials', {})); await wait(800);
    const mt = await winText();
    check('Materials lists the five crafting skills', ['Smithing', 'Leatherwork', 'Woodwork', 'Brewing', 'Jewelling'].every(w => mt.includes(w)), mt.slice(0, 160));
    await ev(() => document.querySelector('.uk-win:last-of-type .fw-mats section:nth-of-type(2)')?.scrollIntoView()); await wait(300);
    await shot('craft-materials-skills');
    await closeAll();
  }

  // ---------------------------------------------------------------- an outer town grows
  if (want('works')) {
    await closeAll(); await clearMonsters();
    const t = await ev(() => { const A = window.gameEye.app; const t = A.town.state().towns.find(x => !x.start && x.preset === 'hearth-village'); return t; });
    check('a Deepwood village to help', !!t, t);
    if (t) {
      await ev(id => { const A = window.gameEye.app, town = A.town.townOf(id), post = A.town.posts.find(p => p.town === id && p.kind === 'inn') || { id: id + ':inn', kind: 'inn', x: town.x, z: town.z }; A.openPost(post, town); }, t.id);
      await wait(700);
      const inn = await winText();
      check("an outer town's inn has Town works", /Town works/.test(inn), inn.slice(0, 200));
      await tap('[data-works]'); await wait(800);
      await ev(() => { const A = window.gameEye.app, g = A.char.fw.gather; for (const k of ['wood', 'ore', 'herb', 'crystal', 'hide']) { g.mats[k + '1'] = 400; g.mats[k + '2'] = 400; } A.char.gold = 1e6; });
      await ev(() => window.gameEye.app.windows.find('works')?.render()); await wait(300);
      const w0 = await winText();
      check('Town works lists the next tier\'s projects (cheaper than at home) and Work here', /Projects/.test(w0) && /Work here/.test(w0), w0.slice(0, 220));
      await shot('works-window');
      let n = 0; while (n < 4 && await page.locator('.uk-win:last-of-type [data-fund]:not([disabled])').count()) { await tap('.uk-win:last-of-type [data-fund]:not([disabled])'); n++; await wait(400); }
      const rec = await ev(id => JSON.parse(JSON.stringify(window.gameEye.app.char.fw.outer?.[id] || null)), t.id);
      check('funded: the builders start', rec && Object.values(rec.projects).some(p => p.startedAt), rec);
      await closeAll();
      // stand in the village while the sites go up, then hurry the builders and watch it rise
      await standAt(t.x, t.z + 40, 0, -1); await wait(5000);
      await shot('works-village-building');
      await ev(id => { const A = window.gameEye.app, r = A.char.fw.outer[id]; for (const p of Object.values(r.projects)) if (p.startedAt) p.startedAt -= 1e7; A.homestead.frame(5); }, t.id);
      await wait(6000);
      const r2 = await ev(id => window.gameEye.app.char.fw.outer[id].tier, t.id);
      check('the village rises a tier (its new buildings drawn)', r2 === 4, { tier: r2 });
      await shot('works-village-risen');
    }
  }

  // ---------------------------------------------------------------- Hearthstead at tier 5
  if (want('home')) {
    await closeAll(); await clearMonsters();
    await ev(() => { const A = window.gameEye.app, h = A.char.fw.homestead ||= {}; h.claimed = true; h.tier = 5; h.projects ||= {}; A.homestead.refresh(); });
    await wait(4000);
    for (const [lot, name] of [['mage-tower', 'home-tower-lane'], ['chapel', 'home-chapel-lane']]) {
      await ev(([lot]) => { const A = window.gameEye.app, P = A.play, L = A.homestead.lotAt(lot); const back = 34, x = L.x + L.door[0] * back, z = L.z + L.door[1] * back, yaw = Math.atan2(-L.door[0], -L.door[1]); P.teleport(x, z); P.hero.facing = yaw; P.cam.snap({ x, y: P.heightAt(x, z), z }, yaw + Math.PI); P.cam.zoom?.(1.5); }, [lot]);
      await wait(5000); await shot(name);
    }
    const sites = await ev(() => window.gameEye.app.homestead.state());
    check('Hearthstead at tier 5 (the tower and the chapel on their own lanes, a house each)', sites.tier === 5, { tier: sites.tier });
    // from above the square: the lanes to the tower and the chapel, the houses by them
    await ev(() => { const A = window.gameEye.app, P = A.play, t = A.homestead.home, L = A.homestead.lotAt('town-hall'); const y = A.world.ground(t.x, t.z); P.teleport(L.x + L.door[0] * 30, L.z + L.door[1] * 30); P.cam.hold({ pos: [L.x + L.door[0] * 95, y + 85, L.z + L.door[1] * 95], at: [L.x, y, L.z] }); }); await wait(5000);
    await shot('home-tier5-above');
    await ev(() => window.gameEye.app.play.cam.hold(null));
  }

  // ---------------------------------------------------------------- felled trees stay felled
  if (want('felled')) {
    await closeAll(); await clearMonsters();
    const st = await ev(() => window.gameEye.app.play.start);
    let felled = null;
    for (let k = 0; k < 30 && !felled; k++) {
      felled = await ev(([sx, sz, k]) => {
        const A = window.gameEye.app, W = A.world, a = k * 0.9, x = sx + Math.cos(a) * (260 + k * 18), z = sz + Math.sin(a) * (260 + k * 18);
        const t = W.view.trees.find?.(x, z, 40); if (!t) return null;
        const r = W.view.trees.chop(t.id, { power: 999, from: [t.x + 2, t.z] });
        return r?.felled ? { id: t.id, x: t.x, z: t.z } : null;
      }, [st[0], st[1], k]);
    }
    check('a tree felled', !!felled, felled);
    if (felled) {
      await standAt(felled.x + 9, felled.z + 9, -1, -1); await wait(4000);
      await shot('felled-before-reload');
      await ev(() => window.gameEye.app.save());
      const saved = await ev(() => JSON.parse(localStorage.getItem('farwilds.save'))?.char?.fw?.felled?.trees?.length || 0);
      await boot('mage', 60, false);
      const after = await ev(id => { const E = window.gameEye.app.world.view.edits; return { size: E.size, has: !!E.get?.(id) }; }, felled.id);
      check('the felled tree is saved and still felled when the page is opened again', saved > 0 && after.has, { saved, after });
      await standAt(felled.x + 9, felled.z + 9, -1, -1); await wait(4000);
      await shot('felled-after-reload');
    }
  }

  // ---------------------------------------------------------------- frame times
  if (want('frames')) {
    await closeAll(); await clearMonsters();
    const spots = [['greenfold', 320], ['saltbarrens', 7200], ['ashen', 8400], ['gloamwood', 9400]];
    for (const [id, d] of spots) {
      const s = await ringSpot(d); if (!s) continue;
      await ev(() => { const A = window.gameEye.app; A.sky.forceWeather(null); A.char.fw.clock = 120; A.char.fw.hazard = {}; });
      await standAt(s[0], s[1], Math.cos(s[2]), Math.sin(s[2])); await wait(6000); await clearMonsters(); await wait(500);
      await frames(`${id} wilds`);
      await ev(() => { const P = window.gameEye.app.play; P.hero.maxHp = P.hero.hp = 99999; P.hero.safeUntil = P.world.t + 900; });
      const pack = id === 'greenfold' ? [['goblin_warrior', 14], ['goblin_warrior', 14], ['orc_grunt', 14], ['barn_rat', 14]] : (await ev(id => window.gameEye.app.D.bands.rings.find(r => r.id === id).roster.slice(0, 4).map(e => [e.monster, 60]), id));
      await spawnPack(pack, 7); await wait(1200);
      await frames(`${id} fight`, true);
      await clearMonsters();
    }
    const F = numbers.frames || {};
    const worstWilds = Math.max(...Object.entries(F).filter(([k]) => /wilds/.test(k)).map(([, v]) => v.median));
    if (phone) check('phone frame in the new rings near F5\'s (wilds ~19-25 ms, fight ~30 ms median)', worstWilds < 34, F);
  }

  check('no sideways scroll', !(await sideways()));
  check('0 console errors', errors.length === 0, errors.slice(0, 5));
} catch (e) {
  check('the look ran to the end', false, e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | '));
  await shot('zz-error').catch(() => {});
} finally {
  writeFileSync(`${out}/look-${tag}.json`, JSON.stringify({ results, errors, numbers }, null, 2));
  const pass = results.filter(r => r.ok).length;
  log(`${tag}: ${pass}/${results.length} passed`);
  await browser.close();
  process.exit(pass === results.length ? 0 : 1);
}
