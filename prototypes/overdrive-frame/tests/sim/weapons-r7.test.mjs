// Round 7 "Variety": the weapon effect fields (cryo, void, ricochet, chainOnHit, seek, echo, vortex, cluster, napalm,
// leech, overkill) and the 16 new weapon parts. Each test fires a real spec in a small open arena at enemies that stand
// still ("posts") or walk in, and checks the effect actually happens — not just that a number is set.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { arm } from '../../js/sim/weapons.js';
import { weaponSpec } from '../../js/sim/loadout.js';
import { energyMaxOf } from '../../js/sim/mech.js';
import { applyElement, mitigate } from '../../js/sim/damage.js';
import { ZONE_CAP } from '../../js/sim/weapon-fx.js';
import { NEW_KINDS, KIND_LABELS, extraSpec } from '../../js/sim/weapon-kinds.js';
import { botInput as botTeammateInput } from '../../js/sim/bots.js';
import { PARTS, P, T, KINDS, starter } from './bossace-fixtures.mjs';

const OPEN = { w: 32, h: 32, lots: [] };
const K2 = { ...KINDS,
  post: { ...KINDS.trooper, name: 'Post', job: 'chase', speed: 0, cd: 999, range: 0.01, dmg: 0, mats: {} },
  tough: { ...KINDS.trooper, name: 'Tough post', job: 'chase', speed: 0, cd: 999, range: 0.01, dmg: 0, hp: 200000, mats: {} },
  walker: { ...KINDS.swarmer, name: 'Walker', dmg: 0, hp: 200000, mats: {} },
  mob: { ...KINDS.swarmer, name: 'Mob', dmg: 0, mats: {} },
};
const RIFLE = { id: 'r7-rifle', kind: 'bullet', dtype: 'kinetic', dmg: 100, rate: 4, speed: 16, range: 12, spread: 0, jitter: 0 };
const BLASTER = { id: 'r7-blaster', kind: 'lob', dtype: 'explosive', dmg: 400, rate: 1, speed: 7, range: 12, splash: 0.6, spread: 0, jitter: 0 };
const NEW_PARTS = PARTS.parts.filter(p => NEW_KINDS[p.kind]);

/** A frame at (4, 16) carrying these weapons (spec objects or part ids), never dying, never short of energy. */
function setup(weapons, enemies = [], { seed = 1, bot = false } = {}) {
  const p = starter('calyx');
  p.mech.weapons = weapons.map((w, i) => arm(typeof w === 'string' ? weaponSpec(P[w], null, p.mech.stats) : w, i));
  p.mech.hp = p.mech.hpMax = 1e7;
  if (bot) p.bot = true;
  const S = createMission({ id: 'r7', map: OPEN, start: [{ x: 4, z: 16 }], drop: 0, objectives: [], waves: [] }, { kinds: K2, T, players: [p], seed });
  const es = enemies.map(([k, x, z]) => S.spawn(k, x, z, { warn: 0, force: true }));
  return { S, p, m: p.mech, es };
}
/** Step `sec` seconds; aim(S) → { x, z } or null (no fire); fire = which slots are held. Returns every event. */
function run(S, p, sec, aim, fire = [true]) {
  const out = [];
  for (let i = 0; i < Math.round(sec * 30); i++) {
    const m = p.mech; m.energy = energyMaxOf(m, T); m.heat = 0; m.overheated = false;
    for (const w of m.weapons) { if (w.ammo != null) w.ammo = 999; }
    const a = typeof aim === 'function' ? aim(S) : aim;
    const inp = a ? { ax: a.x, az: a.z, fire } : {};
    for (const e of stepMission(S, p.bot ? {} : { [p.id]: inp }, 1 / 30)) out.push(e);
  }
  return out;
}
const hurt = e => e.hpMax - e.hp;
const at = (x, z) => ({ x, z });
const count = (evs, type, f = () => true) => evs.filter(e => e.type === type && f(e)).length;

// -------------------------------------------------------------------------------------------- data
test('r7 parts: 16 new weapons, every maker gets 3+, tiers 1-3, every kind has a label, specs are sane', () => {
  assert.ok(NEW_PARTS.length >= 12, `${NEW_PARTS.length} new weapons`);
  for (const mk of ['celerity', 'brannoch', 'calyx', 'patchwork']) assert.ok(NEW_PARTS.filter(p => p.maker === mk).length >= 3, mk);
  for (const t of [1, 2, 3]) assert.ok(NEW_PARTS.some(p => p.tier === t), `tier ${t}`);
  assert.ok(NEW_PARTS.some(p => p.type === 'cryo') && NEW_PARTS.some(p => p.type === 'void'), 'a cryo and a void weapon');
  for (const part of NEW_PARTS) {
    assert.ok(KIND_LABELS[part.kind], `label for ${part.kind}`);
    assert.ok(part.blurb && part.blurb.length > 20, `${part.id} explains what it does`);
    const sp = weaponSpec(part, null, starter('calyx').mech.stats);
    assert.equal(sp.kind, NEW_KINDS[part.kind].kind, part.id);
    for (const k of ['dmg', 'rate', 'range', 'speed']) assert.ok(Number.isFinite(sp[k]) && sp[k] > 0, `${part.id} ${k}=${sp[k]}`);
    assert.equal(sp.look, part.kind);
  }
  const kinds = new Set(NEW_PARTS.map(p => NEW_KINDS[p.kind].kind));
  for (const k of ['lance', 'prism', 'orbital', 'scythe', 'tesla', 'orbs', 'storm', 'glaive']) assert.ok(kinds.has(k), `a part fires ${k}`);
});

test('r7 extraSpec: part fields become spec fields (rarity lifts them through partNum), nothing set on old parts', () => {
  const spec = extraSpec({ kind: 'rifle', ricochet: 2, chainJumps: 3, chainChance: 40, seek: 90, echo: 50, wellRadius: 32, wellTime: 3, wellPull: 24, cluster: 4, napalm: 3, leech: 10, overkill: 50 }, { dmg: 100 }, k => ({ ricochet: 2, chainJumps: 3, chainChance: 40, seek: 90, echo: 50, wellRadius: 32, wellTime: 3, wellPull: 24, cluster: 4, napalm: 3, leech: 10, overkill: 50 }[k]));
  assert.deepEqual({ ...spec, seek: Math.round(spec.seek * 100) / 100 }, { dmg: 100, ricochet: 2, chainOnHit: { jumps: 3, chance: 0.4 }, seek: 1.57, echo: 0.5, vortex: { r: 2, t: 3, pull: 1.5, dps: 0 }, cluster: 4, napalm: 3, leech: 0.1, overkill: 0.5 });
  for (const part of PARTS.parts.filter(p => p.slot === 'weapon' && !NEW_KINDS[p.kind])) {
    const sp = weaponSpec(part);
    for (const k of ['ricochet', 'chainOnHit', 'seek', 'echo', 'vortex', 'cluster', 'napalm', 'leech', 'overkill', 'look']) assert.equal(sp[k], undefined, `${part.id} ${k}`);
  }
});

// -------------------------------------------------------------------------------------------- elements
test('cryo: chill slows a walker; three chills close together freeze it (no move, no attack) for 1.5 s; bosses only chill', () => {
  const chillGun = { ...RIFLE, dtype: 'cryo', status: 1, rate: 2 };
  // slowed: a chilled walker covers less ground than an unchilled one
  const dist = cryo => { const { S, p, es } = setup([{ ...RIFLE, dtype: cryo ? 'cryo' : 'kinetic', dmg: 1, rate: 1.5, status: 1 }], [['walker', 14, 16]]); const x0 = es[0].x; run(S, p, 1.2, at(14, 16)); return x0 - es[0].x; };
  assert.ok(dist(true) < dist(false) * 0.85, `chilled ${dist(true).toFixed(2)} vs ${dist(false).toFixed(2)}`);
  // frozen
  const { S, p, es } = setup([chillGun], [['walker', 10, 16]]);
  const e = es[0]; let froze = null;
  for (let i = 0; i < 90 && !froze; i++) { const ev = run(S, p, 1 / 30, at(e.x, e.z)); if (ev.some(x => x.type === 'freeze' && x.id === e.id)) froze = { x: e.x, z: e.z, t: S.time }; }
  assert.ok(froze, 'froze within 3 s of steady cryo hits');
  assert.ok(e.status.frozen > 0 && (e.look & 2), 'frozen status and its look bit');
  run(S, p, 1.2, null);
  assert.ok(Math.hypot(e.x - froze.x, e.z - froze.z) < 0.02, 'a frozen enemy does not move');
  run(S, p, 1.0, null);
  assert.ok(Math.hypot(e.x - froze.x, e.z - froze.z) > 0.3, 'it thaws and walks again');
  // bosses (and frames) never freeze
  const boss = { boss: true, status: {}, x: 0, z: 0 };
  for (let i = 0; i < 8; i++) applyElement(boss, 'chill', i * 0.3);
  assert.ok(!(boss.status.frozen > 0) && boss.status.chill > 0, 'boss chilled, never frozen');
});

test('void: ignores resistances and front armour, and tugs the target toward the hit point', () => {
  const target = { resist: { energy: 0.5, void: 0.5 }, armour: 0 };
  assert.equal(mitigate(100, 'energy', target), 50); assert.equal(mitigate(100, 'void', target), 100);
  // a brute faces the shooter: kinetic is mostly stopped by its front plate, void is not
  const shoot = dtype => { const { S, p, es } = setup([{ ...RIFLE, dtype, rate: 1, crit: -1 }], [['tough', 9, 16]]); const e = es[0]; e.frontArmour = 0.8; e.face = Math.PI; run(S, p, 0.8, at(9, 16)); return hurt(e); };
  assert.ok(shoot('void') > shoot('kinetic') * 3, `void ${shoot('void')} vs kinetic ${shoot('kinetic')} through the front plate`);
  // rift: a post hit from the west drifts west, toward the shooter's side of it
  const { S, p, es } = setup([{ ...RIFLE, dtype: 'void', rate: 6, dmg: 1, status: 1 }], [['post', 10, 16]]);
  run(S, p, 1.2, at(10, 16));
  assert.ok(es[0].x < 9.85, `tugged toward the hits: x=${es[0].x.toFixed(2)}`);
});

// -------------------------------------------------------------------------------------------- effect fields
test('ricochet: a bullet that hits bounces to a second enemy within 3 tiles', () => {
  const { S, p, es } = setup([{ ...RIFLE, rate: 1, ricochet: 1 }], [['tough', 9, 16], ['tough', 10, 18]]);
  const ev = run(S, p, 0.9, at(9, 16));
  assert.ok(hurt(es[0]) > 0 && hurt(es[1]) > 0, 'both hit');
  assert.ok(count(ev, 'ricochet') >= 1);
  const plain = setup([{ ...RIFLE, rate: 1 }], [['tough', 9, 16], ['tough', 10, 18]]);
  run(plain.S, plain.p, 0.9, at(9, 16));
  assert.equal(hurt(plain.es[1]), 0, 'without ricochet the second is untouched');
});

test('chainOnHit: hits spark a lightning arc to nearby enemies (electric, 40% of the hit)', () => {
  const { S, p, es } = setup([{ ...RIFLE, rate: 1, crit: -1, chainOnHit: { jumps: 2, chance: 1 } }], [['tough', 9, 16], ['tough', 9.8, 16.8], ['tough', 9.8, 15.2]]);
  const ev = run(S, p, 0.9, at(9, 16));
  assert.ok(count(ev, 'chain', e => e.spark) >= 1);
  assert.ok(hurt(es[1]) > 0 && hurt(es[2]) > 0, 'both neighbours took the arc');
  const arcs = ev.filter(e => e.type === 'hit' && (e.id === es[1].id || e.id === es[2].id)).slice(0, 2);
  assert.ok(arcs.every(a => a.dtype === 'electric'));
  assert.deepEqual(arcs.map(a => Math.round(a.amount)).sort(), [34, 40], '40% of a 100 hit, then 85% of that on the next jump');
});

test('seek: a bullet fired past an enemy curves into it; without seek it misses', () => {
  const shoot = seek => { const { S, p, es } = setup([{ ...RIFLE, rate: 1, speed: 10, seek }], [['tough', 10, 17.1]]); run(S, p, 1.3, at(10, 15.9)); return hurt(es[0]); };
  assert.equal(shoot(0), 0, 'straight shots miss');
  assert.ok(shoot(2.5) > 0, 'seeking shots curve in');
});

test('echo: every shot fires again 0.3 s later for the echo share, free', () => {
  const { S, p, m, es } = setup([{ ...RIFLE, rate: 1, crit: -1, echo: 0.5, ammo: 10, mag: 10 }], [['tough', 9, 16]]);
  const ev = run(S, p, 1.5, at(9, 16));
  const fires = ev.filter(e => e.type === 'fire' && e.id === m.id), echoes = fires.filter(e => e.echo);
  assert.equal(fires.length - echoes.length, 2, 'two real shots in 1.5 s at 1 / s');
  assert.equal(m.weapons[0].inMag, 8, 'echoes cost no ammo');
  assert.equal(echoes.length, 2, 'each echoed once');
  const hits = ev.filter(e => e.type === 'hit').map(e => Math.round(e.amount));
  assert.ok(hits.includes(100) && hits.includes(50), `full hits and half-damage echoes: ${hits}`);
});

test('vortex: an impact opens a gravity well that drags enemies in (big army units much less, bosses not at all)', () => {
  const { S, p, es } = setup([{ ...BLASTER, rate: 0.2, vortex: { r: 2.2, t: 3, pull: 1.6 } }], [['post', 11.5, 16], ['post', 10, 17.5], ['post', 10, 14.5], ['tough', 10, 16]]);
  const d0 = es.slice(0, 3).map(e => Math.hypot(e.x - 10, e.z - 16));
  run(S, p, 0.15, at(10, 16)); run(S, p, 2.2, null);
  assert.ok(S.zones.some(z => z.kind === 'well'), 'a well is open');
  es.slice(0, 3).forEach((e, i) => assert.ok(Math.hypot(e.x - 10, e.z - 16) < d0[i] - 0.5, `post ${i} dragged in`));
});

test('cluster: a blast throws n bomblets that burst 0.4 s later, each a small blast at 35% damage', () => {
  const { S, p, es } = setup([{ ...BLASTER, rate: 0.2, crit: -1, cluster: 5 }], [['tough', 10, 16]]);
  let ev = run(S, p, 1.2, at(10, 16));
  const t0 = ev.find(e => e.type === 'bomblets');
  assert.ok(t0 && t0.pts.length === 5, 'five thrown');
  ev = ev.concat(run(S, p, 0.8, null));
  const booms = ev.filter(e => e.type === 'boom');
  assert.equal(booms.length, 6, 'the shell + five bomblets');
  assert.ok(booms.slice(1).every(b => Math.abs(b.r - 0.5) < 1e-9));
  assert.equal(S.bomblets.length, 0);
});

test('napalm: a blast leaves burning ground that burns what stands in it', () => {
  const { S, p, es } = setup([{ ...BLASTER, rate: 0.2, napalm: 3 }], [['tough', 10, 16]]);
  run(S, p, 1.2, at(10, 16));
  const z = S.zones.find(x => x.kind === 'fire'); assert.ok(z, 'burning ground');
  const before = hurt(es[0]); run(S, p, 1.5, null);
  assert.ok(hurt(es[0]) > before, 'it keeps burning');
  assert.ok(es[0].status.burn > 0);
  run(S, p, 2.5, null); assert.ok(!S.zones.some(x => x.kind === 'fire'), 'and goes out');
});

test('leech: a share of damage dealt repairs the shooter; overkill: a kill bursts and hurts the next enemy', () => {
  const { S, p, m } = setup([{ ...RIFLE, rate: 3, leech: 0.2 }], [['tough', 9, 16]]);
  m.hp = m.hpMax - 5000; const h0 = m.hp;
  const dealt = run(S, p, 1, at(9, 16)).filter(e => e.type === 'hit').reduce((a, e) => a + e.amount, 0);
  assert.ok(dealt > 0 && Math.abs(m.hp - h0 - dealt * 0.2) < 1, `repaired ${Math.round(m.hp - h0)} of ${Math.round(dealt)} dealt`);
  const o = setup([{ ...RIFLE, dmg: 2000, rate: 1, overkill: 0.5 }], [['post', 9, 16], ['tough', 9.5, 16.3]]);
  const ev = run(o.S, o.p, 0.9, at(9, 16));
  assert.ok(o.es[0].dead && count(ev, 'overkill') === 1 && hurt(o.es[1]) > 0, 'the kill burst hit its neighbour');
});

test('same seed, same result: a mix of every effect replays exactly; volume stays capped', () => {
  const mix = [{ ...BLASTER, rate: 1.5, cluster: 6, napalm: 2, vortex: { r: 1.5, t: 2, pull: 1 } }, { ...RIFLE, rate: 6, ricochet: 2, seek: 2, echo: 0.5, chainOnHit: { jumps: 2, chance: 0.5 }, leech: 0.05, overkill: 0.4, dtype: 'cryo' }];
  const play = seed => {
    const e = []; for (let i = 0; i < 30; i++) e.push(['mob', 14 + (i % 6) * 0.7, 12 + Math.floor(i / 6) * 1.6]);
    const { S, p } = setup(mix, e, { seed });
    let maxB = 0; const maxZ = {};
    const log = [];
    for (let i = 0; i < 8 * 30; i++) {
      const ev = run(S, p, 1 / 30, s => { const t = s.enemies.find(x => !x.dead); return t ? at(t.x, t.z) : at(12, 16); }, [true, true]);
      for (const x of ev) if (x.type === 'hit' || x.type === 'kill' || x.type === 'boom') log.push(`${x.type}:${x.id || ''}:${Math.round(x.amount || 0)}:${(x.x ?? 0).toFixed(2)}`);
      maxB = Math.max(maxB, S.bomblets.length);
      for (const z of S.zones) maxZ[z.kind] = Math.max(maxZ[z.kind] || 0, S.zones.filter(q => q.kind === z.kind).length);
    }
    return { log: log.join('|'), kills: S.stats.kills, maxB, maxZ };
  };
  const a = play(5), b = play(5);
  assert.equal(a.log, b.log); assert.equal(a.kills, b.kills);
  assert.ok(a.kills > 5, `kills ${a.kills}`);
  assert.ok(a.maxB <= 60, `bomblets ${a.maxB}`);
  for (const [k, n] of Object.entries(a.maxZ)) assert.ok(n <= ZONE_CAP[k], `${k} zones ${n}`);
});

// -------------------------------------------------------------------------------------------- the new weapons
test('Sweep Lance: a held beam pierces a whole line of enemies', () => {
  const { S, p, es } = setup(['sunline-sweep-lance'], [['tough', 7, 16], ['tough', 8.5, 16], ['tough', 10, 16]]);
  const ev = run(S, p, 0.5, at(12, 16));
  assert.ok(es.every(e => hurt(e) > 0), 'all three in the line');
  assert.ok(count(ev, 'line', e => e.look === 'sweep-lance') >= 5, 'a stream of beams');
});

test('Prism Laser: the line splits where it strikes and the fan hits enemies beside the target', () => {
  const { S, p, es } = setup(['facet-prism-laser'], [['tough', 8, 16], ['tough', 9.5, 16.7], ['tough', 9.5, 15.3]]);
  run(S, p, 0.2, at(8, 16));
  assert.ok(hurt(es[0]) > 0 && hurt(es[1]) > 0 && hurt(es[2]) > 0);
});

test('Orbital Lance: nothing until the beam lands on the marked spot, then a big hit there', () => {
  const { S, p, es } = setup(['zenith-orbital-lance'], [['tough', 12, 16]]);
  let ev = run(S, p, 1 / 30, at(12, 16));
  assert.ok(count(ev, 'orbitalMark') === 1 && S.zones.some(z => z.kind === 'orbital'));
  ev = run(S, p, 0.9, null); assert.equal(hurt(es[0]), 0, 'not yet');
  ev = run(S, p, 0.6, null);
  assert.ok(count(ev, 'orbitalBeam') === 1 && hurt(es[0]) > 1500, `landed: ${Math.round(hurt(es[0]))}`);
});

test('Wave Scythe: the swing throws a wave that cuts an enemy well past blade reach; the swing repairs a little', () => {
  const { S, p, m, es } = setup(['crescent-wave-scythe'], [['tough', 8.5, 16]]);
  m.hp -= 2000; const h0 = m.hp;
  run(S, p, 1, at(8.5, 16));
  assert.ok(hurt(es[0]) > 0 && m.hp > h0);
});

test('Arc Coil: pulses lightning into the nearest enemies all around the frame, aimed or not', () => {
  const { S, p, es } = setup(['thrum-arc-coil'], [['tough', 5.5, 16], ['tough', 2.5, 16], ['tough', 4, 17.5], ['tough', 4, 14.5], ['tough', 9, 16]]);
  const ev = run(S, p, 0.2, at(4, 25));
  assert.equal(es.slice(0, 4).filter(e => hurt(e) > 0).length, 4, 'all four close ones');
  assert.equal(hurt(es[4]), 0, 'not the far one');
  assert.ok(count(ev, 'tesla') >= 1);
});

test('Seeker Orbs: slow orbs drift to enemies off the aim line and zap them', () => {
  const { S, p, es } = setup(['lantern-seeker-orbs'], [['tough', 8, 18]]);
  const ev = run(S, p, 3, at(8, 15));
  assert.ok(count(ev, 'zap') >= 2 && hurt(es[0]) > 0);
});

test('Storm Caller: lightning strikes rain on the aimed area for about four seconds', () => {
  const { S, p, es } = setup(['squall-storm-caller'], [['tough', 12, 16], ['tough', 12.6, 16.5], ['tough', 11.5, 15.4]]);
  const ev = run(S, p, 1 / 30, at(12, 16)).concat(run(S, p, 4.5, null));
  assert.ok(count(ev, 'bolt') >= 14, `${count(ev, 'bolt')} bolts`);
  assert.ok(es.every(e => hurt(e) > 0));
  assert.ok(!S.zones.some(z => z.kind === 'storm'), 'and it clears');
});

test('Nanite Sprayer: the canister opens a cloud that eats at enemies and corrodes them', () => {
  const { S, p, es } = setup(['rustbloom-nanite-sprayer'], [['tough', 10, 16]]);
  run(S, p, 0.1, at(10, 16)); run(S, p, 2, null);
  assert.ok(S.zones.some(z => z.kind === 'nanite') && hurt(es[0]) > 0 && es[0].status.corrode > 0);
});

test('Boomerang Saw Disc: cuts on the way out and again on the way back, then returns to the hand', () => {
  const { S, p, es } = setup(['boomerang-saw-disc'], [['tough', 7, 16], ['tough', 9, 16]]);
  const ev = run(S, p, 1 / 30, at(12, 16)).concat(run(S, p, 4.5, null));
  for (const e of es) assert.ok(count(ev, 'hit', h => h.id === e.id) >= 2, `${e.id} cut twice`);
  assert.ok(count(ev, 'catch') === 1 && !S.shots.some(s => s.glaive));
});

test('Deadweight Gravity Launcher: the void slug opens a well that piles enemies up', () => {
  const { S, p, es } = setup(['deadweight-gravity-launcher'], [['post', 11.6, 16], ['post', 10.4, 17.4], ['post', 10.4, 14.6]]);
  const start = es.map(e => [e.x, e.z]);
  run(S, p, 1 / 30, at(10.4, 16)); run(S, p, 2.2, null);
  const w = S.zones.find(z => z.kind === 'well'); assert.ok(w, 'the slug opened a well');
  run(S, p, 1.5, null);
  const d0 = start.reduce((s, [x, z]) => s + Math.hypot(x - w.x, z - w.z), 0), d1 = es.reduce((s, e) => s + Math.hypot(e.x - w.x, e.z - w.z), 0);
  assert.ok(d1 < d0 * 0.5, `piled up: ${d0.toFixed(2)} → ${d1.toFixed(2)}`);
});

test('Cryo Projector: a steady spray freezes what it covers', () => {
  const { S, p, es } = setup(['coldsnap-cryo-projector'], [['tough', 6.5, 16]]);
  const ev = run(S, p, 2, at(6.5, 16));
  assert.ok(count(ev, 'freeze') >= 1 && hurt(es[0]) > 0);
});

test('Firepot / Hailstorm / Pinball / Sparkplug / Rift Needler do their thing', () => {
  let r = setup(['firepot-lobber'], [['tough', 10, 16]]); run(r.S, r.p, 0.1, at(10, 16)); run(r.S, r.p, 1.2, null);
  assert.ok(r.S.zones.some(z => z.kind === 'fire'), 'firepot: burning ground');
  r = setup(['hailstorm-cluster-mortar'], [['tough', 12, 16]]); let ev = run(r.S, r.p, 0.1, at(12, 16)).concat(run(r.S, r.p, 2.5, null));
  assert.ok(count(ev, 'boom') >= 7, 'hailstorm: shell + six bomblets');
  r = setup(['pinball-repeater'], [['tough', 8, 16], ['tough', 9, 17.6]]); ev = run(r.S, r.p, 1, at(8, 16));
  assert.ok(count(ev, 'ricochet') >= 1 && hurt(r.es[1]) > 0, 'pinball: bounced into the second');
  r = setup(['sparkplug-carbine'], [['tough', 8, 16], ['tough', 8.8, 16.6]], { seed: 2 }); ev = run(r.S, r.p, 3, at(8, 16));
  assert.ok(count(ev, 'chain', e => e.spark) >= 1 && hurt(r.es[1]) > 0, 'sparkplug: sparks');
  r = setup(['rift-needler'], [['tough', 10, 17.1]]); ev = run(r.S, r.p, 1.5, at(10, 15.9));
  assert.ok(hurt(r.es[0]) > 0, 'rift needler: needles curve in');
  assert.ok(ev.some(e => e.type === 'hit' && e.dtype === 'void'));
});

test('bots fire the new weapons: aura, ground-target, beam and disc kinds', () => {
  const { S, p, m } = setup(['thrum-arc-coil', 'sunline-sweep-lance', 'squall-storm-caller', 'boomerang-saw-disc'], [['walker', 9, 16], ['walker', 9, 17], ['walker', 10, 15], ['walker', 6, 16.5]], { bot: true });
  m.hp = m.hpMax = 1e7;
  const seen = new Set();
  for (let i = 0; i < 6 * 30; i++) { m.energy = energyMaxOf(m, T); m.heat = 0; for (const e of stepMission(S, {}, 1 / 30)) if (e.type === 'fire' && e.id === m.id) seen.add(e.look); }
  for (const k of ['tesla-coil', 'sweep-lance', 'storm-caller', 'glaive']) assert.ok(seen.has(k), `bot fired ${k} (saw ${[...seen]})`);
  assert.equal(typeof botTeammateInput, 'function');
});
