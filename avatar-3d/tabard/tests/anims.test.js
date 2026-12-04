// Tabard extra clips (js/anims-catalog.js + data/anims/): every clip has its Chibi source baked, every held item in
// data/items.json is a known kind with fitting attacks, and the attacks named exist. node --test avatar-3d/tabard/tests/anims.test.js
// (The clips themselves are built in a browser: tests/anim-round.mjs build / slide.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STRIKES } from '../js/anims-strike.js';
import { KITS, EXTRA, TONES, GROUP_ORDER, LIBRARY_GROUPS, WEAPON_ATTACKS, OFFHAND_ATTACKS, weaponKind, attacksFor, TOOL_CLIPS, toolOf } from '../js/anims-catalog.js';

const T = join(dirname(fileURLToPath(import.meta.url)), '..');
const items = JSON.parse(readFileSync(join(T, 'data', 'items.json'), 'utf8')).items;
const LIBRARY = ['idle', 'walk', 'run', 'runOld', 'walkOld', 'sprint', 'attack', 'ready', 'cast', 'channel', 'punch', 'hit', 'death', 'talk', 'sit', 'dance', 'jump', 'roll', 'interact', 'formal', 'crouch'];

test('every extra clip has its Chibi source sampled in data/anims/', () => {
  const files = {};
  for (const [name, c] of Object.entries(EXTRA)) {
    assert.ok(GROUP_ORDER.includes(c.group), `${name}: group ${c.group}`);
    assert.ok(c.label && !/chibi/i.test(c.label), `${name}: plain label`);
    if (!c.kit) continue;
    assert.ok(KITS[c.kit]?.clips.includes(c.src), `${name}: ${c.kit}:${c.src} is in KITS`);
    const f = join(T, 'data', 'anims', `chibi-${c.kit}.json`);
    assert.ok(existsSync(f), `${f} baked (tools/anim-bake.mjs)`);
    files[c.kit] ??= JSON.parse(readFileSync(f, 'utf8'));
    const src = files[c.kit].clips[c.src];
    assert.ok(src && src.frames.length >= 8, `${name}: frames`);
    assert.equal(src.frames[0].length, files[c.kit].rig.names.length * 7, `${name}: 7 numbers per bone`);
    if (c.tone) assert.ok(TONES[c.tone], `${name}: tone`);
  }
});

test('every held item is a known kind and has fitting attacks', () => {
  const kinds = {};
  for (const [id, it] of Object.entries(items)) {
    if (!['mainhand', 'offhand'].includes(it.slot)) continue;
    const k = weaponKind(id, it.name); assert.ok(k, id);
    (kinds[k] ||= []).push(id);
    if (it.slot === 'mainhand' && k === 'tool') assert.ok(TOOL_CLIPS[toolOf(id)]?.length, `${id}: a farm tool with its clips`);   // farm wardrobe 2026-12-03
    else if (it.slot === 'mainhand') assert.ok(WEAPON_ATTACKS[k], `${id} (${k}) has main-hand attacks`);
    const list = it.slot === 'mainhand' ? attacksFor(id, null, items) : attacksFor('sword_arming', id, items);
    assert.ok(list.length > 0, id);
  }
  // the kinds the round promised (owner F1): each present in items.json
  for (const k of ['sword', 'haft', 'dagger', 'spear', 'staff', 'wand', 'bow', 'crossbow', 'twohander', 'shield', 'orb', 'tome', 'quiver']) assert.ok(kinds[k]?.length, `items.json has ${k}`);
  assert.equal(weaponKind('wpn_quiver_hunt', "Huntsman's Quiver"), 'quiver');
  assert.equal(weaponKind('wpn_gaxe_bardiche', "Reaper's Bardiche"), 'twohander');
  assert.equal(weaponKind('wpn_mace_crownhead', 'Crownhead Sceptre'), 'haft');
  assert.equal(weaponKind('wpn_xbow_wrenwing', 'Wrenwing Hand Crossbow'), 'crossbow');
});

test('every attack named in the tables is a clip', () => {
  const all = new Set([...Object.keys(EXTRA), ...LIBRARY]);
  for (const list of [...Object.values(WEAPON_ATTACKS), ...Object.values(OFFHAND_ATTACKS), ...Object.values(LIBRARY_GROUPS)]) for (const n of list) assert.ok(all.has(n), n);
});

test('the bare-hands kit is split clip by clip for games (tools/anim-split.mjs), each copy the same as the kit', () => {
  const kit = JSON.parse(readFileSync(join(T, 'data', 'anims', 'chibi-bare.json'), 'utf8'));
  for (const [name, c] of Object.entries(EXTRA)) {
    if (c.kit !== 'bare') continue;
    const f = join(T, 'data', 'anims', 'chibi-bare', `${c.src}.json`);
    assert.ok(existsSync(f), `${name}: ${f} (run tools/anim-split.mjs bare)`);
    const one = JSON.parse(readFileSync(f, 'utf8'));
    assert.deepEqual(one.rig, kit.rig, `${name}: rig`);
    assert.equal(JSON.stringify(one.clips[c.src]), JSON.stringify(kit.clips[c.src]), `${name}: same frames as the kit (re-split after a re-bake)`);
  }
});

test('every attack clip has a measured stroke for games (data/anims/strokes.json, tools/anim-strokes.mjs)', () => {
  const S = JSON.parse(readFileSync(join(T, 'data', 'anims', 'strokes.json'), 'utf8')).clips;
  for (const list of [...Object.values(WEAPON_ATTACKS), ...Object.values(OFFHAND_ATTACKS)]) for (const c of list) {
    if (!EXTRA[c]) continue;
    assert.ok(S[c], `${c}: stroke`);
    assert.ok(S[c].contact > 0 && S[c].contact <= S[c].seconds, `${c}: contact inside the clip`);
    assert.ok(['r', 'l'].includes(S[c].hand) && S[c].path.length >= 3, `${c}: hand + path`);
  }
  assert.equal(weaponKind('fal:spiked-club', 'Spiked Club'), 'haft', "the 'pike' in 'spiked' is not a spear");
});

test('authored strikes (round G): each is listed, starts at 0, keys in time order, fist and point given', () => {
  for (const [name, P] of Object.entries(STRIKES)) {
    assert.ok(EXTRA[name]?.strike, name + ': EXTRA row marked strike');
    assert.equal(P.keys[0].t, 0, name);
    assert.ok(Math.abs(P.keys.at(-1).t - P.seconds) < 1e-6, name + ': last key at the end');
    P.keys.forEach((k, i) => { assert.ok(k.grip?.length === 3 && k.point?.length === 3, name + ' key ' + i); if (i) assert.ok(k.t > P.keys[i - 1].t, name + ' key order'); });
  }
  for (const [name, c] of Object.entries(EXTRA)) if (c.strike) assert.ok(STRIKES[name], name + ': marked strike but not authored');
  for (const n of ['wandCast', 'orbCast', 'orbChannel']) assert.equal(EXTRA[n].main, true, n + ': cast with the main hand');
});
