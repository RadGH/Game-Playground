// M3 contracts (PLAN §3): the shapes later milestones build on. Entity kinds and fields, the command answers, the
// system registry, and the data: every cross-reference resolves, every building cost is something the game can
// actually produce (a price nobody can pay is a wall), and no banned names.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadData, ROOT } from '../tools/lib-data.mjs';
import { createSim } from '../js/sim/index.js';
import { compileData } from '../js/sim/data.js';
import { SYSTEMS } from '../js/sim/systems.js';
import { run } from './m3-helpers.js';

const data = loadData();

test('every entity is JSON-safe, has the §3.2 common fields, integer 1/256 positions and a known kind', () => {
  const sim = createSim(data, { seed: 9, size: 'small' });
  run(sim, 300);
  const kinds = new Set(['building', 'depot', 'squad', 'enemy', 'vehicle', 'worker', 'nest', 'deposit', 'crystal', 'particle', 'satellite', 'station', 'pile']);
  for (const e of sim.ents.all()) {
    assert.ok(kinds.has(e.kind), `kind ${e.kind}`);
    for (const k of ['id', 'kind', 'type', 'base', 'x', 'y', 'hp', 'hpMax', 'team']) assert.ok(k in e, `${e.kind} ${e.id} has ${k}`);
    assert.ok(Number.isInteger(e.x) && Number.isInteger(e.y), `${e.kind} ${e.id} position is integer 1/256 cells`);
    const j = JSON.parse(JSON.stringify(e));
    assert.equal(j.id, e.id);
  }
  for (const v of sim.ents.list('vehicle')) for (const k of ['line', 'cargo', 'state']) assert.ok(k in v, `vehicle has ${k}`);
  const b = sim.ents.list('building')[0];
  for (const k of ['w', 'h', 'rot', 'built', 'jobs', 'workers', 'recipe', 'keep', 'lamps']) assert.ok(k in b, `building has ${k}`);
});

test('every command answers: unknown and not-yet-built ones are refused in plain words, never thrown', () => {
  const sim = createSim(data, { seed: 9, size: 'small' });
  for (const t of ['drawWall', 'drawRail', 'setOrder', 'cast', 'launch', 'nonsense', 'build', 'demolish', 'setRecipe', 'setKeep', 'undo', 'eraseVector']) {
    const r = sim.send({ t, base: 'home', pts: [[1, 1], [2, 2]], x: 3, y: 3 });
    assert.equal(r.ok, false, t);
    const ev = sim.drainEvents().filter((e) => e.e === 'refused' && e.cmd === t);
    assert.equal(ev.length, 1, `${t} answered once`);
    assert.ok(ev[0].why.length > 12 && /^[A-Z]/.test(ev[0].why), `${t}: "${ev[0].why}"`);
  }
});

test('the system registry runs the world first, then the economy, in a fixed order; names are unique', () => {
  assert.equal(SYSTEMS[0].name, 'world');
  const names = SYSTEMS.map((s) => s.name);
  assert.equal(new Set(names).size, names.length);
  for (const n of ['fog', 'production', 'dispatch', 'vehicles', 'builders', 'movers', 'unlocks']) assert.ok(names.includes(n), n);
  assert.ok(names.indexOf('production') < names.indexOf('dispatch') && names.indexOf('dispatch') < names.indexOf('movers'));
});

test('the data compiles, and every building cost is something the game produces (dug, cut or made)', () => {
  const D = compileData(data);
  const made = new Set();
  for (const r of data.recipes.list) for (const k of Object.keys(r.out)) made.add(k);
  for (const b of data.buildings.list) for (const r of Object.keys(b.cost || {})) assert.ok(made.has(r) || data.balance.start.stock[r], `${b.id} costs ${r}, which nothing makes`);
  for (const r of data.recipes.list) for (const k of [...Object.keys(r.in || {}), ...Object.keys(r.fuel || {})]) assert.ok(made.has(k), `recipe ${r.id} needs ${k}, which nothing makes`);
  for (const b of data.buildings.list) assert.ok(['production', 'military', 'infra', 'town'].includes(b.tag), `${b.id} tag ${b.tag}`);
  // every building is on the ledger from the start or unlocked by exactly one row
  for (const b of data.buildings.list) {
    const by = data.research.list.filter((n) => n.unlocks.includes(b.id));
    assert.ok(b.start ? by.length === 0 : by.length === 1, `${b.id}: start ${!!b.start}, unlocked by ${by.length}`);
  }
  // every look material exists
  const mats = new Set(data.materials.list.map((m) => m.id));
  for (const b of data.buildings.list) for (const [m] of b.look || []) assert.ok(mats.has(m), `${b.id} look: ${m}`);
  assert.equal(data.buildings.vectors.road.width, 2.2, 'the road width matches js/world/vectors.js');
  void D;
});

test('no banned or third-party names in the M3 data files and console text', () => {
  const banned = /\b(heroic|mythic|keystone|war mode|horde|alliance|hearthstone|delve|renown|rested|honored|revered|exalted|garrote|prowl|barkskin|blink|counterspell|consecration|hellfire|starfall|soulbound|flight path|attunement|muster)\b|ember|veil/i;
  for (const f of ['resources', 'recipes', 'buildings', 'research', 'vehicles', 'balance']) {
    const txt = readFileSync(ROOT + `data/${f}.json`, 'utf8');
    const m = txt.match(banned);
    assert.equal(m, null, `${f}.json contains "${m?.[0]}"`);
  }
});
