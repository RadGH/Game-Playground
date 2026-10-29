// The material table, the reaction table, and the cross-references between every data file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileMaterials } from '../js/sim/materials.js';
import { compileReactions } from '../js/sim/cells.js';
import { compileCreatures } from '../js/sim/creatures.js';
import { GAS } from '../js/sim/gas.js';
import { rawCopy, data, flatSim, put, steps, count } from './helpers.mjs';
import { prepareData } from '../js/game/session.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const raw = rawCopy();
const matIds = new Set(raw.materials.list.map(m => m.id));
const species = raw.creatures.species;
const spells = raw.spells.spells;

/** Every js file under js/ (recursively). */
function jsFiles(dir = path.join(root, 'js')) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...jsFiles(p));
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}
/** The tool ids in js/ui/icons.js `TOOLS = { ... }`, read from the text (the module touches the DOM). */
function toolIds() {
  const src = fs.readFileSync(path.join(root, 'js/ui/icons.js'), 'utf8');
  const m = src.match(/export const TOOLS = \{([\s\S]*?)\n\};/);
  assert.ok(m, 'TOOLS block found in icons.js');
  return new Set([...m[1].matchAll(/^\s*([a-zA-Z_]\w*)\s*:/gm)].map(x => x[1]));
}

// ---------- materials ----------

test('materials.json compiles, ids are unique and "empty" is row 0', () => {
  const M = compileMaterials(raw.materials);
  assert.equal(M.id.empty, 0);
  assert.equal(M.count, raw.materials.list.length);
  assert.equal(matIds.size, raw.materials.list.length, 'ids unique');
  for (const [k, v] of Object.entries(M.id)) assert.equal(M.list[v].id, k);
});

test('every material reference field names a real material', () => {
  const refs = ['burnsTo', 'burnGround', 'meltTo', 'meltGround', 'freezeTo', 'coolTo', 'coolGround', 'source', 'growsTo', 'wetTo', 'dryTo', 'blastTo'];
  for (const m of raw.materials.list) {
    for (const r of refs) if (m[r] != null) assert.ok(matIds.has(m[r]), `${m.id}.${r} -> ${m[r]}`);
    assert.ok(m.layer === 'ground' || m.layer === 'cell', `${m.id} has a layer`);
    assert.match(m.color || '#000000', /^#[0-9a-fA-F]{6}$/, `${m.id} colour`);
  }
});

test('compileMaterials refuses a bad table (unknown ref, duplicate id, empty not first)', () => {
  const bad1 = structuredClone(raw.materials); bad1.list.find(m => m.id === 'tree').burnsTo = 'no-such-thing';
  assert.throws(() => compileMaterials(bad1), /unknown material/);
  const bad2 = structuredClone(raw.materials); bad2.list.push({ ...bad2.list[3] });
  assert.throws(() => compileMaterials(bad2), /duplicate/);
  const bad3 = structuredClone(raw.materials); bad3.list.push(bad3.list.shift());
  assert.throws(() => compileMaterials(bad3), /row 0/);
});

test('compiled flags come from the JSON (a knob moved in a copy shows up in the table)', () => {
  const copy = structuredClone(raw.materials);
  const row = copy.list.find(m => m.id === 'boulder');
  row.hard = 77; row.walk = 13;
  const M = compileMaterials(copy);
  assert.equal(M.hard[M.id.boulder], 77);
  assert.equal(M.walk[M.id.boulder], 13);
  // liquids and solids block liquids, a low tuft does not
  assert.equal(M.blocksLiquid[M.id.wall_stone], 1);
  assert.equal(M.blocksLiquid[M.id.tallgrass], 0);
});

// ---------- reactions ----------

test('reactions.json compiles and every reaction names real materials and gases', () => {
  const M = compileMaterials(raw.materials);
  const R = compileReactions(raw.reactions, M);
  assert.equal(R.list.length, raw.reactions.list.length);
  for (const r of raw.reactions.list) {
    for (const k of ['a', 'b']) assert.ok(matIds.has(r[k]), `${r.a}+${r.b}: ${k}`);
    for (const k of ['aTo', 'bTo']) if (r[k] != null && r[k] !== 'keep') assert.ok(matIds.has(r[k]), `${r.a}+${r.b}: ${k}=${r[k]}`);
    if (r.gas) assert.ok(GAS[r.gas] > 0, `${r.a}+${r.b}: gas ${r.gas}`);
    if (r.spawn) assert.ok(species[r.spawn], `${r.a}+${r.b}: spawn ${r.spawn}`);
    if (r.discover) assert.ok(raw.discoveries.list[r.discover], `${r.a}+${r.b}: discovery ${r.discover}`);
    // both orders of the pair find the rule
    const k = R.table[M.id[r.a] * 256 + M.id[r.b]];
    assert.equal(R.table[M.id[r.b] * 256 + M.id[r.a]], k);
    assert.ok(k >= 0);
  }
  const bad = structuredClone(raw.reactions); bad.list[0].b = 'no-such-thing';
  assert.throws(() => compileReactions(bad, M), /unknown/);
});

test('a reaction result is read from reactions.json (water + lava -> glass in a copy)', () => {
  const copy = rawCopy();
  copy.reactions.list.find(r => r.a === 'water' && r.b === 'lava').bTo = 'glass';
  const sim = flatSim({ W: 32, H: 32, ground: 'rock', d: prepareData(copy) });
  const w = sim.world;
  for (let y = 10; y < 20; y++) { for (let x = 8; x < 14; x++) put(w, x, y, 'lava', 30); for (let x = 14; x < 20; x++) put(w, x, y, 'water', 30); }
  steps(sim, 60);
  assert.ok(count(w, 'glass') > 0, 'glass made');
  assert.equal(count(w, 'obsidian'), 0, 'no obsidian once the table says glass');
});

// ---------- creatures ----------

test('every creature sprite letter has a colour and every frame fits the sprite box', () => {
  for (const [id, s] of Object.entries(species)) {
    const sp = s.sprite;
    assert.ok(sp && sp.w > 0 && sp.h > 0, `${id} sprite size`);
    let frames = 0;
    for (const key of ['walk', 'walk2', 'fly', 'fly2', 'young']) {
      const rows = sp[key];
      if (!rows) continue;
      frames++;
      assert.ok(rows.length <= sp.h, `${id}.${key}: ${rows.length} rows > h ${sp.h}`);
      rows.forEach((row, y) => {
        assert.ok(row.length <= sp.w, `${id}.${key} row ${y} is ${row.length} wide > w ${sp.w}`);
        for (const ch of row) if (ch !== '.' && ch !== ' ') assert.ok(sp.palette[ch], `${id}.${key} uses '${ch}' with no colour`);
      });
    }
    assert.ok(sp.walk || sp.fly, `${id} has a walk or fly frame`);
    assert.ok(frames > 0);
    for (const ch of Object.keys(sp.glow || {})) assert.ok(sp.palette[ch], `${id} glow '${ch}' has a colour`);
  }
  // and the compiler agrees
  assert.doesNotThrow(() => compileCreatures(raw.creatures));
});

test('creature fields reference real things', () => {
  const tags = new Set(Object.values(species).flatMap(s => s.tags || []));
  for (const [id, s] of Object.entries(species)) {
    assert.ok(s.hp > 0, `${id} hp`);
    if (s.breed) { assert.ok(Array.isArray(s.breed.litter) && s.breed.litter[0] <= s.breed.litter[1], `${id} litter`); }
    // hunts/fears name tags some species carries (or the special words the brain knows)
    for (const t of s.hunts || []) assert.ok(tags.has(t) || ['person', 'building', 'crop'].includes(t), `${id} hunts '${t}'`);
    for (const t of s.fears || []) assert.ok(tags.has(t) || ['fire', 'monster'].includes(t), `${id} fears '${t}'`);
  }
});

// ---------- grimoire, levels, discoveries, biomes, buildings ----------

function pageExists(page, tools) {
  const [kind, id] = page.split(':');
  if (kind === 'spell') return !!spells[id];
  if (kind === 'material') return matIds.has(id);
  if (kind === 'creature') return !!species[id];
  if (kind === 'tool') return tools.has(id);
  return false;
}

test('every grimoire page points at a real spell, material, creature or tool', () => {
  const tools = toolIds();
  assert.ok(tools.size >= 4, 'read the tool list');
  const ids = raw.grimoire.pages.map(p => p.id);
  assert.equal(new Set(ids).size, ids.length, 'page ids unique');
  for (const p of raw.grimoire.pages) {
    assert.ok(pageExists(p.id, tools), `page ${p.id}`);
    assert.ok(p.tier >= 0 && p.tier < raw.grimoire.tierNames.length, `${p.id} tier`);
    if (!p.free) assert.ok(p.cost > 0, `${p.id} costs something`);
  }
  for (const id of Object.keys(spells)) assert.ok(ids.includes('spell:' + id), `spell ${id} has a grimoire page`);
});

test('every level: loadout and reward pages exist, spawns/herds name real species, recipe exists', () => {
  const pages = new Set(raw.grimoire.pages.map(p => p.id));
  for (const act of raw.levels.acts) for (const lv of act.levels) {
    for (const p of lv.loadout || []) assert.ok(pages.has(p), `${lv.id} loadout ${p}`);
    if (lv.reward) assert.ok(pages.has(lv.reward), `${lv.id} reward ${lv.reward}`);
    for (const sp of lv.spawns || []) assert.ok(species[sp.species], `${lv.id} spawn ${sp.species}`);
    for (const [sp] of lv.herds || []) assert.ok(species[sp], `${lv.id} herd ${sp}`);
    for (const ev of lv.events || []) {
      if (ev.spawn) assert.ok(species[ev.spawn.species], `${lv.id} event spawn ${ev.spawn.species}`);
      if (ev.cast) assert.ok(spells[ev.cast], `${lv.id} event cast ${ev.cast}`);
      if (ev.op?.mat) assert.ok(matIds.has(ev.op.mat), `${lv.id} event op mat ${ev.op.mat}`);
    }
    for (const op of lv.map?.ops || []) if (op.mat) assert.ok(matIds.has(op.mat), `${lv.id} op mat ${op.mat}`);
    assert.ok(raw.biomes.recipes[lv.map?.recipe || 'greenvale'], `${lv.id} recipe`);
    for (const g of lv.goals || []) {
      if (g.species) for (const s of [].concat(g.species)) assert.ok(species[s], `${lv.id} goal species ${s}`);
      if (g.material) assert.ok(matIds.has(g.material), `${lv.id} goal material ${g.material}`);
    }
    for (const st of lv.stars || []) {
      if (st.species) assert.ok(species[st.species], `${lv.id} star species ${st.species}`);
      if (st.spell) assert.ok(spells[st.spell], `${lv.id} star spell ${st.spell}`);
    }
    for (const v of lv.villages || []) for (const k of v.prebuilt || []) assert.ok(raw.buildings.kinds[k], `${lv.id} prebuilt ${k}`);
  }
});

test('every discovery raised in code (and in reactions.json) is in discoveries.json', () => {
  const raised = new Set();
  for (const f of jsFiles()) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/discover\(\s*([^,)]*)/g)) for (const s of m[1].matchAll(/'([^']+)'/g)) raised.add(s[1]);
  }
  for (const r of raw.reactions.list) if (r.discover) raised.add(r.discover);
  assert.ok(raised.size > 10, 'found the discover calls');
  for (const id of raised) assert.ok(raw.discoveries.list[id], `discovery '${id}' missing from discoveries.json`);
  for (const [id, d] of Object.entries(raw.discoveries.list)) assert.ok(d.essence > 0, `${id} pays essence`);
});

test('biomes and recipes reference real materials and species', () => {
  for (const [id, b] of Object.entries(raw.biomes.biomes)) {
    assert.ok(matIds.has(b.ground), `${id} ground ${b.ground}`);
    assert.equal(raw.materials.list.find(m => m.id === b.ground).layer, 'ground', `${id} ground is a floor`);
    for (const [m, p] of b.scatter) { assert.ok(matIds.has(m), `${id} scatter ${m}`); assert.ok(p > 0 && p < 1); }
  }
  for (const [id, r] of Object.entries(raw.biomes.recipes)) {
    for (const [sp] of r.herds || []) assert.ok(species[sp], `${id} herd ${sp}`);
    if (r.biome) assert.ok(raw.biomes.biomes[r.biome], `${id} biome`);
  }
  // biome names mapgen picks by hand must exist
  for (const b of ['grass', 'tundra', 'beach', 'peak', 'mountain', 'ash', 'pines', 'desert', 'steppe', 'marsh', 'forest', 'meadow', 'glade']) assert.ok(raw.biomes.biomes[b], `biome ${b}`);
});

test('building key letters map to real materials and every cell letter has a meaning', () => {
  const B = raw.buildings;
  for (const [k, v] of Object.entries(B.key)) assert.ok(matIds.has(v), `key ${k} -> ${v}`);
  for (const [k, v] of Object.entries(B.ground)) assert.ok(matIds.has(v), `ground ${k} -> ${v}`);
  for (const [id, K] of Object.entries(B.kinds)) {
    const w0 = K.cells[0].length;
    for (const row of K.cells) {
      assert.equal(row.length, w0, `${id} rows are the same width`);
      for (const ch of row) assert.ok(ch === '.' || B.key[ch] || B.ground[ch], `${id} uses '${ch}'`);
    }
    assert.ok(K.cost && typeof K.needs === 'number', `${id} cost/needs`);
  }
});

test('prepareData compiles once and keeps the raw JSON', () => {
  const d = data();
  assert.ok(d.compiled && d.species);
  assert.equal(prepareData(d), d, 'already prepared: returned as is');
  assert.equal(d.compiled.id.water, raw.materials.list.findIndex(m => m.id === 'water'));
});
