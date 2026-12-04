// node --test prototypes/oathwild/tests/rules/reports-dec04.test.mjs
// Owner bug reports 2026-12-04 in classes / casters / abilities:
//   #238 an off-hand wand doesn't shoot          #242 Lightning Strike: instant cast, the strike 0.25 s later
//   #257 Fireball's reach follows camera pitch   #241 a wand-training talent when the class already has wands
//   #240 rings rolled "enhanced armour %"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { createWorld, addPlayer, spawnMonster, step } from '../../js/rules/combat.js';
import { makeRng } from '../../js/rules/farhold.js';
import { finishCaster } from '../../js/rules/casters.js';
import { describeItem, describeSpell } from '../../js/rules/describe.js';
import { talentRefusal, talentDef } from '../../js/rules/talents.js';
import { attrTotals } from '../../js/rules/sheet.js';
import { profSources } from '../../js/rules/proficiency.js';
import { pitchReach, reachAt, REACH } from '../../js/client/play/reach.js';
import { castRow } from '../../js/rules/classes.js';

const DT = 1 / rules.data.combat.tickHz;
const SP = rules.data.spells.spells;

function wand(id, el = 'fire') {
  const it = rules.rpg.loot.generate('wand', 'magic', 'high', { rng: makeRng(7), ilvl: 3, level: 3, raw: true });
  it.id = id; it.attune = el; finishCaster(rules, it);
  return it;
}
function dummy(world, x, z) {
  const m = spawnMonster(world, 'vale_wolf', 3, [x, z]);
  m.hp = m.maxHp = 1e7; m.speed = 0; m.aggroRange = 0; m.attackEvery = 1e6;
  return m;
}
function attackFor(world, u, seconds) {
  const ev = [];
  const input = { aim: { origin: [0, 1.5, 0], dir: [0, 0, 1] }, attack: true };
  for (let n = 0; n < Math.round(seconds / DT); n++) for (const e of step(world, DT, { [u.id]: n === 0 ? input : {} })) ev.push({ ...e, time: world.t });
  return ev;
}

// ---------------------------------------------------------------- #238

test('#238: a wand in the off hand fires its own style right after the main hand\'s attack, from the left hand, for the off-hand share', () => {
  const char = buildCharacter(rules, PLANS.mage.slice(0, 3), { seed: 9 });
  char.gear.weapon = wand('main-w', 'arcane');
  char.gear.offhand = wand('off-w', 'fire');
  const world = createWorld(rules, { seed: 3 });
  const u = addPlayer(world, char, { at: [0, 0] }); u.safeUntil = 1e9;
  assert.ok(u.sheet.offCaster, 'the sheet has the off-hand wand\'s plan');
  assert.equal(u.sheet.offCaster.element, 'fire');
  dummy(world, 0, 6);
  const ev = attackFor(world, u, 1.2);
  const atk = ev.filter(e => e.t === 'attack' && e.who === u.id);
  const main = atk.find(e => !e.off), off = atk.find(e => e.off);
  assert.ok(main, 'the main hand attacks'); assert.ok(off, 'and the off-hand wand fires too');
  assert.equal(off.el, 'fire'); assert.equal(off.echo, 1, 'it never moves the main hand\'s attack clock');
  assert.ok(off.time - main.time >= 0.1 && off.time - main.time <= 0.25, `right after (${(off.time - main.time).toFixed(2)} s)`);
  // the off-hand wand's card says so, with numbers
  const card = JSON.stringify(describeItem(rules, char, char.gear.offhand));
  assert.match(card, /In the off hand: fires its .+ right after each of your attacks, for \d+–\d+ Fire damage \(60% of its own\)/);
});

test('#238: an off-hand wand also follows a sword swing; an orb or tome in the off hand stays a rider (no second attack)', () => {
  const char = buildCharacter(rules, PLANS.warrior.slice(0, 3), { seed: 9 });
  char.gear.offhand = wand('off-w2', 'lightning');
  const world = createWorld(rules, { seed: 3 });
  const u = addPlayer(world, char, { at: [0, 0] }); u.safeUntil = 1e9;
  dummy(world, 0, 2);
  const ev = attackFor(world, u, 1.2);
  assert.ok(ev.some(e => e.t === 'attack' && e.who === u.id && e.off && e.el === 'lightning'), 'the wand fires after the swing');
  const orb = rules.rpg.loot.generate('orb', 'magic', 'high', { rng: makeRng(2), ilvl: 3, level: 3, raw: true }); finishCaster(rules, orb);
  const c2 = buildCharacter(rules, PLANS.mage.slice(0, 3), { seed: 9 }); c2.gear.weapon = wand('w3'); c2.gear.offhand = orb;
  const w2 = createWorld(rules, { seed: 3 }); const u2 = addPlayer(w2, c2, { at: [0, 0] });
  assert.equal(u2.sheet.offCaster, null);
});

// ---------------------------------------------------------------- #242

test('#242: Lightning Strike casts at once (no wind-up) and strikes 0.25 s later', () => {
  assert.equal(SP.lightning_strike.cast, undefined); assert.equal(SP.lightning_strike.delay, 0.25);
  const char = buildCharacter(rules, PLANS.mage.slice(0, 6), { seed: 3 });
  const world = createWorld(rules, { seed: 2 });
  const u = addPlayer(world, char, { at: [0, 0] }); u.mp = u.maxMp = 1e4; u.safeUntil = 1e9;
  const m = dummy(world, 0, 6);
  const ev = [];
  for (let n = 0; n < 20; n++) for (const e of step(world, DT, { [u.id]: { aim: { dir: [0, 0, 1] }, ...(n === 0 ? { cast: { spell: 'lightning_strike', at: [0, 0, 6] } } : {}) } })) ev.push({ ...e, time: world.t });
  assert.ok(!ev.some(e => e.t === 'castStart'), 'no wind-up');
  const cast = ev.find(e => e.t === 'cast' && e.spell === 'lightning_strike');
  assert.ok(cast && Math.abs(cast.time - DT) < 1e-6, 'it goes off on the press');
  const hit = ev.find(e => e.t === 'hit' && e.to === m.id && e.spell === 'lightning_strike');
  assert.ok(hit && Math.abs(hit.time - cast.time - 0.25) < DT + 1e-6, `the strike lands 0.25 s later (${hit && (hit.time - cast.time).toFixed(2)})`);
  const rows = describeSpell(rules, char, 'lightning_strike').rows;
  assert.equal(rows.find(r => r.label === 'Cast').value, 'Instant, lands after 0.25s');
  assert.ok(castRow(rules, char, 'lightning_strike').castPower === undefined || castRow(rules, char, 'lightning_strike').castPower === 1, 'no wind-up power');
});

// ---------------------------------------------------------------- #257

test('#257: Fireball reach follows the camera pitch — full range about level, still a good way looking down, never past its range', () => {
  assert.equal(pitchReach(0), REACH.far); assert.equal(pitchReach(-0.5), REACH.far, 'looking up: the full reach');
  assert.equal(pitchReach(REACH.down), REACH.near); assert.equal(pitchReach(1.4), REACH.near);
  let last = Infinity;
  for (let p = 0; p <= 1.1; p += 0.05) { const d = pitchReach(p); assert.ok(d <= last + 1e-9, 'never grows as the camera tilts further down'); last = d; }
  const range = SP.fireball.range;
  // the crosshair meets the ground 4 m ahead under a camera looking down at 0.6 rad: the ball now goes further
  const from = { x: 0, z: 0 }, dir = { x: 0, z: 1 };
  const p = reachAt([0, 0, 4], from, dir, 0.6, range);
  const d = Math.hypot(p[0], p[2]);
  assert.ok(d > 4 && Math.abs(d - pitchReach(0.6, { far: Math.min(range, REACH.far) })) < 1e-9, `${d.toFixed(1)} m`);
  assert.ok(Math.abs(p[0]) < 1e-9, 'along the aim');
  // further than the pitch's reach: the crosshair wins; past the range: clamped (the server clamps the same)
  assert.deepEqual(reachAt([0, 0, 28], from, dir, 0.6, range), [0, 0, 28]);
  assert.ok(Math.hypot(...reachAt([0, 0, 3], from, dir, -0.3, 12).filter((_, i) => i !== 1)) <= 12 + 1e-9);
});

// ---------------------------------------------------------------- #241

test('#241: Wand Training stays shut for a class that already trains wands (and says where from); others may still take it', () => {
  const def = talentDef(rules, 'wand_training');
  assert.deepEqual(def.grants.prof, ['wand']);
  const ctx = c => ({ attrs: attrTotals(rules, c), profs: profSources(rules, c) });
  const mage = buildCharacter(rules, PLANS.mage.slice(0, 3), { seed: 1 });
  mage.level = 6; mage.talents = {};
  assert.ok(profSources(rules, { ...mage, gear: {} }).wand?.length, 'a mage trains wands');
  const why = talentRefusal(rules, mage, 'wand_training', ctx(mage));
  assert.match(why || '', /You can already use Wands \(from .*Mage.*\)/);
  const war = buildCharacter(rules, PLANS.warrior.slice(0, 6), { seed: 1 });
  war.talents = {};
  const wwhy = talentRefusal(rules, war, 'wand_training', ctx(war));
  assert.doesNotMatch(wwhy || '', /can already use/, 'a warrior can still learn wands');
  // a worn item's training never shuts a talent (you may take the item off)
  assert.doesNotMatch(talentRefusal(rules, war, 'plate_training', ctx(war)) || '', /can already use .*\(from .*(Ring|Amulet|Helm)/);
});

// ---------------------------------------------------------------- #240

test('#240: rings and amulets roll no "enhanced" share and their cards never say "enhanced armour"; armour still does', () => {
  const blank = { gear: {}, classLevels: {}, nodes: {}, level: 8, attributes: {} };
  let jewel = 0;
  for (const base of ['ring', 'amulet', 'necklace']) {
    for (let i = 0; i < 40; i++) {
      const it = rules.rpg.loot.generate(base, i % 2 ? 'rare' : 'magic', 'high', { rng: makeRng(100 + i), ilvl: 8, level: 8 });
      if (!it) break;
      jewel++;
      assert.equal(it.power?.enhanced || 0, 0, `${it.name}: no enhanced share`);
      assert.doesNotMatch(JSON.stringify(describeItem(rules, blank, it)), /enhanced armour/i, it.name);
    }
  }
  assert.ok(jewel >= 40, `jewellery made: ${jewel}`);
  // an old saved ring that still carries a roll: no line on its card
  const old = rules.rpg.loot.generate('ring', 'rare', 'high', { rng: makeRng(5), ilvl: 8, level: 8 }) || rules.rpg.loot.generate('amulet', 'rare', 'high', { rng: makeRng(5), ilvl: 8, level: 8 });
  old.power = { ...(old.power || {}), enhanced: 0.6 };
  assert.doesNotMatch(JSON.stringify(describeItem(rules, blank, old)), /enhanced armour/i);
  // a rare chest piece still rolls it
  const keys = Object.keys(rules.data.items.armorBases).filter(k => (rules.data.items.armorBases[k].armor || 0) > 0);
  const chest = rules.rpg.loot.generate(keys[0], 'rare', 'high', { rng: makeRng(3), ilvl: 8, level: 8 });
  assert.ok(chest.power.enhanced > 0);
  assert.match(JSON.stringify(describeItem(rules, blank, chest)), /enhanced armour/i);
});
