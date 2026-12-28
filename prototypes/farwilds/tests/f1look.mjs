// Far Wilds F1 — one browser look at the towns round (phone 390 × 844 with real touches, or desktop): Hearthstead on a
// seed that had none before (4242), the town's people with their names, the Use button, a trainer (classes, a class
// switch with the level kept, talents learned), the loadout screen (a spell moved to another button), the bounty board
// (three jobs taken, the tracker), the smith and the inn, waystones (lit by a touch, the map with towns / stones / the
// dragon, travel), the dragon slain → the achievement banner → Dragon Knight open, the achievements list, the locked
// class's card in the creator, monsters in tall grass (the grass parted round them), frame times (phone: CPU 4× slower),
// no sideways scroll, 0 console errors. Pictures in prototypes/farwilds/shots/f1/, numbers in shots/f1/look-<device>.json.
//   node prototypes/farwilds/tests/f1look.mjs [--phone] [--seed 4242]
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farwilds/shots/f1';
const seed = opt('seed', '4242');
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const results = [], errors = [], numbers = {};
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail); };

const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
const wait = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot({ path: `${out}/${tag}-${name}.png` });
const tap = async sel => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded(); if (phone) await l.tap(); else await l.click(); await wait(350); };
const ev = (fn, a) => page.evaluate(fn, a);
/** Stand the hero 2.6 m in front of a post, the camera behind the hero looking at it. */
const standAt = (x, z, lookX, lookZ) => ev(([x, z, lx, lz]) => { const P = window.gameEye.app.play; P.teleport(x, z); P.cam.snap({ x, y: window.gameEye.app.world.ground(x, z), z }, Math.atan2(-(lx - x), -(lz - z))); }, [x, z, lookX, lookZ]);
async function toPost(kind, group = null, town = 'town0') {
  const p = await ev(([k, g, t]) => window.gameEye.app.town.posts.find(q => q.kind === k && (!g || q.group === g) && q.town === t), [kind, group, town]);
  const fx = p.x + Math.sin(p.facing) * 2.4, fz = p.z + Math.cos(p.facing) * 2.4;
  await standAt(fx, fz, p.x, p.z); await wait(1500);
  return p;
}
const closeAll = () => ev(() => window.gameEye.app.windows.closeAll?.());
const sideways = () => ev(() => document.documentElement.scrollWidth > innerWidth + 1);

try {
  // ---------------------------------------------------------------- the creator's lock card (a fresh profile)
  await page.goto('http://localhost:8401/prototypes/farwilds/');
  await ev(() => { localStorage.removeItem('farwilds.profile'); localStorage.removeItem('farwilds.save'); });
  await page.reload();
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 60000 });
  await tap('[data-act=new]'); await page.waitForSelector('.fw-create'); await wait(1200);
  await tap('[data-cls=dragon_knight]'); await wait(1500);
  await ev(() => document.querySelector('.fw-class-card')?.scrollIntoView({ block: 'start' }));
  await shot('creator-locked');
  check('Dragon Knight shows its lock card in the creator', await page.locator('.fw-class-card .fw-lockcard').count() === 1 && await page.locator('[data-act=go][disabled]').count() === 1);

  // ---------------------------------------------------------------- into the wilds on a seed that had no village
  const tg = Date.now();
  await page.goto(`http://localhost:8401/prototypes/farwilds/?go=play&cls=mage&seed=${seed}&lvl=6`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  numbers.loadSeconds = Math.round((Date.now() - tg) / 100) / 10;
  await wait(2500);
  const TS = await ev(() => window.gameEye.app.town.state());
  numbers.towns = TS.towns.map(t => `${t.name} (${t.preset})`);
  check(`world ${seed} has Hearthstead`, TS.towns[0]?.start && TS.towns[0].name === 'Hearthstead');
  check('outer towns placed (villages, outposts, a market town)', TS.towns.length >= 4, numbers.towns.join(', '));
  check('waystones: one per town + two per outer ring', TS.stones === TS.towns.length + 8, `${TS.stones}`);

  // ---------------------------------------------------------------- a trainer, with real touches
  await toPost('trainer', 'magic');
  await shot('town-trainer');
  check('the Use button shows near a trainer', await page.locator('[data-use]:not([hidden])').count() === 1 || !phone, await ev(() => window.gameEye.app.town.reach?.label));
  check('names over the town\'s people', await page.locator('.fw-npctag').count() >= 1);
  if (phone) await tap('[data-use]'); else { await page.keyboard.press('KeyF'); await wait(400); }
  await page.waitForSelector('.fw-trainwin'); await wait(500);
  await shot('trainer-magic');
  check('the Magic trainer teaches only Magic classes', await page.locator('.fw-trainwin .fw-class').count() === 9);
  // talents of the class you are
  const pts0 = await ev(() => document.querySelector('.fw-talhead b')?.textContent);
  await tap('.fw-node.fw-n-open'); await wait(300);
  await shot('trainer-talent');
  await tap('[data-do=learn]'); await wait(400);
  const pts1 = await ev(() => document.querySelector('.fw-talhead b')?.textContent);
  check('a talent learned spends a point', Number(pts1) < Number(pts0), `${pts0} → ${pts1}`);
  // your spells (loadout) from the trainer
  await tap('[data-do=loadout]'); await page.waitForSelector('.fw-loadwin');
  await tap('.fw-lslot[data-slot=tap]'); await wait(300);
  const before = await ev(() => window.gameEye.app.play.loadout.tap);
  await tap('.fw-choice [data-put]'); await wait(400);
  const after = await ev(() => window.gameEye.app.play.loadout.tap);
  await shot('loadout');
  check('the loadout moves one of the class\'s spells to Skill, tap', before !== after, `${before} → ${after}`);
  await closeAll(); await wait(300);
  // a class switch at the Combat trainer: the level stays
  const lv0 = await ev(() => window.gameEye.app.char.level);
  await toPost('trainer', 'combat');
  await ev(() => window.gameEye.app.act('use')); await page.waitForSelector('.fw-trainwin');
  await tap('.fw-trainwin [data-cls=warrior]'); await wait(300);
  await shot('trainer-combat');
  await tap('[data-do=become]'); await page.waitForSelector('.gdlg'); await wait(300);
  await tap('.gdlg button.gdlg-ok, .gdlg [data-ok], .gdlg button:last-child');
  await wait(1200);
  const now = await ev(() => ({ cls: window.gameEye.app.char.fw.cls, level: window.gameEye.app.char.level }));
  check('became a warrior and kept the level', now.cls === 'warrior' && now.level === lv0, JSON.stringify(now));
  await closeAll(); await wait(1500);
  await shot('warrior-in-town');

  // ---------------------------------------------------------------- the bounty board, the smith, the inn
  await toPost('board');
  await ev(() => window.gameEye.app.act('use')); await page.waitForSelector('.fw-boardwin');
  for (let k = 0; k < 3; k++) { if (await page.locator('[data-take]').count()) await tap('[data-take]'); }
  await shot('board');
  check('three jobs on the board, all taken', await page.locator('.fw-job').count() === 3 && await page.locator('[data-take]').count() === 0);
  await closeAll(); await wait(800);
  check('the bounty tracker on the HUD', await page.locator('.fw-track:not([hidden]) p').count() === 3);
  await shot('tracker');
  // the jobs done (the rules' own steps are tested in f1.test.mjs): hand all three in at the board
  const gold0 = await ev(() => { const A = window.gameEye.app, B = A.char.fw.boards.town0; for (const k of Object.keys(B.taken)) { B.taken[k].done = true; B.taken[k].n = 99; } A.town.refreshMap(); return A.char.gold || 0; });
  await ev(() => window.gameEye.app.act('use')); await page.waitForSelector('.fw-boardwin');
  for (let k = 0; k < 3; k++) { if (await page.locator('[data-hand]').count()) await tap('[data-hand]'); await wait(300); }
  await shot('board-paid');
  const paid = await ev(() => ({ gold: window.gameEye.app.char.gold || 0, round: window.gameEye.app.char.fw.boards.town0.round, bounties: window.gameEye.app.profile.stats.bounties }));
  check('three bounties handed in: paid, and the next round is up', paid.gold > gold0 && paid.round === 1 && paid.bounties === 3, JSON.stringify(paid));
  await closeAll(); await wait(300);
  await ev(() => { const c = window.gameEye.app.char; c.bag = c.bag || []; });
  await toPost('smith'); await ev(() => window.gameEye.app.act('use')); await page.waitForSelector('.fw-smithwin'); await shot('smith'); await closeAll();
  await toPost('inn'); await ev(() => window.gameEye.app.act('use')); await page.waitForSelector('.fw-innwin'); await tap('[data-rest]'); await shot('inn'); await closeAll();

  // ---------------------------------------------------------------- waystones and the map
  const st = await ev(() => { const T = window.gameEye.app.town; const s = T.stones.find(o => o.town && o.town !== 'town0'); return s; });
  await standAt(st.x + 6, st.z + 6, st.x, st.z); await wait(2500);
  await standAt(st.x + 1.5, st.z + 1.5, st.x, st.z); await wait(1500);
  check('a waystone lights at a touch', await ev(id => window.gameEye.app.char.fw.lit.includes(id), st.id));
  await standAt(st.x + 5, st.z + 5, st.x, st.z); await wait(800);
  await shot('waystone-lit');
  await ev(() => window.gameEye.app.act('map')); await wait(2500);
  await shot('map');
  check('the map shows the towns, waystones and the dragon', await ev(() => ['fw-towns', 'fw-waystones', 'fw-dragon', 'fw-bounties'].every(id => window.gameEye.app.world.view.maps.layers.has(id))));
  await ev(() => window.gameEye.app.act('map')); await wait(500);
  await standAt(st.x + 2, st.z + 2, st.x, st.z); await wait(300);
  await ev(() => window.gameEye.app.act('use')); await page.waitForSelector('.fw-waywin');
  await shot('waystone-window');
  const goId = await ev(() => document.querySelector('[data-go]')?.dataset.go);
  if (goId) await tap(`[data-go="${goId}"]`);
  await wait(2500);
  const homeStone = await ev(() => window.gameEye.app.town.stones.find(s => s.town === 'town0'));
  const h = await ev(() => ({ x: window.gameEye.app.play.hero.x, z: window.gameEye.app.play.hero.z }));
  check('travel to Hearthstead\'s stone', Math.hypot(h.x - homeStone.x, h.z - homeStone.z) < 8, `${Math.round(Math.hypot(h.x - homeStone.x, h.z - homeStone.z))} m`);

  // ---------------------------------------------------------------- the dragon → Dragonslayer → Dragon Knight open
  const roost = TS.roost;
  await standAt(roost.x + 28, roost.z + 28, roost.x, roost.z); await wait(5000);
  const drag = await ev(() => { const P = window.gameEye.app.play; return [...P.world.units.values()].find(u => u.fwSpecial === 'dragon')?.id || null; });
  check('the young dragon is at its roost', !!drag);
  await shot('dragon');
  if (drag) {
    await ev(id => { const P = window.gameEye.app.play, u = P.world.units.get(id); u.hp = 1; P.hero.hp = P.hero.maxHp; P.hero.safeUntil = P.world.t + 60; P.teleport(u.x + 3, u.z + 3); }, drag);
    for (let k = 0; k < 30 && await ev(id => window.gameEye.app.play.world.units.has(id), drag); k++) { await ev(() => { window.gameEye.app.play.act('attack', 'down'); }); await wait(60); await ev(() => window.gameEye.app.play.act('attack', 'up')); await wait(250); }
    await wait(600);
    await shot('dragonslayer');
  }
  check('Dragonslayer earned and Dragon Knight open', await ev(() => !!window.gameEye.app.profile.earned.first_dragon));
  await ev(() => window.gameEye.app.act('achievements')); await page.waitForSelector('.fw-achwin'); await wait(300);
  await shot('achievements');
  check('the achievements list', await page.locator('.fw-achlist li').count() >= 15 && await page.locator('.fw-achlist li.fw-got').count() >= 2);
  await closeAll();

  // ---------------------------------------------------------------- monsters in tall grass
  const pack = await ev(() => {
    const A = window.gameEye.app, P = A.play, D = A.D;
    for (let r = 400; r < 900; r += 60) for (let a = 0; a < 6.28; a += 0.5) { const x = P.start[0] + Math.cos(a) * r, z = P.start[1] + Math.sin(a) * r; if (!A.town.towns.some(t => Math.hypot(t.x - x, t.z - z) < 200)) return [x, z]; }
    return null;
  });
  await standAt(pack[0], pack[1], pack[0] + 10, pack[1]); await wait(4000);
  const mon = await ev(() => { const P = window.gameEye.app.play; const u = [...P.world.units.values()].filter(u => u.kind === 'monster' && u.alive).sort((a, b) => Math.hypot(a.x - P.hero.x, a.z - P.hero.z) - Math.hypot(b.x - P.hero.x, b.z - P.hero.z))[0]; return u ? [u.x, u.z] : null; });
  if (mon) {
    // the sim held still (the picture only): the hero 8 m off to one side, the monster left of the middle
    await ev(() => { window.gameEye.app.play.S.started = false; });
    await standAt(mon[0] + 8, mon[1], mon[0] - 2, mon[1] - 4); await wait(1500);
    await ev(() => { const c = window.gameEye.app.world.view.detail.cover; c._set = c.setPushes; c.setPushes = () => c._set([]); });
    await wait(400); await shot('grass-before');
    await ev(() => { const c = window.gameEye.app.world.view.detail.cover; c.setPushes = c._set; });
    await wait(400); await shot('grass-after');
    numbers.grassPushes = await ev(() => window.gameEye.app.world.view.detail.cover.uniforms.uGcPushes.value.filter(v => v.w > 0).length);
    check('the grass parts round the monsters near you', numbers.grassPushes > 0, `${numbers.grassPushes} bodies`);
    await ev(() => { window.gameEye.app.play.S.started = true; });
  }

  // ---------------------------------------------------------------- frame times in town
  await toPost('board');
  if (phone) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
  const ft = await ev(async () => { const t = []; let last = performance.now(); for (let k = 0; k < 240; k++) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); t.push(n - last); last = n; } t.sort((a, b) => a - b); return { median: +t[120].toFixed(1), p95: +t[228].toFixed(1), worst: +t[239].toFixed(1) }; });
  numbers.townFrameMs = ft;
  log('frame in town', JSON.stringify(ft));
  check('no sideways scroll', !(await sideways()));
} catch (e) { check('ran to the end', false, e.message); }
check('0 console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
writeFileSync(`${out}/look-${tag}.json`, JSON.stringify({ results, numbers, errors }, null, 1));
log(`${results.filter(r => r.ok).length}/${results.length} passed`);
await browser.close();
process.exit(results.every(r => r.ok) ? 0 : 1);
