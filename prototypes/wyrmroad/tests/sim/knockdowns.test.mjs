// Round 3 (owner 2026-12-16: "Reduce the amount of knockdown during combat, too long spent waiting for enemies to get
// up"). The budget R1.6 set, measured the way R0 measured it (tools/kd.mjs: bots, five chapters, every class, seed 3):
// enemies unhittable (floor, air, get-up safety, walking in) at most 12 % of their life, at most 8 knock-downs a minute.
// Then the rules that make it so, one by one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measureAll, KD_TARGET } from '../../tools/kd.mjs';
import { loadData, loadT } from '../../tools/botrun.mjs';
import { createBrawl, step, spawnFoe, deal, STEP } from '../../js/sim/brawl.js';
import { starterGear } from '../../js/sim/items.js';

const data = loadData(), T0 = loadT();
const T = (o = {}) => ({ ...T0, ...o });

function arena(cls = 'vanguard', o = {}) {
  const G = createBrawl({ data, T: T(o.T), chapter: 'millbrook', seed: 3, heroes: [{ pid: 'p', cls, level: o.level || 1, gear: starterGear(data.items, cls) }], ally: false });
  G.props = []; G.foes = []; G.phase = 'fight'; G.camX = 10; G.ch = { ...G.ch, sections: [{ at: 10, waves: [], crates: [] }, { at: 999, waves: [], crates: [] }] };
  const h = G.heroes[0]; h.x = 8; h.z = 0; h.dir = 1;
  return { G, h };
}
function foe(G, type, x, z = 0) { const f = spawnFoe(G, type, x, z); f.state = 'idle'; f.ai.think = 99; f.ai.wait = 99; f.ai.cd = Object.fromEntries(f.def.moves.map(m => [m.id, 99])); f.def = { ...f.def, speed: 0 }; f.max = f.hp = 99999; return f; }
const run = (G, secs, inp = {}) => { const out = []; for (let i = 0; i < Math.round(secs / STEP); i++) { step(G, typeof inp === 'function' ? inp(i) : inp); out.push(...G.events); } return out; };

test('the knock-down budget: every class, five chapters — unhittable ≤ 12 % of a foe\'s life, ≤ 8 knock-downs a minute', () => {
  const rows = measureAll({ data, T: T0, seed: 3 });
  assert.equal(rows.length, 20);
  for (const r of rows) {
    assert.equal(r.outcome, 'won', `${r.chapter} ${r.cls}`);
    assert.ok(r.unhittable <= KD_TARGET.unhittable, `${r.chapter} ${r.cls}: unhittable ${(r.unhittable * 100).toFixed(1)} %`);
    assert.ok(r.perMin <= KD_TARGET.perMin, `${r.chapter} ${r.cls}: ${r.perMin.toFixed(1)} knock-downs a minute`);
  }
});

test('enemies lie down for knockdownTime and are safe only foeGetUpGrace after (the knobs are read)', () => {
  const floor = o => { const { G, h } = arena('vanguard', { T: o }); const f = foe(G, 'thug', 9.3); deal(G, h, f, { dmg: 0.01, down: true, up: 2, kb: 2 }, { pw: 1 }); let t = 0, safe = 0; for (let i = 0; i < 400; i++) { step(G, {}); if (f.state === 'down') t += STEP; else if (t > 0 && f.invT > 0) safe += STEP; if (t > 0 && f.state === 'idle' && f.invT <= 0) break; } return { t, safe }; };
  const a = floor({}), b = floor({ knockdownTime: 1.2, foeGetUpGrace: 0.8 });
  assert.ok(Math.abs(a.t - T0.knockdownTime) < 0.05, `on the floor ${a.t.toFixed(2)} s`);
  assert.ok(b.t > a.t + 0.5 && b.safe > a.safe + 0.4, 'the knobs change it');
  assert.ok(T0.knockdownTime < T0.heroKnockdownTime, 'heroes lie a little longer than enemies (their own knob)');
});

test('no knock-down chains: an enemy floored in the last foeDownGuard seconds is only staggered (bosses keep their own limits)', () => {
  const again = guard => { const { G, h } = arena('vanguard', { T: { foeDownGuard: guard } }); const f = foe(G, 'thug', 9.3); deal(G, h, f, { dmg: 0.01, down: true, up: 2, kb: 2 }, { pw: 1 }); run(G, 1.5); f.invT = 0; deal(G, h, f, { dmg: 0.01, down: true, up: 2, kb: 2 }, { pw: 1 }); return f.state; };
  assert.equal(again(4), 'hurt');
  assert.equal(again(0), 'air');
});

test('a hero\'s blow floors one enemy at most: a Heavy into a crowd, a Ground Slam among four', () => {
  const heavy = (() => { const { G } = arena('vanguard'); const fs = [foe(G, 'thug', 9.6, 0), foe(G, 'thug', 9.9, 0.4), foe(G, 'knifer', 10.2, -0.4)]; const ev = run(G, 1.6, i => ({ p: { heavy: i === 0 } })); return { hit: fs.filter(f => ev.some(e => e.type === 'hit' && e.id === f.id)).length, down: fs.filter(f => ev.some(e => e.type === 'land' && e.id === f.id && e.hard)).length }; })();
  assert.ok(heavy.hit >= 2 && heavy.down === 1, `Heavy hit ${heavy.hit}, floored ${heavy.down}`);
  const slam = (() => { const { G } = arena('vanguard'); const fs = [foe(G, 'thug', 9.0), foe(G, 'thug', 7.0), foe(G, 'thug', 8, 1.0), foe(G, 'knifer', 8, -1.0)]; const ev = run(G, 1.6, i => ({ p: { spell: i === 0 } })); return { hit: fs.filter(f => ev.some(e => e.type === 'hit' && e.id === f.id)).length, down: fs.filter(f => ev.some(e => e.type === 'land' && e.id === f.id && e.hard)).length }; })();
  assert.ok(slam.hit === 4 && slam.down === 1, `Ground Slam hit ${slam.hit}, floored ${slam.down}`);
});

test('spells knock down only near their centre; the rest are pushed and staggered', () => {
  const { G } = arena('arcanist');
  const near = foe(G, 'thug', 11), far = foe(G, 'thug', 11.4, 1.3);   // the fireball explodes on the first; the second is in the blast, out of the centre
  const ev = run(G, 1.4, i => ({ p: { spell: i === 0 } }));
  assert.ok(ev.some(e => e.type === 'land' && e.id === near.id && e.hard), 'the one it hits is floored');
  assert.ok(ev.some(e => e.type === 'hit' && e.id === far.id) && !ev.some(e => e.type === 'land' && e.id === far.id && e.hard), 'the blast pushes the other');
  for (const id of Object.values(data.classes.classes).map(c => c.spell)) {
    const S = data.classes.spells[id], hits = [S.aoe, S.shot, S.step, S.step?.echo].filter(Boolean);
    for (const x of hits) if (x.down) assert.ok(x.downR != null || x === S.shot, `${id}: a knock-down only at the centre`);
  }
});

test('enemy blows: only the big wound-up ones knock a hero down; kicks, bashes, tail swipes and sweeps stagger', () => {
  const E = data.enemies.foes;
  for (const [id, m] of [['thug', 'kick'], ['guard', 'shieldbash'], ['wyrmling', 'tail'], ['knight', 'sweep']]) assert.ok(!E[id].moves.find(x => x.id === m).down, `${id} ${m} staggers`);
  for (const [id, m] of [['zealot', 'charge'], ['wolf', 'pounce'], ['hound', 'pounce'], ['drowned', 'bellswing'], ['bruiser', 'club']]) assert.ok(E[id].moves.find(x => x.id === m).down, `${id} ${m} still floors`);
});
