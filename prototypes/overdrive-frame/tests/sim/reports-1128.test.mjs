// Owner reports 2026-11-28 (#117 hover height, #119 radar jamming): the rules, asserted on the real data. Rules, not
// tuning numbers — the ceiling test moves the knob to an odd value and checks the frame follows it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, T, P, starter, mission } from './bossace-fixtures.mjs';
import { stepMission } from '../../js/sim/mission.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { jamFields, inJam } from '../../js/sim/jam.js';
import { gapTo, reaches, BODY_H } from '../../js/sim/height.js';
import { makeContract } from '../../js/sim/campaign.js';
import { makeRng } from '../../js/sim/rng.js';

const ROOT = new URL('../../', import.meta.url);
const J = p => JSON.parse(readFileSync(new URL(p, ROOT)));
const tough = p => { p.mech.hp = p.mech.hpMax = 1e7; return p; };
const steps = (S, sec, inp = () => ({})) => { const ev = []; for (let i = 0; i < sec * 30 && !S.result; i++) ev.push(...stepMission(S, { p1: inp(S) }, 1 / 30)); return ev; };

/** Hold jump from standing for `sec` seconds; the highest the frame's feet got above the ground. */
function hoverPeak(tune = {}) {
  const S = mission({ waves: [] }, [tough(starter())]);
  Object.assign(S.T, tune);
  steps(S, 0.5);
  const m = S.mechs[0];
  let peak = 0, first = true;
  steps(S, 6, () => { const r = { jump: true, jumpPressed: first }; first = false; m.energy = 200; peak = Math.max(peak, m.y); return r; });   // energy topped up: only the ceiling stops it
  return peak;
}

test('#117: holding jump climbs no higher than the hover ceiling, and the ceiling is the tuning knob', () => {
  const ceil = T.hoverCeiling;
  assert.ok(ceil > 0.5 && ceil < 4, 'a ceiling is set');
  const strong = { hoverLift: 9 };                                          // jets stronger than gravity (light frames, hover legs): they'd climb for as long as energy lasted
  const peak = hoverPeak(strong);
  assert.ok(peak <= ceil + 0.2, `peak ${peak.toFixed(2)} vs ceiling ${ceil}`);
  assert.ok(peak >= ceil - 0.3, `it does reach the ceiling (${peak.toFixed(2)})`);
  const odd = hoverPeak({ ...strong, hoverCeiling: 0.9 });
  assert.ok(odd <= 1.1 && odd < peak - 0.3, `knob at 0.9 → peak ${odd.toFixed(2)}`);
});

test('#117: a swarmer under a hovering frame can\'t bite it; on the ground it can', () => {
  for (const [y, hurt] of [[1.4, false], [0, true]]) {
    const S = mission({ waves: [], enemies: [{ kind: 'swarmer', x: 6.2, z: 6 }] }, [tough(starter())]);
    steps(S, 0.3);
    const m = S.mechs[0], e = S.enemies[0]; m.x = 6; m.z = 6;
    const hp0 = m.hp;
    for (let i = 0; i < 45; i++) { m.y = y; m.vy = 0; m.onGround = y === 0; m.x = 6; m.z = 6; e.x = 6.2; e.z = 6; stepMission(S, { p1: {} }, 1 / 30); }
    assert.equal(m.hp < hp0, hurt, `feet at ${y}: hurt=${m.hp < hp0}`);
  }
});

test('#117: one height rule — the body is BODY_H tall from the feet; blasts are balls, bullets fly at the body', () => {
  const m = { y: 1 };
  assert.equal(gapTo(m, 1.3), 0); assert.ok(Math.abs(gapTo(m, 0) - 1) < 1e-9); assert.ok(Math.abs(gapTo(m, 1 + BODY_H + 0.5) - 0.5) < 1e-9);
  assert.ok(reaches({ y: 0 }, 0, 0.45) && !reaches({ y: 1.4 }, 0, 0.45));
  // a trooper shooting at a frame up in the air still hits it (shots aim at its height)
  const S = mission({ waves: [], enemies: [{ kind: 'trooper', x: 9, z: 6 }] }, [tough(starter())]);
  steps(S, 0.3);
  const me = S.mechs[0], hp0 = me.hp;
  for (let i = 0; i < 30 * 6; i++) { me.x = 6; me.z = 6; me.y = 1.2; me.vy = 0; me.onGround = false; stepMission(S, { p1: {} }, 1 / 30); }
  assert.ok(me.hp < hp0, 'bullets aimed at a hovering frame hit it');
});

test('#119: jamming masts and trucks make jam fields from their data; Dead Air raises two masts', () => {
  assert.ok(KINDS['jam-mast'] && KINDS['jam-mast'].jamRadius > 0 && KINDS['jam-mast'].structure, 'the mast is a structure with a jam radius');
  assert.ok(KINDS.jammer.jamRadius > 0, 'the truck jams the map too');
  const dead = J('data/missions.json').missions.find(m => m.id === 'm05-dead-air');
  const def = buildMissionDef(dead);
  const S = mission({ ...def, map: def.map, start: def.start, drop: 0.1, waves: [] }, [tough(starter())]);
  steps(S, 0.5);
  const masts = S.enemies.filter(e => e.kind === 'jam-mast' && !e.dead);
  assert.equal(masts.length, 2);
  const f = jamFields(S); assert.equal(f.length, 2);
  assert.ok(inJam(f, masts[0].x + 1, masts[0].z) && !inJam(f, masts[0].x + KINDS['jam-mast'].jamRadius + 1, masts[0].z));
  const x0 = masts[0].x; steps(S, 2); assert.equal(masts[0].x, x0, 'a mast stays where it stands'); assert.equal(masts[0].anim, 'jam');
  S.damageEnemy(masts[0], 1e7, 'kinetic', null);
  assert.equal(jamFields(S).length, 1, 'knocking a mast down clears its static');
});

test('#119: some army-held contracts (tier 2+) bring jamming masts; swarm-only districts never do', () => {
  const CAMP = J('data/campaign.json'), MAKERS = J('../../mechkit/data/makers.json').makers;
  let withJam = 0, army = 0;
  for (let i = 0; i < 60; i++) {
    for (const held of ['army', 'swarm']) {
      const m = makeContract(makeRng(100 + i), CAMP, MAKERS, { id: 'd', name: 'Test', type: 'downtown', held, tier: 2 }, CAMP.contracts[0], i, i);
      const jam = (m.enemies || []).some(e => e.kind === 'jam-mast');
      if (held === 'swarm') assert.ok(!jam, 'swarm districts: no masts');
      else { army++; if (jam) withJam++; }
    }
  }
  assert.ok(withJam > army * 0.15 && withJam < army * 0.7, `${withJam} of ${army} army contracts`);
});
