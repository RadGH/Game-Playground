// Live report #4 (2026-11-16): "Character does not appear to wear weapons". Heroes now wear what they equip
// (js/rules/gear-look.js + data/gear-looks.json, copied from Thousandvale's gear-look.js). These tests check:
//   * every item base in data/item-bases.json resolves to a real avatar-3d gear-catalog model of the right slot;
//   * a real Chibi 2.6 body built from a hero with a sword has the sword's vertices on the right hand's grip bone,
//     next to the hand, and nothing there with empty hands;
//   * swapping weapons on a LIVE body (setAvatar, what actors.js does) changes the model in the hand and the hold the
//     attack clips read (a bow draws, a greatsword is two-handed, two daggers dual-wield, a shield rides the left arm).
// Run: node --test prototypes/rogueloot/tests/rules/gear-look.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { heroAvatar, compactGear, gearSig } from '../../js/rules/gear-look.js';

register('../../../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { createChibi2Character } = await import('../../../../avatar-3d/js/chibi2.js');
const { normalizeAvatar } = await import('../../../../avatar-2d/js/render.js');

const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const table = read('../../data/gear-looks.json');
const bases = read('../../data/item-bases.json').bases;
const catalog = read('../../../../avatar-3d/data/gear-catalog.json').rows;
const rowsOf = id => catalog.filter(r => r.id === id);
const B = Object.fromEntries(bases.map(b => [b.id, b]));
const item = (base, rarity = 'normal') => ({ uid: 'u' + base, base, rarity });

test('every item base is drawn with a gear-catalog model of the right slot', () => {
  const wrong = [];
  for (const b of bases) {
    const eq = { [b.slot === 'ring' ? 'ring1' : b.slot]: item(b.id) };
    const av = heroAvatar({ top: { id: 'tunic' }, accessory: { id: 'none' } }, eq, { table, bases });
    const want = { weapon: ['held', av.held], offhand: ['offhand', av.offhand], head: ['hat', av.hat], chest: ['top', av.top], feet: ['shoes', av.shoes],
      hands: ['top', av.top?.gloves], belt: ['decor', av.decor], neck: ['accessory', av.accessory], ring: ['accessory', av.accessory?.ring] }[b.slot];
    assert.ok(want, `no rule for slot ${b.slot}`);
    const [slot, part] = want;
    if (!part?.id || part.id === 'none') { wrong.push(`${b.id}: nothing drawn`); continue; }
    if (!rowsOf(part.id).some(r => r.slot === slot)) wrong.push(`${b.id}: ${part.id} is not a ${slot} model`);
  }
  assert.deepEqual(wrong, []);
});

test('the table names only real catalog models and real bases', () => {
  const ids = new Set(catalog.map(r => r.id));
  const bad = [];
  for (const [sec, kinds] of [['weapon', table.weapon], ['offhand', table.offhand]]) for (const [k, id] of Object.entries({ ...kinds.byBase, ...kinds.byKind })) if (!ids.has(id)) bad.push(`${sec}.${k}=${id}`);
  for (const s of ['head', 'chest', 'hands', 'feet']) for (const [k, id] of Object.entries({ ...table.armour[s].byBase, ...table.armour[s].byProf })) if (!ids.has(id)) bad.push(`${s}.${k}=${id}`);
  // and the avatar normaliser keeps every one of them (an id it does not know is silently swapped for its default)
  const SLOT = { weapon: 'held', offhand: 'offhand', head: 'hat', chest: 'top', feet: 'shoes' };
  for (const [sec, slot] of Object.entries(SLOT)) {
    const T = table[sec] || table.armour[sec];
    for (const id of new Set(Object.values({ ...T.byBase, ...(T.byKind || T.byProf) }))) if (normalizeAvatar({ [slot]: { id } })[slot]?.id !== id) bad.push(`normaliser drops ${slot} ${id}`);
  }
  for (const id of new Set(Object.values(table.armour.hands.byProf))) if (normalizeAvatar({ top: { id: 'tunic', gloves: { id } } }).top.gloves?.id !== id) bad.push('normaliser drops gloves ' + id);
  for (const k of [...Object.keys(table.weapon.byBase), ...Object.keys(table.offhand.byBase), ...Object.keys(table.armour.colour.byBase)]) if (!B[k]) bad.push('unknown base ' + k);
  assert.deepEqual(bad, []);
});

test('the main hand is always what is equipped; a weapon in the off hand is drawn as a weapon', () => {
  const look = { held: { id: 'lute' }, offhand: { id: 'torch' }, hat: { id: 'straw' }, top: { id: 'tunic' } };
  const bare = heroAvatar(look, {}, { table, bases });
  assert.equal(bare.held.id, 'none'); assert.equal(bare.offhand.id, 'none'); assert.equal(bare.hat.id, 'straw', 'an empty head keeps the look');
  const dual = heroAvatar(look, { weapon: item('stiletto'), offhand: item('hooked_dirk') }, { table, bases });
  assert.equal(dual.held.id, 'fh_dagger'); assert.equal(dual.offhand.id, 'g5_kris');
  const plate = heroAvatar(look, { head: item('great_helm', 'legendary'), hands: item('plate_gauntlets') }, { table, bases });
  assert.equal(plate.hat.id, 'great_helm'); assert.equal(plate.hat.color2, '#c8a24a', 'legendary armour gets the gold trim');
  assert.equal(plate.top.id, 'tunic'); assert.equal(plate.top.gloves.id, 'g5_plate_gauntlets');
  // the roster's compact form draws the same thing
  const eq = { weapon: item('claymore', 'rare'), offhand: item('kite_shield'), chest: item('mail_hauberk') };
  assert.deepEqual(heroAvatar(look, compactGear(eq), { table, bases }), heroAvatar(look, eq, { table, bases }));
  assert.notEqual(gearSig(eq), gearSig({ ...eq, weapon: item('footman_sword') }));
  assert.equal(gearSig(eq), gearSig(compactGear(eq)));
});

// ---------------------------------------------------------------- the real body
const BODY = { v25: true, v26: true, textures: false, anims: ['idle', 'attack'], park: true };
const LOOK = { hair: { id: 'short', color: '#4a3020' }, top: { id: 'tunic', color: '#5a6a4a' } };
/** Vertices skinned (mostly) to a bone, with their bind-pose positions. */
function onBone(body, name) {
  const bones = body.skeleton.bones, bi = bones.findIndex(b => b.name === name), pts = [];
  body.group.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, p = o.geometry.attributes.position;
    for (let i = 0; i < si.count; i++) if (si.getX(i) === bi && sw.getX(i) > 0.5) pts.push(new THREE.Vector3().fromBufferAttribute(p, i));
  });
  return pts;
}
const bonePos = (body, name) => { body.group.updateMatrixWorld(true); return body.skeleton.bones.find(b => b.name === name).getWorldPosition(new THREE.Vector3()); };

test('an equipped sword is built on the right hand bone, and swapping weapons changes it on the live body', async () => {
  const body = await createChibi2Character(heroAvatar(LOOK, {}, { table, bases }), BODY);
  assert.equal(onBone(body, 'gripR').length, 0, 'empty hands hold nothing');

  await body.setAvatar(heroAvatar(LOOK, { weapon: item('footman_sword') }, { table, bases }));
  const sword = onBone(body, 'gripR');
  assert.ok(sword.length > 50, `a sword is on the grip bone (${sword.length} vertices)`);
  assert.equal(body.hold.right, 'blade');
  // the hilt is in the fist: some of the model is within 6 cm of the grip bone, and the blade reaches past the hand
  const g = bonePos(body, 'gripR'), near = Math.min(...sword.map(v => v.distanceTo(g))), far = Math.max(...sword.map(v => v.distanceTo(g)));
  assert.ok(near < 0.06, `hilt in the hand (${near.toFixed(3)} m)`);
  assert.ok(far > 0.4, `blade reaches out (${far.toFixed(2)} m)`);

  await body.setAvatar(heroAvatar(LOOK, { weapon: item('claymore') }, { table, bases }));
  const great = onBone(body, 'gripR');
  assert.ok(great.length > 50 && great.length !== sword.length, 'a different model in the hand');
  assert.equal(body.hold.right, 'heavy'); assert.equal(body.hold.twoHand, true, 'a greatsword takes both hands');
  assert.ok(Math.max(...great.map(v => v.distanceTo(g))) > far, 'a greatsword is longer than a sword');

  await body.setAvatar(heroAvatar(LOOK, { weapon: item('hunting_bow'), offhand: item('back_quiver') }, { table, bases }));
  assert.equal(body.hold.left, 'bow', 'a bow is held in the left fist and drawn with the right');

  await body.setAvatar(heroAvatar(LOOK, { weapon: item('stiletto'), offhand: item('skinning_knife') }, { table, bases }));
  assert.equal(body.hold.dual, true, 'two daggers dual-wield');
  assert.ok(onBone(body, 'gripL').length > 20, 'the off-hand dagger is on the left grip');

  await body.setAvatar(heroAvatar(LOOK, { weapon: item('footman_sword'), offhand: item('heater_shield') }, { table, bases }));
  assert.equal(body.hold.left, 'shield');
  assert.ok(onBone(body, 'elbowL').length > 20, 'the strapped shield rides the left forearm');
  body.dispose();
});
