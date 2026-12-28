// Far Wilds C4 — one browser look at C4 (phone 390 × 844 with touches, or desktop 1366 × 860):
//   feed:    an achievement card, the leaderboard's join card and two messages at once — one column in the corner,
//            nothing over anything else, never over the middle of the view (the lead's C3 note)
//   words:   a pack fight with dodges, finishers and damage numbers — the floating words over each body never sit on
//            each other, repeats merge ("Dodged ×3"), at most 3 a body on a phone (the lead's C3 note)
//   water:   the nearest lake shore to Hearthstead, at the hero's height and a little higher (depth colour, foam, sky)
//   map:     the hero turned north, east, south, west: the maps' arrow points the same way (owner report C4)
//   events:  a fallen star (crater, guards, the stone taken) and a wandering champion (spawned, beaten, its cache)
//   lodge:   Thornmere Lodge inside (the timber walls' colour, the floor round the hero), and the Sunken Keep for comparison
// no sideways scroll, 0 console errors. Pictures + numbers in prototypes/farwilds/shots/c4/.
//   node prototypes/farwilds/tests/c4look.mjs [--phone] [--seed 4242] [--only feed,words,map,events,water,lodge] [--tag before|after]
//        [--base http://localhost:8400]   (before: the stable build, i.e. live C3)
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farwilds/shots/c4';
const seed = opt('seed', '4242'), only = opt('only', ''), ptag = opt('tag', ''), base = opt('base', 'http://localhost:8401');
const want = k => !only || only.split(',').includes(k);
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const results = [], errors = [], numbers = {};
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) }); log(ok ? 'PASS' : 'FAIL', name, typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 500)); };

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
const standAt = (x, z, dx = 0, dz = 1) => ev(([x, z, dx, dz]) => { const P = window.gameEye.app.play; P.travel?.reset?.(); P.teleport(x, z); P.hero.facing = Math.atan2(dx, dz); P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.atan2(-dx, -dz)); }, [x, z, dx, dz]);
const sideways = () => ev(() => document.documentElement.scrollWidth > innerWidth + 1);
const clearMonsters = () => ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); P.bosses?.clear?.(); });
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
const spawnPack = (list, ahead = 6) => ev(([list, ahead]) => {
  const P = window.gameEye.app.play, h = P.hero, fx = Math.sin(h.facing), fz = Math.cos(h.facing);
  const pack = { id: 'c4-' + Math.random().toString(36).slice(2, 7), home: [h.x + fx * ahead, h.z + fz * ahead], ring: 'greenfold', night: false };
  const us = list.map(([monster, level], i) => { const a = i * 2.4; const s = P.spotNear(h.x + fx * ahead + Math.cos(a) * 1.6, h.z + fz * ahead + Math.sin(a) * 1.6); const u = P.spawnMember({ monster, level }, s, pack, null); if (u) u.maxHp = u.hp = 99999; return u; }).filter(Boolean);
  P.adopt(us, pack.id, pack.home); for (const u of us) u.threat?.set?.('hero', 5);
  return us.map(u => u.id);
}, [list, ahead]);
const boxes = sel => ev(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').map(e => { const r = e.getBoundingClientRect(); return { sel: e.className.split(' ')[0], l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; }).filter(b => b.r > b.l && b.b > b.t), sel);
const overlap = (a, b) => a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1;

async function boot(cls = 'warrior', lvl = 14) {
  await page.goto(`${base}/prototypes/farwilds/`);
  await ev(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('farwilds') || k.startsWith('rgs.board') || k.startsWith('lb.')) localStorage.removeItem(k); });
  await page.goto(`${base}/prototypes/farwilds/?go=play&cls=${cls}&seed=${seed}&lvl=${lvl}${phone ? '&shadows=low' : ''}`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  await wait(2500);
  await ev(() => { const A = window.gameEye.app; A.play.hero.maxHp = A.play.hero.hp = 99999; A.play.hero.safeUntil = A.play.world.t + 9e5; A.sky.forceWeather('clear'); A.char.fw.hazard = {}; A.char.fw.fronts = {}; for (const f of A.fronts.fronts) A.char.fw.fronts[f.ring] = { base: 20, since: 0, quietUntil: 1e9, hearts: 0, rifts: 0 }; });
}

try {
  await boot('warrior', 14);
  // ---------------------------------------------------------------- the corner feed
  if (want('feed')) {
    const s = await ringSpot(260); await standAt(s[0], s[1], 1, 0); await wait(3000); await clearMonsters();
    await ev(() => { const A = window.gameEye.app; A.char.fw.bestRing = 1; A.boards?.ui?.ask?.({ force: true }); });
    await wait(2200);
    await ev(() => { const A = window.gameEye.app; A.hud.achievement({ name: 'First Steps', about: 'Walk out past the village fields and see what lives there.', unlockText: '' }); A.toast('Picked up Iron Sword', 'r-magic', 6000); A.toast('Camp cleared. Hand the bounty in at the board.', 'good', 6000); });
    await wait(900);
    const B = await boxes('.fw-achieve:not([hidden]), [data-ach]:not([hidden]), .lb-prompt, .uk-toast');
    numbers.feed = B;
    const clash = []; for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) if (overlap(B[i], B[j])) clash.push([B[i].sel, B[j].sel]);
    const vw = await ev(() => innerWidth), vh = await ev(() => innerHeight);
    check('corner feed: achievement, join card and messages all on screen', B.some(b => /achieve/.test(b.sel)) && B.some(b => /lb-prompt/.test(b.sel)) && B.filter(b => /uk-toast/.test(b.sel)).length >= 1, B.map(b => b.sel));
    check('corner feed: nothing drawn over anything else', clash.length === 0, clash);
    check('corner feed: one column on the right, never over the middle of the view', B.every(b => b.r > vw - 16 && b.l > vw * (phone ? 0.3 : 0.6)), B);
    numbers.feedBottom = Math.max(...B.map(b => b.b)); numbers.vh = vh;
    await shot('feed');
    await wait(6000);
  }

  // ---------------------------------------------------------------- floating words in a pack fight
  if (want('words')) {
    await clearMonsters(); await ev(() => window.gameEye.app.boards?.ui?.hidePrompt?.());
    const s = await ringSpot(330); await standAt(s[0], s[1], Math.cos(s[2]), Math.sin(s[2])); await wait(4000); await clearMonsters();
    await spawnPack([['goblin_warrior', 14], ['goblin_warrior', 14], ['orc_grunt', 14], ['wolf', 14]], 4);
    await wait(800);
    // the fight: attacks (finishers on the 3rd), the quick spell, dodges into blows; then a burst of the same words at once
    await ev(() => { const P = window.gameEye.app.play; window.__c4 = setInterval(() => { P.hero.mp = P.hero.maxMp; P.hero.hp = P.hero.maxHp; P.act('attack', 'down'); P.act('attack', 'up'); }, 260); window.__c4b = setInterval(() => { P.act('dodge', 'down'); P.act('dodge', 'up'); }, 900); });
    let worst = { clash: [], live: 0 };
    for (let k = 0; k < 10; k++) {
      await wait(450);
      const st = await ev(() => window.gameEye.app.hud.numStats?.() || null);
      if (!st) break;
      const per = {}; for (const b of st.boxes) (per[b.who] ||= []).push(b);
      const clash = []; for (const L of Object.values(per)) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (overlap(L[i], L[j])) clash.push([L[i].text, L[j].text]);
      const most = Math.max(0, ...Object.values(per).map(L => L.length));
      if (clash.length > worst.clash.length || most > (worst.most || 0)) worst = { clash, live: st.live, most };
      if (k === 4) await shot('words-fight');
    }
    // the same word over one body many times at once (as a pack's misses come in together)
    await ev(() => { const A = window.gameEye.app, me = A.play.S.units.get('hero'); for (let i = 0; i < 6; i++) A.hud.number(me.x, me.y + 1.6, me.z, String(10 + i), 'hurt', 'hero'); for (let i = 0; i < 5; i++) A.hud.number(me.x, me.y + 1.6, me.z, 'Dodged', 'miss', 'hero'); return true; });
    // (read after the 0.12 s pop each new word makes)
    await wait(300);
    const burst = await ev(() => window.gameEye.app.hud.numStats?.() || { boxes: [], merged: 0, capped: 0 });   // (the live C3 build has no stats)
    await shot('words-burst');
    await ev(() => { clearInterval(window.__c4); clearInterval(window.__c4b); });
    const heroRows = burst.boxes.filter(b => b.who === 'hero');
    const hc = []; for (let i = 0; i < heroRows.length; i++) for (let j = i + 1; j < heroRows.length; j++) if (overlap(heroRows[i], heroRows[j])) hc.push([heroRows[i].text, heroRows[j].text]);
    numbers.words = { worst, burst: { merged: burst.merged, capped: burst.capped, hero: heroRows.map(b => b.text) } };
    check('floating words: none on top of another over the same body in a pack fight', worst.clash.length === 0, worst);
    check('floating words: repeats merge ("Dodged ×5") and a body shows at most 3 on a phone / 5 on a computer', heroRows.some(b => /Dodged ×\d/.test(b.text)) && heroRows.length <= (phone ? 3 : 5) && hc.length === 0, numbers.words.burst);
    await clearMonsters();
  }

  // ---------------------------------------------------------------- the maps turn with the world (owner report, C4)
  if (want('map')) {
    await clearMonsters(); await ev(() => window.gameEye.app.boards?.ui?.hidePrompt?.());
    const s = await ringSpot(300); await standAt(s[0], s[1], 0, -1); await wait(2500);
    // turn right step by step (north → east → south → west, clockwise seen from above): the walker the maps read
    const heads = [];
    for (const [name, dx, dz] of [['north', 0, -1], ['east', 1, 0], ['south', 0, 1], ['west', -1, 0]]) {
      await ev(([dx, dz]) => { const P = window.gameEye.app.play; P.hero.facing = Math.atan2(dx, dz); const me = P.S.units.get('hero'); if (me) me.drawFacing = P.hero.facing; }, [dx, dz]);
      await wait(600);
      const h = await ev(() => { const y = -window.gameEye.app.world.view.ctl.walker.yaw; const a = ((y % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); return +(a * 180 / Math.PI).toFixed(1); });
      heads.push([name, h]);
      if (name === 'east') await shot('map-corner-east');
    }
    numbers.mapHeadings = heads;
    const want4 = { north: 0, east: 90, south: 180, west: 270 }, off = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
    check('maps: the arrow points where the hero faces (north up, east right) and turns clockwise on a right turn', heads.every(([n, h]) => off(h, want4[n]) < 12), heads);
    await ev(() => window.gameEye.app.act?.('map')); await wait(2500); await shot('map-full-west');
    await ev(() => window.gameEye.app.act?.('map')); await wait(800);
  }

  // ---------------------------------------------------------------- world events (C4 content)
  if (want('events')) {
    await clearMonsters(); await ev(() => window.gameEye.app.boards?.ui?.hidePrompt?.());
    const s = await ringSpot(520); await standAt(s[0], s[1], 0, -1); await wait(3000); await clearMonsters();
    // the day's own events are seeded anywhere in the rings: a star and a champion are laid in today's list near the hero
    await ev(() => { const A = window.gameEye.app, E = A.events, h = A.play.hero, day = E.state().day;
      E.list().push({ id: 'ev-starfall-look', kind: 'starfall', ring: 'greenfold', ringName: 'The Greenfold', x: h.x, z: h.z - 24, level: 8, name: 'The Fallen Star', line: '', colour: '#9fd4ff', day });
      E.list().push({ id: 'ev-wanderer-look', kind: 'wanderer', ring: 'greenfold', ringName: 'The Greenfold', x: h.x + 30, z: h.z + 10, level: 9, name: 'Old Ironhide', line: '', colour: '#ffb35a', day, route: [[h.x + 30, h.z + 10], [h.x + 60, h.z + 10]] }); });
    await wait(3500);
    const st1 = await ev(() => { const A = window.gameEye.app, P = A.play; return { ...A.events.state(), guards: [...P.world.units.values()].filter(u => u.fwEvent === 'ev-starfall-look').map(u => ({ name: u.name, rank: u.rank, props: u.fwProps || null })), champ: [...P.world.units.values()].filter(u => u.fwEvent === 'ev-wanderer-look').map(u => ({ name: u.name, hp: u.maxHp })) }; });
    numbers.events = { before: st1 };
    await ev(() => { const P = window.gameEye.app.play, e = window.gameEye.app.events.list().find(o => o.id === 'ev-starfall-look'), y = P.heightAt(e.x, e.z); P.cam.hold({ pos: [e.x + 9, y + 6.5, e.z + 11], at: [e.x, y + 1, e.z] }); });
    await wait(2000); await shot('event-star'); await ev(() => window.gameEye.app.play.cam.hold(null));
    check('a fallen star: crater shown, guarded by the ring\'s monsters (the first an elite)', st1.crater === 'ev-starfall-look' && st1.guards.length >= 3 && st1.guards.some(g => g.rank === 'champion' || g.props), st1);
    check('a wandering champion walks into the world near its road', st1.champ.length === 1 && /Ironhide/.test(st1.champ[0].name), st1.champ);
    const drops0 = await ev(() => window.gameEye.app.play.drops.count());
    await ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.fwEvent) P.smite(u.id); });
    await wait(2500);
    const took = await ev(() => { const A = window.gameEye.app, P = A.play, e = A.events.list().find(o => o.id === 'ev-starfall-look'); P.teleport(e.x + 2, e.z + 1); const r = A.events.reach(e.x + 2, e.z + 1); if (r) r.run(); return { label: r?.label || null, state: A.char.fw.events }; });
    await wait(1500);
    const drops1 = await ev(() => window.gameEye.app.play.drops.count());
    numbers.events.after = { took, drops0, drops1 };
    await shot('event-star-taken');
    check('the star\'s stone taken once its guards are down; the champion beaten; both drop a cache', took.label === "Take the star's stone" && took.state['ev-starfall-look'] === 'taken' && took.state['ev-wanderer-look'] === 'beaten' && drops1 > drops0, numbers.events.after);
    await clearMonsters();
  }

  // ---------------------------------------------------------------- lake water
  if (want('water')) {
    await clearMonsters();
    const wsp = await ev(() => { const A = window.gameEye.app, W = A.world, st = A.play.start; for (let d = 120; d < 3000; d += 60) for (let k = 0; k < 24; k++) { const a = k * 0.2618, x = st[0] + Math.cos(a) * d, z = st[1] + Math.sin(a) * d, w = W.water(x, z); if (w !== null && w > W.ground(x, z) + 1) { for (let b = 4; b < 60; b += 2) { const x2 = x - Math.cos(a) * b, z2 = z - Math.sin(a) * b, w2 = W.water(x2, z2); if (w2 === null || w2 < W.ground(x2, z2) - 0.2) return [x2, z2, Math.cos(a), Math.sin(a)]; } } } return null; });
    if (wsp) {
      await standAt(wsp[0], wsp[1], wsp[2], wsp[3]); await wait(7000); await clearMonsters(); await shot('water-shore');
      await ev(([x, z, dx, dz]) => { const P = window.gameEye.app.play, y = P.heightAt(x, z); P.cam.hold({ pos: [x - dx * 6, y + 9, z - dz * 6], at: [x + dx * 30, y, z + dz * 30] }); }, wsp);
      await wait(3000); await shot('water-high'); await ev(() => window.gameEye.app.play.cam.hold(null));
      numbers.water = await ev(() => { const v = window.gameEye.app.world.view; return v.water?.stats?.() || null; });
      check('a lake shore was found and shown', true, wsp.map(Math.round));
    } else check('a lake shore was found and shown', false);
  }

  // ---------------------------------------------------------------- Thornmere Lodge inside
  if (want('lodge')) {
    await clearMonsters();
    for (const theme of ['thornmere-lodge', 'sunken-keep']) {
      const site = await ev(t => window.gameEye.app.dungeons.sites.find(s => s.theme === t), theme);
      if (!site) { check(`a ${theme} entrance`, false); continue; }
      await standAt(site.x + Math.sin(site.facing) * 9, site.z + Math.cos(site.facing) * 9, -Math.sin(site.facing), -Math.cos(site.facing));
      await wait(3000);
      for (let k = 0; k < 4; k++) { await clearMonsters(); const ok = await ev(id => window.gameEye.app.dungeons.enter(id), site.id); if (ok !== false) break; await wait(500); }
      await page.waitForFunction(() => window.gameEye.app.dungeons.inside && !window.gameEye.app.busyOn, null, { timeout: 120000 });
      await wait(3500);
      await shot(`${theme}-inside`);
      // the floor round the hero from above, and the wall ahead close up
      await ev(() => { const P = window.gameEye.app.play, h = P.hero, y = P.heightAt(h.x, h.z); P.cam.hold({ pos: [h.x + 0.5, y + 8, h.z + 5], at: [h.x, y, h.z - 2] }); });
      await wait(1500); await shot(`${theme}-floor`);
      await ev(() => window.gameEye.app.play.cam.hold(null));
      await ev(() => window.gameEye.app.dungeons.leave()); await wait(3000);
      await clearMonsters();
    }
    check('Thornmere Lodge and the Sunken Keep built and shown', true);
  }
} catch (e) {
  errors.push('TEST ' + (e.stack || e.message).slice(0, 600));
  await shot('zz-error').catch(() => {});
}
check('no sideways scroll', !(await sideways().catch(() => false)));
check('0 console errors', errors.length === 0, errors.slice(0, 8));
writeFileSync(`${out}/look-${tag}${ptag ? '-' + ptag : ''}.json`, JSON.stringify({ when: new Date().toISOString(), base, seed, results, numbers, errors }, null, 1));
const fails = results.filter(r => !r.ok);
log(`${results.length - fails.length}/${results.length} passed`);
await browser.close();
process.exit(fails.length ? 1 : 0);
