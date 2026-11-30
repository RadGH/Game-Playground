// Mech Kit data: every part in data/parts.json is complete, in range, from a real maker, and has a visual; the build
// rules in js/stats.js add up. (The browser spec checks that every visual actually builds and bakes.)
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildStats, randomBuild, validBuild, weaponDps, FRAME_SLOTS } from '../js/stats.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = p => JSON.parse(readFileSync(ROOT + p, 'utf8'));
const DATA = read('data/parts.json'), MAKERS = read('data/makers.json').makers;
const PARTS = Object.fromEntries(DATA.parts.map(p => [p.id, p]));
const LIST = DATA.parts;
const src = readdirSync(ROOT + 'js/parts').filter(f => f.endsWith('.js')).map(f => readFileSync(ROOT + 'js/parts/' + f, 'utf8')).join('\n');

test('four makers, each with its own look and a full colour set', () => {
  assert.equal(MAKERS.length, 4);
  assert.equal(new Set(MAKERS.map(m => m.look)).size, 4, 'every maker has a different look');
  for (const m of MAKERS) {
    assert.ok(m.id && m.name && m.short && m.lookText && m.leaning, m.id);
    for (const k of ['primary', 'secondary', 'accent', 'glow']) assert.match(m.colours[k], /^#[0-9a-f]{6}$/i, `${m.id} ${k}`);
  }
});

test('every part has an id, a real slot and maker, a name and a weight', () => {
  const ids = new Set(), makers = new Set(MAKERS.map(m => m.id));
  for (const p of LIST) {
    assert.ok(/^[a-z0-9-]+$/.test(p.id), p.id); assert.ok(!ids.has(p.id), `duplicate ${p.id}`); ids.add(p.id);
    assert.ok(DATA.slots.includes(p.slot), `${p.id}: slot ${p.slot}`);
    assert.ok(makers.has(p.maker), `${p.id}: maker ${p.maker}`);
    assert.ok(p.name && p.name.length < 32, `${p.id}: name`);
    assert.ok(p.weight > 0 && p.weight <= 60, `${p.id}: weight ${p.weight}`);
    assert.ok([1, 2, 3].includes(p.tier), `${p.id}: tier`);
    assert.ok(p.cost > 0, `${p.id}: cost`);
    assert.ok(p.energy >= 0 && p.energy <= 400, `${p.id}: energy ${p.energy}`);
    assert.ok(p.heat >= 0 && p.heat <= 20, `${p.id}: heat ${p.heat}`);
  }
});

test('enough parts: 3 per visible slot per maker, ≥ 60 frame parts, ≥ 24 weapons, every leg type', () => {
  for (const m of MAKERS) for (const s of ['head', 'core', 'arms', 'legs', 'booster']) {
    assert.ok(LIST.filter(p => p.maker === m.id && p.slot === s).length >= 3, `${m.id} ${s}`);
  }
  for (const m of MAKERS) for (const s of ['generator', 'cooling', 'cpu']) assert.ok(LIST.some(p => p.maker === m.id && p.slot === s), `${m.id} ${s}`);
  assert.ok(LIST.filter(p => p.slot !== 'weapon').length >= 60);
  assert.ok(LIST.filter(p => p.slot === 'weapon').length >= 24);
  for (const t of DATA.legTypes) assert.ok(LIST.filter(p => p.slot === 'legs' && p.type === t).length >= 2, `leg type ${t} from two makers`);
});

test('slot stats are present and in range', () => {
  const R = (p, k, lo, hi) => assert.ok(typeof p[k] === 'number' && p[k] >= lo && p[k] <= hi, `${p.id}: ${k} = ${p[k]} (want ${lo}…${hi})`);
  for (const p of LIST) {
    if (['head', 'core', 'arms', 'legs'].includes(p.slot)) {
      R(p, 'ap', 50, 3000);
      for (const t of DATA.damageTypes) R(p.res, t, 0, 60);
    }
    switch (p.slot) {
      case 'head': R(p, 'scan', 200, 1200); R(p, 'stability', 10, 150); break;
      case 'core': R(p, 'supply', 80, 120); R(p, 'boostEff', 80, 130); R(p, 'stability', 10, 150); break;
      case 'arms': R(p, 'aim', 30, 110); R(p, 'recoil', 30, 110); R(p, 'melee', 50, 200); R(p, 'handLoad', 5, 30); break;
      case 'legs': assert.ok(DATA.legTypes.includes(p.type), p.id); R(p, 'speed', 40, 200); R(p, 'jump', 1, 50); R(p, 'carry', 30, 200); R(p, 'turn', 60, 400); R(p, 'stability', 10, 150); break;
      case 'booster': R(p, 'thrust', 200, 600); R(p, 'qbThrust', 400, 1200); R(p, 'qbCost', 100, 600); R(p, 'qbCooldown', 0.3, 3); R(p, 'boostCost', 50, 400); R(p, 'boostHeat', 1, 80); break;
      case 'generator': R(p, 'output', 800, 2500); R(p, 'capacity', 1000, 6000); R(p, 'recharge', 200, 1500); R(p, 'delay', 0.3, 4); break;
      case 'cooling': R(p, 'sink', 200, 1500); R(p, 'rate', 10, 150); R(p, 'recovery', 0.5, 8); break;
      case 'cpu': R(p, 'firmware', 1, 12); R(p, 'lockSpeed', 0.2, 3); R(p, 'lockCount', 1, 12); R(p, 'lockRange', 100, 1000); break;
      case 'weapon':
        assert.ok(['arm', 'shoulder'].includes(p.mount), `${p.id}: mount`);
        assert.ok(['one', 'two'].includes(p.hand), `${p.id}: hand`);
        assert.ok(p.mount === 'arm' || p.hand === 'one', `${p.id}: shoulder weapons take one shoulder`);
        assert.ok([...DATA.damageTypes, ...(DATA.elementTypes || [])].includes(p.type), `${p.id}: damage type ${p.type}`);
        assert.ok(['none', 'aim', 'homing', 'multi'].includes(p.lock), `${p.id}: lock`);
        R(p, 'damage', 0, 5000); R(p, 'rate', 0.1, 30); R(p, 'range', 5, 1200); R(p, 'impact', 0, 600); R(p, 'heatPerShot', 0, 100);
        assert.ok(p.ammo == null || p.ammo > 0, `${p.id}: ammo`);
        assert.ok(p.ammo != null || p.shotEnergy > 0 || p.block, `${p.id}: an energy weapon spends energy per shot`);
        break;
    }
  }
});

test('the weapon list covers every kind the brief asked for', () => {
  const kinds = new Set(LIST.filter(p => p.slot === 'weapon').map(p => p.kind));
  for (const k of ['rifle', 'mg', 'shotgun', 'laser-rifle', 'laser-blade', 'pile', 'shield', 'missile-pod', 'vertical-pod', 'swarm-pod', 'grenade', 'mortar', 'railgun',
    'flamer', 'chain', 'plasma', 'repair', 'drone-bay', 'mine-layer', 'turret-deployer', 'sniper', 'gatling']) assert.ok(kinds.has(k), `no ${k}`);
  for (const t of [...DATA.damageTypes, ...DATA.elementTypes]) assert.ok(LIST.some(p => p.slot === 'weapon' && p.type === t), `no ${t} weapon`);
  // single, salvo and vertical missiles
  assert.ok(LIST.some(p => p.kind === 'missile-pod' && p.salvo <= 2) && LIST.some(p => p.kind === 'missile-pod' && p.salvo >= 4) && LIST.some(p => p.kind === 'vertical-pod'));
});

test('every part id has a visual', () => {
  for (const p of LIST) {
    if (p.slot === 'weapon') assert.ok(src.includes(`W.${p.kind} =`) || src.includes(`W['${p.kind}'] =`), `no drawer for weapon kind ${p.kind} (${p.id})`);
    else if (['generator', 'cooling', 'cpu'].includes(p.slot)) assert.match(src, /cooling: cooler, cpu/, 'internal parts register from the data');
    else assert.ok(src.includes(`'${p.id}'`), `no visual registered for ${p.id}`);
  }
});

test('names are original: nothing banned', () => {
  const banned = readFileSync(new URL('../../docs/banned-names.md', import.meta.url), 'utf8');
  const list = (banned.match(/these must not appear[\s\S]*?\n\n([\s\S]*?)\n\n/i)?.[1] || '').split(/,\s*/).map(s => s.replace(/\(.*?\)/g, '').replace(/\*|\n/g, '').trim()).filter(w => w.length > 3);
  const text = [...LIST.map(p => p.name + ' ' + (p.blurb || '')), ...MAKERS.map(m => `${m.name} ${m.lookText} ${m.leaning}`)].join(' ').toLowerCase();
  for (const w of ['muster', 'ember', 'veil', ...list.map(s => s.toLowerCase())]) assert.ok(!new RegExp(`\\b${w.replace(/[+]/g, '\\+')}\\b`).test(text), `banned word: ${w}`);
});

const LINES = read('data/lines.json').lines;
const FRAME = ['head', 'core', 'arms', 'booster', 'legs'];

test('frame lines: every frame part names its line, every line is described, nothing else has one', () => {
  const ids = new Set(LINES.map(l => l.id));
  assert.equal(ids.size, LINES.length, 'line ids are unique');
  for (const p of LIST) {
    if (FRAME.includes(p.slot)) { assert.ok(ids.has(p.line), `${p.id}: line ${p.line}`); assert.equal(LINES.find(l => l.id === p.line).maker, p.maker, `${p.id}: line of another maker`); }
    else assert.equal(p.line, undefined, `${p.id} (${p.slot}) must not have a line`);
  }
  for (const l of LINES) {
    assert.ok(l.name && l.look && l.role && MAKERS.some(m => m.id === l.maker), l.id);
    assert.deepEqual([...l.parts].sort(), LIST.filter(p => p.line === l.id).map(p => p.id).sort(), `${l.id}: parts list matches parts.json`);
    const set = l.parts.length >= 3;
    assert.equal(typeof l.suggestedBonus === 'string', set, `${l.id}: a set bonus idea exactly when 3+ parts make a set`);
  }
});

test('every maker has 2+ new full frame lines with their own legs, and new lines turn up at every tier', () => {
  const fresh = LINES.filter(l => l.isNew);
  for (const m of MAKERS) {
    const mine = fresh.filter(l => l.maker === m.id);
    assert.ok(mine.length >= 2, `${m.id}: ${mine.length} new lines`);
    for (const l of mine) {
      const slots = l.parts.map(id => PARTS[id].slot).sort();
      assert.deepEqual(slots, [...FRAME].sort(), `${l.id}: a full set`);
      assert.equal(new Set(l.parts.map(id => PARTS[id].tier)).size, 1, `${l.id}: one tier`);
      assert.ok(DATA.legTypes.includes(PARTS[l.parts.find(id => PARTS[id].slot === 'legs')].type), `${l.id}: an existing leg type`);
    }
    assert.notEqual(...mine.slice(0, 2).map(l => l.legType), `${m.id}: its two new lines stand on different leg types`);
  }
  for (const t of [1, 2, 3]) assert.ok(fresh.some(l => l.tier === t), `a new line at tier ${t}`);
});

test('new line parts stay inside the existing number bands of their slot', () => {
  const fresh = new Set(LINES.filter(l => l.isNew).map(l => l.id));
  const old = LIST.filter(p => FRAME.includes(p.slot) && !fresh.has(p.line));
  const bad = [];
  for (const p of LIST.filter(p => fresh.has(p.line))) {
    for (const [k, v] of Object.entries(p)) {
      if (typeof v !== 'number' || k === 'tier') continue;
      const vals = old.filter(o => o.slot === p.slot).map(o => o[k]).filter(x => typeof x === 'number');
      if (!vals.length) continue;
      const lo = Math.min(...vals), hi = Math.max(...vals);
      if (v < lo * 0.8 || v > hi * 1.2) bad.push(`${p.id}: ${k} = ${v} is outside the ${p.slot} band ${lo}…${hi} (±20%)`);
    }
  }
  assert.deepEqual(bad, []);
});

const STARTER = { head: 'celerity-head-2', core: 'celerity-core-2', arms: 'celerity-arms-1', legs: 'celerity-legs-2', booster: 'celerity-booster-2', generator: 'celerity-generator-2', cooling: 'celerity-cooling-1', cpu: 'celerity-cpu-1',
  weapons: { armL: 'sliver-laser-blade', armR: 'glint-laser-rifle', shoulderL: 'hornet-swarm-pod', shoulderR: 'farsight-sniper-cannon' } };

test('the starter build is valid and every total is the sum of its parts', () => {
  const st = buildStats(STARTER, PARTS);
  assert.deepEqual(st.problems, []);
  const all = [...FRAME_SLOTS.map(s => PARTS[STARTER[s]]), ...Object.values(STARTER.weapons).map(id => PARTS[id])];
  assert.equal(st.weight, Math.round(all.reduce((a, p) => a + p.weight, 0) * 10) / 10);
  assert.equal(st.energy.draw, all.reduce((a, p) => a + p.energy, 0));
  assert.equal(st.ap, all.reduce((a, p) => a + (p.ap || 0), 0));
  assert.equal(st.carry, PARTS[STARTER.legs].carry);
  assert.ok(st.firepower > 0 && st.move.speed > 0 && st.move.boost > st.move.speed);
});

test('overload, an empty generator budget and a two-hander with a full off hand are all reported', () => {
  const heavy = { ...STARTER, core: 'brannoch-core-3', arms: 'brannoch-arms-3', head: 'brannoch-head-3', legs: 'celerity-legs-3' };
  const st = buildStats(heavy, PARTS);
  assert.ok(st.over > 0 && st.problems.some(p => /carry limit/.test(p)));
  assert.ok(st.move.speed < PARTS['celerity-legs-3'].speed, 'overload slows the legs');
  assert.ok(buildStats({ ...STARTER, generator: 'patchwork-generator-1' }, PARTS).problems.some(p => /Energy draw/.test(p)));
  assert.ok(validBuild({ ...STARTER, weapons: { ...STARTER.weapons, armR: 'needle-railgun' } }, PARTS).some(p => /two-handed/i.test(p)));
  assert.ok(validBuild({ ...STARTER, weapons: { ...STARTER.weapons, armR: 'hammerfall-mortar' } }, PARTS).some(p => /mounts on the shoulder/.test(p)));
});

test('random builds fit their legs and their generator', () => {
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let ok = 0;
  for (let i = 0; i < 60; i++) { const b = randomBuild(PARTS, rnd); if (!buildStats(b, PARTS).problems.length) ok++; assert.deepEqual(validBuild(b, PARTS), []); }
  assert.ok(ok >= 50, `only ${ok} of 60 random builds were fully valid`);
  for (const m of MAKERS) { const b = randomBuild(PARTS, rnd, { maker: m.id }); assert.equal(PARTS[b.core].maker, m.id); }
});

test('damage per second counts salvos and reloads', () => {
  assert.equal(weaponDps({ damage: 10, rate: 2 }), 20);
  assert.equal(weaponDps({ damage: 10, rate: 2, salvo: 4 }), 80);
  assert.ok(weaponDps({ damage: 10, rate: 10, mag: 10, reload: 1 }) < 100);
  assert.equal(weaponDps(PARTS['mender-repair-beam']), 0);
});
