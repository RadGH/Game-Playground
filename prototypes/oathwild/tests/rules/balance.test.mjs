// The balance GOAL (data/combat.json `_goal`; lessons rule 81; owner 2026-11-26: "I can barely fight 1v1 and it's obvious
// you haven't balanced yet"). Pins the goal, not numbers: the class trees and spells change, the goal does not.
// The full table: node prototypes/oathwild/tools/sim-fights.mjs (every base class, levels 1/3/5/10, 1-3 monsters).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter, runFight } from './bot.mjs';
import { PLANS } from './plans.mjs';

const BASE = ['warrior', 'ranger', 'rogue', 'mage', 'cleric', 'druid', 'bard', 'shaman'];
const KINDS = { 1: ['vale_wolf', 'road_thug', 'goblin_warrior'], 5: ['vale_wolf', 'road_thug', 'goblin_warrior'], 10: ['skeleton_warrior', 'orc_grunt', 'thornmere_wolf'] };
const median = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)]; };
// the hero the sim assumes: plain kit at the start, magic finds by level 5; rolls out of half the tells
const hero = (cls, lvl) => buildCharacter(rules, PLANS[cls].slice(0, lvl), { seed: 3, gearLevel: lvl > 1 ? lvl : null, gearRarity: lvl >= 5 ? 'magic' : 'normal' });
function fights(lvl, n, opts = {}, foeUp = 0) {
  const out = [];
  for (const cls of BASE) for (const id of KINDS[lvl]) {
    const r = runFight(rules, [hero(cls, lvl)], Array.from({ length: n }, () => ({ id, level: lvl + foeUp })), { seed: 11, maxSeconds: 90, dodge: true, dodgeSkill: 0.5, ...opts });
    out.push({ cls, id, won: r.won, left: r.won ? r.players[0].hp / r.players[0].maxHp : 0, fight: r.fight });
  }
  return out;
}

for (const lvl of [1, 5, 10]) {
  test(`level ${lvl}: a hero using their abilities beats ONE same-level monster with health to spare`, () => {
    const f = fights(lvl, 1);
    const winRate = f.filter(x => x.won).length / f.length;
    assert.ok(winRate >= 0.9, `wins ${Math.round(winRate * 100)}%: ${f.filter(x => !x.won).map(x => `${x.cls} vs ${x.id}`).join(', ')}`);
    assert.ok(median(f.map(x => x.left)) >= 0.5, `median health left ${median(f.map(x => x.left)).toFixed(2)}`);
  });
}

// Owner 2026-11-26: a new hero died to ONE level-2 boar, so level 1-4 monsters are gentler (combat.json
// monsterScale.newHero). The expert bot now walks through three level-1 monsters; what roams by the village is level
// 1-2, so "three is dangerous" is held against three level-2 monsters, the pack a fresh hero can actually pull.
test('level 1: three monsters from the village band (level 2) at once are dangerous (a real chance to lose, or most of your health gone)', () => {
  const f = fights(1, 3, {}, 1);
  const lost = f.filter(x => !x.won).length;
  const left = median(f.map(x => x.left));
  assert.ok(lost >= 2 || left <= 0.5, `lost ${lost} of ${f.length}, median health left ${left.toFixed(2)}`);
  assert.ok(left <= 0.75, `three is never a walk-over: median health left ${left.toFixed(2)}`);
});

test('level 1: the weapon alone still wins a 1v1, slowly', () => {
  const f = [];
  for (const cls of BASE) for (const id of KINDS[1]) {
    const r = runFight(rules, [hero(cls, 1)], [{ id, level: 1 }], { seed: 11, maxSeconds: 90, dodge: true, dodgeSkill: 0.5, basic: true });
    f.push({ won: r.won, fight: r.fight });
  }
  assert.ok(f.filter(x => x.won).length / f.length >= 0.75, `weapon-only wins ${f.filter(x => x.won).length}/${f.length}`);
  const ab = fights(1, 1);
  assert.ok(median(f.filter(x => x.won).map(x => x.fight)) > median(ab.map(x => x.fight)), 'slower than with abilities');
});
