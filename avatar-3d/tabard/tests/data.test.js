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
const FALCAT = join(T, '..', 'fal', 'data', 'catalog.json');
const FAL = existsSync(FALCAT) ? JSON.parse(readFileSync(FALCAT, 'utf8')) : null;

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
    if (it.paint && !it.wip) {   // wip: a set still being painted (hidden in the dressing room until done)
      assert.ok(O.outfits[it.paint], `${id}: unknown painting ${it.paint}`);
      assert.ok(R.slots[it.slot], `${id}: a painted item must be in a painted slot`);
      for (const b of BODIES) assert.ok(existsSync(join(T, 'models', b, it.paint + '.webp')), `${id}: models/${b}/${it.paint}.webp missing`);
    }
    for (const g of [...(it.geosets || []), ...(it.hides || [])]) assert.ok(R.geosets[g], `${id}: unknown swap-in piece ${g}`);
    for (const g of it.geosets || []) assert.equal(R.geosets[g].slot, it.slot, `${id}: ${g} belongs to ${R.geosets[g].slot}`);
    for (const a of [].concat(it.attach || [])) assert.ok(P[a], `${id}: unknown prop ${a}`);   // one prop or a list (full tabard)
    for (const o of it.only || []) assert.ok([].concat(it.attach).some(a => (P[a].build?.parts || []).includes(o)), `${id}: only '${o}' is not a part of its props`);
    if (it.hold) assert.equal(it.hold, 'pole', `${id}: hold is 'pole' or nothing`);
    if (it.shrinkAbove) assert.ok(it.shrinkAbove.k > 0 && it.shrinkAbove.k <= 1 && it.shrinkAbove.from >= 0, `${id}: shrinkAbove {k: 0..1, from: metres above the fist}`);
    if (it.fal) {
      const f = FAL && FAL.items.find(x => x.id === it.fal);
      assert.ok(!FAL || f, `${id}: fal item ${it.fal} is not in avatar-3d/fal/data/catalog.json`);
      if (f) assert.ok(f.kind === 'held' && ['palm_r', 'palm_l', 'forearm_l'].includes(f.grip), `${id}: fal ${it.fal} is not a held item`);
    }
  }
});

test('variant table: every built prop names a real shape and only parts that shape knows', () => {
  const py = readFileSync(join(T, 'tools', 'blender', 'tb_prop.py'), 'utf8');
  const shapes = new Set([...py.matchAll(/shape == "([a-z_]+)"/g)].map(m => m[1]));
  const parts = new Set([...py.matchAll(/"([a-z]+)" in parts/g)].map(m => m[1]));
  for (const [id, p] of Object.entries(P)) {
    if (p.trimOf) continue;   // a smaller-headed copy of a baked model (tools/blender/tb_trim.py), not built
    const b = p.build || {};
    assert.ok(shapes.has(b.shape || id), `${id}: no shape ${b.shape || id} in tb_prop.py`);
    for (const x of b.parts || []) assert.ok(parts.has(x), `${id}: unknown part ${x}`);
  }
});

test('head props clear both heads (tb_prop.py build writes build/prop_<id>_poke.json)', () => {
  for (const [id, p] of Object.entries(P)) {
    if (p.place.anchor !== 'head') continue;
    const f = join(T, 'build', `prop_${id}_poke.json`);
    if (!existsSync(f)) continue;               // build/ is local; the check runs where the props were built
    const r = JSON.parse(readFileSync(f, 'utf8'));
    for (const b of BODIES) assert.ok(r[b].worst_mm <= 5, `${id} on ${b}: head ${r[b].worst_mm} mm through (${r[b].through} points)`);
  }
});

test('head props leave the eyes clear (tb_prop.py build / check writes build/prop_<id>_eyes.json)', () => {
  // rays from both eyes of both bodies, straight ahead, 15° either side and 6° up, must miss the prop; closed helms
  // (place.coversFace) are exempt. Owner 2026-11-23: the kettle helm and the wizard hat covered the eyes.
  for (const [id, p] of Object.entries(P)) {
    if (p.place.anchor !== 'head') continue;
    const f = join(T, 'build', `prop_${id}_eyes.json`);
    if (!existsSync(f)) continue;               // build/ is local; the check runs where the props were built
    const r = JSON.parse(readFileSync(f, 'utf8'));
    if (p.place.coversFace || p.build?.shape === 'glasses') continue;   // glasses sit in front of the eyes on purpose (farm wardrobe)
    for (const b of BODIES) assert.equal(r[b].blocked, 0, `${id} on ${b}: ${r[b].blocked}/${r[b].rays} eye rays hit it (first at ${r[b].first_hit})`);
  }
});

test('tabard slot: front flap, front + back flaps and a full tabard, worn by the footman', () => {
  assert.ok(I.slots.tabard, 'no tabard slot');
  const tab = Object.entries(I.items).filter(([, it]) => it.slot === 'tabard');
  assert.ok(tab.some(([, it]) => (it.only || []).join() === 'front'), 'no front-flap-only tabard');
  assert.ok(tab.some(([, it]) => !it.only && !Array.isArray(it.attach)), 'no front + back flaps tabard');
  assert.ok(tab.some(([, it]) => Array.isArray(it.attach) && it.attach.some(a => P[a].place.anchor === 'chest')), 'no full tabard');
  for (const [id, it] of tab) for (const a of [].concat(it.attach)) assert.ok(['belt', 'chest'].includes(P[a].place.anchor), `${id}: ${a} is not on the belt or chest`);
  assert.ok(I.sets.footman.items.some(x => I.items[x].slot === 'tabard'), 'the footman wears no tabard');
  const page = readFileSync(join(T, 'js', 'page.js'), 'utf8');
  assert.ok(/SLOT_ORDER = \[[^\]]*'tabard'/.test(page), 'the dressing room does not list the tabard slot');
});

test('fal weapons: both bodies have every grip the fal catalog uses', () => {
  const socks = J('models/props/sockets.json');
  for (const b of BODIES) for (const g of ['palm_r', 'palm_l', 'forearm_l', 'pole_r']) {
    const s = socks[b]._grips?.[g];
    assert.ok(Array.isArray(s) && s.length === 1 && s[0].matrix.length === 16, `${b}: no fal grip ${g}`);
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

test('face layer: its own mesh in each body file, a clean face texture and the face data (tools/blender/tb_face.py)', () => {
  const need = ['eye_l', 'eye_r', 'eye_inner_l', 'eye_outer_r', 'lid_upper_l', 'lid_lower_r', 'brow_inner_l', 'brow_peak_r',
    'brow_outer_l', 'nose_tip', 'nostril_l', 'mouth_corner_l', 'mouth_corner_r', 'lip_upper', 'lip_lower', 'chin', 'jaw_l',
    'sideburn_top_r', 'temple_l', 'hairline', 'cheekbone_r'];
  for (const b of BODIES) {
    const g = glbJson(join(T, 'models', b + '.glb'));
    assert.ok(g.nodes.some(n => n.name === 'face_layer'), `${b}: no face_layer mesh`);
    assert.ok(existsSync(join(T, 'models', b, 'face.webp')), `${b}: no models/${b}/face.webp`);
    const F = J(`models/${b}_face.json`);
    for (const s of ['l', 'r']) {
      const e = F.eyes[s];
      assert.equal(e.centre.length, 3); assert.ok(e.radius > 0.01 && e.radius < 0.03, `${b}: eye radius`);
      assert.ok(e.lid_upper.length >= 5 && e.lid_lower.length >= 5 && e.opening.length >= 8, `${b}: lid lines`);
    }
    // left eye on the character's left: in the face texture, to the right of the nose
    assert.ok(F.uv.eye_l[0] > F.uv.nose_tip[0] && F.uv.eye_r[0] < F.uv.nose_tip[0], `${b}: eyes swapped in uv`);
    assert.ok(F.uv.eye_l[1] < F.uv.nose_tip[1] && F.uv.nose_tip[1] < F.uv.mouth[1] && F.uv.mouth[1] < F.uv.chin[1], `${b}: v must run down`);
    for (const k of need) assert.ok(F.uv[k] && F.head[k], `${b}: landmark ${k}`);
    for (const v of Object.values(F.uv)) for (const p of (Array.isArray(v[0]) ? v : [v])) assert.ok(p.every(x => x >= 0 && x <= 1), `${b}: uv outside 0..1`);
  }
});

test('every prop has a model and a place on both bodies', () => {
  const socks = J('models/props/sockets.json');
  // O20: a prop still waiting for its painting (every item wearing it is wip, e.g. the queued neck pieces) has no model yet
  const waiting = id => { const its = Object.values(I.items).filter(it => it.attach === id); return its.length && its.every(it => it.wip); };
  for (const [id, p] of Object.entries(P)) {
    if (waiting(id) && !existsSync(join(T, 'models', 'props', id + '.glb'))) continue;
    assert.ok(existsSync(join(T, 'models', 'props', id + '.glb')), `prop ${id} has no model`);
    for (const b of BODIES) {
      const s = socks[b][id];
      // + one per side for pauldron lames (own node on the upper arm, 2026-12-03)
      const own = s?.filter(x => !x.node) || [];
      assert.ok(Array.isArray(s) && own.length === (p.place.both ? 2 : 1), `${b}/${id}: wrong socket count`);
      for (const x of s.filter(x => x.node)) assert.ok(x.bone.startsWith('upperarm_') && x.from?.matrix?.length === 16 && x.follow >= 0 && x.follow <= 1, `${b}/${id}: bad ${x.node} socket`);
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
  // P3d: the strap props rebuilt from data (tests/qa-rebuild.mjs) are as clean as the committed files
  assert.equal(rep.rebuildClean, true, 'a rebuilt strap prop (boot cuff / bracer) has mesh faults, or qa-rebuild did not run — build/qa_rebuild.json');
  // O11: every belt on its outfit's painted waistline (tests/qa-waist.mjs)
  assert.equal(rep.waist, true, 'a belt sits off its painted waistline, or qa-waist did not run — build/qa_waist.json');
  // O15: no beard or hair extra through any head item, none under a closed face cover (tests/qa-beard.mjs)
  assert.equal(rep.beards, true, 'a beard / hair extra pokes through a head item, or qa-beard did not run — build/qa_beard.json');
  // O18: pieces worn together (capes, long hair, extras, quivers, head items, beards, scarf, shoulder pieces) within their ceilings
  assert.equal(rep.combos, true, 'pieces worn together cross each other more than data/qa/combo-ceilings.json allows, or qa-combos did not run — build/qa_combos.json');
});

// ---- hair layer (js/hair.js, data/hair.json) — round 4
const HAIR = J('data/hair.json');
const CHIBI26_HAIR = ['short', 'side_part', 'bangs', 'bob', 'long', 'wavy', 'ponytail', 'bun', 'braids', 'spiky', 'curly', 'afro', 'mohawk',
  'undercut', 'topknot', 'high_ponytail', 'twin_tails', 'messy', 'locs', 'long_braid', 'wolf_cut', 'curly_bob', 'warrior_braids', 'buzz', 'bald'];

test('hair: every Chibi 2.6 style id has a Tabard style, with a player-facing name and known pieces', () => {
  const kinds = new Set(['cap', 'locks', 'spikes', 'knot', 'fins', 'fringe', 'tail', 'sheet', 'strip']);
  // round G (G14): every style is listed under Masculine, Feminine or Neutral, and there are the new fantasy styles
  for (const [id, st] of Object.entries(HAIR.styles)) assert.ok(['masculine', 'feminine', 'neutral'].includes(st.group), `${id}: group must be masculine | feminine | neutral`);
  for (const id of ['war_braid', 'side_shave_braid', 'wild_mane', 'elven_long', 'twin_braids', 'crown_braid', 'ridge_mohawk', 'flowing_waves', 'short_spiky', 'warrior_topknot'])
    assert.ok(HAIR.styles[id], `round G style ${id} missing`);
  for (const st of Object.values(HAIR.styles)) for (const p of st.pieces) if (p.kind === 'strip') assert.ok(Array.isArray(p.path) && p.path.length >= 2 && p.path.every(q => q.length === 2), 'a strip needs a path of [theta, phi]');
  const regions = new Set(['cap', 'lock', 'wave', 'braid', 'tuft', 'loc', 'curl', 'buzz', 'fin', 'tie']);
  for (const id of CHIBI26_HAIR) assert.ok(HAIR.styles[id], `hair style ${id} missing from data/hair.json`);
  for (const [id, st] of Object.entries(HAIR.styles)) {
    assert.ok(st.name && !/_/.test(st.name), `${id}: needs a player-facing name`);
    for (const p of st.pieces) {
      assert.ok(kinds.has(p.kind), `${id}: unknown piece kind ${p.kind}`);
      if (p.tex) assert.ok(regions.has(p.tex), `${id}: unknown picture ${p.tex}`);
      if (p.hat) assert.ok(['drop', 'only'].includes(p.hat), `${id}: hat must be drop or only`);
      if (p.line) assert.equal(p.line.length, 6, `${id}: a hairline has 6 knots`);
    }
  }
  for (const [from, to] of Object.entries(HAIR.aliases || {})) assert.ok(HAIR.styles[to], `alias ${from} -> unknown ${to}`);
});

test('hair: every head item says what the hair does under it; hair-slot style items name a real style', () => {
  for (const [id, it] of Object.entries(I.items)) {
    if (it.slot === 'head') for (const r of typeof it.hair === 'object' && it.hair ? BODIES.map(b => it.hair[b]) : [it.hair])
      assert.ok(['hide', 'under', 'keep'].includes(r), `${id}: head item needs hair: 'hide' | 'under' | 'keep' (or one per body)`);
    if (it.hairStyle) assert.ok(HAIR.styles[it.hairStyle], `${id}: unknown hair style ${it.hairStyle}`);
  }
});

test('hair under headwear: tests/qa-hair.mjs found no hair through any head item (build/qa_hair_hats.json)', () => {
  const f = join(T, 'build', 'qa_hair_hats.json');
  if (!existsSync(f)) return;                        // build/ is local; the check runs where tools/qa.sh ran
  const r = JSON.parse(readFileSync(f, 'utf8'));
  const bad = r.rows.filter(x => x.worstMm > r.limitMm);
  assert.equal(bad.length, 0, bad.slice(0, 6).map(x => `${x.body}/${x.item}/${x.style} ${x.worstMm} mm`).join(', '));
});

test('cloth props: place.cloth options are known', () => {
  const known = new Set(['pin', 'pinRows', 'cols', 'rows', 'down', 'out', 'stiffness', 'topStiffness', 'damping', 'gravity', 'colliders', 'margin', 'oneSided', 'substeps', 'split']);
  for (const [id, p] of Object.entries(P)) {
    const c = p.place?.cloth; if (!c || c === true) continue;
    for (const k of Object.keys(c)) assert.ok(known.has(k), `${id}: unknown cloth option ${k}`);
    if (c.pin) assert.ok(/^top(-front|-back)?$/.test(c.pin), `${id}: pin must be top, top-front or top-back`);
  }
});

// ---- capes (2026-12-03, checklist item 5): new shapes + reskins, banner-ready, no tattered ones
test('capes: every cape is worn on the back, banner-ready, and the new ones are not tattered', () => {
  const capes = Object.entries(P).filter(([id, p]) => p.place?.anchor === 'upper_back' && /^cape_/.test(p.build?.shape || id));
  const shapes = new Set(capes.map(([id, p]) => p.build?.shape || id));
  for (const s of ['cape_mantle', 'cape_split', 'cape_hooded']) assert.ok(shapes.has(s), `no cape built from ${s}`);
  assert.ok(capes.length >= 13, 'the 2 old capes + 3 new shapes + 8 reskins');
  for (const [id, p] of capes) {
    assert.ok(p.brand && p.brand.centre?.length === 2 && p.brand.size?.length === 2, `${id}: no branded field (brand.centre / size)`);
    assert.ok(p.place.cloth, `${id}: not cloth`);
    if (!['cape_wayfarer', 'cape_crimson'].includes(id)) assert.ok(!p.seeThrough && !/tatter|ragged|torn/i.test(p.name), `${id}: tattered (owner: no tattered capes)`);
    if (p.place.cloth.split) assert.equal(p.place.cloth.cols % 2, 0, `${id}: a split cape needs an even number of grid columns`);
    assert.ok(Object.values(I.items).some(it => it.slot === 'back' && it.attach === id), `${id}: no back-slot item wears it`);
  }
  const names = capes.map(([, p]) => p.name); assert.equal(new Set(names).size, names.length, 'cape names are unique');
});

// ---- armour pilot (2026-12-02): belt + bracers slots, the four new sets
test('armour sets (pilot + item 2): belt and bracers are their own slots, every set is complete, before sets exist, 24 kinds of headpiece', () => {
  for (const s of ['belt', 'bracers']) assert.ok(I.slots[s], `no ${s} slot`);
  const page = readFileSync(join(T, 'js', 'page.js'), 'utf8');
  assert.ok(/SLOT_ORDER = \[[^\]]*'belt'[^\]]*'bracers'/.test(page), 'the dressing room does not list belt + bracers');
  const preset = readFileSync(join(T, 'js', 'preset.js'), 'utf8');
  assert.ok(/TABARD_SLOTS = \[[^\]]*'belt'[^\]]*'bracers'/.test(preset), 'preset.js TABARD_SLOTS lacks belt / bracers');
  const pilots = Object.entries(I.sets).filter(([, s]) => s.pilot);
  assert.equal(pilots.length, 24, 'the four pilot sets + 12 more (item 2) + the four mid-game sets (O5) + the four endgame sets (O7)');
  for (const t of ['cloth', 'leather', 'mail', 'plate']) assert.equal(pilots.filter(([, s]) => s.pilot === t).length, 6, `six ${t} sets`);
  const kinds = new Set();
  for (const [id, s] of pilots) {
    kinds.add(s.pilot);
    assert.ok(I.sets[s.pilot], `${id}: no before set ${s.pilot}`);
    const slots = new Set(s.items.map(x => I.items[x].slot));
    for (const need of ['head', 'shoulders', 'chest', 'belt', 'bracers', 'hands', 'legs', 'feet']) assert.ok(slots.has(need), `${id}: no ${need} piece`);
    for (const x of s.items) if (['belt', 'bracers'].includes(I.items[x].slot)) assert.ok(I.items[x].attach, `${x}: belts and bracers are 3D pieces`);
  }
  assert.deepEqual([...kinds].sort(), ['cloth', 'leather', 'mail', 'plate']);
  // every set's helm is a different kind of headpiece (owner: "Don't generate 4 different hoods")
  const heads = pilots.map(([, s]) => P[I.items[s.items.find(x => I.items[x].slot === 'head')].attach]);
  assert.equal(new Set(heads.map(h => `${h.build?.shape}/${(h.build?.parts || []).join('+')}`)).size, 24, 'two set heads share a shape');
  assert.ok(heads.filter(h => h.build?.shape === 'hood').length <= 1, 'more than one hood');
  for (const [id, it] of Object.entries(I.items)) for (const g of it.hideWith || []) assert.ok(R.geosets[g], `${id}: hideWith names unknown piece ${g}`);
  for (const [id, p] of Object.entries(P)) assert.ok(['palm_r', 'forearm_l', 'head', 'head_back', 'shoulder', 'upper_back', 'belt', 'chest', 'waist', 'forearm', 'shin', 'grip'].includes(p.place.anchor), `${id}: unknown anchor ${p.place.anchor}`);
});

// ---- complete sets (owner G17 2026-12-03: "Ramhorn Warlord and Gullwing Herald have helmet and shoulders, but nothing
// else. Can you make sure these and any others are complete, consistent sets?")
test('complete sets (G17): every set covers the eight armour slots with pieces of its own, never a shared base piece', () => {
  const EIGHT = ['head', 'shoulders', 'chest', 'belt', 'bracers', 'hands', 'legs', 'feet'];
  // the round-2 base outfits: Oathwild's low-level gear, kept as items but no longer any preset's pieces
  const BASE = ['robe_wanderer', 'tunic_wanderer', 'wraps_wanderer', 'leggings_wanderer', 'shoes_wanderer', 'jerkin_trail', 'gloves_trail',
    'trousers_trail', 'boots_trail', 'cuirass_bulwark', 'gauntlets_bulwark', 'legplates_bulwark', 'sabatons_bulwark', 'hauberk_ironlink',
    'mitts_ironlink', 'chausses_ironlink', 'boots_ironlink', 'robe_mossgrove', 'wraps_mossgrove', 'leggings_mossgrove', 'sandals_mossgrove'];
  for (const id of BASE) assert.ok(I.items[id], `${id}: the old base piece must stay (Oathwild's low-level look)`);
  // faction armour = recoloured copies of a complete set (reskinOf); bare = nothing worn
  const own = Object.entries(I.sets).filter(([id, s]) => id !== 'bare' && !(s.faction && s.reskinOf) && !['farm', 'trade', 'town', 'civil'].includes(s.category));   // farm, trade, town and civil (O20) outfits are clothes, not armour sets
  assert.ok(own.length >= 31, 'the 16 new sets + Starweaver, Hooded pilgrim + the 13 old presets');
  const users = {};
  for (const [id, s] of own) for (const x of s.items) if (EIGHT.includes(I.items[x]?.slot)) (users[x] ||= []).push(id);
  for (const [id, s] of own) {
    for (const x of s.items) assert.ok(I.items[x], `${id}: unknown item ${x}`);
    for (const slot of EIGHT) {
      const pieces = s.items.filter(x => I.items[x].slot === slot);
      const flag = s['no' + slot[0].toUpperCase() + slot.slice(1)];   // noHead: 'why this set has no helmet'
      if (!pieces.length) { assert.ok(typeof flag === 'string' && flag.length > 10, `${id} (${s.name}): no ${slot} piece (a set without one needs no${slot[0].toUpperCase() + slot.slice(1)}: '<reason>')`); continue; }
      assert.equal(pieces.length, 1, `${id}: two ${slot} pieces`);
      const x = pieces[0];
      assert.ok(!BASE.includes(x), `${id}: ${slot} is the shared base piece ${x}`);
      assert.deepEqual(users[x], [id], `${id}: ${slot} piece ${x} is shared with ${users[x].filter(u => u !== id).join(', ')}`);
    }
  }
  for (const [id, s] of Object.entries(I.sets)) if (s.faction && s.reskinOf) assert.ok(own.some(([o]) => o === s.reskinOf), `${id}: reskin of unknown set ${s.reskinOf}`);
  // the upgraded presets keep what they had before for the Armour sets tab's "Before and after"
  for (const [id, s] of own) for (const x of s.before || []) assert.ok(I.items[x], `${id}: before item ${x} missing`);
});

test('Massive weapons (owner G11): flagged, never dual-wielded, need a large body, each with a regular two-handed copy', () => {
  const massive = Object.entries(I.items).filter(([, it]) => it.massive);
  assert.ok(massive.length >= 12, 'the big-headed two-handers are Massive');
  for (const [id, it] of massive) {
    assert.equal(it.slot, 'mainhand', `${id}: main hand only`);
    assert.equal(it.noDualWield, true, `${id}: noDualWield`);
    assert.equal(it.minBodySize, 'large', `${id}: minBodySize`);
    const src = it.attach || 'held_' + it.fal, reg = I.items[src + '_2h'];
    assert.ok(reg && !reg.massive && reg.hold === 'pole', `${id}: no regular two-handed copy ${src}_2h`);
    assert.equal(P[src + '_2h'].trimOf.from, src, `${src}_2h: trimOf.from`);
    assert.ok(existsSync(join(T, 'models', 'props', src + '_2h.glb')), `${src}_2h: no model (tools/blender/tb_trim.py)`);
  }
});
