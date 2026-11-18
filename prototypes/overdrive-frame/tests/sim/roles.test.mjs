// Round 5 enemy roles (sim/roles.js + the Halden-Voss line frames in sim/ace.js): each kind's one job, checked as a
// RULE (what happens and what does not), never as a tuning number.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, mission, starter, stepMission } from './bossace-fixtures.mjs';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { makeContract } from '../../js/sim/campaign.js';
import { makeRng } from '../../js/sim/rng.js';
import { hurtAce } from '../../js/sim/ace.js';

const ROOT = new URL('../../', import.meta.url);
const J = p => JSON.parse(readFileSync(new URL(p, ROOT)));
const NEW_KINDS = ['flamer', 'bulwark', 'medic', 'drifter', 'hv-light', 'hv-heavy'];

/** A mission on the open test arena with one tough frame standing at (6, 6). hold = keep it on that spot each step. */
function arena() {
  const p = starter(); p.mech.hp = p.mech.hpMax = 1e7;
  const S = mission({ waves: [] }, [p]);
  const m = p.mech;
  let hold = null;
  const step = (sec, inp = {}) => {
    const ev = [];
    for (let i = 0; i < Math.round(sec * 30); i++) {
      if (hold) { m.x = hold.x; m.z = hold.z; m.vx = 0; m.vz = 0; }
      for (const e of stepMission(S, { [p.id]: inp }, 1 / 30)) ev.push({ ...e });
    }
    return ev;
  };
  return { S, m, step, hold: h => { hold = h; } };
}
const real = (S, kind, x, z) => S.spawn(kind, x, z, { warn: 0 });

test('flamer: a pilot-light flicker first, then the cone burns a frame in reach — and not one out of reach', () => {
  // in reach: the frame stands still a tile away
  {
    const { S, m, step, hold } = arena(); step(0.2);
    hold({ x: 6, z: 6 });
    const f = real(S, 'flamer', 7, 6);
    const ev = step(6);
    const light = ev.findIndex(e => e.type === 'flameLight' && e.id === f.id), on = ev.findIndex(e => e.type === 'flameOn' && e.id === f.id);
    assert.ok(light >= 0 && on > light, 'the flicker comes before the fire');
    assert.ok(ev.some(e => e.type === 'phit' && e.id === m.id && e.dtype === 'fire'), 'the cone hurt the frame');
    assert.ok(m.status.burn > 0 || ev.some(e => e.type === 'phit' && e.dtype === 'fire' && ev.indexOf(e) > on + 30), 'the frame was left burning');
  }
  // out of reach: once the cone is lit, the frame is held well past its reach — no fire reaches it
  {
    const { S, m, step, hold } = arena(); step(0.2);
    hold({ x: 6, z: 6 });
    const f = real(S, 'flamer', 7, 6);
    for (let i = 0; i < 300 && f.state !== 'spray'; i++) step(1 / 30);
    assert.equal(f.state, 'spray');
    hold({ x: f.x - (KINDS.flamer.range + 1.5), z: f.z });
    m.status.burn = 0; m.burnDps = 0;
    const ev = step(0.2), during = [];
    while (f.state === 'spray') during.push(...step(1 / 30));
    assert.ok(![...ev, ...during].some(e => e.type === 'phit' && e.id === m.id && e.dtype === 'fire'), 'no fire past the cone');
    assert.ok(!(m.status.burn > 0), 'not burning');
  }
});

test('bulwark: army units inside a living dome take less damage; outside, after it dies, or swarm units do not', () => {
  const { S, step } = arena(); step(0.2);
  const b = real(S, 'bulwark', 22, 22), inside = real(S, 'tank', 22.6, 22), outside = real(S, 'tank', 28, 28), bug = real(S, 'brute', 21.6, 22.4);
  step(1 / 30);
  const hit = e => { const before = e.hp; S.damageEnemy(e, 1000, 'energy', null); return before - e.hp; };
  assert.ok(inside.shielded && !outside.shielded && !bug.shielded, 'the flag the renderer draws');
  const a = hit(inside), o = hit(outside), s = hit(bug), self = hit(b);
  assert.ok(a < o, `inside ${a} < outside ${o}`);
  assert.equal(o, 1000); assert.equal(s, 1000, 'the dome only covers its own army'); assert.equal(self, 1000, 'the projector is not inside its own dome');
  S.killEnemy(b, null);
  assert.equal(hit(inside), 1000, 'the dome drops the moment the bulwark dies');
});

test('field medic: heals the most hurt army unit nearby, keeps away from frames, and runs when shot', () => {
  const { S, m, step, hold } = arena(); step(0.2);
  hold({ x: 4, z: 4 });
  const hurt = real(S, 'tank', 24, 24), fine = real(S, 'tank', 26, 22), med = real(S, 'medic', 25, 25);
  hurt.hp = hurt.hpMax * 0.4; fine.hp = fine.hpMax * 0.9;
  const h0 = hurt.hp;
  const ev = step(4);
  assert.ok(hurt.hp > h0, `healed ${Math.round(h0)} → ${Math.round(hurt.hp)}`);
  assert.ok(ev.some(e => e.type === 'eheal' && e.target === hurt.id), 'the beam event names its patient');
  // a frame walks right up to it: it backs off
  m.x = med.x + 1; m.z = med.z; hold({ x: m.x, z: m.z }); const d0 = Math.hypot(med.x - m.x, med.z - m.z);
  step(2);
  assert.ok(Math.hypot(med.x - m.x, med.z - m.z) > d0 + 0.5, 'it put distance between itself and the frame');
  // shot: it stops healing and flees
  hold({ x: 4, z: 4 }); step(3);
  S.damageEnemy(med, 50, 'kinetic', m.id); step(1 / 30);
  assert.ok(med.fleeT > 0 && !med.healing, 'running, not healing');
});

test('spore drifter: bursts into a cloud by a frame; the cloud slows a frame inside it and not one outside', () => {
  const walked = (setup) => {
    const { S, m, step, hold } = arena(); step(0.2);
    setup(S, m, step, hold);
    hold(null); const x0 = m.x; step(0.8, { mx: 1, mz: 0 }); return { S, m, d: m.x - x0 };
  };
  const slowed = walked((S, m, step, hold) => {
    hold({ x: 6, z: 6 }); real(S, 'drifter', 7.2, 6);
    const ev = step(6);
    assert.ok(ev.some(e => e.type === 'cloud'), 'it burst');
    assert.ok(S.clouds.length && Math.hypot(S.clouds[0].x - 6, S.clouds[0].z - 6) < S.clouds[0].r, 'the cloud is on the frame');
    assert.ok(m.status.slow > 0, 'slowed inside');
  });
  const free = walked((S, m, step, hold) => {
    hold({ x: 6, z: 6 }); const d = real(S, 'drifter', 26, 26);
    S.damageEnemy(d, 1e6, 'kinetic', m.id);                        // shot down far away: its cloud is over there
    assert.equal(S.clouds.length, 1, 'shot down, it bursts too');
    step(1);
    assert.ok(!(m.status.slow > 0), 'a cloud across the map slows no one');
  });
  assert.ok(slowed.d < free.d * 0.8, `inside the gas ${slowed.d.toFixed(2)} vs clear ${free.d.toFixed(2)} tiles`);
  // the gas fades
  slowed.S.clouds[0] && (slowed.S.clouds[0].t = 0.01); stepMission(slowed.S, {}, 1 / 30);
  assert.equal(slowed.S.clouds.length, 0);
});

test('Halden-Voss line frames: several alive at once (up to their limit), no comms, they shoot players, loot like an elite', () => {
  const { S, m, step, hold } = arena(); step(0.2);
  hold({ x: 6, z: 6 });
  const got = [];
  for (let i = 0; i < 6; i++) got.push(real(S, 'hv-light', 14 + i * 0.8, 12));
  for (let i = 0; i < 2; i++) got.push(real(S, 'hv-heavy', 12 + i, 16));
  const alive = () => S.mechs.filter(x => x.team === 'enemy' && !x.dead);
  assert.equal(got.filter(Boolean).filter(x => x.kind === 'hv-light').length, KINDS['hv-light'].ace.max, 'light frames stop at their limit');
  assert.equal(alive().length, KINDS['hv-light'].ace.max + 2, 'every one of them is in the fight at once');
  const ids = new Set(alive().map(x => x.id));
  const ev = step(12);
  assert.ok(ev.some(e => e.type === 'phit' && e.id === m.id && ids.has(e.from)), 'their shots hurt the player');
  assert.ok(!ev.some(e => e.type === 'say' || e.type === 'aceIn'), 'grunts never talk and never raise the ace bar');
  const g = alive()[0];
  hurtAce(S, g, 1e7, 'kinetic', m.id);
  assert.ok(g.dead);
  const evs = S.events;
  assert.ok(evs.some(e => e.type === 'gruntDown' && e.id === g.id) && !evs.some(e => e.type === 'aceDown'));
  assert.ok(S.pickups.some(p => p.part && !p.boss), 'a part for the player, like an elite (not a boss drop)');
});

test('every new kind comes in from a wave in a real mission, and contracts deal them out', () => {
  const MISSIONS = J('data/missions.json').missions, CAMP = J('data/campaign.json'), MAKERS = J('../../mechkit/data/makers.json').makers;
  for (const kind of NEW_KINDS) {
    const base = MISSIONS[0];
    const def = buildMissionDef({ ...base, waves: [{ at: 4, kind, count: 2 }], objectives: [{ id: 'k', type: 'killAll', label: 'Clear' }] });
    const p = starter(); p.mech.hp = p.mech.hpMax = 1e7;
    const S = mission(def, [p]);
    let seen = 0;
    for (let i = 0; i < 30 * 10 && !seen; i++) for (const e of stepMission(S, { [p.id]: {} }, 1 / 30)) if (e.type === 'espawn' && e.kind === kind) seen++;
    assert.ok(seen, `${kind} arrived in ${base.id}`);
  }
  const dealt = new Set();
  for (const d of CAMP.districts) for (const tpl of CAMP.contracts) {
    if (tpl.only && tpl.only !== d.held && d.held !== 'both') continue;
    for (let s = 0; s < 60; s++) for (const w of makeContract(makeRng(s * 7919 + tpl.type.length), CAMP, MAKERS, { ...d, tier: 3 }, tpl, 0, s).waves) dealt.add(w.kind);
  }
  for (const kind of NEW_KINDS) assert.ok(dealt.has(kind), `${kind} turns up on the contract board`);
});
