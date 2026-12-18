#!/usr/bin/env node
// R7's long check in node (the real sim, no page): R6's run (an empire bot with its Warrior on seat 0, six hero-only bot seats,
// one of each other class) for N game minutes on Normal, now with the quests and the random events: the hero bots take
// quests from the givers, go after their monsters, carry items to the Captains, help a town under attack and the cargo
// wagon (js/sim/bot.js questThink); the 56 s roll brings obelisks, rats, plague, baby booms and rebel camps. It checks that
// nothing throws and reports the quests (taken / done / failed by type, experience paid), the events (rolled, fired), rebel
// camps, war bands, deserters, levels and the step cost.
//   node prototypes/crownmarch/tools/r7-run.mjs [--mins 30] [--seed 3] [--json tests/shots/r7/run-30min.json]
import { writeFileSync } from 'node:fs';
import { makeSim, STEP } from '../tests/setup.mjs';
import { createEmpireBot, createHeroBot } from '../js/sim/bot.js';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };

export function runR7({ mins = 30, seed = 3, every = 120 } = {}) {
  const { S, seat, W } = makeSim({ hero: true, heroClass: 'warrior', heroType: 'freelancer', seed });
  const eb = createEmpireBot(S, seat, {});
  const home = () => (eb.hall ? [eb.hall.x, eb.hall.z] : S.march.places.crossing.at);
  const bots = [createHeroBot(S, seat, { home })];
  const plan = [['ranger', 'general'], ['necromancer', 'freelancer'], ['monk', 'builder'], ['cleric', 'freelancer'], ['wizard', 'general'], ['trader', 'freelancer']];
  const seats = [seat];
  for (const [cls, type] of plan) {
    const c = S.march.places.crossing.at, k = seats.length;
    const s = S.addSeat({ name: cls, hero: true, heroClass: cls, heroType: type, heroAt: [c[0] + 12 + k * 3, c[1] - 10] });
    seats.push(s);
    bots.push(createHeroBot(S, s, { home: () => S.march.places.crossing.at, reach: 520 }));
    S.seats[s].tp = 300;                 // (a hero player's first trade points: ours, a few potions' worth)
  }
  const ev = {}, casts = {}, errors = [], rows = [];
  let worst = 0, picked = 0, bought = 0, mercs = 0, heroDowns = 0, mercsLost = 0;
  const steps = Math.round(mins * 60 / STEP), t0 = Date.now();
  const snap = () => rows.push({ min: Math.round(S.time / 6) / 10, heroes: seats.map(s => { const h = S.heroes.of(s); return h ? `${h.hd.cls} ${h.hd.level}${h.hd.fallen ? ' fallen' : ''} (${h.hd.lives} lives, ${h.hd.bag.filter(Boolean).length} things, ${Math.floor(S.seats[s].tp || 0)} tp)` : null; }), age: W.empire(seat)?.age,
    strength: S.foes.record().strength, units: S.units.length, ground: S.heroes.items.ground.length, simMs: S.stats().simMs });
  try {
    for (let k = 0; k < steps; k++) {
      eb.step(); for (const b of bots) b.step();
      const a = performance.now(); S.step(); worst = Math.max(worst, performance.now() - a);
      for (const e of S.drain()) {
        ev[e.t] = (ev[e.t] || 0) + 1;
        if (e.t === 'cast') casts[e.skill] = (casts[e.skill] || 0) + 1;
        if (e.t === 'item-' && e.by != null) picked++;
        if (e.t === 'bought') bought++;
        if (e.t === 'hiredMerc') mercs++;
        if (e.t === 'heroDown') heroDowns++;
        if (e.t === 'died' && e.why === 'fallen' && S.combat.row(e.kind).merc) mercsLost++;
      }
      if (k % Math.round(every / STEP) === 0 || k === steps - 1) snap();
    }
  } catch (err) { errors.push(err.stack || String(err)); }
  const Q = S.quests, HP = S.happen;
  const quests = { ...Q.totals, byType: Q.totals.byType, done: Q.quests.filter(q => q.state === 'done').length, failed: Q.quests.filter(q => q.state === 'failed').length, open: Q.quests.filter(q => q.state !== 'done' && q.state !== 'failed').length,
    doneByType: Q.quests.filter(q => q.state === 'done').reduce((o, q) => { o[q.type] = (o[q.type] || 0) + 1; return o; }, {}), givers: Q.givers.filter(g => g.quest).length, wandering: Q.givers.filter(g => g.wander).length };
  const events = { ...HP.counts, campsNow: HP.camps.length, campsBurnt: ev.rebelCamp ? Object.values(S.units).filter(u => u.rebelCamp && u.dead).length : 0, campAttacks: ev.campEnd || 0, wagons: ev.wagonEnd || 0, rebelBuilt: ev.rebelBuild || 0, deserted: ev.deserted || 0 };
  return { quests, events, secs: (Date.now() - t0) / 1000, worstStepMs: Math.round(worst * 10) / 10, rows, last: rows[rows.length - 1], casts, picked, bought, mercs, heroDowns, mercsLost, ev, errors, empire: W.empire(seat) ? { age: W.empire(seat).age, fallen: W.empire(seat).fallen, people: W.empire(seat).people } : null };
}

if ((process.argv[1] || '').split(String.fromCharCode(92)).join('/').endsWith('tools/r7-run.mjs')) {
  const r = runR7({ mins: +flag('--mins', 30), seed: +flag('--seed', 3) });
  for (const row of r.rows) console.log(JSON.stringify(row));
  console.log(JSON.stringify({ quests: r.quests, events: r.events }));
  console.log(JSON.stringify({ secs: r.secs, worstStepMs: r.worstStepMs, casts: r.casts, picked: r.picked, bought: r.bought, mercs: r.mercs, heroDowns: r.heroDowns, mercsLost: r.mercsLost, empire: r.empire, errors: r.errors }));
  if (flag('--json', null)) writeFileSync(flag('--json'), JSON.stringify(r, null, 1));
  if (r.errors.length) process.exitCode = 1;
}
