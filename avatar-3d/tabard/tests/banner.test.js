// Banner checks (node --test): the format, the short code, the generator, the factions and the branded-area data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BANNER_FORMAT, BANNER_VERSION, MAX_LAYERS, PALETTE, DIVISIONS, CHARGES, isOrdinary, normalizeBanner, encodeBanner,
  decodeBanner, generateBanner, luma, isMetal, DEFAULT_BANNER, BANNER_AI, BANNER_SHAPES, fieldShape,
} from '../js/banner.js';
import { migratePreset, normalizePreset, resolvePreset, presetJSON, PRESET_VERSION, BANNER_SLOTS } from '../js/preset.js';

const T = join(dirname(fileURLToPath(import.meta.url)), '..');
const J = p => JSON.parse(readFileSync(join(T, p), 'utf8'));
const ITEMS = J('data/items.json'), PROPS = J('data/props.json').props, AREAS = J('data/brand-areas.json'), FAC = J('data/factions.json');
const CAT = J('../fal/data/catalog.json');
const NAMES = ['Ashford Wardens', 'Oakridge Watch', 'Redmarch Company', 'Brightwater League', 'Stonehollow Clans', 'Calder Crown',
  'Wheatfield', 'Night Ravens', 'Sir Alden', 'Maple', 'Harbour Guild', 'Frostpine', 'Ironhill Smiths', 'The Lantern Inn', 'Wren', 'Duskmoor Riders'];

test('normalize: defaults, clamps, drops what it does not know, keeps at most four layers', () => {
  assert.equal(normalizeBanner(null), null);
  assert.equal(normalizeBanner(''), null);
  const b = normalizeBanner({ field: { division: 'quarterly', colors: ['#FF0000'] }, layers: [
    { charge: 'stag', color: 'gold', x: 2, y: -1, scale: 9, rot: 999 }, { charge: 'nope' }, { charge: 'fess', color: '#123456', x: 0.2 },
    { charge: 'star' }, { charge: 'moon' }, { charge: 'key' }, { charge: 'bell' }], border: { color: 'silver', width: 1 }, name: '  Wren  ' });
  assert.equal(b.format, BANNER_FORMAT); assert.equal(b.v, BANNER_VERSION); assert.equal(b.name, 'Wren');
  assert.deepEqual(b.field.colors.length, DIVISIONS.quarterly.colors); assert.equal(b.field.colors[0], '#ff0000');
  assert.equal(b.layers.length, MAX_LAYERS);
  assert.deepEqual(b.layers[0], { charge: 'stag', color: PALETTE.gold.hex, x: 1, y: 0, scale: 1.2, rot: 180, mirror: false });
  assert.deepEqual(b.layers[1], { charge: 'fess', color: '#123456', mirror: false });            // a band: no place or size
  assert.equal(b.border.width, 0.16); assert.equal(b.border.color, PALETTE.silver.hex);
  assert.equal(normalizeBanner({ field: { division: 'what' } }).field.division, 'plain');
  assert.deepEqual(normalizeBanner(b), b);                                                        // normalizing twice changes nothing
});

test('the short code round-trips every banner and is safe in a URL and a preset', () => {
  const all = [DEFAULT_BANNER, ...NAMES.flatMap(n => [0, 1, 2, 3].map(v => generateBanner(n, { variant: v }))), ...Object.values(FAC.factions).map(f => f.banner)];
  for (const b0 of all) {
    const b = normalizeBanner(b0), code = encodeBanner(b);
    assert.match(code, /^[A-Za-z0-9_.~%-]+$/, code);
    assert.ok(code.length < 160, `${code.length} chars`);
    assert.deepEqual(decodeBanner(code), b, code);
    assert.deepEqual(normalizeBanner(code), b);
    assert.deepEqual(normalizeBanner(JSON.stringify(b)), b);
  }
  assert.equal(decodeBanner('2_plain_bl_-_-'), null);                                            // an unknown version is refused
  const custom = normalizeBanner({ field: { division: 'pale', colors: ['#123abc', '#fedcba'] }, layers: [{ charge: 'lion', color: '#00ff7f', mirror: true, rot: -45 }] });
  assert.deepEqual(decodeBanner(encodeBanner(custom)), custom);
});

test('banner shapes (F5): every shape rides in the short code; older codes keep each item own outline; shields keep theirs', () => {
  const ids = Object.keys(BANNER_SHAPES);
  for (const want of ['heater', 'kite', 'square', 'round', 'pennant', 'swallowtail', 'gonfalon']) assert.ok(ids.includes(want), want);
  assert.equal(new Set(ids.map(id => BANNER_SHAPES[id].code)).size, ids.length, 'codes are unique');
  for (const id of ids) {
    assert.ok(BANNER_SHAPES[id].name && !/[_.]/.test(BANNER_SHAPES[id].code), id);
    for (const b0 of [DEFAULT_BANNER, generateBanner('Ashford Wardens', { name: 'Ashford Wardens' })]) {
      const b = normalizeBanner({ ...b0, shape: id }), code = encodeBanner(b);
      assert.equal(b.shape, id); assert.match(code, /^[A-Za-z0-9_.~%-]+$/, code);
      assert.deepEqual(decodeBanner(code), b, code);
      assert.equal(normalizePreset({ ...migratePreset(null), banner: code }).banner.shape, id, 'a saved look keeps the shape');
    }
  }
  // an older code (no shape) decodes with no shape: every item draws its own outline as before
  const old = '1_quarterly_re-si_fess.go~stag.si.50.45.62_go.8';
  assert.equal(decodeBanner(old).shape, undefined);
  assert.equal(encodeBanner(decodeBanner(old)), old);
  assert.equal(normalizeBanner({ ...DEFAULT_BANNER, shape: 'blob' }).shape, undefined);
  // where it is drawn: cloth fields take the banner's shape, a shield's own outline (poly) never changes
  const sw = normalizeBanner({ ...DEFAULT_BANNER, shape: 'swallowtail' });
  assert.equal(fieldShape(sw, 'heater'), 'swallowtail');          // a cape's crest field
  assert.equal(fieldShape(sw, 'rect'), 'swallowtail');            // a tabard panel
  assert.equal(fieldShape(sw, 'poly', true), 'poly');             // a shield (its hull outline): a kite shield stays a kite
  assert.equal(fieldShape(normalizeBanner(DEFAULT_BANNER), 'pennon'), 'pennon');   // no shape: the item's own
});

test('generator: same words, same banner; another variant, another banner; words pick charges and colours', () => {
  for (const n of NAMES) {
    assert.deepEqual(generateBanner(n), generateBanner(n));
    assert.equal(encodeBanner(generateBanner(n, { variant: 4 })), encodeBanner(generateBanner(n, { variant: 4 })));
  }
  const codes = new Set(NAMES.map(n => encodeBanner({ ...generateBanner(n), name: undefined })));
  assert.ok(codes.size >= NAMES.length - 1, 'names give different banners');
  const v = new Set([0, 1, 2, 3, 4, 5].map(i => encodeBanner({ ...generateBanner('Wren', { variant: i }), name: undefined })));
  assert.ok(v.size >= 5, 'variants differ');
  const charges = b => b.layers.map(l => l.charge);
  assert.ok(charges(generateBanner('Stag Hall')).includes('stag'));
  assert.ok(charges(generateBanner('Oakridge Watch')).some(c => c === 'tree' || c === 'tower'));
  assert.ok(charges(generateBanner('Harbour Guild')).includes('ship'));
  assert.equal(generateBanner('Wren').name, 'Wren');
});

test('generator follows the rule of tincture: a charge reads on the field under it', () => {
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const b = generateBanner('house ' + i);
    assert.ok(b.layers.length <= MAX_LAYERS);
    if (b.field.division === 'plain') {
      const f = b.field.colors[0];
      // the first layer lies on the field itself (later ones may sit on a band)
      const l = b.layers[0]; if (!l) continue;
      assert.ok(Math.abs(luma(l.color) - luma(f)) > 0.12 || isMetal(l.color) !== isMetal(f), `${encodeBanner(b)}: ${l.color} on ${f}`);
      n++;
    } else {
      assert.ok(isMetal(b.field.colors[0]) !== isMetal(b.field.colors[1]), `split pairs a metal and a colour: ${encodeBanner(b)}`);
      for (const l of b.layers.filter(x => !isOrdinary(x.charge) && x.scale > 0.4)) assert.ok(!b.field.colors.includes(l.color), `${encodeBanner(b)}: charge same as a half`);
    }
  }
  assert.ok(n > 100);
});

test('charges and divisions: original art, plain names, nothing banned', () => {
  const banned = /\b(muster|ember|veil|rim|gyre|shove|horde|alliance)\b/i;
  for (const [id, c] of Object.entries(CHARGES)) {
    assert.ok(c.name && !banned.test(c.name), id);
    if (c.kind === 'ordinary') continue;
    assert.ok(c.parts?.length, `${id} has art`);
    for (const d of [...c.parts, ...(c.holes || []), ...(c.lines || [])]) assert.match(d, /^M[-0-9.MLQAZ ]+$/, `${id}: ${d.slice(0, 40)}`);
  }
  assert.ok(Object.values(CHARGES).filter(c => c.kind !== 'ordinary').length >= 30);
  for (const id of ['stag', 'tree', 'sun', 'tower', 'lion', 'eagle', 'key', 'crown', 'star', 'wheat', 'anvil', 'ship']) assert.ok(CHARGES[id], id);
  for (const d of Object.values(DIVISIONS)) assert.ok(!banned.test(d.name));
  assert.equal(BANNER_AI.enabled, false, 'the paid AI option stays off until the owner says yes');
});

test('factions: six, original names, banners valid, kit items exist, soldier sets exist', () => {
  const ids = Object.keys(FAC.factions); assert.equal(ids.length, 6);
  const fal = new Set(CAT.items.filter(i => i.kind === 'held').map(i => 'fal:' + i.id));
  for (const [id, f] of Object.entries(FAC.factions)) {
    assert.ok(!/\b(alliance|horde|muster|ember|veil)\b/i.test(f.name + f.motto + f.about), id);
    assert.deepEqual(normalizeBanner(f.banner), { ...f.banner, layers: normalizeBanner(f.banner).layers }, id);
    assert.ok(ITEMS.items[f.cape]?.slot === 'back', `${id} cape`);
    if (f.tabard) assert.equal(ITEMS.items[f.tabard]?.slot, 'tabard');
    for (const k of ['primary', 'secondary', 'accent']) assert.match(f.colors[k], /^#[0-9a-f]{6}$/);
  }
  for (const [set, kit] of Object.entries(FAC.soldierSets)) {
    assert.ok(ITEMS.sets[set], set);
    if (kit.shield === null) continue;   // (R9, 2026-12-18) the future soldiers carry no shield
    assert.ok(ITEMS.items[kit.shield]?.slot === 'offhand' || fal.has(kit.shield), `${set} shield ${kit.shield}`);
    for (const k of ['cape', 'tabard']) if (kit[k]) assert.ok(ITEMS.items[kit[k]], `${set} ${k} ${kit[k]}`);
  }
});

test('branded areas: every record points at a real prop; every cape and shield can carry a banner', () => {
  for (const [key, rec] of Object.entries(AREAS.props)) {
    assert.ok(PROPS[key] || existsSync(join(T, 'models/props', key + '.glb')), key);
    assert.ok(existsSync(join(T, 'models/props', key + '.glb')), `${key}.glb`);
    for (const f of rec.fields) {
      assert.ok(['+z', '-z'].includes(f.face));
      assert.ok(f.hull || f.box || (f.centre && f.size), `${key}: hull, box or centre + size`);
      if (PROPS[key]?.brand && !f.emblem) { assert.deepEqual(f.centre, PROPS[key].brand.centre); assert.deepEqual(f.size, PROPS[key].brand.size); }
    }
  }
  for (const [id, p] of Object.entries(PROPS)) {
    if (p.kind === 'shield' || /^cape_/.test(id) || /^tabard_/.test(id) || p.brand) assert.ok(AREAS.props[id], `${id} has a branded area`);
  }
  for (const [id, c] of Object.entries(AREAS.chest)) {
    assert.equal(ITEMS.items[id]?.slot, 'chest', id);
    for (const b of ['male', 'female']) { assert.equal(c[b].centre.length, 2); assert.ok(c[b].size[0] > 0.05 && c[b].size[1] > 0.05); }
  }
});

test('preset v2+ keeps the banner and where it shows; v1 looks load with no banner (v3: display toggles, preset.test.js)', () => {
  assert.ok(PRESET_VERSION >= 2);
  const v1 = { format: 'tabard-look', v: 1, body: 'female', slots: { chest: { item: 'breastplate_highmoor' } } };
  const a = migratePreset(v1);
  assert.equal(a.v, PRESET_VERSION); assert.equal(a.banner, null); assert.deepEqual(a.bannerOn, BANNER_SLOTS);
  const b = generateBanner('Wren');
  const p = normalizePreset({ ...a, banner: encodeBanner(b), bannerOn: ['offhand', 'chest', 'bogus'] });
  assert.deepEqual(p.banner, b); assert.deepEqual(p.bannerOn, ['offhand', 'chest']);
  const back = migratePreset(presetJSON(p));
  assert.deepEqual(back.banner, b); assert.deepEqual(back.bannerOn, ['offhand', 'chest']);
  assert.equal(presetJSON(back), presetJSON(p));
  const r = resolvePreset(back, { data: { items: ITEMS } });
  assert.deepEqual(r.banner, b); assert.deepEqual(r.bannerOn, ['offhand', 'chest']);
  assert.equal(normalizePreset({ ...a, banner: { layers: 'junk' } }).banner.field.division, 'plain');   // a broken banner still loads
});
