// M2 bug (2026-11-07): the co-op games were won even by a team made only of Family CPUs, at every difficulty.
// Normal and Tricky (the game Difficulty, not the CPU skill) were raised per team size; Easy is unchanged.
// This plays each game headless with the real CPU driver (simulateGame) and checks the shape that was asked for:
//   at Normal  an all-Family team usually FAILS, a Tricky team still wins a fair share;
//   at Tricky  (difficulty 'hard') it is no easier than Normal for a Normal-skill team;
//   at Easy    a Family team still usually wins (nothing changed there).
// Measured numbers (40 seeds) are in the commit message; tools/cpu-bench.mjs prints the co-op rates too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateGame } from '../js/sim/cpu.js';

const GAMES = ['sky-serpent', 'witchs-tower', 'castle-archers', 'golem-smash', 'kitchen-catastrophe', 'defuse-together'];
const SEEDS = 8;
function rate(id, n, skill, difficulty) {
  let ok = 0;
  for (let s = 1; s <= SEEDS; s++) {
    const r = simulateGame({ id, seats: Array.from({ length: n }, () => ({ skill })), seed: s * 7919 + n, difficulty });
    assert.ok(r.ended, `${id} ended`);
    if (r.result.coop?.success) ok++;
  }
  return ok / SEEDS;
}

for (const id of GAMES) test(`${id}: Normal beats an all-Family team, a Tricky team can still win; Easy is still friendly`, () => {
  for (const n of [2, 4]) {
    const fam = rate(id, n, 'family', 'normal'), tricky = rate(id, n, 'tricky', 'normal');
    assert.ok(fam <= 0.35, `${id} ${n} players: an all-Family team wins ${fam} at Normal`);
    assert.ok(tricky >= 0.4, `${id} ${n} players: a Tricky team wins only ${tricky} at Normal`);
    const nNormal = rate(id, n, 'normal', 'normal'), nHard = rate(id, n, 'normal', 'hard');
    assert.ok(nHard <= nNormal + 0.15, `${id} ${n} players: Tricky difficulty (${nHard}) is not easier than Normal (${nNormal})`);
  }
  assert.ok(rate(id, 2, 'family', 'easy') >= 0.6, `${id}: a Family team still usually wins on Easy`);
});
