// The scenery kit (js/client/render/kit-props.js): every prop the world places is a real, designed model — never a
// stand-in box — and it fits the ground it was given (the placement radius the server and the scatter keep clear),
// faces the way the placement says (front = -Z), and is the same every time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kitModel, KIT_IDS, boundsOf } from '../../js/client/render/kit-props.js';
import { SHARED, SHARED_SOURCE, PLACED_IN_CODE, housekitParts, biomekitItem, partsBounds } from '../../js/client/render/shared-props.js';
import { PROPS as BIOME_PROPS } from '../../../../biomekit/js/data.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const art = J('../../data/art.json'), P = J('../../data/placements.json');
const HK = J('../../../../housekit/data/styles.json');
// every placement file the game loads, and the ids the game places from code (towns' props, the graveyard's pillars, bridges)
const ALL_P = [P, J('../../data/regions/ashfield-placements.json'), J('../../data/arena/placements.json')];
const GROUPS = ['buildings', 'props', 'shrines', 'chests', 'objects'];
const PLACED = new Set([...ALL_P.flatMap(f => GROUPS.flatMap(g => (f[g] || []).filter(p => !p.kit).map(p => p.art))), ...PLACED_IN_CODE, ...J('../../data/map.json').crossings.map(c => c.art)].filter(Boolean));
const KEEP_FAL = ['chest-common', 'chest-rare', 'chest-epic', 'loot-sack', 'stolen-goods', 'shrine-respawn'];
const ROW = new Map(art.scenery.map(a => [a.id, a]));
const MESHES = new Set(['box', 'cyl', 'gable', 'shed', 'hip', 'frustum', 'cone', 'dome', 'leaf', 'rock', 'pebble']);
const model = (id, seed = 1) => kitModel(id, { seed, size: ROW.get(id).size });

test('every scenery row is a GLB, a kit model or deprecated — no stand-in shapes left', () => {
  const bad = [];
  for (const a of art.scenery) {
    if (a.status === 'ready') { if (!a.file) bad.push(`${a.id}: ready without a file`); continue; }
    if (a.status === 'deprecated') { if (a.file) bad.push(`${a.id}: deprecated but still names a file`); continue; }
    if (a.status !== 'kit') bad.push(`${a.id}: status ${a.status}`);
    if (a.placeholder) bad.push(`${a.id}: still carries a placeholder shape`);
    if (!KIT_IDS.includes(a.id) && !SHARED[a.id]) bad.push(`${a.id}: no kit model`);
    if (SHARED[a.id] && (a.kit !== SHARED_SOURCE[a.id] || a.textured !== true)) bad.push(`${a.id}: a shared-kit piece says kit ${a.kit}, textured ${a.textured}`);
    if (!Array.isArray(a.size) || a.size.length !== 3) bad.push(`${a.id}: no planned size`);
  }
  const MOUNTS = new Set((art.mounts || []).map(m => m.id));   // the runaway mare is a body (actors.js), not scenery
  // (a building with `kit` is a House Kit building: no art row — tests/world/town-kit.test.mjs checks those)
  for (const g of ['buildings', 'props', 'shrines', 'chests', 'objects']) for (const p of P[g]) if (!p.kit && !ROW.has(p.art) && !MOUNTS.has(p.art)) bad.push(`${g} ${p.id || p.art}: art ${p.art} is not a scenery row`);
  assert.deepEqual(bad, []);
});

test('every kit model is well formed: finite numbers, known shapes, real colours, several parts', () => {
  const bad = [];
  const placed = new Set(['buildings', 'props', 'shrines', 'chests', 'objects'].flatMap(g => P[g].map(p => p.art)));
  for (const a of art.scenery) {
    if (a.status !== 'kit' || SHARED[a.id]) continue;   // (a shared-kit piece is checked below)
    const m = model(a.id);
    if (!m) { bad.push(`${a.id}: null`); continue; }
    for (const p of [...m.parts, ...m.spin.flatMap(g => g.parts)]) {
      if (!MESHES.has(p.mesh)) bad.push(`${a.id}: mesh ${p.mesh}`);
      if (![p.x, p.y, p.z, p.w, p.h, p.d, p.yaw || 0, p.rx || 0, p.rz || 0].every(Number.isFinite)) bad.push(`${a.id}: a part has a bad number`);
      if (!(p.w > 0 && p.h > 0 && p.d > 0)) bad.push(`${a.id}: a part with no size`);
      if (!/^#[0-9a-f]{6}$/i.test(p.colour)) bad.push(`${a.id}: colour ${p.colour}`);
    }
    // a designed piece, not one block: anything the world places by hand has at least four parts
    if (placed.has(a.id) && m.parts.length + m.spin.reduce((s, g) => s + g.parts.length, 0) < 4) bad.push(`${a.id}: only ${m.parts.length} parts`);
    for (const f of m.fires) if (![f.x, f.y, f.z].every(Number.isFinite)) bad.push(`${a.id}: a bad fire point`);
  }
  assert.deepEqual(bad, []);
});

test('placed models fit the ground they were given: inside the scatter keep-out, tall about as planned', () => {
  const bad = [];
  const seen = new Map();
  const reachOk = (id, limit, what) => {
    const m = model(id);
    if (!m) return;
    if (m.radius > limit + 0.05) bad.push(`${what} ${id}: reaches ${m.radius} m, its ground is ${limit.toFixed(2)} m`);
    seen.set(id, m);
  };
  // props: the scatter keeps (r + 1) m clear around each (js/world/scatter.js keepOuts); buildings: footprint/2 + 2
  for (const p of P.props) if (ROW.get(p.art)?.status === 'kit') reachOk(p.art, (p.r || 0.8) + 1, 'prop');
  for (const b of P.buildings) if (ROW.get(b.art)?.status === 'kit') reachOk(b.art, (b.footprint || 6) / 2 + 2, 'building');
  for (const g of ['shrines', 'chests', 'objects']) for (const o of P[g]) if (ROW.get(o.art)?.status === 'kit') reachOk(o.art, 3, g);
  for (const [id, m] of seen) {
    const h = m.bounds[4], want = ROW.get(id).size[1];
    if (h < 0.3 || h > want * 1.6 + 0.3) bad.push(`${id}: ${h} m tall, planned ${want} m`);
  }
  assert.deepEqual(bad, []);
});

test('fronts face -Z (placements turn a model whose front looks down -Z): doors, tent flaps, lit faces', () => {
  const front = (id, pick) => { const ps = model(id).parts.filter(pick); assert.ok(ps.length, `${id}: the front part exists`); return ps.every(p => p.z < 0); };
  assert.ok(front('smithy', p => p.tag === 'door'), 'the smithy door is on its front');
  assert.ok(front('watermill', p => p.tag === 'door'), 'the mill door is on its front');
  const VOID = '#0b0a0c';
  for (const id of ['tent-small', 'tent-large']) assert.ok(front(id, p => p.colour === VOID), `${id}: the door gap faces front`);
  assert.ok(front('goblin-hut', p => p.colour === VOID), 'goblin hut door');
  assert.ok(front('chest-common', p => p.colour === '#9a8a5a'), 'the chest lock faces front');
});

test('same id + seed = the same model; another seed varies the small things', () => {
  for (const id of ['oak-a', 'tent-small', 'gravestone-a', 'boulder']) {
    assert.deepEqual(JSON.stringify(model(id, 3).parts), JSON.stringify(kitModel(id, { seed: 3, size: ROW.get(id).size }).parts));
  }
  assert.notEqual(JSON.stringify(model('oak-a', 1).parts), JSON.stringify(model('oak-a', 2).parts));
});

test('the mill wheel turns (a spin group beside the mill) and the camp fires burn', () => {
  const m = model('watermill');
  assert.equal(m.spin.length, 1);
  assert.ok(Math.abs(m.spin[0].x) > 1.5, 'the wheel stands beside the building, not inside it');
  assert.ok(model('campfire').fires.length >= 1);
  assert.ok(model('smithy').fires.length >= 1, 'the forge hearth burns');
  const b = boundsOf(model('watermill'));
  assert.ok(b.radius < 6);
});

// fal.ai is for characters only (owner 2026-11-30): the fal scenery is deprecated except six props
test('no deprecated fal scenery is loaded: only the chests, loot sack, stolen goods and respawn shrine keep a fal GLB', () => {
  const fal = art.scenery.filter(a => a.file && /avatar-3d\/fal\//.test(a.file)).map(a => a.id).sort();
  assert.deepEqual(fal, [...KEEP_FAL].sort());
  const cat = J('../../../../avatar-3d/fal/data/catalog.json');
  for (const c of cat.scenery) if (c.status === 'deprecated') assert.notEqual(ROW.get(c.id)?.status, 'ready', c.id + ' is deprecated on the fal side');
  // nothing in the client loads a fal scenery file by path
  const src = ['world.js', 'loot-bags.js', 'dungeon-draw.js', 'graveyard-draw.js', 'town-draw.js'].map(n => readFileSync(new URL('../../js/client/render/' + n, import.meta.url), 'utf8')).join('\n');
  assert.doesNotMatch(src, /models\/final\/scenery\//, 'a client file names a fal scenery model');
});

test('every placed scenery id resolves to a kit builder, a shared kit or a kept fal file — never a deprecated row', () => {
  const bad = [];
  const MOUNTS = new Set((art.mounts || []).map(m => m.id));
  for (const id of PLACED) {
    if (MOUNTS.has(id)) continue;
    const a = ROW.get(id);
    if (!a) { bad.push(`${id}: no art row`); continue; }
    if (a.status === 'deprecated') bad.push(`${id}: placed but deprecated`);
    // (a ready row built by a kit — the Dungeon Kit's painted cave mouth — is not a fal file)
    else if (a.status === 'ready' && String(a.file || '').includes('avatar-3d/fal/') && !KEEP_FAL.includes(id)) bad.push(`${id}: placed on a fal GLB that is not one of the six kept`);
    else if (a.status === 'kit' && !SHARED[id] && !KIT_IDS.includes(id)) bad.push(`${id}: no builder`);
  }
  // and nothing deprecated is still reachable: a deprecated row is placed nowhere
  for (const a of art.scenery) if (a.status === 'deprecated' && PLACED.has(a.id)) bad.push(`${a.id}: deprecated row placed`);
  assert.deepEqual(bad, []);
});

test('shared-kit pieces fit the ground they were given (same footprint as the fal model they replace) and are textured parts', () => {
  const bad = [];
  const MATS = new Set(Object.keys(HK.looks));
  const at = { x: 0, y: 0, z: 0, facing: 0 };
  const radius = new Map();
  for (const f of ALL_P) for (const g of GROUPS) for (const p of f[g] || []) if (SHARED[p.art]) radius.set(p.art, Math.min(radius.get(p.art) ?? Infinity, g === 'props' ? (p.r || 0.8) + 1 : 3));
  for (const id of Object.keys(SHARED)) {
    const a = ROW.get(id), lim = radius.get(id) ?? 3;
    const b = biomekitItem(id, at, { PROPS: BIOME_PROPS, size: a.size });
    if (b) {
      if (b.reach > lim + 0.05) bad.push(`${id}: reaches ${b.reach} m, its ground is ${lim} m`);
      if (b.height < 0.3 || b.height > a.size[1] * 1.6 + 0.3) bad.push(`${id}: ${b.height} m tall, planned ${a.size[1]}`);
      continue;
    }
    const parts = housekitParts(id, at, { S: HK, size: a.size });
    if (!parts?.length) { bad.push(`${id}: no parts`); continue; }
    for (const p of parts) {
      if (p.s === 'kit') { if (!HK.props[SHARED[id].kind]) bad.push(`${id}: Kenney piece outside the House Kit props`); continue; }
      if (!MATS.has(p.m)) bad.push(`${id}: part look ${p.m} is not on the House Kit atlas`);
      if (![...p.p, p.w ?? 1, p.h ?? 1, p.d ?? 1].every(Number.isFinite)) bad.push(`${id}: a bad number`);
    }
    const kit = parts.filter(p => p.s !== 'kit');
    if (kit.length) {
      const B = partsBounds(kit, 0, 0, 0);
      if (B.reach > lim + 0.05) bad.push(`${id}: reaches ${B.reach} m, its ground is ${lim} m`);
      if (B.top > a.size[1] * 1.6 + 0.3) bad.push(`${id}: ${B.top} m tall, planned ${a.size[1]}`);
      if (kit.length < 4 && !SHARED[id].fence) bad.push(`${id}: only ${kit.length} parts`);
    }
  }
  assert.deepEqual(bad, []);
});
