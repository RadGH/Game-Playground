// Far Wilds C5 — one browser look at C5 (phone 390 × 844 with touches, or desktop 1366 × 860 with keys + mouse):
//   works:    a fort and the market town raised to tier 3 (Town works): their new buildings stand
//   towns:    every town of world 4242 from its square and from above the roofs (Hearthstead, the Deepwood village, the
//             forts, the market town, and the outer rings' forts): buildings by role, streets, the square, lamps
//   npcs:     the posts' plates (role icon, name, what they do), a greeting in the corner feed when you come near, the
//             general store opened by tapping the near plate (the feed says a line), a townsperson talked to with Use
//   merchant: today's travelling merchant by its road: the wagon, its trader's plate, the shop window (buy a draught,
//             pick a piece and see its card, scroll kept after a buy), phone full screen / desktop side panel
//   desk:     (desktop) the action bar with the bound keys (and a controller's buttons after a pad press), a hover
//             tooltip above a slot (never over the middle), the bigger map, a window as a side panel; (phone) none of it
//   water:    the lake shore near Hearthstead (wet sand edge, shore line, depth colour)
//   frames:   the phone frame (CPU 4×, shadows Low): wilds, a fight, inside a town square
// no sideways scroll, 0 console errors. Pictures + numbers in prototypes/farwilds/shots/c5/.
//   node prototypes/farwilds/tests/c5look.mjs [--phone] [--seed 4242] [--only towns,npcs,merchant,desk,water,frames] [--tag before|after]
//        [--base http://localhost:8400]   (before: the stable build, i.e. live C4)
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farwilds/shots/c5';
const seed = opt('seed', '4242'), only = opt('only', ''), ptag = opt('tag', ''), base = opt('base', 'http://localhost:8401');
const want = k => !only || only.split(',').includes(k);
const before = ptag === 'before';
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const results = [], errors = [], numbers = {};
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) }); log(ok ? 'PASS' : 'FAIL', name, typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 500)); };

const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox|boards)|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
await page.route(/\/api\//, r => r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: { code: 'signed_out', message: 'Not signed in' } }) }));
const wait = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot({ path: `${out}/${ptag ? ptag + '-' : ''}${tag}-${name}.png` });
const ev = (fn, a) => page.evaluate(fn, a);
const sideways = () => ev(() => document.documentElement.scrollWidth > innerWidth + 1);
const clearMonsters = () => ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); P.bosses?.clear?.(); });
// stand at (x, z) looking from (x - dx·k, z - dz·k): the camera sits behind the hero along -d
const standAt = (x, z, dx = 0, dz = 1) => ev(([x, z, dx, dz]) => { const P = window.gameEye.app.play; P.travel?.reset?.(); P.teleport(x, z); P.hero.facing = Math.atan2(dx, dz); P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.atan2(-dx, -dz)); }, [x, z, dx, dz]);
async function frames(n = 150) {
  return ev(async n => { const L = []; let p = performance.now(); for (let i = 0; i < n; i++) { await new Promise(r => requestAnimationFrame(r)); const t = performance.now(); L.push(t - p); p = t; } L.sort((a, b) => a - b); return { median: +L[Math.floor(n / 2)].toFixed(1), p95: +L[Math.floor(n * 0.95)].toFixed(1) }; }, n);
}
async function walkTo(x, z, secs = 6) {
  // walk the hero (the stick / keys) toward a point for up to secs
  await ev(([x, z]) => { window.__walkTo = [x, z]; const A = window.gameEye.app; A.__move = A.controls.keyMove; A.controls.keyMove = () => { const h = A.play.hero, c = A.play.cam; const dx = window.__walkTo[0] - h.x, dz = window.__walkTo[1] - h.z, d = Math.hypot(dx, dz); if (d < 1.2) return null; const yaw = c.state.yaw ?? 0; const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx; return { x: (dx * rx + dz * rz) / d, y: (dx * fx + dz * fz) / d }; }; }, [x, z]);
  for (let k = 0; k < secs * 4; k++) { await wait(250); const d = await ev(([x, z]) => { const h = window.gameEye.app.play.hero; return Math.hypot(h.x - x, h.z - z); }, [x, z]); if (d < 1.4) break; }
  await ev(() => { const A = window.gameEye.app; if (A.__move) A.controls.keyMove = A.__move; });
}

async function boot(cls = 'warrior', lvl = 20) {
  await page.goto(`${base}/prototypes/farwilds/`);
  await ev(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('farwilds') || k.startsWith('rgs.board') || k.startsWith('lb.')) localStorage.removeItem(k); });
  await page.goto(`${base}/prototypes/farwilds/?go=play&cls=${cls}&seed=${seed}&lvl=${lvl}${phone ? '&shadows=low' : ''}`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  await wait(2500);
  await ev(() => { const A = window.gameEye.app; A.play.hero.maxHp = A.play.hero.hp = 99999; A.play.hero.safeUntil = A.play.world.t + 9e5; A.sky.forceWeather?.('clear'); A.char.fw.hazard = {}; A.char.gold = 5000; A.boards?.ui?.hidePrompt?.(); if (A.boards?.ui) A.boards.ui.ask = () => {}; });
}
const townList = () => ev(() => window.gameEye.app.town.towns.map(t => ({ id: t.id, name: t.name, preset: t.preset, culture: t.culture || null, x: t.x, z: t.z, yaw: t.yaw, R: t.R, start: !!t.start })));
const postsOf = id => ev(id => window.gameEye.app.town.posts.filter(p => p.town === id).map(p => ({ id: p.id, kind: p.kind, post: p.post, x: p.x, z: p.z, facing: p.facing, anchor: p.anchor })), id);

try {
  await boot();
  if (!phone) { await page.mouse.move(400, 300); await page.keyboard.press('KeyW'); }
  const towns = await townList();
  numbers.towns = towns.map(t => ({ id: t.id, name: t.name, preset: t.preset, culture: t.culture }));
  log('towns', JSON.stringify(numbers.towns));

  // ---------------------------------------------------------------- towns
  if (want('towns')) {
    for (const t of towns) {
      const P = await postsOf(t.id), board = P.find(p => p.kind === 'board') || { x: t.x, z: t.z };
      // the street view: a step back from the board, looking at the square's middle
      const dx = t.x - board.x, dz = t.z - board.z, L = Math.hypot(dx, dz) || 1;
      await standAt(board.x - dx / L * 7, board.z - dz / L * 7, dx / L, dz / L); await clearMonsters();
      await wait(9000); await clearMonsters(); await wait(1500);
      await shot(`town-${t.id}-street`);
      // from above: the camera pulled up over the town (Realm Kit's god view is not the game's: lift the camera)
      await ev(([x, z, yaw]) => { const P = window.gameEye.app.play, y = P.heightAt(x, z), dx = Math.sin(yaw + 0.6), dz = Math.cos(yaw + 0.6); P.cam.hold({ pos: [x - dx * 70, y + 48, z - dz * 70], at: [x + dx * 8, y, z + dz * 8] }); }, [t.x, t.z, t.yaw || 0]);
      await wait(1800);
      await shot(`town-${t.id}-wide`); await ev(() => window.gameEye.app.play.cam.hold(null));
      if (!before) {
        const kinds = P.map(p => `${p.post}:${p.anchor || '-'}`);
        numbers[`posts-${t.id}`] = kinds;
        const anchored = P.filter(p => p.anchor).length;
        check(`town ${t.name} (${t.preset}${t.culture ? ', ' + t.culture : ''}): every post stands on a House Kit anchor`, anchored === P.length, kinds);
      }
    }
  }

  // ---------------------------------------------------------------- a fort and the market town grown to tier 3 (Town works)
  if (want('works') && !before) {
    for (const t of ['stockade-fort', 'guild-town'].map(p => towns.find(o => o.preset === p)).filter(Boolean)) {
      await ev(id => { const A = window.gameEye.app; A.char.fw.outer ||= {}; A.char.fw.outer[id] = { claimed: true, tier: 3, projects: {}, blessUntil: 0 }; }, t.id);
      await standAt(t.x + 30, t.z + 30, -1, -1); await wait(9000); await clearMonsters();
      await ev(([x, z, yaw]) => { const P = window.gameEye.app.play, y = P.heightAt(x, z), dx = Math.sin(yaw + 0.6), dz = Math.cos(yaw + 0.6); P.cam.hold({ pos: [x - dx * 70, y + 48, z - dz * 70], at: [x + dx * 8, y, z + dz * 8] }); }, [t.x, t.z, t.yaw || 0]);
      await wait(4000);
      await shot(`works-${t.id}-tier3`); await ev(() => window.gameEye.app.play.cam.hold(null));
      const n = await ev(id => window.gameEye.app.world.view.towns.stats?.near ?? null, t.id);
      const lots = await ev(id => (window.gameEye.app.town.plans.get(id)?.lots || []).map(l => l.id), t.id);
      check(`works: ${t.name} grown to tier 3 has its tier-3 buildings`, lots.includes(t.preset === 'stockade-fort' ? 'watch-tower-2' : 'market-hall'), lots);
    }
  }

  // ---------------------------------------------------------------- npcs
  if (want('npcs') && !before) {
    const home = towns.find(t => t.start), P = await postsOf(home.id);
    const store = P.find(p => p.kind === 'store'), trainer = P.find(p => p.post === 'combat');
    // walk up to the combat trainer: the plate, the greeting
    await standAt(trainer.x + Math.sin(trainer.facing) * 12, trainer.z + Math.cos(trainer.facing) * 12, -Math.sin(trainer.facing), -Math.cos(trainer.facing));
    await wait(5000); await clearMonsters();
    await walkTo(trainer.x + Math.sin(trainer.facing) * 4, trainer.z + Math.cos(trainer.facing) * 4, 8);
    await wait(900);
    const plates = await ev(() => [...document.querySelectorAll('.fw-npctag.fw-npc-person')].map(e => ({ text: e.textContent, ico: !!e.querySelector('.fw-npc-ico svg, .fw-npc-ico .fw-ico, .fw-npc-ico i, .fw-npc-ico *'), near: e.classList.contains('fw-npc-near'), folk: e.classList.contains('fw-npc-folk') })));
    numbers.plates = plates;
    check('npcs: plates with a role icon, a name and what they do', plates.some(p => /Combat trainer/i.test(p.text) && p.ico), plates.map(p => p.text));
    const said = await ev(() => [...document.querySelectorAll('.uk-toast.say')].map(e => ({ text: e.textContent, r: e.getBoundingClientRect().right, l: e.getBoundingClientRect().left })));
    const vw = await ev(() => innerWidth);
    check('npcs: a greeting in the corner feed when you come near (never the middle)', said.length > 0 && said.every(s => s.r > vw - 20 && s.l > vw * (phone ? 0.25 : 0.55)), said);
    await shot('npc-trainer');
    // the store: walk up, tap the near plate
    await standAt(store.x + Math.sin(store.facing) * 2.2, store.z + Math.cos(store.facing) * 2.2, -Math.sin(store.facing), -Math.cos(store.facing));
    await wait(2500); await clearMonsters(); await wait(700);
    const tapPlate = await ev(() => { const e = document.querySelector('.fw-npc-tap'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, e.textContent]; });
    if (tapPlate) { if (phone) await page.touchscreen.tap(tapPlate[0], tapPlate[1]); else await page.mouse.click(tapPlate[0], tapPlate[1]); }
    await wait(900);
    const storeWin = await ev(() => document.querySelector('.uk-win')?.getAttribute('aria-label') || null);
    check('npcs: tapping the near plate opens the general store', /store/i.test(storeWin || ''), { tapPlate, storeWin });
    await shot('npc-store');
    const buy = await ev(() => { const A = window.gameEye.app, g0 = A.char.gold; const b = document.querySelector('.uk-win [data-buy]:not([disabled])'); b?.click(); return { g0, g1: A.char.gold, belt: JSON.stringify(A.char.fw.belt?.potions || {}) }; });
    check('npcs: a draught bought at the store goes on the belt', buy.g1 < buy.g0 && buy.belt !== '{}', buy);
    await ev(() => window.gameEye.app.windows.find('store')?.close());
    // the board: the town's standing and its errand (bring what is asked: handed over, paid, the standing grows)
    const boardPost = P.find(p => p.kind === 'board');
    await ev(b => { const A = window.gameEye.app; const t = A.town.townOf(b.town || A.town.towns[0].id) || A.town.towns[0]; A.openPost({ ...b, town: t.id }, t); }, { ...boardPost, town: home.id });
    await wait(700);
    const rep0 = await ev(() => ({ rep: document.querySelector('.uk-win .fw-rep b')?.textContent || null, errand: document.querySelector('.uk-win .fw-job-errand p')?.textContent || null }));
    check('npcs: the board shows the town\'s standing and an errand asked by its people', !!rep0.rep && !!rep0.errand, rep0);
    await ev(() => { const A = window.gameEye.app, t = A.town.towns.find(x => x.start), e = A.errandOf(t); if (e.food) { A.char.fw.travel.food[e.food] = e.n; } else { const m = (A.char.fw.gather ||= {}).mats ||= {}; m[e.kind + e.tier] = (m[e.kind + e.tier] || 0) + e.n; } A.windows.find('board')?.render(); });
    await wait(300);
    const done = await ev(() => { const b = document.querySelector('.uk-win [data-errand]'); const ok = b && !b.disabled; b?.click(); return { ok, rep: (window.gameEye.app.char.fw.rep || {}) }; });
    check('npcs: an errand handed over raises the town\'s standing', done.ok && Object.values(done.rep).some(v => v > 0), done);
    await shot('npc-board');
    await ev(() => window.gameEye.app.windows.find('board')?.close());
    // a townsperson: Use beside one
    const folk = await ev(() => { const A = window.gameEye.app, h = A.play.hero; return A.town.folkNear(h.x, h.z, 120)[0] || null; });
    if (folk) {
      await ev(f => { const P = window.gameEye.app.play; P.teleport(f.x + 1.6, f.z + 0.6); }, folk);
      await wait(400);
      const talk = await ev(() => { const A = window.gameEye.app, h = A.play.hero, f = A.town.folkNear(h.x, h.z, 6)[0]; if (!f) return null; A.town.talkFolk(f); return [...document.querySelectorAll('.uk-toast.say')].map(e => e.textContent).pop(); });
      check('npcs: a townsperson says a line when you talk to them', !!talk, talk || 'no townsperson near');
      await shot('npc-folk');
    } else check('npcs: a townsperson says a line when you talk to them', false, 'no townsfolk in Hearthstead');
  }

  // ---------------------------------------------------------------- merchant
  if (want('merchant') && !before) {
    const m = await ev(() => { const A = window.gameEye.app; let L = A.events.list().filter(e => e.kind === 'merchant'); if (!L.length) { for (let d = 1; d < 40 && !L.length; d++) { A.char.fw.clock = (A.char.fw.clock || 0) + 1440; A.events.roll(); L = A.events.list().filter(e => e.kind === 'merchant'); } } const h = A.play.hero; L.sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z)); return L[0] || null; });
    numbers.merchant = m;
    check('merchant: a travelling merchant stands by a road today (or within a few days)', !!m, m);
    if (m) {
      const f = m.facing || 0, cx = m.x + Math.cos(f) * 2.6 + Math.sin(f) * 0, cz = m.z - Math.sin(f) * 2.6;
      await standAt(cx + Math.cos(f) * 5, cz - Math.sin(f) * 5, -Math.cos(f), Math.sin(f));
      await wait(9000); await clearMonsters(); await wait(1200);
      const st = await ev(() => { const A = window.gameEye.app, tr = A.events.trader(); return tr ? { trader: tr.name, x: tr.x, z: tr.z } : null; });
      check('merchant: the wagon and its trader are there', !!st, st);
      await shot('merchant-wagon');
      if (st) {
        await ev(s => { const P = window.gameEye.app.play; P.teleport(s.x + 1.5, s.z + 1.2); }, st);
        await wait(800);
        await ev(() => window.gameEye.app.act('use'));
        await wait(900);
        const win = await ev(() => document.querySelector('.uk-win')?.getAttribute('aria-label') || null);
        check('merchant: Use opens the wagon’s shop', /wagon/i.test(win || ''), win);
        // pick a piece, see its card; scroll down, buy something, the scroll holds
        await ev(() => document.querySelector('.uk-win [data-pick]')?.click()); await wait(300);
        const card = await ev(() => !!document.querySelector('.uk-win .fw-card h3'));
        check('merchant: a piece picked shows its whole card', card);
        await shot('merchant-shop');
        const sc = await ev(() => { const b = document.querySelector('.uk-win .uk-win-body'); b.scrollTop = 140; const s0 = b.scrollTop; [...document.querySelectorAll('.uk-win [data-buy]:not([disabled])')].pop()?.click(); return new Promise(r => setTimeout(() => r({ s0, s1: document.querySelector('.uk-win .uk-win-body').scrollTop, sold: document.querySelectorAll('.uk-win .fw-sold').length }), 250)); });
        check('merchant: a buy keeps the scroll and marks it sold', Math.abs(sc.s1 - sc.s0) < 3 && sc.sold >= 1, sc);
        const panel = await ev(() => { const w = document.querySelector('.uk-win').getBoundingClientRect(); return { l: Math.round(w.left), r: Math.round(w.right), w: Math.round(w.width), vw: innerWidth }; });
        check(phone ? 'merchant: the shop is full screen on a phone' : 'merchant: the shop is a side panel on the right', phone ? panel.w >= panel.vw - 2 : panel.r > panel.vw - 30 && panel.l > panel.vw * 0.45, panel);
        await shot('merchant-bought');
        await ev(() => window.gameEye.app.windows.find('merchant')?.close());
      }
    }
  }

  // ---------------------------------------------------------------- desk
  if (want('desk')) {
    const home = towns.find(t => t.start);
    await standAt(home.x + 40, home.z + 30, -1, 0); await wait(3000); await clearMonsters();
    const bar = await ev(() => { const b = document.querySelector('.fw-abar'); if (!b) return null; const r = b.getBoundingClientRect(); return { shown: getComputedStyle(b).display !== 'none', l: r.left, r: r.right, t: r.top, b: r.bottom, keys: [...b.querySelectorAll('[data-abkey]')].map(e => e.textContent) }; });
    if (phone) {
      check('desk: no action bar on a phone (the touch buttons as before)', !bar || !bar.shown, bar);
      const touch = await ev(() => !document.querySelector('.fw-touch').hidden);
      check('desk: the phone keeps its stick and three buttons', touch);
    } else if (!bar) check('desk: the action bar (before C5: none)', before, bar);
    else {
      numbers.bar = bar;
      check('desk: the action bar along the bottom, with the bound keys', bar?.shown && bar.keys.includes('J') && bar.keys.includes('Space') && bar.keys.includes('R') && bar.keys.includes('F') && bar.keys.includes('1'), bar);
      const map = await ev(() => { const m = document.querySelector('.rk-mini').getBoundingClientRect(); return { w: Math.round(m.width) }; });
      check('desk: the corner map is bigger on a wide screen (≥ 200 px)', map.w >= 200, map);
      // a tooltip over the Skill slot
      const sk = await ev(() => { const r = document.querySelector('[data-ab=skill]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      await page.mouse.move(sk[0], sk[1]); await wait(400);
      const tip = await ev(() => { const t = document.querySelector('.fw-tip'); if (!t || t.hidden) return null; const r = t.getBoundingClientRect(); return { text: t.textContent.slice(0, 200), l: r.left, r: r.right, t: r.top, b: r.bottom, vh: innerHeight, vw: innerWidth, titles: document.querySelectorAll('#hud [title]').length }; });
      check('desk: hovering a slot shows a designed tooltip above it (not over the middle, no browser titles)', tip && tip.b < bar.t && tip.t > tip.vh * 0.55 && tip.titles === 0, tip);
      await shot('desk-bar-tip');
      await page.mouse.move(400, 300);
      // a window as a side panel
      await ev(() => window.gameEye.app.act('bag')); await wait(700);
      const win = await ev(() => { const w = document.querySelector('.uk-win').getBoundingClientRect(); return { l: Math.round(w.left), r: Math.round(w.right), vw: innerWidth }; });
      check('desk: the bag opens as a side panel on the right', win.r > win.vw - 30 && win.l > win.vw * 0.45, win);
      await shot('desk-bag-panel');
      await ev(() => window.gameEye.app.windows.find('bag')?.close());
      // a controller in hand: the bar shows its buttons
      await ev(() => { window.gameEye.app.controls.state.device = 'pad'; }); await wait(600);
      const padKeys = await ev(() => [...document.querySelectorAll('.fw-abar [data-abkey]')].map(e => e.textContent));
      check('desk: with a controller the bar shows its buttons (X Y A …)', padKeys.includes('X') && padKeys.includes('A'), padKeys);
      await shot('desk-pad');
      await ev(() => { window.gameEye.app.controls.state.device = 'keys'; });
    }
  }

  // ---------------------------------------------------------------- water
  if (want('water')) {
    await clearMonsters();
    const wsp = await ev(() => { const A = window.gameEye.app, W = A.world, st = A.play.start; for (let d = 120; d < 3000; d += 60) for (let k = 0; k < 24; k++) { const a = k * 0.2618, x = st[0] + Math.cos(a) * d, z = st[1] + Math.sin(a) * d, w = W.water(x, z); if (w !== null && w > W.ground(x, z) + 1) { for (let b = 4; b < 60; b += 2) { const x2 = x - Math.cos(a) * b, z2 = z - Math.sin(a) * b, w2 = W.water(x2, z2); if (w2 === null || w2 < W.ground(x2, z2) - 0.2) return [x2, z2, Math.cos(a), Math.sin(a)]; } } } return null; });
    if (wsp) {
      await standAt(wsp[0], wsp[1], wsp[2], wsp[3]); await wait(7000); await clearMonsters(); await shot('water-shore');
      await ev(([x, z, dx, dz]) => { const P = window.gameEye.app.play, y = P.heightAt(x, z); P.cam.hold({ pos: [x - dx * 6, y + 9, z - dz * 6], at: [x + dx * 30, y, z + dz * 30] }); }, wsp);
      await wait(3000); await shot('water-high'); await ev(() => window.gameEye.app.play.cam.hold(null));
      check('water: a lake shore near Hearthstead was found and shown', true, wsp.map(Math.round));
    } else check('water: a lake shore near Hearthstead was found and shown', false);
  }

  // ---------------------------------------------------------------- frames (phone: CPU 4×)
  if (want('frames') && phone) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const home = towns.find(t => t.start), P = await postsOf(home.id), board = P.find(p => p.kind === 'board');
    await standAt(board.x + 5, board.z + 5, -1, -1); await wait(6000); await clearMonsters();
    numbers.frameTown = await frames(); log('town', numbers.frameTown);
    const away = await ev(() => { const A = window.gameEye.app, st = A.play.start; for (let k = 0; k < 48; k++) { const a = k * 0.61 + 0.3, x = st[0] + Math.cos(a) * 330, z = st[1] + Math.sin(a) * 330, w = A.world.water(x, z), g = A.world.ground(x, z); if (w !== null && w > g - 0.3) continue; return [x, z, a]; } return null; });
    await standAt(away[0], away[1], Math.cos(away[2]), Math.sin(away[2])); await wait(6000); await clearMonsters();
    numbers.frameWilds = await frames(); log('wilds', numbers.frameWilds);
    await ev(() => { const P = window.gameEye.app.play, h = P.hero, fx = Math.sin(h.facing), fz = Math.cos(h.facing); const pack = { id: 'c5f', home: [h.x + fx * 6, h.z + fz * 6], ring: 'greenfold', night: false }; const us = [['goblin_warrior', 20], ['goblin_warrior', 20], ['orc_grunt', 20], ['wolf', 20]].map(([m, l], i) => { const s = P.spotNear(h.x + fx * 6 + Math.cos(i * 2.4) * 1.6, h.z + fz * 6 + Math.sin(i * 2.4) * 1.6); const u = P.spawnMember({ monster: m, level: l }, s, pack, null); if (u) u.maxHp = u.hp = 99999; return u; }).filter(Boolean); P.adopt(us, pack.id, pack.home); for (const u of us) u.threat?.set?.('hero', 5); window.__c5 = setInterval(() => { P.hero.mp = P.hero.maxMp; P.act('attack', 'down'); P.act('attack', 'up'); }, 300); });
    await wait(1500);
    numbers.frameFight = await frames(); log('fight', numbers.frameFight);
    await ev(() => clearInterval(window.__c5));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }

  check('no sideways scroll', !(await sideways()));
} catch (e) { check('ran to the end', false, e.stack || e.message); }
check('0 console errors', errors.length === 0, errors.slice(0, 6));
writeFileSync(`${out}/${ptag ? ptag + '-' : ''}report-${tag}.json`, JSON.stringify({ results, numbers, errors }, null, 1));
log(`${results.filter(r => r.ok).length}/${results.length} pass`);
await browser.close();
process.exit(results.every(r => r.ok) ? 0 : 1);
