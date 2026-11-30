// D9 enemy depth (owner 2026-11-29: "I feel like I have mastered the game already but I have barely started. How can
// we adjust for that. I want more advanced combat systems"). data/foes.json + js/rules/foes.js through the real sim
// (js/rules/combat.js): elites roll affixes where they live and each affix does what its line says; ranged foes keep
// their distance within a budget; casters can be interrupted (and not locked down for ever); shield bearers block from
// the front only; each region teaches one lesson, gentlest first. Rules, not tuned numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rules, freshRules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { createWorld, addPlayer, spawnMonster, spawnCamp, step, hit } from '../../js/rules/combat.js';
import { spawnZone } from '../../js/world/encounters.js';
import { applyAura } from '../../js/rules/auras.js';
import { eliteName, foeLines, traitsOf, rollElite, shieldTakes } from '../../js/rules/foes.js';

const F = rules.data.foes, STEP = 1 / 20;
const hero = (R = rules, cls = 'warrior', lvl = 5, id = null) => buildCharacter(R, PLANS[cls].slice(0, lvl), { seed: 3, gearLevel: lvl, gearRarity: 'normal', ...(id ? { id } : {}) });
const run = (world, n, inputs = () => ({})) => { const ev = []; for (let i = 0; i < n; i++) ev.push(...step(world, STEP, inputs(i))); return ev; };
const readJson = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
/** Every monster id each region holds: the two Vale parts (regions.json), Ashfield (its region file), the Catacombs (its encounter lists). */
function regionMonsters() {
  const out = {};
  for (const [id, r] of Object.entries(rules.data.regions.regions)) out[id] = new Set([...(r.roam || []).map(x => x.id), ...Object.values(r.camps || {}).flatMap(c => c.spawns.map(s => s.id))]);
  const ash = readJson('../../data/regions/ashfield.json').rules;
  out.ashfield = new Set([...(ash.roam || []).map(x => x.id), ...Object.values(ash.camps || {}).flatMap(c => c.spawns.map(s => s.id)), 'named_dead']);
  const cat = JSON.stringify(readJson('../../data/dungeons/catacombs.json').levels);
  out.catacombs = new Set(Object.keys(rules.data.monsters.monsters).filter(id => cat.includes(`"${id}"`)));
  return out;
}

test('the data: every trait names real monsters, every affix has a name and a line with its numbers', () => {
  for (const [tr, ids] of Object.entries(F.traits)) if (!tr.startsWith('_')) for (const id of ids) assert.ok(rules.data.monsters.monsters[id], `${tr}: ${id}`);
  for (const id of F.affixes.order) {
    assert.ok(F.affixes[id]?.name, id);
    const [line] = foeLines(rules, { ax: [id] });
    assert.ok(line && /\d/.test(line.text) && !/NaN|undefined/.test(line.text), `${id}: ${line?.text}`);
  }
  for (const tr of ['shield', 'interrupt', 'spacing']) assert.ok(/\d/.test(foeLines(rules, { tr: [tr] })[0].text), tr);
  assert.equal(eliteName(rules, ['vampiric', 'fast'], 'Bristleback Boar'), 'Fast Vampiric Bristleback Boar');
});

test('each region teaches one lesson, gentlest first: a trait\'s monsters are first met in its region; elites grow along the way', () => {
  const order = F.teach.order, at = regionMonsters();
  const names = order.map(o => o.region);
  for (const { region, trait } of order) {
    if (trait === 'elites') continue;
    const first = names.findIndex(r => F.traits[trait].some(id => at[r]?.has(id)));
    assert.equal(names[first], region, `${trait} is first met in ${names[first]}, not ${region}`);
  }
  assert.equal(order[0].trait, 'interrupt', 'the first lesson is the one that helps you (stop a caster)');
  const rows = names.map(r => F.elites.byRegion[r]);
  for (let i = 1; i < rows.length; i++) {
    assert.ok(rows[i].chance >= rows[i - 1].chance, `${names[i]}: elites no rarer than the region before`);
    assert.ok(rows[i].affixes[1] >= rows[i - 1].affixes[1], `${names[i]}: no fewer affixes`);
  }
  assert.equal(rows[0].affixes[1], 1, 'Brightwater Vale: one affix at most');
  assert.equal(rows.at(-1).affixes[1], 3, 'the Catacombs: up to three');
});

test('elites roll where they live: a roam pack\'s lead and a camp\'s first fighter, champion rank, affixes in their name', async () => {
  const R = await freshRules(); for (const r of Object.values(R.data.foes.elites.byRegion)) r.chance = 1;
  const world = createWorld(R, { seed: 4 });
  assert.equal(rollElite(world, 'brightwater_vale', 1), false, 'never below minLevel');
  assert.equal(rollElite(world, 'nowhere', 6), false, 'no row, no elites');
  const zone = { id: 'z', region: 'thornmere_wilds', at: [0, 0], levels: [4, 4], packs: 1, roster: [{ id: 'thornmere_wolf', weight: 1, pack: [2, 2] }] };
  const pack = spawnZone(world, zone);
  assert.equal(pack[0].rank, 'champion'); assert.ok(pack[0].affixes.length >= 1 && pack[0].affixes.length <= 2, String(pack[0].affixes));
  assert.equal(pack[0].name, eliteName(R, pack[0].affixes, 'Thornmere Wolf'));
  assert.equal(pack[1].rank, 'normal', 'only the lead');
  const camp = spawnCamp(world, 'ogre_hill');
  const elites = camp.filter(u => u.affixes);
  assert.equal(elites.length, 1); assert.notEqual(elites[0].rank, 'boss', 'the boss stays a boss');
  // a peaceful herd never rolls one
  const herd = spawnZone(world, { ...zone, roster: [{ id: 'red_deer', weight: 1, pack: [2, 2] }] });
  assert.ok(herd.every(u => !u.affixes));
});

/** Two of the same monster, one plain and one with `ax`, side by side. */
function pair(id, ax, lv = 5) {
  const world = createWorld(rules, { seed: 6 });
  const plain = spawnMonster(world, id, lv, [50, 50]);
  const el = spawnMonster(world, id, lv, [60, 60], { affixes: ax });
  return { world, plain, el };
}

test('Fast moves and swings faster; Extra Strong hits harder (against the same monster without them)', () => {
  const A = F.affixes;
  const f = pair('bristleback', ['fast']);
  assert.ok(Math.abs(f.el.speed / f.plain.speed - A.fast.move) < 0.01 && Math.abs(f.el.attackEvery / f.plain.attackEvery - A.fast.swing) < 0.01);
  const s = pair('bristleback', ['strong']);
  assert.ok(Math.abs((s.el.dmg[0] + s.el.dmg[1]) / (s.plain.dmg[0] + s.plain.dmg[1]) - A.strong.dmg) < 0.08);
});

test('Shielded: a ward worth its share soaks blows first, and comes back returnSeconds after the last blow', () => {
  const { world, el, plain } = pair('road_thug', ['shielded']);
  world.units.delete(plain.id);
  const u = addPlayer(world, hero(), { at: [60, 58.5] });
  assert.equal(el.barrier, Math.round(el.maxHp * F.affixes.shielded.share));
  const hp0 = el.hp;
  for (let i = 0; i < 400 && el.barrier > 0; i++) hit(world, u, el, { mult: 1, element: 'physical' }, { basic: true, powerRange: [40, 40] });
  assert.equal(el.barrier, 0, 'broken');
  assert.ok(hp0 - el.hp < el.maxHp * 0.25, 'health hardly touched while the ward held');
  el.aggroRange = 0; u.x = 300;                                       // (nobody fights it: it just stands)
  el.threat.set(u.id, 1);
  run(world, Math.ceil((F.affixes.shielded.returnSeconds - 1) / STEP));
  assert.equal(el.barrier, 0, 'not back before returnSeconds');
  run(world, Math.ceil(2 / STEP));
  assert.equal(el.barrier, el.wardMax, 'back after returnSeconds');
});

test('Vampiric heals from the damage it deals', () => {
  const { world, el, plain } = pair('road_thug', ['vampiric']);
  world.units.delete(plain.id);
  const u = addPlayer(world, hero(), { at: [60, 58.5] });
  u.hp = u.maxHp = 1e6;
  el.hp = Math.round(el.maxHp * 0.5); const hp0 = el.hp;
  const ev = run(world, 200);
  const dealt = ev.filter(e => e.t === 'hit' && e.from === el.id).reduce((s, e) => s + e.amount, 0);
  assert.ok(dealt > 0);
  assert.ok(Math.abs((el.hp - hp0) - Math.min(el.maxHp - hp0, dealt * F.affixes.vampiric.leech)) <= ev.filter(e => e.t === 'hit' && e.from === el.id).length + 1, `healed ${el.hp - hp0} of ${dealt}`);
});

test('Fire Enchanted: its ring burns a hero inside it every second, not one outside; it bursts where it dies, after a fill', () => {
  const A = F.affixes.fire;
  const { world, el, plain } = pair('road_thug', ['fire']);
  world.units.delete(plain.id);                                      // (only the elite here)
  el.dmg = [10, 10]; el.attackEvery = 999; el.swingAt = 1e9;         // (only the ring: no blows)
  const near = addPlayer(world, hero(rules, 'warrior', 5, 'near'), { at: [60 + A.aura.radius - 0.8, 60] });
  const far = addPlayer(world, hero(rules, 'warrior', 5, 'far'), { at: [60 + A.aura.radius + 3, 60] });
  near.hp = near.maxHp = far.hp = far.maxHp = 1e6;
  const ev = run(world, Math.round(5 / STEP), () => { el.x = 60; el.z = 60; near.x = 60 + A.aura.radius - 0.8; near.z = 60; far.x = 60 + A.aura.radius + 3; far.z = 60; return {}; });
  const burns = to => ev.filter(e => e.t === 'hit' && e.from === el.id && e.to === to && e.element === 'fire').length;
  assert.ok(burns(near.id) >= 3 && burns(near.id) <= 5, `near: ${burns(near.id)} burns in 5 s`);
  assert.equal(burns(far.id), 0, 'outside the ring: none');
  // the death burst
  const zoneEv = [];
  hit(world, near, el, { mult: 1, element: 'physical' }, { basic: true, powerRange: [1e7, 1e7] });
  assert.ok(!el.alive);
  const z = world.zones.find(q => q.kind === 'fire_burst');
  assert.ok(z, 'a fire pool where it fell');
  near.x = el.x + 1; near.z = el.z; far.x = el.x + A.death.radius + 2; far.z = el.z;
  const nearHp = near.hp, farHp = far.hp;
  zoneEv.push(...run(world, Math.round(A.death.delay / STEP) - 1));
  assert.equal(near.hp, nearHp, 'nothing before the fill ends');
  zoneEv.push(...run(world, 3));
  const at = to => zoneEv.filter(e => (e.t === 'hit' || e.t === 'miss') && (e.from === el.id || e.who === el.id) && e.to === to);
  assert.equal(at(near.id).length, 1, 'it lands once on the hero inside (a hit, or a lucky dodge)');
  assert.equal(at(far.id).length, 0, 'not on the one outside');
  assert.equal(far.hp, farHp);
  assert.ok(!world.zones.some(q => q.kind === 'fire_burst'), 'and is gone');
});

test('Teleporting: a hero far away sees it blink to them (once per its cooldown), then a moment before its blow', () => {
  const A = F.affixes.teleport;
  const world = createWorld(rules, { seed: 6 });
  const u = addPlayer(world, hero(), { at: [0, 0] });
  u.hp = u.maxHp = 1e6;
  const m = spawnMonster(world, 'road_thug', 5, [0, 14], { affixes: ['teleport'] }); m.aggroRange = 60;
  const ev = run(world, 4, () => { u.x = 0; u.z = 0; return {}; });
  const b = ev.find(e => e.t === 'blink' && e.who === m.id);
  assert.ok(b, 'it blinked');
  assert.ok(Math.hypot(m.x, m.z) < A.near + 0.6, `next to me (${Math.hypot(m.x, m.z)} m)`);
  assert.ok(m.swingAt >= world.t + A.recover - 0.2, 'no blow at once');
  // walk away again: no second blink before its cooldown
  m.x = 0; m.z = 14;
  const ev2 = run(world, Math.round((A.every - 1) / STEP), () => { u.x = 0; u.z = 0; m.z = Math.max(m.z, 12); return {}; });
  assert.equal(ev2.filter(e => e.t === 'blink').length, 0);
});

test('spacing: a skeleton archer backs away when you close in — but only for backSeconds, then it rests; a plain archer does not', () => {
  const S = F.spacing;
  for (const [id, backs] of [['skeleton_archer', true], ['bandit_crossbow', false]]) {
    const world = createWorld(rules, { seed: 6 });
    const u = addPlayer(world, hero(), { at: [0, 0] });
    u.hp = u.maxHp = 1e6;
    const m = spawnMonster(world, id, 5, [0, 3]); m.aggroRange = 60;
    const track = [];
    run(world, Math.round(8 / STEP), () => { u.x = m.x; u.z = m.z - 3; track.push(m.backing ? 1 : 0); return {}; });   // I follow it, 3 m behind
    const backed = track.reduce((a, b) => a + b, 0) * STEP;
    if (!backs) { assert.equal(backed, 0, `${id} never backs off`); continue; }
    let run1 = 0, longest = 0; for (const v of track) { run1 = v ? run1 + 1 : 0; longest = Math.max(longest, run1); }
    assert.ok(longest * STEP <= S.backSeconds + 0.06, `one back-off ${longest * STEP} s <= ${S.backSeconds}`);
    assert.ok(backed > 0.5, `${id} backed off (${backed} s)`);
    assert.ok(backed <= 2 * S.backSeconds + 0.1, `…within its budget over 8 s (${backed} s): no endless running`);
  }
});

test('interrupt: a caster takes castWindup to cast; a hit while it casts stops the spell (no bolt), then it cannot be stopped again for a while', () => {
  const I = F.interrupt;
  const world = createWorld(rules, { seed: 6 });
  const u = addPlayer(world, hero(), { at: [0, 0] });
  u.hp = u.maxHp = 1e6;
  const m = spawnMonster(world, 'goblin_shaman', 3, [0, 12]); m.aggroRange = 60; m.specials = null; m.hp = m.maxHp = 1e6;
  let up = null;
  for (let i = 0; i < 200 && !up; i++) for (const e of step(world, STEP, {})) if (e.t === 'windup' && e.who === m.id) up = e;
  assert.ok(up?.cast && Math.abs(up.seconds - I.castWindup) < 0.06, `a cast of ${up?.seconds} s`);
  hit(world, u, m, { mult: 0.01, element: 'physical' }, { basic: true, powerRange: [1, 1] });
  assert.equal(m.windup, null, 'the cast stopped');
  const after = run(world, Math.round((I.lockout - 0.2) / STEP));
  assert.ok(!after.some(e => e.t === 'projectile' && e.who === m.id), 'no bolt during the lockout');
  // its next cast, inside the grace: a hit no longer stops it
  let next = null;
  for (let i = 0; i < 200 && !next; i++) for (const e of step(world, STEP, {})) if (e.t === 'windup' && e.who === m.id) next = e;
  assert.ok(next && world.t < m.noInterruptUntil, 'cast again inside the grace');
  hit(world, u, m, { mult: 0.01, element: 'physical' }, { basic: true, powerRange: [1, 1] });
  assert.ok(m.windup, 'inside the grace: not interrupted');
  // a stagger / knockdown / sleep stops a cast too (after the grace)
  run(world, Math.round(I.graceSeconds / STEP) + 40);
  let third = null;
  for (let i = 0; i < 200 && !third; i++) for (const e of step(world, STEP, {})) if (e.t === 'windup' && e.who === m.id) third = e;
  assert.ok(third && m.windup, 'a third cast');
  applyAura(rules, m, 'stagger', { over: { seconds: 1 }, source: u.id });   // (a stun, a knockdown or a sleep: it cannot act)
  const ev = run(world, 2);
  assert.ok(ev.some(e => e.t === 'windupEnd' && e.who === m.id && e.cancelled), 'a stun cancels it');
  // a plain monster never casts long and is never interrupted
  assert.deepEqual(traitsOf(rules, 'road_thug'), []);
});

test('shield bearers: a weapon blow from the front is blocked (most of it, a "Blocked" hit); from behind or a fire spell, full', () => {
  const S = F.shield;
  const world = createWorld(rules, { seed: 6 });
  const m = spawnMonster(world, 'skeleton_warrior', 5, [0, 0]); m.hp = m.maxHp = 1e7; m.facing = 0;    // faces +z
  const u = addPlayer(world, hero(), { at: [0, 2] });
  const avg = (x, z, element = 'physical') => {
    u.x = x; u.z = z; let s = 0, blocked = 0;
    for (let i = 0; i < 60; i++) { const before = m.hp; const r = hit(world, u, m, { mult: 1, element }, { basic: true, powerRange: [100, 100] }); s += before - m.hp; blocked += r?.blocked || 0; m.facing = 0; }
    return { s: s / 60, blocked };
  };
  const front = avg(0, 2), back = avg(0, -2), side = avg(2, 0.2), fire = avg(0, 2, 'fire');
  assert.ok(Math.abs(front.s / back.s - S.takes) < 0.08, `front takes ${front.s / back.s} of a blow from behind`);
  assert.ok(front.blocked > 0 && back.blocked === 0);
  assert.ok(side.s > front.s * 1.8, 'from the side (past its front arc) it lands');
  assert.ok(fire.s > front.s * 1.8, 'a fire spell is not blocked');
  assert.equal(shieldTakes(rules, { ...m, statuses: { knockdown: {} } }, u), 1, 'knocked down: no block');
  // the event says so, for the flash and the clang
  const ev = []; u.x = 0; u.z = 2;
  world.events = []; hit(world, u, m, { mult: 1, element: 'physical' }, { basic: true, powerRange: [100, 100] });
  assert.ok(world.events.some(e => e.t === 'hit' && e.shield === 1 && e.blocked > 0), JSON.stringify(world.events));
  // and it turns only so fast: a hero who steps behind it gets a moment at its back
  const w2 = createWorld(rules, { seed: 6 });
  const sk = spawnMonster(w2, 'skeleton_warrior', 5, [0, 0]); sk.aggroRange = 60; sk.facing = 0;
  const h = addPlayer(w2, hero(), { at: [0, 2] }); h.hp = h.maxHp = 1e6;
  step(w2, STEP, {}); h.x = 0; h.z = -2;                               // a roll past it
  step(w2, STEP, { [h.id]: { aim: { dir: [0, 0, 1] } } });
  assert.equal(shieldTakes(rules, sk, h), 1, 'its back is open for a moment');
  run(w2, 40, () => { h.x = 0; h.z = -2; return {}; });
  assert.ok(shieldTakes(rules, sk, h) < 1, 'then it has turned to face me');
});
