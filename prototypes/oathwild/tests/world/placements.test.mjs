// node --test prototypes/oathwild/tests/world/placements.test.mjs
// Everything placed stands on good ground and in nothing else (lessons rule 25), arrival points are safe
// (rule 39), monster levels fit the area's band, and every reference resolves: loot tables, monsters, art ids
// (a model or the art helper's placeholder), NPCs, trainers for every round-1 class, the flags classes need.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rules, W } from './setup.mjs';
import { scatter } from '../../js/world/scatter.js';
import { createWorld } from '../../js/rules/combat.js';
import { spawnCampFor, spawnZone, heroScale } from '../../js/world/encounters.js';
import { classRefusal } from '../../js/rules/classes.js';

const T = W.terrain, P = W.data.placements, NPC = W.data.npcs.npcs, Q = W.data.quests.quests;
const art = JSON.parse(readFileSync(new URL('../../data/art.json', import.meta.url), 'utf8'));
const SCEN = new Set(art.scenery.map(s => s.id));
const BODIES = new Set([...(new Set()), ...Object.keys(JSON.parse(readFileSync(new URL('../../data/critters.json', import.meta.url), 'utf8')).critters)]);   // fal bodies + Quaternius animals (data/critters.json)
for (const r of Object.values(art.regions)) for (const g of ['ready', 'waiting']) for (const e of r.enemies[g] || []) BODIES.add(e.id);
for (const m of art.mounts || []) SCEN.add(m.id);
const R = rules.data.regions.regions;
const allCamps = Object.values(R).flatMap(r => Object.entries(r.camps).map(([id, c]) => ({ id, ...c })));
const allChests = Object.values(R).flatMap(r => Object.entries(r.chests).map(([id, c]) => ({ id, ...c })));
const allShrines = Object.values(R).flatMap(r => Object.entries(r.shrines).map(([id, c]) => ({ id, ...c })));
const onRoad = (x, z, r) => { const rd = T.roadAt(x, z, 20); return rd && rd.d < rd.half + r; };
const dry = (x, z) => { const w = T.waterAt(x, z); return !w || w.depth <= 0.05; };

test('buildings, props, quest objects, shrines, chests and NPCs stand on walkable dry ground, off the roads', () => {
  const bad = [];
  for (const b of P.buildings) {
    if (b.kit) {   // a House Kit building: its whole box, every metre — dry, walkable, a metre clear of every road's edge
      const c = Math.cos(b.facing), s = Math.sin(b.facing), [w, d] = b.size;
      for (let i = 0; i <= Math.ceil(w); i++) for (let k = 0; k <= Math.ceil(d); k++) {
        const lx = -w / 2 + w * i / Math.ceil(w), lz = -d / 2 + d * k / Math.ceil(d), x = b.at[0] + lx * c + lz * s, z = b.at[1] - lx * s + lz * c;
        if (!T.walkable(x, z) || !dry(x, z)) { bad.push(`building ${b.id} at ${x.toFixed(1)},${z.toFixed(1)}`); break; }
        if (onRoad(x, z, 1)) { bad.push(`building ${b.id} on a road at ${x.toFixed(1)},${z.toFixed(1)}`); break; }
      }
      continue;
    }
    const r = b.footprint / 2;
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!T.walkable(b.at[0] + dx, b.at[1] + dz) || !dry(b.at[0] + dx, b.at[1] + dz)) bad.push(`building ${b.id}`);
    if (T.slopeAt(...b.at) > 16) bad.push(`building ${b.id} on a slope`);
    if (onRoad(...b.at, r)) bad.push(`building ${b.id} on a road`);
  }
  for (const p of P.props) {
    if (!T.walkable(...p.at)) bad.push(`prop ${p.art} at ${p.at}`);
    if (!['reeds', 'bog-plant', 'boardwalk', 'rowboat'].includes(p.art) && !dry(...p.at)) bad.push(`prop ${p.art} wet at ${p.at}`);
    if (onRoad(...p.at, p.r)) bad.push(`prop ${p.art} on a road at ${p.at}`);
  }
  for (const g of ['objects', 'shrines', 'chests']) for (const o of P[g]) {
    if (!T.walkable(...o.at) || !dry(...o.at)) bad.push(`${g} ${o.id}`);
    if (onRoad(...o.at, 0.8)) bad.push(`${g} ${o.id} in the road`);
  }
  for (const n of Object.values(NPC)) if (!T.walkable(...n.at) || !dry(...n.at)) bad.push(`npc ${n.id}`);
  assert.deepEqual([...new Set(bad)], []);
});

test('nothing stands in anything: footprints of buildings, props, objects, shrines, chests and NPCs do not overlap', () => {
  const things = [
    ...P.buildings.map(b => [`building ${b.id}`, b.at, b.footprint / 2]),
    ...P.props.map((p, i) => [`prop ${p.art}#${i}`, p.at, p.r]),
    ...P.objects.map(o => [`object ${o.id}`, o.at, 0.8]),
    ...P.shrines.map(o => [`shrine ${o.id}`, o.at, 1.5]),
    ...P.chests.map(o => [`chest ${o.id}`, o.at, 0.6]),
    ...Object.values(NPC).map(n => [`npc ${n.id}`, n.at, 0.5]),
  ];
  const bad = [];
  // a House Kit building is its box (size = [wide, deep], turned by facing), not a circle round its corners
  const kitB = new Map(P.buildings.filter(b => b.kit).map(b => [`building ${b.id}`, b]));
  const gap = (name, p, r, q, rq) => {
    const k = kitB.get(name); if (!k) return Math.hypot(p[0] - q[0], p[1] - q[1]) - r - rq;
    const c = Math.cos(k.facing), s = Math.sin(k.facing), dx = q[0] - k.at[0], dz = q[1] - k.at[1];
    const lx = Math.abs(dx * c - dz * s) - k.size[0] / 2, lz = Math.abs(dx * s + dz * c) - k.size[1] / 2;
    return Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) + Math.min(Math.max(lx, lz), 0) - rq;
  };
  for (let i = 0; i < things.length; i++) for (let j = i + 1; j < things.length; j++) {
    const [a, pa, ra] = things[i], [b, pb, rb] = things[j];
    if (kitB.has(a) && kitB.has(b)) continue;                                   // two kit buildings: the town planner keeps their boxes apart
    if ((kitB.has(b) ? gap(b, pb, rb, pa, ra) : gap(a, pa, ra, pb, rb)) < 0) bad.push(`${a} / ${b}`);
  }
  assert.deepEqual(bad, []);
});

test('trees and decor grow around everything: none on roads, bridges, water, footprints; the same every time', () => {
  const box = { minX: -330, maxX: -60, minZ: -260, maxZ: 260 };
  const a = scatter(T, P, { box }), b = scatter(T, P, { box });
  assert.deepEqual(a, b);
  assert.ok(a.trees.length > 150, `only ${a.trees.length} trees`);
  const bad = [];
  for (const t of [...a.trees, ...a.decor]) {
    if (onRoad(t.x, t.z, t.r)) bad.push(`${t.art} on a road at ${t.x},${t.z}`);
    if (T.deckAt(t.x, t.z)) bad.push(`${t.art} on a bridge`);
    for (const bl of P.buildings) if (Math.hypot(t.x - bl.at[0], t.z - bl.at[1]) < bl.footprint / 2 + t.r) bad.push(`${t.art} in ${bl.id}`);
    for (const n of Object.values(NPC)) if (Math.hypot(t.x - n.at[0], t.z - n.at[1]) < 1 + t.r) bad.push(`${t.art} on ${n.id}`);
  }
  for (const t of a.trees) if (!dry(t.x, t.z)) bad.push(`tree in water at ${t.x},${t.z}`);
  assert.deepEqual(bad.slice(0, 10), []);
});

test('arrival points are safe: no camp or roam zone within 40 m of a shrine or the spawn (rule 39)', () => {
  const arrivals = [...allShrines.map(s => [s.id, s.at]), ['spawn', W.data.map.spawn.at]];
  const bad = [];
  for (const [id, at] of arrivals) {
    for (const c of allCamps) if (Math.hypot(c.at[0] - at[0], c.at[1] - at[1]) < 40 + 6) bad.push(`${c.id} near ${id}`);
    for (const z of P.roam) for (const s of z.spots) if (Math.hypot(s[0] - at[0], s[1] - at[1]) < 40) bad.push(`${z.id} near ${id}`);
  }
  assert.deepEqual(bad, []);
});

test('camps and roam zones: on walkable ground, every spawn spot reachable, levels inside the band of their place', () => {
  const world = createWorld(rules, { seed: 5 });
  const bad = [];
  for (const c of allCamps) {
    const [lo, hi] = T.levelBandAt(...c.at);
    if (c.levels[0] < lo || c.levels[1] > hi) bad.push(`camp ${c.id} ${c.levels} vs band ${lo}-${hi}`);
    for (const m of spawnCampFor(world, P, c.id, { heroes: 1 })) if (!T.walkable(m.x, m.z) || !dry(m.x, m.z)) bad.push(`camp ${c.id}: ${m.defId} spawns at ${m.x.toFixed(1)},${m.z.toFixed(1)}`);
  }
  for (const z of P.roam) {
    const [lo, hi] = T.levelBandAt(...z.at);
    if (z.levels[0] < lo || z.levels[1] > hi) bad.push(`roam ${z.id} ${z.levels} vs band ${lo}-${hi}`);
    if (z.spots.length < z.packs) bad.push(`roam ${z.id} has ${z.spots.length} spots for ${z.packs} packs`);
    if (T.regionAt(...z.at) !== z.region) bad.push(`roam ${z.id} region`);
    for (const m of spawnZone(world, z)) if (!T.walkable(m.x, m.z) || m.level < z.levels[0] || m.level > z.levels[1]) bad.push(`roam ${z.id}: ${m.defId} L${m.level} at ${m.x},${m.z}`);
  }
  assert.deepEqual(bad, []);
});

test('group scaling: a lone hero meets a smaller boss, five or more the full one; normal monsters unchanged', () => {
  assert.deepEqual(heroScale(P, 'normal', 1), { hp: 1, dmg: 1 });
  const one = heroScale(P, 'boss', 1), five = heroScale(P, 'boss', 5), ten = heroScale(P, 'boss', 10);
  assert.ok(one.hp < 1 && one.dmg < 1);
  assert.deepEqual(five, { hp: 1, dmg: 1 });
  assert.deepEqual(ten, five);
  const w1 = createWorld(rules, { seed: 2 }), w5 = createWorld(rules, { seed: 2 });
  const b1 = spawnCampFor(w1, P, 'bandit_camp', { heroes: 1 }).find(m => m.rank === 'boss');
  const b5 = spawnCampFor(w5, P, 'bandit_camp', { heroes: 5 }).find(m => m.rank === 'boss');
  assert.equal(b1.maxHp, Math.round(b5.maxHp * one.hp));
  // the lit seal-stones weaken the Barrow King (and only him)
  const k0 = spawnCampFor(createWorld(rules, { seed: 3 }), P, 'barrow', { heroes: 5 }).find(m => m.defId === 'barrow_king');
  const k1 = spawnCampFor(createWorld(rules, { seed: 3 }), P, 'barrow', { heroes: 5, flags: ['seals_lit'] }).find(m => m.defId === 'barrow_king');
  assert.ok(k1.maxHp < k0.maxHp && k1.armor < k0.armor);
});

test('every reference resolves: chests to loot tables, camps and zones to monsters, monsters and props to art', () => {
  const tables = rules.data.lootTables.tables, mons = rules.data.monsters.monsters;
  const bad = [];
  for (const c of allChests) if (!tables[c.table]) bad.push(`chest ${c.id}: table ${c.table}`);
  for (const c of P.chests) if (!tables[c.table]) bad.push(`placed chest ${c.id}: table ${c.table}`);
  for (const c of allCamps) for (const s of c.spawns) if (!mons[s.id]) bad.push(`camp ${c.id}: monster ${s.id}`);
  for (const z of P.roam) for (const r of z.roster) if (!mons[r.id]) bad.push(`roam ${z.id}: monster ${r.id}`);
  const used = new Set([...allCamps.flatMap(c => c.spawns.map(s => s.id)), ...P.roam.flatMap(z => z.roster.map(r => r.id))]);
  for (const id of used) if (!BODIES.has(mons[id].art)) bad.push(`monster ${id}: art ${mons[id].art} not in art.json`);
  for (const g of ['buildings', 'props', 'objects', 'shrines', 'chests']) for (const o of P[g]) {
    if (o.art && !SCEN.has(o.art)) bad.push(`${g} ${o.id || o.art}: art ${o.art} not in art.json`);
    if (!o.art && !o.fallback && !o.kit) bad.push(`${g} ${o.id}: no art and no fallback shape`);
  }
  for (const n of Object.values(NPC)) if (n.body?.kind === 'object' && !SCEN.has(n.body.art)) bad.push(`npc ${n.id}: art ${n.body.art}`);
  for (const b of W.terrain.bridges) if (b.art && !SCEN.has(b.art)) bad.push(`crossing ${b.id}: art ${b.art}`);
  assert.deepEqual(bad, []);
  // placements mirror the rules' shrines, chests and camps exactly
  assert.deepEqual(P.shrines.map(s => s.id).sort(), allShrines.map(s => s.id).sort());
  assert.deepEqual(P.chests.map(s => s.id).sort(), allChests.map(s => s.id).sort());
  assert.deepEqual(P.camps.map(s => s.id).sort(), allCamps.map(s => s.id).sort());
  for (const s of P.shrines) assert.deepEqual(s.services, ['respawn', 'travel', 'respec']);
  for (const c of allCamps) if (c.chest) assert.ok(allChests.some(x => x.id === c.chest), `camp ${c.id} chest ${c.chest}`);
  // every camp is also a named place on the map, at the same spot
  for (const c of allCamps) assert.deepEqual(W.data.map.places[c.id]?.at, c.at, `camp ${c.id} vs map place`);
});

// owner report #297 (2026-12-10): "Remove all the class trainers options. If they then offer no other services, remove the NPC" —
// classes are taken on the level-up window (a trainer's window only showed them); themed vendors instead
test('no class trainers: nobody offers training, nobody stands around with nothing to offer, every vendor sells its own goods', () => {
  const LT = rules.data.lootTables.kinds;
  for (const n of Object.values(NPC)) {
    for (const s of n.services || []) assert.notEqual(s.kind, 'trainer', `${n.id} still trains`);
    for (const s of (n.services || []).filter(x => x.kind === 'shop')) for (const k of s.sells) assert.ok(LT[k] || k === 'goods', `${n.id} sells ${k}: no such goods`);
  }
  for (const id of ['sergeant_holt', 'ser_dario', 'lark_minstrel', 'hedge_druid_moss', 'brannoc', 'warden_ysolde']) assert.ok(!NPC[id], `${id} (a trainer and nothing else) is gone`);
  const sells = id => (NPC[id].services || []).filter(s => s.kind === 'shop').flatMap(s => s.sells);
  assert.deepEqual(sells('magister_oriel'), ['arcane', 'cloth'], 'the Tower Mage: wands, staves, orbs, tomes and cloth');
  assert.deepEqual(sells('nim_tallow'), ['leather'], 'the Leatherworker');
  assert.deepEqual(sells('smith_ulla'), ['arms', 'mail', 'plate'], 'the Blacksmith: weapons, mail and plate');
  assert.deepEqual(sells('wren_ashby'), ['bows'], 'the Bowyer');
  assert.deepEqual(sells('grandmother_isk'), ['jewellery'], 'the Charm-Seller');
  for (const id of ['dame_alys', 'rowan_thistle', 'stormcaller_oda']) assert.ok(sells(id).length, `Thornwatch: ${id} sells`);
  // every class is still taken on level-up: open from the start, or by its requirements (no trainer named anywhere)
  for (const [id, c] of Object.entries(rules.data.classes.classes)) assert.ok(c.open === true || c.requires, `${id} can be taken`);
});

test('the world flags classes need are all given by a quest (pact, barrow tome, Gravecutter contract)', () => {
  const given = new Set();
  for (const q of Object.values(Q)) {
    for (const f of [...(q.rewards?.flags || []), ...(q.rewards?.worldFlags || [])]) given.add(f);
    for (const s of q.steps) for (const o of s.options || []) { if (o.flag) given.add(o.flag); if (o.personalFlag) given.add(o.personalFlag); }
  }
  for (const [id, c] of Object.entries(rules.data.classes.classes)) if (c.round === 1) for (const f of c.requires?.flags || []) assert.ok(given.has(f), `${id} needs ${f}, no quest gives it`);
  // and the flag really opens the class (a level-3 mage with the pact may take Warlock)
  const char = { classLevels: { mage: 3 }, attributes: { str: 10, dex: 10, con: 10, int: 15, wis: 10, cha: 10 }, skills: {}, talents: {}, level: 3 };
  assert.ok(classRefusal(rules, char, 'warlock', { flags: [] }));
  assert.equal(classRefusal(rules, char, 'warlock', { flags: ['pact_sealed'] }), null);
});

test('no banned or third-party words, and no code names, in any place, person, quest or line the player reads', () => {
  const md = readFileSync(new URL('../../../../docs/banned-names.md', import.meta.url), 'utf8');
  const para = md.slice(md.indexOf('Heroic')).split('\n\n')[0].replace(/\n/g, ' ');
  const banned = para.replace(/\(as [^)]*\)/g, '').replace(/and the words.*$/, '').split(',').map(s => s.replace(/[*.]/g, '').trim()).filter(s => s.length > 2);
  const words = [...banned, 'muster', 'ember', 'veil', 'wisp'];
  const texts = [];
  const walk = (o, where) => {
    if (typeof o === 'string') texts.push([where, o]);
    else if (Array.isArray(o)) o.forEach((v, i) => walk(v, `${where}[${i}]`));
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (['name', 'title', 'summary', 'offer', 'say', 'reply', 'text', 'done', 'lines', 'label', 'item', 'ask', 'acceptReply', 'acceptText', 'flagsText', 'steps', 'options', 'rewards', 'pick', 'items', 'byChoice', 'targets', 'services'].includes(k) || /^\d+$/.test(k) || (where.endsWith('byChoice'))) walk(v, `${where}.${k}`);
  };
  for (const [id, q] of Object.entries(W.data.quests.quests)) walk(q, `quest ${id}`);
  for (const [id, n] of Object.entries(W.data.npcs.npcs)) walk(n, `npc ${id}`);
  for (const [id, p] of Object.entries(W.data.map.places)) if (!id.startsWith('_')) texts.push([`place ${id}`, p.name]);
  for (const g of ['roads', 'rivers', 'crossings', 'hills', 'ridges', 'fields', 'forests', 'areas', 'marshes']) for (const x of W.data.map[g]) texts.push([`${g} ${x.id}`, x.name]);
  for (const g of ['buildings', 'objects', 'roam']) for (const x of P[g]) texts.push([`${g} ${x.id}`, x.name]);
  const bad = [];
  for (const [where, s] of texts) {
    if (typeof s !== 'string') continue;
    for (const w of words) if (new RegExp(`\\b${w}${w.length <= 3 ? '\\b' : ''}`, 'i').test(s)) bad.push(`${where}: "${s}" (${w})`);
    if (/[a-z]_[a-z]/.test(s)) bad.push(`${where}: code name in "${s}"`);
  }
  assert.deepEqual(bad, []);
  assert.ok(texts.length > 300, `only ${texts.length} texts checked`);
});
