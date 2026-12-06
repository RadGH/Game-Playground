// Tabard appearance preset (js/preset.js): round trip, migration from every older saved look, missing gear, per-game
// item mappings. node --test avatar-3d/tabard/tests/preset.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRESET_FORMAT, PRESET_VERSION, SLOT_FALLBACK, CORE_SLOTS, normalizePreset, migratePreset, resolvePreset, tabardLook,
  chibiLook, presetFromTabard, presetJSON, displayOf, displayDiff, withLook, DISPLAY_DEFAULT } from '../js/preset.js';
import { applyTraits, faceCoverOf, setMaterials, MATERIALS, ARMOUR_SLOTS } from '../js/traits.js';

const T = join(dirname(fileURLToPath(import.meta.url)), '..');
const items = JSON.parse(readFileSync(join(T, 'data', 'items.json'), 'utf8'));
const DATA = { items };
const HAIR = JSON.parse(readFileSync(join(T, 'data', 'hair.json'), 'utf8'));

const TRAVELLER = {
  format: 'tabard-look', v: 1, name: 'Wren', body: 'female', skin: '#c98e66',
  face: { eyes: 'sharp', eyeColor: '#4a7a4a', brows: 'arched', marks: 'freckles', beard: 'none' },
  hair: { id: 'long_braid', color: '#8a3a20' }, colors: { primary: '#2f7f7a' },
  slots: {
    head: { item: 'helm_kettle' }, chest: { item: 'hauberk_ironlink' }, legs: { item: 'chausses_ironlink' },
    feet: { item: 'boots_ironlink' }, hands: { item: 'mitts_ironlink' }, back: { item: 'cape_wanderer' },
    mainhand: { item: 'sword_arming', ref: { game: 'oathwild', id: 'sword' } }, offhand: { item: 'shield_oakring' },
    tool: { ref: { game: 'farm', id: 'hoe_iron' } },
  },
};

test('every fallback and every item the sample traveller wears is a real Tabard item in its own slot', () => {
  for (const [slot, id] of Object.entries(SLOT_FALLBACK)) if (id) assert.equal(items.items[id]?.slot, slot, `fallback ${slot}: ${id}`);
  for (const [slot, e] of Object.entries(TRAVELLER.slots)) if (e.item) assert.equal(items.items[e.item]?.slot, slot, `${slot}: ${e.item}`);
  for (const s of CORE_SLOTS) assert.ok(items.slots[s], `core slot ${s} is a Tabard slot`);
  assert.ok(HAIR.styles[TRAVELLER.hair.id]);
});

test('round trip: a preset survives JSON and normalising unchanged, unknown slots and refs included', () => {
  const a = normalizePreset(TRAVELLER);
  assert.equal(a.format, PRESET_FORMAT); assert.equal(a.v, PRESET_VERSION);
  const b = migratePreset(JSON.parse(JSON.stringify(a)), DATA);
  assert.deepEqual(b, a);
  assert.deepEqual(migratePreset(presetJSON(a), DATA), a);          // the stored string form too
  assert.deepEqual(a.slots.tool, { ref: { game: 'farm', id: 'hoe_iron' } });
  assert.equal(presetJSON(TRAVELLER), presetJSON(JSON.parse(presetJSON(TRAVELLER))));
});

test('normalising drops malformed fields and fills the body defaults', () => {
  const p = normalizePreset({ body: 'fem', skin: 'red', hair: { id: 'not an id!', color: '#ZZZZZZ' }, face: { eyes: 7 },
    slots: { chest: 'robe_wanderer', 'Bad Slot': { item: 'x' }, legs: { item: '' }, feet: 12 } });
  assert.equal(p.body, 'female'); assert.equal(p.skin, '#e7b48f');
  assert.deepEqual(p.hair, { id: 'ponytail', color: '#5a3a22' });
  assert.equal(p.face.eyes, 'almond');
  assert.deepEqual(p.slots, { chest: { item: 'robe_wanderer' } });
});

test('migration: Oathwild saved look (server cleanLook shape, no gear)', () => {
  const ow = { body: 'female', skin: { color: '#e7b48f' }, hair: { id: 'short', color: '#3b2618' }, eyes: { id: 'round', color: '#5a3a22' },
    brows: { id: 'straight' }, extras: { id: 'none' }, facialHair: { id: 'none' }, cloth: '#8c5a2a' };
  const p = migratePreset(ow, DATA);
  assert.equal(p.body, 'female'); assert.equal(p.hair.id, 'short'); assert.equal(p.face.brows, 'straight');
  assert.equal(p.colors.primary, '#8c5a2a');
  assert.deepEqual(Object.keys(p.slots).sort(), ['chest', 'feet', 'legs']);   // nobody bare: plain clothes underneath
  assert.deepEqual(tabardLook(p), { skin: { color: '#e7b48f' }, hair: { id: 'short', color: '#3b2618' }, eyes: { id: 'round', color: '#5a3a22' },
    brows: { id: 'straight' }, extras: { id: 'none' }, facialHair: { id: 'none' } });
});

test('migration: Chibi 2.6 / Wyrmroad look (body.form, skin twice, worn parts become chibi26 refs)', () => {
  const wr = { body: { build: 'broad', form: 'fem', skin: '#a9714c' }, skin: { color: '#a9714c' }, hair: { id: 'braids', color: '#1d1714' },
    eyes: { id: 'doe', color: '#3a6a9a' }, brows: { id: 'soft' }, extras: { id: 'none' }, facialHair: { id: 'none' },
    top: { id: 'fh_tunic', color: '#336699', color2: '#aa8844' }, held: { id: 'fh_dagger' }, hat: { id: 'none' } };
  const p = migratePreset(wr, DATA);
  assert.equal(p.body, 'female'); assert.equal(p.skin, '#a9714c'); assert.equal(p.face.eyes, 'doe');
  assert.deepEqual(p.slots.chest, { ref: { game: 'chibi26', id: 'fh_tunic' }, color: '#336699' });
  assert.deepEqual(p.slots.mainhand, { ref: { game: 'chibi26', id: 'fh_dagger' } });
  assert.ok(!p.slots.head, 'a "none" part is no gear');
  assert.equal(p.colors.accent, '#aa8844');
  const back = chibiLook(p, { body: { build: 'broad' } });                 // and back to a Chibi look for the game's creator
  assert.deepEqual(back.body, { build: 'broad', form: 'fem', skin: '#a9714c' });
  assert.equal(back.top.id, 'fh_tunic'); assert.equal(back.held.id, 'fh_dagger'); assert.equal(back.hair.id, 'braids');
});

test('migration: Tabard inputs ({ body, items, look }, { body, set }, a live actor) and nothing at all', () => {
  const a = migratePreset({ body: 'male', items: ['helm_kettle', 'robe_wanderer', 'staff_oak'], look: { hair: { id: 'bun', color: '#111111' } } }, DATA);
  assert.deepEqual(a.slots, { head: { item: 'helm_kettle' }, chest: { item: 'robe_wanderer' }, mainhand: { item: 'staff_oak' } });
  assert.equal(a.hair.id, 'bun'); assert.equal(a.face.beard, 'short_beard');   // the man's default face where the look is silent
  const set = Object.keys(items.sets)[0];
  const b = migratePreset({ body: 'female', set }, DATA);
  assert.deepEqual(Object.values(b.slots).map(s => s.item).sort(), [...items.sets[set].items].sort());
  const actor = { body: 'female', worn: { chest: 'tunic_wanderer', mainhand: 'sword_arming' }, look: null };
  const c = presetFromTabard(actor, { name: 'Ash', refs: { mainhand: { game: 'farm', id: 'pitchfork' } }, colors: { primary: '#336699' } });
  assert.equal(c.name, 'Ash'); assert.equal(c.hair.id, 'ponytail');
  assert.deepEqual(c.slots.mainhand, { item: 'sword_arming', ref: { game: 'farm', id: 'pitchfork' } });
  const d = migratePreset(null);
  assert.equal(d.body, 'male'); assert.deepEqual(Object.keys(d.slots).sort(), ['chest', 'feet', 'legs']);
  assert.deepEqual(migratePreset('{not json'), d);
  const newer = migratePreset({ ...TRAVELLER, v: 99, somethingNew: 1 }, DATA);
  assert.equal(newer.newer, 99); assert.equal(newer.slots.chest.item, 'hauberk_ironlink');   // read what we know
});

test('resolve: the same traveller gives the same body, face and gear in the dressing room and in each game', () => {
  const plain = resolvePreset(TRAVELLER, { data: DATA });
  assert.equal(plain.body, 'female');
  assert.deepEqual(plain.missing, []); assert.deepEqual(plain.kept, ['tool']);       // a slot Tabard does not draw is kept
  assert.equal(plain.slots.head, 'helm_kettle'); assert.equal(plain.items.length, 8);
  // Oathwild's own mapping: its ref wins in Oathwild; any other game shows the stored Tabard item
  const OW = { mainhand: { sword: 'fal:ow-warhammer' } };
  const inOw = resolvePreset(TRAVELLER, { data: DATA, maps: { oathwild: OW }, game: 'oathwild' });
  const inWr = resolvePreset(TRAVELLER, { data: DATA, maps: { oathwild: OW }, game: 'wyrmroad' });
  assert.equal(inOw.slots.mainhand, items.items['fal:ow-warhammer'] ? 'fal:ow-warhammer' : 'sword_arming');
  assert.equal(inWr.slots.mainhand, 'sword_arming');
  assert.deepEqual(inOw.look, inWr.look); assert.deepEqual(inOw.look, plain.look);
});

test('missing gear: unknown items and unmapped game ids show a visible stand-in and are reported', () => {
  const p = { ...TRAVELLER, slots: {
    head: { item: 'helm_from_the_future' },                                  // not a Tabard item
    chest: { ref: { game: 'farm', id: 'overalls_denim' } },                  // a game with no mapping given
    legs: { ref: { game: 'farm', id: 'work_trousers' } },                    // mapped by the farm game's table
    mainhand: { ref: { game: 'farm', id: 'hoe_iron' } },                     // mapped by a function
    shoulders: { item: 'nope' },                                             // no plain stand-in for shoulders
    offhand: { item: 'robe_wanderer' },                                      // a real item, but not an off-hand
  } };
  const r = resolvePreset(p, { data: DATA });
  const by = Object.fromEntries(r.missing.map(m => [m.slot, m]));
  assert.deepEqual(by.head, { slot: 'head', wanted: 'helm_from_the_future', standIn: SLOT_FALLBACK.head });
  assert.equal(by.chest.wanted, 'farm:overalls_denim'); assert.equal(by.chest.standIn, 'tunic_wanderer');
  assert.equal(by.shoulders.standIn, null); assert.equal(by.offhand.standIn, SLOT_FALLBACK.offhand);
  assert.equal(r.slots.head, SLOT_FALLBACK.head); assert.ok(!r.slots.shoulders);
  const farm = { legs: { work_trousers: 'trousers_trail' }, ...{} };
  const farmFn = (slot, gid) => (slot === 'mainhand' && gid.startsWith('hoe') ? ['not_real', 'staff_oak'] : null);
  const r2 = resolvePreset(p, { data: DATA, maps: { farm: (slot, gid, pr) => farm[slot]?.[gid] ?? farmFn(slot, gid, pr) }, game: 'farm' });
  assert.equal(r2.slots.legs, 'trousers_trail'); assert.equal(r2.slots.mainhand, 'staff_oak');   // first real id in a list
  assert.ok(!r2.missing.some(m => m.slot === 'legs' || m.slot === 'mainhand'));
  // a flat table works too
  const r3 = resolvePreset(p, { data: DATA, maps: { farm: { work_trousers: 'trousers_trail', hoe_iron: 'staff_oak' } } });
  assert.equal(r3.slots.legs, 'trousers_trail'); assert.equal(r3.slots.mainhand, 'staff_oak');
});

// ---- the same traveller in the Tabard dressing room, Oathwild and Wyrmroad (each game's own adapter + mapping)
const OW = await import('../../../prototypes/oathwild/js/game/tabard-look.js');
const WR = await import('../../../prototypes/wyrmroad/js/render/tabard-look.js');
const { hdIndex } = await import('../../../prototypes/wyrmroad/js/render/hd-map.js');
const P = join(T, '..', '..', 'prototypes');
const H = hdIndex(JSON.parse(readFileSync(join(P, 'wyrmroad', 'data', 'hd-models.json'), 'utf8')), null, DATA);

test('one traveller: Oathwild -> preset -> Wyrmroad -> preset -> dressing room keeps body, face, hair and gear', () => {
  const char = { name: 'Wren', look: { body: 'female', skin: { color: '#c98e66' }, hair: { id: 'long_braid', color: '#8a3a20' },
    eyes: { id: 'sharp', color: '#4a7a4a' }, brows: { id: 'arched' }, extras: { id: 'freckles' }, facialHair: { id: 'none' }, cloth: '#2f7f7a' },
    gear: { chest: { baseKey: 'medium_chest' }, legs: { baseKey: 'medium_legs' }, head: { baseKey: 'heavy_head' }, weapon: { subtype: 'sword', weaponCategory: 'martial' } } };
  const p1 = OW.presetFromChar(null, char, DATA);
  assert.equal(p1.name, 'Wren'); assert.equal(p1.body, 'female'); assert.equal(p1.colors.primary, '#2f7f7a');
  assert.equal(p1.slots.chest.item, 'hauberk_ironlink'); assert.deepEqual(p1.slots.chest.ref, { game: 'oathwild', id: 'medium_chest' });
  assert.equal(p1.slots.mainhand.item, 'sword_arming'); assert.equal(p1.slots.head.item, 'helm_bulwark');
  // Oathwild reads its look back unchanged
  const { cloth, ...face } = char.look;
  assert.deepEqual(OW.lookFromPreset(p1), { ...face, cloth });
  // Wyrmroad: the creator's Chibi look carries body form + skin + face; drawn from the preset's Tabard items
  const wl = WR.lookFromPreset(p1, { body: { build: 'slim' } });
  assert.equal(wl.body.form, 'fem'); assert.equal(wl.body.skin, '#c98e66'); assert.equal(wl.hair.id, 'long_braid');
  const r1 = resolvePreset(p1, { data: DATA, maps: { chibi26: WR.wyrmroadMap(H) }, game: 'chibi26' });
  const r0 = resolvePreset(p1, { data: DATA });
  assert.deepEqual(r1.slots, r0.slots); assert.deepEqual(r1.look, r0.look); assert.equal(r1.body, 'female');
  assert.deepEqual(r0.missing, []);
  // and back from a Wyrmroad look to a preset: same traveller
  const p2 = WR.presetFromLook(H, wl, DATA);
  assert.deepEqual([p2.body, p2.skin, p2.face, p2.hair], [p1.body, p1.skin, p1.face, p1.hair]);
  assert.deepEqual(tabardLook(p2), tabardLook(p1));
});

test('a Wyrmroad hero in Chibi parts: its own mapping draws it, other games use the Tabard items it saved', () => {
  const look = { body: { form: 'masc', skin: '#8d5a3c', build: 'broad' }, skin: { color: '#8d5a3c' }, hair: { id: 'short', color: '#1d1714' },
    eyes: { id: 'round', color: '#5a3a22' }, brows: { id: 'thick' }, extras: { id: 'none' }, facialHair: { id: 'full' },
    top: { id: 'hauberk', color: '#888888' }, bottom: { id: 'pants' }, shoes: { id: 'boots' } };
  const p = WR.presetFromLook(H, look, DATA);
  assert.equal(p.body, 'male'); assert.equal(p.face.beard, 'full');
  assert.equal(p.slots.chest.ref.id, 'hauberk'); assert.ok(items.items[p.slots.chest.item], 'chest saved as a Tabard item');
  const inWr = resolvePreset(p, { data: DATA, maps: { chibi26: WR.wyrmroadMap(H) }, game: 'chibi26' });
  const inOw = resolvePreset(p, { data: DATA, game: 'oathwild' });
  assert.equal(inWr.slots.chest, inOw.slots.chest);
  assert.equal(OW.lookFromPreset(p).facialHair.id, 'full');
  // a Chibi part with no mapping anywhere: a stand-in, reported
  const odd = WR.presetFromLook(H, { ...look, top: { id: 'not_a_part' } }, DATA);
  const r = resolvePreset(odd, { data: DATA, maps: { chibi26: WR.wyrmroadMap(H) }, game: 'chibi26' });
  assert.deepEqual(r.missing.find(m => m.slot === 'chest'), { slot: 'chest', wanted: 'chibi26:not_a_part', standIn: 'tunic_wanderer' });
});

test('v3 display toggles: old looks load shown and closed; the toggles survive every path a look takes', () => {
  assert.ok(PRESET_VERSION >= 3);
  for (const old of [{ ...TRAVELLER, v: 1 }, { ...TRAVELLER, v: 2, banner: null }]) {
    const p = migratePreset(JSON.parse(JSON.stringify(old)), DATA);
    assert.equal(p.v, PRESET_VERSION); assert.deepEqual(displayOf(p), DISPLAY_DEFAULT);
    assert.equal(p.slots.head.item, 'helm_kettle');                          // gear untouched
  }
  const hid = normalizePreset({ ...TRAVELLER, showHelm: false, showCape: false, faceOpen: true });
  assert.deepEqual(displayOf(hid), { showHelm: false, showCape: false, faceOpen: true });
  assert.equal(hid.slots.head.item, 'helm_kettle', 'a hidden helmet stays worn');
  assert.deepEqual(migratePreset(presetJSON(hid), DATA), hid);               // round trip
  const r = resolvePreset(hid, { data: DATA });
  assert.equal(r.showHelm, false); assert.equal(r.showCape, false); assert.equal(r.faceOpen, true);
  assert.ok(r.items.includes('helm_kettle') && r.items.includes('cape_wanderer'));
  // junk is not a toggle
  assert.deepEqual(displayOf(normalizePreset({ showHelm: 'no', showCape: 0, faceOpen: 'yes' })), DISPLAY_DEFAULT);
  // a game's look carries only what differs; reading it back gives the toggles
  assert.deepEqual(displayDiff(hid), { showHelm: false, showCape: false, faceOpen: true });
  assert.deepEqual(displayDiff(normalizePreset(TRAVELLER)), {});
  assert.equal(migratePreset({ body: 'male', skin: { color: '#e7b48f' }, showHelm: false }, DATA).showHelm, false);
  // a live character's toggles become the preset's; withLook hands them to the traveller
  const c = presetFromTabard({ body: 'male', worn: { head: 'helm_kettle' }, look: null, display: { showHelm: false, showCape: true, faceOpen: true } });
  assert.equal(c.showHelm, false); assert.equal(c.faceOpen, true);
  assert.equal(withLook(normalizePreset(TRAVELLER), c).showHelm, false);
});

test('item traits: every armour piece has a material, face covers are known, outfits list their materials', () => {
  const D = { items: JSON.parse(JSON.stringify(items)), props: JSON.parse(readFileSync(join(T, 'data', 'props.json'), 'utf8')).props };
  const traits = JSON.parse(readFileSync(join(T, 'data', 'item-traits.json'), 'utf8'));
  applyTraits(D.items, D.props, traits);
  for (const [id, it] of Object.entries(D.items.items)) if (ARMOUR_SLOTS.includes(it.slot)) assert.ok(MATERIALS.includes(it.material), `${id}: no material (data/item-traits.json)`);
  for (const [pid, c] of Object.entries(traits.faceCovers)) {
    assert.ok(D.props[pid], `face cover for a prop that does not exist: ${pid}`);
    assert.ok(['visor', 'mask', 'fixed'].includes(c.kind), pid);
    if (c.kind !== 'fixed') assert.ok(c.part && c.open, `${pid}: an opening cover needs part + open`);
  }
  const kind = id => faceCoverOf(D, id);
  assert.deepEqual(kind('sallet_highmoor'), { kind: 'visor', canOpen: true });
  assert.deepEqual(kind('helm_ironjaw'), { kind: 'visor', canOpen: true });
  assert.deepEqual(kind('mask_nightjar'), { kind: 'mask', canOpen: true });
  for (const m of ['mask_nightjar_red', 'mask_nightjar_black', 'mask_nightjar_face']) assert.equal(kind(m)?.canOpen, true, m);   // reskins share the cut
  assert.deepEqual(kind('helm_bulwark'), { kind: 'fixed', canOpen: false });
  for (const m of ['mask_nightjar', 'mask_nightjar_face']) assert.equal(traits.faceCovers[m].open.hide, true, m + ': open = taken off (round G2)');
  assert.equal(kind('helm_kettle'), null);                                    // an open face
  assert.equal(kind('sallet_highmoor_redmarch')?.kind, 'visor');               // faction reskin
  assert.deepEqual(setMaterials(D, 'plate'), ['plate']);
  assert.deepEqual(setMaterials(D, 'nightjar'), ['leather']);
  assert.ok(setMaterials(D, 'knight').includes('mail') && setMaterials(D, 'knight').includes('plate'), 'Ironjaw knight: mail + plate');
});
