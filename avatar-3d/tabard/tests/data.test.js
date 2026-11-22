// Tabard data checks (node --test): the texture layout, the equipment table and the built files agree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const T = join(dirname(fileURLToPath(import.meta.url)), '..');
const J = p => JSON.parse(readFileSync(join(T, p), 'utf8'));
const R = J('data/regions.json'), I = J('data/items.json'), P = J('data/props.json').props, O = J('data/outfits.json');
const BODIES = ['male', 'female'];

function glbJson(path) {
  const b = readFileSync(path); const n = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + n).toString('utf8'));
}
const overlap = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

test('texture boxes never overlap and stay inside the atlas', () => {
  const rects = [...Object.values(R.regions), ...Object.values(R.geosets)].map(r => r.rect);
  for (const r of rects) assert.ok(r[0] >= 0 && r[1] >= 0 && r[0] + r[2] <= R.size && r[1] + r[3] <= R.size, `outside: ${r}`);
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) assert.ok(!overlap(rects[i], rects[j]), `${rects[i]} overlaps ${rects[j]}`);
});

test('every armour slot paints real boxes, and every box belongs to one slot or the skin', () => {
  const owned = new Map();
  for (const [slot, regs] of Object.entries(R.slots)) for (const r of regs) {
    assert.ok(R.regions[r], `${slot} names unknown box ${r}`);
    assert.ok(!owned.has(r), `${r} painted by both ${owned.get(r)} and ${slot}`); owned.set(r, slot);
  }
  for (const [g, d] of Object.entries(R.geosets)) assert.ok(R.slots[d.slot], `geoset ${g} has unknown slot ${d.slot}`);
});

test('every item names a real slot, painting, swap-in piece and prop', () => {
  for (const [id, it] of Object.entries(I.items)) {
    assert.ok(I.slots[it.slot], `${id}: unknown slot ${it.slot}`);
    assert.ok(it.name && !/_/.test(it.name), `${id}: needs a player-facing name`);
    if (it.paint) {
      assert.ok(O.outfits[it.paint], `${id}: unknown painting ${it.paint}`);
      assert.ok(R.slots[it.slot], `${id}: a painted item must be in a painted slot`);
      for (const b of BODIES) assert.ok(existsSync(join(T, 'models', b, it.paint + '.webp')), `${id}: models/${b}/${it.paint}.webp missing`);
    }
    for (const g of [...(it.geosets || []), ...(it.hides || [])]) assert.ok(R.geosets[g], `${id}: unknown swap-in piece ${g}`);
    for (const g of it.geosets || []) assert.equal(R.geosets[g].slot, it.slot, `${id}: ${g} belongs to ${R.geosets[g].slot}`);
    if (it.attach) assert.ok(P[it.attach], `${id}: unknown prop ${it.attach}`);
  }
});

test('outfit sets wear at most one item per slot', () => {
  for (const [id, s] of Object.entries(I.sets)) {
    const slots = s.items.map(x => I.items[x]?.slot);
    assert.ok(slots.every(Boolean), `${id}: unknown item`);
    assert.equal(new Set(slots).size, slots.length, `${id}: two items in one slot`);
  }
});

test('body files carry the skeleton and every swap-in piece', () => {
  for (const b of BODIES) {
    const g = glbJson(join(T, 'models', b + '.glb'));
    const names = new Set(g.nodes.map(n => n.name));
    assert.ok(names.has('Body'), `${b}: no Body mesh`);
    for (const gs of Object.keys(R.geosets)) assert.ok(names.has('geo_' + gs), `${b}: no geo_${gs}`);
    assert.equal(g.skins[0].joints.length, 65, `${b}: skeleton is not the 65-bone library skeleton`);
    for (const bone of ['pelvis', 'Head', 'hand_r', 'lowerarm_l', 'clavicle_l', 'spine_03']) assert.ok(names.has(bone), `${b}: no ${bone}`);
  }
});

test('every prop has a model and a place on both bodies', () => {
  const socks = J('models/props/sockets.json');
  for (const [id, p] of Object.entries(P)) {
    assert.ok(existsSync(join(T, 'models', 'props', id + '.glb')), `prop ${id} has no model`);
    for (const b of BODIES) {
      const s = socks[b][id];
      assert.ok(Array.isArray(s) && s.length === (p.place.both ? 2 : 1), `${b}/${id}: wrong socket count`);
      for (const k of s) assert.equal(k.matrix.length, 16, `${b}/${id}: socket matrix`);
    }
  }
});

test('animation clips the page offers exist in the library file', () => {
  const g = glbJson(join(T, 'models', 'anims.glb'));
  const have = new Set(g.animations.map(a => a.name));
  const all = readFileSync(join(T, 'js', 'tabard.js'), 'utf8');
  const src = all.slice(all.indexOf('export const CLIPS = {'), all.indexOf('};', all.indexOf('export const CLIPS = {')));
  const clips = [...src.matchAll(/\b[a-z]+: '([A-Z][A-Za-z0-9_]+)'/g)].map(m => m[1]);
  assert.ok(clips.length > 10);
  for (const c of clips) assert.ok(have.has(c), `clip ${c} not in anims.glb`);
});

test('QA report is current and clean (tools/qa.sh after every model change)', () => {
  const p = join(T, 'data', 'qa', 'report.json');
  assert.ok(existsSync(p), 'no data/qa/report.json — run avatar-3d/tabard/tools/qa.sh');
  const rep = JSON.parse(readFileSync(p, 'utf8'));
  for (const [rel, hash] of Object.entries(rep.models)) {
    const f = join(T, rel); assert.ok(existsSync(f), `${rel} is gone — run tools/qa.sh`);
    const now = createHash('sha1').update(readFileSync(f)).digest('hex').slice(0, 12);
    assert.equal(now, hash, `${rel} changed since the last QA run — run tools/qa.sh`);
  }
  for (const b of BODIES) {
    assert.ok(rep.mesh[b] && Object.values(rep.mesh[b]).every(Boolean), `${b}: mesh check failed or missing`);
    for (const [k, v] of Object.entries(rep.proportions[b] || {})) assert.ok(v.ok, `${b}: ${k} = ${v.value}, target ${v.target}`);
    assert.ok(Object.keys(rep.proportions[b] || {}).length, `${b}: no proportions measured`);
  }
  assert.ok(rep.poke.length > 0, 'no poke-through results');
  for (const r of rep.poke) assert.ok(r.ok, `${r.body} ${r.piece} ${r.clip}: ${(r.worst * 100).toFixed(1)}% through (limit ${r.limit * 100}%)`);
});
