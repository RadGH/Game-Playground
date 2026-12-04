// The spell look standard (owner 2026-11-26: "TRIPLE the amount of graphics … Sunlance and cleave don't even do an
// attack animation"; docs/CASE-PALADIN.md recipe; ~/claude/docs/game-standards.md "Spell look standard"):
// every spell has a body move, impacts spread over the TRUE shape, ~3x the old layers, and phones are not cut.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('../../../../avatar-3d/tests/three-loader.mjs', import.meta.url);

const { shapePoints, QUALITY } = await import('../../../../avatar-3d/spellkit/js/spellkit.js');
const { Emitter } = await import('../../../../avatar-3d/spellkit/js/particles.js');
const { moveStyle } = await import('../../js/client/render/spell-look.js');
const { pose } = await import('../../js/client/render/moves.js');
const { bootRules } = await import('../../js/rules/boot.js');
const { spellRow } = await import('../../js/rules/spells.js');
// Oathwild's mapping with the kit's visuals under it, as the game loads them (K10)
const { mergeVisuals } = await import('../../../../avatar-3d/spellkit/js/visuals-data.js');
const data = mergeVisuals(JSON.parse(readFileSync(new URL('../../../../avatar-3d/spellkit/data/visuals.json', import.meta.url), 'utf8')), JSON.parse(readFileSync(new URL('../../data/spell-visuals.json', import.meta.url), 'utf8')));
const before = { cleave: 68, sunlance: 41, frost_bolt_impact: 33 };   // pieces per cast before the round (CASE-PALADIN §2)

test('impacts spread over the true shape: an arc at the reach, a ring at the radius, a line to the end', () => {
  const arc = shapePoints('arc', { at: [0, 0, 0], dir: { x: 0, z: 1 }, radius: 4, angle: 1.6, n: 5 });
  assert.equal(arc.length, 5);
  for (const p of arc) assert.ok(Math.abs(Math.hypot(p[0], p[2]) - 3) < 1e-6, 'arc points sit at 0.75 x the reach');
  assert.ok(Math.abs(Math.atan2(arc[0][0], arc[0][2]) - -0.8) < 1e-6 && Math.abs(Math.atan2(arc[4][0], arc[4][2]) - 0.8) < 1e-6, 'and span the whole arc');
  const ring = shapePoints('ring', { at: [10, 0, 5], radius: 7, n: 12 });
  assert.equal(ring.length, 12);
  for (const p of ring) assert.ok(Math.abs(Math.hypot(p[0] - 10, p[2] - 5) - 7) < 1e-6, 'ring points sit ON the radius, not 1.6 m');
  const line = shapePoints('line', { at: [0, 0, 0], dir: { x: 1, z: 0 }, length: 22, n: 8 });
  assert.ok(line[7][0] > 19 && line[7][0] < 22, 'the line reaches its true end');
  const disc = shapePoints('disc', { radius: 5, n: 12 });
  assert.ok(disc.every(p => Math.hypot(p[0], p[2]) <= 5) && Math.max(...disc.map(p => Math.hypot(p[0], p[2]))) > 4, 'a disc fills the circle');
});

test('every spell animates: cleave swings, sunlance casts, whirlwind spins, slams slam', async () => {
  const rules = await bootRules({ seed: 1 });
  const want = { cleave: 'swing', sunlance: 'cast', whirlwind: 'spin', ground_slam: 'slam', earthquake: 'overhead', shield_bash: 'bash', war_cry: 'roar', fireball: 'shoot', meteor: 'ground', charge: 'rush', leap_strike: 'leap' };
  for (const [id, style] of Object.entries(want)) if (rules.spells[id]) assert.equal(moveStyle(spellRow(rules, id, { rank: 1 }), id), style, id);
  for (const id of Object.keys(rules.spells)) {
    const style = moveStyle(spellRow(rules, id, { rank: 1 }), id);
    assert.ok(style, `${id} has a body move`);
    if (style === 'channel' || style === 'rush' || style === 'leap') continue;   // channel clip / actors.js lunge + leap
    const mid = pose(style, 0.5);
    assert.ok(mid.y || mid.lean || mid.turn || mid.fwd || mid.squash !== 1 || mid.puff !== 1, `${id} (${style}) visibly moves the body`);
  }
  assert.ok(Math.abs(pose('spin', 1).turn) > 6, 'a spin turns all the way round');
});

/** pieces a phase spawns at once (bursts + pooled objects), for a rough before/after count */
const pieces = list => (list || []).reduce((n, L) => n + ((L.type || 'emitter') === 'emitter' ? (L.burst || Math.min(L.max || 0, Math.round((L.rate || 0) * (L.duration || 0.5)))) : 1), 0);

test('every visual has a wind-up, a release and ~3x the old impact; area visuals have point + area phases', () => {
  for (const [id, v] of Object.entries(data.visuals)) {
    if (v.ref || v.kind === 'aura' || v.plain) continue;
    assert.ok(v.windup?.length >= 3, `${id}: a wind-up (≥ 0.25 s on every cast)`);
    assert.ok(v.release?.length >= 2, `${id}: a release`);
    if (v.kind !== 'shift') assert.ok((v.impact || []).some(L => L.type === 'light') && (v.impact || []).some(L => L.type === 'shake'), `${id}: impact light + shake`);
    if (['ground', 'nova', 'cone', 'melee', 'line', 'beam'].includes(v.kind)) assert.ok(v.point && v.area, `${id}: point + area phases`);
  }
  assert.ok(pieces(data.visuals.cleave_arc.impact) + 6 * pieces(data.visuals.cleave_arc.point) + pieces(data.visuals.cleave_arc.area) >= 3 * before.cleave, 'cleave: 3x');
  assert.ok(pieces(data.visuals.line_wave.impact) + 8 * pieces(data.visuals.line_wave.point) >= 3 * before.sunlance, 'sunlance: 3x');
  assert.ok(pieces(data.visuals.frost_bolt.impact) >= 3 * before.frost_bolt_impact, 'frost bolt impact: 3x');
  const fb = data.visuals.fireball;
  assert.equal(fb.kind, 'missile', 'fireball is a real projectile (owner ruling 2026-11-26)');
  assert.ok(fb.travel.layers.some(L => L.type === 'mesh' && L.size >= 0.5), 'the ball is ~twice a head');
  assert.ok(fb.travel.layers.some(L => L.gravity > 0 && L.tex === 'spark_streak'), 'embers fall from its trail');
  assert.ok(pieces(fb.impact) >= 300 && fb.impact.some(L => L.tex === 'scorch') && fb.impact.some(L => L.tex === 'ring_shock'), 'a huge explosion: blast, shockwave, scorch');
});

test('phones draw the same counts as desktops, with 2 spell lights', () => {
  assert.ok(QUALITY.low.lights >= 2, 'phone spell lights');
  const kit = { quality: 'low', pools: { add: {}, normal: {} }, tex: { sprite: () => ({ cell: 0, frames: 1 }) }, THREE: { Vector3: class { copy() { return this; } } } };
  const fx = { density: 1, oneShot: true, subst: s => s, colors: () => [[1, 1, 1], [1, 1, 1], [1, 1, 1]], color: () => [1, 1, 1] };
  const em = new Emitter(kit, fx, { burst: 30, max: 90 }, () => {});
  assert.equal(em.max, 90, 'no halving on low');
  assert.equal(em.q, 1);
});
