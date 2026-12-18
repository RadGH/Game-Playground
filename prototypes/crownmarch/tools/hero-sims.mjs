#!/usr/bin/env node
// R3's hero sims (PLAN §13 / the checklist): the Warrior at levels 1, 5, 10, 15, 20 (every point into one weapon skill,
// as the hero bot plays) against 1, 2 and 3 foes of the SAME level — the creep each of the five lair tables has at that
// level (the Regent's Strength = the hero's level) — on open meadow, in the real sim. Each match: until one side is
// down or 120 s. Prints win share, mean time and life left; --json writes them.
//   node prototypes/crownmarch/tools/hero-sims.mjs [--skill axe] [--levels 1,5,10,15,20] [--json out.json]
import { writeFileSync } from 'node:fs';
import { makeSim, data, STEP } from '../tests/setup.mjs';
import { pickCreep } from '../js/sim/foes.js';
import { xpToNext } from '../js/sim/hero.js';
import { SIDE } from '../js/sim/combat.js';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };

export function heroSims({ skill = 'axe', levels = [1, 5, 10, 15, 20], counts = [1, 2, 3], secs = 120 } = {}) {
  const out = [];
  for (const L of levels) for (const n of counts) {
    const res = [];
    for (let t = 1; t <= 5; t++) {
      const kind = pickCreep(data.rules.lairs.tables[t], L);
      const { S, hero, seat } = makeSim({ hero: true, seed: 11 * L + t, fresh: false, T: { grace: 0, lairs: 0, waves: 0 } });
      const c = S.march.places.crossing.at, g = S.grid;
      const [x, z] = g.centre(g.nearestWalkable(g.cellAt(c[0] + 60, c[1] + 40), 10));
      hero.x = hero.px = x; hero.z = hero.pz = z; hero.hd.safeUntil = 0; hero.hd.lives = 0;
      // level L, every point into the skill
      for (let l = 1; l < L; l++) S.heroes.give(hero, xpToNext(l));
      while (hero.hd.points > 0) S.heroCmd(seat, { t: 'spend', skill });
      hero.hp = hero.maxHp;
      S.combat.index();
      const foes = [];
      for (let k = 0; k < n; k++) { const f = S.unit(S.spawn(kind, x + 10 + k * 1.5, z + (k - 1) * 2, SIDE.CREEPS)); f.level = L; foes.push(f); }
      S.attack([hero.id], foes[0].id); hero.mode = 'idle';
      let tt = 0;
      for (; tt < secs / STEP; tt++) { S.step(); S.drain(); if (hero.dead || foes.every(f => f.dead)) break; }
      res.push({ kind, won: !hero.dead && foes.every(f => f.dead), secs: Math.round(tt * STEP), lifeLeft: hero.dead ? 0 : Math.round(100 * hero.hp / hero.maxHp), foeLife: foes[0].maxHp, foeDmg: Math.round(foes[0].dmg * 10) / 10 });
    }
    const wins = res.filter(r => r.won).length;
    const row = { level: L, foes: n, wins: `${wins}/5`, meanSecs: Math.round(res.reduce((a, r) => a + r.secs, 0) / res.length), meanLifeLeft: Math.round(res.reduce((a, r) => a + r.lifeLeft, 0) / res.length), kinds: [...new Set(res.map(r => r.kind))].join(' '), res };
    out.push(row);
  }
  return out;
}

if ((process.argv[1] || '').split(String.fromCharCode(92)).join('/').endsWith('tools/hero-sims.mjs')) {
  const rows = heroSims({ skill: flag('--skill', 'axe'), levels: flag('--levels', '1,5,10,15,20').split(',').map(Number) });
  for (const r of rows) console.log(`level ${String(r.level).padStart(2)} vs ${r.foes}: won ${r.wins}, ${r.meanSecs} s, life left ${r.meanLifeLeft} % — ${r.kinds}`);
  if (flag('--json', null)) writeFileSync(flag('--json'), JSON.stringify(rows, null, 1));
}
