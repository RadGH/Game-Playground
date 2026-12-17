// Wyrmroad round 2 rules (owner play-test 2026-11-21), brought to round 3's four buttons (Breaker, the dash and the
// block upgrades became Defend upgrades). Each test moves a knob or a level and checks the game changes (lessons rule
// 32), rather than pinning a tuning number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBrawl, step, spawnFoe, alive, STEP, startMove, deal, levelUp, kitMove, fireShot } from '../../js/sim/brawl.js';
import { squadsFor, squadSize } from '../../js/sim/squads.js';
import { starterGear } from '../../js/sim/items.js';
import { loadData, loadT } from '../../tools/botrun.mjs';

const data = loadData();
const T0 = loadT();
const T = (o = {}) => ({ ...T0, ...o });
const CLS = ['vanguard', 'arcanist', 'duelist', 'warden'];

/** A quiet test street: heroes, the screen locked at x = 10, no waves, no crates. */
function arena(cls = 'vanguard', o = {}) {
  const n = o.n || 1;
  const heroes = Array.from({ length: n }, (_, i) => ({ pid: i ? 'q' + i : 'p', cls: i ? CLS[i % 4] : cls, level: o.level || 1, gear: starterGear(data.items, i ? CLS[i % 4] : cls) }));
  const G = createBrawl({ data, T: T(o.T), chapter: o.chapter || 'millbrook', seed: o.seed || 3, heroes, ally: false });
  G.props = []; G.foes = []; G.phase = 'fight'; G.camX = 10; G.ch = { ...G.ch, sections: [{ at: 10, waves: [], crates: [] }, { at: 999, waves: [], crates: [] }] }; G.waveI = 0;
  const h = G.heroes[0]; h.x = 8; h.z = 0; h.dir = 1;
  return { G, h };
}
/** A foe that stands still and does nothing unless told to. */
function foe(G, type, x, z = 0) {
  const f = spawnFoe(G, type, x, z); f.state = 'idle'; f.ai.think = 99; f.ai.wait = 99;
  f.ai.cd = Object.fromEntries(f.def.moves.map(m => [m.id, 99])); f.def = { ...f.def, speed: 0 };
  return f;
}
const run = (G, secs, inp = {}) => { const out = []; for (let i = 0; i < Math.round(secs / STEP); i++) { step(G, typeof inp === 'function' ? inp(i) : inp); out.push(...G.events); } return out; };
const press = (k, extra = {}) => ({ p: { [k]: true, ...extra } });
const tough = f => { f.max = f.hp = 99999; return f; };

// ------------------------------------------------------------------------------------------------ 1. co-op scaling
test('co-op: each extra hero brings one more squad to every fight (R4), and enemies get tougher, by the tuning knobs', () => {
  const sec = data.chapters.chapters[1].sections[1];
  const solo = arena('vanguard').G, two = arena('vanguard', { n: 2 }).G, four = arena('vanguard', { n: 4 }).G;
  assert.equal(squadsFor(solo, sec).length, sec.squads.length, 'a lone hero meets the squads as written');
  assert.equal(squadsFor(two, sec).length, sec.squads.length + 1, 'two heroes: one more squad');
  assert.equal(squadsFor(four, sec).length, sec.squads.length + 3, 'four heroes: three more');
  for (const q of squadsFor(four, sec).filter(q => q.coop)) assert.ok(!q.officer || q.officer.title === 'Sergeant', 'an extra squad is led by a sergeant');
  // toughness: health and damage per extra hero; bosses use their own knob
  const a = foe(solo, 'thug', 12), b = foe(four, 'thug', 12);
  assert.ok(b.max > a.max * 1.5 && b.power > a.power, `thug ${a.max}/${a.power.toFixed(1)} → ${b.max}/${b.power.toFixed(1)}`);
  const ga = foe(solo, 'grell', 12), gb = foe(four, 'grell', 12);
  assert.ok(Math.abs(gb.max / ga.max - (1 + 3 * T0.coopBossHealth)) < 0.02, 'boss health follows coopBossHealth');
  const hp2 = foe(arena('vanguard', { T: { foeHealth: 2 } }).G, 'thug', 12).max;
  assert.ok(Math.abs(hp2 / a.max - 2 / T0.foeHealth) < 0.05, 'foeHealth scales every enemy');
  // in play: four heroes see more foes on the street at once than one, never past maxFoes
  const most = n => {
    const G = createBrawl({ data, T: T0, chapter: 'saltmere', seed: 2, heroes: CLS.slice(0, n).map((c, i) => ({ pid: 'p' + i, cls: c, level: 5, gear: starterGear(data.items, c), ctrl: 'bot' })) });
    let m = 0; for (let i = 0; i < 60 * 90 && !G.over; i++) { step(G, {}); m = Math.max(m, G.foes.filter(f => f.team === 1 && f.state !== 'dead' && f.state !== 'gone').length); }
    return m;
  };
  const m1 = most(1), m4 = most(4);
  assert.ok(m4 > m1 && m4 <= T0.maxFoes, `most at once: alone ${m1}, four heroes ${m4} (max ${T0.maxFoes})`);
  assert.ok(squadSize(sec.squads[0]) >= 5, 'a squad is a crowd');
});

// ------------------------------------------------------------------------------------------------ 2. regen between fights
test('gear health regen works between fights only, at regenOutside times its rate', () => {
  const { G, h } = arena('warden');
  tough(foe(G, 'thug', 15));   // keeps the fight going
  h.stats = { ...h.stats, regen: 2 }; h.hp = 50;
  run(G, 1); assert.equal(Math.round(h.hp), 50, 'no regen during a fight');
  G.foes = []; G.phase = 'walk'; G.camX = 10; G.ch.sections = [{ at: 999, waves: [], crates: [] }]; G.secI = 0;
  run(G, 1); assert.ok(Math.abs(h.hp - (50 + 2 * T0.regenOutside)) < 0.5, `walking: ${h.hp}`);
  const z = arena('warden', { T: { regenOutside: 0 } }); z.h.stats = { ...z.h.stats, regen: 2 }; z.h.hp = 50; z.G.phase = 'walk'; z.G.ch.sections = [{ at: 999, waves: [], crates: [] }];
  run(z.G, 1); assert.equal(Math.round(z.h.hp), 50, 'regenOutside 0 turns it off');
});

// ------------------------------------------------------------------------------------------------ 3. Defend upgrades (round 3: Breaker is gone)
test('Defend upgrades come by level and only with the Defend they belong to', () => {
  for (const [cls, C] of Object.entries(data.classes.classes)) {
    const ups = C.kit?.defend || [];
    assert.ok(ups.filter(k => !k.needs).length >= 2, `${cls}: Defend upgrades by level`);
    for (const k of ups) {
      const { G, h } = arena(cls, { level: k.level - 1 }); assert.notEqual(kitMove(G, h, k.kind)?.id, k.id, `${k.id} not before level ${k.level}`);
      const hi = arena(cls, { level: k.level });
      if (k.needs) assert.equal(kitMove(hi.G, hi.h, k.kind), null, `${k.id} needs a ${k.needs} in the off hand`);
      else assert.equal(kitMove(hi.G, hi.h, k.kind)?.id, k.id, `${k.id} at level ${k.level}`);
    }
  }
  // a Warden without a shield dodges, so its shield moves are off
  const w = arena('warden', { level: 13 }); delete w.h.gear.offhand; assert.equal(kitMove(w.G, w.h, 'rush'), null);
});

// ------------------------------------------------------------------------------------------------ 4. bug #112
test('#112: a hero who fell from a blow in the air and came back can be hit again', () => {
  const { G, h } = arena('vanguard');
  const f = tough(foe(G, 'thug', 9.2)); f.dir = -1;
  h.hp = 1; deal(G, f, h, { dmg: 5, up: 5, kb: 4, down: true }, {});   // launched and dying in the air
  run(G, T0.downTime + 1.5);
  assert.ok(alive(h), 'came back'); assert.equal(h.lives, T0.lives - 1);
  run(G, T0.respawnGrace + 0.2);
  h.hp = 1; const ev = []; deal(G, f, h, { dmg: 0.5 }, {}); ev.push(...G.events);
  assert.ok(G.events.some(e => e.type === 'hit' && e.id === h.id), 'the blow landed');
  // the owner's way in: down to a sliver of health, then a knock-down blow, revived by a partner, then hit again
  const two = arena('vanguard', { n: 2 }); const [a, b] = two.G.heroes; b.x = a.x + 0.5; b.z = a.z;
  const g = tough(foe(two.G, 'thug', 9.2)); g.dir = -1;
  a.hp = 1;
  deal(two.G, g, a, { dmg: 9, up: 5, kb: 4, down: true }, {});
  run(two.G, 1); assert.equal(a.state, 'out');
  b.x = a.x + 0.6; b.z = a.z;   // the partner walks over
  run(two.G, T0.reviveTime + 0.3);
  assert.ok(alive(a)); run(two.G, T0.respawnGrace + 0.2);
  const hp = a.hp; deal(two.G, g, a, { dmg: 0.5 }, {});
  assert.ok(a.hp < hp, `revived hero takes damage (${hp} → ${a.hp})`);
});

// ------------------------------------------------------------------------------------------------ 5. knockdown kinds
test('knockdown kinds: a resist meter soaks knockdowns then breaks; Heavy counts double; it refills', () => {
  const { G, h } = arena('vanguard');
  const g = tough(foe(G, 'golem', 9.5)); const R = g.def.down.resist;
  for (let k = 1; k < R; k++) { deal(G, h, g, { dmg: 0.01, down: true, kb: 4 }, { pw: 1 }); assert.notEqual(g.state, 'air', `knockdown ${k} soaked`); assert.ok(G.events.some(e => e.type === 'stagger' && e.what === 'resist')); }
  deal(G, h, g, { dmg: 0.01, down: true, kb: 4 }, { pw: 1 });
  assert.equal(g.state, 'air', 'meter broken: it falls'); assert.ok(G.events.some(e => e.type === 'stagger' && e.what === 'break'));
  run(G, g.def.down.refill + 2);
  assert.equal(g.downMeter, R, 'the meter fills back up');
  const g2 = tough(foe(G, 'golem', 11.5)); g2.downMeter = 2;
  deal(G, h, g2, { dmg: 0.01, down: true, guardBreak: true }, { pw: 1 });
  assert.equal(g2.state, 'air', 'a Heavy takes two off the meter');
  // the knob: resist 1 = the first knockdown floors it
  const g3 = tough(foe(G, 'golem', 7)); g3.def = { ...g3.def, down: { ...g3.def.down, resist: 1 } }; g3.downMeter = 1;
  deal(G, h, g3, { dmg: 0.01, down: true }, { pw: 1 }); assert.equal(g3.state, 'air');
  // stand: without a broken meter it stays on its feet and is pushed back
  const g4 = tough(foe(G, 'golem', 12.5)), x0 = g4.x; deal(G, h, g4, { dmg: 0.01, down: true, kb: 6 }, { pw: 1 }); run(G, 0.3);
  assert.ok(g4.state !== 'down' && g4.x > x0 + 0.3, 'knocked back, still standing');
});

test('knockdown kinds: quick get-up, guard + counter on get-up, and a boss knockdown limit', () => {
  const floorTime = type => { const { G, h } = arena('vanguard'); const f = tough(foe(G, type, 9.3)); deal(G, h, f, { dmg: 0.01, down: true, kb: 2, up: 2 }, { pw: 1 }); let t = 0; for (let i = 0; i < 600 && f.state !== 'idle'; i++) { step(G, {}); if (f.state === 'down') t += STEP; } return t; };
  assert.ok(floorTime('knifer') < floorTime('thug') * 0.7, `knifer ${floorTime('knifer')} vs thug ${floorTime('thug')}`);
  // guard: raises its guard on standing up, then swings its counter (with a wind-up)
  {
    const { G, h } = arena('vanguard');
    const f = tough(foe(G, 'guard', 9.4)); f.dir = 1;   // floored from behind (a Heavy into its raised shield only breaks the guard)
    deal(G, h, f, { dmg: 0.01, down: true, kb: 1, up: 2, guardBreak: true }, { pw: 1 });
    let ev = []; for (let i = 0; i < 400 && f.state !== 'idle'; i++) { step(G, {}); ev.push(...G.events); }
    assert.ok(ev.some(e => e.type === 'stagger' && e.what === 'guard' && e.id === f.id));
    f.x = 9.4; f.dir = -1; h.x = 8; h.dir = 1; f.invT = 0;
    deal(G, h, f, { dmg: 1, kb: 1 }, { pw: 5 });
    assert.ok(G.events.some(e => e.type === 'shieldblock' && e.guard), 'guard raised: frontal blows bounce');
    ev = run(G, f.def.down.guard + 0.3);
    const c = ev.find(e => e.type === 'move' && e.id === f.id && e.mv === f.def.down.counter);
    assert.ok(c && c.wind >= 0.3, 'then the counter, with a visible wind-up');
  }
  // boss: at most `limit` knockdowns in `window` seconds
  const bossDowns = limit => {
    const { G, h } = arena('vanguard');
    const b = tough(foe(G, 'grell', 9.5)); if (limit) b.def = { ...b.def, down: { ...b.def.down, limit } };
    b.downMeter = 0; b.meterT = 99;
    let downs = 0;
    for (let k = 0; k < 4; k++) {
      for (let i = 0; i < 600 && !(b.state === 'idle' && b.invT <= 0 && b.guardT <= 0); i++) { step(G, {}); if (b.state === 'move') { b.state = 'idle'; b.mv = null; } }
      deal(G, h, b, { dmg: 0.01, down: true, up: 2, kb: 2 }, { pw: 1 });
      if (b.state === 'air') downs++;
      b.meterT = 99;
    }
    return { downs, ev: G.events };
  };
  const def = data.enemies.bosses.grell.down;
  assert.equal(bossDowns().downs, def.limit, `limit ${def.limit} in ${def.window} s`);
  assert.equal(bossDowns(3).downs, 3, 'the knob: limit 3 lets a third through');
  // every boss has a limit, and every counter / guard names a real move
  for (const [id, B] of Object.entries(data.enemies.bosses)) if (!B.backEdge) assert.ok(B.down?.limit > 0, `${id} has a knockdown limit`);   // a back-edge body is never knocked down at all
  for (const [id, F] of Object.entries({ ...data.enemies.foes, ...data.enemies.bosses })) if (F.down?.counter) assert.ok(F.moves.some(m => m.id === F.down.counter), `${id} counter`);
});

// ------------------------------------------------------------------------------------------------ 6. Iron Gale + stronger spells
test('Iron Gale (a trinket spell from the gear round) spins while the button is held, lets you drift, then charges', () => {
  const spin = (held, mx = 0) => {
    const { G, h } = arena('vanguard', { level: 4 });
    h.spell = 'iron_gale';
    const ring = [tough(foe(G, 'thug', 9.5)), tough(foe(G, 'thug', 6.8)), tough(foe(G, 'knifer', 8, 1))];
    const x0 = h.x;
    const ev = run(G, 3, i => ({ p: { spell: i === 0, spellHeld: held && i < 150, mx } }));
    const hits = ev.filter(e => e.type === 'hit' && ring.some(f => f.id === e.id)).length;
    return { hits, h, chan: ev.filter(e => e.type === 'channel'), x: h.x - x0 };
  };
  const held = spin(true), tap = spin(false), walk = spin(true, 1);
  assert.ok(held.hits > tap.hits * 2, `held ${held.hits} hits vs tapped ${tap.hits}`);
  assert.ok(held.h.charge > 0 && held.h.chargeMax === data.classes.spells.iron_gale.charge, 'then the spell charges again');
  assert.ok(held.chan.some(e => e.on) && held.chan.some(e => !e.on), 'channel on/off events');
  assert.ok(walk.x > 1 && walk.x < T0.walkSpeed * 2.5 * 0.8, `drifts slowly while spinning (${walk.x.toFixed(2)} m)`);
  assert.equal(data.classes.renamed.war_shout, 'iron_gale');
});

test('spells have follow-ups: Ground Slam (level 8) and Smite send a second ring, Shadow Step (13) leaves cuts, Hundred Cuts ends in a burst', () => {
  const cast = (cls, id, lv = 8) => {
    const { G, h } = arena(cls, { level: lv });
    h.spell = id;
    const fs = [tough(foe(G, 'thug', 9.6)), tough(foe(G, 'thug', 10.6, 0.3)), tough(foe(G, 'knifer', 7, 0))];
    const ev = run(G, 2.5, i => (i === 0 ? press('spell') : {}));
    return { ev, fs };
  };
  for (const id of ['ground_slam', 'smite']) {
    const cls = id === 'smite' ? 'warden' : 'vanguard';
    const { ev } = cast(cls, id);
    assert.ok(ev.filter(e => e.type === 'zoneHit').length >= 2, `${id}: two rings`);
  }
  assert.equal(cast('vanguard', 'ground_slam', 1).ev.filter(e => e.type === 'zoneHit').length, 1, 'Ground Slam at level 1: one ring');
  const step = cast('duelist', 'shadow_step', 13);
  assert.ok(step.ev.some(e => e.type === 'zoneHit'), 'Shadow Step: the cuts open behind you');
  const cuts = cast('duelist', 'hundred_cuts');
  assert.ok(cuts.ev.some(e => e.type === 'zoneHit'), 'Hundred Cuts: the closing burst');
  // every damaging spell (the four class spells and the trinket ones) lands on a crowd
  for (const [id, S] of Object.entries(data.classes.spells)) {
    if (S.heal && !S.aoe) continue; if (S.buff && !S.aoe) continue;
    const { ev, fs } = cast('arcanist', id, 17);
    assert.ok(ev.some(e => e.type === 'hit' && fs.some(f => f.id === e.id)), `${id} hits`);
  }
});

// ------------------------------------------------------------------------------------------------ 7. Defend upgrades
/** A thug's blow aimed at the hero, and a roll that starts `early` steps before it lands. */
function dodgeIt(cls, lv, early = 3) {
  const { G, h } = arena(cls, { level: lv });
  const f = tough(foe(G, 'thug', 9.2)); f.dir = -1;
  const mv = f.def.moves[0]; startMove(G, f, mv, 'foe');
  const land = Math.round(mv.t[0] * G.T.foeWindup / STEP);
  const ev = run(G, 0.8, i => ({ p: i === land - early ? { defend: true } : {} }));
  return { G, h, f, ev };
}
test('Duelist Riposte: the counter after a perfect dodge hits harder — not before the level', () => {
  const counter = lv => {
    const { G, h, f, ev } = dodgeIt('duelist', lv);
    assert.ok(ev.some(e => e.type === 'perfect' && e.dodge), `level ${lv}: a perfect dodge`);
    h.x = f.x - 1.2; h.dir = 1; f.state = 'idle'; f.invT = 0; f.guardT = 0;
    const hp0 = f.hp; run(G, 0.5, i => (i === 0 ? press('attack') : {}));
    return hp0 - f.hp;
  };
  const K = data.classes.classes.duelist.kit.defend.find(k => k.kind === 'riposte');
  const lo = counter(K.level - 1), hi = counter(K.level);
  assert.ok(hi > lo * 1.2, `Riposte counter ${hi} vs plain ${lo}`);
});

test('dodge upgrades: Rift Step blinks through enemies, Shoulder Roll shoves the ones it passes, Slipstream is safe longer', () => {
  // Arcanist: a 3.2 m roll before Rift Step, a blink of the step's distance after
  const rift = lv => { const { G, h } = arena('arcanist', { level: lv }); tough(foe(G, 'thug', 9.3)); const x0 = h.x; const ev = run(G, 0.5, i => (i === 0 ? press('defend') : {})); return { dx: h.x - x0, ev }; };
  const RS = data.classes.classes.arcanist.kit.defend.find(k => k.kind === 'blink');
  const r0 = rift(RS.level - 1), r1 = rift(RS.level);
  assert.ok(!r0.ev.some(e => e.type === 'kit') && Math.abs(r0.dx - T0.rollDist) < 0.5, `rolled ${r0.dx.toFixed(2)} m`);
  assert.ok(r1.ev.some(e => e.type === 'kit' && e.kind === 'teleport') && Math.abs(r1.dx - RS.dist) < 0.3, `blinked ${r1.dx.toFixed(2)} m`);
  // Vanguard: the roll shoves (pushes and staggers, never floors) whoever it passes
  const shove = lv => { const { G } = arena('vanguard', { level: lv }); const f = tough(foe(G, 'thug', 9.2)); const ev = run(G, 0.6, i => (i === 0 ? press('defend') : {})); return { hit: ev.some(e => e.type === 'hit' && e.id === f.id), down: ev.some(e => e.type === 'land' && e.id === f.id && e.hard) }; };
  const SR = data.classes.classes.vanguard.kit.defend.find(k => k.kind === 'shove');
  assert.ok(!shove(SR.level - 1).hit); const s1 = shove(SR.level); assert.ok(s1.hit && !s1.down);
  // Duelist: Slipstream's longer safe time
  const safe = lv => { const { G, h } = arena('duelist', { level: lv }); run(G, STEP, press('defend')); return h.invT; };
  const SL = data.classes.classes.duelist.kit.defend.find(k => k.kind === 'slip');
  assert.ok(safe(SL.level) > safe(SL.level - 1) + 0.08);
});

test('shield upgrades: Shield Rush (Heavy while blocking) runs through and knocks back, Shield Wall covers a partner behind', () => {
  const rush = lv => { const { G } = arena('warden', { level: lv }); const f = tough(foe(G, 'thug', 9.6)); const ev = run(G, 0.8, i => ({ p: { defend: true, heavy: i === 6 } })); return { hit: ev.some(e => e.type === 'hit' && e.id === f.id), down: ev.some(e => e.type === 'land' && e.id === f.id && e.hard) }; };
  const SR = data.classes.classes.warden.kit.defend.find(k => k.kind === 'rush');
  assert.ok(!rush(SR.level - 1).hit); const r = rush(SR.level); assert.ok(r.hit && !r.down, 'knocks back, not down');
  const wall = lv => {
    const { G } = arena('warden', { level: lv, n: 2 });
    const [w, p] = G.heroes; w.x = 8; w.dir = 1; p.x = 7.2; p.z = 0; p.dir = 1;
    const f = tough(foe(G, 'thug', 9.3)); f.dir = -1;
    run(G, 0.1, { p: { defend: true } });
    deal(G, f, p, { dmg: 1 }, {}); return G.events.some(e => e.type === 'block' && e.id === p.id && e.wall === w.id);
  };
  const SW = data.classes.classes.warden.kit.defend.find(k => k.kind === 'wall');
  assert.ok(!wall(SW.level - 1) && wall(SW.level));
  // Brace (Vanguard): after a roll a blow can't knock you down for a moment
  const brace = lv => { const { G, h } = arena('vanguard', { level: lv }); const f = tough(foe(G, 'thug', 12)); run(G, 0.5, i => (i === 0 ? press('defend') : {})); deal(G, f, h, { dmg: 0.5, down: true, up: 3, kb: 4 }, {}); return h.state; };
  const BR = data.classes.classes.vanguard.kit.defend.find(k => k.kind === 'brace');
  assert.equal(brace(BR.level - 1), 'air'); assert.notEqual(brace(BR.level), 'air');
});

test('level-up names the Defend upgrade it brings', () => {
  for (const [cls, C] of Object.entries(data.classes.classes)) {
    const K = C.kit.defend.filter(k => !k.needs).sort((a, b) => a.level - b.level)[0];
    const { G, h } = arena(cls, { level: K.level - 1 });
    levelUp(G, h, K.level);
    const e = G.events.find(x => x.type === 'levelUp');
    assert.ok(e.learnedMove?.includes(K.name), `${cls}: ${e.learnedMove}`);
  }
});

// ------------------------------------------------------------------------------------------------ 8. the hook
test('a reach grab is a thrown hook: it drags you in over time, and a dodge roll or a block beats it', () => {
  const hook = (inp = () => ({})) => {
    const { G, h } = arena('duelist', { level: 1 });
    const g = foe(G, 'grell', 13.2, 0); g.dir = -1;
    const mv = g.def.moves.find(m => m.id === 'hook');
    startMove(G, g, mv, 'foe', { name: 'hook' });
    const xs = []; const ev = run(G, 2.2, i => { xs.push(h.x); return { p: inp(i) }; });
    return { ev, h, g, xs };
  };
  const hit = hook();
  assert.ok(hit.ev.some(e => e.type === 'shot' && e.look === 'hook'), 'a visible hook flies');
  const he = hit.ev.find(e => e.type === 'hook');
  assert.ok(he?.hit, 'it caught the hero');
  assert.ok(Math.abs(hit.h.x - (hit.g.x - 1.1)) < 0.4, `pulled to the thrower (${hit.h.x.toFixed(2)} vs ${hit.g.x.toFixed(2)})`);
  const moving = hit.xs.filter((x, i) => i && x - hit.xs[i - 1] > 0.01).length;
  assert.ok(moving >= 8, `dragged over ${moving} steps, not teleported`);
  const wind = Math.round(0.8 * T0.foeWindup / STEP);
  const roll = hook(i => ({ defend: i === wind + 12, mx: i === wind + 12 ? 1 : 0 }));
  assert.ok(!roll.ev.some(e => e.type === 'hook' && e.hit), 'rolled through it');
  const block = (() => {
    const { G, h } = arena('warden', { level: 1 });
    const g = foe(G, 'grell', 13.2, 0); g.dir = -1;
    startMove(G, g, g.def.moves.find(m => m.id === 'hook'), 'foe', { name: 'hook' });
    return { ev: run(G, 2.2, { p: { defend: true } }), h };
  })();
  assert.ok(block.ev.some(e => e.type === 'hook' && !e.hit) && block.h.x < 8.6, 'blocked it');
  // data: no enemy pulls without a hook to see, and grabs without a hook are melee range
  for (const [id, F] of Object.entries({ ...data.enemies.foes, ...data.enemies.bosses })) for (const m of F.moves) {
    assert.ok(!m.pull, `${id} ${m.id}: a pull must be a thrown hook (shot.pull)`);
    if (m.grab) assert.ok((m.reach || 0) <= 1.5, `${id} ${m.id}: a reach grab must be a hook`);
  }
});

// ------------------------------------------------------------------------------------------------ 9. turning mid-combo
test('#109: holding the other way turns the hero between combo hits and during a wind-up', () => {
  const { G, h } = arena('vanguard');
  const right = tough(foe(G, 'thug', 9.6)), left = tough(foe(G, 'thug', 6.4));
  const ev = run(G, 1.6, i => ({ p: { attack: i % 14 === 0 && i < 60, mx: i >= 17 ? -1 : 0 } }));
  assert.equal(h.dir, -1, 'facing the held direction');
  assert.ok(ev.some(e => e.type === 'hit' && e.id === left.id), 'and the next blows land on the left');
  assert.ok(ev.some(e => e.type === 'hit' && e.id === right.id), 'the first one went right');
  // a heavy turned during its wind-up hits behind
  const b = arena('warden'); const l2 = tough(foe(b.G, 'thug', 6.6));
  const ev2 = run(b.G, 1.0, i => ({ p: { heavy: i === 0, mx: i >= 2 && i < 10 ? -1 : 0 } }));
  assert.ok(ev2.some(e => e.type === 'hit' && e.id === l2.id));
});

// ------------------------------------------------------------------------------------------------ 10. fair warnings
test('every enemy attack winds up visibly (rule 39)', () => {
  for (const [id, F] of Object.entries({ ...data.enemies.foes, ...data.enemies.bosses })) for (const m of F.moves) {
    assert.ok(m.t[0] * T0.foeWindup >= 0.3, `${id} ${m.id}: wind-up ${m.t[0]} s`);
    if (m.aoe?.delay || m.rain) assert.ok((m.aoe?.delay || m.rain.delay) >= 0.8, `${id} ${m.id}: warning circle time`);
  }
});

// ------------------------------------------------------------------------------------------------ #122 no knock-down chains
test('a hero who just got up is staggered, not floored again, for the knock-down guard (Wyrmroad #122)', () => {
  const floorAgain = guard => {
    const { G, h } = arena('vanguard', { T: { downGuard: guard } });
    const d = tough(foe(G, 'hound', 9.2)); d.dir = -1;
    deal(G, d, h, { dmg: 0.01, down: true, kb: 4, up: 2.5 }, {});
    run(G, 4); assert.ok(h.state !== 'down' && h.state !== 'air', 'back on their feet');
    h.invT = 0; h.hp = h.max;   // get-up safety over; the guard window is the only thing left
    run(G, 0.05);
    deal(G, d, h, { dmg: 0.01, down: true, kb: 4, up: 2.5 }, {});
    return h.state;
  };
  // stood up ~2.9 s ago: inside a 5 s guard the pounce only staggers; with no guard it floors them again
  assert.equal(floorAgain(5), 'hurt');
  assert.equal(floorAgain(0), 'air');
});
