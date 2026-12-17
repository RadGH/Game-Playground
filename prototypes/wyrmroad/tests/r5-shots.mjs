// R5 as pictures (owner 2026-12-16: "All the placeholder art should be improved and replaced with real assets"):
// desktop + phone in the real play screen — the bosses and foes on their new bodies (Maud, Corwen, Marrow, Orsolya,
// Sabel, Gloomwing and the Wingspawn bats, the Bronze Warden, the Lantern Golem, hound / elemental / stoneling
// recolours), a squad of Model Library troops in their variants, the road's kit props (crate, loot sack, food) and the
// road weapons on the ground / in the hand / thrown, every class spell and the charm spells on the Spell Kit, boss areas,
// and the hip props hanging (a close shot after a walk and a stop). Fails on any console error. Pictures in
// tests/shots/<out>/ (git-ignored). The bag / Peddler / creator icons: tests/gear-shots.mjs --out r3-r5/ui.
//   node prototypes/wyrmroad/tests/r5-shots.mjs [desktop|phone|both] [--part bosses,squads,props,spells,zones,hip] [--base …] [--out r3-r5]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData } from '../tools/botrun.mjs';
import { newHero, freshSave, SAVE_KEY } from '../js/save.js';
import { chapterGear, rollItem } from '../js/sim/items.js';
import { rng } from '../js/sim/rng.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = k => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const pick = args.find(a => ['desktop', 'phone', 'both'].includes(a)) || 'both';
const views = pick === 'both' ? ['desktop', 'phone'] : [pick];
const BASE = (arg('--base') || 'http://localhost:8401').replace(/\/$/, '');
const OUT = join(HERE, 'shots', arg('--out') || 'r3-r5'); mkdirSync(OUT, { recursive: true });
const PARTS = (arg('--part') || 'bosses,squads,props,spells,zones,hip').split(',');
const data = loadData();

function makeSave() {
  const s = freshSave();
  const mk = (name, cls, off) => {
    const h = newHero(data, { name, cls }); h.level = 12; h.xp = data.classes.levels[11];
    h.story.done = data.chapters.chapters.map(c => c.id); h.story.reached = 6;
    h.gear = chapterGear(data.items, cls, 4, 'rare');
    if (off) h.gear.offhand = rollItem(data.items, { base: off, rarity: 'rare', rand: rng(3) });
    return h;
  };
  // the Arcanist wears a tome at the hip, the Warden a censer: the hanging props
  const focus = data.items.items.find(b => b.slot === 'offhand' && b.cls.includes('arcanist') && b.look?.hip)?.id;
  const censer = data.items.items.find(b => b.slot === 'offhand' && b.cls.includes('warden') && b.offKind === 'censer')?.id;
  s.heroes.push(mk('Odile', 'arcanist', focus), mk('Brannock', 'vanguard'), mk('Corra', 'duelist'), mk('Hollis', 'warden', censer));
  s.lastHero = s.heroes[0].id; s.playedAt = 1;
  return s;
}

const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
for (const view of views) {
  const phone = view === 'phone';
  const ctx = await b.newContext({ viewport: phone ? { width: 390, height: 780 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${view} page: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)/.test(m.text())) errors.push(`${view} console: ${m.text().slice(0, 300)}`); });
  let n = 0;
  const shot = async (name, wait = 600) => { await page.waitForTimeout(wait); const f = join(OUT, `${view}-${String(++n).padStart(2, '0')}-${name}.png`); await page.screenshot({ path: f }); console.log('shot', f); };
  const save = makeSave();
  await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem('r5Shots')) { localStorage.clear(); localStorage.setItem(k, v); sessionStorage.setItem('r5Shots', '1'); } }, [SAVE_KEY, JSON.stringify(save)]);
  await page.goto(`${BASE}/prototypes/wyrmroad/`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
  const set = (fn, a = null) => page.evaluate(fn, a);
  await set(() => window.gameEye.app.setSetting('keys', 'kb'));   // keys only: J Light, K Heavy, L Spell / Action
  /** Into a chapter (k heroes: the rest bots), screen locked, the street cleared, heroes tough and still. */
  const inPlay = async (chapter, k = 1, heroIndex = 0) => {
    await set(async ([ch, k2, hi]) => {
      const app = window.gameEye.app, { soloParty, COLORS } = await import('./js/ui/party.js');
      const hs = app.save.heroes, lead = hs[hi];
      const party = soloParty(lead);
      for (let i = 1; i < k2; i++) party.push({ pid: 'p' + (i + 1), device: 'bot', heroId: null, color: COLORS[i], bot: hs[(hi + i) % hs.length] });
      app.party = party; app.go('play', { chapter: ch, party, leadId: lead.id });
    }, [chapter, k, heroIndex]);
    await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().phase, null, { timeout: 90000 });
    await page.waitForFunction(() => { const c = document.querySelector('.wr-stage-cover'); return c && c.hidden; }, null, { timeout: 180000 });
    await page.waitForTimeout(1500);
    await set(() => {
      const G = window.gameEye.app.session.G;
      G.foes = G.foes.filter(f => f.team === 0); G.phase = 'fight'; G.sqList = []; G.waveI = 0; G.T = { ...G.T, squadNext: 99 }; G.waveTime = 99;
      G.secI = Math.min(G.secI, G.ch.sections.length - 2); G.camX = G.ch.sections[G.secI].at;
      G.heroes.forEach((h, i) => { h.x = G.camX - 2.5 - i * 0.9; h.z = [0.3, -0.9, 1.3, -1.7][i]; h.dir = 1; });
      // nobody falls while the pictures are taken: everyone is healed back up every tenth of a second (real health bars)
      clearInterval(window.__r5heal); window.__r5heal = setInterval(() => { const g = window.gameEye.app.session?.G; if (!g) return; for (const o of [...g.heroes, ...g.foes]) if (o.state !== 'dead' && o.hp > 0) o.hp = o.max; }, 100);
    });
  };
  /** Foes of these kinds in front of the heroes, tough, facing them. */
  const foes = (kinds, { tough = true, freeze = false } = {}) => set(async ([K, T, F]) => {
    const { spawnFoe } = await import('./js/sim/brawl.js');
    const G = window.gameEye.app.session.G;
    K.forEach((k, i) => { const f = spawnFoe(G, k, G.camX + 1.5 + i * 2.6, [0.2, -1.2, 1.2, -0.4, 0.8][i % 5]); if (f) { f.dir = -1; if (T) f.max = f.hp = f.max * 30; if (F) f.freezeT = 0; f.state = 'idle'; } });
  }, [kinds, tough, freeze]);

  // ---- 1. bosses and foes on their new bodies
  if (PARTS.includes('bosses')) {
    for (const [ch, list] of [['thornwood', ['maud', 'corwen']], ['underway', ['gloomwing', 'marrow', 'wingspawn']], ['kiln', ['sabel', 'golem_boss', 'wisp']], ['kingsway', ['orsolya', 'bronze_warden', 'hound']], ['spine', ['wyrmling', 'hound', 'wisp']]]) {
      await inPlay(ch);
      await foes(list);
      await shot(`bosses-${list.join('-')}`, 2600);
    }
  }
  // ---- 2. a squad of Model Library troops in their variants (footpads, acolytes, shades)
  if (PARTS.includes('squads')) {
    await inPlay('thornwood');
    await foes(['footpad', 'footpad', 'footpad', 'footpad', 'footpad', 'knifer'], { tough: true });
    await shot('squad-footpads-variants', 2200);
    await inPlay('brokenreach');
    await foes(['shade', 'shade', 'shade', 'shade', 'hollowborn'], { tough: true });
    await shot('squad-shades-zombies-skeletons', 2200);
    await inPlay('saltmere');
    await foes(['acolyte', 'acolyte', 'acolyte', 'guard', 'crossbow'], { tough: true });
    await shot('squad-acolytes', 2200);
  }
  // ---- 3. the road's props: crate, loot sack, food, road weapons (ground, hand, thrown)
  if (PARTS.includes('props')) {
    await inPlay('millbrook', 2);
    await set(() => {
      const G = window.gameEye.app.session.G, x = G.camX;
      const P = (o, dx, dz) => G.props.push({ id: G.nextId++, x: x + dx, z: dz, ...o });
      P({ type: 'crate', hp: 1, broken: false }, -1, -1.6); P({ type: 'gold', amount: 20 }, 0.6, -1.4);
      ['bread', 'apple', 'roast', 'pie'].forEach((k, i) => P({ type: 'food', kind: k }, 1.8 + i * 1.1, 1.2));
      ['pitchfork', 'log', 'anchor', 'candelabra', 'scale', 'chain'].forEach((k, i) => P({ type: 'weapon', pickup: k }, -1 + i * 1.3, 0.1 + (i % 2) * 0.9));
      G.heroes.forEach(h => { h.x = x - 5; });
    });
    await shot('props-crate-gold-food-road-weapons', 1800);
    for (const [k, name] of [['log', 'mossy-log'], ['anchor', 'anchor'], ['candelabra', 'candelabra'], ['scale', 'wyrm-scale'], ['chain', 'chain'], ['pitchfork', 'pitchfork']]) {
      await set(([pk]) => { const G = window.gameEye.app.session.G, P = G.data.chapters.pickups[pk]; G.heroes[0].pickup = { id: pk, uses: P.uses }; G.heroes[0].x = G.camX - 1; }, [k]);
      await shot(`road-weapon-in-hand-${name}`, 1500);
    }
    await foes(['thug'], { tough: true });
    await page.keyboard.down('KeyK'); await page.waitForTimeout(60); await page.keyboard.up('KeyK');   // Heavy with a road weapon: a throw
    await shot('road-weapon-thrown', 180);
    await set(async () => { const G = window.gameEye.app.session.G; const { deal } = await import('./js/sim/brawl.js'); const c = G.props.find(p => p.type === 'crate' && !p.broken); if (c) { c.broken = true; G.events.push({ type: 'crate', x: c.x, z: c.z }); } });
    await shot('crate-planks', 250);
  }
  // ---- 4. every class spell and the charm spells (Spell Kit)
  if (PARTS.includes('spells')) {
    const cast = async (spell, name, { hero = 0, waits = [450, 700] } = {}) => {
      await set(([sp, hi]) => { const G = window.gameEye.app.session.G; const h = G.heroes[hi]; h.spell = sp; h.charge = 0; h.chan = null; h.state = 'idle'; G.heroes.forEach((o, i) => { if (i !== hi) o.x = G.camX - 7; }); h.x = G.camX - 1.5; h.z = 0; h.dir = 1; }, [spell, hero]);
      await page.keyboard.down('KeyL'); await page.waitForTimeout(80);
      if (spell !== 'iron_gale') await page.keyboard.up('KeyL');
      await shot(`spell-${name}-a`, waits[0]);
      await shot(`spell-${name}-b`, waits[1]);
      if (spell === 'iron_gale') await page.keyboard.up('KeyL');
      await page.waitForTimeout(1400);
    };
    await inPlay('saltmere');
    await foes(['footpad', 'footpad', 'thug', 'footpad'], { tough: true });
    await page.waitForTimeout(1200);
    for (const [sp, name] of [['ground_slam', 'ground-slam'], ['shadow_step', 'shadow-step'], ['fire_bolt', 'fireball'], ['holy_light', 'holy-light'], ['iron_gale', 'iron-gale'], ['blade_fan', 'blade-fan'], ['frost_ring', 'frost-ring'], ['meteor', 'meteor'], ['smite', 'smite'], ['sanctuary', 'sanctuary'], ['hundred_cuts', 'hundred-cuts'], ['iron_skin', 'iron-skin']]) {
      await cast(sp, name, { waits: sp === 'meteor' ? [600, 650] : sp === 'hundred_cuts' ? [500, 600] : [380, 650] });
    }
  }
  // ---- 5. boss areas (roots, embers, green fire, glass, a falling volley)
  if (PARTS.includes('zones')) {
    await inPlay('underway');
    await foes(['gloomwing'], { tough: true });
    await set(async () => {
      const { addZone, addHazard } = await import('./js/sim/brawl.js');
      const G = window.gameEye.app.session.G, f = G.foes.find(o => o.kind === 'gloomwing'), x = G.camX;
      addZone(G, f, { x: x - 1, z: 0.5, r: 1.4, delay: 0.9, def: { dmg: 0, look: 'roots' }, pw: 0, team: 1 });
      addZone(G, f, { x: x + 1.6, z: -0.8, r: 1.4, delay: 1.1, def: { dmg: 0, look: 'roots' }, pw: 0, team: 1 });
      addHazard(G, f, { x: x + 3.5, z: 1, r: 1.3, def: { dmg: 0, look: 'greenfire', time: 4 }, pw: 0, team: 1 });
    });
    await shot('zones-roots-warn', 500);
    await shot('zones-roots-hit-greenfire', 650);
    await inPlay('ashfall');
    await set(async () => {
      const { addZone, addHazard } = await import('./js/sim/brawl.js');
      const G = window.gameEye.app.session.G, x = G.camX, f = G.heroes[0];
      addZone(G, { id: -1, team: 1 }, { x: x + 1, z: 0, r: 2.4, delay: 0.7, def: { dmg: 0, look: 'molten' }, pw: 0, team: 1 });
      addHazard(G, { id: -1, team: 1 }, { x: x - 2, z: -0.6, r: 1.6, def: { dmg: 0, look: 'embers', time: 4 }, pw: 0, team: 1 });
    });
    await shot('zones-molten-embers', 900);
  }
  // ---- 6. the hip props hang: a tome at the Arcanist's hip, a censer at the Warden's (walk, stop, close up)
  if (PARTS.includes('hip')) {
    for (const [hi, who] of [[0, 'arcanist-tome'], [3, 'warden-censer']]) {
      await inPlay('millbrook', 1, hi);
      // walk right, then turn and walk left (the left hip — where it hangs — faces the camera), then stop
      await page.keyboard.down('KeyD'); await page.waitForTimeout(900); await page.keyboard.up('KeyD');
      await page.keyboard.down('KeyA'); await page.waitForTimeout(700); await page.keyboard.up('KeyA');
      await set(() => {
        const app = window.gameEye.app, G = app.session.G, h = G.heroes[0], v = app.view;
        v.setShot({ pos: [h.x - 0.4, 1.15, h.z + 2.4], target: [h.x, 0.8, h.z], fov: 34 });
      });
      await shot(`hip-${who}-stopping`, 150);
      await shot(`hip-${who}-settled`, 1600);
      await set(() => window.gameEye.app.view.setShot(null));
    }
  }
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  if (wide) errors.push(`${view}: the page scrolls sideways`);
  await ctx.close();
}
await b.close();
if (errors.length) { console.log('ERRORS\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('no console errors');
