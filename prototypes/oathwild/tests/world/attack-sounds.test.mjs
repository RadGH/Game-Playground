// Every weapon kind sounds like itself (2026-12-05, owner REPEAT report: "the wand attack uses a bow sound" — a wand's
// bolt reached the client as a plain projectile and every plain projectile played 'arrow.shot').
// node --test prototypes/oathwild/tests/world/attack-sounds.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WEAPON_SOUNDS, CASTER_SOUND, shotSound, casterAttackSound, arrowHitSound } from '../../js/client/play/attack-sounds.js';
import { rules } from '../rules/setup.mjs';
import { buildCharacter } from '../rules/bot.mjs';
import { PLANS } from '../rules/plans.mjs';
import { createWorld, addPlayer, spawnMonster, step } from '../../js/rules/combat.js';
import { makeRng } from '../../js/rules/farhold.js';
import { finishCaster } from '../../js/rules/casters.js';

const json = u => JSON.parse(readFileSync(new URL(u, import.meta.url), 'utf8'));
const IDS = new Set(json('../../../../sfx/data/catalog.json').sounds.map(s => s.id));
const KINDS = Object.keys(json('../../data/inventory.json').weights.weapon);
const BOWLIKE = /^arrow\./;
const MAGIC = /^(wand\.|spell\.|magic\.|cast\.)/;
const BOWS = ['bow', 'crossbow'];
const CASTERS = ['wand', 'tome', 'staff', 'scepter', 'orb'];

test('every weapon kind of the game has its own row, every id a real Sound Lab id', () => {
  assert.ok(KINDS.length >= 15, `weapon kinds from data/inventory.json: ${KINDS}`);
  for (const k of KINDS) {
    const row = WEAPON_SOUNDS[k];
    assert.ok(row, `${k} has no sound row`);
    for (const id of [row.attack, row.hit, row.magic].filter(Boolean)) assert.ok(IDS.has(id), `${k}: ${id} is not a Sound Lab id`);
  }
});

test('bows sound like bows, magic like magic, and nothing else plays a bow string', () => {
  for (const k of BOWS) { assert.match(WEAPON_SOUNDS[k].attack, BOWLIKE, k); assert.match(WEAPON_SOUNDS[k].hit, /^arrow\.hit\./, k); }
  for (const k of CASTERS) assert.match(WEAPON_SOUNDS[k].magic, MAGIC, `${k}'s magic`);
  for (const k of ['wand', 'tome']) assert.match(WEAPON_SOUNDS[k].attack, MAGIC, k);
  for (const k of KINDS.filter(k => !BOWS.includes(k))) assert.doesNotMatch(WEAPON_SOUNDS[k].attack || '', /^arrow\.shot$/, `${k} must not twang a bow`);
  assert.equal(CASTER_SOUND, 'wand.bolt');
});

test('events: a magic bolt zaps, an arrow twangs, a javelin whooshes, a caster monster zaps', () => {
  assert.equal(shotSound({ t: 'projectile', vis: 'w:fire:fan' }), 'wand.bolt');
  assert.equal(shotSound({ t: 'projectile', cast: 1 }), 'wand.bolt');
  assert.equal(shotSound({ t: 'projectile', shot: 'bow' }), 'arrow.shot');
  assert.equal(shotSound({ t: 'projectile', shot: 'crossbow' }), 'arrow.shot');
  assert.equal(shotSound({ t: 'projectile', shot: 'javelin' }), 'melee.swing');
  for (const shape of ['cone', 'beam', 'nova', 'lob', 'ground']) assert.equal(casterAttackSound({ shape }), 'wand.bolt', shape);
  assert.equal(casterAttackSound({ shape: 'melee' }), 'melee.swing');
  for (const shape of ['bolt', 'pool', 'burst']) assert.equal(casterAttackSound({ shape }), null, `${shape}: sounds on its projectile / its own look`);
  assert.equal(arrowHitSound({ shot: 'bow', blocked: 0 }), 'arrow.hit.flesh');
  assert.equal(arrowHitSound({ shot: 'bow', blocked: 12 }), 'arrow.hit.armor');
  assert.equal(arrowHitSound({ vis: 'w:fire:bolt' }), null);
  assert.equal(arrowHitSound({}), null);
});

// ---- the real sim: what the server sends for a wand (every style) and a bow, and what the client then plays
const DT = 1 / rules.data.combat.tickHz;
function arena(weapon) {
  const char = buildCharacter(rules, PLANS.mage.slice(0, 3), { seed: 9 });
  char.gear.weapon = weapon; delete char.gear.offhand;
  const world = createWorld(rules, { seed: 3 });
  const u = addPlayer(world, char, { at: [0, 0] });
  u.safeUntil = 1e9;
  const m = spawnMonster(world, 'vale_wolf', 3, [0, 8]);
  m.hp = m.maxHp = 1e7; m.speed = 0; m.aggroRange = 0; m.attackEvery = 1e6;
  return { world, u };
}
function sounds(A) {
  const input = { aim: { origin: [0, 1.5, 0], dir: [0, 0, 1] }, attack: true };
  const played = [];
  for (let n = 0; n < 60; n++) for (const e of step(A.world, DT, { [A.u.id]: n < 20 ? input : {} })) {
    if (e.t === 'projectile' && e.who === A.u.id && !e.spell) played.push(shotSound(e));
    if (e.t === 'attack' && e.who === A.u.id) played.push(casterAttackSound(e));
    if (e.t === 'hit' && e.from === A.u.id && !e.spell) played.push(arrowHitSound(e) || 'other-hit');
  }
  return played.filter(Boolean);
}

test('sim: every wand style plays the wand bolt, never the bow sound', () => {
  const styles = Object.entries(rules.data.casterForms.styles).filter(([, s]) => !s.tome).map(([k]) => k);
  assert.ok(styles.length >= 5);
  for (const style of styles) {
    const it = rules.rpg.loot.generate('wand', 'magic', 'high', { rng: makeRng(4), ilvl: 3, level: 3, raw: true });
    it.attune = 'fire'; it.castStyle = style; finishCaster(rules, it); it.castStyle = style;
    const played = sounds(arena(it));
    assert.ok(played.length, `${style}: something sounds`);
    assert.ok(!played.some(id => BOWLIKE.test(id)), `${style}: ${played}`);
    assert.ok(played.includes('wand.bolt'), `${style}: ${played}`);
  }
});

test('sim: a bow twangs and its arrow lands with an arrow hit', () => {
  const bow = rules.rpg.loot.generate('bow', 'normal', 'medium', { rng: makeRng(2), ilvl: 3, level: 3, raw: true });
  assert.ok(bow.ranged, 'a bow is a ranged weapon');
  const played = sounds(arena(bow));
  assert.ok(played.includes('arrow.shot'), `${played}`);
  assert.ok(played.some(id => /^arrow\.hit\./.test(id)), `${played}`);
  assert.ok(!played.includes('wand.bolt'));
});
