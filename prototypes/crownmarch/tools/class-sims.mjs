#!/usr/bin/env node
// R6's class sims (game standards §13.4, the checklist): every class at levels 1, 5, 10, 20, 30 (its points as the bots
// play: a strength class all into the axe, the others turn about between their own skill and the axe — its skills cast the way the bot casts them — js/sim/bot.js heroFight — no items) against
// 1, 2 and 3 foes of the SAME level: the creep each of the five lair tables has at that level, on open meadow, in the
// real sim. Each match runs until one side is down or 120 s. Prints win share, mean time and life left; --json writes
// them (tests/shots/r6/class-sims.json).
//   node prototypes/crownmarch/tools/class-sims.mjs [--classes warrior,ranger] [--levels 1,5,10,20,30] [--json out.json]
import { writeFileSync } from 'node:fs';
import { makeSim, data, STEP } from '../tests/setup.mjs';
import { pickCreep } from '../js/sim/foes.js';
import { xpToNext } from '../js/sim/hero.js';
import { SIDE } from '../js/sim/combat.js';
import { heroFight, botPoint } from '../js/sim/bot.js';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };

/** Ours: what a hero of a level carries in the "geared" sims — the shops' armour, helm and sword (a wand for the classes of
 *  intellect) at about the level's step, and a Greater Healing Potion (3 uses) from level 5. */
export const GEAR = { 1: 0, 5: 1, 10: 3, 20: 5, 30: 7, 50: 9, 90: 11 };
const CASTERS = new Set(['necromancer', 'cleric', 'wizard']);
export function gearFor(cls, L) {
  const st = GEAR[L] ?? Object.entries(GEAR).filter(([l]) => +l <= L).pop()[1];
  if (!st) return [];
  return [{ id: 'armour' + st }, { id: 'helm' + st }, { id: (CASTERS.has(cls) ? 'wand' : 'weapon') + st }, { id: 'heal2', charges: 3 }];
}
export function classSims({ classes = data.heroes.classOrder, levels = [1, 5, 10, 20, 30], counts = [1, 2, 3], secs = 120, tables = [1, 2, 3, 4, 5], gear = false } = {}) {
  const out = [];
  for (const cls of classes) for (const L of levels) for (const n of counts) {
    const res = [];
    for (const t of tables) {
      const kind = pickCreep(data.rules.lairs.tables[t], L);
      const { S, hero, seat } = makeSim({ hero: true, heroClass: cls, heroType: 'freelancer', seed: 11 * L + t, fresh: false, T: { grace: 0, lairs: 0, waves: 0 } });
      const c = S.march.places.crossing.at, g = S.grid;
      const [x, z] = g.centre(g.nearestWalkable(g.cellAt(c[0] + 60, c[1] + 40), 10));
      hero.x = hero.px = x; hero.z = hero.pz = z; hero.hd.safeUntil = 0; hero.hd.lives = 0;
      for (let l = 1; l < L; l++) S.heroes.give(hero, xpToNext(l));
      while (hero.hd.points > 0) S.heroCmd(seat, { t: 'spend', skill: botPoint(hero.hd) });
      if (gear) { gearFor(cls, L).forEach((it, k) => { hero.hd.bag[1 + k] = { id: it.id, charges: it.charges ?? null }; }); S.heroes.apply(hero); }
      hero.hp = hero.maxHp; hero.hd.mana = hero.hd.maxMana;
      S.combat.index();
      const foes = [], far = hero.range > 6 ? hero.range - 2 : 10;
      for (let k = 0; k < n; k++) { const f = S.unit(S.spawn(kind, x + far + k * 1.5, z + (k - 1) * 2, SIDE.CREEPS)); f.level = L; foes.push(f); }
      S.attack([hero.id], foes[0].id); hero.mode = 'idle';
      let tt = 0, casts = 0;
      for (; tt < secs / STEP; tt++) {
        if (tt % 10 === 0 && heroFight(S, seat)) casts++;
        if (hero.state !== 'fight' && tt % 10 === 5) { const f = foes.find(o => !o.dead); if (f) S.attack([hero.id], f.id); }
        S.step(); S.drain();
        if (hero.dead || foes.every(f => f.dead)) break;
      }
      res.push({ kind, won: !hero.dead && foes.every(f => f.dead), secs: Math.round(tt * STEP), lifeLeft: hero.dead ? 0 : Math.round(100 * hero.hp / hero.maxHp), casts, foeLife: foes[0].maxHp, foeDmg: Math.round(foes[0].dmg * 10) / 10, heroLife: Math.round(hero.maxHp), heroDmg: Math.round(hero.dmg) });
    }
    const wins = res.filter(r => r.won).length;
    out.push({ cls, level: L, foes: n, gear: gear ? gearFor(cls, L).map(i => i.id).join(' ') : 'none', wins: `${wins}/${res.length}`, winShare: wins / res.length, meanSecs: Math.round(res.reduce((a, r) => a + r.secs, 0) / res.length), meanLifeLeft: Math.round(res.reduce((a, r) => a + r.lifeLeft, 0) / res.length), meanCasts: Math.round(res.reduce((a, r) => a + r.casts, 0) / res.length * 10) / 10, kinds: [...new Set(res.map(r => r.kind))].join(' '), res });
  }
  return out;
}

if ((process.argv[1] || '').split(String.fromCharCode(92)).join('/').endsWith('tools/class-sims.mjs')) {
  const t0 = Date.now();
  const o = { classes: flag('--classes', data.heroes.classOrder.join(',')).split(','), levels: flag('--levels', '1,5,10,20,30').split(',').map(Number) };
  const bare = classSims(o), geared = classSims({ ...o, gear: true }), rows = [...bare, ...geared];
  for (const r of rows) console.log((r.gear === 'none' ? 'bare  ' : 'geared') + ' ' + `${r.cls.padEnd(11)} level ${String(r.level).padStart(2)} vs ${r.foes}: won ${r.wins}, ${r.meanSecs} s, life left ${r.meanLifeLeft} %, ${r.meanCasts} casts — ${r.kinds}`);
  console.log(`(${Math.round((Date.now() - t0) / 1000)} s)`);
  if (flag('--json', null)) writeFileSync(flag('--json'), JSON.stringify({ bare, geared, gear: GEAR }, null, 1));
}
