// Heroes' Tabard extra clips (2026-12-03, js/game/hero-clips.js): every weapon a hero can hold gets a fitting attack
// chain, every chain / spell clip is a real Tabard extra clip with a measured stroke (contact moment + trail path), two
// blades swing as a pair, a shield brings its block, and the bow starts near full draw so it looses right after the shot.
// node --test prototypes/oathwild/tests/rules/hero-clips.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHAINS, HEAVY, SPIN, CAST, BOW_FROM, heldKinds, wantedClips, styleFor } from '../../js/game/hero-clips.js';
import { EXTRA, weaponKind } from '../../../../avatar-3d/tabard/js/anims-catalog.js';

const T = new URL('../../../../avatar-3d/tabard/', import.meta.url);
const items = JSON.parse(readFileSync(new URL('data/items.json', T), 'utf8')).items;
const strokes = JSON.parse(readFileSync(new URL('data/anims/strokes.json', T), 'utf8')).clips;

test('every chain, heavy blow, spin and cast is a Tabard extra clip with a measured stroke', () => {
  for (const list of [...Object.values(CHAINS), Object.values(HEAVY), Object.values(SPIN), Object.values(CAST)]) for (const c of list) {
    assert.ok(EXTRA[c], `${c} is an extra clip`);
    const s = strokes[c]; assert.ok(s, `${c} has a stroke`);
    assert.ok(s.contact > 0 && s.contact <= s.seconds, `${c}: contact ${s.contact} inside the clip (${s.seconds} s)`);
    assert.ok(s.path.length >= 3, `${c}: a stroke path`);
  }
  assert.ok(BOW_FROM < strokes.bow.contact && strokes.bow.contact - BOW_FROM < 0.2, 'the bow looses within 0.2 s of its start point');
});

test('every main-hand item a hero can hold gets an attack chain (or a caster cast)', () => {
  let n = 0;
  for (const [id, it] of Object.entries(items)) {
    if (it.slot !== 'mainhand') continue;
    if (it.farm) continue;   // Tabard's farm tools (Larkfield's work clips, 2026-12-03): no Oathwild item maps to them
    if (it.trade) continue;  // Tabard's town & trades hand tools (O6 2026-12-04): townsfolk props, not hero weapons
    const k = heldKinds(id, null, items);
    const ok = CHAINS[k.chain] || CAST[k.main] || k.main === 'lantern';
    assert.ok(ok, `${id} (${it.name}) -> ${k.main}: no chain`);
    n++;
  }
  assert.ok(n > 40, `${n} main-hand items`);
});

test('two blades swing as a pair, a shield blocks, a staff casts and spins', () => {
  const first = (slot, kind) => Object.keys(items).find(id => items[id].slot === slot && weaponKind(id, items[id].name) === kind);
  const sword = first('mainhand', 'sword'), dagger = first('mainhand', 'dagger'), shield = first('offhand', 'shield'), staff = first('mainhand', 'staff');
  assert.equal(heldKinds(sword, sword, items).chain, 'dual');
  assert.equal(heldKinds(dagger, dagger, items).chain, 'daggers');
  const sw = heldKinds(sword, shield, items);
  assert.equal(sw.chain, 'sword');
  assert.ok(wantedClips(sw).includes('block') && wantedClips(sw).includes('slash'));
  assert.equal(styleFor(sw, 'bash'), 'bash');
  const st = heldKinds(staff, null, items);
  assert.equal(styleFor(st, 'wand'), 'castStaff');
  assert.equal(styleFor(st, 'spin'), 'staffSwing');
  assert.equal(styleFor(heldKinds(null, null, items), 'swing'), null, 'bare hands keep the library clips');
  for (const c of wantedClips(sw)) assert.ok(EXTRA[c], c);
});
