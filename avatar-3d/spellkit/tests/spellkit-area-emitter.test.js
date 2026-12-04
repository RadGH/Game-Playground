// Spell Kit 2026-11-30 round: area spells (kind 'area', kit.area), emitter spells (kind 'emitter', kit.emitter), and
// the owner's fixes (breath cone only in front, chain lightning without spheres, whirlwind as an inward spin, each
// arcane missile on its own curve). Data checks + the pure logic in js/patterns.js. node --test avatar-3d/spellkit/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateVisuals, layerLists, LAYER_TYPES } from '../js/schema.js';
import { mergeVisuals } from '../js/visuals-data.js';
import { seeded, emitAngles, wrap, pulseTimes, areaStage, dropPlan, missileBend, bentPoint, particleEstimate } from '../js/patterns.js';

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..');
// the kit's visuals with Oathwild's mapping on top, as the game loads them (K10: js/visuals-data.js)
const data = mergeVisuals(JSON.parse(readFileSync(join(KIT, 'data/visuals.json'), 'utf8')), JSON.parse(readFileSync(join(KIT, '..', '..', 'prototypes/oathwild/data/spell-visuals.json'), 'utf8')));
const man = JSON.parse(readFileSync(join(KIT, 'textures/manifest.json'), 'utf8')).textures;
const V = data.visuals;
const AREA = ['hailstorm', 'fire_pillar', 'meteor_shower', 'toxic_fog', 'sacred_circle', 'thunderstorm', 'ground_fissures'];
const EMIT = ['frost_orb', 'fire_wheel', 'storm_totem', 'arcane_pulse'];
const QUALITY_LOW_BUDGET = 6000;   // spellkit.js QUALITY.low.budget (spellkit.js imports three, so the number is copied here)

test('the new section exists: 7 area spells and 4 emitters, each with a wind-up, a release and every layer resolving', () => {
  for (const id of AREA) assert.equal(V[id]?.kind, 'area', id);
  for (const id of EMIT) assert.equal(V[id]?.kind, 'emitter', id);
  const sprites = new Set(Object.keys(man).filter(k => ['particle', 'flipbook', 'rune'].includes(man[k].kind)));
  const maps = new Set(Object.keys(man).filter(k => man[k].kind !== 'flipbook'));
  for (const id of [...AREA, ...EMIT]) {
    const v = V[id];
    assert.ok(v.windup?.length >= 3 && v.release?.length >= 2, `${id}: wind-up + release`);
    assert.ok(v.windupTime >= 0.25, `${id}: wind-up at least 0.25 s (game standards)`);
    let n = 0;
    for (const [name, list] of layerLists(v)) for (const L of list) {
      n++;
      assert.ok(LAYER_TYPES.includes(L.type || 'emitter'), `${id}.${name}: ${L.type}`);
      for (const t of [L.tex, ...(L.texs || [])].filter(Boolean)) {
        const real = t.replace('{school}', 'frost');
        const sprite = ['emitter', 'flipbook'].includes(L.type || 'emitter');
        assert.ok((sprite ? sprites : maps).has(real), `${id}.${name}: texture ${t}`);
      }
    }
    assert.ok(n >= 15, `${id}: a real spell, not a stub (${n} layers)`);
  }
  assert.deepEqual(validateVisuals(data, { sprites: [...sprites], maps: [...maps] }), []);
});

test('area spells: a storm with a radius and seconds, layers that last, an impact that lands (light + shake)', () => {
  for (const id of AREA) {
    const v = V[id], S = v.storm;
    assert.ok(S.radius >= 2 && S.radius <= 8 && S.seconds >= 3, `${id}: ${S.radius} m for ${S.seconds} s`);
    assert.ok(S.layers.length >= 3, `${id}: lasting layers`);
    assert.ok(S.layers.some(L => L.type === 'decal'), `${id}: marks the ground`);
    assert.ok(v.impact.some(L => L.type === 'light') && v.impact.some(L => L.type === 'shake'), `${id}: the strike lights + shakes`);
    assert.equal(v.aim?.shape, 'circle', `${id}: aimed with a circle on the ground`);
  }
  assert.ok(V.hailstorm.storm.drop.every <= 0.08 && V.hailstorm.storm.layers.some(L => L.tex === 'frost_patch'), 'hail keeps falling over frosted ground');
  assert.ok(V.fire_pillar.storm.warn.seconds >= 0.5, 'the fire pillar warns before it slams');
  assert.ok(V.fire_pillar.impact.some(L => L.type === 'shell' && L.height >= 6), 'a tall column of fire');
  assert.ok(V.thunderstorm.storm.drop.beam, 'lightning strikes are bolts, not falling balls');
});

test('emitters: a carrier, a valid child, a pattern; children are light (no wind-up, few pieces)', () => {
  for (const id of EMIT) {
    const E = V[id].emit, child = V[E.child];
    assert.ok(child, `${id}: child ${E.child}`);
    assert.ok(['missile', 'beam'].includes(child.kind), `${id}: child is a missile or a beam`);
    assert.ok(child.plain, `${id}: ${E.child} is a plain child (no wind-up of its own)`);
    assert.ok(E.carrier.seconds >= 2 && E.carrier.layers.length >= 4, `${id}: a carrier that lasts`);
    const childPieces = particleEstimate(child.travel?.layers || []) + particleEstimate(child.impact);
    assert.ok(childPieces <= 40, `${id}: a child is ${childPieces} pieces (keep them light, there are many)`);
  }
  assert.equal(V.frost_orb.emit.pattern, 'spiral', 'the frost orb sprays in a turning spiral');
  assert.ok(V.frost_orb.emit.end.count >= 12, 'and bursts all round at the end');
  assert.equal(V.storm_totem.emit.pattern, 'targets', 'the totem zaps what is near');
  assert.equal(V.storm_totem.emit.carrier.move, 'still');
});

test('budgets: no area or emitter spell comes near the phone budget on its own', () => {
  const report = [];
  for (const id of AREA) {
    const S = V[id].storm, D = S.drop;
    let n = particleEstimate(S.layers) + particleEstimate(V[id].impact);
    if (D) {
      const inAir = Math.ceil((D.beam ? (D.beamSeconds ?? 0.22) : (D.fall ?? 0.45)) / D.every);
      const life = Math.max(...D.impact.filter(L => (L.type || 'emitter') === 'emitter').map(L => (Array.isArray(L.life) ? L.life[1] : 0.6)));
      n += inAir * particleEstimate(D.layers) + Math.ceil(life / D.every) * particleEstimate(D.impact);
      assert.ok(D.everyLow >= D.every, `${id}: phones drop at most as often`);
    }
    report.push(`${id} ${n}`);
    assert.ok(n <= QUALITY_LOW_BUDGET / 4, `${id}: ~${n} pieces at once`);
  }
  for (const id of EMIT) {
    const E = V[id].emit, child = V[E.child];
    const flight = child.kind === 'beam' ? 0.3 : (E.range ?? 6) / (E.speed ?? 14);
    const kids = Math.ceil(flight / E.every) * E.count;
    const n = particleEstimate(E.carrier.layers) + kids * particleEstimate(child.travel?.layers || []) + (E.end?.count || 0) * particleEstimate(child.travel?.layers || []);
    report.push(`${id} ${n}`);
    assert.ok(n <= QUALITY_LOW_BUDGET / 4, `${id}: ~${n} pieces at once`);
    assert.ok(!E.everyLow || E.everyLow >= E.every, `${id}: phones pulse at most as often`);
  }
});

test('the validator catches broken area and emitter data', () => {
  const bad = structuredClone(data);
  bad.visuals.frost_orb.emit.child = 'nope';
  bad.visuals.fire_wheel.emit.pattern = 'zigzag';
  delete bad.visuals.hailstorm.storm;
  bad.visuals.fire_pillar.storm.warn = { seconds: 0.1 };
  bad.visuals.arcane_pulse.emit.child = 'storm_totem';
  bad.visuals.thunderstorm.storm.drop.impact.push({ type: 'emitter', tex: 'spark_streak', rate: 30 });
  const p = validateVisuals(bad).join('\n');
  for (const want of ['frost_orb: emit.child nope', 'fire_wheel: emit.pattern zigzag', 'hailstorm: an area spell needs a storm', 'fire_pillar: a warning circle', 'arcane_pulse: emit.child storm_totem must be a missile or beam', 'thunderstorm.storm.drop.impact\\[\\d+\\]: a steady emitter'])
    assert.match(p, new RegExp(want));
});

// ------------------------------------------------------------------------------------------------ the owner's fixes
test('breath cone: nothing round the caster, every ground mark is a cone in front', () => {
  const b = V.breath_cone;
  for (const ph of ['windup', 'release']) assert.ok(!b[ph].some(L => L.at === 'caster'), `${ph}: no ring at the caster's feet`);
  for (const ph of ['impact', 'area']) for (const L of b[ph]) {
    if (L.type === 'decal') assert.ok(L.cone > 0 && L.cone < Math.PI, `${ph}: a ${L.tex} decal is a wedge in front (cone ${L.cone})`);
    if (L.type === 'shell') assert.fail(`${ph}: no wall round the caster`);
    if ((L.type || 'emitter') === 'emitter' && L.shape) assert.ok(!['ring', 'disc'].includes(L.shape), `${ph}: no ring of pieces round the caster`);
  }
});

test('chain lightning: arcs, a flash at the hand, a hit on each target — no spheres along the line', () => {
  const c = V.chain_lightning;
  assert.deepEqual(c.point, [], 'no burst at points along the chain');
  assert.deepEqual(c.area, []);
  assert.ok(c.beam.layers.every(L => L.type === 'arc'), 'the beam is only lightning arcs');
  assert.ok(c.release.some(L => L.at === 'hand_r'), 'a flash at the hand');
  assert.ok(c.impact.some(L => L.type === 'light'), 'a hit at each target');
});

test('whirlwind: a spin at waist height, pieces pulled IN, fewer pieces, nothing flung out past the radius', () => {
  const w = V.whirlwind;
  assert.ok(w.spin.turns >= 1.5 && w.spin.height >= 0.8 && w.spin.height <= 1.3 && w.spin.reach <= 0.7, 'spins round the caster inside the radius');
  assert.ok(w.sweep.filter(L => L.type === 'sweep').length >= 2, 'blade trails');
  assert.deepEqual(w.point, [], 'no bursts round the rim');
  const em = w.impact.filter(L => (L.type || 'emitter') === 'emitter');
  assert.ok(em.some(L => L.converge) && !em.some(L => ['out', 'outUp'].includes(L.dir)), 'dust and leaves are sucked inward, nothing flies out');
  const n = particleEstimate(w.impact) + particleEstimate(w.area);
  assert.ok(n <= 150, `few pieces (${n})`);
});

test('the missile volley: several missiles, each on its own seeded curve, all ending on the target', () => {
  const t = V.arcane_missile.travel;
  assert.ok(t.count >= 3 && t.bend, 'a volley with bends');
  const bends = Array.from({ length: t.count }, (_, i) => missileBend(i, t.bend, 42));
  assert.deepEqual(bends, Array.from({ length: t.count }, (_, i) => missileBend(i, t.bend, 42)), 'same seed, same curves');
  assert.ok(new Set(bends.map(b => b.side.toFixed(3))).size === t.count, 'every missile bends differently');
  assert.ok(bends.some(b => b.side < 0) && bends.some(b => b.side > 0), 'to both sides');
  for (const b of bends) {
    assert.ok(Math.abs(b.side) >= t.bend.side[0] - 1e-9 && Math.abs(b.side) <= t.bend.side[1] + 1e-9);
    assert.ok(b.speed >= t.bend.speed[0] && b.speed <= t.bend.speed[1]);
  }
  assert.notDeepEqual(missileBend(0, t.bend, 1), missileBend(0, t.bend, 2), 'another cast, other curves');
});

// ------------------------------------------------------------------------------------------------ pure logic
test('bentPoint: starts at the hand, ends exactly on the target, bulges sideways in the middle', () => {
  const a = [0, 1, 0], b = [0, 1, 10];
  assert.deepEqual(bentPoint(a, b, 0, { side: 0.3, up: 0.2 }), a);
  const e = bentPoint(a, b, 1, { side: 0.3, up: 0.2, arc: 0.1 });
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(e[i] - b[i]) < 1e-9, 'lands on the target');
  const m = bentPoint(a, b, 0.5, { side: 0.3 });
  assert.ok(Math.abs(m[0] - 3) < 1e-9 && Math.abs(m[2] - 5) < 1e-9, 'side bend = 0.3 x distance at the middle');
  const l = bentPoint(a, b, 0.5, { side: -0.3 });
  assert.ok(l[0] < 0, 'negative side bends the other way');
});

test('emitAngles: radial evenly round, spiral turns each pulse, fan spans its angle, random stays in range', () => {
  const r = emitAngles('radial', { count: 4, pulse: 0, spin: 0 });
  assert.equal(r.length, 4);
  const gaps = r.map((a, i) => wrap(r[(i + 1) % 4] - a));
  for (const g of gaps) assert.ok(Math.abs(Math.abs(g) - Math.PI / 2) < 1e-9, 'quarter turns');
  const s0 = emitAngles('spiral', { count: 3, pulse: 0, spin: 0.4 }), s2 = emitAngles('spiral', { count: 3, pulse: 2, spin: 0.4 });
  assert.ok(Math.abs(wrap(s2[0] - s0[0]) - 0.8) < 1e-9, 'the spiral arms turn 0.4 rad a pulse');
  const f = emitAngles('fan', { count: 5, fan: 1.2, base: 0.5 });
  assert.ok(Math.abs(f[0] - (0.5 - 0.6)) < 1e-9 && Math.abs(f[4] - (0.5 + 0.6)) < 1e-9 && Math.abs(f[2] - 0.5) < 1e-9, 'the fan spans 1.2 rad round the forward angle');
  const rng = seeded(5), rr = emitAngles('random', { count: 50, rng });
  assert.ok(rr.every(a => a >= -Math.PI && a <= Math.PI));
  assert.deepEqual(emitAngles('random', { count: 5, rng: seeded(9) }), emitAngles('random', { count: 5, rng: seeded(9) }), 'seeded: repeatable');
});

test('dropPlan: pieces land inside the circle, spread round it, in time order; same seed same storm', () => {
  const plan = dropPlan({ every: 0.06 }, 6, 5, 3);
  assert.ok(plan.length >= 70 && plan.length <= 130, `${plan.length} pieces in 6 s at one per 0.06 s`);
  assert.ok(plan.every(d => Math.hypot(d.x, d.z) <= 5), 'inside the radius');
  assert.ok(plan.every((d, i) => i === 0 || d.t >= plan[i - 1].t), 'in time order');
  const quad = [0, 0, 0, 0];
  for (const d of plan) quad[(d.x >= 0 ? 1 : 0) + (d.z >= 0 ? 2 : 0)]++;
  assert.ok(Math.min(...quad) >= plan.length * 0.15, `spread evenly (${quad})`);
  assert.ok(plan.some(d => Math.hypot(d.x, d.z) > 3.5) && plan.some(d => Math.hypot(d.x, d.z) < 2), 'from the middle to the edge');
  assert.deepEqual(dropPlan({ every: 0.06 }, 6, 5, 3), plan);
  assert.notDeepEqual(dropPlan({ every: 0.06 }, 6, 5, 4), plan);
  const late = dropPlan({ every: 0.1, from: 1, to: 2 }, 6, 5, 1);
  assert.ok(late.every(d => d.t >= 1 && d.t < 2), 'from / to window');
});

test('areaStage: warning circle, then the storm, then it fades', () => {
  const S = { warn: { seconds: 0.9 }, seconds: 4, fadeOut: 0.8 };
  assert.equal(areaStage(S, 0.3).stage, 'warn');
  assert.ok(Math.abs(areaStage(S, 0.45).k - 0.5) < 1e-9, 'the circle is half filled half way');
  assert.equal(areaStage(S, 1).stage, 'storm');
  assert.equal(areaStage(S, 1).strike, true, 'the strike is at the start of the storm');
  assert.equal(areaStage(S, 3).strike, false);
  assert.equal(areaStage(S, 5.2).stage, 'end');
  assert.equal(areaStage(S, 6).stage, 'done');
  assert.equal(areaStage({ seconds: 2 }, 0).stage, 'storm', 'no warning: straight in');
});

test('pulseTimes: one pulse at once, then every `every`; a full budget slows the pulses', () => {
  assert.deepEqual(pulseTimes(1, 0.25), [0, 0.25, 0.5, 0.75, 1]);
  assert.ok(pulseTimes(3, 0.1, 0.5).length < pulseTimes(3, 0.1, 1).length * 0.6);
});
