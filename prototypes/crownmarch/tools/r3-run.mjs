#!/usr/bin/env node
// R3's long checks in node (the real sim, no page): an empire bot and its hero bot play one seat for N game minutes on
// Normal — wagon, town, army, towers, the hero on the lairs, the Regent's waves after the grace period — and every wave
// is held (no town hall lost); then the way to the Iron Regent: a flow field from the town to his spot, and (with the
// Keep's power turned down, --boss) the bot's army and hero march in and kill him → victory.
//   node prototypes/crownmarch/tools/r3-run.mjs [--mins 30] [--boss] [--power 0.01] [--json out.json] [--seed 3]
import { writeFileSync } from 'node:fs';
import { makeSim, STEP } from '../tests/setup.mjs';
import { createEmpireBot, createHeroBot } from '../js/sim/bot.js';
import { createFlows, UNREACHED } from '../js/sim/flow.js';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };

export async function runR3({ mins = 30, seed = 3, boss = false, power = 0.0005, every = 60, T = {} } = {}) {
  const { S, seat, W } = makeSim({ hero: true, seed, T });
  const eb = createEmpireBot(S, seat, {});
  const hb = createHeroBot(S, seat, { home: () => eb.hall ? [eb.hall.x, eb.hall.z] : S.march.places.crossing.at });
  const rows = [], ev = {}, waves = [], deaths = { mine: 0, foes: 0, creeps: 0 }, errors = [];
  let worst = 0, hallsLost = 0, levelups = 0, spawnedFoes = 0;
  const steps = Math.round(mins * 60 / STEP), t0 = Date.now();
  const snap = () => {
    const e = W.empire(seat), h = S.heroes.of(seat), f = S.foes.record();
    const mine = S.units.filter(u => u.seat === seat && !u.dead);
    rows.push({ min: Math.round(S.time / 6) / 10, age: e.age, gold: e.gold, wood: e.wood, food: e.food, people: e.people, happy: e.happy, soldiers: mine.filter(u => !u.civil && !u.hd && u.kind !== 'worker').length, workers: mine.filter(u => u.kind === 'worker').length,
      towers: [...W.town.buildings.values()].filter(b => b.seat === seat && (b.kind === 'tower' || b.kind === 'guardtower') && !b.site).length, hero: h ? { level: h.hd.level, lives: h.hd.lives, str: h.hd.str, kills: h.hd.kills } : null,
      strength: f.strength, foesAlive: S.units.filter(u => u.seat < 0 && !u.dead).length, units: S.units.length, simMs: S.stats().simMs });
  };
  try {
    for (let k = 0; k < steps; k++) {
      eb.step(); hb.step();
      const a = performance.now(); S.step(); worst = Math.max(worst, performance.now() - a);
      for (const e of S.drain()) {
        ev[e.t] = (ev[e.t] || 0) + 1;
        if (e.t === 'wave') { waves.push({ at: Math.round(S.time), army: e.army, n: e.n, strength: e.strength }); spawnedFoes += e.n; }
        if (e.t === 'died') { if (e.seat === seat) deaths.mine++; else if (e.seat === -3) deaths.creeps++; else deaths.foes++; }
        if (e.t === 'b-' && e.seat === seat && (e.kind === 'townhall' || e.kind === 'stonehall') && e.why !== 'pulled') hallsLost++;
        if (e.t === 'levelup') levelups++;
      }
      if (k % Math.round(every / STEP) === 0 || k === steps - 1) snap();
    }
  } catch (err) { errors.push(err.stack || String(err)); }
  // the waves held: every wave unit dead by the end (or still marching), no town hall lost, the empire standing
  const waveAlive = Object.values(S.foes.armies).flat().filter(id => !S.unit(id)?.dead).length;
  const e = W.empire(seat);
  // the way to the Iron Regent from the town hall
  const g = S.grid, F = createFlows(g), bossU = S.unit(S.foes.keep.boss);
  const from = eb.hall ? g.nearestWalkable(g.cellAt(eb.hall.x, eb.hall.z + 12), 6) : g.cellAt(...S.march.places.crossing.at);
  const f = F.field([from], 'reach');
  const bc = g.nearestWalkable(g.cellAt(bossU.x, bossU.z), 2);
  const reach = { reached: f.dist[bc] !== UNREACHED, metres: Math.round(F.pathLength(f, bc)) };
  let fight = null;
  if (boss && !errors.length) {
    // the Keep's garrison and its master turned down to `power`: the bot's whole army and the hero march in
    for (const u of S.units) if (!u.dead && (u.seat === -2 || u.seat === -1) && Math.hypot(u.x - S.march.places.keep.at[0], u.z - S.march.places.keep.at[1]) < 140) { u.maxHp *= power; u.hp = Math.min(u.hp, u.maxHp); u.dmg *= power; u.armour *= power; u.regen *= power; }
    S.tuning.keepPower = power;                // (and those that come back)
    const t1 = S.time, army = S.units.filter(u => u.seat === seat && !u.dead && !u.civil && u.kind !== 'worker');
    S.order(army.map(u => u.id), bossU.x, bossU.z, { mode: 'amove' });
    let won = false;
    for (let k = 0; k < Math.round(900 / STEP) && !won; k++) {
      if (k % Math.round(20 / STEP) === 0) { const left = S.units.filter(u => u.seat === seat && !u.dead && !u.civil && u.kind !== 'worker' && u.state !== 'fight'); if (left.length) S.order(left.map(u => u.id), bossU.x, bossU.z, { mode: 'amove' }); }
      S.step();
      for (const x of S.drain()) { if (x.t === 'victory') won = true; ev[x.t] = (ev[x.t] || 0) + 1; }
    }
    fight = { won, secs: Math.round(S.time - t1), army: army.length, armyLeft: S.units.filter(u => u.seat === seat && !u.dead && !u.civil && u.kind !== 'worker').length };
  }
  return { secs: (Date.now() - t0) / 1000, worstStepMs: Math.round(worst * 10) / 10, rows, last: rows[rows.length - 1], ev, waves, waveAlive, deaths, hallsLost, fallen: e.fallen, levelups, spawnedFoes, reach, fight, errors, empireLog: eb.log, heroLog: hb.log };
}

if ((process.argv[1] || '').split(String.fromCharCode(92)).join('/').endsWith('tools/r3-run.mjs')) {
  const r = await runR3({ mins: +flag('--mins', 30), seed: +flag('--seed', 3), boss: args.includes('--boss'), power: +flag('--power', 0.0005) });
  for (const row of r.rows) console.log(JSON.stringify(row));
  console.log('waves', JSON.stringify(r.waves));
  console.log(JSON.stringify({ secs: r.secs, worstStepMs: r.worstStepMs, waveAlive: r.waveAlive, deaths: r.deaths, hallsLost: r.hallsLost, fallen: r.fallen, levelups: r.levelups, spawnedFoes: r.spawnedFoes, reach: r.reach, fight: r.fight, errors: r.errors, events: r.ev }));
  console.log(r.heroLog.slice(-12).join('\n'));
  if (flag('--json', null)) writeFileSync(flag('--json'), JSON.stringify(r, null, 1));
  if (r.errors.length) process.exitCode = 1;
}
