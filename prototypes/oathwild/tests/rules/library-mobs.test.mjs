// node --test prototypes/oathwild/tests/rules/library-mobs.test.mjs
// 1. Monsters drawn with the Model Library's Meshy models (data/library-mobs.json, render/library-mobs.js): every
//    mapped monster is a real monster, its model file exists, its clip map covers idle / walk / run / attack / cast /
//    hit / death and every clip it names is in the GLB, its weapons are kinds Grimring's weapons.js builds, and its
//    height keeps a goblin-size or bigger body in step with the hero (1.8 m).
// 2. Owner report #180 (2026-11-29, "goblin shaman shoots arrows?"): every caster monster's shot is a spell bolt of its
//    element (projectile `vis` 'w:<element>:bolt' + a `cast` projectile event), never an arrow; archers still shoot arrows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { rules } from './setup.mjs';
import { createWorld, addPlayer, spawnMonster, step, monsterDef, monsterShot } from '../../js/rules/combat.js';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';

const ROOT = new URL('../../../../', import.meta.url);           // the playground
const LIB = JSON.parse(readFileSync(new URL('../../data/library-mobs.json', import.meta.url), 'utf8'));
const MONS = rules.data.monsters.monsters;
const NEED = ['idle', 'walk', 'run', 'attack', 'cast', 'hit', 'death'];

/** The clip names inside a GLB (its JSON chunk). */
function glbClips(file) {
  const b = readFileSync(file);
  const len = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + len).toString('utf8'));
  return new Set((j.animations || []).map(a => a.name));
}

test('every monster mapped to a Model Library model has a model file and a clip map that covers what the game plays', () => {
  const bad = [];
  const weapons = readFileSync(new URL('prototypes/grimring/js/render/weapons.js', ROOT), 'utf8');
  for (const [id, row] of Object.entries(LIB.monsters)) {
    if (!MONS[id]) bad.push(`${id}: no such monster in data/monsters.json`);
    const m = LIB.models[row.model];
    if (!m) { bad.push(`${id}: model ${row.model} has no clip map in models`); continue; }
    const file = new URL(`model-library/models/${row.model}.glb`, ROOT);
    if (!existsSync(file)) { bad.push(`${id}: ${file.pathname} missing`); continue; }
    const have = glbClips(file);
    for (const k of NEED) {
      if (!m.clips[k]) bad.push(`${row.model}: no "${k}" in its clip map`);
      else if (!have.has(m.clips[k])) bad.push(`${row.model}: "${k}" → "${m.clips[k]}" is not a clip in the GLB (${[...have].join(', ')})`);
    }
    for (const [k, v] of Object.entries(m.clips)) if (!have.has(v)) bad.push(`${row.model}: ${k} → ${v} not in the GLB`);
    for (const kind of Object.values(m.weapon || {})) if (!new RegExp(`\\b${kind}\\b\\s*(:|\\()`).test(weapons)) bad.push(`${row.model}: weapon ${kind} not built by grimring weapons.js`);
    if (!(row.height >= 1.0 && row.height <= 3.2)) bad.push(`${id}: height ${row.height} m`);
  }
  assert.deepEqual(bad, []);
});

test('sizes read right next to the hero: an ogre clearly bigger than a person, nothing mapped shorter than a goblin', () => {
  const H = id => LIB.monsters[id]?.height;
  assert.ok(H('hill_ogre') >= 2.5, 'the ogre stands well over the hero');
  for (const [id, r] of Object.entries(LIB.monsters)) assert.ok(r.height >= 1.1, `${id} ${r.height}`);
});

const casters = Object.keys(MONS).map(id => monsterDef(rules, id)).filter(d => d?.ranged && (d.role === 'caster' || (d.ranged.element && d.ranged.element !== 'physical')));

test('report #180: every caster monster throws a spell bolt of its element, never an arrow', () => {
  assert.ok(casters.length >= 5, `found ${casters.length} casters`);
  const bad = [];
  for (const d of casters) {
    const s = monsterShot(d);
    if (!s.cast || !/^w:[a-z]+:bolt$/.test(s.vis || '')) bad.push(`${d.id}: ${JSON.stringify(s)}`);
    else if (d.ranged.element !== 'physical' && s.vis !== `w:${d.ranged.element}:bolt`) bad.push(`${d.id}: ${s.vis} is not its element ${d.ranged.element}`);
  }
  assert.deepEqual(bad, []);
  for (const id of ['bandit_crossbow', 'skeleton_archer']) assert.equal(monsterShot(monsterDef(rules, id)).cast, false, `${id} still shoots arrows`);
});

test('report #180 in the sim: a goblin shaman\'s shot leaves as its element\'s bolt with a cast event; a crossbowman\'s as an arrow', () => {
  for (const [id, cast, el] of [['goblin_shaman', true, 'nature'], ['bandit_crossbow', false, null]]) {
    const world = createWorld(rules, { seed: 11 });
    const p = addPlayer(world, buildCharacter(rules, PLANS.warrior.slice(0, 3), { seed: 4, gearLevel: 3 }), { at: [0, 0] });
    p.hp = p.maxHp = 1e6;
    spawnMonster(world, id, 3, [0, 14]);
    let shot = null, ev = null;
    for (let t = 0; t < 30 && !shot; t += 0.05) {
      const out = step(world, 0.05, { [p.id]: {} });
      ev = ev || out.find(e => e.t === 'projectile' && e.who !== p.id) || null;
      shot = world.projectiles.find(b => b.owner !== p.id) || null;
    }
    assert.ok(shot, `${id} shot at the hero`);
    if (cast) { assert.equal(shot.ctx.vis, `w:${el}:bolt`); assert.equal(ev?.cast, 1); }
    else { assert.equal(shot.ctx.vis, undefined); assert.ok(!ev?.cast); }
  }
});
