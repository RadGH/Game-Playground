// Deepmark round D11 in a browser — act 3's first half: the Duskmouth's road east (shut until Morrowmaw dies, then open)
// up to Highmere (its people, the warden's quest, the road east), the Windscour, Rimewood and the Glass Barrens (their air,
// camps, quests, named elites, monsters drawn in their own colours, the ways down), the three dungeons and their bosses, the
// Shardbound Colossus's three phases, a marked blow, his fall and the warden's reward; Morrowmaw in sea-green. Fails on any
// console error. Pictures in shots/d11/, numbers in shots/d11/flow-<dev>.json.
//   node prototypes/deepmark/tests/d11-flow.mjs [--desktop|--phone] [--only road|town|zones|down|colossus|wyrm]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const devs = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const want = part => !only || only === part;
const OUT = fileURLToPath(new URL('../shots/d11/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const DEV = {
  desktop: { viewport: { width: 1707, height: 791 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const BASE = 'http://localhost:8401/prototypes/deepmark/index.html';
const BEFORE = ['sunken-bells', 'fen-terror', 'fen-lost', 'mire-beast', 'mire-lantern', 'shore-beast', 'drowned-abbot', 'wreckers-caves', 'salt-terror', 'salt-ledger', 'dusk-beast', 'lost-ringer', 'duskwater-wyrm'];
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
  // stand the hero by the boss inside his room: the first spot round him (3-7 m) the walk accepts that sees him
  await page.addInitScript(() => { window.__nearBoss = (P, b) => { for (const r of [6, 5, 4, 7, 3]) for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, s = P.walk.standAt(b.x + Math.cos(a) * r, b.z + Math.sin(a) * r); if (Math.hypot(s.x - b.x, s.z - b.z) < r + 1 && (P.place.sees || P.walk.sees)({ x: s.x, z: s.z }, { x: b.x, z: b.z })) return s; } return window.__nearBoss(P, b); }; });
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
  const talkThrough = async () => { await page.waitForSelector('.dm-talkwin'); for (let i = 0; i < 8; i++) { const b = await page.$('.dm-talkwin [data-rep="skip"], .dm-talkwin [data-rep="next"]'); if (!b) break; await b.click(); await page.waitForTimeout(150); } };
  // monsters drawn in their own colours: how many recoloured bodies stand in the place, and their names
  const recoloured = () => page.evaluate(() => {
    const P = window.deepmark.play, A = window.deepmark.rk.actors, out = [];
    for (const u of P.world.units.values()) { if (u.kind !== 'monster') continue; const a = A.get(u.id); let n = 0; a?.body?.group?.traverse(o => { for (const m of [].concat(o.material || [])) if (m?.userData?.dmRecol) n++; }); if (n) out.push(u.name); }
    return out;
  });
  const waitBodies = () => page.waitForFunction(() => { const P = window.deepmark.play, A = window.deepmark.rk.actors; return [...P.world.units.values()].filter(u => u.kind === 'monster').every(u => A.get(u.id)?.body); }, null, { timeout: 60000 }).catch(() => {});

  if (want('road')) {
    await page.goto(`${BASE}?go=duskmouth&cls=warrior&town=7&lvl=21&open=1`);
    await play(); await safe();
    const e = await spot('east');
    check(r, /Highmere/.test(e?.name || ''), `the Duskmouth: a road east (${e?.name})`);
    await tp(e.x, e.z + 2); await page.waitForTimeout(900); await shot('01-duskmouth-road-east');
    await useSpot('east'); await page.waitForTimeout(1200);
    const shut = await toasts();
    check(r, /Morrowmaw|wyrm/.test(shut) && (await page.evaluate(() => window.deepmark.play.place.zoneId)) === 'duskmouth', `shut while the wyrm lives ("${shut.slice(0, 90)}")`);
    await page.evaluate(() => { window.deepmark.play.char.dm.trip.cleared.duskmouth = true; });
    await useSpot('east');
    await playIn('town');
    const t = await page.evaluate(() => { const P = window.deepmark.play; return { name: P.S.name, town: P.place.townId, at: [Math.round(P.hero.x), Math.round(P.hero.z)] }; });
    check(r, t.town === 'highmere' && t.at[0] < -40, `walked up into ${t.name} at its west road (${t.at})`);
    r.numbers.highmere = { worstFrameMs: await frames(2500) };
    await shot('02-highmere-west');
  }

  if (want('town')) {
    await page.goto(`${BASE}?go=highmere&cls=mage&town=7&lvl=21&open=1`);
    await play();
    await page.evaluate(ids => { const c = window.deepmark.play.char, Q = c.dm.trip.quests ||= {}; for (const id of ids) Q[id] = { state: 'rewarded' }; }, BEFORE);
    const w = await page.evaluate(() => { const P = window.deepmark.play, n = P.place.npcs.find(n => n.id === 'hm-warden'); return { names: P.place.npcs.filter(n => n.talk).map(n => n.name), mark: window.deepmark.questMark(n), x: n.x, z: n.z }; });
    check(r, w.names.includes('Warden Brannoc Hale') && w.names.includes('Ottilie the smith') && w.names.includes('Mother Agnes') && w.mark === '!', `Highmere's people: ${w.names.join(', ')}; the warden has work (${w.mark})`);
    await tp(w.x, w.z + 2.4); await page.waitForTimeout(1200); await shot('03-highmere-warden');
    await page.evaluate(() => window.deepmark.talk(window.deepmark.play.place.npcs.find(n => n.id === 'hm-warden')));
    await talkThrough(); await shot('04-warden-talk');
    await page.click('.dm-talkwin [data-rep="0"]'); await page.waitForTimeout(400);
    check(r, await page.evaluate(() => window.deepmark.play.char.dm.trip.quests['dust-tombs']?.state === 'active'), 'the warden\'s quest taken: the kings in the dust');
    await closeWins();
    const rd = await spot('road');
    check(r, /Windscour/.test(rd?.name || ''), `the road east: ${rd?.name}`);
    await useSpot('road');
    await page.waitForFunction(() => window.deepmark.play?.place?.zoneId === 'windscour' && window.deepmark.play.started(), null, { timeout: 300000 });
    check(r, true, 'out onto the Windscour');
  }

  if (want('zones')) {
    for (const [z, lv, ent, giver] of [['windscour', 21, 'cave', 'Hobb Tanager'], ['rimewood', 22, 'cave', 'Inga Rask'], ['glassbarrens', 24, 'keep', 'Sister Ysolde Marr']]) {
      await page.goto(`${BASE}?go=${z}&cls=ranger&town=7&lvl=${lv}&open=1`);
      await play(); await safe(); await waitBodies();
      const s = await page.evaluate(() => { const P = window.deepmark.play, F = P.place.plan, n = P.place.npcs[0]; return { name: P.S.name, fog: '#' + window.deepmark.view.scene.fog.color.getHexString(), giver: n?.name, mark: window.deepmark.questMark(n), named: [...P.world.units.values()].filter(u => u.dmNamed).map(u => u.name), road: F.drives[0].surface, at: n && [n.x, n.z], roadEnd: F.road.pts.at(-1)[0], L: F.length }; });
      check(r, s.named.length === 1 && s.giver === giver && s.mark === '!' && s.roadEnd === s.L, `${s.name}: air ${s.fog}, ${s.giver} has a quest (${s.mark}), the named one: ${s.named.join(', ')}, a ${s.road} road to the end`);
      const rc = await recoloured();
      check(r, rc.length >= 1, `${s.name}: monsters in their own colours (${[...new Set(rc)].join(', ')})`);
      r.numbers[z] = { worstFrameMs: await frames(2500) };
      await tp(s.at[0], s.at[1] + 2.4); await page.waitForTimeout(1000); await shot(`05-${z}-camp`);
      await page.evaluate(() => window.deepmark.talk(window.deepmark.play.place.npcs[0]));
      await talkThrough(); await shot(`06-${z}-talk`);
      await page.click('.dm-talkwin [data-rep="0"]'); await page.waitForTimeout(400);
      const q = await page.evaluate(() => Object.entries(window.deepmark.play.char.dm.trip.quests || {}).filter(([, v]) => v.state === 'active').map(([k]) => k));
      check(r, q.length >= 1, `${giver}'s quest taken (${q.join(', ')})`);
      await closeWins();
      // a recoloured pack up close
      await page.evaluate(() => { const P = window.deepmark.play, A = window.deepmark.rk.actors; const u = [...P.world.units.values()].find(u => { let n = 0; A.get(u.id)?.body?.group?.traverse(o => { for (const m of [].concat(o.material || [])) if (m?.userData?.dmRecol) n++; }); return u.kind === 'monster' && n; }); if (!u) return; const s = P.walk.standAt(u.x + 4, u.z + 3); P.hero.x = s.x; P.hero.z = s.z; });
      await page.waitForTimeout(1300); await shot(`07-${z}-monsters`);
      const e = await spot(ent);
      check(r, !!e, `${z}: the way down (${e?.name})`);
      await tp(e.x, e.z + 2); await page.waitForTimeout(1100); await shot(`08-${z}-way-down`);
    }
  }

  if (want('down')) {
    for (const [z, lv, ent, tpl, boss, blv] of [['windscour', 23, 'cave', 'dusttombs', 'Varnoth the Dust-Crowned', 24], ['rimewood', 24, 'cave', 'rimehalls', 'Hrimmar the Rime Troll', 25]]) {
      await page.goto(`${BASE}?go=${z}&cls=cleric&town=7&lvl=${lv}&open=1`);
      await play(); await safe();
      await useSpot(ent);
      await playIn('dungeon');
      const d = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); return { tpl: P.place.template, name: P.S.name, boss: b?.name, lvl: b?.level, fog: '#' + window.deepmark.view.scene.fog.color.getHexString() }; });
      check(r, d.tpl === tpl && d.boss === boss && d.lvl === blv, `down in ${d.name}: ${d.boss} (level ${d.lvl}), its own air ${d.fog}`);
      r.numbers[`${z}-dungeon`] = { worstFrameMs: await frames(2500) };
      await shot(`09-${tpl}`);
      await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); P.hero.safeUntil = 1e9; const s = window.__nearBoss(P, b); P.hero.x = s.x; P.hero.z = s.z; });
      await page.waitForTimeout(2500);
      const bc = await page.evaluate(() => { const P = window.deepmark.play, a = window.deepmark.rk.actors.get(P.S.boss); let n = 0; a?.body?.group?.traverse(o => { for (const m of [].concat(o.material || [])) if (m?.userData?.dmRecol) n++; }); return n; });
      check(r, bc > 0, `${boss} in his own colours (${bc} materials)`);
      await shot(`10-${tpl}-boss`);
    }
  }

  if (want('colossus')) {
    await page.goto(`${BASE}?go=glassbarrens&cls=warrior&town=7&lvl=25&open=1`);
    await play(); await safe();
    await page.evaluate(ids => { const c = window.deepmark.play.char, Q = c.dm.trip.quests ||= {}; for (const id of [...ids, 'dust-tombs', 'scour-raider', 'dust-chart', 'rime-beast', 'lost-trapper', 'glass-terror']) Q[id] = { state: 'rewarded' }; Q['glass-colossus'] = { state: 'active' }; }, BEFORE);
    await useSpot('keep');
    await playIn('dungeon');
    const d = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); return { tpl: P.place.template, name: P.S.name, boss: b?.name, lvl: b?.level }; });
    check(r, d.tpl === 'glassvault' && d.boss === 'The Shardbound Colossus' && d.lvl === 26, `down in ${d.name}: ${d.boss} (level ${d.lvl})`);
    r.numbers['glassbarrens-dungeon'] = { worstFrameMs: await frames(2500) };
    const bn = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); for (const u of P.world.units.values()) if (u.kind === 'monster' && u !== b) u.hp = 0; const s = window.__nearBoss(P, b); P.hero.x = s.x; P.hero.z = s.z; P.hero.safeUntil = 1e9; return b.name; });
    await page.waitForFunction(() => !document.querySelector('.dm-bossbar').hidden, null, { timeout: 15000 }).catch(() => {});
    check(r, await page.evaluate(() => !document.querySelector('.dm-bossbar').hidden), `${bn}: the boss bar comes up`);
    await page.waitForFunction(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); P.hero.hp = P.hero.maxHp; return !!b?.windup?.tg; }, null, { timeout: 20000 }).catch(() => {});
    const tell = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); return b?.windup?.sp ? { name: b.windup.sp.name, shape: b.windup.tg.shape } : null; });
    await page.waitForTimeout(450);
    check(r, !!tell, `a marked blow: ${tell?.name} (${tell?.shape})`);
    await shot('11-colossus');
    for (const [k, share, n] of [['12-colossus-phase-2', 0.6, 2], ['13-colossus-phase-3', 0.3, 3]]) {
      await page.evaluate(s => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.hp = Math.round(b.maxHp * s); P.hero.hp = P.hero.maxHp; }, share);
      await page.waitForTimeout(2600);
      const p = await page.evaluate(() => document.querySelector('.dm-bossbar span')?.textContent || '');
      check(r, new RegExp('phase ' + n).test(p), `down to ${share * 100} %: ${p}`); await shot(k);
    }
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.hp = 1; P.input.followTarget = b.id; });
    await page.waitForFunction(() => window.deepmark.play.S.cleared, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const end = await page.evaluate(() => ({ cleared: window.deepmark.play.S.cleared, drops: window.gameEye.state().play.drops, quest: window.deepmark.play.char.dm.trip.quests['glass-colossus']?.state }));
    check(r, end.cleared && end.drops >= 4 && end.quest === 'done', `he breaks: the vault cleared, ${end.drops} drops, the quest ready to hand in (${end.quest})`);
    await shot('14-colossus-loot');
    // the warden takes the news
    await page.evaluate(() => window.deepmark.toTown('cleared'));
    await playIn('fields');
    await page.evaluate(() => window.deepmark.toHub('highmere', 'back'));
    await playIn('town');
    const m = await page.evaluate(() => { const n = window.deepmark.play.place.npcs.find(n => n.id === 'hm-warden'); return { mark: window.deepmark.questMark(n), x: n.x, z: n.z }; });
    check(r, m.mark === '?', `Warden Hale waits for the news (${m.mark})`);
    await tp(m.x, m.z + 2.2); await page.waitForTimeout(600);
    await page.evaluate(() => window.deepmark.talk(window.deepmark.play.place.npcs.find(n => n.id === 'hm-warden')));
    await talkThrough();
    check(r, /colossus/i.test(await page.evaluate(() => document.querySelector('.dm-talkwin')?.textContent || '')), 'he hears it: the colossus is broken');
    await page.click('.dm-talkwin [data-rep="0"]'); await page.waitForTimeout(700);
    check(r, await page.evaluate(() => !!document.querySelector('.uk-win')), 'the rewards to choose from');
    await shot('15-warden-rewards');
  }

  if (want('wyrm')) {
    await page.goto(`${BASE}?go=duskmouth&cls=warrior&town=7&lvl=20&open=1`);
    await play(); await safe();
    await useSpot('keep');
    await playIn('dungeon');
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); for (const u of P.world.units.values()) if (u.kind === 'monster' && u !== b) u.hp = 0; P.hero.safeUntil = 1e9; const s = window.__nearBoss(P, b); P.hero.x = s.x; P.hero.z = s.z; });
    await page.waitForTimeout(3000);
    const w = await page.evaluate(() => { const P = window.deepmark.play, a = window.deepmark.rk.actors.get(P.S.boss); let n = 0; a?.body?.group?.traverse(o => { for (const m of [].concat(o.material || [])) if (m?.userData?.dmRecol) n++; }); return { n, name: P.world.units.get(P.S.boss)?.name }; });
    check(r, w.n > 0, `${w.name} in sea-green (${w.n} materials)`);
    await shot('16-morrowmaw-sea-green');
  }

  r.errors = errors;
  check(r, errors.length === 0, `no console errors (${errors.slice(0, 3).join(' | ')})`);
  writeFileSync(`${OUT}flow-${dev}.json`, JSON.stringify(r, null, 1));
  await browser.close();
}
process.exit(bad ? 1 : 0);
