// D5 marks on the ground (owner 2026-11-29: "every enemy has a conical effect that is trivial, meaningless, and isn't even
// clear when it is about to deal damage - add variety, and reduce those indicators to only what is significantly
// strong"). data/specials.json + js/rules/telegraphs.js + combat.js startSpecial / resolveSpecial: plain blows carry no
// mark; every special is worth dodging (a share of a same-level hero's health, or a status); the shapes vary and levels
// 1-10 meet them in turn; the blow lands on the step the mark's fill reaches the edge (the same two numbers the browser
// fills by); and stepping out of the mark the way telegraphs.escapeDir points avoids it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { createWorld, addPlayer, spawnMonster, step } from '../../js/rules/combat.js';
import { specialsFor, inTelegraph, escapeDir, telegraphFill, makeTelegraph, TG_SHAPES } from '../../js/rules/telegraphs.js';

const S = rules.data.specials, STEP = 1 / 20;
const M = rules.data.monsters.monsters;
const hero = (cls, lv) => buildCharacter(rules, PLANS[cls].slice(0, lv), { seed: 3, gearLevel: lv > 1 ? lv : null, gearRarity: lv >= 5 ? 'magic' : 'normal' });
/** The level band a monster meets heroes at: Brightwater Vale 2, Thornmere 4, Ashfield and below 6. */
function levelOf(id) {
  for (const [k, r] of Object.entries(rules.data.regions.regions)) {
    const ids = new Set((r.roam || []).map(x => x.id));
    for (const c of Object.values(r.camps || {})) for (const s of c.spawns) ids.add(s.id);
    if (ids.has(id)) return k === 'brightwater_vale' ? 2 : 4;
  }
  return 6;
}
/** A fight where the hero stands still at `d` m: every special's windup event and the blows that followed it. */
function watch(id, lv, { cls = 'warrior', d = 2.8, seconds = 24 } = {}) {
  const world = createWorld(rules, { seed: 9 });
  const u = addPlayer(world, hero(cls, lv), { at: [0, 0] });
  const hp0 = u.maxHp; u.hp = u.maxHp = 1e7;
  const m = spawnMonster(world, id, lv, [0, d], { rank: S.monsters[id]?.specials ? 'boss' : 'normal' }); m.aggroRange = 50;   // (the two-special ones are camp bosses)
  const far = (m.specials || []).some(s => s.rush);
  const out = [];
  let cur = null;
  for (let i = 0; i < seconds / STEP; i++) {
    for (const e of step(world, STEP, {})) {
      if (e.t === 'windup' && e.who === m.id) { cur = e.special ? { up: e, hits: [] } : null; if (cur) out.push(cur); }
      if (e.t === 'hit' && e.from === m.id && cur) cur.hits.push(e);
    }
    u.x = 0; u.z = 0;
    if (far && !m.windup && !m.charge && !cur?.hits.length) { m.x = 0; m.z = 6; }
  }
  return { out, hp0, world, m, u };
}

test('the data: every special is a known shape with a tell long enough to see and dodge; every monster named exists', () => {
  for (const [k, row] of Object.entries(S.kinds)) {
    assert.ok(TG_SHAPES.includes(row.shape), `${k}: shape ${row.shape}`);
    assert.ok(row.windup >= 0.75 && row.windup <= 1.6, `${k}: windup ${row.windup}s (lessons rule 39: you can see it and roll)`);
    assert.ok(row.name && !/ember|veil|muster/i.test(row.name), `${k}: a plain name`);
    if (row.status) assert.ok(rules.statuses[row.status], `${k}: status ${row.status} exists`);
  }
  for (const id of Object.keys(S.monsters)) {
    assert.ok(M[id], `${id} is a monster`);
    assert.ok(specialsFor(rules, id).length, `${id}: its special is a kind`);
  }
});

test('plain blows show no mark: a monster without a special never sends one, and its blows still land', () => {
  const plain = Object.keys(M).filter(id => !S.monsters[id] && (M[id].temper || 'hostile') === 'hostile' && !M[id].set?.ranged && !M[id].ranged).slice(0, 4);
  assert.ok(plain.length >= 3);
  for (const id of plain) {
    const world = createWorld(rules, { seed: 2 });
    const u = addPlayer(world, hero('warrior', 3), { at: [0, 0] }); u.hp = u.maxHp = 1e7;
    const m = spawnMonster(world, id, 3, [0, 2]); m.aggroRange = 50;
    const ev = []; for (let i = 0; i < 300; i++) ev.push(...step(world, STEP, {}));
    const ups = ev.filter(e => e.t === 'windup' && e.who === m.id);
    assert.ok(ups.length >= 3 && ups.every(e => !e.special && !e.tg), `${id}: ${ups.length} blows, none marked`);
    assert.ok(ev.some(e => e.t === 'hit' && e.from === m.id), `${id}: they land`);
  }
});

test('every special is worth dodging: at least minShare of a same-level hero\'s health (median of three heroes), or it carries a status', () => {
  const rows = [];
  for (const id of Object.keys(S.monsters)) {
    const lv = levelOf(id);
    const kinds = specialsFor(rules, id);
    const shares = [];
    for (const cls of ['warrior', 'mage', 'rogue']) {
      const r = watch(id, lv, { cls });
      const landed = r.out.filter(x => x.hits.length);
      if (landed.length) shares.push(landed.reduce((a, x) => a + Math.max(...x.hits.map(h => h.amount)), 0) / landed.length / r.hp0);
    }
    shares.sort((a, b) => a - b);
    const med = shares[Math.floor(shares.length / 2)] ?? 0;
    rows.push(`${id} lv ${lv}: ${Math.round(med * 100)}%`);
    const status = kinds.every(k => k.status);
    assert.ok(status || med >= S.rules.minShare, `${id} (${kinds.map(k => k.id)}): median blow ${Math.round(med * 100)}% of a level-${lv} hero's health, no status`);
  }
  assert.ok(rows.length >= 20, rows.join('; '));
});

test('variety, taught in order: five shapes in all; levels 1-2 meet the cone, the line and a pool; Thornmere adds the circle on you and the ring', () => {
  const shapesAt = band => new Set(Object.keys(S.monsters).filter(id => levelOf(id) === band).flatMap(id => specialsFor(rules, id).map(k => k.shape)));
  assert.deepEqual(new Set(Object.values(S.kinds).map(k => k.shape)), new Set(TG_SHAPES));
  const vale = shapesAt(2), thorn = shapesAt(4);
  for (const s of ['cone', 'line', 'pool']) assert.ok(vale.has(s), `Brightwater Vale teaches ${s}`);
  for (const s of ['circle', 'ring']) assert.ok(thorn.has(s), `Thornmere teaches ${s}`);
});

test('the blow lands on the very step the mark fills: hit time = windup at + seconds, and telegraphFill reaches 1 only then', () => {
  const seen = new Set();
  for (const id of Object.keys(S.monsters)) {
    const r = watch(id, levelOf(id), { seconds: 20 });
    for (const x of r.out) {
      if (seen.has(x.up.kind)) continue;
      const first = x.hits[0];
      if (!first) continue;
      seen.add(x.up.kind);
      const end = x.up.at + x.up.seconds;
      assert.ok(Math.abs(first.at - end) < 1e-6, `${x.up.kind}: hit at ${first.at}, mark full at ${end}`);
      assert.equal(telegraphFill(x.up.at, x.up.seconds, first.at), 1);
      assert.ok(telegraphFill(x.up.at, x.up.seconds, first.at - STEP) < 1, `${x.up.kind}: not full a step before`);
      assert.ok(x.up.tg && TG_SHAPES.includes(x.up.tg.shape), `${x.up.kind}: the mark comes with the windup`);
    }
  }
  assert.ok(seen.size >= 10, `checked ${[...seen].join(', ')}`);
});

test('the shapes: a ring is safe inside, a cone is not behind, a line is thin, a circle and a pool are round', () => {
  const m = { x: 0, z: 0 }, t = { x: 0, z: 2 };
  const ring = makeTelegraph({ shape: 'ring', inner: 2, radius: 6 }, m, t);
  assert.ok(!inTelegraph(ring, 0, 1) && inTelegraph(ring, 0, 3) && !inTelegraph(ring, 0, 7));
  const cone = makeTelegraph({ shape: 'cone', reach: 3.4, angle: 120 }, m, t);
  assert.ok(inTelegraph(cone, 0, 3) && !inTelegraph(cone, 0, -2) && !inTelegraph(cone, 3, -0.5));
  const line = makeTelegraph({ shape: 'line', length: 10, width: 1.6 }, m, t);
  assert.ok(inTelegraph(line, 0, 8) && !inTelegraph(line, 1.5, 5) && !inTelegraph(line, 0, -2));
  const circle = makeTelegraph({ shape: 'circle', radius: 3, range: 20 }, m, { x: 0, z: 10 });
  assert.deepEqual(circle.at, [0, 10], 'on the target');
  assert.ok(inTelegraph(circle, 2, 10) && !inTelegraph(circle, 0, 6));
  // escape: out of a circle away from its middle, INTO a ring's middle, sideways out of a line
  assert.ok(escapeDir(circle, 1, 10).x > 0.9);
  assert.ok(escapeDir(ring, 0, 4).z < -0.9);
  assert.ok(Math.abs(escapeDir(line, 0.3, 5).x) > 0.9);
});

test('stepping out of the mark the way it shows (a roll, into a ring\'s middle) avoids the special', () => {
  const kinds = new Map();
  for (const id of Object.keys(S.monsters)) for (const k of specialsFor(rules, id)) if (!kinds.has(k.id)) kinds.set(k.id, id);
  for (const [kind, id] of kinds) {
    const world = createWorld(rules, { seed: 4 });
    const u = addPlayer(world, hero('warrior', 4), { at: [0, 0] });
    u.hp = u.maxHp = 1e7; u.stamina = u.maxStamina = 1000;
    const sp = specialsFor(rules, id).find(k => k.id === kind);
    const m = spawnMonster(world, id, 4, [0, sp.rush ? 6 : sp.shape === 'ring' ? 3 : 2.8]); m.aggroRange = 50;
    m.specials = [sp]; m.specialAt = 0;
    let up = null;
    for (let i = 0; i < 200 && !up; i++) for (const e of step(world, STEP, {})) if (e.t === 'windup' && e.who === m.id && e.special) up = e;
    assert.ok(up, `${kind}: the special started`);
    // walk out at once (the mark is up for at least 0.75 s), then roll at the end the way out points
    const hits = [];
    for (let i = 0; i < 60; i++) {
      const tg = m.windup?.tg || up.tg;
      const out = escapeDir(tg, u.x, u.z);
      const inside = inTelegraph(tg, u.x, u.z, 0.5);
      const late = m.windup && m.windup.until - world.t < 0.2;
      for (const e of step(world, STEP, { [u.id]: { move: inside || late ? out : null, dodge: late && inside, aim: { dir: [0, 0, 1] } } })) if (e.t === 'hit' && e.from === m.id && world.t <= up.at + up.seconds + 1e-6 + (sp.shape === 'pool' ? 0 : 0)) hits.push(e);
      if (!m.windup && world.t > up.at + up.seconds + 0.2) break;
    }
    assert.equal(hits.length, 0, `${kind} (${id}): stepped out of the ${up.tg.shape} and was not hit`);
  }
});
