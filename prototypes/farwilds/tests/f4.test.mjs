// Far Wilds F4 — spell looks from parts on the rows Far Wilds really casts, how hits feel, dungeon patrols and ambushes,
// in Node.   node --test prototypes/farwilds/tests/f4.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootFarWilds } from '../js/rules/boot.js';
import { createHero } from '../js/rules/hero.js';
import { effectiveLoadout } from '../js/rules/trainers.js';
import { castRow } from '../../oathwild/js/rules/classes.js';
import { lookFor, partsOf, partsKey, installParts } from '../../../avatar-3d/spellkit/js/spellparts.js';
import { validateVisuals } from '../../../avatar-3d/spellkit/js/schema.js';
import { weightK, throwsBody, ultimatePush, bigBlow } from '../js/rules/feel.js';
import { buildFor, sitesOf } from '../js/rules/dungeons.js';
import { START } from '../js/rules/bands.js';
import { buildKitDungeon } from '../../oathwild/js/world/dungeon/kit.js';

const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const lib = json('../../../avatar-3d/spellkit/data/parts.json');
const visuals = json('../../../avatar-3d/spellkit/data/visuals.json').visuals;
const variants = json('../../../avatar-3d/spellkit/data/parts-variants.json').variants;
const { rules, D } = await bootFarWilds({ seed: 3 });

test('every class\'s four buttons get their own look from the parts of the row it casts', () => {
  const classes = Object.keys(D.loadouts.classes);
  assert.equal(classes.length, 27);
  for (const cls of classes) {
    const char = createHero(rules, D, { cls, name: 'T' });
    const L = effectiveLoadout(rules, D, char);
    const keys = new Set();
    for (const slot of ['finisher', 'tap', 'hold', 'ult']) {
      const row = castRow(rules, char, L[slot]);
      assert.ok(row, `${cls} ${slot} ${L[slot]} castable`);
      const look = lookFor(row, { id: L[slot], ultimate: slot === 'ult', variant: variants[L[slot]] }, { visuals, lib });
      assert.deepEqual(validateVisuals({ visuals: { [look.visual]: look.def } }).filter(p => p.startsWith(look.visual)), [], `${cls} ${slot}`);
      if (slot === 'ult') assert.ok(look.parts.ultimate && look.def.impact.some(l => l.type === 'shake'), `${cls}: the Ultimate looks big`);
      keys.add(look.visual);
    }
    assert.equal(keys.size, new Set(['finisher', 'tap', 'hold', 'ult'].map(k => L[k])).size, `${cls}: a different look for each different spell`);
  }
});

test('a talent learned changes the look of the spell it changes (the row the hero casts)', () => {
  const char = createHero(rules, D, { cls: 'mage', name: 'T' });
  const before = partsKey(partsOf(castRow(rules, char, 'fireball'), { id: 'fireball', lib, variant: 0 }));
  char.nodes = { ...(char.nodes || {}), 'mage/big_bang': 1 };
  const after = partsKey(partsOf(castRow(rules, char, 'fireball'), { id: 'fireball', lib, variant: 0 }));
  assert.notEqual(before, after);
  assert.match(after, /lob\.fire\.large/);
  // installParts follows the hero's row (refresh after the change)
  const kit = { visuals: { ...visuals }, visualFor: () => ({ visual: 'generic' }), resolve() { return null; } };
  delete char.nodes['mage/big_bang'];
  const P = installParts(kit, { lib, rowFor: id => castRow(rules, char, id), variants });
  const v0 = kit.visualFor('fireball').visual;
  char.nodes['mage/big_bang'] = 1; P.refresh();
  assert.notEqual(kit.visualFor('fireball').visual, v0);
});

test('weight: small bodies fly farther, big ones slide, bosses barely move; who tumbles', () => {
  assert.ok(weightK(0.6) > weightK(1.8) && weightK(1.8) > weightK(2.6) && weightK(2.6) > weightK(4));
  assert.ok(weightK(1.8, 'champion') < weightK(1.8));
  assert.equal(weightK(0.5, 'boss'), 0.15);
  assert.ok(throwsBody({ big: true }, 1.35, false));
  assert.ok(!throwsBody({ big: true }, 0.6, false), 'a heavy body is not thrown');
  assert.ok(!throwsBody({ big: true }, 1.7, true), 'nor a boss');
  assert.ok(!throwsBody({ big: false }, 1.7, false), 'nor by a light blow');
  assert.ok(throwsBody({ ult: true }, 1, false));
  assert.equal(ultimatePush(8, 9), 0);
  assert.ok(ultimatePush(8, 1) > ultimatePush(8, 6) && ultimatePush(8, 0) <= 4);
  assert.ok(bigBlow({ crit: true }) && bigBlow({ spell: 'x', mult: 1.2 }) && bigBlow({ amount: 30, maxHp: 100 }) && !bigBlow({ amount: 5, maxHp: 100 }));
});

test('dungeons: patrols have walkable routes, ambushes a trigger (the client walks / hides them)', async () => {
  const K = await import('../../../dungeonkit/js/dungeon.js'), V = await import('../../../dungeonkit/js/validate.js');
  const kit = { buildDungeon: K.buildDungeon, compactPlan: K.compactPlan, validateDungeon: V.validateDungeon, briefs: {}, purposes: json('../../../dungeonkit/data/purposes.json') };
  for (const t of ['sunken-keep', 'glowroot-caverns', 'ashfang-lair', 'hoarfrost-barrow']) kit.briefs[t] = json(`../../../dungeonkit/data/themes/${t}.json`);
  const ground = (x, z) => Math.sin(x / 90) * 6 + Math.cos(z / 110) * 5;
  const sites = sitesOf(D, D.T, 11, { start: [...START], ground, water: () => null, towns: [] });
  let patrols = 0, ambushes = 0;
  for (const s of sites.filter((s, i, a) => a.findIndex(q => q.theme === s.theme) === i)) {
    const made = buildFor(D, kit, s, 11);
    const Dg = buildKitDungeon(K.compactPlan(made.plan));
    for (const p of Dg.encounters.packs) {
      if (p.patrol) { patrols++; assert.ok(p.patrol.length > 1); for (const [x, z] of p.patrol) { const q = Dg.walk.standAt(x, z); assert.ok(Math.hypot(q.x - x, q.z - z) < 3, `${s.theme} ${p.id} route point on the floor`); } }
      if (p.ambush) { ambushes++; assert.ok(p.ambush.trigger > 0); }
    }
  }
  assert.ok(patrols > 0, 'patrols in the themes');
  assert.ok(ambushes > 0, 'ambushes in the themes');
});
