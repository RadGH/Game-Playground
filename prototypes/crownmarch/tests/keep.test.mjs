// Crownmarch R8 — the Black Keep in full: the whole garrison (the reference's 127 + 118 on our crag and the Burnt Fields),
// respawn, the waves per the reference's formula at all eight difficulties (the numbers), the vote (the average rounded
// down; nobody voting = Peaceful at 100 % XP), the foes' powers and the spell rules (Spell Shield, Hard Skin, Spell Ward,
// the empire's quarter), the Iron Regent's fight (advisers, phases, the Judgement), who did what at the end, saving (+ the
// R7 fixture: its 30-guard Keep becomes the whole garrison), protocol 5.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeSim, data, march, STEP } from './setup.mjs';
import { createSim } from '../js/sim/sim.js';
import { creepLevel } from '../js/sim/foes.js';
import { layKeep, pointIn } from '../js/sim/keep.js';
import { SAVE_FORMAT } from '../js/sim/save.js';
import { SIDE } from '../js/sim/combat.js';

const R = data.rules, KD = data.keep;
const put = (u, x, z) => { u.x = u.px = x; u.z = u.pz = z; u.slot = { x, z }; u.state = 'idle'; u.order = 0; };

test('the garrison: the reference\'s 127 (the Iron Regent + 126) and 118 Rebels, each kind as many as the map has, every spot walkable on the crag or in the Burnt Fields', () => {
  assert.equal(KD.counts.keep, 127); assert.equal(KD.counts.rebels, 118);
  const want = { crown_guard: 31, keep_guard: 39, keep_catapult: 21, court_mage: 10, rebel_guardian: 20, rebel_mage: 3, warmaster: 1, high_adviser: 1 };
  const got = {}; for (const s of KD.spots) if (s.s === 'keep') got[s.k] = (got[s.k] || 0) + 1;
  assert.deepEqual(got, want);
  const M = march(), K = M.places.keep, L = layKeep(M, KD, R);
  assert.equal(L.spots.length, 244);
  for (const s of L.spots) {
    const c = M.grid.cellAt(s.at[0], s.at[1]);
    assert.ok(c >= 0 && M.grid.walkable(c), `${s.kind} on walkable ground`);
    const d = Math.hypot(s.at[0] - K.at[0], s.at[1] - K.at[1]);
    assert.ok(d < K.plateau + 4 || pointIn(s.at[0], s.at[1], M.places.burnt.poly), `${s.kind} in the Keep's land (${Math.round(d)} m)`);
    if (s.side === 'rebels') assert.ok(d > K.gorge.outer, 'the Rebels stand round his land, not on the crag');
  }
  // the castle's own (96 in the reference) stand on the crag inside the curtain; the rest beyond the gorge
  const inside = L.spots.filter(s => s.side === 'keep' && Math.hypot(s.at[0] - K.at[0], s.at[1] - K.at[1]) < K.curtain.r + 2).length;
  assert.ok(inside >= 90 && inside <= 100, `${inside} inside the curtain`);
  // no two on one point
  for (let i = 0; i < L.spots.length; i++) for (let j = i + 1; j < L.spots.length; j++) assert.ok(Math.hypot(L.spots[i].at[0] - L.spots[j].at[0], L.spots[i].at[1] - L.spots[j].at[1]) > 0.5);
});

test('in the sim: all 244 raised (the Keep\'s seat and the Rebels\'), each back at its own spot 600 s after it dies; the boss stands before his keep', () => {
  const { S, run } = makeSim({ T: { waves: 0, lairs: 0 } });
  run(0.2);
  const K = S.foes.keep;
  assert.equal(K.spots.length, 244);
  const alive = K.spots.map(s => S.unit(s.unit)).filter(u => u && !u.dead);
  assert.equal(alive.length, 244);
  assert.equal(alive.filter(u => u.seat === SIDE.KEEP).length, 126); assert.equal(alive.filter(u => u.seat === SIDE.REBELS).length, 118);
  const boss = S.unit(K.boss);
  assert.equal(boss.kind, 'iron_regent'); assert.equal(boss.maxHp, 400000); assert.equal(boss.armour, 1000); assert.equal(boss.evade, 0.3); assert.equal(boss.spellCut, 0.5);
  assert.deepEqual(boss.barrage, { extra: 3, reach: 66.7 });
  // a Keep guard and a Rebel die: back after 600 s at their spots
  const s0 = K.spots.find(s => s.side === 'keep'), s1 = K.spots.find(s => s.side === 'rebels');
  for (const s of [s0, s1]) S.combat.die(S.unit(s.unit), { seat: 0 }, 'killed');
  run(599.5);
  assert.equal(s0.unit, null); assert.equal(s1.unit, null);
  run(1);
  for (const s of [s0, s1]) { const u = S.unit(s.unit); assert.ok(u && !u.dead && u.kind === s.kind, 'back'); assert.ok(Math.hypot(u.x - s.at[0], u.z - s.at[1]) < 3, 'at its spot'); }
});

test('waves at all eight difficulties: two armies of ⌊kd/10⌋ + ⌊kd/20⌋ + ⌊kd/30⌋ and a captain, the first 120 − 10·P s after the grace, then every 100 − 9·P s; the great army; Peaceful sends none', () => {
  const table = [];
  for (let lv = 0; lv < 8; lv++) {
    const { S, run } = makeSim({ T: { waves: 1, lairs: 0, grace: 0, difficulty: lv } });
    const D = R.difficulty.levels[lv];
    S.foes.strength = 6;
    const waves = [];
    for (let s = 0; s < 330 / STEP; s++) { S.step(); for (const e of S.drain()) if (e.t === 'wave' && e.army) waves.push({ ...e, at: S.time }); }
    const n0 = Math.floor(D.kd / 10), n3 = Math.floor(D.kd / 20), n6 = Math.floor(D.kd / 30);
    const bands = waves.filter(w => w.army !== 'big'), big = waves.filter(w => w.army === 'big');
    if (D.kd === 0) { assert.equal(waves.length, 0, `${D.name}: no war bands`); table.push([D.name, 0]); continue; }
    // the first check at 0 + 120 − 10 = 110 s: both armies
    assert.equal(bands.length >= 2, true, D.name);
    assert.ok(Math.abs(bands[0].at - 110) < 0.1, `${D.name}: first at ${bands[0].at}`);
    for (const w of bands.slice(0, 2)) {
      assert.equal(w.n, n0 + n3 + n6 + 1, `${D.name}: ${n0}+${n3}+${n6} and a captain`);
      // the members' levels: the Strength, +½, ×2 (each to the next level its table has)
      const mem = S.units.filter(u => u.wave === w.army && !u.captain);
      const lv0 = creepLevel(6, 0), lv3 = creepLevel(6, 3), lv6 = creepLevel(6, 6);
      assert.deepEqual([lv0, lv3, lv6], [6, 9, 12]);
      assert.ok(mem.every(u => u.level >= lv0), D.name);
    }
    // the captains at the Strength (the reference's attribute formulas)
    const cap = S.units.find(u => u.wave === 'army1' && u.captain);
    assert.equal(cap.level, 6); assert.equal(cap.maxHp, 25 + 10 * (6 * 3 * 12)); assert.equal(cap.armour, 100 + 0.5 * 72);
    assert.equal(cap.kind, 'rebel_captain'); assert.deepEqual(cap.powers, ['cripple', 'gravebolt', 'lifesteal']);
    assert.equal(S.units.find(u => u.wave === 'army2' && u.captain).kind, 'grave_lord');
    // the great army at 300 s: 2 + 2 + 2 Rebels + the Dark Sage and the Hourkeeper (the same at every level)
    assert.equal(big.length, 1, D.name); assert.equal(big[0].n, 8); assert.ok(Math.abs(big[0].at - 300) < 0.1);
    table.push([D.name, n0 + n3 + n6, bands[0].at, big[0].n]);
  }
  assert.deepEqual(table.map(r => r[1]), [0, 1, 1, 3, 3, 5, 5, 7]);
});

test('the Regent\'s Strength grows every 500 − 3·td s, from the vote\'s level', () => {
  for (const [lv, period] of [[0, 500], [1, 491], [2, 482], [3, 470], [4, 452], [5, 425], [6, 395], [7, 350]]) {
    const { S } = makeSim({ T: { waves: 0, lairs: 0, difficulty: lv } });
    S.step();
    assert.equal(Math.round(S.foes.record().nextRise), 70 + period, `level ${lv}`);
  }
});

test('the vote: each player once, the average rounded down; not voting is not counted; nobody voting = Peaceful at 100 % XP; it closes at 60 s; the host may change it later', () => {
  const { S, run } = makeSim({ T: { waves: 0, lairs: 0, difficulty: 3 } });
  S.addSeat({ empire: false, hero: true }); S.addSeat({ empire: false, hero: true });
  S.step();
  assert.equal(S.foes.level, 3);
  assert.ok(S.vote(1, 1).ok); assert.equal(S.foes.level, 2, '(3 + 1) / 2');
  assert.ok(S.vote(2, 0).ok); assert.equal(S.foes.level, 1, '(3 + 1 + 0) / 3 = 1.33 → 1');
  assert.ok(S.vote(2, null).ok); assert.equal(S.foes.level, 2, 'no vote: not counted');
  assert.equal(S.combat.diff().xp, 70);
  assert.match(S.vote(1, 9).reason, /No such/);
  run(61);
  assert.equal(S.foes.voteOpen, false);
  assert.match(S.vote(1, 7).reason, /over/);
  S.foes.setDifficulty(6); assert.equal(S.foes.level, 6); assert.equal(S.combat.diff().name, 'Savage');
  // nobody voting: Peaceful, kill XP 100 %
  const B = makeSim({ T: { waves: 0, lairs: 0, difficulty: 4 } });
  B.S.step(); B.S.vote(0, null);
  B.run(61);
  assert.equal(B.S.foes.level, 0); assert.equal(B.S.combat.diff().xp, 100); assert.ok(B.S.foes.noVote);
});

test('spell rules: the Iron Regent takes half of a spell; an empire\'s people a quarter; a Spell Shield blocks the first spell (40 s); Hard Skin caps a blow at 5', () => {
  const { S, run, seat } = makeSim({ hero: true, heroClass: 'wizard', T: { waves: 0, lairs: 0, grace: 0 } });
  run(0.2);
  const h = S.heroes.of(seat);
  const boss = S.unit(S.foes.keep.boss);
  const spell = (t, n) => { const hp0 = t.hp; S.combat.hit(h, t, false, { dmg: n, atk: 'dread', bonus: 0, crit: 1, by: h.id, seat: h.seat, spell: true }, false); return hp0 - t.hp; };
  const blow = (t, n) => { const hp0 = t.hp; S.combat.hit(h, t, false, { dmg: n, atk: 'dread', bonus: 0, crit: 1, by: h.id, seat: h.seat }, false); return hp0 - t.hp; };
  // dread 1 everywhere; a spell meets no armour (the map's rule); his Spell Ward halves it
  boss.regen = 0;
  assert.ok(Math.abs(spell(boss, 110000) - 110000 / 2) < 1);
  // the old rule (spellArmour 1): armour 1,000 cuts 10/11 first
  S.setTuning({ spellArmour: 1 }); boss.hp = boss.maxHp;
  assert.ok(Math.abs(spell(boss, 110000) - 110000 / 11 / 2) < 1);
  S.setTuning({ spellArmour: 0 }); boss.hp = boss.maxHp;
  // an empire's soldier (seat ≥ 0) takes a quarter of a foe's spell; its hero takes it whole
  const id = S.spawn('swordsman', h.x + 3, h.z, seat), sw = S.unit(id); sw.armour = 0; sw.maxHp = sw.hp = 1000; h.armour = 0;
  const foe = S.unit(S.spawn('goblin_boss', h.x - 3, h.z, -3));
  const spellOn = (t, n) => { const hp0 = t.hp; S.combat.hit(foe, t, false, { dmg: n, atk: 'dread', bonus: 0, crit: 1, by: foe.id, seat: foe.seat, spell: true }, false); return hp0 - t.hp; };
  assert.equal(spellOn(sw, 40), 10);
  h.hp = h.maxHp = 5000; h.hd.safeUntil = 0; h.hd.skin = 0;
  const before = h.hp; spellOn(h, 40); assert.equal(Math.round(before - h.hp), 40);
  // the Black Obelisk: a Spell Shield and Hard Skin
  const ob = S.unit(S.spawn('black_obelisk', h.x + 20, h.z, -2));
  assert.equal(ob.hardSkin, 5); assert.equal(ob.shieldAt, 0);
  ob.maxHp = ob.hp = 1e7;                      // (it must outlast the fireballs)
  assert.equal(blow(ob, 300), 5, 'Hard Skin: 5'); assert.equal(blow(ob, 3), 3, 'never more than the blow');
  h.hd.level = 30; S.heroes.apply(h); h.hd.mana = h.hd.maxMana; h.hd.skills = { ...h.hd.skills };
  const fire = () => S.heroCmd(seat, { t: 'cast', skill: 'fireball', target: ob.id });
  put(h, ob.x - 10, ob.z);
  let r = fire(); assert.ok(r.ok, r.reason); assert.equal(r.blocked, true, 'blocked');
  assert.equal(ob.hp, ob.maxHp - 8, 'only the two blows');
  h.hd.cds.fireball = 0; r = fire(); assert.ok(!r.blocked, 'the shield is down'); assert.ok(ob.hp < ob.maxHp - 8, 'the second one burns');
  run(41); ob.hp = ob.maxHp; h.hd.cds.fireball = 0; h.hd.mana = h.hd.maxMana;
  assert.equal(fire().blocked, true, 'back after 40 s');
});

test('the foes cast: Cripple, Curse, Slow, Time Stop (woken by a blow), Falling Fire (a warning ring, then 10 and 5 s stunned), the Mending Chant, Howl; barrages strike more marks; life drinking heals', () => {
  const { S, run, seat } = makeSim({ hero: true, T: { waves: 0, lairs: 0, grace: 0 } });
  run(0.2);
  const h = S.heroes.of(seat); h.hd.safeUntil = 0; h.maxHp = h.hp = 1e6;
  const at = [h.x + 12, h.z];
  const cap = k => { const id = S.spawn(k, at[0], at[1], -2, { captain: true, level: 8 }); const u = S.unit(id); u.mode = 'hold'; return u; };
  const evs = [];
  const go = secs => { for (let s = 0; s < secs / STEP; s++) { S.step(); evs.push(...S.drain()); } };
  // the Rebel Captain: Cripple on the hero (heroes first)
  const rc = cap('rebel_captain'); for (const p of rc.powers) rc.pcd[p] = 0;
  go(0.6);
  assert.ok(evs.some(e => e.t === 'fcast' && e.k === 'cripple' && e.to === h.id), 'cripple cast');
  assert.ok(S.powers.fxOn(h, 'cripple')); assert.ok(h.slowUntil > S.time); assert.equal(h.slowBy, 0.5);
  assert.ok(S.powers.pace(h) > 1.2, 'his blows come slower');
  // the Grave Lord: Curse (half of his blows miss)
  const gl = cap('grave_lord'); for (const p of gl.powers) gl.pcd[p] = 0;
  go(0.6);
  assert.ok(S.powers.fxOn(h, 'curse'));
  assert.equal(S.powers.blow(h, { dmg: 10 }).miss, 0.5);
  // the Hourkeeper: Slow, Time Stop (asleep until struck), Haste on a friend in a fight
  const hk = cap('hourkeeper'); for (const p of hk.powers) hk.pcd[p] = 0;
  h.fxs = {}; h.asleep = false; h.stunUntil = 0;
  go(0.6);
  assert.ok(evs.some(e => e.k === 'timestop'));
  const sleeper = S.units.find(u => u.asleep);
  assert.ok(sleeper, 'someone sleeps');
  assert.ok(sleeper.stunUntil > S.time + 20);
  S.combat.hit(rc, sleeper, false, { dmg: 1, atk: 'blade', bonus: 0, crit: 1, by: rc.id, seat: rc.seat }, false);
  assert.ok(!sleeper.asleep && !(sleeper.stunUntil > S.time), 'woken by a blow');
  // the Dark Sage: Falling Fire — a warning first, then 10 damage and a stun within 20 m
  const ds = cap('dark_sage'); for (const p of ds.powers) ds.pcd[p] = 0;
  const sw = S.unit(S.spawn('swordsman', h.x + 2, h.z, seat)); sw.maxHp = sw.hp = 1000; sw.armour = 0;
  evs.length = 0;
  go(0.4);
  const warn = evs.find(e => e.t === 'fwarn' && e.k === 'meteor');
  assert.ok(warn, 'a warning ring'); assert.equal(warn.r, 20); assert.equal(warn.warn, 1.5);
  go(1.4);
  assert.ok(evs.some(e => e.t === 'fland'), 'it lands');
  assert.ok(sw.stunUntil > S.time + 3, 'stunned'); const took = sw.maxHp - sw.hp; assert.ok(took > 0 && took <= 4, `a quarter of 10 × the counter (the empire's own): ${took}`);
  // the Warchief's Mending Chant: two hurt friends healed in full
  const wc = cap('warchief'); const f1 = cap('rebel_captain'), f2 = cap('grave_lord');
  for (const f of [f1, f2]) f.hp = f.maxHp * 0.2;
  for (const p of wc.powers) wc.pcd[p] = 0;
  go(0.6);
  assert.equal(f1.hp, f1.maxHp); assert.equal(f2.hp, f2.maxHp);
  // the Horned Overlord's Howl: foes near strike a quarter weaker and lose 10 armour
  const ho = S.unit(S.spawn('horned_overlord', at[0], at[1] + 6, -3)); ho.mode = 'hold'; ho.pcd.howl = 0;
  go(0.6);
  assert.ok(S.powers.fxOn(h, 'howl')); assert.equal(S.powers.armourCut(h), 10);
  assert.equal(Math.round(S.powers.blow(h, { dmg: 100 }).dmg), 75);
  assert.equal(ho.spellCut, 0.5);
  // barrage: a Keep Guard's spear also flies at one more; life drinking heals the Rebel Captain
  const kg = S.unit(S.spawn('keep_guard', h.x + 30, h.z, -2, { keep: true }));
  assert.deepEqual(kg.barrage, { extra: 1, reach: 100 });
  const marks = S.powers.extra(kg, h); assert.equal(marks.length, 1);
  rc.hp = rc.maxHp / 2; const hp0 = rc.hp;
  S.combat.hit(rc, sw, false, S.combat.blowOf(rc), true);
  assert.ok(rc.hp > hp0, 'it drank');
});

test('the Iron Regent\'s fight: he turns to fight, calls three High Advisers for 120 s every 30 s (a warning first, six at most), his phases at 66 % and 33 %, the Judgement ring lands on those inside it; quiet for 30 s ends it', () => {
  const { S, run, seat } = makeSim({ hero: true, T: { waves: 0, lairs: 0, grace: 0 } });
  run(0.2);
  const K = S.foes.K, b = S.unit(S.foes.keep.boss), h = S.heroes.of(seat);
  h.hd.safeUntil = 1e9;                       // (he looks on, untouched)
  // a company of the empire's soldiers before him (they are the fight)
  const ids = []; for (let k = 0; k < 6; k++) ids.push(S.spawn('swordsman', b.x + 30 + (k % 3) * 1.2, b.z + Math.floor(k / 3) * 1.2, seat));
  for (const id of ids) { const u = S.unit(id); u.maxHp = u.hp = 1e9; u.dmg = 0; u.mode = 'hold'; }
  const evs = [];
  const go = secs => { for (let s = 0; s < secs / STEP; s++) { S.step(); evs.push(...S.drain()); } };
  go(1);
  assert.ok(evs.some(e => e.t === 'bossFight' && e.on), 'he turns to fight');
  assert.equal(K.fight.on, true);
  go(10);
  const warn = evs.find(e => e.t === 'bossWarn' && e.k === 'summon');
  assert.ok(warn, 'warned'); assert.equal(warn.spots.length, 3);
  const call = evs.find(e => e.t === 'bossCall'); assert.ok(call); assert.equal(call.n, 3);
  assert.ok(evs.indexOf(warn) < evs.indexOf(call));
  const adv = S.unit(call.ids[0]); assert.equal(adv.kind, 'high_adviser');
  assert.ok(adv.until - S.time > 100 && adv.until - S.time <= 120);
  go(70);
  assert.ok(K.fight.called.length <= 6, 'six at most');
  // the phases
  b.regen = 0; b.hp = b.maxHp * 0.6; go(0.5);
  const p1 = evs.find(e => e.t === 'bossPhase' && e.phase === 1); assert.ok(p1); assert.equal(p1.name, 'His Judgement');
  // the Judgement: a ring under the soldiers, then his blow on everyone in it (spell: the empire takes a quarter)
  evs.length = 0; K.fight.nextJudge = S.time;
  go(0.2);
  const jw = evs.find(e => e.t === 'bossWarn' && e.k === 'judge'); assert.ok(jw); assert.equal(jw.r, 8); assert.equal(jw.warn, 3);
  const inside = ids.map(id => S.unit(id)).filter(u => Math.hypot(u.x - jw.at[0], u.z - jw.at[1]) <= 8);
  const hp0 = inside.map(u => u.hp);
  go(3.2);
  const land = evs.find(e => e.t === 'bossJudge'); assert.ok(land); assert.ok(land.n >= 1);
  assert.ok(inside.some((u, i) => u.hp < hp0[i]), 'those inside are struck');
  b.hp = b.maxHp * 0.3; go(0.5);
  assert.ok(evs.some(e => e.t === 'bossPhase' && e.phase === 2));
  assert.ok(S.powers.fxOn(b, 'laststand'), 'his last stand: faster blows');
  // everyone leaves: 30 s quiet ends the fight, his advisers go
  for (const id of ids) S.combat.die(S.unit(id), null, 'expired');
  h.x = h.px = 0; h.z = h.pz = 0;
  go(32);
  assert.equal(K.fight.on, false); assert.equal(K.fight.called.length, 0);
  assert.ok(evs.some(e => e.t === 'bossFight' && !e.on));
});

test('the end: the Iron Regent\'s death is victory for every seat with who did what; defeat carries the same summary', () => {
  const { S, run, seat } = makeSim({ hero: true, T: { waves: 0, lairs: 0, grace: 0 } });
  const s2 = S.addSeat({ name: 'Bryn', empire: false, hero: true });
  run(0.2);
  const b = S.unit(S.foes.keep.boss), h2 = S.heroes.of(s2);
  // seat 0 hurts him, Bryn strikes the last blow; a few of the garrison fall to seat 0
  S.combat.hit(S.heroes.of(seat), b, false, { dmg: 22000, atk: 'dread', bonus: 0, crit: 1, by: S.heroes.of(seat).id, seat, spell: true }, false);
  for (const s of S.foes.keep.spots.slice(0, 3)) S.combat.die(S.unit(s.unit), S.heroes.of(seat), 'killed');
  S.drain();
  S.combat.die(b, h2, 'killed');
  const v = S.drain().find(e => e.t === 'victory');
  assert.ok(v && v.summary, 'victory with the summary');
  const sm = v.summary;
  assert.equal(sm.seats.length, 2); assert.equal(sm.why, 'win');
  assert.equal(sm.seats[0].keepKills, 3); assert.ok(sm.seats[0].bossDmg > 0);
  assert.equal(sm.seats[1].lastBlow, true); assert.equal(sm.seats[1].name, 'Bryn');
  assert.ok(sm.seats[0].hero && sm.seats[0].hero.level >= 1); assert.equal(sm.difficulty, 'Normal');
  assert.ok(S.foes.won);
  // defeat: the same summary
  const L = makeSim({ hero: true, T: { waves: 0, lairs: 0, grace: 0 } });
  L.run(0.1);
  const hh = L.S.heroes.of(0); hh.hd.lives = 0; hh.hd.safeUntil = 0; L.S.combat.die(hh, null, 'killed');
  const em = L.S.works.emp(0); em.E.fallen = true;
  const evs = []; for (let s = 0; s < 62 / STEP; s++) { L.S.step(); evs.push(...L.S.drain()); }
  const d = evs.find(e => e.t === 'defeat'); assert.ok(d?.summary); assert.equal(d.summary.why, 'lose');
});

test('saving: the Keep, the fight, the vote and the powers round-trip; the R7 fixture loads (its 30-guard Keep becomes the whole garrison, the Regent keeps his life); protocol 5', async () => {
  const { S, run, seat } = makeSim({ hero: true, T: { waves: 1, lairs: 1, grace: 0 } });
  run(0.2);
  const b = S.unit(S.foes.keep.boss);
  const ids = []; for (let k = 0; k < 4; k++) ids.push(S.spawn('swordsman', b.x + 30 + k, b.z, seat));
  for (const id of ids) { const u = S.unit(id); u.maxHp = u.hp = 1e9; u.mode = 'hold'; }
  S.vote(0, 4);
  run(14);
  const blob = JSON.parse(JSON.stringify(S.saveState()));
  assert.equal(blob.format, SAVE_FORMAT); assert.ok(SAVE_FORMAT >= 6);      // (R9 made it 7: tests/late.test.mjs)
  const S2 = createSim({ march: march(true), kinds: data.kinds, tuning: { ...data.tuning, waves: 1, lairs: 1, grace: 0 }, seed: 5, data: data.buildings, ages: data.ages, foes: data.foes, rules: data.rules, research: data.research, heroes: data.heroes, items: data.items, quests: data.quests, keep: data.keep });
  S2.loadState(blob);
  for (let k = 0; k < 300; k++) { S.step(); S2.step(); }
  assert.deepEqual(Array.from(S2.snapshot()), Array.from(S.snapshot()), 'the same world 15 s on');
  assert.deepEqual(S2.foes.record(), S.foes.record());
  // the R7 fixture
  const old = JSON.parse(readFileSync(new URL('./fixtures/save-format4.json', import.meta.url), 'utf8'));
  assert.equal(old.format, 4);
  const S3 = createSim({ march: march(true), kinds: data.kinds, tuning: { ...data.tuning }, seed: 5, data: data.buildings, ages: data.ages, foes: data.foes, rules: data.rules, research: data.research, heroes: data.heroes, items: data.items, quests: data.quests, keep: data.keep });
  S3.loadState(old);
  const boss0 = S3.foes.keep.boss;
  assert.equal(S3.foes.keep.spots.length, 30);
  S3.step();
  assert.equal(S3.foes.keep.spots.length, 244, 'the whole garrison');
  assert.equal(S3.foes.keep.boss, boss0, 'the same Iron Regent');
  assert.equal(S3.units.filter(u => u.guard && !u.dead).length, 244);
  for (let k = 0; k < 20 * 60; k++) S3.step();
  assert.equal(S3.saveState().format, SAVE_FORMAT);
  assert.equal(S3.foes.voteOpen, false);
  // protocol 5
  const P = await import('../js/net/protocol.js');
  assert.ok(P.PROTOCOL >= 5);      // (R9 made it 6: tests/late.test.mjs)
  assert.equal(P.validate({ t: 'vote', level: 3 }), null); assert.equal(P.validate({ t: 'vote' }), null); assert.equal(P.validate({ t: 'vote', level: 'x' }), 'field:level');
  for (const t of ['vote', 'voteOver', 'bossFight', 'bossPhase', 'bossCall', 'bossWarn', 'bossJudge', 'victory', 'defeat']) assert.ok(P.EVENT_ROUTE.ALL.has(t), t);
  for (const t of ['fcast', 'fwarn', 'fland', 'blocked']) assert.ok(P.EVENT_ROUTE.NEAR.has(t), t);
});

test('what beats the Iron Regent at the map\'s numbers: a book-10 Necromancer\'s Death Quake (8 pulses of half his life) — with the map\'s rule (spells meet no armour, the default) he falls; with R6–R8\'s rule (spellArmour 1) he keeps most of his life', () => {
  const out = {};
  for (const sa of [1, 0]) {
    const { S, run, seat } = makeSim({ hero: true, heroClass: 'necromancer', T: { waves: 0, lairs: 0, grace: 0, spellArmour: sa } });
    run(0.2);
    const h = S.heroes.of(seat), b = S.unit(S.foes.keep.boss);
    S.heroes.give(h, 3e7); h.hd.safeUntil = 1e9; h.maxHp = h.hp = 1e9;
    put(h, b.x + 10, b.z);
    const r = S.heroCmd(seat, { t: 'cast', skill: 'deathquake' });
    assert.ok(r.ok, r.reason);
    run(4.5);
    out[sa] = b.dead ? 'dead' : Math.round(100 * b.hp / b.maxHp);
  }
  assert.ok(out[1] !== 'dead' && out[1] > 50, `armour stands: he keeps ${out[1]} %`);
  assert.equal(out[0], 'dead', 'no armour against spells: he falls');
});

test('the R8 fixture (format 5, armour against spells) loads into the map\'s rule and plays on', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/save-format5.json', import.meta.url), 'utf8'));
  assert.equal(old.format, 5); assert.equal(old.tuning.spellArmour, 1);
  const S = createSim({ march: march(true), kinds: data.kinds, tuning: { ...data.tuning }, seed: 5, data: data.buildings, ages: data.ages, foes: data.foes, rules: data.rules, research: data.research, heroes: data.heroes, items: data.items, quests: data.quests, keep: data.keep });
  S.loadState(old);
  assert.equal(S.tuning.spellArmour, 0);
  assert.equal(S.foes.keep.spots.length, 244); assert.equal(S.foes.level, 2);     // (the fixture's vote closed long before: Normal)
  for (let k = 0; k < 20 * 60; k++) S.step();
  assert.equal(S.saveState().format, SAVE_FORMAT);
});
