// Deepmark round D7 in a browser: the roads in each zone's own look (no red cobbles), Bleakmoor's sunken mound → the
// Drowned Hold (its bog-green air, Sir Corvin's fight: the boss bar, phase two, the Cray herd-horn where he falls, his
// own piece), Cragpass's mine mouth → the Old Pass Mine (Tobin Pell bound beside its strongest pack, Grummoch's bar), the
// Broken Keep's low walls round the hero inside its bailey (no speckled window), the world map's two new dungeons. Fails
// on any console error. Pictures in shots/d7/, numbers in shots/d7/flow-<dev>.json.
//   node prototypes/deepmark/tests/d7-flow.mjs [--desktop|--phone] [--only roads|moor|pass|keep|map]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const devs = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const want = part => !only || only === part;
const OUT = fileURLToPath(new URL('../shots/d7/', import.meta.url)); mkdirSync(OUT, { recursive: true });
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
  const safe = () => page.evaluate(() => { const h = window.deepmark.play.hero; h.safeUntil = 1e9; h.hp = h.maxHp; for (const u of window.deepmark.play.world.units.values()) if (u.kind === 'monster') u.aggroRange = 0; });
  const tp = (x, z) => page.evaluate(([x, z]) => { const P = window.deepmark.play; const s = P.walk.standAt(x, z); P.hero.x = s.x; P.hero.z = s.z; }, [x, z]);
  const spot = id => page.evaluate(id => { const sp = window.deepmark.play.place.spots.find(s => s.id === id); return sp && { x: sp.x, z: sp.z, name: sp.name }; }, id);
  const useSpot = id => page.evaluate(id => { const P = window.deepmark.play; const sp = P.place.spots.find(s => s.id === id); const s = P.walk.standAt(sp.x, sp.z); P.hero.x = s.x; P.hero.z = s.z; P.input.pickup = true; }, id);
  const frames = ms => page.evaluate(ms => new Promise(done => { let last = performance.now(), worst = 0; const t0 = last; const f = () => { const n = performance.now(); worst = Math.max(worst, n - last); last = n; if (n - t0 > ms) done(Math.round(worst)); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), ms);
  const roadLook = () => page.evaluate(() => window.deepmark.play.place.plan.drives.map(d => d.surface));

  if (want('roads')) {
    for (const [z, lv, look] of [['mill-fields', 2, 'pebble'], ['rookwood', 4, 'dirt'], ['bleakmoor', 6, 'peat'], ['cragpass', 7, 'limestone'], ['broken-keep', 9, 'pebble']]) {
      await page.goto(`${BASE}?go=${z === 'mill-fields' ? 'fields' : z}&cls=warrior&town=7&lvl=${lv}&open=1`);
      await play(); await safe();
      const s = (await roadLook()).map(x => (Array.isArray(x) ? x[0] : x));
      check(r, s[0] === look && !s.includes('gravel') && !s.includes('earth'), `${z}: the road is laid as ${s[0]} (farm tracks ${[...new Set(s.slice(1))].join(', ') || 'none'})`);
      await page.evaluate(() => { const P = window.deepmark.play, F = P.place.plan, x = F.length * 0.3; const s = P.walk.standAt(x, F.roadZ(x)); P.hero.x = s.x; P.hero.z = s.z; });
      await page.waitForTimeout(1200); await shot(`01-road-${z}`);
    }
  }

  if (want('moor')) {
    await page.goto(`${BASE}?go=bleakmoor&cls=mage&town=7&lvl=7&open=1`);
    await play(); await safe();
    const m = await spot('barrow');
    check(r, m?.name === 'The Drowned Hold', `Bleakmoor: a sunken mound off the road (${m?.name})`);
    await tp(m.x, m.z + 3); await page.waitForTimeout(1200); await shot('02-moor-mound');
    // the herd-horn quest from Wenna Cray: offered at the camp
    const mark = await page.evaluate(() => window.deepmark.questMark(window.deepmark.play.place.npcs[0]));
    check(r, mark === '!', `Wenna Cray has a quest to give (${mark})`);
    await page.evaluate(() => { const c = window.deepmark.play.char; c.dm.trip.quests['moor-horn'] = { state: 'active' }; });
    await useSpot('barrow');
    await page.waitForFunction(() => window.gameEye.state().play?.kind === 'dungeon' && window.deepmark.play?.started(), null, { timeout: 300000 });
    const d = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); return { tpl: P.place.template, name: P.S.name, boss: b?.name, lvl: b?.level, fog: '#' + window.deepmark.view.scene.fog.color.getHexString() }; });
    check(r, d.tpl === 'mirehold' && d.boss === 'Sir Corvin the Drowned' && d.lvl === 8, `down in ${d.name}: ${d.boss} (level ${d.lvl}), its own air ${d.fog}`);
    r.numbers.moorHold = { worstFrameMs: await frames(2500) };
    await shot('03-drowned-hold');
    const b = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); for (const u of P.world.units.values()) if (u.kind === 'monster' && u !== b) u.hp = 0; const s = P.walk.standAt(b.x + 4, b.z + 2); P.hero.x = s.x; P.hero.z = s.z; P.hero.safeUntil = 1e9; return b.name; });
    await page.waitForFunction(() => !document.querySelector('.dm-bossbar').hidden, null, { timeout: 15000 }).catch(() => {});
    check(r, await page.evaluate(() => !document.querySelector('.dm-bossbar').hidden), `${b}: the boss bar comes up`);
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.hp = Math.round(b.maxHp * 0.45); P.hero.hp = P.hero.maxHp; });
    await page.waitForTimeout(2500);
    const p2 = await page.evaluate(() => document.querySelector('.dm-bossbar span')?.textContent || '');
    check(r, /phase 2/.test(p2), `half down: ${p2}`); await shot('04-corvin-phase-2');
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.hp = 1; P.input.followTarget = b.id; });
    await page.waitForFunction(() => window.deepmark.play.S.cleared, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const end = await page.evaluate(() => ({ cleared: window.deepmark.play.S.cleared, drops: window.gameEye.state().play.drops, horn: window.deepmark.play.drops.list().some(x => x.item?.questItem === 'cray-horn') || !!window.deepmark.play.char.dm.trip.found?.['cray-horn'], items: window.deepmark.play.drops.list().map(x => x.item?.name || 'gold') }));
    check(r, end.cleared && end.drops >= 3 && end.horn, `he falls: the hold cleared, ${end.drops} drops, the herd-horn where he fell (${end.items.join(', ')})`);
    await shot('05-corvin-loot');
  }

  if (want('pass')) {
    await page.goto(`${BASE}?go=cragpass&cls=ranger&town=7&lvl=8&open=1`);
    await play(); await safe();
    const m = await spot('cave');
    check(r, m?.name === 'The Old Pass Mine', `Cragpass: a mine mouth in the rocks off the road (${m?.name})`);
    await tp(m.x, m.z + 3); await page.waitForTimeout(1200); await shot('06-pass-mine-mouth');
    await useSpot('cave');
    await page.waitForFunction(() => window.gameEye.state().play?.kind === 'dungeon' && window.deepmark.play?.started(), null, { timeout: 300000 });
    const d = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); return { tpl: P.place.template, name: P.S.name, boss: b?.name, lvl: b?.level, captive: P.place.npcs.find(n => n.id === 'watchman')?.name }; });
    check(r, d.tpl === 'cragdeep' && d.boss === 'Grummoch the Quarry King' && d.lvl === 9, `down in ${d.name}: ${d.boss} (level ${d.lvl})`);
    check(r, d.captive === 'Tobin Pell', `the missing watchman is bound down here (${d.captive})`);
    r.numbers.passMine = { worstFrameMs: await frames(2500) };
    await shot('07-old-pass-mine');
    const c = await page.evaluate(() => { const P = window.deepmark.play, n = P.place.npcs.find(n => n.id === 'watchman'); for (const u of P.world.units.values()) if (u.kind === 'monster') u.aggroRange = 0; return [n.x, n.z]; });
    await tp(c[0] + 1.5, c[1] + 1.5); await page.waitForTimeout(900); await shot('08-watchman');
  }

  if (want('keep')) {
    await page.goto(`${BASE}?go=broken-keep&cls=warrior&town=7&lvl=9&open=1&at=barrow`);
    await play(); await safe();
    const k = await page.evaluate(() => window.deepmark.play.place.plan.keep.at);
    for (const [n, dx, dz] of [['door', null, null], ['south', 0, 14], ['north', 0, -14], ['east', 14, 0]]) {
      if (dx != null) await tp(k[0] + dx, k[1] + dz);
      await page.waitForTimeout(1300); await shot(`09-keep-${n}`);
    }
    r.numbers.keep = { worstFrameMs: await frames(2500) };
    check(r, await page.evaluate(() => window.deepmark.play && true), 'walked round the keep');
  }

  if (want('map')) {
    await page.goto(`${BASE}?go=cragpass&cls=cleric&town=7&lvl=8&open=1`);
    await play(); await safe();
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(1000);
    const txt = await page.evaluate(() => document.querySelector('.uk-win')?.textContent || '');
    check(r, /Drowned Hold/.test(txt) && /Old Pass Mine/.test(txt) && !/Found in a later part/.test(txt.split('The Broken Keep')[0]), 'the world map shows the two new dungeons, open');
    await shot('10-world-map');
  }

  r.errors = errors;
  check(r, errors.length === 0, `no console errors (${errors.slice(0, 3).join(' | ')})`);
  writeFileSync(`${OUT}flow-${dev}.json`, JSON.stringify(r, null, 1));
  await browser.close();
}
process.exit(bad ? 1 : 0);
