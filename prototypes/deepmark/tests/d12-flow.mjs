// Deepmark round D12 in a browser — act 3's second half: the Glass Barrens' road east (shut until the colossus is broken,
// then open) into the Stonewood, the Stonewood and the Cinderscar (their air, camps, quests, named elites, monsters in their
// own colours, the ways down, the road between them shut then open), the Stoneroot Deep and Gorvash Cinderhand (drawn
// bigger), the Crownfire Deep and the act boss Ordrun the Star-Called in his arena of fire: the boss bar, a marked blow, his
// four phases, his fall, the loot, what the game says, the warden's reward and his words once the act is over; a depth of
// the Endless Deep dug out of act 3's dungeons. Fails on any console error. Pictures in shots/d12/, numbers in
// shots/d12/flow-<dev>.json.
//   node prototypes/deepmark/tests/d12-flow.mjs [--desktop|--phone] [--only road|zones|down|king|deep]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const devs = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const want = part => !only || only === part;
const OUT = fileURLToPath(new URL('../shots/d12/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const DEV = {
  desktop: { viewport: { width: 1707, height: 791 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const BASE = 'http://localhost:8401/prototypes/deepmark/index.html';
const BEFORE = ['sunken-bells', 'fen-terror', 'fen-lost', 'mire-beast', 'mire-lantern', 'shore-beast', 'drowned-abbot', 'wreckers-caves', 'salt-terror', 'salt-ledger', 'dusk-beast', 'lost-ringer', 'duskwater-wyrm',
  'dust-tombs', 'scour-raider', 'dust-chart', 'rime-beast', 'lost-trapper', 'glass-terror', 'glass-colossus'];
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
  // stand the hero by the boss inside his room: the first spot round him the walk accepts that sees him
  await page.addInitScript(() => { window.__nearBoss = (P, b, rs = [6, 5, 4, 7, 3]) => { for (const r of rs) for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, s = P.walk.standAt(b.x + Math.cos(a) * r, b.z + Math.sin(a) * r); if (Math.hypot(s.x - b.x, s.z - b.z) < r + 1 && (P.place.sees || P.walk.sees)({ x: s.x, z: s.z }, { x: b.x, z: b.z })) return s; } return P.walk.standAt(b.x + 4, b.z); }; });
  const shot = n => page.screenshot({ path: `${OUT}${dev}-${n}.png` });
  const play = () => page.waitForFunction(() => window.gameEye?.state().mode === 'play' && window.deepmark.play?.started(), null, { timeout: 300000 });
  const playIn = kind => page.waitForFunction(k => window.gameEye?.state().mode === 'play' && window.deepmark.play?.S.kind === k && window.deepmark.play?.started(), kind, { timeout: 300000 });
  const inZone = z => page.waitForFunction(z => window.deepmark.play?.place?.zoneId === z && window.deepmark.play.S.kind === 'fields' && window.deepmark.play.started(), z, { timeout: 300000 });
  const safe = () => page.evaluate(() => { const h = window.deepmark.play.hero; h.safeUntil = 1e9; h.hp = h.maxHp; for (const u of window.deepmark.play.world.units.values()) if (u.kind === 'monster') u.aggroRange = 0; });
  const tp = (x, z) => page.evaluate(([x, z]) => { const P = window.deepmark.play; const s = P.walk.standAt(x, z); P.hero.x = s.x; P.hero.z = s.z; }, [x, z]);
  const spot = id => page.evaluate(id => { const sp = window.deepmark.play.place.spots.find(s => s.id === id); return sp && { x: sp.x, z: sp.z, name: sp.name }; }, id);
  const useSpot = id => page.evaluate(id => { const P = window.deepmark.play; const sp = P.place.spots.find(s => s.id === id); const s = P.walk.standAt(sp.x, sp.z); P.hero.x = s.x; P.hero.z = s.z; P.input.pickup = true; }, id);
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.uk-toast, .uk-toasts > *')].map(t => t.textContent).join(' | '));
  const frames = ms => page.evaluate(ms => new Promise(done => { let last = performance.now(), worst = 0; const t0 = last; const f = () => { const n = performance.now(); worst = Math.max(worst, n - last); last = n; if (n - t0 > ms) done(Math.round(worst)); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), ms);
  const closeWins = () => page.evaluate(() => window.deepmark.windows.closeAll());
  const talkThrough = async () => { await page.waitForSelector('.dm-talkwin'); for (let i = 0; i < 8; i++) { const b = await page.$('.dm-talkwin [data-rep="skip"], .dm-talkwin [data-rep="next"]'); if (!b) break; await b.click(); await page.waitForTimeout(150); } };
  const quests = st => page.evaluate(st => { const c = window.deepmark.play.char, Q = c.dm.trip.quests ||= {}; for (const [id, s] of Object.entries(st)) Q[id] = { state: s }; }, st);
  const rewarded = ids => quests(Object.fromEntries(ids.map(id => [id, 'rewarded'])));
  const recoloured = () => page.evaluate(() => {
    const P = window.deepmark.play, A = window.deepmark.rk.actors, out = [];
    for (const u of P.world.units.values()) { if (u.kind !== 'monster') continue; const a = A.get(u.id); let n = 0; a?.body?.group?.traverse(o => { for (const m of [].concat(o.material || [])) if (m?.userData?.dmRecol) n++; }); if (n) out.push(u.name); }
    return out;
  });
  const waitBodies = () => page.waitForFunction(() => { const P = window.deepmark.play, A = window.deepmark.rk.actors; return [...P.world.units.values()].filter(u => u.kind === 'monster').every(u => A.get(u.id)?.body); }, null, { timeout: 60000 }).catch(() => {});
  // the boss as drawn: recoloured materials, how much bigger than its own body, how tall on the screen against the hero
  const bossLook = () => page.evaluate(() => { const P = window.deepmark.play, A = window.deepmark.rk.actors, a = A.get(P.S.boss), h = A.get(P.hero.id); let n = 0; a?.body?.group?.traverse(o => { for (const m of [].concat(o.material || [])) if (m?.userData?.dmRecol) n++; }); return { n, scale: a?.baseScale || 1, tall: Math.round((a?.height || 0) * (a?.baseScale || 1) * 100) / 100, hero: Math.round((h?.height || 1.8) * 100) / 100 }; });

  // the boss bar as laid out: the name on one line, the health number inside the bar, no toast (his shout) over any of it
  const barLook = () => page.evaluate(() => { const bb = document.querySelector('.dm-bossbar'), nm = bb.querySelector('[data-f=bbname]'), hp = bb.querySelector('[data-f=bbhp]'), bar = bb.querySelector('.dm-bar'); const B = bb.getBoundingClientRect(), N = nm.getBoundingClientRect(), H = hp.getBoundingClientRect(), R = bar.getBoundingClientRect(); const ts = [...document.querySelectorAll('.uk-toasts > *')].map(t => t.getBoundingClientRect()).filter(t => t.height); return { name: nm.textContent, oneLine: N.height < parseFloat(getComputedStyle(nm).fontSize) * 1.7, hpIn: H.top >= R.top - 1 && H.bottom <= R.bottom + 1, toasts: ts.length, over: ts.filter(t => t.top < B.bottom && t.bottom > B.top && t.left < B.right && t.right > B.left).length, inside: B.left >= 0 && B.right <= innerWidth + 0.5 }; });

  if (want('road')) {
    await page.goto(`${BASE}?go=glassbarrens&cls=warrior&town=7&lvl=26&open=1`);
    await play(); await safe();
    const e = await spot('east');
    check(r, /Stonewood/.test(e?.name || ''), `the Glass Barrens: a road east (${e?.name})`);
    await page.evaluate(() => { delete window.deepmark.play.char.dm.trip.cleared.glassbarrens; });
    await tp(e.x, e.z + 2); await page.waitForTimeout(900); await shot('01-glassbarrens-road-east');
    await useSpot('east'); await page.waitForTimeout(1200);
    const shut = await toasts();
    check(r, /Colossus/.test(shut) && (await page.evaluate(() => window.deepmark.play.place.zoneId)) === 'glassbarrens', `shut while the colossus stands ("${shut.slice(0, 100)}")`);
    await page.evaluate(() => { window.deepmark.play.char.dm.trip.cleared.glassbarrens = true; });
    await page.waitForTimeout(3600);
    await useSpot('east');
    await inZone('stonewood');
    const t = await page.evaluate(() => { const P = window.deepmark.play; return { name: P.S.name, at: [Math.round(P.hero.x), Math.round(P.hero.z)] }; });
    check(r, t.at[0] < 20, `walked the old kings' road into ${t.name} at its west end (${t.at})`);
    await page.waitForTimeout(1200); await shot('02-stonewood-west');
    // and back: the Stonewood's west end leads to the Glass Barrens' east road
    await useSpot('west');
    await inZone('glassbarrens');
    const back = await page.evaluate(() => { const P = window.deepmark.play, e = P.place.spots.find(s => s.id === 'east'); return Math.round(Math.hypot(P.hero.x - e.x, P.hero.z - e.z)); });
    check(r, back < 14, `and back onto the Glass Barrens by the same road (${back} m from its signpost)`);
  }

  if (want('zones')) {
    for (const [z, lv, ent, giver, quest] of [['stonewood', 26, 'cave', 'Halla Durn', 'stone-champion'], ['cinderscar', 28, 'keep', 'Serjeant Dag Holloway', 'scar-terror']]) {
      await page.goto(`${BASE}?go=${z}&cls=ranger&town=7&lvl=${lv}&open=1`);
      await play(); await safe(); await waitBodies();
      await rewarded(BEFORE);
      const s = await page.evaluate(() => { const P = window.deepmark.play, F = P.place.plan, n = P.place.npcs[0]; const lv = [...P.world.units.values()].filter(u => u.kind === 'monster').map(u => u.level); return { name: P.S.name, fog: '#' + window.deepmark.view.scene.fog.color.getHexString(), giver: n?.name, mark: window.deepmark.questMark(n), named: [...P.world.units.values()].filter(u => u.dmNamed).map(u => u.name), at: n && [n.x, n.z], roadEnd: F.road.pts.at(-1)[0], L: F.length, lv: [Math.min(...lv), Math.max(...lv)] }; });
      check(r, s.named.length === 1 && s.giver === giver && s.mark === '!' && s.roadEnd === s.L, `${s.name}: air ${s.fog}, levels ${s.lv.join('-')}, ${s.giver} has a quest (${s.mark}), the named one: ${s.named.join(', ')}`);
      const rc = await recoloured();
      check(r, rc.length >= 3, `${s.name}: monsters in their own colours (${[...new Set(rc)].join(', ')})`);
      r.numbers[z] = { worstFrameMs: await frames(2500) };
      await tp(s.at[0], s.at[1] + 2.4); await page.waitForTimeout(1000); await shot(`03-${z}-camp`);
      await page.evaluate(() => window.deepmark.talk(window.deepmark.play.place.npcs[0]));
      await talkThrough(); await shot(`04-${z}-talk`);
      await page.click('.dm-talkwin [data-rep="0"]'); await page.waitForTimeout(400);
      check(r, await page.evaluate(q => window.deepmark.play.char.dm.trip.quests[q]?.state === 'active', quest), `${giver}'s quest taken (${quest})`);
      await closeWins();
      // two recoloured packs up close
      for (const k of [0, 1]) {
        await page.evaluate(k => { const P = window.deepmark.play, A = window.deepmark.rk.actors; const L = [...P.world.units.values()].filter(u => { let n = 0; A.get(u.id)?.body?.group?.traverse(o => { for (const m of [].concat(o.material || [])) if (m?.userData?.dmRecol) n++; }); return u.kind === 'monster' && n; }); const names = [...new Set(L.map(u => u.name))]; const u = L.find(u => u.name === names[k ? names.length - 1 : 0]); if (!u) return; const s = P.walk.standAt(u.x + 4, u.z + 3); P.hero.x = s.x; P.hero.z = s.z; }, k);
        await page.waitForTimeout(1300); await shot(`05-${z}-monsters-${k + 1}`);
      }
      const e = await spot(ent);
      check(r, !!e, `${z}: the way down (${e?.name})`);
      await tp(e.x, e.z + 2); await page.waitForTimeout(1100); await shot(`06-${z}-way-down`);
      if (z === 'stonewood') {
        // the road on: shut while the champion lives, open once it is dead
        await page.evaluate(() => { delete window.deepmark.play.char.dm.trip.slain.stonewood; });
        await useSpot('east'); await page.waitForTimeout(1200);
        const shut = await toasts();
        check(r, /champion|Ashmark/.test(shut) && (await page.evaluate(() => window.deepmark.play.place.zoneId)) === 'stonewood', `the road down to the Cinderscar is shut ("${shut.slice(0, 100)}")`);
        await shot('07-stonewood-road-shut');
        await page.evaluate(() => { window.deepmark.play.char.dm.trip.slain.stonewood = 'Ashmaw'; });
        await page.waitForTimeout(3600);
        await useSpot('east');
        await inZone('cinderscar');
        check(r, true, 'and open once the champion is dead: down onto the Cinderscar');
        await page.waitForTimeout(1200); await shot('08-cinderscar-west');
      }
    }
  }

  if (want('down')) {
    await page.goto(`${BASE}?go=stonewood&cls=cleric&town=7&lvl=28&open=1`);
    await play(); await safe();
    await rewarded([...BEFORE, 'stone-champion']); await quests({ 'stone-charter': 'active', 'kings-road': 'active' });
    await useSpot('cave');
    await playIn('dungeon');
    const d = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); return { tpl: P.place.template, name: P.S.name, boss: b?.name, lvl: b?.level, fog: '#' + window.deepmark.view.scene.fog.color.getHexString() }; });
    check(r, d.tpl === 'stoneroot' && d.boss === 'Gorvash Cinderhand' && d.lvl === 29, `down in ${d.name}: ${d.boss} (level ${d.lvl}), its own air ${d.fog}`);
    r.numbers['stonewood-dungeon'] = { worstFrameMs: await frames(2500) };
    await shot('09-stoneroot');
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); P.hero.safeUntil = 1e9; const s = window.__nearBoss(P, b); P.hero.x = s.x; P.hero.z = s.z; });
    await page.waitForTimeout(2500);
    const bl = await bossLook();
    check(r, bl.n > 0 && Math.abs(bl.scale - 1.6) < 0.01 && bl.tall > bl.hero, `Gorvash in his own colours (${bl.n} materials), drawn ${bl.scale} times his body (${bl.tall} m beside a ${bl.hero} m hero)`);
    const gb = await barLook();
    check(r, gb.oneLine && gb.hpIn && gb.toasts >= 1 && gb.over === 0 && gb.inside, `the boss bar with a short name (${gb.name}): one line, the health number in the bar, his shout under it (${gb.toasts} shown, ${gb.over} over the bar)`);
    await shot('10-stoneroot-boss');
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); for (const u of P.world.units.values()) if (u.kind === 'monster' && u !== b) u.hp = 0; b.hp = 1; P.input.followTarget = b.id; });
    await page.waitForFunction(() => window.deepmark.play.S.cleared, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const end = await page.evaluate(() => ({ cleared: window.deepmark.play.S.cleared, drops: window.gameEye.state().play.drops, quest: window.deepmark.play.char.dm.trip.quests['kings-road']?.state }));
    check(r, end.cleared && end.drops >= 3 && end.quest === 'done', `he falls: the Stoneroot Deep cleared, ${end.drops} drops (the charter among them), the warden's errand done (${end.quest})`);
    await shot('11-stoneroot-loot');
  }

  if (want('king')) {
    await page.goto(`${BASE}?go=cinderscar&cls=warrior&town=7&lvl=30&open=1`);
    await play(); await safe();
    await rewarded([...BEFORE, 'kings-road', 'stone-champion', 'stone-charter', 'scar-terror', 'lost-watchman']); await quests({ 'star-called': 'active' });
    await useSpot('keep');
    await playIn('dungeon');
    const d = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss), G = P.S.plan.grid; return { tpl: P.place.template, name: P.S.name, boss: b?.name, lvl: b?.level, fire: G.features.filter(f => f.kind === 'pit' && f.fluid === 'lava' && f.room === 'boss-room').length, fog: '#' + window.deepmark.view.scene.fog.color.getHexString() }; });
    check(r, d.tpl === 'crownfire' && d.boss === 'Ordrun the Star-Called' && d.lvl === 32 && d.fire >= 1, `down in ${d.name}: ${d.boss} (level ${d.lvl}), ${d.fire} pools of fire in his arena, air ${d.fog}`);
    r.numbers['cinderscar-dungeon'] = { worstFrameMs: await frames(2500) };
    await shot('12-crownfire');
    const bn = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); for (const u of P.world.units.values()) if (u.kind === 'monster' && u !== b) u.hp = 0; const s = window.__nearBoss(P, b, [8, 7, 6, 5]); P.hero.x = s.x; P.hero.z = s.z; P.hero.safeUntil = 1e9; return b.name; });
    await page.waitForFunction(() => !document.querySelector('.dm-bossbar').hidden, null, { timeout: 15000 }).catch(() => {});
    check(r, await page.evaluate(() => !document.querySelector('.dm-bossbar').hidden), `${bn}: the boss bar comes up`);
    await page.waitForTimeout(1500);
    const bl = await bossLook();
    check(r, bl.n > 0 && Math.abs(bl.scale - 1.4) < 0.01 && bl.tall > bl.hero * 1.3, `the High King in the star's light (${bl.n} materials), drawn ${bl.scale} times the dust kings' body: ${bl.tall} m beside a ${bl.hero} m hero`);
    await shot('13-king-arena');
    await page.waitForFunction(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); P.hero.hp = P.hero.maxHp; return !!b?.windup?.tg; }, null, { timeout: 20000 }).catch(() => {});
    const tell = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); return b?.windup?.sp ? { name: b.windup.sp.name, shape: b.windup.tg.shape } : null; });
    await page.waitForTimeout(450);
    check(r, !!tell, `a marked blow: ${tell?.name} (${tell?.shape})`);
    await shot('14-king-marked-blow');
    for (const [k, share, n] of [['15-king-phase-2', 0.65, 2], ['16-king-phase-3', 0.35, 3], ['17-king-phase-4', 0.12, 4]]) {
      await page.evaluate(s => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.hp = Math.round(b.maxHp * s); P.hero.hp = P.hero.maxHp; }, share);
      await page.waitForTimeout(2600);
      const p = await page.evaluate(() => ({ bar: document.querySelector('.dm-bossbar span')?.textContent || '', adds: [...window.deepmark.play.world.units.values()].filter(u => u.kind === 'monster' && u.alive && u.hp > 0).length - 1, wet: [...window.deepmark.play.world.units.values()].filter(u => u.kind === 'monster' && u.alive && window.deepmark.play.walk.standAt(u.x, u.z) && Math.hypot(window.deepmark.play.walk.standAt(u.x, u.z).x - u.x, window.deepmark.play.walk.standAt(u.x, u.z).z - u.z) > 1.5).length }));
      const kb = await barLook();
      check(r, kb.oneLine && kb.hpIn && kb.toasts >= 1 && kb.over === 0 && kb.inside, `phase ${n}: the boss bar with a long name (${kb.name}) on one line, the health number in the bar, his shout under it (${kb.toasts} shown, ${kb.over} over the bar)`);
      check(r, new RegExp('phase ' + n).test(p.bar) && p.adds >= 1 && p.wet === 0, `down to ${Math.round(share * 100)} %: ${p.bar}; ${p.adds} called in, none standing in the fire`); await shot(k);
      await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); for (const u of P.world.units.values()) if (u.kind === 'monster' && u !== b) u.hp = 0; P.hero.hp = P.hero.maxHp; });
    }
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.hp = 1; P.input.followTarget = b.id; });
    await page.waitForFunction(() => window.deepmark.play.S.cleared, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const end = await page.evaluate(() => ({ cleared: window.deepmark.play.S.cleared, drops: window.gameEye.state().play.drops, quest: window.deepmark.play.char.dm.trip.quests['star-called']?.state }));
    check(r, end.cleared && end.drops >= 5 && end.quest === 'done', `he falls: the Crownfire Deep cleared, ${end.drops} drops, the quest ready to hand in (${end.quest})`);
    await shot('18-king-loot');
    // out by the hall: the game says the act is over
    await page.evaluate(() => window.deepmark.toTown('cleared'));
    await playIn('fields');
    await page.waitForTimeout(900);
    const said = await toasts();
    check(r, /High Barrens are free/.test(said), `climbing out: "${said.slice(0, 150)}"`);
    await shot('19-cinderscar-after');
    await page.evaluate(() => window.deepmark.toHub('highmere', 'back'));
    await playIn('town');
    const m = await page.evaluate(() => { const n = window.deepmark.play.place.npcs.find(n => n.id === 'hm-warden'); return { mark: window.deepmark.questMark(n), x: n.x, z: n.z }; });
    check(r, m.mark === '?', `Warden Hale waits for the news (${m.mark})`);
    await tp(m.x, m.z + 2.2); await page.waitForTimeout(600);
    await page.evaluate(() => window.deepmark.talk(window.deepmark.play.place.npcs.find(n => n.id === 'hm-warden')));
    await talkThrough();
    check(r, /High Barrens are free/.test(await page.evaluate(() => document.querySelector('.dm-talkwin')?.textContent || '')), 'he hears it: the High Barrens are free');
    await shot('20-warden-hears');
    await page.click('.dm-talkwin [data-rep="0"]'); await page.waitForTimeout(700);
    const rw = await page.evaluate(() => ({ win: !!document.querySelector('.uk-win'), n: document.querySelectorAll('.uk-win [data-choice], .uk-win .dm-reward, .uk-win [data-pick]').length, wide: document.documentElement.scrollWidth > innerWidth + 1 }));
    check(r, rw.win && !rw.wide, `the act's rewards to choose from (no sideways scroll)`);
    await shot('21-warden-rewards');
    // once it is handed in: the warden's last words point at the Endless Deep
    await closeWins(); await quests({ 'star-called': 'rewarded' });
    await page.evaluate(() => window.deepmark.talk(window.deepmark.play.place.npcs.find(n => n.id === 'hm-warden')));
    await talkThrough();
    check(r, /Endless Deep/.test(await page.evaluate(() => document.querySelector('.dm-talkwin')?.textContent || '')), 'and after: he points you at the Endless Deep');
    await shot('22-warden-after');
    await closeWins();
    // the world map: act 3 whole, every stop open
    await page.evaluate(() => window.deepmark.map());
    await page.waitForTimeout(700);
    const map = await page.evaluate(() => { const w = document.querySelector('.uk-win'); return { text: w?.textContent || '', wide: document.documentElement.scrollWidth > innerWidth + 1 }; });
    check(r, /The Stonewood/.test(map.text) && /The Cinderscar/.test(map.text) && /The Crownfire Deep/.test(map.text) && !map.wide, 'the world map: the Stonewood, the Cinderscar and the Crownfire Deep on act 3\'s road');
    await shot('23-world-map');
    await closeWins();
  }

  if (want('deep')) {
    // a depth of the Endless Deep that starts in the Crownfire Deep (deep.js deepRow: act 3's dungeons past the cap)
    const { bootDeepmark } = await import('../js/rules/boot.js'), { deepRow } = await import('../js/rules/deep.js');
    const { D } = await bootDeepmark({ seed: 7 });
    let sd = 1; while (sd < 400 && deepRow(D, 31, sd).template !== 'crownfire') sd++;   // (round D13: depth 30 is a crowned depth, always the rime halls)
    await page.goto(`${BASE}?go=deep&cls=warrior&depth=31&lvl=30&seed=${sd}`);
    await playIn('dungeon'); await safe(); await waitBodies();
    const dp = await page.evaluate(() => { const P = window.deepmark.play; return { name: P.S.name, tpl: P.place.template, mons: [...new Set([...P.world.units.values()].filter(u => u.kind === 'monster').map(u => u.name))], bar: !!document.querySelector('.dm-deepbar, .dm-deep') }; });
    check(r, dp.tpl === 'crownfire' && dp.mons.length >= 3, `depth 31 (seed ${sd}) dug out of the Crownfire Deep: ${dp.name}; ${dp.mons.slice(0, 6).join(', ')}`);
    r.numbers.deep = { worstFrameMs: await frames(2500) };
    await page.evaluate(() => { const P = window.deepmark.play; const u = [...P.world.units.values()].find(u => u.kind === 'monster'); if (u) { const s = P.walk.standAt(u.x + 4, u.z + 3); P.hero.x = s.x; P.hero.z = s.z; } });
    await page.waitForTimeout(1500); await shot('24-deep-30-crownfire');
  }

  r.errors = errors;
  check(r, errors.length === 0, `no console errors (${errors.slice(0, 3).join(' | ')})`);
  writeFileSync(`${OUT}flow-${dev}.json`, JSON.stringify(r, null, 1));
  await browser.close();
}
process.exit(bad ? 1 : 0);
