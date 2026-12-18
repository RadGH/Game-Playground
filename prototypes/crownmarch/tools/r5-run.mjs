#!/usr/bin/env node
// R5's long check in node (the real sim, no page, as fast as it runs): an empire bot (with its hero bot) plays one seat on
// Normal — the waves, the creeps, the Regent's Strength all on — until it reaches the Clockwork Age (12) or the time runs
// out; it keeps a research project going at its science lab and (collect) builds one of every building and trains one of
// every unit each age opens. The report: when each age came, every research level, which of the ages 1–12 unlocks were
// reached (and which not, with why), power, the economy every minute, the worst sim step, errors.
//   node prototypes/crownmarch/tools/r5-run.mjs [--mins 150] [--seed 3] [--profile gatherers] [--json out.json] [--cap 12]
import { writeFileSync } from 'node:fs';
import { makeSim, STEP, data } from '../tests/setup.mjs';
import { createEmpireBot, createHeroBot } from '../js/sim/bot.js';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };

/** Every unit and building ages 1–cap open (what the age table lists for a player), with the age it opens in. */
export function unlocks(cap = 12) {
  const out = [];
  for (const [k, b] of Object.entries(data.buildings.kinds)) if (b.age <= cap) out.push({ id: 'b:' + k, name: b.name, age: b.age });
  for (const [k, u] of Object.entries(data.kinds)) if (u.at && u.age && u.age <= cap && !u.test) out.push({ id: 'u:' + k, name: u.name, age: u.age });
  return out.sort((a, b) => a.age - b.age);
}

export async function runR5({ mins = 150, seed = 3, profile = 'gatherers', every = 60, cap = 12, T = {}, stopAtCap = true, tour = 20, r7 = true } = {}) {
  const { S, seat, W } = makeSim({ hero: true, seed, T: { ageCap: cap, ...T }, r7 });       // (R9: r7 false = no quests and no random events: the R5 economy run)
  const eb = createEmpireBot(S, seat, { profile, collect: true, army: 30 });
  const hb = createHeroBot(S, seat, { home: () => eb.hall ? [eb.hall.x, eb.hall.z] : S.march.places.crossing.at });
  const rows = [], ev = {}, errors = [], ages = [{ age: 1, at: 0 }], researched = [], power = [];
  const got = new Map();             // unlock id → first time it stood / was trained
  let worst = 0, worstAt = null, hallsLost = 0, capAt = null; const slow = [];
  const steps = Math.round(mins * 60 / STEP), t0 = Date.now();
  const snap = () => {
    const e = W.empire(seat), mine = S.units.filter(u => u.seat === seat && !u.dead);
    rows.push({ min: Math.round(S.time / 6) / 10, age: e.age, gold: e.gold, wood: e.wood, food: e.food, people: e.people, happy: e.happy, split: e.split, sci: e.sci, tax: e.tax, rations: e.rations,
      research: e.research?.proj ? `${e.research.proj.line} ${Math.round(100 * (1 - e.research.proj.left / e.research.proj.need))}%` : null, lv: Object.values(e.research?.lv || {}).reduce((a, b) => a + b, 0),
      soldiers: mine.filter(u => !u.civil && !u.hd && u.kind !== 'worker').length, workers: mine.filter(u => u.kind === 'worker').length, buildings: [...W.town.buildings.values()].filter(b => b.seat === seat).length,
      strength: S.foes.strength, units: S.units.length, simMs: S.stats().simMs });
  };
  try {
    for (let k = 0; k < steps; k++) {
      eb.step(); hb.step();
      const a = performance.now(); S.step(); const dt = performance.now() - a; if (dt > worst) { worst = dt; worstAt = Math.round(S.time); } if (dt > 400) slow.push({ at: Math.round(S.time), ms: Math.round(dt), units: S.units.length });
      for (const e of S.drain()) {
        ev[e.t] = (ev[e.t] || 0) + 1;
        if (e.t === 'age' && e.seat === seat) { ages.push({ age: e.age, at: Math.round(S.time) }); if (e.age >= cap && capAt == null) capAt = S.time; }
        if (e.t === 'researched' && e.seat === seat) researched.push({ line: e.line, level: e.level, at: Math.round(S.time) });
        if (e.t === 'power' && e.seat === seat) power.push({ off: e.off, at: Math.round(S.time) });
        if ((e.t === 'built' || e.t === 'upgraded') && e.seat === seat && !got.has('b:' + e.kind)) got.set('b:' + e.kind, Math.round(S.time));
        if (e.t === 'trained' && e.seat === seat && !got.has('u:' + e.kind)) got.set('u:' + e.kind, Math.round(S.time));
        if (e.t === 'b-' && e.seat === seat && data.buildings.kinds[e.kind]?.hall && e.why !== 'pulled') hallsLost++;
      }
      if (k % Math.round(every / STEP) === 0 || k === steps - 1) snap();
      // after the last age: a while longer for the collector to reach what it opened, then stop
      if (stopAtCap && capAt != null && S.time > capAt + tour * 60) { snap(); break; }
    }
  } catch (err) { errors.push(err.stack || String(err)); }
  // what the wagon brought and the start counts as reached
  for (const u of S.units) if (u.seat === seat && !got.has('u:' + u.kind)) got.set('u:' + u.kind, 0);
  for (const b of W.town.buildings.values()) if (b.seat === seat && !b.site && !got.has('b:' + b.kind)) got.set('b:' + b.kind, Math.round(S.time));
  const list = unlocks(cap).map(x => ({ ...x, at: got.get(x.id) ?? null }));
  const missing = list.filter(x => x.at == null);
  const e = W.empire(seat);
  return { secs: (Date.now() - t0) / 1000, gameMins: Math.round(S.time / 6) / 10, worstStepMs: Math.round(worst * 10) / 10, worstAt, slow: slow.slice(0, 20), ages, capAt: capAt == null ? null : Math.round(capAt), researched, levels: e.research?.lv, power, rows, last: rows[rows.length - 1],
    unlocks: { total: list.length, reached: list.length - missing.length, missing: missing.map(x => `${x.name} (age ${x.age})`) }, list, hallsLost, fallen: e.fallen, profile: e.profile, ev, errors, empireLog: eb.log };
}

if ((process.argv[1] || '').split(String.fromCharCode(92)).join('/').endsWith('tools/r5-run.mjs')) {
  const r = await runR5({ mins: +flag('--mins', 150), seed: +flag('--seed', 3), profile: flag('--profile', 'gatherers'), cap: +flag('--cap', 12) });
  for (const row of r.rows) console.log(JSON.stringify(row));
  console.log('ages', JSON.stringify(r.ages));
  console.log('researched', r.researched.length, JSON.stringify(r.levels));
  console.log(JSON.stringify({ secs: r.secs, gameMins: r.gameMins, worstStepMs: r.worstStepMs, capAt: r.capAt, unlocks: r.unlocks, hallsLost: r.hallsLost, fallen: r.fallen, profile: r.profile, power: r.power, errors: r.errors }));
  console.log(r.empireLog.slice(-25).join('\n'));
  if (flag('--json', null)) writeFileSync(flag('--json'), JSON.stringify(r, null, 1));
  if (r.errors.length) process.exitCode = 1;
}
