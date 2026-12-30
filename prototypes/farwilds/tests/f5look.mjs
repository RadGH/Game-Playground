// Far Wilds F5 — one browser look at gathering, crafting, the home town that grows, biome sets, spellcrafting and the F4
// carry-overs (phone 390 × 844 with real CDP touches, or desktop with keys):
//   carry: the Ultimate's marks (a ring of cracks + small burns, not a black smear), plates in a pack (only the nearest few
//          whole), the phone fight frame (CPU 4× slower);
//   gather: a node's name and the Attack word, blows → materials + skill, a tree felled (Tree Kit), a beast skinned;
//   craft: the smith's forge window, a crafted weapon in the bag, a station that needs Hearthstead refused, draughts on the
//          belt and drunk;
//   home: the steward, claiming, funding, a building site going up stage by stage, the town rising to tier 2 and on to 5
//          (pictures of the town at each step), the new people and their stations, the trader, the chapel;
//   sets: a set piece dropped and picked up, its card, the Collection;
//   spell: the spellcraft window, a shaped spell on Skill tap, cast in a fight (its Spell Kit look from its parts);
// no sideways scroll, 0 console errors. Pictures + numbers in prototypes/farwilds/shots/f5/.
//   node prototypes/farwilds/tests/f5look.mjs [--phone] [--seed 4242] [--only carry,gather,craft,home,sets,spell,frames]
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farwilds/shots/f5';
const seed = opt('seed', '4242'), only = opt('only', '');
const want = k => !only || only.split(',').includes(k);
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const results = [], errors = [], numbers = {};
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) }); log(ok ? 'PASS' : 'FAIL', name, typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 400)); };

const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
const wait = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot({ path: `${out}/${tag}-${name}.png` });
const ev = (fn, a) => page.evaluate(fn, a);
const cdp = await ctx.newCDPSession(page);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p[0], y: p[1], id: p[2] })) });
const box = async sel => page.locator(sel).first().boundingBox();
const KEY = { '[data-a=attack]': 'KeyJ', '[data-skill]': 'KeyK', '[data-a=dodge]': 'ShiftLeft', '[data-a=jump]': 'Space', '[data-use]': 'KeyF', '[data-a=ult]': 'KeyR', '[data-belt]': 'Digit1' };
async function press(sel, ms = 90) {
  if (!phone) { await page.keyboard.down(KEY[sel]); await wait(ms); await page.keyboard.up(KEY[sel]); await wait(160); return true; }
  const b = await box(sel); if (!b) return false;
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await touch('touchStart', [[x, y, 9]]); await wait(ms); await touch('touchEnd', []); await wait(160);
  return true;
}
const tap = async sel => { const L = page.locator(sel).first(); if (!(await L.count())) { log('no', sel); return false; } await L.scrollIntoViewIfNeeded().catch(() => {}); const b = await box(sel); if (!b) return false; if (phone) { await touch('touchStart', [[b.x + b.width / 2, b.y + b.height / 2, 7]]); await wait(60); await touch('touchEnd', []); } else await page.locator(sel).first().click(); await wait(250); return true; };
const standAt = (x, z, dx = 0, dz = 1) => ev(([x, z, dx, dz]) => { const P = window.gameEye.app.play; P.travel?.reset?.(); P.teleport(x, z); P.hero.facing = Math.atan2(dx, dz); P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.atan2(-dx, -dz)); }, [x, z, dx, dz]);
const sideways = () => ev(() => document.documentElement.scrollWidth > innerWidth + 1);
const clearMonsters = () => ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); P.bosses.clear(); });
const closeAll = () => ev(() => window.gameEye.app.windows.closeAll?.());
const winText = () => ev(() => document.querySelector('.uk-win:last-of-type')?.innerText || '');
const spawnPack = (list, ahead = 7, keep = true) => ev(([list, ahead, keep]) => {
  const P = window.gameEye.app.play, h = P.hero, fx = Math.sin(h.facing), fz = Math.cos(h.facing);
  const pack = { id: 'f5-' + Math.random().toString(36).slice(2, 7), home: [h.x + fx * ahead, h.z + fz * ahead], ring: 'greenfold', night: false };
  const us = list.map(([monster, level], i) => { const a = i * 2.4; const s = P.spotNear(h.x + fx * ahead + Math.cos(a) * 1.6, h.z + fz * ahead + Math.sin(a) * 1.6); const u = P.spawnMember({ monster, level }, s, pack, null); if (u && keep) { u.maxHp = u.hp = 99999; } return u; }).filter(Boolean);
  P.adopt(us, pack.id, pack.home); for (const u of us) u.threat?.set?.('hero', 5);
  return us.map(u => u.id);
}, [list, ahead, keep]);
async function fightSpot() {
  const s = await ev(() => { const P = window.gameEye.app.play; const st = P.start; for (let k = 0; k < 24; k++) { const a = k * 0.7; const x = st[0] + Math.cos(a) * 320, z = st[1] + Math.sin(a) * 320; const p = P.spotNear(x, z); if (p && Math.abs(p[0] - x) < 3) return p; } return [st[0] + 160, st[1]]; });
  await clearMonsters();
  await ev(() => { const P = window.gameEye.app.play; P.hero.maxHp = P.hero.hp = 99999; P.hero.safeUntil = P.world.t + 900; });
  await standAt(s[0], s[1], 0, 1); await wait(1200); await clearMonsters();
  return s;
}
async function frames(label, fight = false) {
  if (fight) await ev(() => { const P = window.gameEye.app.play; window.__f5fight = setInterval(() => { P.hero.mp = P.hero.maxMp; P.act('skill', 'down'); P.act('skill', 'up'); P.act('attack', 'down'); P.act('attack', 'up'); }, 450); });
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ft = await ev(async () => { const t = []; let last = performance.now(); for (let k = 0; k < 240; k++) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); t.push(n - last); last = n; } t.sort((a, b) => a - b); return { median: +t[120].toFixed(1), p95: +t[228].toFixed(1) }; });
  const cost = await ev(() => { const A = window.gameEye.app, gl = A.world.view.renderer.getContext(), xs = []; for (let i = 0; i < 60; i++) { const t = performance.now(); A.play.frame(1 / 60); A.hud.update(1 / 60, A.play); gl.finish(); xs.push(performance.now() - t); } xs.sort((a, b) => a - b); return { median: +xs[30].toFixed(1), p95: +xs[57].toFixed(1), calls: A.world.view.renderer.info.render.calls }; });
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  if (fight) await ev(() => clearInterval(window.__f5fight));
  if (has('debug')) for (let i = 0; i < 4; i++) { await wait(700); log('moment', JSON.stringify(await ev(() => ({ hidden: document.querySelector('[data-moment]').hidden, html: document.querySelector('[data-moment]').innerHTML, paused: window.gameEye.app.paused })))); }
  (numbers.frames ||= {})[label] = { ...ft, uncapped: cost, cpu: phone ? '4x slower' : 'normal' };
  log('frames', label, JSON.stringify(numbers.frames[label]));
}
/** a camera on a lot of Hearthstead from `back` metres out in front of its door, looking at it */
async function lotView(name, lot, back = 18, far = 1.2) {
  await ev(([lot, back, far]) => { const A = window.gameEye.app, P = A.play, L = A.homestead.lotAt(lot); const x = L.x + L.door[0] * back, z = L.z + L.door[1] * back, yaw = Math.atan2(-L.door[0], -L.door[1]); P.teleport(x, z); P.hero.facing = yaw; P.cam.snap({ x, y: P.heightAt(x, z), z }, yaw + Math.PI); P.cam.zoom?.(far); }, [lot, back, far]);
  await wait(4500); await shot(name);
}
/** a home-town helper: every material kind of a tier in the satchel */
const giveMats = (tier, n) => ev(([tier, n]) => { const A = window.gameEye.app; A.char.gold = Math.max(A.char.gold || 0, 50000); const g = A.char.fw.gather ||= { mats: {}, xp: {}, taken: {} }; g.mats ||= {}; for (const k of ['wood', 'ore', 'herb', 'crystal', 'hide']) g.mats[k + tier] = (g.mats[k + tier] || 0) + n; }, [tier, n]);
/** the builders' clock moved on: every started project of the next tier finished */
const fastBuild = () => ev(() => { const A = window.gameEye.app, h = A.char.fw.homestead; for (const r of Object.values(h.projects)) if (r.startedAt) r.startedAt -= 1e7; A.homestead.frame(5); });
async function homeView(name, at = null, yaw = Math.PI, far = 1.6) {
  await ev(([at, yaw, far]) => { const A = window.gameEye.app, P = A.play, t = A.homestead.home; const [x, z] = at || [t.x, t.z + 50]; P.teleport(x, z); P.hero.facing = yaw; P.cam.snap({ x, y: P.heightAt(x, z), z }, yaw + Math.PI); P.cam.zoom?.(far); }, [at, yaw, far]);
  await wait(4500); await shot(name);
}

async function boot(cls = 'warrior', lvl = 14) {
  await page.goto('http://localhost:8401/prototypes/farwilds/');
  await ev(() => { localStorage.removeItem('farwilds.save'); localStorage.removeItem('farwilds.profile'); });
  await page.goto(`http://localhost:8401/prototypes/farwilds/?go=play&cls=${cls}&seed=${seed}&lvl=${lvl}`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  await wait(2500);
  await ev(() => { const A = window.gameEye.app; A.play.hero.maxHp = A.play.hero.hp = 99999; });
}

try {
  await boot('mage', 14);
  // ---------------------------------------------------------------- carry-overs: marks, plates, frame
  if (want('carry')) {
    await fightSpot();
    await spawnPack([['goblin_warrior', 14], ['goblin_warrior', 14], ['goblin_warrior', 14], ['orc_grunt', 14], ['barn_rat', 14], ['goblin_warrior', 14], ['barn_rat', 14]], 8);
    await wait(1500);
    const pl = await ev(() => { const all = [...document.querySelectorAll('.fw-plate')]; return { all: all.length, whole: all.filter(e => !e.classList.contains('fw-pmini')).length, mini: all.filter(e => e.classList.contains('fw-pmini')).length }; });
    check('plates in a pack: only the nearest few whole, the rest small chips', pl.all >= 5 && pl.whole <= (phone ? 3 : 5) + 1 && pl.mini >= 1, pl);
    await shot('01-plates-pack');
    await ev(() => { const P = window.gameEye.app.play; P.impacts.clear(); P.charge.set(1); P.hero.mp = P.hero.maxMp; });
    await wait(200);
    await press('[data-a=ult]', 80);
    let mk = 0; for (let i = 0; i < 40 && !mk; i++) { await wait(100); mk = await ev(() => window.gameEye.app.play.impacts.state().marks); }
    await wait(500); mk = await ev(() => window.gameEye.app.play.impacts.state().marks);
    // (the fight's own spells leave marks too: the Ultimate's ring alone, on a clean patch with nobody near)
    await clearMonsters(); await ev(() => window.gameEye.app.play.impacts.clear()); await wait(300);
    await ev(() => { const P = window.gameEye.app.play, h = P.hero; P.impacts.ultimate([h.x + 3, h.z + 3], P.rowOf(P.loadout.ult, 'hero')); }); await wait(300);
    const ringOnly = await ev(() => window.gameEye.app.play.impacts.state().marks);
    check('the Ultimate leaves a ring of cracks and three small burns (no black smear)', ringOnly >= 2 && ringOnly <= 4 && mk > 0, { marks: mk, ringOnly });
    await ev(() => { const P = window.gameEye.app.play, h = P.hero; P.cam.snap({ x: h.x, y: P.heightAt(h.x, h.z), z: h.z }, h.facing + Math.PI); });
    await clearMonsters(); await wait(600);
    await shot('02-ultimate-marks');
    await wait(7000); await shot('03-ultimate-marks-cooled');
  }
  if (want('frames')) {
    await fightSpot(); await wait(800);
    await frames('wilds, no fight (F5)');
    await spawnPack([['goblin_warrior', 14], ['goblin_warrior', 14], ['orc_grunt', 14], ['barn_rat', 14]], 8);
    await wait(600);
    await frames('fight (F5)', true);
    await clearMonsters();
    if (phone) check('the phone fight frame (CPU 4× slower) is near 35 ms', numbers.frames['fight (F5)'].median <= 40, numbers.frames['fight (F5)']);
  }

  // ---------------------------------------------------------------- gathering
  if (want('gather')) {
    await fightSpot(); await wait(2500);
    const n = await ev(() => { const P = window.gameEye.app.play, h = P.hero; const list = P.gather.nodesNear().filter(n => n.kind === 'ore' || n.kind === 'crystal').sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z)); return list[0] || P.gather.nodesNear()[0] || null; });
    check('nodes stand on the land near you', !!n, n);
    if (n) {
      await standAt(n.x - 1.8, n.z, 1, 0); await wait(1200);
      const st = await ev(() => ({ g: window.gameEye.app.play.gather.state(), word: document.querySelector('[data-attacklabel]')?.textContent, tag: [...document.querySelectorAll('.fw-npctag')].map(e => e.textContent) }));
      check('a node in reach: its name over it and the Attack button says what it does', st.g.target?.id === n.id && (phone ? /Mine|Cut|Pick/.test(st.word) : true) && st.tag.length > 0, st);
      await shot('04-node-in-reach');
      const before = await ev(() => ({ ...window.gameEye.app.char.fw.gather.mats }));
      for (let i = 0; i < 8; i++) { await press('[data-a=attack]', 70); await wait(250); }
      const after = await ev(() => ({ mats: { ...window.gameEye.app.char.fw.gather.mats }, xp: { ...window.gameEye.app.char.fw.gather.xp }, gone: !window.gameEye.app.play.gather.nodesNear().some(x => x.id === window.__n) }));
      const got = Object.keys(after.mats).some(k => (after.mats[k] || 0) > (before[k] || 0));
      check('blows on the node give its material and skill', got && Object.values(after.xp).some(v => v > 0), after);
      await shot('05-node-gathered');
    }
    // a tree, felled by Tree Kit
    const tr = await ev(() => { const P = window.gameEye.app.play, W = window.gameEye.app.world, h = P.hero; for (let r = 4; r < 120; r += 4) for (let a = 0; a < 6.28; a += 0.5) { const t = W.view.trees.find?.(h.x + Math.cos(a) * r, h.z + Math.sin(a) * r, 3); if (t && t.h > 6) return { id: t.id, x: t.x, z: t.z, h: t.h }; } return null; });
    check('a tree near you to fell', !!tr, tr);
    if (tr) {
      await clearMonsters();
      await standAt(tr.x - 1.6, tr.z, 1, 0); await wait(1200);
      const w0 = await ev(() => Object.entries(window.gameEye.app.char.fw.gather.mats).filter(([k]) => k.startsWith('wood')).reduce((s, [, v]) => s + v, 0));
      let felled = false;
      for (let i = 0; i < 10 && !felled; i++) { await press('[data-a=attack]', 70); await wait(380); if (i === 1) await shot('06-tree-chopping'); felled = await ev(() => Object.entries(window.gameEye.app.char.fw.gather.mats).filter(([k]) => k.startsWith('wood')).reduce((s, [, v]) => s + v, 0)) > w0; }
      check('a tree felled by Attack gives wood (Tree Kit felling)', felled);
      await wait(2200); await shot('07-tree-felled');
    }
    // a beast beaten → skinned
    await clearMonsters();
    const sk = await ev(() => { const P = window.gameEye.app.play, h = P.hero; P.gather.onKill({ id: 'wolfx', x: h.x + 1.5, z: h.z, family: 'wolf', defId: 'grey_wolf', name: 'Grey wolf' }); return P.gather.state().bodies; });
    await wait(400);
    const h0 = await ev(() => Object.entries(window.gameEye.app.char.fw.gather.mats).filter(([k]) => k.startsWith('hide')).reduce((s, [, v]) => s + v, 0));
    for (let i = 0; i < 4; i++) { await press('[data-a=attack]', 70); await wait(380); }
    const h1 = await ev(() => Object.entries(window.gameEye.app.char.fw.gather.mats).filter(([k]) => k.startsWith('hide')).reduce((s, [, v]) => s + v, 0));
    check('a beaten beast is skinned for hide', sk === 1 && h1 > h0, { bodies: sk, h0, h1 });
    await ev(() => window.gameEye.app.act('materials')); await wait(700);
    const mt = await winText();
    check('☰ Materials: the five skills and what you carry', /Woodcutting/.test(mt) && /Mining/.test(mt) && /Skinning/.test(mt) && /log/i.test(mt), mt.slice(0, 200));
    await shot('08-materials'); await closeAll();
  }

  // ---------------------------------------------------------------- crafting at a smith
  if (want('craft')) {
    await giveMats(0, 40); await giveMats(1, 40);
    await ev(() => window.gameEye.app.openStation('forge', window.gameEye.app.homestead.home)); await wait(700);
    await tap('[data-tier="1"]'); await tap('[data-recipe="sword"]');
    await shot('09-forge');
    const bag0 = await ev(() => window.gameEye.app.char.bag.length);
    await tap('[data-make]'); await wait(500);
    const made = await ev(() => { const it = window.gameEye.app.char.bag.at(-1); return { n: window.gameEye.app.char.bag.length, name: it?.name, rarity: it?.rarity, ilvl: it?.ilvl, crafted: it?.crafted }; });
    check('the forge makes a sword of the chosen tier into the bag (never plain)', made.n === bag0 + 1 && made.crafted?.tier === 1 && made.rarity !== 'normal' && made.ilvl >= 13, made);
    await shot('10-forge-made');
    await tap('[data-group="armour"]'); await tap('[data-recipe="heavy_chest"]'); await shot('11-forge-armour');
    await closeAll();
    await ev(() => window.gameEye.app.openStation('alchemy', window.gameEye.app.homestead.home)); await wait(600);
    await tap('[data-recipe="healing"]');
    const why = await ev(() => document.querySelector('.fw-stationwin .fw-why')?.textContent || '');
    check('the apothecary waits for Hearthstead to build one', /apothecary/i.test(why), why);
    await closeAll();
  }

  // ---------------------------------------------------------------- the home town grows
  if (want('home')) {
    await clearMonsters();
    const steward = await ev(() => window.gameEye.app.town.posts.find(p => p.kind === 'steward'));
    check('a steward stands in Hearthstead', !!steward, steward);
    await homeView('12-hamlet-tier1');
    await standAt(steward.x + 1.5, steward.z + 1.5, -1, -1); await wait(2500);
    const use = await ev(() => window.gameEye.app.town.reach?.label);
    check('Use near the steward talks to them', /Steward/.test(use || ''), use);
    await ev(() => { const A = window.gameEye.app; A.openPost(A.town.posts.find(p => p.kind === 'steward'), A.homestead.home); }); await wait(700);
    await shot('13-steward-claim');
    await tap('[data-claim]'); await wait(800);
    const sites = await ev(() => window.gameEye.app.homestead.state());
    check('claimed: the next tier\'s lots are staked out as building sites', sites.claimed && Object.keys(sites.sites).length === 3, sites);
    await giveMats(0, 80); await ev(() => { window.gameEye.app.char.gold = 99999; });
    await ev(() => window.gameEye.app.windows.find('steward')?.render()); await wait(300);
    await shot('14-steward-projects');
    await tap('[data-fund="apothecary"]'); await wait(400); await tap('[data-fund="cottages-1"]'); await wait(600);
    const fund = await ev(() => window.gameEye.app.homestead.state().sites);
    check('funded: the builders start (stage 1, stakes)', Object.values(fund).every(v => v >= 1), fund);
    await shot('15-steward-building');
    await closeAll();
    // the site goes up: frame and scaffold, then finished
    const lot = await ev(() => { const A = window.gameEye.app, t = A.homestead.home; return [t.x + 30, t.z - 2]; });
    await ev(() => { const h = window.gameEye.app.char.fw.homestead; for (const r of Object.values(h.projects)) if (r.startedAt) r.startedAt = Date.now() - 50000; window.gameEye.app.homestead.frame(5); });
    await lotView('16-site-frame-scaffold', 'clinic');
    const st3 = await ev(() => window.gameEye.app.homestead.state().sites.clinic);
    check('the apothecary\'s site at the frame and scaffold stage', st3 === 3, st3);
    await fastBuild(); await wait(800);
    const t2 = await ev(() => ({ s: window.gameEye.app.homestead.state(), posts: window.gameEye.app.town.posts.filter(p => p.town === window.gameEye.app.homestead.home.id).map(p => p.post) }));
    check('both projects built: Hearthstead is a village (tier 2), the apothecary works there', t2.s.tier === 2 && t2.posts.includes('herbalist') && t2.s.opened.stations.includes('alchemy'), t2);
    await lotView('17-village-tier2-apothecary', 'clinic', 20);
    // a draught at the apothecary, drunk from the belt
    await ev(() => { const A = window.gameEye.app; A.openPost(A.town.posts.find(p => p.post === 'herbalist'), A.homestead.home); }); await wait(700);
    await tap('[data-tier="0"]'); await tap('[data-recipe="healing"]'); await tap('[data-make]'); await wait(300); await tap('[data-make]'); await wait(300);
    await shot('18-apothecary');
    await closeAll(); await wait(500);
    const belt = await ev(() => ({ shown: !document.querySelector('[data-belt]').hidden, n: document.querySelector('[data-beltn]').textContent }));
    check('draughts on the belt: the flask by the frame shows them', belt.shown && Number(belt.n) >= 4, belt);
    await ev(() => { const h = window.gameEye.app.play.hero; h.hp = Math.round(h.maxHp * 0.3); });
    const hp0 = await ev(() => window.gameEye.app.play.hero.hp);
    await press('[data-belt]'); await wait(400);
    const hp1 = await ev(() => window.gameEye.app.play.hero.hp);
    check('the flask drinks a draught: health back', hp1 > hp0, { hp0, hp1 });
    await shot('19-drink');
    // on to a town
    await giveMats(2, 300);
    for (const tier of [3, 4, 5]) {
        await ev(() => { const A = window.gameEye.app; A.openPost(A.town.posts.find(p => p.kind === 'steward'), A.homestead.home); }); await wait(500);
      for (let k = 0; k < 4; k++) { const b = await page.$('[data-fund]:not([disabled])'); if (!b) break; await b.click(); await wait(300); }
      if (tier === 3) await shot('20-steward-tier3');
      await closeAll(); await fastBuild(); await wait(600);
    }
    const t5 = await ev(() => ({ s: window.gameEye.app.homestead.state(), posts: window.gameEye.app.town.posts.filter(p => p.town === window.gameEye.app.homestead.home.id).map(p => p.post) }));
    check('Hearthstead grows to a town (tier 5): tannery, workshop, stable, tower, chapel and their people', t5.s.tier === 5 && ['tanner', 'carpenter', 'trader', 'spellwright', 'chaplain'].every(p => t5.posts.includes(p)), t5);
    await lotView('21-town-tier5-tower', 'mage-tower', 26, 1.5);
    await lotView('22-town-tier5-chapel', 'chapel', 26, 1.5);
    await lotView('22b-town-tier5-stable', 'stable', 22, 1.3);
    await lotView('22c-town-tier5-workshop', 'workshop', 22, 1.3);
    await ev(() => { const A = window.gameEye.app; A.openPost(A.town.posts.find(p => p.post === 'trader'), A.homestead.home); }); await wait(600); await shot('23-trader'); await closeAll();
    await ev(() => { const A = window.gameEye.app; A.openPost(A.town.posts.find(p => p.post === 'chaplain'), A.homestead.home); }); await wait(500); await tap('[data-bless]');
    const bl = await ev(() => window.gameEye.app.char.fw.homestead.blessUntil > Date.now());
    check('the chapel blesses', bl); await shot('24-chapel'); await closeAll();
    await ev(() => { const A = window.gameEye.app; A.openPost(A.town.posts.find(p => p.post === 'carpenter'), A.homestead.home); }); await wait(600);
    await tap('[data-group="travel"]'); await tap('[data-recipe="glider-silk"]'); await tap('[data-make]'); await wait(300);
    const tg = await ev(() => window.gameEye.app.char.fw.craft?.travel?.glider);
    check('the workshop makes travel gear (glider silk)', tg != null, tg); await shot('25-workshop-travel'); await closeAll();
  }

  // ---------------------------------------------------------------- biome sets
  if (want('sets')) {
    await fightSpot();
    const p = await ev(async () => { const A = window.gameEye.app, P = A.play, h = P.hero; const { makeSetPiece } = await import('./js/rules/sets.js'); const it = makeSetPiece(A.rules, A.D, 'hearthguard_chest', A.char.level, P.world.rng); P.drops.add({ item: it }, { x: h.x + 1, z: h.z }); return it.name; });
    await ev(() => { const P = window.gameEye.app.play, d = P.drops.list().at(-1); if (d) P.teleport(d.x, d.z); });
    let found0 = false; for (let i = 0; i < 30 && !found0; i++) { await wait(200); found0 = await ev(() => window.gameEye.app.char.bag.some(i => i.setId === 'hearthguard')); }
    const dbg = await ev(() => ({ drops: window.gameEye.app.play.drops.list().map(d => [Math.round(d.x - window.gameEye.app.play.hero.x), Math.round(d.z - window.gameEye.app.play.hero.z), d.t]), bag: window.gameEye.app.char.bag.length, paused: window.gameEye.app.paused }));
    log('set drop', JSON.stringify(dbg));
    const found = await ev(() => ({ bag: window.gameEye.app.char.bag.some(i => i.setId === 'hearthguard'), found: Object.keys(window.gameEye.app.char.fw.setsFound || {}) }));
    check('a set piece picked up counts for the Collection', found.bag && found.found.includes('hearthguard_chest'), { p, ...found });
    await ev(() => { const A = window.gameEye.app; A.bag.open(A.char.bag.find(i => i.setId).id); }); await wait(700);
    const card = await winText();
    check('its card names the set and the 2 / 4 piece bonuses', /Hearthguard set/.test(card) && /2 pieces/.test(card) && /4 pieces/.test(card), card.slice(0, 300));
    await shot('26-set-card'); await closeAll();
    await ev(() => window.gameEye.app.act('collection')); await wait(700);
    const co = await winText();
    check('☰ Collection: every land\'s sets', /Hearthguard/.test(co) && /Meadowcall/.test(co) && /1 \/ 4 found/.test(co), co.slice(0, 200));
    await shot('27-collection');
    await tap('[data-ring="highcold"]'); await shot('28-collection-highcold'); await closeAll();
  }

  // ---------------------------------------------------------------- spellcrafting
  if (want('spell')) {
    await standAt(...(await ev(() => { const t = window.gameEye.app.homestead.home; return [t.x, t.z + 8]; })), 0, 1); await wait(1500);
    await ev(() => { window.gameEye.app.char.gold = Math.max(window.gameEye.app.char.gold || 0, 5000); window.gameEye.app.openSpellcraft(window.gameEye.app.homestead.home); }); await wait(800);
    await tap('[data-delivery="nova"]'); await tap('[data-element="lightning"]'); await tap('[data-effect="zap"]'); await tap('[data-flourish="5"]');
    await shot('29-spellcraft');
    await tap('[data-make]'); await wait(500); await tap('[data-put="tap"]'); await wait(400);
    const sc = await ev(() => { const A = window.gameEye.app, P = A.play; return { tap: P.loadout.tap, look: P.fx.kit.visualFor(P.loadout.tap)?.visual || '', name: A.rules.spells.fwcraft_1?.base?.name }; });
    check('a shaped spell on Skill tap, drawn by the Spell Kit from its parts', sc.tap === 'fwcraft_1' && /^parts:nova\.lightning/.test(sc.look), sc);
    await shot('30-spellcraft-made'); await closeAll();
    await fightSpot();
    await spawnPack([['goblin_warrior', 14], ['goblin_warrior', 14], ['barn_rat', 14]], 3);
    await ev(() => { const P = window.gameEye.app.play; window.__scHits = 0; const w = P.world; window.__scT = setInterval(() => { P.hero.mp = P.hero.maxMp; }, 200); });
    await ev(() => { const P = window.gameEye.app.play; P.act('skill', 'down'); P.act('skill', 'up'); });
    await wait(450); await shot('31-spell-cast'); await wait(800);
    const hit = await ev(() => { const P = window.gameEye.app.play; clearInterval(window.__scT); return P.S.cooldowns.fwcraft_1 > 0; });
    check('the shaped spell is cast in a fight (its wait starts)', hit);
    await clearMonsters();
  }
  check('no sideways scroll', !(await sideways()));
} catch (e) {
  check('the look ran to the end', false, e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | '));
  await shot('zz-error').catch(() => {});
}
check('0 console errors', errors.length === 0, errors.slice(0, 6));
writeFileSync(`${out}/look-${tag}.json`, JSON.stringify({ results, numbers, errors }, null, 1));
log(`${results.filter(r => r.ok).length}/${results.length} passed`);
await browser.close();
process.exit(results.every(r => r.ok) ? 0 : 1);
