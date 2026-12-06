// Reports #272 / #273 (owner 2026-12-05: "against a dragon … spells are too weak, mana runs out the whole time, attacks
// seem to do nothing … no viable way to attack the dragon"): a scripted dragon fight, pure node — your company + hero
// against Ashfang and his brood, the hero played by a fair bot (stays near the dragon's track, shoots / swings when it
// is in reach, casts each ability when it can reach, steps out of a fire mark, heals when hurt; troops charge, bows
// hold). It reports how long the dragon lasts, how often it landed, what share of the fight the hero had no mana for
// any ability, and who hurt it how much. tests/dragon.test.mjs pins the goal (data/tuning.json dragonGoal).
//   node prototypes/fellhost/tools/dragon-sim.mjs [--day 8] [--level 4] [--seeds 3]
import { setup } from '../tests/helpers.mjs';
import { createBattle, SIDE_FOE, SIDE_PLAYER, STEP } from '../js/sim/battle.js';
import { createHero } from '../js/sim/hero.js';
import { createDragon } from '../js/sim/dragon.js';
import { fieldBattle } from '../js/sim/field.js';
import { newCompany, heroStats } from '../js/sim/company.js';
import { dragonBattle } from '../js/sim/overworld.js';

/** A typical mid-game company that rides north to fight a dragon (day ~8). */
export const DRAGON_COMPANY = { spearman: 36, bowman: 24, rider: 14, militia: 10 };

export async function dragonFight({ cls = 'stormcaller', level = 4, day = 8, mine = DRAGON_COMPANY, seed = 1, seconds = 300, mount = false, bot = 'fair' } = {}) {
  const { R, T, troops, W } = await setup();
  const c = newCompany({ T, cls }); c.roster = Object.fromEntries(Object.entries(mine).map(([id, n]) => [id, { n, wounded: 0, xp: 0 }]));
  for (let l = 1; l < level; l++) c.hero.xp += T.heroXpPerLevel * l;
  const hs = { ...heroStats(c, T), mount };
  let r = seed * 7919; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const D = dragonBattle({ day, dragonSlain: null }, W, rnd);
  const F = fieldBattle({ company: c, band: D.troops, troops, T, cap: 300, seed, hero: hs });
  const b = createBattle({ ...F.opts });
  const h = createHero(b, { cls: R.byClass[cls], stats: hs, T, overlay: R.overlay });
  const d = createDragon(b, { seed: seed + 11, x: 0, z: 150, hp: D.hp, name: D.name });
  h.setBoss(d);
  for (const g of b.groups) if (g.side === SIDE_PLAYER && !g.hero && !g.def.range) b.order(g.id, 'charge');
  const me = b.hero, A = R.byClass[cls].abilities;
  const ranged = R.byClass[cls].basic === 'ranged';
  let empty = 0, steps = 0, landings = 0, firstLand = null, warns = [], lastBreath = 0;
  const by = { hero: 0, troops: 0 }, kinds = {};
  let heroHits = 0, airHeroHits = 0; const deaths = {};
  for (let k = 0; k < seconds / STEP; k++) {
    if (d.state === 'dead' || !me.alive) break;
    const st = h.state();
    const minCost = Math.min(...st.costs);
    if (st.mana < minCost) empty++;
    steps++;
    const dd = Math.hypot(d.x - me.x, d.z - me.z), to = Math.atan2(d.x - me.x, d.z - me.z);
    const inp = { yaw: to, mx: 0, mz: 0, attack: true, cast: null, dodge: false, aim: null };
    // where to stand: close in on a grounded dragon (melee at its body, casters at ~14 m); under its track in the air
    const want = d.grounded || d.state === 'land' ? (ranged ? 14 : d.bodyR + 1.5) : (ranged ? 16 : 8);
    if (dd > want + 2) { inp.mx = Math.sin(to); inp.mz = Math.cos(to); } else if (dd < want - 3) { inp.mx = -Math.sin(to); inp.mz = -Math.cos(to); }
    // step out of a fire mark that covers you
    for (const w of warns) if (w.at > b.time) {
      const dx = me.x - w.x, dz = me.z - w.z, fx = Math.sin(w.dir), fz = Math.cos(w.dir), along = dx * fx + dz * fz, aside = dx * fz - dz * fx;
      if (along > -2 && along < w.length + 2 && Math.abs(aside) < Math.tan(w.angle) * Math.max(0, along) + 4) { const s = aside >= 0 ? 1 : -1; inp.mx = fz * s; inp.mz = -fx * s; inp.attack = false; }
    }
    // abilities: whatever reaches the dragon now (aimed at it), a heal when hurt
    if (bot === 'fair') for (let q = 0; q < A.length; q++) {
      const a = A[q]; if (st.cds[q] > 0 || st.mana < st.costs[q]) continue;
      if (a.kind === 'heal') { if (st.hp < st.max * 0.6) { inp.cast = q; break; } continue; }
      const low = d.y < 6;
      const reach = a.kind === 'around' ? (a.radius || 5) : a.kind === 'melee' ? (a.reach || 3) : a.kind === 'dash' ? (a.range || 12) : (a.range || 20);
      const air = a.kind === 'chain' || a.kind === 'bolt' || a.kind === 'beam';
      if ((low || air) && dd <= reach + d.bodyR - 0.5) { inp.cast = q; inp.aim = { x: d.x, z: d.z }; break; }
    }
    h.step(inp); b.step(); d.step();
    for (const e of d.drain()) {
      if (e.k === 'land') { landings++; if (firstLand == null) firstLand = b.time; }
      if (e.k === 'warn') warns.push({ ...e, at: b.time + e.seconds });
      if (e.k === 'breath') lastBreath = b.time;
      if (e.k === 'dragon-hit') { by[e.by] = (by[e.by] || 0) + e.dmg; kinds[e.kind] = (kinds[e.kind] || 0) + e.dmg; if (e.by === 'hero') { heroHits++; if (e.air) airHeroHits++; } }
    }
    warns = warns.filter(w => w.at > b.time - 0.5);
    h.drain();
    for (const e of b.drain()) if (e.k === 'die' && b.soldiers[e.i].side === SIDE_PLAYER) deaths[e.kind] = (deaths[e.kind] || 0) + 1;
  }
  const mineLeft = b.soldiers.filter(s => s.side === SIDE_PLAYER && !s.hero && s.alive && !s.fled).length;
  return {
    cls, killed: d.state === 'dead', seconds: Math.round(b.time), hp: D.hp, hpLeft: d.hp, landings, firstLand: firstLand == null ? null : Math.round(firstLand),
    manaEmpty: Math.round(empty / Math.max(1, steps) * 100), heroAlive: me.alive, heroShare: Math.round(by.hero / Math.max(1, by.hero + by.troops) * 100),
    heroHits, airHeroHits, kinds, deaths, mineLeft, mineStart: Object.values(mine).reduce((a, n) => a + n, 0), lastBreath: Math.round(lastBreath),
  };
}

if (process.argv[1] && import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1]).href) {
  const arg = (n, v) => { const i = process.argv.indexOf('--' + n); return i > 0 ? Number(process.argv[i + 1]) : v; };
  const day = arg('day', 8), level = arg('level', 4), seeds = arg('seeds', 3);
  for (const cls of ['stormcaller', 'warrior', 'mage', 'ranger', 'cleric', 'shaman']) for (let seed = 1; seed <= seeds; seed++) {
    const r = await dragonFight({ cls, level, day, seed });
    console.log(cls.padEnd(12), seed, `killed ${r.killed} in ${r.seconds}s (hp ${r.hp}, left ${r.hpLeft})  landings ${r.landings} first ${r.firstLand}s  no-mana ${r.manaEmpty}%  hero share ${r.heroShare}% (${r.heroHits} hits, ${r.airHeroHits} in air)  troops ${r.mineLeft}/${r.mineStart}  hero ${r.heroAlive ? 'up' : 'DOWN'}`, JSON.stringify(r.kinds), 'deaths', JSON.stringify(r.deaths));
  }
}
