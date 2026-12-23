#!/usr/bin/env node
// R12: the bot players and the March's rhythm, measured. One room on the real room code (server/room.js, the same bots a
// world with bot seats runs: an empire bot + a hero bot per seat, the siege party from an hour in), run as fast as it goes
// for --mins game minutes at --diff (2 = Normal). Every --every game minutes a row; at the end, per seat:
//   - the empire: the minute each age was reached, when its town fell (and what broke its buildings: Keep waves, Rebel war
//     bands, fire), the most soldiers / towers / wall pieces it stood with;
//   - the hero: level by the minute, trade points earned (and from what: selling, quests, pay, the Trader's flow);
//   - the March's own clock beside them: the Regent's Strength, the creep level a lair makes at that Strength (the reference's
//     table index), the age of the units a war band brings — what a player meets at that minute (the "reference's rhythm").
// The pacing report in docs/feel-log.md is written from this. --json writes everything.
//   node prototypes/crownmarch/tools/r12-bots.mjs [--seats 8] [--mins 60] [--diff 2] [--every 5] [--code GROW] [--json out.json]
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { data } from '../tests/setup.mjs';
import { buildMarch } from '../js/sim/march.js';
import { createRoom } from '../server/room.js';
import { creepLevel, pickCreep } from '../js/sim/foes.js';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SEATS = +flag('--seats', 8), MINS = +flag('--mins', 60), EVERY = +flag('--every', 5), OUT = flag('--json', null), DIFF = +flag('--diff', 2), CODE = flag('--code', 'GROW');
const QUIET = args.includes('--quiet');
const M0 = buildMarch(data.spec);
let clock = 0;
const room = createRoom({ code: CODE, M0, data, now: () => clock, opts: { name: 'R12', bots: SEATS, botRole: 'both', care: 'bot', difficulty: DIFF } });
const S = room.S, W = S.works;
room.addStartBots();
const page = { send: () => {}, bin: () => {}, kick: () => {} };
room.watch(page, 0);
page.view = { x: S.march.places.crossing.at[0], z: S.march.places.crossing.at[1], r: 160 };

const SIDE_NAME = { [-1]: 'rebels', [-2]: 'keep', [-3]: 'creeps' };
const min = () => Math.round(S.time / 6) / 10;
const seatN = S.seats.length;
const per = Array.from({ length: seatN }, () => ({ ages: {}, fell: null, lostBy: {}, unitsLostBy: {}, killers: {}, peak: { soldiers: 0, towers: 0, walls: 0, buildings: 0 }, levels: {}, tp: { sold: 0, quest: 0, pay: 0, flow: 0, gift: 0, spent: 0 }, lastTp: 0 }));
const world = { bands: 0, camps: 0, waves: 0, bigs: 0, strength: [] };
// every building a seat had, with its kind and what it last was hit by (the event for a lost building has no hitter: the
// last blow on it is read off the building itself, combat.js damageBuilding sets hitT; we look at foes near it)
const d0 = S.drain;
S.drain = () => {
  const evs = d0();
  for (const e of evs) {
    if (e.t === 'age' && per[e.seat]) per[e.seat].ages[e.age] = min();
    else if (e.t === 'fallen' && per[e.seat]) per[e.seat].fell ??= min();
    else if (e.t === 'levelup' && per[e.seat]) per[e.seat].levels[e.level] ??= min();
    else if (e.t === 'b-' && per[e.seat] && e.why !== 'pulled') { const who = e.why === 'fire' ? 'fire' : e.by != null ? SIDE_NAME[e.by] || 'other' : nearFoe(e.at); per[e.seat].lostBy[who] = (per[e.seat].lostBy[who] || 0) + 1; }
    else if (e.t === 'died' && per[e.seat] && e.why === 'killed') { const k = S.unit(e.by); const who = e.bySeat != null ? SIDE_NAME[e.bySeat] || 'other' : 'other'; per[e.seat].unitsLostBy[who] = (per[e.seat].unitsLostBy[who] || 0) + 1; if (k) per[e.seat].killers[k.kind] = (per[e.seat].killers[k.kind] || 0) + 1; }
    else if (e.t === 'rebelBand') world.bands++;
    else if (e.t === 'rebelCamp' && e.phase === 'up') world.camps++;
    else if (e.t === 'wave') e.army === 'big' ? world.bigs++ : world.waves++;
    else if (e.t === 'tp' && per[e.seat]) per[e.seat].tp.flow += e.n;
    else if (e.t === 'sold' && per[e.seat]) per[e.seat].tp.sold += e.got || 0;
    else if (e.t === 'paid' && per[e.hero]) { per[e.hero].tp.pay += e.tp || 0; per[e.hero].payXp = (per[e.hero].payXp || 0) + (e.xp || 0); }
    else if (e.t === 'bought' && per[e.seat]) per[e.seat].tp.spent += e.price || 0;
    else if (e.t === 'gift' && e.what === 'tp' && per[e.to]) per[e.to].tp.gift += e.n || 0;
    else if (e.t === 'hired' && per[e.seat]) per[e.seat].hired = e.hero;
  }
  return evs;
};
function nearFoe(at) {
  if (!at) return 'other';
  let best = null, bd = 30 * 30;
  for (const u of S.units) if (!u.dead && u.seat < 0) { const d = (u.x - at[0]) ** 2 + (u.z - at[1]) ** 2; if (d < bd) { bd = d; best = u; } }
  return best ? SIDE_NAME[best.seat] || 'other' : 'other';
}
const K = W.town.K;
function seatRow(s) {
  const em = W.emp(s), E = em?.E, bs = [...W.town.buildings.values()].filter(b => b.seat === s && !b.removed);
  const soldiers = S.units.filter(u => u.seat === s && !u.dead && !u.hd && !u.civil && u.kind !== 'worker' && u.kind !== 'wagon').length;
  const towers = bs.filter(b => K[b.kind].tower && !b.site).length, walls = bs.filter(b => K[b.kind].wall && !b.site).length, gates = bs.filter(b => K[b.kind].gate && !b.site).length;
  const h = S.heroes.of(s), P = per[s];
  P.peak.soldiers = Math.max(P.peak.soldiers, soldiers); P.peak.towers = Math.max(P.peak.towers, towers); P.peak.walls = Math.max(P.peak.walls, walls); P.peak.buildings = Math.max(P.peak.buildings, bs.length);
  const hall = bs.find(b => K[b.kind].hall);
  return { s, age: E?.age ?? null, fallen: !!E?.fallen, people: Math.round(E?.citizens || 0), happy: Math.round(E?.happy || 0), gold: Math.round(E?.gold || 0), wood: Math.round(E?.wood || 0),
    hall: hall ? Math.round(hall.life / hall.maxLife * 100) : null, buildings: bs.length, soldiers, towers, walls, gates,
    hero: h ? { lv: h.hd.level, lives: h.hd.lives, cls: h.hd.cls, tp: Math.round(S.seats[s].tp || 0) } : null };
}
// what a player meets at this Strength (the reference's tables): the creep level index, the war band's best unit age
const LAIRS = data.rules.lairs;
/** What the Regent's Strength makes at this minute (the reference's tables): a lair's creeps (table index S, the harder
 *  lairs S + S/2), a war band's Rebels — their level and life — and the wave captains' level (= S). */
function rhythm(St) {
  const lv = k => data.foes[k]?.level ?? null, life = k => data.foes[k]?.life ?? null;
  const ix = creepLevel(St, 0), ixHard = creepLevel(St, 3);
  const creeps = [1, 2, 3, 4, 5].map(t => pickCreep(LAIRS.tables[t], ix)), hard = [1, 2, 3, 4, 5].map(t => pickCreep(LAIRS.tables[t], ixHard));
  const mean = a => Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10;
  const reb = pickCreep(LAIRS.rebels, ix);
  return { index: ix, creepLevel: mean(creeps.map(lv)), creepLife: mean(creeps.map(life)), hardLevel: mean(hard.map(lv)), rebel: reb, rebelLevel: lv(reb), captain: St };
}
const rows = [], r1 = v => Math.round(v * 10) / 10;
let stepSum = 0, stepN = 0, worst = 0;
const t0 = Date.now();
function row() {
  const r = { min: Math.round(S.time / 60), strength: S.foes.strength, rhythm: rhythm(S.foes.strength), bands: world.bands, camps: world.camps, waves: world.waves, bigs: world.bigs,
    foes: S.units.filter(u => !u.dead && u.seat < 0 && !u.guard && !u.keep && (u.band || u.wave)).length,
    stepMs: r1(stepSum / Math.max(1, stepN)), worstMs: Math.round(worst), wall: Math.round((Date.now() - t0) / 1000), seats: [] };
  for (let s = 0; s < seatN; s++) r.seats.push(seatRow(s));
  rows.push(r);
  if (!QUIET) console.log(`${r.min} min  str ${r.strength} (creeps L${r.rhythm.creepLevel}, hard L${r.rhythm.hardLevel}, rebels L${r.rhythm.rebelLevel})  bands ${r.bands} camps ${r.camps} waves ${r.waves}+${r.bigs}  out ${r.foes}  step ${r.stepMs} ms (worst ${r.worstMs})  wall ${r.wall} s\n   ` +
    r.seats.map(x => `${x.s}:${x.fallen ? 'FELL' : 'a' + x.age} ${x.people}p h${x.happy} b${x.buildings} s${x.soldiers} t${x.towers} w${x.walls}${x.hero ? ` H${x.hero.lv}/${x.hero.lives}` : ''}`).join(' | '));
  stepSum = 0; stepN = 0; worst = 0;
}
row();
const steps = MINS * 60 * 20, every = EVERY * 60 * 20;
for (let k = 1; k <= steps; k++) {
  clock += 50;
  const a = performance.now(); room.step(); const ms = performance.now() - a;
  stepSum += ms; stepN++; if (ms > worst) worst = ms;
  if (k % every === 0) row();
}
const last = rows[rows.length - 1];
const summary = {
  seats: SEATS, mins: MINS, difficulty: DIFF, code: CODE,
  fell: per.map((p, s) => ({ s, at: p.fell })).filter(x => x.at != null),
  standing: last.seats.filter(x => !x.fallen && x.age != null).length,
  ages: per.map(p => p.ages), heroLevels: per.map(p => p.levels), lostBy: per.map(p => p.lostBy), unitsLostBy: per.map(p => p.unitsLostBy),
  killers: per.map(p => Object.entries(p.killers).sort((a, b) => b[1] - a[1]).slice(0, 6)), peak: per.map(p => p.peak), tp: per.map(p => ({ ...p.tp, payXp: p.payXp || 0, hired: p.hired ?? null })),
  world,
};
console.log(JSON.stringify(summary, null, 1));
if (OUT) { mkdirSync(dirname(OUT), { recursive: true }); writeFileSync(OUT, JSON.stringify({ ...summary, rows }, null, 1)); }
