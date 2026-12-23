#!/usr/bin/env node
// R8's check in node (the real sim, no page): a bot party takes the Black Keep. Two empire seats (each with its hero) and two
// hero-only seats play the March on a difficulty (Easy by default) with the real economy for --mins game minutes (towns,
// ages, research, armies; heroes on the lairs and quests), then their armies and heroes go to the Keep together
// (js/sim/bot.js createSiegeBot: gather short of the Keep's land, push along the way in a stretch at a time through the
// Rebels, up the causeway, through the curtain's gateway and the courtyard, all at the Iron Regent; fall back under a third
// of their strength, gather again with new soldiers) until the Regent falls or --end. Reports the time, the ages, the heroes'
// levels, how far each siege got, the garrison and the Regent's life at their lowest, and the step cost. --power sets the
// tuning value keepPower (1 = the reference's numbers).
//   node prototypes/crownmarch/tools/r8-run.mjs [--mins 60] [--end 110] [--diff 1] [--power 1] [--seed 3] [--json tests/shots/r8/party.json]
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { makeSim, STEP } from '../tests/setup.mjs';
import { createEmpireBot, createHeroBot, createSiegeBot } from '../js/sim/bot.js';
import { townSites } from '../server/room.js';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };

// --save FILE: play the economy to --mins and write the world there (then each --power is a --load of it: one economy, many sieges)
export function runParty({ mins = 60, end = 110, diff = 1, power = 1, seed = 3, every = 300, log = false, armySize = 55, save = null, load = null } = {}) {
  const { S, seat, W } = makeSim({ hero: true, heroClass: 'warrior', heroType: 'freelancer', seed, T: { difficulty: diff, keepPower: load ? 1 : power } });
  const c = S.march.places.crossing.at;
  const s1 = S.addSeat({ name: 'Bryn', empire: true, hero: true, heroClass: 'necromancer', heroType: 'freelancer', heroAt: [c[0] + 14, c[1] - 6] });
  const s2 = S.addSeat({ name: 'Cass', hero: true, heroClass: 'wizard', heroType: 'freelancer', heroAt: [c[0] + 18, c[1] - 10] });
  const s3 = S.addSeat({ name: 'Dara', hero: true, heroClass: 'cleric', heroType: 'freelancer', heroAt: [c[0] + 22, c[1] - 12] });
  const seats = [seat, s1, s2, s3];
  // (a saved world comes in before the bots are made: they hold the town they find)
  const L = load ? JSON.parse(readFileSync(load, 'utf8')) : null;
  if (L) S.loadState(L.sim);
  if (!L) for (const s of [s2, s3]) S.seats[s].tp = 300;
  // (R12: each empire hires one of the hero players, as a player would: the reference's pay in experience and trade points)
  const ebs = [createEmpireBot(S, seat, { army: armySize, hire: () => s2 }), createEmpireBot(S, s1, { army: armySize, home: L ? null : townSites(S)[0], hire: () => s3 })];
  const homeOf = s => () => { const e = ebs[s]; return e?.hall ? [e.hall.x, e.hall.z] : c; };
  const hbs = [createHeroBot(S, seat, { home: homeOf(0) }), createHeroBot(S, s1, { home: homeOf(1) }), createHeroBot(S, s2, { reach: 520 }), createHeroBot(S, s3, { reach: 520 })];
  if (load) {
    L.ebs.forEach((st, k) => ebs[k].loadState(st)); L.hbs.forEach((st, k) => hbs[k].loadState(st));
    // the Keep at this power from here on: those standing now made weaker, those who come back armed by the tuning value
    S.setTuning({ keepPower: power });
    for (const u of S.units) if (!u.dead && u.seat < 0 && (u.guard || u.boss || u.called)) { u.maxHp *= power; u.hp = Math.min(u.hp, u.maxHp); u.dmg *= power; u.armour *= power; u.regen *= power; }
  }
  const siege = createSiegeBot(S, seats, { empireBots: ebs, heroBots: hbs, start: mins * 60 });
  const rows = [], errors = [], sieges = [];
  let worst = 0, won = null, atSiege = null, keepKills = 0, lost = 0;
  // (R12: what happened to the party's towns — buildings and soldiers lost by who did it, starving, deserters, a fallen town)
  const SIDE = { [-1]: 'rebels', [-2]: 'keep', [-3]: 'creeps' }, why = { buildings: {}, soldiers: {}, starved: 0, deserted: 0, fell: [] };
  const steps = Math.round(end * 60 / STEP), t0 = Date.now();
  const state = () => ({ min: Math.round(S.time / 6) / 10, ages: ebs.map((e, k) => W.empire(seats[k])?.age ?? null), heroes: seats.map(s => { const h = S.heroes.of(s); return h ? `${h.hd.cls} ${h.hd.level}${h.hd.fallen ? ' fallen' : ''}` : null; }),
    army: S.units.filter(u => seats.includes(u.seat) && !u.dead && !u.hd && !u.civil && u.kind !== 'worker' && u.kind !== 'wagon').length, strength: S.foes.strength,
    garrison: S.foes.keep.spots.filter(s => s.unit && !S.unit(s.unit)?.dead).length, boss: (() => { const b = S.unit(S.foes.keep.boss); return b ? Math.round(1000 * b.hp / b.maxHp) / 10 : 0; })(), siege: siege.report(), simMs: S.stats().simMs });
  try {
    for (let k = 0; k < steps && won == null; k++) {
      for (const b of ebs) b.step(); for (const b of hbs) b.step(); siege.step();
      if (atSiege == null && S.time >= mins * 60) {
        atSiege = state();
        if (save) { mkdirSync(dirname(save), { recursive: true }); writeFileSync(save, JSON.stringify({ sim: S.saveState({ build: 'r8-run' }), ebs: ebs.map(b => b.saveState()), hbs: hbs.map(b => b.saveState()), atSiege })); return { saved: save, atSiege, secs: Math.round((Date.now() - t0) / 1000), errors }; }
      }
      const a = performance.now(); S.step(); worst = Math.max(worst, performance.now() - a);
      for (const e of S.drain()) {
        if (e.t === 'victory') won = { time: e.time, summary: e.summary };
        if (e.t === 'died' && e.why === 'killed' && e.bySeat != null && e.bySeat >= 0 && e.seat < 0) { const u = S.unit(e.id); if (u?.guard || u?.called) keepKills++; }
        if (e.t === 'died' && e.why === 'killed' && e.seat >= 0) { lost++; const k = SIDE[e.bySeat] || 'other'; why.soldiers[k] = (why.soldiers[k] || 0) + 1; }
        if (e.t === 'died' && e.seat >= 0 && e.why === 'starved') why.starved++;
        if (e.t === 'deserted') why.deserted++;
        if (e.t === 'fallen') why.fell.push({ seat: e.seat, min: Math.round(S.time / 6) / 10 });
        if (e.t === 'b-' && e.why !== 'pulled') { const k = e.why === 'fire' ? 'fire' : SIDE[e.by] || 'other'; why.buildings[k] = (why.buildings[k] || 0) + 1; }
      }
      if (k % Math.round(every / STEP) === 0) { const r = state(); rows.push(r); if (log) console.log(JSON.stringify(r)); }
    }
  } catch (err) { errors.push(err.stack || String(err)); }
  const last = state();
  return { diff, power, mins, end, won, atSiege, last, why, siege: siege.report(), siegeLog: siege.log, keepKills, lost, worstStepMs: Math.round(worst), secs: Math.round((Date.now() - t0) / 1000), rows, errors };
}

if ((process.argv[1] || '').split(String.fromCharCode(92)).join('/').endsWith('tools/r8-run.mjs')) {
  const r = runParty({ mins: +flag('--mins', 60), end: +flag('--end', 110), diff: +flag('--diff', 1), power: +flag('--power', 1), seed: +flag('--seed', 3), log: true, save: flag('--save', null), load: flag('--load', null) });
  if (r.saved) { console.log(JSON.stringify(r, null, 1)); process.exit(0); }
  console.log('why', JSON.stringify(r.why));
  console.log(JSON.stringify({ won: r.won ? { time: r.won.time, seats: r.won.summary.seats.map(s => ({ name: s.name, age: s.empire?.ageName, hero: s.hero && `${s.hero.cls} ${s.hero.level}`, kills: s.kills, keepKills: s.keepKills, bossDmg: s.bossDmg, last: s.lastBlow })) } : null, atSiege: r.atSiege, last: r.last, siege: r.siege, keepKills: r.keepKills, lost: r.lost, worstStepMs: r.worstStepMs, secs: r.secs, errors: r.errors }, null, 1));
  console.log(r.siegeLog.join('\n'));
  const out = flag('--json', null);
  if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(r, null, 1)); }
}
