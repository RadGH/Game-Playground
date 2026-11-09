// Spirehold unit tests: node --test prototypes/spirehold/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, foundRealm, serialize, deserialize, exportText, importText } from '../js/sim/state.js';
import { tick, STEP, createBattle, buildTower, upgradeTower, chooseBranch, catchUp, stewardSpend, buyLegacy, newRealm, upgradeWall } from '../js/sim/game.js';
import { buildWave, castSpell, breach, stepBattle } from '../js/sim/battle.js';
import { TUNE, towerStats, towerCost, questOdds, wallMax, crownsFor, lm, touch, bon, PRESTIGE_WAVE } from '../js/sim/rules.js';
import { makeAdventurer, makeQuest, sendQuest, resolveQuests, fillBoard } from '../js/sim/guild.js';
import * as D from '../js/sim/data.js';
import { rng } from '../js/sim/rand.js';

const run = (G, B, secs, now = 0) => { for (let t = 0; t < secs; t += STEP) { tick(G, B, STEP, now); B.ev.length = 0; G.news.length = 0; } };

test('same seed, same game', () => {
  const a = newGame({ seed: 7, now: 0 }), b = newGame({ seed: 7, now: 0 });
  const A = createBattle(a, 3), Bb = createBattle(b, 3);
  run(a, A, 120); run(b, Bb, 120);
  assert.equal(serialize(a), serialize(b));
});
test('a wave is the same every time, and a siege brings its leader', () => {
  const G = newGame({ seed: 2, now: 0 });
  assert.deepEqual(buildWave(G, 13), buildWave(G, 13));
  assert.ok(buildWave(G, 20).list.some(s => s.boss), 'wave 20 is a siege');
  assert.ok(!buildWave(G, 21).list.some(s => s.boss));
  assert.ok(buildWave(G, 25).list.filter(s => s.boss).length >= 2, 'a great siege has two leaders');
});
test('the crowd knob is read: more foes, each weaker', () => {
  const G = newGame({ seed: 2, now: 0 }); const old = TUNE.crowd;
  const n1 = buildWave(G, 30).total; TUNE.crowd = old * 3; const n3 = buildWave(G, 30).total; TUNE.crowd = old;
  assert.ok(n3 > n1 * 1.3, `${n3} vs ${n1}`);
});
test('the city grows and earns on its own', () => {
  const G = newGame({ seed: 1, now: 0 }); const B = createBattle(G, 1);
  const g0 = G.gold, p0 = G.city.pop; run(G, B, 60);
  assert.ok(G.city.pop > p0); assert.ok(G.gold > g0);
});
test('a breach falls back three waves and mends the wall', () => {
  const G = newGame({ seed: 1, now: 0 }); G.wave.n = 12; const B = createBattle(G, 1);
  breach(G, B);
  assert.equal(G.wave.n, 9); assert.equal(G.wall.hp, wallMax(G)); assert.equal(B.enemies.length, 0); assert.equal(G.wave.falls, 1);
});
test('a wall with nothing defending it falls', () => {
  const G = newGame({ seed: 4, now: 0 }); G.towers = []; G.wave.n = 15; const B = createBattle(G, 4);
  run(G, B, 240);
  assert.ok(G.wave.falls >= 1);
});
test('towers: build, upgrade, stop for a path at level 10', () => {
  const G = newGame({ seed: 1, now: 0 }); G.gold = 1e9;
  assert.equal(buildTower(G, 1, 'archer'), null);
  assert.ok(buildTower(G, 1, 'archer'), 'spot taken');
  assert.ok(buildTower(G, 2, 'observatory'), 'locked until city 15');
  upgradeTower(G, 1, 50); const t = G.towers.find(t => t.slot === 1);
  assert.equal(t.lvl, 10, 'stops for the path choice');
  const d0 = towerStats(G, t).dmg; chooseBranch(G, 1, 1); upgradeTower(G, 1, 15);
  assert.equal(t.lvl, 25); assert.ok(towerStats(G, t).dmg > d0 * 2, 'level 25 doubles');
  assert.ok(towerCost('archer', 30, G) > towerCost('archer', 10, G));
});
test('spells need mana, knowledge and a ready cooldown', () => {
  const G = newGame({ seed: 1, now: 0 }); const B = createBattle(G, 1); G.mana = 100;
  assert.equal(castSpell(G, B, 'meteor', 0, 0), 'unknown');
  assert.equal(castSpell(G, B, 'fireball', 0, -200), null);
  assert.equal(G.mana, 80); assert.equal(castSpell(G, B, 'fireball', 0, -200), 'cooldown');
  G.spells.cd.fireball = 0; G.mana = 5; assert.equal(castSpell(G, B, 'fireball', 0, -200), 'mana');
});
test('a meteor lands after its delay and hurts what is under it', () => {
  const G = newGame({ seed: 1, now: 0 }); G.research.sp_chain = 1; G.research.sp_meteor = 1; touch(G); G.mana = 500;
  const B = createBattle(G, 1); B.wave.list = []; B.enemies = [];
  run(G, B, 0.1);
  const e = { id: 999, type: 'brute', a: 0, r: 300, x: 300, y: 0, hp: 1e6, max: 1e6, sp: 0, size: 8, stack: 1, wall: 1, gold: 1, res: {}, flying: false, slowT: 0, slowF: 1, stunT: 0, burnT: 0, burnD: 0, stripT: 0, shatterT: 0, healT: 9, lane: 0, da: 0, ward: 0, alive: true, look: 'brute', color: '#fff', wave: 1 };
  B.enemies.push(e);
  assert.equal(castSpell(G, B, 'meteor', 300, 0), null);
  const before = e.hp; stepBattle(G, B, 0.5, 0); assert.equal(e.hp, before, 'not yet');
  stepBattle(G, B, 1, 0); assert.ok(e.hp < before, 'landed');
});
test('quest odds: the right heroes help, a missing healer hurts', () => {
  const G = newGame({ seed: 1, now: 0 }); const r = rng(5);
  const q = { ...makeQuest(G, 1, 3), needs: ['undead'] };
  const fighter = makeAdventurer(G, r, 8, 'fighter'), cleric = makeAdventurer(G, r, 8, 'cleric'), rogue = makeAdventurer(G, r, 8, 'rogue'), wizard = makeAdventurer(G, r, 8, 'wizard');
  const withHealer = questOdds(G, q, [fighter, cleric, wizard]).odds;
  const noHealer = questOdds(G, q, [fighter, rogue, wizard]).odds;
  assert.ok(withHealer > noHealer, `${withHealer} > ${noHealer}`);
});
test('quests: winners bring rewards home, losers bring nothing', () => {
  for (const win of [true, false]) {
    const G = newGame({ seed: 1, now: 0 }); const r = rng(1);
    G.guild.roster = ['fighter', 'cleric', 'rogue'].map(c => makeAdventurer(G, r, win ? 60 : 1, c));
    fillBoard(G, 0); const q = G.guild.board[0]; q.rank = win ? 0 : 9;
    const gold0 = G.gold, lore0 = G.lore;
    assert.equal(sendQuest(G, q.id, 'short', G.guild.roster.map(a => a.id), 0), null);
    assert.ok(G.guild.roster.every(a => a.busy));
    assert.equal(resolveQuests(G, 1000).length, 0, 'not back yet');
    const [rep] = resolveQuests(G, 10 * 60_000);
    assert.equal(rep.won, win);
    if (win) { assert.ok(G.gold > gold0 && G.lore > lore0); }
    else { assert.equal(G.gold, gold0); assert.equal(G.lore, lore0); assert.equal(rep.gold, 0); }
    assert.ok(G.guild.roster.every(a => !a.busy));
  }
});
test('time away pays at the reduced rate and is capped', () => {
  const G = newGame({ seed: 1, now: 0 }); G.rates.gold = 10; G.rates.lore = 1; G.lastSeen = 0;
  const g0 = G.gold; const a = catchUp(G, 3600_000);
  assert.ok(Math.abs(a.gold - 10 * 3600 * TUNE.offlineEff) < 1); assert.ok(G.gold - g0 >= a.gold);
  const H = newGame({ seed: 1, now: 0 }); H.rates.gold = 10; H.lastSeen = 0;
  assert.ok(catchUp(H, 1000 * 3600_000).secs <= TUNE.offlineCapHours * 3600);
  assert.equal(catchUp(newGame({ seed: 1, now: 0 }), 5000), null, 'a few seconds is not "away"');
});
test('save, load, export and import give the same city', () => {
  const G = newGame({ seed: 9, now: 0 }); const B = createBattle(G, 9); run(G, B, 30);
  const back = deserialize(serialize(G)); assert.equal(serialize(back), serialize(G));
  assert.equal(serialize(importText(exportText(G))), serialize(G));
  assert.throws(() => importText('nonsense'));
});
test('a new realm keeps relics, heroes, shards and legacy; resets the city', () => {
  const G = newGame({ seed: 1, now: 0 }); G.relics.oakbow = 2; G.shards = 40; G.legacy.lg_gold = 3; G.wave.best = 160; G.city.level = 40; G.gold = 1e9;
  G.guild.roster.push(makeAdventurer(G, rng(1), 10, 'bard')); touch(G);
  assert.ok(crownsFor(G) > 0);
  const { G: N } = newRealm(G, 'ashreach', 5, 0);
  assert.ok(!N, 'ashreach needs a realm founded first');
  const r = newRealm(G, 'greenvale', 5, 0); const N2 = r.G;
  assert.equal(N2.relics.oakbow, 2); assert.equal(N2.shards, 40); assert.equal(N2.legacy.lg_gold, 3); assert.equal(N2.guild.roster.length, 1);
  assert.equal(N2.city.level, 1); assert.equal(N2.towers.length, 1); assert.ok(N2.crowns > 0); assert.equal(N2.founded, 1);
  assert.equal(newRealm(newGame({ seed: 1, now: 0 }), 'greenvale', 1, 0).err, `Reach wave ${PRESTIGE_WAVE} first.`);
});
test('legacy multiplies, rank on rank', () => {
  const G = newGame({ seed: 1, now: 0 }); G.crowns = 1000;
  buyLegacy(G, 'lg_dmg'); buyLegacy(G, 'lg_dmg');
  assert.ok(Math.abs(lm(G, 'tower') - 1.3 * 1.3) < 1e-9);
  assert.equal(lm(G, 'nothing'), 1);
});
test('the steward builds, upgrades and keeps a tenth back', () => {
  const G = newGame({ seed: 1, now: 0 }); G.gold = 5000;
  stewardSpend(G);
  assert.equal(G.towers.length, 6, 'fills every spot'); assert.ok(G.gold >= 400 && G.gold < 5000);
});
test('player-facing names avoid banned words', () => {
  const banned = /\b(horde|muster|ember|veil|keystone|mythic|heroic|hearthstone|delve|renown|blink|counterspell|consecration|starfall|hellfire|attunement)\b/i;
  const names = [];
  const walk = (o) => { if (typeof o === 'string') names.push(o); else if (o && typeof o === 'object') for (const k in o) walk(o[k]); };
  walk({ E: D.ENEMIES, B: D.BOSSES, T: D.TOWERS, S: D.SPELLS, SC: D.SCHOOLS, L: D.LANDMARKS, C: D.CLASSES, Q: D.QUEST_KINDS, R: D.RELICS, RS: D.RESEARCH, RE: D.REALMS, LG: D.LEGACY, N: D.NAME_PARTS, TR: D.TRAITS });
  const bad = names.filter(n => banned.test(n)); assert.deepEqual(bad, []);
});
test('every research, relic and legacy stat is read by the rules', async () => {
  const fs = await import('node:fs'); const src = ['sim/rules', 'sim/battle', 'sim/guild', 'sim/game', 'sim/state', 'main'].map(f => fs.readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8')).join('\n');
  const stats = new Set(); for (const r of D.RESEARCH) for (const k in r.fx) stats.add(k); for (const id in D.RELICS) for (const k in D.RELICS[id].fx) stats.add(k); for (const l of D.LEGACY) for (const k in l.fx) stats.add(k);
  const dyn = k => /^(t_|d_)/.test(k);    // read as 't_' + type / 'd_' + damage type
  const missing = [...stats].filter(k => !dyn(k) && !src.includes(`'${k}'`));
  assert.deepEqual(missing, []);
});

// Research cards show measured numbers: every ranked research has a line, the next rank moves it, and reading never changes the save.
import { researchEffect } from '../js/sim/research-fx.js';
test('research cards measure now and next rank without touching the save', () => {
  const G = newGame({ seed: 5, now: 0 }); G.research.rs_wall = 1; touch(G);
  const before = JSON.stringify(G);
  for (const r of D.RESEARCH) {
    if (r.id.startsWith('sp_') || r.id === 'mg_astro') continue;
    const f = researchEffect(G, r);
    assert.ok(f && f.now && f.next, r.id + ' has a line');
    assert.notEqual(f.now, f.next, r.id + ' next rank changes the number');
    assert.ok(!/NaN|undefined/.test(f.now + f.next), r.id);
  }
  assert.equal(JSON.stringify(G), before);
});

// A wider wall keeps every tower on its bearing, so the new spots land in the gaps (owner 2026-11-09).
import { keepTowerAngles, bestEmptySlot } from '../js/sim/game.js';
import { evenOutTowers } from '../js/sim/state.js';
test('towers keep their bearing when the wall widens, and new towers go in the widest gap', () => {
  const G = newGame({ seed: 2, now: 0 });
  G.towers = [0, 1, 2, 3, 4, 5].map(slot => ({ slot, type: 'archer', lvl: 1, br: [null, null], kills: 0, dmg: 0 }));
  keepTowerAngles(G, 6, 9);
  const slots = G.towers.map(t => t.slot);
  assert.equal(new Set(slots).size, 6);
  for (let i = 0; i < 6; i++) assert.ok(Math.abs(slots[i] / 9 - i / 6) < 0.06, 'bearing kept');
  G.towers = [{ slot: 0 }, { slot: 1 }, { slot: 2 }]; G.city.level = 1;
  const n = D.ringSlots(0); const s = bestEmptySlot(G);
  assert.ok(Math.min(s, n - s) >= 2 && Math.abs(s - 1) >= 2, 'picks a spot away from the bunch');
  evenOutTowers(G); assert.deepEqual(G.towers.map(t => t.slot), [0, 2, 4]);
});
