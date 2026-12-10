// Deepmark round D9 in a browser — act 2's leg: from the Broken Keep (its road east shut until Lord Hadric falls, then open)
// into Stonecross (the town's waystone found, the marshal's "!", his quest taken, Garet's trade window, Brother Edwy, the
// world map's two acts and the travel screen), out onto the Duskwater's three zones (their own air, the pools, the camps'
// givers, the named elite) and down into each zone's dungeon (its template, its boss at its level), the Drowned Abbot's
// two phases and his loot, the climb out with the shore's words. Fails on any console error. Pictures in shots/d9/,
// numbers in shots/d9/flow-<dev>.json.
//   node prototypes/deepmark/tests/d9-flow.mjs [--desktop|--phone] [--only road|town|zones|down|abbot]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const devs = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const want = part => !only || only === part;
const OUT = fileURLToPath(new URL('../shots/d9/', import.meta.url)); mkdirSync(OUT, { recursive: true });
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
    // the act-1 leg: the Broken Keep's road east, shut until the keep is cleared
    await page.goto(`${BASE}?go=broken-keep&cls=warrior&town=7&lvl=10&open=1`);
    await play(); await safe();
    const e = await spot('east');
    check(r, e?.name === 'The road east to Stonecross', `the Broken Keep: a road east (${e?.name})`);
    await tp(e.x, e.z + 2); await page.waitForTimeout(900); await shot('01-keep-road-east');
    await useSpot('east'); await page.waitForTimeout(1200);
    const shut = await toasts();
    check(r, /Lord Hadric/.test(shut) && (await page.evaluate(() => window.deepmark.play.S.kind)) === 'fields', `shut while Lord Hadric lives ("${shut.slice(0, 90)}")`);
    await page.evaluate(() => { window.deepmark.play.char.dm.trip.cleared['broken-keep'] = true; });
    await useSpot('east');
    await playIn('town');
    const t = await page.evaluate(() => { const P = window.deepmark.play; return { name: P.S.name, town: P.place.townId, people: P.place.npcs.map(n => n.name), ways: P.char.dm.trip.waystones, at: [Math.round(P.hero.x), Math.round(P.hero.z)], home: window.deepmark.homeName() }; });
    check(r, t.name === 'Stonecross' && t.town === 'stonecross' && t.at[0] < -40, `walked into ${t.name} at its west end (${t.at})`);
    check(r, t.ways.includes('stonecross'), `its waystone is found on the way in (${t.ways.join(', ')})`);
    check(r, t.people.length === 3 && t.home === 'Stonecross', `${t.people.join(', ')}; "Return to" names ${t.home}`);
    r.numbers.stonecross = { worstFrameMs: await frames(2500) };
    await shot('02-stonecross-west');
  }

  if (want('town')) {
    await page.goto(`${BASE}?go=stonecross&cls=mage&town=7&lvl=11&open=1`);
    await play();
    const m = await page.evaluate(() => { const P = window.deepmark.play, n = P.place.npcs.find(n => n.id === 'marshal'); return { mark: window.deepmark.questMark(n), x: n.x, z: n.z }; });
    check(r, m.mark === '!', `Marshal Hesketh has work (${m.mark})`);
    await tp(m.x, m.z + 2.2); await page.waitForTimeout(800); await shot('03-marshal');
    await page.evaluate(() => window.deepmark.talk(window.deepmark.play.place.npcs.find(n => n.id === 'marshal')));
    await page.waitForSelector('.dm-talkwin');
    for (let i = 0; i < 8; i++) {
      const b = await page.$('.dm-talkwin [data-rep="skip"], .dm-talkwin [data-rep="next"]');
      if (!b) break; await b.click(); await page.waitForTimeout(150);
    }
    await shot('04-marshal-talk');
    await page.click('.dm-talkwin [data-rep="0"]'); await page.waitForTimeout(400);
    const st = await page.evaluate(() => window.deepmark.play.char.dm.trip.quests['sunken-bells']?.state);
    check(r, st === 'active', `the sunken bells, taken (${st})`);
    await closeWins();
    await page.evaluate(() => { window.deepmark.talk(window.deepmark.play.place.npcs.find(n => n.id === 'sc-smith')); });
    await page.waitForSelector('.dm-talkwin');
    for (let i = 0; i < 6; i++) { const b = await page.$('.dm-talkwin [data-rep="skip"], .dm-talkwin [data-rep="next"]'); if (!b) break; await b.click(); await page.waitForTimeout(150); }
    await page.click('.dm-talkwin [data-rep="0"]');
    await page.waitForSelector('.dm-tradewin');
    const title = await page.evaluate(() => [...document.querySelectorAll('.uk-win')].map(w => w.getAttribute('aria-label') || '').join(' | '));
    check(r, /Garet/.test(title), `Garet's trade window (${title})`);
    await shot('05-garet-trade'); await closeWins();
    // the world map: two acts, the travel screen offers Millbridge
    await page.evaluate(() => window.deepmark.map({ travel: true })); await page.waitForTimeout(700);
    const mp = await page.evaluate(() => ({ tabs: [...document.querySelectorAll('.dm-map-acts [data-act-tab]')].map(b => b.textContent), go: [...document.querySelectorAll('.dm-mapwin [data-travel]')].map(b => b.dataset.travel), here: document.querySelector('.dm-here h3')?.textContent }));
    check(r, mp.tabs.length === 2 && mp.here === 'Stonecross', `the map: ${mp.tabs.join(' / ')}, here: ${mp.here}`);
    await shot('06-map-act2');
    await page.click('.dm-map-acts [data-act-tab="act1"]'); await page.waitForTimeout(400);
    const go1 = await page.evaluate(() => [...document.querySelectorAll('.dm-mapwin [data-travel]')].map(b => b.dataset.travel));
    check(r, go1.includes('millbridge'), `travel back to Millbridge from the act-1 tab (${go1.join(', ')})`);
    await shot('07-map-act1');
    await page.click('.dm-mapwin [data-travel="millbridge"]');
    await page.waitForFunction(() => window.deepmark.play?.place?.townId === 'millbridge' && window.deepmark.play.started(), null, { timeout: 300000 });
    check(r, true, 'by waystone to Millbridge');
  }

  if (want('zones')) {
    for (const [z, lv, ent] of [['reedwater', 11, 'barrow'], ['mirewood', 13, 'cave'], ['greymere', 14, 'keep']]) {
      await page.goto(`${BASE}?go=${z}&cls=ranger&town=7&lvl=${lv}&open=1`);
      await play(); await safe();
      const s = await page.evaluate(() => { const P = window.deepmark.play, F = P.place.plan; return { name: P.S.name, ponds: F.ponds.length, fog: '#' + window.deepmark.view.scene.fog.color.getHexString(), giver: P.place.npcs[0]?.name, mark: window.deepmark.questMark(P.place.npcs[0]), named: [...P.world.units.values()].filter(u => u.dmNamed).map(u => u.name), road: F.drives[0].surface }; });
      check(r, s.ponds >= 3 && s.named.length === 1 && s.mark === '!', `${s.name}: ${s.ponds} pools, air ${s.fog}, ${s.giver} has a quest, the named one: ${s.named.join(', ')}, a ${s.road} road`);
      r.numbers[z] = { worstFrameMs: await frames(2500) };
      await page.evaluate(() => { const P = window.deepmark.play, F = P.place.plan, p = F.ponds[0]; const s = P.walk.standAt(p.c[0], p.c[1] + Math.sign(F.roadZ(p.c[0]) - p.c[1]) * (p.r + 4)); P.hero.x = s.x; P.hero.z = s.z; });
      await page.waitForTimeout(1300); await shot(`08-${z}-pool`);
      const e = await spot(ent);
      check(r, !!e, `${z}: the way down (${e?.name})`);
      await tp(e.x, e.z + 2); await page.waitForTimeout(1100); await shot(`09-${z}-way-down`);
    }
  }

  if (want('down')) {
    for (const [z, lv, ent, tpl, boss, bl] of [['reedwater', 12, 'barrow', 'sunkenchapel', 'Mother Sallow', 14], ['mirewood', 13, 'cave', 'rothollow', 'Gnarlback the Bog Troll', 15]]) {
      await page.goto(`${BASE}?go=${z}&cls=cleric&town=7&lvl=${lv}&open=1`);
      await play(); await safe();
      await useSpot(ent);
      await playIn('dungeon');
      const d = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); return { tpl: P.place.template, name: P.S.name, boss: b?.name, lvl: b?.level, fog: '#' + window.deepmark.view.scene.fog.color.getHexString() }; });
      check(r, d.tpl === tpl && d.boss === boss && d.lvl === bl, `down in ${d.name}: ${d.boss} (level ${d.lvl}), its own air ${d.fog}`);
      r.numbers[`${z}-dungeon`] = { worstFrameMs: await frames(2500) };
      await shot(`10-${tpl}`);
    }
  }

  if (want('abbot')) {
    await page.goto(`${BASE}?go=greymere&cls=warrior&town=7&lvl=15&open=1`);
    await play(); await safe();
    await page.evaluate(() => { const c = window.deepmark.play.char; c.dm.trip.quests['shore-beast'] = { state: 'rewarded' }; c.dm.trip.quests['drowned-abbot'] = { state: 'active' }; });
    await useSpot('keep');
    await playIn('dungeon');
    const d = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); return { tpl: P.place.template, name: P.S.name, boss: b?.name, lvl: b?.level }; });
    check(r, d.tpl === 'drownedabbey' && d.boss === 'Abbot Severin the Tide-Bound' && d.lvl === 16, `down in ${d.name}: ${d.boss} (level ${d.lvl})`);
    const b = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); for (const u of P.world.units.values()) if (u.kind === 'monster' && u !== b) u.hp = 0; const s = P.walk.standAt(b.x + 4, b.z + 2); P.hero.x = s.x; P.hero.z = s.z; P.hero.safeUntil = 1e9; return b.name; });
    await page.waitForFunction(() => !document.querySelector('.dm-bossbar').hidden, null, { timeout: 15000 }).catch(() => {});
    check(r, await page.evaluate(() => !document.querySelector('.dm-bossbar').hidden), `${b}: the boss bar comes up`);
    await shot('11-abbot');
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.hp = Math.round(b.maxHp * 0.45); P.hero.hp = P.hero.maxHp; });
    await page.waitForTimeout(2500);
    const p2 = await page.evaluate(() => document.querySelector('.dm-bossbar span')?.textContent || '');
    check(r, /phase 2/.test(p2), `half down: ${p2}`); await shot('12-abbot-phase-2');
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.hp = 1; P.input.followTarget = b.id; });
    await page.waitForFunction(() => window.deepmark.play.S.cleared, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const end = await page.evaluate(() => ({ cleared: window.deepmark.play.S.cleared, drops: window.gameEye.state().play.drops, quest: window.deepmark.play.char.dm.trip.quests['drowned-abbot']?.state }));
    check(r, end.cleared && end.drops >= 3 && end.quest === 'done', `he falls: the abbey cleared, ${end.drops} drops, the quest ready to hand in (${end.quest})`);
    await shot('13-abbot-loot');
    await page.evaluate(() => window.deepmark.toTown('cleared'));
    await playIn('fields');
    await page.waitForTimeout(800);
    const out = await page.evaluate(() => ({ zone: window.deepmark.play.place.zoneId }));
    const says = await toasts();
    check(r, out.zone === 'greymere' && /abbot will not keep/.test(says), `climbed out on Greymere Shore ("${says.slice(0, 80)}")`);
    await shot('14-shore-after');
  }

  r.errors = errors;
  check(r, errors.length === 0, `no console errors (${errors.slice(0, 3).join(' | ')})`);
  writeFileSync(`${OUT}flow-${dev}.json`, JSON.stringify(r, null, 1));
  await browser.close();
}
process.exit(bad ? 1 : 0);
