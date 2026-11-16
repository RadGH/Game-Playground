// Live report #50 (2026-11-12, Snowman Styling, "go away bot"): two people played and the game added its own CPU
// snowman-builder, whose anonymous snowman took both their votes. Rule for every minigame: a game's OWN computer
// entrants (rivals that score, race or get voted for) are for a lone player. With two or more people the game may add
// helpers that never score (judges, targets to bump, a fill-in teammate), but nothing that competes with them.
// A game reports competing CPU entrants in result().cpu (and `beat` when alone), so with 2+ people both must be absent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { GAMES } from '../js/games/index.js';

const people = n => Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + (i + 1) }));

for (const n of [2, 3]) test(`${n} people: no minigame scores a computer entrant against them`, () => {
  const bad = [];
  for (const [id, def] of Object.entries(GAMES)) {
    const { meta } = def; if (meta.min > n || meta.max < n) continue;
    const g = def.create({ seed: 7, rng: makeRng(7), players: people(n), difficulty: 'normal', season: meta.season || null, rivals: true });
    g.init?.();
    let t = 0;
    while (!g.over && t < meta.seconds + 4) { if (g.bodies) for (const p of people(n)) g.input?.(p.pid, null); g.step(0.05); t += 0.05; if (g.events) g.events.length = 0; }
    const r = g.result();
    if (r.cpu != null || r.beat != null) bad.push(id);
  }
  assert.deepEqual(bad, [], `games that score a CPU entrant against ${n} people`);
});
