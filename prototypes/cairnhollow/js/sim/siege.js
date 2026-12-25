// Cairnhollow — sieges (R4a, PLAN §3). Once a town is known (fame 35 or a village), a goblin warband may camp where the
// road enters the valley and come at dawn with siege engines:
//   battering ram  rolls to the nearest gate, door or built wall and beats it down (cells have hit points)
//   catapult       (from day 30, not on calm) stands off and throws stones: walls and roofs crack, people under them
//                  are hurt, dry things may catch fire
// The defence: shut gates and walls, the squad, and ballistas (House Kit piece) that a soldier mans to shoot bolts at
// engines and raiders. Soldiers can also hack an engine down. A warband whose fighters are beaten or fled leaves its
// engines (broken up for wood). A siege beaten off is a victory to remember (monuments).
//   siegeReady(S) · siegeSize(S) · spawnSiege(S, api, plan) · runEngine(S, p, api) · manBallista(S, p) · cellHp(S, c)
import { KIND, M, BUILT, S as ST, W, D, N, xOf, yOf, zOf, idx, LAYER } from './consts.js';
import { makePerson } from './people.js';
import { hash } from './rng.js';
import { log, fx, hurt, goTo, setTask } from './ai.js';
import { standable } from './world.js';

export const ENGINES = { ram: { name: 'Battering ram', hp: 70, model: 'ram' }, catapult: { name: 'Siege catapult', hp: 50, model: 'catapult' } };
const dist = (a, b) => Math.hypot(xOf(a) - xOf(b), zOf(a) - zOf(b)) + Math.abs(yOf(a) - yOf(b)) * 2;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Is the town known enough for a siege? */
export function siegeReady(S) { return S.day >= 18 && (S.fame >= 35 || (S.bestRank || 0) >= 2) && !S.threat && !S.pendingRaid && !S.pendingSiege; }
/** The warband: how many fighters and which engines. */
export function siegeSize(S) {
  const n = Math.max(5, Math.round((S.T.raidSize + Math.floor(S.day * S.T.raidGrowth)) * 1.5 * (S.mode === 'calm' ? 0.6 : 1)));
  const engines = ['ram']; if (S.day >= 30 && S.mode !== 'calm') engines.push('catapult');
  return { n, engines };
}

/** How sturdy a cell is (gate, door, built wall, roof). */
export function cellHp(S, c) {
  S.wallHp ||= {};
  if (S.wallHp[c] != null) return S.wallHp[c];
  const st = S.g.struct[c], m = S.g.mat[c];
  return st === ST.GATE ? 60 : st === ST.FLOODGATE ? 60 : st === ST.DOOR ? 24 : m === M.WALL ? 50 : m === M.ROOF ? 14 : m === M.TIMBER || m === M.LIVEWOOD ? 34 : 0;
}
const breakable = (S, c) => S.g.struct[c] === ST.GATE || S.g.struct[c] === ST.DOOR || S.g.struct[c] === ST.FLOODGATE || BUILT.has(S.g.mat[c]);
/** Damage a gate, door or built wall; at 0 it breaks open. → broke? */
export function damageCell(S, api, c, dmg, by) {
  if (!breakable(S, c)) return false;
  const hp = cellHp(S, c) - dmg;
  S.wallHp[c] = hp;
  if (hp > 0) return false;
  delete S.wallHp[c];
  const what = S.g.struct[c] === ST.GATE ? 'gate' : S.g.struct[c] === ST.DOOR ? 'door' : S.g.struct[c] === ST.FLOODGATE ? 'floodgate' : S.g.mat[c] === M.ROOF ? 'roof' : 'wall';
  if (S.g.struct[c]) { S.g.struct[c] = ST.NONE; S.dirty.cells.add(c); }
  if (BUILT.has(S.g.mat[c])) api.setMat(c, M.AIR);
  fx(S, 'collapse', c); S.sound.push('quake.rumble');
  log(S, `The ${by} broke ${what === 'roof' ? 'through a roof' : `through the ${what}`}!`, 'bad', c);
  return true;
}

/** The warband arrives: fighters (siege-minded: they wait for a breach), engines, a camp at the road's end. */
export function spawnSiege(S, api, { n, engines }) {
  const before = new Set(S.people.map(p => p.id));
  api.spawnRaid(n);
  const raiders = S.people.filter(p => !before.has(p.id));
  for (const p of raiders) p.siege = true;
  const from = raiders[0]?.cell ?? S.g.spots.roadWest;
  S.siegeCamp = { cell: from, day: S.day };
  for (const [k, kind] of engines.entries()) {
    const E = ENGINES[kind];
    const p = makePerson(S.data, { seed: hash(S.seed, 'engine', S.nextId + 1), race: 'human', kind: KIND.ENGINE, id: ++S.nextId });
    p.engine = kind; p.model = E.model; p.name = p.short = E.name; p.hp = p.maxHp = E.hp; p.skills.fighting = 0; p.stats.courage = 10;
    p.cell = from; p.from = from; p.cool = 60 + k * 40;
    S.people.push(p);
  }
  S.siegeNow = true;
  log(S, `The warband comes up the valley with ${engines.map(e => 'a ' + ENGINES[e].name.toLowerCase()).join(' and ')}!`, 'fight', from);
  S.sound.push('arena.horn');
}

/** The nearest gate, door or built wall a ram can reach (its stand: a free floor cell beside it). → [target, stand] */
function ramTarget(S, p) {
  let best = null, bd = 1e9;
  for (let c = 0; c < N; c++) {
    if (!breakable(S, c) || S.g.mat[c] === M.ROOF) continue;
    const d = dist(p.cell, c); if (d >= bd) continue;
    for (const [dx, dz] of N4) { const x = xOf(c) + dx, z = zOf(c) + dz; if (x < 0 || z < 0 || x >= W || z >= D) continue; const s = idx(x, yOf(c), z); if (standable(S.g, s, S.treeAt) && !breakable(S, s)) { best = [c, s]; bd = d; break; } }
  }
  return best;
}

/** One engine's step (called from runPerson). */
export function runEngine(S, p, api) {
  if (p.gone || p.down) return;
  if (p.path?.length) return;   // rolling (the shared walker moves it)
  if (p.engine === 'ram') {
    const keep = p.target != null && breakable(S, p.target);
    if (!keep && p.cool > 0) return;
    const t = keep ? [p.target, p.stand] : ramTarget(S, p);
    if (!t) { p.cool = 60; return; }
    [p.target, p.stand] = t;
    if (p.cell !== p.stand) { setTask(p, { type: 'raid' }); if (!goTo(S, p, c => c === p.stand, p.stand, 9000)) { p.target = null; p.cool = 120; } return; }
    p.facing = Math.atan2(xOf(p.target) - xOf(p.cell), zOf(p.target) - zOf(p.cell));
    if (p.cool > 0) return;
    p.cool = 45; p.swing = S.tick;
    fx(S, 'ramhit', p.target, { who: p.id }); S.sound.push('melee.hit');
    if (damageCell(S, api, p.target, S.g.struct[p.target] === ST.DOOR ? 9 : 7, 'battering ram')) p.target = null;
    return;
  }
  // the catapult: stand off within range of the town, then throw
  const home = S.g.spots.wagon;
  if (dist(p.cell, home) > 15) { setTask(p, { type: 'raid' }); if (!goTo(S, p, c => dist(c, home) <= 13, home, 9000)) p.cool = 200; return; }
  if (p.cool > 0) return;
  p.cool = 150 + S.rng.int(0, 40); p.swing = S.tick;
  // what to throw at: people in the open first (soldiers above all), else a wall or roof
  const folk = S.people.filter(q => !q.gone && !q.down && q.cell >= 0 && (q.kind === KIND.CITIZEN || q.kind === KIND.MERC) && !q.child && dist(q.cell, p.cell) <= 18);
  let target = -1;
  if (folk.length && S.rng.chance(0.6)) target = S.rng.pick(folk).cell;
  else { const walls = []; for (let c = 0; c < N; c += 1) if (breakable(S, c) && dist(c, p.cell) <= 18) walls.push(c); if (walls.length) target = S.rng.pick(walls); else if (folk.length) target = S.rng.pick(folk).cell; }
  if (target < 0) return;
  // a stone is not exact
  const off = S.rng.chance(0.45) ? 0 : 1, tx = Math.max(0, Math.min(W - 1, xOf(target) + S.rng.int(-off, off))), tz = Math.max(0, Math.min(D - 1, zOf(target) + S.rng.int(-off, off)));
  const hit = idx(tx, yOf(target), tz);
  p.facing = Math.atan2(xOf(hit) - xOf(p.cell), zOf(hit) - zOf(p.cell));
  fx(S, 'stone', hit, { from: p.cell }); S.sound.push('quake.rumble');
  for (const q of S.people) if (!q.gone && q.cell >= 0 && q.kind !== KIND.ENGINE && dist(q.cell, hit) <= 1.5 && !q.child) hurt(S, q, 7, p);
  damageCell(S, api, hit, 16, 'catapult stone') || damageCell(S, api, hit + LAYER < N ? hit + LAYER : hit, 10, 'catapult stone');
  if (S.rng.chance(0.2)) api.ignite?.(hit);
}

/** A soldier at a ballista: a bolt at the nearest engine (else a raider) in range. → shot? */
export function manBallista(S, p, it) {
  if (p.cool > 0) return false;
  const foes = S.people.filter(q => !q.gone && !q.down && q.cell >= 0 && (q.kind === KIND.ENGINE || q.kind === KIND.RAIDER || q.kind === KIND.LURKER || q.kind === KIND.BEAST));
  const inRange = q => dist(q.cell, it.cell) <= 18;
  const t = foes.filter(q => q.kind === KIND.ENGINE && inRange(q)).sort((a, b) => dist(a.cell, it.cell) - dist(b.cell, it.cell))[0] || foes.filter(inRange).sort((a, b) => dist(a.cell, it.cell) - dist(b.cell, it.cell))[0];
  if (!t) return false;
  p.cool = 70; p.swing = S.tick;
  it.aim = Math.atan2(xOf(t.cell) - xOf(it.cell), zOf(t.cell) - zOf(it.cell)); S.dirty.items = true;
  fx(S, 'bolt', t.cell, { from: it.cell }); S.sound.push('melee.swing');
  if (S.rng.chance(0.82)) hurt(S, t, t.kind === KIND.ENGINE ? 11 : 8, p);
  return true;
}
