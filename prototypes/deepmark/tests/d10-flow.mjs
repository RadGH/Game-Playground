// Deepmark round D10 in a browser — act 2's second half: Greymere Shore's road east (shut until the abbey is cleared, then
// open) onto the Saltreach (its air, the salt-wardens' camp, the named wrecker, the Duskwater crossed on foot over the long
// timber bridge — House Kit long-trestle, walked since this round), down into the Wreckers' Caves (Captain Vell at 19), on
// to the Duskmouth (the bell-ringer, the cathedral's stair) and down to Morrowmaw: three phases with their words, his fall,
// the loot, the climb out; Marshal Hesketh takes the news. Fails on any console error. Pictures in shots/d10/, numbers in
// shots/d10/flow-<dev>.json.
//   node prototypes/deepmark/tests/d10-flow.mjs [--desktop|--phone] [--only road|zones|bridge|down|wyrm|marshal]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const devs = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const want = part => !only || only === part;
const OUT = fileURLToPath(new URL('../shots/d10/', import.meta.url)); mkdirSync(OUT, { recursive: true });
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
  const playIn = kind => page.waitForFunction(k => window.gameEye?.state().mode === 'play' && window.deepmark.play?.S.kind === k && window.deepmark.play?.started(), kind, { timeout: 300000 });
  const safe = () => page.evaluate(() => { const h = window.deepmark.play.hero; h.safeUntil = 1e9; h.hp = h.maxHp; for (const u of window.deepmark.play.world.units.values()) if (u.kind === 'monster') u.aggroRange = 0; });
  const tp = (x, z) => page.evaluate(([x, z]) => { const P = window.deepmark.play; const s = P.walk.standAt(x, z); P.hero.x = s.x; P.hero.z = s.z; }, [x, z]);
  const spot = id => page.evaluate(id => { const sp = window.deepmark.play.place.spots.find(s => s.id === id); return sp && { x: sp.x, z: sp.z, name: sp.name }; }, id);
  const useSpot = id => page.evaluate(id => { const P = window.deepmark.play; const sp = P.place.spots.find(s => s.id === id); const s = P.walk.standAt(sp.x, sp.z); P.hero.x = s.x; P.hero.z = s.z; P.input.pickup = true; }, id);
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.uk-toast, .uk-toasts > *')].map(t => t.textContent).join(' | '));
  const frames = ms => page.evaluate(ms => new Promise(done => { let last = performance.now(), worst = 0; const t0 = last; const f = () => { const n = performance.now(); worst = Math.max(worst, n - last); last = n; if (n - t0 > ms) done(Math.round(worst)); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), ms);
  const closeWins = () => page.evaluate(() => window.deepmark.windows.closeAll());

  if (want('road')) {
    await page.goto(`${BASE}?go=greymere&cls=warrior&town=7&lvl=16&open=1`);
    await play(); await safe();
    const e = await spot('east');
    check(r, /Saltreach/.test(e?.name || ''), `Greymere Shore: a road east (${e?.name})`);
    await page.evaluate(() => { delete window.deepmark.play.char.dm.trip.cleared.greymere; });
    await tp(e.x, e.z + 2); await page.waitForTimeout(900); await shot('01-shore-road-east');
    await useSpot('east'); await page.waitForTimeout(1200);
    const shut = await toasts();
    check(r, /Abbot Severin/.test(shut) && (await page.evaluate(() => window.deepmark.play.place.zoneId)) === 'greymere', `shut while the abbot lives ("${shut.slice(0, 90)}")`);
    await page.evaluate(() => { window.deepmark.play.char.dm.trip.cleared.greymere = true; });
    await useSpot('east');
    await page.waitForFunction(() => window.deepmark.play?.place?.zoneId === 'saltreach' && window.deepmark.play.started(), null, { timeout: 300000 });
    const t = await page.evaluate(() => { const P = window.deepmark.play; return { name: P.S.name, at: [Math.round(P.hero.x), Math.round(P.hero.z)] }; });
    check(r, t.name === 'The Saltreach' && t.at[0] < 20, `walked onto ${t.name} at its west end (${t.at})`);
    r.numbers.saltreach = { worstFrameMs: await frames(2500) };
    await shot('02-saltreach-west');
  }

  if (want('zones')) {
    for (const [z, lv, ent, giver] of [['saltreach', 16, 'cave', 'Corra Pike'], ['duskmouth', 18, 'keep', 'Ansel Brigg']]) {
      await page.goto(`${BASE}?go=${z}&cls=ranger&town=7&lvl=${lv}&open=1`);
      await play(); await safe();
      const s = await page.evaluate(() => { const P = window.deepmark.play, F = P.place.plan, n = P.place.npcs[0]; return { name: P.S.name, ponds: F.ponds.length, fog: '#' + window.deepmark.view.scene.fog.color.getHexString(), giver: n?.name, mark: window.deepmark.questMark(n), named: [...P.world.units.values()].filter(u => u.dmNamed).map(u => u.name), road: F.drives[0].surface, at: n && [n.x, n.z] }; });
      check(r, s.ponds >= 3 && s.named.length === 1 && s.giver === giver && s.mark === '!', `${s.name}: ${s.ponds} pools, air ${s.fog}, ${s.giver} has a quest (${s.mark}), the named one: ${s.named.join(', ')}, a ${s.road} road`);
      r.numbers[z] = { worstFrameMs: await frames(2500) };
      await tp(s.at[0], s.at[1] + 2.4); await page.waitForTimeout(1000); await shot(`03-${z}-camp`);
      await page.evaluate(() => window.deepmark.talk(window.deepmark.play.place.npcs[0]));
      await page.waitForSelector('.dm-talkwin');
      for (let i = 0; i < 8; i++) { const b = await page.$('.dm-talkwin [data-rep="skip"], .dm-talkwin [data-rep="next"]'); if (!b) break; await b.click(); await page.waitForTimeout(150); }
      await shot(`04-${z}-talk`);
      await page.click('.dm-talkwin [data-rep="0"]'); await page.waitForTimeout(400);
      const q = await page.evaluate(() => Object.entries(window.deepmark.play.char.dm.trip.quests || {}).filter(([, v]) => v.state === 'active').map(([k]) => k));
      check(r, q.length >= 1, `${giver}'s quest taken (${q.join(', ')})`);
      await closeWins();
      await page.evaluate(() => { const P = window.deepmark.play, F = P.place.plan, p = F.ponds[0]; const s = P.walk.standAt(p.c[0], p.c[1] + Math.sign(F.roadZ(p.c[0]) - p.c[1]) * (p.r + 4)); P.hero.x = s.x; P.hero.z = s.z; });
      await page.waitForTimeout(1300); await shot(`05-${z}-pool`);
      const e = await spot(ent);
      check(r, !!e, `${z}: the way down (${e?.name})`);
      await tp(e.x, e.z + 2); await page.waitForTimeout(1100); await shot(`06-${z}-way-down`);
    }
  }

  if (want('bridge')) {
    // the Duskwater under the long timber bridge: walked end to end both ways the way a player clicks across (moveTo), measured
    // along the deck from its west end
    await page.goto(`${BASE}?go=saltreach&cls=warrior&town=7&lvl=17&open=1`);
    await play(); await safe();
    const b = await page.evaluate(() => { const d = window.deepmark.play.place.plan.layout.bridges[0].deck; return { a: d[0], c: d.at(-1) }; });
    const L = Math.hypot(b.c[0] - b.a[0], b.c[2] - b.a[2]), ux = (b.c[0] - b.a[0]) / L, uz = (b.c[2] - b.a[2]) / L;
    const P = s => [b.a[0] + ux * s, b.a[2] + uz * s];
    const along = () => page.evaluate(([ax, az, ux, uz]) => { const h = window.deepmark.play.hero; return (h.x - ax) * ux + (h.z - az) * uz; }, [b.a[0], b.a[2], ux, uz]);
    await tp(...P(-3)); await page.waitForTimeout(500);
    for (const [to, what] of [[L + 3, 'east'], [-3, 'west']]) {
      await page.evaluate(([x, z]) => { const Pl = window.deepmark.play; Pl.input.moveTo = { x, z }; Pl.input.followTarget = null; }, P(to));
      if (what === 'east') { await page.waitForTimeout(2200); await shot('07-long-bridge'); }
      await page.waitForFunction(([ax, az, ux, uz, goal, e]) => { const h = window.deepmark.play.hero, s = (h.x - ax) * ux + (h.z - az) * uz; return e ? s > goal : s < goal; }, [b.a[0], b.a[2], ux, uz, what === 'east' ? L + 1.5 : -1.5, what === 'east'], { timeout: 20000 }).catch(() => {});
      const s = await along();
      check(r, what === 'east' ? s > L + 1.5 : s < -1.5, `over the long bridge ${what}: ${s.toFixed(1)} m along a ${L.toFixed(1)} m deck`);
    }
  }

  if (want('down')) {
    await page.goto(`${BASE}?go=saltreach&cls=cleric&town=7&lvl=18&open=1`);
    await play(); await safe();
    await useSpot('cave');
    await playIn('dungeon');
    const d = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); return { tpl: P.place.template, name: P.S.name, boss: b?.name, lvl: b?.level, fog: '#' + window.deepmark.view.scene.fog.color.getHexString() }; });
    check(r, d.tpl === 'saltcaves' && d.boss === 'Captain Mordaunt Vell' && d.lvl === 19, `down in ${d.name}: ${d.boss} (level ${d.lvl}), its own air ${d.fog}`);
    r.numbers['saltreach-dungeon'] = { worstFrameMs: await frames(2500) };
    await shot('08-saltcaves');
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); P.hero.safeUntil = 1e9; const s = P.walk.standAt(b.x + 5, b.z + 2); P.hero.x = s.x; P.hero.z = s.z; });
    await page.waitForTimeout(1500); await shot('09-captain-vell');
  }

  if (want('wyrm')) {
    await page.goto(`${BASE}?go=duskmouth&cls=warrior&town=7&lvl=20&open=1`);
    await play(); await safe();
    await page.evaluate(() => { const c = window.deepmark.play.char, Q = c.dm.trip.quests ||= {}; for (const id of ['dusk-beast', 'lost-ringer']) Q[id] = { state: 'rewarded' }; Q['duskwater-wyrm'] = { state: 'active' }; });
    await useSpot('keep');
    await playIn('dungeon');
    const d = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); return { tpl: P.place.template, name: P.S.name, boss: b?.name, lvl: b?.level }; });
    check(r, d.tpl === 'wyrmdeep' && d.boss === 'Morrowmaw the Duskwater Wyrm' && d.lvl === 22, `down in ${d.name}: ${d.boss} (level ${d.lvl})`);
    r.numbers['duskmouth-dungeon'] = { worstFrameMs: await frames(2500) };
    const bn = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); for (const u of P.world.units.values()) if (u.kind === 'monster' && u !== b) u.hp = 0; const s = P.walk.standAt(b.x + 6, b.z + 2); P.hero.x = s.x; P.hero.z = s.z; P.hero.safeUntil = 1e9; return b.name; });
    await page.waitForFunction(() => !document.querySelector('.dm-bossbar').hidden, null, { timeout: 15000 }).catch(() => {});
    check(r, await page.evaluate(() => !document.querySelector('.dm-bossbar').hidden), `${bn}: the boss bar comes up`);
    // a marked blow: wait for a tell on the ground (the windup carries its shape)
    await page.waitForFunction(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); P.hero.hp = P.hero.maxHp; return !!b?.windup?.tg; }, null, { timeout: 20000 }).catch(() => {});
    const tell = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); return b?.windup?.sp ? { name: b.windup.sp.name, shape: b.windup.tg.shape } : null; });
    await page.waitForTimeout(450);
    check(r, !!tell, `a marked blow: ${tell?.name} (${tell?.shape})`);
    await shot('10-wyrm');
    for (const [k, share, n] of [['11-wyrm-phase-2', 0.6, 2], ['12-wyrm-phase-3', 0.3, 3]]) {
      await page.evaluate(s => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.hp = Math.round(b.maxHp * s); P.hero.hp = P.hero.maxHp; }, share);
      await page.waitForTimeout(2600);
      const p = await page.evaluate(() => document.querySelector('.dm-bossbar span')?.textContent || '');
      check(r, new RegExp('phase ' + n).test(p), `down to ${share * 100} %: ${p}`); await shot(k);
    }
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.hp = 1; P.input.followTarget = b.id; });
    await page.waitForFunction(() => window.deepmark.play.S.cleared, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const end = await page.evaluate(() => ({ cleared: window.deepmark.play.S.cleared, drops: window.gameEye.state().play.drops, quest: window.deepmark.play.char.dm.trip.quests['duskwater-wyrm']?.state }));
    check(r, end.cleared && end.drops >= 4 && end.quest === 'done', `he falls: the cathedral cleared, ${end.drops} drops, the quest ready to hand in (${end.quest})`);
    await shot('13-wyrm-loot');
    await page.evaluate(() => window.deepmark.toTown('cleared'));
    await playIn('fields');
    await page.waitForTimeout(800);
    const says = await toasts();
    check(r, (await page.evaluate(() => window.deepmark.play.place.zoneId)) === 'duskmouth' && /bell/.test(says), `climbed out on the Duskmouth ("${says.slice(0, 80)}")`);
    await shot('14-duskmouth-after');
  }

  if (want('marshal')) {
    await page.goto(`${BASE}?go=stonecross&cls=mage&town=7&lvl=21&open=1`);
    await play();
    await page.evaluate(() => { const c = window.deepmark.play.char, Q = c.dm.trip.quests ||= {}; for (const id of ['sunken-bells', 'fen-terror', 'fen-lost', 'mire-beast', 'mire-lantern', 'shore-beast', 'drowned-abbot', 'wreckers-caves', 'salt-terror', 'salt-ledger', 'dusk-beast', 'lost-ringer']) Q[id] = { state: 'rewarded' }; Q['duskwater-wyrm'] = { state: 'done' }; c.dm.trip.cleared.duskmouth = true; });
    const m = await page.evaluate(() => { const n = window.deepmark.play.place.npcs.find(n => n.id === 'marshal'); return { mark: window.deepmark.questMark(n), x: n.x, z: n.z }; });
    check(r, m.mark === '?', `Marshal Hesketh waits for the news (${m.mark})`);
    await tp(m.x, m.z + 2.2); await page.waitForTimeout(600);
    await page.evaluate(() => window.deepmark.talk(window.deepmark.play.place.npcs.find(n => n.id === 'marshal')));
    await page.waitForSelector('.dm-talkwin');
    for (let i = 0; i < 8; i++) { const b = await page.$('.dm-talkwin [data-rep="skip"], .dm-talkwin [data-rep="next"]'); if (!b) break; await b.click(); await page.waitForTimeout(150); }
    const said = await page.evaluate(() => document.querySelector('.dm-talkwin')?.textContent || '');
    check(r, /Morrowmaw/.test(said), 'he hears it: the wyrm is dead');
    await shot('15-marshal-news');
    await page.click('.dm-talkwin [data-rep="0"]'); await page.waitForTimeout(700);
    check(r, await page.evaluate(() => !!document.querySelector('.uk-win')), 'the rewards to choose from');
    await shot('16-act-rewards');
  }

  r.errors = errors;
  check(r, errors.length === 0, `no console errors (${errors.slice(0, 3).join(' | ')})`);
  writeFileSync(`${OUT}flow-${dev}.json`, JSON.stringify(r, null, 1));
  await browser.close();
}
process.exit(bad ? 1 : 0);
