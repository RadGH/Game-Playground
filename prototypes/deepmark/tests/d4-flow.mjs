// Deepmark round D4 in a browser: the Mill Fields' barrow (walk to the mound, down, the barrow's own air, out again by
// the mound), Rookwood (the fallen trees give way once the barrow is cleared; the wood, a pack, its waystone), the world
// map (where you are, what is open, travel by waystone), ranked passives in the skills window, the ring choice, a card
// on floor loot, the level-up card's new skills. Fails on any console error.
// Pictures in shots/d4/, numbers in shots/d4/flow-<dev>.json.
//   node prototypes/deepmark/tests/d4-flow.mjs [--desktop|--phone] [--only barrow|rookwood|map|ui]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const devs = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const want = part => !only || only === part;
const OUT = fileURLToPath(new URL('../shots/d4/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const DEV = {
  desktop: { viewport: { width: 1707, height: 791 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const BASE = 'http://localhost:8401/prototypes/deepmark/index.html';
let bad = false;
const check = (r, ok, what) => { r.checks.push({ what, ok: !!ok }); console.log(ok ? 'ok  ' : 'FAIL', r.dev, what); if (!ok) bad = true; };
for (const dev of devs) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext(DEV[dev]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
  const r = { dev, checks: [], numbers: {} };
  const shot = n => page.screenshot({ path: `${OUT}${dev}-${n}.png` });
  const play = () => page.waitForFunction(() => window.gameEye?.state().mode === 'play' && window.deepmark.play?.started(), null, { timeout: 300000 });
  const win = id => page.waitForSelector(`.uk-win.${id}`, { timeout: 20000 });
  const closeAll = () => page.evaluate(() => window.deepmark.windows.closeAll());
  const st = () => page.evaluate(() => window.gameEye.state().play);
  const walkTo = (x, z, ms = 60000) => page.evaluate(([x, z, ms]) => new Promise(done => {
    const P = window.deepmark.play; P.input.moveTo = { x, z }; const t0 = performance.now();
    const f = () => { const d = Math.hypot(P.hero.x - x, P.hero.z - z); if (d < 1.2 || performance.now() - t0 > ms) done(Math.round(d * 10) / 10); else requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }), [x, z, ms]);
  const useSpot = id => page.evaluate(id => { const P = window.deepmark.play; const sp = P.place.spots.find(s => s.id === id); P.input.moveTo = { x: sp.x, z: sp.z, spot: sp }; }, id);
  const safe = () => page.evaluate(() => { const h = window.deepmark.play.hero; h.safeUntil = 1e9; h.hp = h.maxHp; for (const u of window.deepmark.play.world.units.values()) if (u.kind === 'monster') u.aggroRange = 0; });
  /** a moment for the frame times: { worst, over100 } over `ms` of play */
  const frames = ms => page.evaluate(ms => new Promise(done => { let last = performance.now(), worst = 0, over = 0; const t0 = last; const f = () => { const n = performance.now(), d = n - last; last = n; worst = Math.max(worst, d); if (d > 100) over++; if (n - t0 > ms) done({ worst: Math.round(worst), over100: over }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), ms);

  if (want('barrow')) {
    await page.goto(`${BASE}?go=fields&cls=warrior&town=7`);
    await play();
    await safe();
    const b = await page.evaluate(() => { const sp = window.deepmark.play.place.spots.find(s => s.id === 'barrow'); return sp && [sp.x, sp.z]; });
    check(r, !!b, 'the Mill Fields has a barrow mound with a door');
    const d = await walkTo(b[0], b[1] + 3, 90000);
    check(r, d < 3, `walked up to the barrow (${d} m)`);
    await page.waitForTimeout(600);
    await shot('01-barrow-mound');
    await useSpot('barrow');
    await page.waitForFunction(() => window.gameEye.state().play?.kind === 'dungeon', null, { timeout: 120000 });
    await play();
    const s1 = await st();
    check(r, s1.owner === 'mill-fields' && s1.template === 'barrow', `down into the barrow (${s1.name})`);
    await page.waitForTimeout(800);
    await shot('02-barrow-inside');
    // clear it for the test: the boss falls, the way out opens, out by the mound
    await page.evaluate(() => { const P = window.deepmark.play; const b = P.world.units.get(P.S.boss); if (b) { b.hp = 1; } });
    await page.evaluate(() => { const P = window.deepmark.play; for (const u of P.world.units.values()) if (u.id === P.S.boss) { u.hp = 0; u.alive = false; } });
    await page.evaluate(() => { const P = window.deepmark.play; P.S.cleared = true; (P.char.dm.trip.cleared ||= {})['mill-fields'] = true; });
    const label = await page.evaluate(() => document.querySelector('[data-f=gotownt]')?.textContent);
    check(r, /Climb out to The Mill Fields/.test(label || ''), `the way out says where it goes (${label})`);
    await page.evaluate(() => window.deepmark.toTown('cleared'));
    await page.waitForFunction(() => window.gameEye.state().play?.kind === 'fields', null, { timeout: 120000 });
    await play();
    const s2 = await st();
    check(r, Math.hypot(s2.at[0] - b[0], s2.at[1] - b[1]) < 6, `climbed out by the mound (${s2.at})`);
  }

  if (want('rookwood')) {
    // the east road: the fallen trees are gone (the barrow is cleared), on into Rookwood
    if (!want('barrow') || only) { await page.goto(`${BASE}?go=fields&cls=warrior&town=7&open=1&at=east`); await play(); }
    await safe();
    const logs = await page.evaluate(() => window.deepmark.play.place.plan.layout.boxes.filter(b => /fallen|log-pile/.test(b.kind)).map(b => b.kind));
    check(r, logs.includes('log-pile') && !logs.includes('fallen-trees'), 'the fallen trees are cut and stacked by the road');
    await useSpot('east');
    await page.waitForFunction(() => window.gameEye.state().play?.name === 'Rookwood', null, { timeout: 120000 });
    await play();
    await safe();
    const t0 = Date.now();
    r.numbers.rookwoodFrames = await frames(4000);
    check(r, true, `Rookwood: worst frame ${r.numbers.rookwoodFrames.worst} ms in 4 s (${Date.now() - t0} ms)`);
    const info = await page.evaluate(() => { const P = window.deepmark.play, F = P.place.plan; return { trees: F.biome.trees.length + F.wood.trees.length, monsters: P.state().monsters, named: [...P.world.units.values()].filter(u => u.kind === 'monster' && u.rank === 'champion').map(u => u.name), levels: [...new Set([...P.world.units.values()].filter(u => u.kind === 'monster').map(u => u.level))].sort() }; });
    r.numbers.rookwood = info;
    check(r, info.monsters >= 10 && info.levels.every(l => l >= 3 && l <= 5), `Rookwood packs at levels ${info.levels.join(', ')} (${info.monsters} monsters, ${info.trees} trees)`);
    check(r, info.named.length >= 1, `an elite in Rookwood (${info.named.join(', ')})`);
    await page.waitForTimeout(500);
    await shot('03-rookwood-arrive');
    // a fight with the first pack (the hero is kept safe; this is the look of it)
    const pk = await page.evaluate(() => { const P = window.deepmark.play; const u = [...P.world.units.values()].filter(u => u.kind === 'monster').sort((a, b) => Math.hypot(a.x - P.hero.x, a.z - P.hero.z) - Math.hypot(b.x - P.hero.x, b.z - P.hero.z))[0]; return [u.x, u.z]; });
    await walkTo(pk[0] - 6, pk[1], 60000);
    await page.evaluate(() => { for (const u of window.deepmark.play.world.units.values()) if (u.kind === 'monster') u.aggroRange = 14; });
    await page.waitForTimeout(2500);
    await shot('04-rookwood-fight');
    await safe();
    // the waystone
    const ws = await page.evaluate(() => window.deepmark.play.place.plan.waystone.at);
    await walkTo(ws[0], ws[1] + 3, 120000);
    await page.waitForTimeout(800);
    check(r, await page.evaluate(() => (window.deepmark.play.char.dm.trip.waystones || []).includes('rookwood')), 'the Rookwood waystone is found');
    await shot('05-rookwood-waystone');
  }

  if (want('map')) {
    if (only) { await page.goto(`${BASE}?go=rookwood&cls=warrior&town=7&open=1&at=waystone`); await play(); await page.evaluate(() => { const t = window.deepmark.play.char.dm.trip; t.waystones = ['millbridge', 'mill-fields', 'rookwood']; }); }
    await page.evaluate(() => { const t = window.deepmark.play.char.dm.trip; t.waystones = [...new Set([...(t.waystones || []), 'millbridge', 'mill-fields', 'rookwood'])]; });
    await page.evaluate(() => window.deepmark.map());
    await win('dm-mapwin');
    const m = await page.evaluate(() => ({ here: document.querySelector('.dm-mapwin .dm-here h3')?.textContent, stops: document.querySelectorAll('.dm-mapwin .dm-map-stop').length, closed: document.querySelectorAll('.dm-mapwin .dm-planned').length }));
    check(r, m.here === 'Rookwood' && m.stops === 6, `the map: ${m.stops} stops, here = ${m.here}, ${m.closed} later`);
    await shot('06-world-map');
    await closeAll();
    await page.evaluate(() => window.deepmark.useWaystone('rookwood'));
    await win('dm-mapwin');
    const go = await page.locator('.dm-mapwin [data-travel]').count();
    check(r, go >= 2, `travel by waystone: ${go} places to go`);
    await shot('07-waystone-travel');
    await page.locator('.dm-mapwin [data-travel="millbridge"]').click();
    await page.waitForFunction(() => window.gameEye.state().play?.kind === 'town', null, { timeout: 120000 });
    await play();
    check(r, true, 'travelled to Millbridge from the map');
  }

  if (want('ui')) {
    await page.goto(`${BASE}?go=fields&cls=warrior&town=7`);
    await play();
    await safe();
    // the level-up card names the skills (and passives) that just opened, and the new gear slot
    await page.evaluate(async () => {
      const app = window.deepmark, P = app.play, { gainXp } = await import('./js/rules/hero.js');
      const r = gainXp(app.rules, app.D, P.char, app.rules.data.levels.xpToReach[2] - (P.char.xp || 0));
      for (const L of r.levels) app.hud.levelCard(L.level, L.slots);
      P.gearChanged();
    });
    const lv = await page.evaluate(() => document.querySelector('[data-f=levelcard]')?.innerText || '');
    check(r, /Level 3/.test(lv) && /New skills/i.test(lv) && /New gear/i.test(lv), `the level-up card names what opened (${lv.replace(/\s+/g, ' ').slice(0, 120)})`);
    await shot('08-levelup-card');
    // ranked passives in the skills window: a point in one, the next-rank preview
    await page.evaluate(() => window.deepmark.skills());
    await win('dm-skillwin');
    const pn = await page.locator('.dm-skillwin .dm-pnode').count();
    check(r, pn >= 6, `the skills window shows ${pn} passives`);
    await page.locator('.dm-skillwin .dm-pnode').first().click();
    await page.locator('.dm-skillwin [data-do=rank]').click();
    const pc = await page.evaluate(() => ({ card: document.querySelector('.dm-passivecard')?.innerText || '', known: document.querySelectorAll('.dm-skillwin .dm-pnode.dm-known').length }));
    check(r, pc.known === 1 && /Rank 1/.test(pc.card) && /With rank 2/.test(pc.card), 'a point in a passive; its card shows rank 1 and the rank-2 preview');
    await shot('09-skills-passive');
    await closeAll();
    // the ring choice: level 14 (two ring slots), two rings worn, a third in the bag → compare against both, pick ring 2
    await page.evaluate(async () => {
      const app = window.deepmark, P = app.play, c = P.char, { gainXp } = await import('./js/rules/hero.js'), { makePiece } = await import('./js/rules/shop.js'), { makeRng } = await import('../oathwild/js/rules/farhold.js');
      gainXp(app.rules, app.D, c, app.rules.data.levels.xpToReach[13] - (c.xp || 0));
      const rng = makeRng(11);
      c.gear.ring = makePiece(app.rules, app.D, c, 'ring', 'magic', 12, rng, 'r-one'); c.gear.ring2 = makePiece(app.rules, app.D, c, 'ring', 'magic', 12, rng, 'r-two');
      c.bag.push(makePiece(app.rules, app.D, c, 'ring', 'rare', 14, rng, 'r-new'));
      P.gearChanged();
    });
    await page.evaluate(() => window.deepmark.bag());
    await win('dm-bagwin');
    await page.locator('.dm-bagwin [data-bi="r-new"]').click();
    const rc = await page.evaluate(() => ({ heads: [...document.querySelectorAll('.dm-bagwin .dm-sel-card h4')].map(h => h.textContent), btn: [...document.querySelectorAll('.dm-bagwin [data-do^=wear-ring]')].map(b => b.innerText) }));
    check(r, rc.heads.filter(h => /^Against .*ring/i.test(h)).length === 2 && rc.btn.length === 2, `the ring card compares both rings and asks which to replace (${rc.btn.map(b => b.replace(/\s+/g, ' ')).join(' | ')})`);
    await shot('10-ring-choice');
    await page.locator('.dm-bagwin [data-do="wear-ring2"]').click();
    check(r, await page.evaluate(() => window.deepmark.play.char.gear.ring2?.id === 'r-new' && window.deepmark.play.char.gear.ring?.id === 'r-one'), 'ring 2 replaced, ring 1 kept');
    await closeAll();
    // a card over a piece on the floor: hover (mouse) / press and hold (touch)
    await page.evaluate(async () => {
      const app = window.deepmark, P = app.play, { makePiece } = await import('./js/rules/shop.js'), { makeRng } = await import('../oathwild/js/rules/farhold.js');
      P.drops.add({ item: makePiece(app.rules, app.D, P.char, 'sword', 'rare', 14, makeRng(4), 'f-sword') }, { x: P.hero.x + 2, z: P.hero.z + 1 }, P.walk, 0.3);
    });
    await page.waitForTimeout(400);
    const lab = page.locator('#labels [data-drop]').last();
    if (dev === 'desktop') await lab.hover();
    else { await page.evaluate(() => { const el = [...document.querySelectorAll('#labels [data-drop]')].pop(); const o = { pointerType: 'touch', bubbles: true, pointerId: 7 }; el.dispatchEvent(new PointerEvent('pointerdown', o)); }); await page.waitForTimeout(500); }
    await page.waitForTimeout(250);
    const lc = await page.evaluate(() => { const el = document.querySelector('.dm-lootcard'); return { on: !!el && !el.hidden, text: el?.innerText || '' }; });
    check(r, lc.on && /item level/.test(lc.text) && /against what you wear|Nothing worn/.test(lc.text), `a card over the floor piece (${lc.text.replace(/\s+/g, ' ').slice(0, 100)})`);
    await shot('11-floor-card');
  }

  if (want('sound')) {
    await page.goto(`${BASE}?go=fields&cls=warrior&town=7`);
    await play();
    await safe();
    // every cue the game asks for, recorded (headless Chrome plays nothing we can hear; the cue names are the check)
    await page.evaluate(() => { const app = window.deepmark, log = window.__cues = []; const c0 = app.cue, s0 = app.step; app.cue = (n, o) => { log.push(n); return c0(n, o); }; app.step = (g, o) => { log.push('step:' + g); return s0(g, o); }; });
    await page.mouse.click(5, 400).catch(() => {});                          // a first touch wakes the sound
    const at = await page.evaluate(() => { const P = window.deepmark.play; return [P.hero.x + 10, P.place.plan.roadZ(P.hero.x + 10)]; });
    await walkTo(at[0], at[1], 20000);
    await page.evaluate(async () => {
      const app = window.deepmark, P = app.play, { makePiece } = await import('./js/rules/shop.js'), { makeRng } = await import('../oathwild/js/rules/farhold.js');
      P.drops.add({ item: makePiece(app.rules, app.D, P.char, 'dagger', 'magic', 2, makeRng(9), 's-dag') }, { x: P.hero.x, z: P.hero.z }, P.walk, 0.2);
      P.drops.add({ gold: 7 }, { x: P.hero.x, z: P.hero.z }, P.walk, 0.2);
    });
    await page.waitForTimeout(600);
    await page.evaluate(() => window.deepmark.play.pickUp('s-dag'.replace('s-dag', [...window.deepmark.play.drops.list()].find(d => d.item)?.id || '')));
    await page.waitForTimeout(400);
    await page.evaluate(() => window.deepmark.menu());
    await win('dm-menuwin');
    await page.locator('.dm-menuwin [data-m=settings]').click();
    await win('dm-setwin');
    const vols = await page.locator('.dm-setwin [data-vol]').count();
    await page.evaluate(() => { const i = document.querySelector('.dm-setwin [data-vol=volAmb]'); i.value = '30'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
    await shot('12-settings-sound');
    await closeAll();
    await page.waitForTimeout(300);
    const got = await page.evaluate(() => ({ cues: [...new Set(window.__cues)], amb: window.deepmark.settings.volAmb, bus: window.deepmark.sfxBus?.() }));
    r.numbers.cues = got.cues;
    check(r, vols === 4 && got.amb === 0.3, `four volume sliders, surroundings set to ${got.amb}`);
    check(r, got.cues.some(c => c.startsWith('step:grass') || c.startsWith('step:gravel')), `footsteps by ground (${got.cues.filter(c => c.startsWith('step:')).join(', ')})`);
    check(r, ['pickup.magic', 'gold', 'window.open', 'window.close'].every(c => got.cues.includes(c)), `pick-up by rarity, gold, windows (${got.cues.filter(c => !c.startsWith('step:')).join(', ')})`);
  }

  r.errors = errors;
  check(r, errors.length === 0, `no console errors (${errors.length}${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''})`);
  writeFileSync(`${OUT}flow-${dev}.json`, JSON.stringify(r, null, 1));
  await browser.close();
}
process.exit(bad ? 1 : 0);
