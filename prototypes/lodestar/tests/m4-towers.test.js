// M4 towers (PLAN M4 tests): a tower shoots only what is on LIVE sight (not into the dark, not through smoke), and
// its shots pass over our own walls; the global level per tower kind multiplies its damage (odd knob); a mortar shell
// is a real blast — broken ground and splash damage — that never hurts our own wall; a bolt thrower kills a nest,
// which leaves a core sample, and the nest's guards come out for the tower that is shooting it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { flat, run, put, wallNow, enemyAt, tally, SUB } from './m4-helpers.js';

function setup(edit) {
  const sim = flat({ size: 768, stock: { timber: 2000, stone: 500 }, edit });
  return sim;
}

test('towers shoot only what is on live sight, and over our own wall', () => {
  const sim = setup();
  const g = sim.world.g;
  const t = put(sim, 'bolt_thrower', 384, 470, { instant: true });
  wallNow(sim, [[340, 490], [430, 490]]);              // our wall between the tower and the enemy
  const e = enemyAt(sim, 'gnasher', 384, 505, { still: true });
  // no sight there: the fog says "seen before", not live
  g.fog.fill(1);
  const keep = sim.updateFog; sim.updateFog = () => {};
  const hp0 = e.hp;
  run(sim, 200);
  assert.equal(e.hp, hp0, 'nothing fired at an enemy nobody can see');
  // live sight
  g.fog.fill(2);
  run(sim, 200);
  assert.ok(e.removed || e.hp < hp0, 'shot over the wall once it was seen');
  sim.updateFog = keep;
  void t;
});

test('global tower level multiplies damage (odd knob perLevel.damage 1.37)', () => {
  const dmg = [];
  for (const lv of [1, 2]) {
    const sim = setup((d) => { d.towers.perLevel.damage = 1.37; });
    sim.world.g.fog.fill(2); sim.updateFog = () => {};
    if (lv === 2) sim.defence.setLevel('tower.bolt_thrower', 2);
    put(sim, 'bolt_thrower', 384, 470, { instant: true });
    const e = enemyAt(sim, 'carapace', 384, 500, { still: true });
    const hp0 = e.hp;
    run(sim, 30, () => e.hp < hp0);
    run(sim, 10);
    dmg.push(hp0 - e.hp);
  }
  const base = 42; // towers.json bolt_thrower damage
  assert.equal(dmg[0], base);
  assert.ok(Math.abs(dmg[1] - base * 1.37) < 1e-6, `level 2: ${dmg[1]}`);
});

test('a mortar shell is a real blast: broken ground and splash damage to enemies, none to our own wall', () => {
  const sim = setup();
  sim.world.g.fog.fill(2); sim.updateFog = () => {};
  sim.levels['tower.mortar_pit'] = 1;
  put(sim, 'mortar_pit', 384, 470, { instant: true });
  const v = wallNow(sim, [[350, 540], [420, 540]]);
  const pack = [0, 1, 2, 3].map((k) => enemyAt(sim, 'skitter', 380 + k * 2, 548, { still: true }));
  run(sim, 200, () => pack.every((e) => e.removed || e.hp < e.hpMax));
  run(sim, 3);
  const ev = sim.drainEvents();
  assert.ok(ev.some((e) => e.e === 'explosion' && e.by === 'shell'), 'the shell burst');
  assert.ok(pack.filter((e) => e.removed || e.hp < e.hpMax).length >= 2, 'splash hit more than one');
  assert.ok(v.sections.every((s) => s.hp === sim.defence.walls.maxHp()), 'our wall is untouched');
  // the ground where it landed is broken (rubble or scorch)
  const g = sim.world.g, M = sim.world.M;
  let broken = 0;
  for (let y = 540; y < 560; y++) for (let x = 370; x < 400; x++) { const c = g.cells[g.idx(x, y)]; if ((c & 255) === M.id.rubble || (c & (1 << 26))) broken++; }
  assert.ok(broken > 5, `${broken} cells broken`);
});

test('a bolt thrower shoots a nest in range: the guards come for it; the nest dies and leaves a core sample', () => {
  const sim = setup();
  sim.world.g.fog.fill(2); sim.updateFog = () => {};
  const t = put(sim, 'bolt_thrower', 384, 470, { instant: true });
  const n = sim.defence.nests.add(384, 515, 1); n.raidTimer = 1e12; n.hp = 120;
  for (let k = 0; k < 2; k++) sim.defence.enemies.spawn('skitter', 384 + k * 3, 525, { nest: n.id, state: 'guard' });
  const evs = [];
  run(sim, 1200, () => { evs.push(...sim.drainEvents()); return n.removed; });
  const c = tally(evs);
  assert.ok(n.removed, 'the nest was destroyed');
  assert.equal(c.nestCleared, 1);
  assert.ok((sim.samples || []).some((s) => s.kind === 'nest-core' && s.stage === 1), 'a core sample');
  assert.ok(c.raidForming >= 1 && evs.some((e) => e.e === 'raidForming' && e.guards && e.target === t.id), 'its guards came out for the tower');
});
