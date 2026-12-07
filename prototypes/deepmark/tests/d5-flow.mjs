// Deepmark round D5 in a browser: Rookwood's camp (the "!" over Hob Ashby, his quest taken in the talk window, the quest
// log on J, the world map's quest marks), the cave mouth → the Rook Caves (their own air) with Elsie Brand to free, the
// new zones (Bleakmoor, Cragpass, the Broken Keep: a waystone, a camp, packs), the keep's cellar door → the keep below
// and Lord Hadric's fight (the boss bar, three phases, the adds, his guaranteed piece), a later-slot piece worn and shown
// on the hero. Fails on any console error. Pictures in shots/d5/, numbers in shots/d5/flow-<dev>.json.
//   node prototypes/deepmark/tests/d5-flow.mjs [--desktop|--phone] [--only camp|caves|zones|boss|gear]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const devs = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const want = part => !only || only === part;
const OUT = fileURLToPath(new URL('../shots/d5/', import.meta.url)); mkdirSync(OUT, { recursive: true });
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
  const kind = k => page.waitForFunction(k => window.gameEye.state().play?.kind === k, k, { timeout: 120000 });
  const safe = () => page.evaluate(() => { const h = window.deepmark.play.hero; h.safeUntil = 1e9; h.hp = h.maxHp; for (const u of window.deepmark.play.world.units.values()) if (u.kind === 'monster') u.aggroRange = 0; });
  const tp = (x, z) => page.evaluate(([x, z]) => { const P = window.deepmark.play; const s = P.walk.standAt(x, z); P.hero.x = s.x; P.hero.z = s.z; }, [x, z]);
  const spot = id => page.evaluate(id => { const sp = window.deepmark.play.place.spots.find(s => s.id === id); return sp && [sp.x, sp.z]; }, id);
  const useSpot = id => page.evaluate(id => { const P = window.deepmark.play; const sp = P.place.spots.find(s => s.id === id); const s = P.walk.standAt(sp.x, sp.z); P.hero.x = s.x; P.hero.z = s.z; P.input.pickup = true; }, id);   // (E at the spot)
  const frames = ms => page.evaluate(ms => new Promise(done => { let last = performance.now(), worst = 0; const t0 = last; const f = () => { const n = performance.now(); worst = Math.max(worst, n - last); last = n; if (n - t0 > ms) done(Math.round(worst)); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), ms);
  const reply = async text => { await page.waitForFunction(() => document.querySelector('.uk-win.dm-talkwin [data-rep]'), null, { timeout: 10000 }); for (let i = 0; i < 12; i++) { const b = await page.$(`.uk-win.dm-talkwin [data-rep]:text("${text}")`); if (b) { await b.click(); return true; } const n = await page.$('.uk-win.dm-talkwin [data-rep=skip], .uk-win.dm-talkwin [data-rep=next]'); if (n) await n.click(); await page.waitForTimeout(250); } return false; };

  if (want('camp')) {
    await page.goto(`${BASE}?go=rookwood&cls=ranger&town=7&lvl=4&open=1`);
    await play(); await safe();
    const npc = await page.evaluate(() => { const n = window.deepmark.play.place.npcs[0]; return n && { id: n.id, name: n.name, x: n.x, z: n.z, mark: window.deepmark.questMark(n) }; });
    check(r, npc?.id === 'woodcutter' && npc.mark === '!', `Hob Ashby at the woodcutters' camp with a quest to take (${npc?.mark})`);
    await tp(npc.x + 2.5, npc.z + 2.5); await page.waitForTimeout(900); await shot('01-camp');
    await page.evaluate(() => window.deepmark.talk(window.deepmark.play.place.npcs[0]));
    await page.waitForSelector('.uk-win.dm-talkwin');
    await page.waitForTimeout(400); await shot('02-camp-talk');
    check(r, await reply('I will hunt it down.'), 'took "The beast of Rookwood" in the talk window');
    await page.waitForTimeout(300); await page.evaluate(() => window.deepmark.windows.closeAll());
    const st = await page.evaluate(() => window.deepmark.play.char.dm.trip.quests['rook-beast']?.state);
    check(r, st === 'active', `the quest is under way (${st})`);
    await page.keyboard.press('KeyJ');
    await page.waitForSelector('.uk-win.dm-questwin', { timeout: 10000 });
    await page.waitForTimeout(300); await shot('03-quest-log');
    const rows = await page.$$eval('.dm-questwin [data-ql]', b => b.map(x => x.textContent));
    check(r, rows.some(t => /beast of Rookwood/.test(t)), `the quest log lists it (${rows.length} rows)`);
    await page.click('.dm-questwin [data-qlmap]');
    await page.waitForSelector('.uk-win.dm-mapwin', { timeout: 10000 }); await page.waitForTimeout(300);
    const marks = await page.$$eval('.dm-mapwin .dm-map-quests li', l => l.map(x => x.textContent));
    check(r, marks.some(t => /leads here/.test(t)), `the world map marks where the quest leads (${marks.join(' / ')})`);
    await shot('04-map-quests');
    await page.evaluate(() => window.deepmark.windows.closeAll());
    // the named beast falls → the quest is done, "?" over Hob
    await page.evaluate(() => { const P = window.deepmark.play; const u = [...P.world.units.values()].find(u => u.dmNamed); u.hp = 1; const s = P.walk.standAt(u.x + 1.5, u.z); P.hero.x = s.x; P.hero.z = s.z; P.input.followTarget = u.id; });
    await page.waitForFunction(() => window.deepmark.play.char.dm.trip.slain?.rookwood, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(600);
    const m2 = await page.evaluate(() => window.deepmark.questMark(window.deepmark.play.place.npcs[0]));
    check(r, m2 === '?', `the named beast slain: "?" over Hob Ashby (${m2})`);
  }

  if (want('caves')) {
    // Elsie's quest taken (the beast already handed in): the cave mouth → the caves, Elsie freed
    await page.goto(`${BASE}?go=rookwood&cls=mage&town=7&lvl=6&open=1&at=waystone`);
    await play(); await safe();
    await page.evaluate(() => { const t = window.deepmark.play.char.dm.trip; t.quests['rook-beast'] = { state: 'rewarded' }; t.quests['lost-forager'] = { state: 'active' }; });
    const c = await spot('cave');
    check(r, !!c, 'Rookwood has a cave mouth');
    await tp(c[0], c[1]); await page.waitForTimeout(900); await shot('05-cave-mouth');
    await useSpot('cave');
    await kind('dungeon'); await play(); await safe();
    const d = await page.evaluate(() => ({ name: window.deepmark.play.S.name, tpl: window.deepmark.play.S.template, captive: window.deepmark.play.place.npcs.find(n => n.captive) }));
    check(r, d.tpl === 'rootcaves', `down into the Rook Caves (${d.name})`);
    check(r, !!d.captive, 'Elsie Brand waits in the caves');
    await tp(d.captive.x + 1.5, d.captive.z + 1); await page.waitForTimeout(900); await shot('06-captive');
    await page.evaluate(() => { window.deepmark.play.input.pickup = true; });
    await page.waitForFunction(() => window.deepmark.play.char.dm.trip.freed?.forager, null, { timeout: 10000 }).catch(() => {});
    const qs = await page.evaluate(() => window.deepmark.play.char.dm.trip.quests['lost-forager']?.state);
    check(r, qs === 'done', `Elsie freed, the quest done (${qs})`);
  }

  if (want('zones')) {
    for (const [z, lv] of [['bleakmoor', 6], ['cragpass', 8], ['broken-keep', 9]]) {
      await page.goto(`${BASE}?go=${z}&cls=warrior&town=7&lvl=${lv}&open=1`);
      await play(); await safe();
      const s = await page.evaluate(() => { const P = window.deepmark.play; return { name: P.S.name, spots: P.place.spots.map(x => x.id), npcs: P.place.npcs.map(n => n.name), monsters: [...P.world.units.values()].filter(u => u.kind === 'monster').length, named: [...P.world.units.values()].filter(u => u.dmNamed).length }; });
      check(r, s.spots.includes('waystone') && s.monsters > 6 && s.named === 1, `${s.name}: a waystone, ${s.monsters} monsters, one named elite, ${s.npcs.join(', ') || 'no camp'}`);
      r.numbers[z] = { worstFrameMs: await frames(2500) };
      await shot(`07-${z}`);
    }
    const k = await spot('keep');
    check(r, !!k, 'the Broken Keep: a cellar door in the ruined keep\'s bailey');
    await tp(k[0], k[1]); await page.waitForTimeout(900); await shot('08-keep-door');
  }

  if (want('boss')) {
    await page.goto(`${BASE}?go=1&zone=broken-keep&cls=warrior&lvl=10&seed=3`);
    await play();
    const b = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); const s = P.walk.standAt(b.x + 4, b.z + 2); P.hero.x = s.x; P.hero.z = s.z; P.hero.safeUntil = 1e9; return { name: b.name, max: b.maxHp }; });
    await page.waitForFunction(() => !document.querySelector('.dm-bossbar').hidden, null, { timeout: 15000 }).catch(() => {});
    check(r, await page.evaluate(() => !document.querySelector('.dm-bossbar').hidden), `${b.name}: the boss bar comes up when he sees you`);
    await shot('09-boss-1');
    const phase = async share => { await page.evaluate(s => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.hp = Math.round(b.maxHp * s); P.hero.hp = P.hero.maxHp; }, share); await page.waitForTimeout(2500); return page.evaluate(() => document.querySelector('.dm-bossbar span')?.textContent || ''); };
    const p2 = await phase(0.6); check(r, /phase 2/.test(p2), `two thirds down: ${p2}`); await shot('10-boss-2');
    const p3 = await phase(0.3); check(r, /phase 3/.test(p3), `one third left: ${p3}`); await shot('11-boss-3');
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.hp = 1; P.input.followTarget = b.id; });
    await page.waitForFunction(() => window.deepmark.play.S.cleared, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const end = await page.evaluate(() => ({ cleared: window.deepmark.play.S.cleared, drops: window.gameEye.state().play.drops, bar: document.querySelector('.dm-bossbar').hidden }));
    check(r, end.cleared && end.drops >= 3 && end.bar, `he falls: the keep cleared, ${end.drops} drops, the bar gone`);
    await shot('12-boss-loot');
  }

  if (want('gear')) {
    await page.goto(`${BASE}?go=town&cls=warrior&town=7&lvl=20`);
    await play();
    const g = await page.evaluate(() => {
      const P = window.deepmark.play, rules = window.deepmark.rules, c = P.char;
      const it = rules.rpg.loot.generate('plate_pauldrons', 'rare', 'medium', { ilvl: 20, level: 20 }); it.id = 'pp-test'; c.bag.push(it);
      const cl = rules.rpg.loot.generate('war_cape', 'magic', 'medium', { ilvl: 20, level: 20 }); cl.id = 'cape-test'; c.bag.push(cl);
      return true;
    });
    await page.keyboard.press('KeyI'); await page.waitForSelector('.uk-win.dm-bagwin, .uk-win[aria-label*="Bag"]', { timeout: 10000 }).catch(() => {});
    const worn = true;
    await page.evaluate(async () => { const P = window.deepmark.play, rules = window.deepmark.rules; const m = await import('/prototypes/oathwild/js/game/gear.js'); m.equip(rules, P.char, 'pp-test', 'shoulders'); P.gearChanged(); });
    await page.waitForTimeout(1500);
    const items = await page.evaluate(() => window.deepmark.play.actors.get('hero')?.gearKey || '');
    check(r, g && worn && /pauldrons_bulwark/.test(items), 'plate pauldrons worn at level 20 show on the hero');
    await page.evaluate(() => window.deepmark.windows.find('bag')?.render());
    await page.waitForTimeout(400); await shot('13-late-gear-bag');
  }

  r.errors = errors;
  check(r, errors.length === 0, `no console errors (${errors.slice(0, 3).join(' | ')})`);
  writeFileSync(`${OUT}flow-${dev}.json`, JSON.stringify(r, null, 1));
  await browser.close();
}
process.exit(bad ? 1 : 0);
