// R5: every spell, shot look and boss area has a Spell Kit look that exists, with the phase it is used for (game-standards
// §14: impact over the true shape, a ground that lingers ≥ 1.3 s), and the shapes come from the rules.
//   node --test prototypes/wyrmroad/tests/render/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('../../../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { spellShape } = await import('../../js/render/spell-look.js');

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const L = J('../../data/spell-looks.json'), classes = J('../../data/classes.json'), enemies = J('../../data/enemies.json');
const V = J('../../../../avatar-3d/spellkit/data/visuals.json').visuals;
const id = l => (typeof l === 'string' ? l : l?.visual);
const SCHOOLS = new Set(['fire', 'ice', 'frost', 'holy', 'nature', 'arcane', 'shadow', 'lightning', 'poison', 'physical', 'fel', 'dawn', 'moon', 'haste', 'blood', 'bleed', 'true']);
const ok = (l, where) => {
  assert.ok(V[id(l)], `${where}: no Spell Kit visual "${id(l)}"`);
  if (typeof l === 'object' && l.school) assert.ok(SCHOOLS.has(l.school), `${where}: unknown colour set "${l.school}"`);
};

test('every spell (class spells and charm spells) has a cast and an impact look; areas leave ground that lingers ≥ 1.3 s', () => {
  for (const sp of Object.keys(classes.spells)) {
    const R = L.spells[sp]; assert.ok(R, `${sp}: no look in data/spell-looks.json`);
    ok(R.cast, `${sp}.cast`);
    ok(R.impact?.look || R.cast, `${sp}.impact`);
    assert.ok(['disc', 'ring', 'line', 'spin', 'cuts', 'none'].includes(R.impact?.shape), `${sp}: impact shape`);
    if (R.linger) { ok(R.linger, `${sp}.linger`); assert.ok(V[id(R.linger)].linger, `${sp}: "${id(R.linger)}" has no ground that stays`); }
    if (R.aura) { ok(R.aura, `${sp}.aura`); assert.ok(V[id(R.aura)].aura, `${sp}: "${id(R.aura)}" has no aura`); }
    const S = classes.spells[sp], area = S.aoe || S.heal || S.zone || S.channel || S.hits;
    if (area && R.impact.shape !== 'none') assert.ok(R.linger, `${sp}: an area spell leaves something on the ground (§14.5)`);
    if (R.linger) assert.ok((R.seconds ?? spellShape(S).seconds ?? 1.3) >= 1.3, `${sp}: lingers ≥ 1.3 s`);
  }
});

test('the drawn size is the rule\'s size', () => {
  assert.equal(spellShape(classes.spells.ground_slam).r, classes.spells.ground_slam.aoe.r);
  assert.equal(spellShape(classes.spells.holy_light).r, classes.spells.holy_light.heal.r);
  assert.equal(spellShape(classes.spells.sanctuary).seconds, classes.spells.sanctuary.zone.time);
  assert.equal(spellShape(classes.spells.iron_gale).r, classes.spells.iron_gale.channel.r);
  assert.equal(spellShape(classes.spells.shadow_step).len, classes.spells.shadow_step.step.dist);
  assert.equal(spellShape(classes.spells.meteor).delay, classes.spells.meteor.aoe.delay);
});

test('every shot look the game fires and every boss area look it maps has a kit visual with the phase it needs', () => {
  const looks = new Set(), areas = new Set();
  const walk = (o, k) => { if (!o || typeof o !== 'object') return; if (typeof o.look === 'string') (['shot', 'fan'].includes(k) ? looks : areas).add(o.look); for (const [kk, v] of Object.entries(o)) walk(v, kk); };
  for (const d of [...Object.values(enemies.foes), ...Object.values(enemies.bosses)]) for (const m of d.moves || []) walk(m, 'move');
  for (const S of Object.values(classes.spells)) walk(S, 'spell');
  for (const [look, S] of Object.entries(L.shots)) { ok(S, `shots.${look}`); assert.ok(V[id(S)].travel, `shots.${look}: "${id(S)}" does not fly`); if (S.burst) ok(S.burst, `shots.${look}.burst`); }
  for (const look of ['fire', 'bolt', 'arrow', 'thorn', 'lantern', 'glass', 'wyrmfire', 'bluelamp']) if (looks.has(look)) assert.ok(L.shots[look], `the "${look}" shot flies as a kit missile`);
  for (const [look, Z] of Object.entries(L.zones)) { ok(Z, `zones.${look}`); assert.ok(areas.has(look) || looks.has(look), `zones.${look}: no move uses this look`); }
  for (const look of ['roots', 'fire', 'embers', 'greenfire', 'molten', 'arrows']) if (areas.has(look)) assert.ok(L.zones[look], `the boss area "${look}" has a look`);
});
