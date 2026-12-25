// Cairnhollow — what people decide and do (pure, PLAN §2.3–2.6). Orders, not steering: the player marks work and
// paints rooms; everyone picks what to do from their needs, their skills, the danger near them and their stats.
//   runPerson(S, p)   one sim step for one person (move along the path, work on the task, or decide a new one)
import { W, D, H, KIND, HOSTILE, FL, F, M, MAT, xOf, yOf, zOf, idx , LAYER } from './consts.js';
import { standable, CARD } from './world.js';
import { findPath } from './path.js';
import { think } from './mind.js';
import { roomQuality } from './rooms.js';
import { S_HELP } from './sim.js';
import { isElder } from './life.js';
import { maybeMasterwork, artefactOf, tell } from './artefacts.js';
import { millBonus, hotForge } from './works.js';
import { runEngine, manBallista } from './siege.js';

export const hourOf = S => (S.day % 1) * 24;
export const isNight = S => { const h = hourOf(S); return h >= 22 || h < 6; };
export const isWinter = S => Math.floor(S.day / 6) % 4 === 3;
export const isEvening = S => { const h = hourOf(S); return h >= 17 && h < 23; };
const dist = (a, b) => Math.hypot(xOf(a) - xOf(b), zOf(a) - zOf(b)) + Math.abs(yOf(a) - yOf(b)) * 2;
const near = (a, b, r) => dist(a, b) <= r;

export function log(S, text, kind = 'info', cell = -1, who = 0) {
  S.log.push({ day: S.day, text, kind, cell, who }); if (S.log.length > 160) S.log.shift(); S.newLog.push(S.log[S.log.length - 1]);
  // the season's weighty lines, for the chronicle (js/sim/chronicle.js)
  if (kind !== 'info' && kind !== 'visitor') { (S.logAll ||= []).push({ n: S.logCount = (S.logCount || 0) + 1, day: S.day, text, kind }); if (S.logAll.length > 300) S.logAll.shift(); }
}
export function fx(S, t, cell, extra = {}) { S.fx.push({ t, cell, ...extra }); }

// ------------------------------------------------------------------ getting there
/** Walk toward any cell isGoal accepts; false when no way exists. */
export function goTo(S, p, isGoal, to = -1, maxNodes = 7000) {
  const path = findPath(S.g, p.cell, isGoal, { treeAt: S.treeAt, to, maxNodes });
  if (!path) return false;
  p.path = path; p.prog = 0;
  return true;
}
const adjacentTo = (S, c) => { const out = new Set(); const x = xOf(c), y = yOf(c), z = zOf(c); for (const [dx, dz] of CARD) { const nx = x + dx, nz = z + dz; if (nx >= 0 && nz >= 0 && nx < W && nz < D) out.add(idx(nx, y, nz)); } return out; };

export function setTask(p, task) { p.task = task; p.path = null; p.prog = 0; }
function done(S, p) {
  if (p.task?.order) { const o = S.orderById.get(p.task.order); if (o && o.taker === p.id) o.taker = 0; }
  p.task = null; p.path = null;
}

// ------------------------------------------------------------------ the step
export function runPerson(S, p) {
  if (p.gone) return;
  if (p.down > 0) { p.down--; if (!p.down) { p.hp = Math.max(p.hp, Math.round(p.maxHp * 0.35)); think(S, p, 'was_hurt'); } return; }
  // burning / lava / deep water at your feet: hurt, and get out
  const here = p.cell;
  if (here >= 0) {
    if (S.g.fire[here] && S.tick % 10 === 0) { hurt(S, p, 2, null); think(S, p, 'burnt'); }
    if (S.g.fkind[here] === F.LAVA && S.g.fluid[here]) { hurt(S, p, 6, null); }
    if (S.g.fkind[here] === F.WATER && S.g.fluid[here] >= 2 && S.tick % 50 === 0) think(S, p, 'wet_feet');
  }
  if (p.cool > 0) p.cool--;
  // moving along the path
  if (p.path && p.path.length) {
    const next = p.path[0];
    if (!standable(S.g, next, S.treeAt)) { p.path = null; p.prog = 0; return; }   // the way changed: think again next step
    const slow = (S.g.fkind[next] === F.WATER && S.g.fluid[next] ? 1 + S.g.fluid[next] * 0.4 : 1) * (yOf(next) !== yOf(p.cell) ? 1.6 : 1) * (Math.abs(xOf(next) - xOf(p.cell)) + Math.abs(zOf(next) - zOf(p.cell)) > 1 ? 1.41 : 1);
    const speed = S.T.walkSpeed * (p.hp < p.maxHp * 0.5 ? 0.6 : 1) * (p.task?.run ? 1.6 : 1) * (p.kind === KIND.LURKER ? 1.1 : 1) * (p.kind === KIND.ENGINE ? 0.4 : 1);
    p.prog += speed / slow;
    p.facing = Math.atan2(xOf(next) - xOf(p.cell), zOf(next) - zOf(p.cell));
    if (p.prog >= 1) { p.prog = 0; p.from = p.cell; p.cell = next; p.path.shift(); }
    // look out for trouble on the way
    if (S.tick % 5 === p.id % 5) watch(S, p);
    return;
  }
  if (p.kind === KIND.ENGINE) return runEngine(S, p, S.siegeApi);
  if (S.tick % 5 === p.id % 5 && watch(S, p)) return;
  if (!p.task) { decide(S, p); return; }
  perform(S, p);
}

// ------------------------------------------------------------------ danger: fight or flee (courage decides)
function enemiesOf(S, p) {
  const hostile = HOSTILE.has(p.kind);
  return S.people.filter(q => !q.gone && !q.down && q.cell >= 0 && (hostile ? (!HOSTILE.has(q.kind) && !q.child && (q.kind !== KIND.VISITOR || q.fights)) : HOSTILE.has(q.kind)));
}
function nearestEnemy(S, p, r) { let best = null, bd = r; for (const q of enemiesOf(S, p)) { const d = dist(p.cell, q.cell); if (d < bd) { bd = d; best = q; } } return best; }
const isSoldier = p => p.squad > 0 || p.kind === KIND.MERC;

function watch(S, p) {
  if (HOSTILE.has(p.kind)) return false;
  const t = p.task?.type;
  // fire right here: step away
  if (S.g.fire[p.cell] && t !== 'flee') { flee(S, p, p.cell, 4); think(S, p, 'saw_fire'); return true; }
  const e = nearestEnemy(S, p, isSoldier(p) ? 16 : 7);
  if (!e) return false;
  p.needs.safety = Math.max(0, p.needs.safety - 12);
  if (t === 'fight' || t === 'flee' || t === 'man') return false;   // a soldier at a ballista stays at it
  const brave = !p.child && (isSoldier(p) || (p.kind === KIND.CITIZEN && p.stats.courage >= 8 && p.hp > p.maxHp * 0.6) || (p.kind === KIND.VISITOR && p.adventurer && p.stats.courage >= 6));
  if (brave) { if (p.kind === KIND.VISITOR) p.fights = true; done(S, p); setTask(p, { type: 'fight', target: e.id, run: true }); if (!isSoldier(p) && !p.stoodGround) { p.stoodGround = true; log(S, `${p.short} grabbed a pick and stood their ground.`, 'fight', p.cell, p.id); } return true; }
  done(S, p); flee(S, p, e.cell, 10); think(S, p, 'danger'); return true;
}

function flee(S, p, from, far) {
  setTask(p, { type: 'flee', t: 60, run: true });
  goTo(S, p, c => dist(c, from) >= far && !S.g.fire[c], -1, 3000);
}

// ------------------------------------------------------------------ combat
export function hurt(S, p, dmg, by) {
  if (p.down || p.gone) return;
  p.hp -= dmg;
  fx(S, 'hit', p.cell, { who: p.id });
  if (p.hp > 0) return;
  p.hp = 0;
  if (HOSTILE.has(p.kind)) { p.gone = true; p.dead = true; fx(S, p.kind === KIND.ENGINE ? 'collapse' : 'fall', p.cell, { who: p.id }); if (p.warden) S.claimVault?.();
    if (p.kind === KIND.ENGINE) { log(S, `The ${p.name.toLowerCase()} is smashed${by ? ` (by ${by.short})` : ''}!`, 'good', p.cell); S.fame += 2; S.sound.push('quake.rumble'); } else S.sound.push('death.humanoid'); return; }
  // calm mode: nobody dies; normal: a person who falls with no friend near may not get up
  const alone = !S.people.some(q => q !== p && !q.gone && !HOSTILE.has(q.kind) && !q.down && near(q.cell, p.cell, 6));
  if (S.mode === 'normal' && alone && !p.child && S.rng.chance(0.35)) {
    p.gone = true; p.dead = true; fx(S, 'fall', p.cell, { who: p.id });
    log(S, `${p.name} has died.`, 'bad', p.cell, p.id);
    if (p.kind === KIND.CITIZEN) (S.remembered ||= []).push({ id: p.id, name: p.name, short: p.short, race: p.race, age: Math.round(p.age), day: S.day, how: 'battle' });
    for (const q of S.people) if (q.kind === KIND.CITIZEN && q.rel[p.id]?.warmth > 10) think(S, q, 'friend_died', p.short);
    if (p.partner) { const q = S.people.find(x => x.id === p.partner); if (q) q.partner = 0; }
    return;
  }
  p.down = Math.round(S.T.dayTicks * (S.mode === 'calm' ? 0.12 : 0.2));
  done(S, p);
  fx(S, 'fall', p.cell, { who: p.id });
  log(S, `${p.short} is down${by ? ` (struck by ${by.short})` : ''}.`, 'bad', p.cell, p.id);
  for (const q of S.people) if (q.kind === KIND.CITIZEN && q !== p && q.rel[p.id]?.warmth > 15) think(S, q, 'friend_hurt', p.short);
}

function strike(S, a, b) {
  if (a.cool > 0) return;
  a.cool = S.T.attackEvery;
  a.facing = Math.atan2(xOf(b.cell) - xOf(a.cell), zOf(b.cell) - zOf(a.cell));
  a.swing = S.tick;
  const wA = artefactOf(S, a)?.type === 'weapon' ? 2 : 0;
  const skA = a.skills.fighting + (isSoldier(a) ? 2 : 0) + (a.armed ? 2 : 0) + wA + (a.kind === KIND.LURKER ? 3 : 0), skB = b.skills.fighting + (isSoldier(b) ? 2 : 0) + (b.armed ? 2 : 0);
  const p = S.T.hitChance + (skA - skB) * 0.035;
  S.sound.push('melee.swing');
  if (S.rng.next() < p) {
    const dmg = Math.max(1, 3 + Math.round(S.rng.next() * 3) + Math.round(skA / 3) + (a.kind === KIND.MERC ? 1 : 0) + (a.armed ? 2 : 0) + wA - (b.armed ? 2 : 0));
    hurt(S, b, dmg, a); S.sound.push('melee.hit');
    if (!HOSTILE.has(a.kind) && b.gone) { const art = artefactOf(S, a); if (art && art.type === 'weapon' && (art.kills = (art.kills || 0) + 1) <= 3) tell(S, art, `${a.short} struck down ${b.kind === KIND.BEAST ? 'a wolf' : b.kind === KIND.LURKER ? 'a deep lurker' : 'a raider'} with it on day ${Math.floor(S.day) + 1}.`); think(S, a, 'fought_well'); a.skills.fighting = Math.min(10, a.skills.fighting + 0.3); }
  }
}

// ------------------------------------------------------------------ choosing what to do
function decide(S, p) {
  if (HOSTILE.has(p.kind)) return decideHostile(S, p);
  if (p.kind === KIND.VISITOR) return decideVisitor(S, p);
  if (p.leaving) { setTask(p, { type: 'leave' }); if (!goTo(S, p, c => c === S.g.spots.roadEast || c === S.g.spots.roadWest)) p.gone = true; return; }
  if (p.child) return decideChild(S, p);
  const N = p.needs, st = S.stock;
  // soldiers on duty in a raid
  // a soldier without gear takes a set from the stores
  if (isSoldier(p) && !p.armed && S.stock.gear > 0) { S.stock.gear--; p.armed = true; p.maxHp += 10; p.hp += 10; think(S, p, 'new_gear'); }
  if (isSoldier(p) && S.threat && ballistaTask(S, p)) return;
  if (isSoldier(p) && S.threat) { const e = nearestEnemy(S, p, 40); if (e) { setTask(p, { type: 'fight', target: e.id, run: true }); return; } }
  if (isSoldier(p) && p.squad) { const sq = S.squads.find(s => s.id === p.squad); if (sq?.station >= 0 && S.threat && !near(p.cell, sq.station, 2)) { setTask(p, { type: 'guard', t: 80 }); if (goTo(S, p, c => near(c, sq.station, 1.5), sq.station)) return; } }
  if (p.hp < p.maxHp * 0.5) { if (sleepTask(S, p, true)) return; }
  if (N.food < 30 && st.meals + st.crops >= 1 && eatTask(S, p)) return;
  if (N.drink < 30 && st.drink >= 1 && drinkTask(S, p)) return;
  if (N.rest < 20 || (isNight(S) && N.rest < 75)) { if (sleepTask(S, p)) return; }
  if (N.food < 30 || N.drink < 30) { /* nothing in the stores: the thought says so */ if (N.drink < 30 && st.drink < 1) think(S, p, p.race === 'dwarf' ? 'no_ale' : 'thirsty'); if (N.food < 30 && st.meals + st.crops < 1) think(S, p, 'hungry'); }
  if (N.food < 55 && st.meals + st.crops >= 1 && S.rng.chance(0.1) && eatTask(S, p)) return;
  if (N.drink < 55 && st.drink >= 1 && S.rng.chance(0.1) && drinkTask(S, p)) return;
  if (isEvening(S) && N.fun < 70 && S.rng.chance(0.5) && funTask(S, p)) return;
  if (orderTask(S, p)) return;
  if (roomWork(S, p)) return;
  if (N.fun < 50 && funTask(S, p)) return;
  if (N.faith < 45 && prayTask(S, p)) return;
  idleTask(S, p);
}

const skillFor = { dig: 'mining', stairs: 'mining', build: 'building', wall: 'building', roof: 'building', door: 'building', gate: 'building', floodgate: 'building', cut: 'woodcutting', remove: 'building' };
function orderTask(S, p) {
  if (isSoldier(p) && p.kind === KIND.MERC) return false;
  let best = null, bs = -1e9;
  for (const o of S.orders) {
    if (o.taker || o.blockedUntil > S.tick || o.wait) continue;
    if (o.type === 'build' && !canAfford(S, S.data.furniture.items[o.kind]?.cost)) continue;
    if (o.type === 'wall' && !canAfford(S, S_HELP.wallCost(o.mat || 11))) continue;
    if (o.type === 'roof' && S.stock.wood < 1) continue;
    if ((o.type === 'gate' && S.stock.stone < 2) || (o.type === 'floodgate' && !canAfford(S, { stone: 2, ore: 1 }))) continue;
    if (o.type === 'door' && S.stock.wood < 1) continue;
    const sk = p.skills[skillFor[o.type]] || 0;
    const score = sk * 2.5 - dist(p.cell, o.cell) * 0.35 + (p.pin && skillFor[o.type] === p.pin ? 20 : 0) - (o.type === 'cut' ? 2 : 0) + (o.prio || 0) * 6;
    if (score > bs) { bs = score; best = o; }
  }
  if (!best) return false;
  const goal = standGoal(S, best);
  setTask(p, { type: 'order', order: best.id, t: 0 });
  best.taker = p.id;
  if (!goTo(S, p, goal, best.cell)) { best.taker = 0; best.blockedUntil = S.tick + 120; best.unreachable = (best.unreachable || 0) + 1; p.task = null; return false; }
  best.unreachable = 0;
  return true;
}
/** Where one stands to do an order: beside the rock you dig, on the floor you build on, beside the tree. */
function standGoal(S, o) {
  // a roof is built from the floor under it (or beside it)
  if (o.type === 'roof') { const below = o.cell - LAYER, adj = adjacentTo(S, below); return c => c === below || adj.has(c); }
  if (o.type === 'stairs' || o.type === 'build' || o.type === 'remove' || o.type === 'door' || o.type === 'gate' || o.type === 'floodgate') { const adj = adjacentTo(S, o.cell); return c => c === o.cell || adj.has(c); }
  const adj = adjacentTo(S, o.cell);
  // dig: from beside it, or from the cell above (digging down into a channel) when that is open
  return c => adj.has(c) || (o.type === 'dig' && c === o.cell + LAYER);
}

export function canAfford(S, cost) { if (!cost) return true; for (const [k, v] of Object.entries(cost)) if ((S.stock[k] || 0) < v) return false; return true; }
export function pay(S, cost) { if (!cost) return; for (const [k, v] of Object.entries(cost)) S.stock[k] = (S.stock[k] || 0) - v; }

const roomsOf = (S, kind, works = true) => S.rooms.filter(r => r.kind === kind && (!works || r.works));
function roomGoal(S, room, free = false) { const set = new Set(room.cells); return c => set.has(c) && (!free || !S.people.some(q => q.cell === c && q.task)); }
function nearestRoom(S, p, kind) { let best = null, bd = 1e9; for (const r of roomsOf(S, kind)) { const d = dist(p.cell, r.cells[0]); if (d < bd) { bd = d; best = r; } } return best; }

function eatTask(S, p) {
  const room = nearestRoom(S, p, 'dining');
  setTask(p, { type: 'eat', t: 30, room: room?.id || 0 });
  if (room && goTo(S, p, roomGoal(S, room), room.cells[0])) return true;
  p.path = null; return true;   // eat where you stand
}
function drinkTask(S, p) {
  const room = nearestRoom(S, p, 'tavern') || nearestRoom(S, p, 'dining');
  setTask(p, { type: 'drink', t: 20, room: room?.id || 0 });
  if (room) goTo(S, p, roomGoal(S, room), room.cells[0]);
  return true;
}
function sleepTask(S, p, hurtRest = false) {
  // a hurt person goes to the infirmary first
  let bed = null;
  if (hurtRest) { const inf = roomsOf(S, 'infirmary'); for (const r of inf) for (const c of r.cells) { const it = S.items.get(S.itemAt.get(c)); if (it?.kind === 'bed' && it.built && !bedTaken(S, it, p)) { bed = it; break; } } }
  if (!bed && p.bed) { const it = S.items.get(p.bed); if (it?.built) bed = it; else p.bed = 0; }
  if (!bed) bed = claimBed(S, p);
  setTask(p, { type: 'sleep', bed: bed?.id || 0, hurt: hurtRest });
  if (bed) { if (goTo(S, p, c => c === bed.cell, bed.cell)) return true; }
  // the floor, somewhere quiet near the others
  const room = nearestRoom(S, p, 'dormitory') || nearestRoom(S, p, 'hall');
  if (room) goTo(S, p, roomGoal(S, room), room.cells[0]);
  return true;
}
function bedTaken(S, it, p) { return S.people.some(q => q !== p && !q.gone && q.task?.type === 'sleep' && q.task.bed === it.id); }
/** A free bed: bedrooms first (claimed for good), then dormitories (shared). Couples share a bedroom. */
export function claimBed(S, p) {
  const room = it => S.rooms.find(r => r.id === it.room);
  const owners = new Map(); for (const q of S.people) if (q.bed && !q.gone) owners.set(q.bed, q);
  const partner = p.partner && S.people.find(q => q.id === p.partner && q.bed);
  if (partner) { const pr = room(S.items.get(partner.bed) || {}); if (pr?.kind === 'bedroom') { for (const c of pr.cells) { const it = S.items.get(S.itemAt.get(c)); if (it?.kind === 'bed' && it.built && !owners.has(it.id)) { p.bed = it.id; return it; } } } }
  let best = null, bs = -1;
  for (const it of S.items.values()) {
    if (it.kind !== 'bed' || !it.built || owners.has(it.id)) continue;
    const r = room(it); if (!r || r.kind === 'inn' || r.kind === 'infirmary') continue;
    const s = (r.kind === 'bedroom' ? 100 : r.kind === 'dormitory' ? 20 : 5) + (r.quality || 0);
    if (s > bs) { bs = s; best = it; }
  }
  if (best && room(best)?.kind === 'bedroom') p.bed = best.id;
  return best;
}
function funTask(S, p) {
  const room = nearestRoom(S, p, 'tavern') || nearestRoom(S, p, 'hall') || nearestRoom(S, p, 'dining');
  if (!room) return false;
  setTask(p, { type: 'fun', t: 140 + S.rng.int(0, 60), room: room.id });
  return goTo(S, p, roomGoal(S, room), room.cells[0]) || (p.task = null, false);
}
function prayTask(S, p) {
  const room = nearestRoom(S, p, 'temple');
  if (!room) { if (p.needs.faith < 30) think(S, p, 'no_shrine'); return false; }
  setTask(p, { type: 'pray', t: 90, room: room.id });
  return goTo(S, p, roomGoal(S, room), room.cells[0]) || (p.task = null, false);
}
function idleTask(S, p) {
  const social = S.rooms.filter(r => r.works && S.data.rooms.kinds[r.kind]?.social);
  setTask(p, { type: 'idle', t: 50 + S.rng.int(0, 80) });
  if (social.length && S.rng.chance(0.6)) { const r = S.rng.pick(social); goTo(S, p, roomGoal(S, r), r.cells[0], 3000); return; }
  // stroll a few tiles
  const x = xOf(p.cell), y = yOf(p.cell), z = zOf(p.cell), tx = x + S.rng.int(-4, 4), tz = z + S.rng.int(-4, 4);
  if (tx >= 0 && tz >= 0 && tx < W && tz < D) goTo(S, p, c => c === idx(tx, y, tz), idx(tx, y, tz), 400);
}

/** Room work: the best job among the rooms that can run now (inputs in the stores, someone to serve). */
const JOBS = { farm: 'farming', brew: 'brewing', cook: 'cooking', craft: 'crafting', smith: 'crafting', serve: 'serving', music: 'music', heal: 'healing', train: 'fighting' };
function roomWork(S, p) {
  const st = S.stock, cap = S.cap;
  const options = [];
  const busy = (room, job) => S.people.filter(q => q !== p && q.task?.type === 'work' && q.task.room === room.id && q.task.job === job).length;
  for (const room of S.rooms) {
    if (!room.works) continue;
    const K = S.data.rooms.kinds[room.kind];
    let job = K.job;
    if (!job) continue;
    if (job === 'farm' && busy(room, job) >= Math.ceil(room.cells.length / 6)) continue;
    if (job === 'farm' && isWinter(S) && room.cells.some(c => yOf(c) > S.g.top[zOf(c) * W + xOf(c)])) continue;   // grain under the sky sleeps through winter
    const pop = S.people.filter(q => !q.gone && !HOSTILE.has(q.kind)).length;
    if (job === 'brew' && (st.crops < 2 || st.drink >= cap.drink || busy(room, job) || (st.drink >= Math.max(20, pop * 4) && st.crops < 30))) continue;
    if (job === 'cook' && (st.crops < 1 || st.meals >= cap.meals || busy(room, job) || (st.meals >= Math.max(20, pop * 4) && st.crops < 30))) continue;
    if (job === 'craft' && ((st.stone < 2 && st.wood < 2) || st.goods >= cap.goods || busy(room, job))) continue;
    if (job === 'smith' && (st.ore < 2 || (st.wood < 1 && !hotForge(S, room)) || busy(room, job) || st.gear >= 2 + S.people.filter(q => !q.gone && (q.squad || q.kind === KIND.MERC) && !q.armed).length)) continue;
    if (job === 'serve') {
      const guests = S.people.some(q => q.kind === KIND.VISITOR && !q.gone);
      if (busy(room, 'serve') === 0 && guests) options.push([room, 'serve']);
      if (isEvening(S) && p.skills.music >= 3 && !S.people.some(q => q.task?.job === 'music' && q.task.room === room.id)) options.push([room, 'music']);
      continue;
    }
    if (job === 'heal' && (!S.people.some(q => !q.gone && q.hp < q.maxHp * 0.7 && !HOSTILE.has(q.kind)) || busy(room, job))) continue;
    if (job === 'train' && !isSoldier(p)) continue;
    options.push([room, job]);
  }
  if (!options.length) return false;
  let best = null, bs = -1e9;
  for (const [room, job] of options) {
    const s = (p.skills[JOBS[job]] || 0) * 2 + (p.pin === JOBS[job] ? 25 : 0) - dist(p.cell, room.cells[0]) * 0.2 + (job === 'train' ? 6 : 0) + (job === 'farm' && st.crops < 10 ? 6 : 0) + (job === 'brew' && st.drink < 8 ? 6 : 0) + (job === 'cook' && st.meals < 8 ? 4 : 0);
    if (s > bs) { bs = s; best = [room, job]; }
  }
  const [room, job] = best;
  setTask(p, { type: 'work', room: room.id, job, t: Math.round(S.T.workTime * (job === 'smith' && hotForge(S, room) ? 0.6 : 1)) });
  return goTo(S, p, roomGoal(S, room), room.cells[0]) || (p.task = null, false);
}

// ------------------------------------------------------------------ doing it
function perform(S, p) {
  const t = p.task, st = S.stock;
  switch (t.type) {
    case 'order': return doOrder(S, p, t);
    case 'eat': {
      if (--t.t > 0) return;
      const room = S.rooms.find(r => r.id === t.room);
      if (st.meals >= 1) st.meals--; else if (st.crops >= 1) { st.crops--; think(S, p, 'ate_raw'); } else { done(S, p); return; }
      p.needs.food = 100;
      if (room && room.cells.includes(p.cell)) think(S, p, 'ate_table'); else think(S, p, 'ate_floor');
      if (S.rng.chance(0.2)) think(S, p, 'ate_liked', p.likes.food);
      return done(S, p);
    }
    case 'drink': {
      if (--t.t > 0) return;
      if (st.drink >= 1) { st.drink--; p.needs.drink = 100; if (p.race === 'dwarf') think(S, p, 'drank_ale'); }
      return done(S, p);
    }
    case 'sleep': {
      p.needs.rest = Math.min(100, p.needs.rest + 100 / (S.T.dayTicks * 0.28));
      if (t.hurt || p.hp < p.maxHp) { const inf = S.rooms.find(r => r.kind === 'infirmary' && r.cells.includes(p.cell)); const healer = inf && S.people.some(q => q.task?.job === 'heal' && q.task.room === inf.id); p.hp = Math.min(p.maxHp, p.hp + (healer ? 0.06 : inf ? 0.03 : 0.015)); if (healer && p.hp >= p.maxHp) think(S, p, 'healed'); }
      if (!t.started) { t.started = true; sleptThought(S, p, t); }
      if (p.needs.rest >= 100 && (!t.hurt || p.hp >= p.maxHp * 0.9) && (!isNight(S) || p.needs.rest >= 100)) done(S, p);
      return;
    }
    case 'work': return doWork(S, p, t);
    case 'fun': {
      p.needs.fun = Math.min(100, p.needs.fun + 0.6);
      if (S.rng.chance(0.004) && st.drink >= 1 && p.needs.drink < 85) { st.drink--; p.needs.drink = 100; }
      if (--t.t > 0) return;
      const bard = S.people.find(q => q.task?.job === 'music' && q.task.room === t.room && q.cell >= 0 && near(q.cell, p.cell, 8));
      if (bard) think(S, p, 'enjoyed_music', bard.short); else if (S.rooms.find(r => r.id === t.room)?.kind === 'tavern') think(S, p, 'fun_tavern');
      return done(S, p);
    }
    case 'pray': { p.needs.faith = Math.min(100, p.needs.faith + 1.2); if (--t.t > 0) return; think(S, p, 'prayed'); return done(S, p); }
    case 'idle': { if (--t.t > 0) return; return done(S, p); }
    case 'man': { const it = S.items.get(t.item); if (!it || !it.built || !S.threat || dist(p.cell, it.cell) > 1.5) return done(S, p); p.facing = it.aim ?? p.facing; manBallista(S, p, it); if (--t.t > 0) return; return done(S, p); }
    case 'play': { p.needs.fun = Math.min(100, p.needs.fun + 0.5); p.needs.social = Math.min(100, p.needs.social + 0.15); if (--t.t > 0) return; if (S.rng.chance(0.3)) think(S, p, 'played'); return done(S, p); }
    case 'learn': {
      const m = S.people.find(q => q.id === t.who && !q.gone);
      if (m && !p.path?.length && !near(p.cell, m.cell, 2.5) && S.tick % 25 === p.id % 25) goTo(S, p, c => near(c, m.cell, 2), m.cell, 2500);
      if (m && near(p.cell, m.cell, 3)) { p.facing = Math.atan2(xOf(m.cell) - xOf(p.cell), zOf(m.cell) - zOf(p.cell)) || p.facing; p.needs.social = Math.min(100, p.needs.social + 0.1); }
      if (--t.t > 0) return; return done(S, p);
    }
    case 'flee': { if (--t.t > 0) return; return done(S, p); }
    case 'guard': { if (--t.t > 0) return; return done(S, p); }
    case 'fight': return doFight(S, p, t);
    case 'leave': { if (!p.path?.length) { p.gone = true; } return; }
    case 'visit': return doVisit(S, p, t);
    case 'raid': return doRaid(S, p, t);
    default: done(S, p);
  }
}

function sleptThought(S, p, t) {
  // a child sleeps in their family's room (no bed of their own needed)
  if (p.child) { const room = S.rooms.find(r => r.cells.includes(p.cell)); if (room?.kind === 'bedroom') think(S, p, 'slept_by_parents'); return; }
  const it = S.items.get(t.bed);
  if (p.cell >= 0 && yOf(p.cell) > S.g.top[zOf(p.cell) * W + xOf(p.cell)]) think(S, p, isWinter(S) ? 'cold_night' : 'under_sky');
  else if (isWinter(S) && S.lights.some(l => yOf(l.cell) === yOf(p.cell) && Math.abs(xOf(l.cell) - xOf(p.cell)) + Math.abs(zOf(l.cell) - zOf(p.cell)) <= 5)) think(S, p, 'warm_hearth');
  if (!it || it.cell !== p.cell) { think(S, p, 'slept_floor'); p.needs.room = Math.max(0, p.needs.room - 20); return; }
  const room = S.rooms.find(r => r.id === it.room);
  if (room && S.g.fkind[p.cell] === F.WATER && S.g.fluid[p.cell]) think(S, p, 'slept_wet');
  if (!room || room.kind === 'dormitory' || room.kind === 'infirmary') { think(S, p, 'slept_dorm'); p.needs.room = Math.min(100, Math.max(p.needs.room, 45)); return; }
  const q = roomQuality(S, room);
  p.needs.room = Math.min(100, 50 + q.score);
  if (q.score < 14) think(S, p, 'slept_cramped'); else if (q.tier === 'Grand') think(S, p, 'slept_grand'); else if (q.tier === 'Fine') think(S, p, 'slept_fine'); else think(S, p, 'slept_own', q.tier.toLowerCase());
}

function doOrder(S, p, t) {
  const o = S.orderById.get(t.order);
  if (!o) return done(S, p);
  const sk = p.skills[skillFor[o.type]] || 0;
  const need = o.type === 'cut' ? S.T.chopTime : (o.type === 'dig' || o.type === 'stairs') ? S.T.digTime * (MAT[S.g.mat[o.type === 'stairs' ? o.cell - LAYER : o.cell]]?.hard || 1) : S.T.buildTime;
  const tool = artefactOf(S, p); const toolK = tool?.type === 'tool' && tool.skill === skillFor[o.type] ? 1.15 : 1;
  o.progress = (o.progress || 0) + (0.6 + sk * 0.08) * (isElder(S, p) ? 0.8 : 1) * toolK / need;
  p.lastJob = o.type === 'cut' ? 'cut' : (o.type === 'dig' || o.type === 'stairs') ? 'dig' : 'build';
  p.facing = Math.atan2(xOf(o.cell) - xOf(p.cell), zOf(o.cell) - zOf(p.cell)) || p.facing;
  if (S.tick % 14 === p.id % 14) fx(S, o.type === 'cut' ? 'chop' : (o.type === 'dig' || o.type === 'stairs') ? 'dig' : 'build', o.cell, { who: p.id });
  if (o.progress < 1) return;
  S.finishOrder(o, p);
  p.skills[skillFor[o.type]] = Math.min(10, sk + 0.05);
  done(S, p);
}

function doWork(S, p, t) {
  const room = S.rooms.find(r => r.id === t.room);
  if (!room || !room.works) return done(S, p);
  const st = S.stock, T = S.T;
  p.lastJob = t.job;
  if (t.job === 'music') { p.needs.fun = Math.min(100, p.needs.fun + 0.2); if (S.tick % 40 === 0) fx(S, 'music', p.cell, { who: p.id }); if (--t.t > 0) return; p.skills.music = Math.min(10, p.skills.music + 0.05); return done(S, p); }
  if (t.job === 'serve') { if (--t.t > 0) return; return done(S, p); }
  if (t.job === 'train') { if (S.tick % 30 === 0) fx(S, 'train', p.cell, { who: p.id }); if (--t.t > 0) return; p.skills.fighting = Math.min(10, p.skills.fighting + 0.12); p.needs.fun = Math.min(100, p.needs.fun + 6); return done(S, p); }
  if (t.job === 'heal') { if (--t.t > 0) return; return done(S, p); }
  if (--t.t > 0) { if (S.tick % 30 === p.id % 30) fx(S, 'work', p.cell, { who: p.id, job: t.job }); return; }
  const sk = p.skills[JOBS[t.job]] || 0, tl = artefactOf(S, p), bonus = (0.7 + sk * 0.06) * (isElder(S, p) ? 0.85 : 1) * (tl?.type === 'tool' && tl.skill === JOBS[t.job] ? 1.15 : 1);
  if (t.job === 'farm') { room.grow = (room.grow || 0) + T.farmYield * room.cells.length * (T.workTime / T.dayTicks) * 3 * bonus; const n = Math.floor(room.grow); if (n) { st.crops = Math.min(S.cap.crops, st.crops + n); room.grow -= n; } }
  const mill = millBonus(S);
  if (t.job === 'brew' && st.crops >= 2) { st.crops -= 2; st.drink = Math.min(S.cap.drink, st.drink + Math.round(T.brewYield * bonus * mill)); }
  if (t.job === 'cook' && st.crops >= 1) { st.crops -= 1; st.meals = Math.min(S.cap.meals, st.meals + Math.round(T.cookYield * bonus * mill)); }
  if (t.job === 'craft') { if (st.stone >= 2) st.stone -= 2; else st.wood -= 2; st.goods += 1 + (S.rng.next() < mill - 1 ? 1 : 0); maybeMasterwork(S, p, 'craft'); }
  const lava = t.job === 'smith' && hotForge(S, room);
  if (t.job === 'smith' && st.ore >= 2 && (st.wood >= 1 || lava)) { st.ore -= 2; if (!lava) st.wood -= 1; else think(S, p, 'forged_in_lava'); st.gear = (st.gear || 0) + 1; log(S, `${p.short} forged a set of weapons and armour.`, 'good', p.cell, p.id); S.sound.push('build.done'); maybeMasterwork(S, p, 'smith'); if (lava) maybeMasterwork(S, p, 'smith'); }
  p.skills[JOBS[t.job]] = Math.min(10, sk + 0.05);
  done(S, p);
}

function doFight(S, p, t) {
  const e = S.people.find(q => q.id === t.target);
  if (!e || e.gone || e.down) { const n = nearestEnemy(S, p, isSoldier(p) ? 30 : 8); if (n) { t.target = n.id; p.path = null; return; } return done(S, p); }
  const d = dist(p.cell, e.cell);
  if (d <= 1.5) { p.path = null; strike(S, p, e); return; }
  if (!p.path?.length || S.tick % 15 === 0) { if (!goTo(S, p, c => near(c, e.cell, 1.45), e.cell, 4000)) { done(S, p); } }
}

// ------------------------------------------------------------------ ballistas (R4a)
/** A soldier in a fight goes to a free ballista (nearest, within 30 tiles) and shoots from it. */
function ballistaTask(S, p) {
  const free = [...S.items.values()].filter(it => it.built && it.kind === 'ballista' && !S.people.some(q => q !== p && !q.gone && q.task?.type === 'man' && q.task.item === it.id));
  if (!free.length) return false;
  const it = free.sort((a, b) => dist(p.cell, a.cell) - dist(p.cell, b.cell))[0];
  if (dist(p.cell, it.cell) > 30) return false;
  const adj = adjacentTo(S, it.cell);
  setTask(p, { type: 'man', item: it.id, t: 900, run: true });
  // the crew stands beside it (behind it when it can), never on it
  if (adj.has(p.cell)) return true;
  return goTo(S, p, c => adj.has(c), it.cell) || (p.task = null, false);
}

// ------------------------------------------------------------------ children (R3a)
/** A child eats, sleeps by their family, plays, and follows the parent they learn from. No orders, work or fighting. */
function decideChild(S, p) {
  const N = p.needs, st = S.stock;
  if (N.food < 35 && st.meals + st.crops >= 1 && eatTask(S, p)) return;
  if (N.rest < 25 || (isNight(S) && N.rest < 85)) return childSleep(S, p);
  if (N.fun < 55 || S.rng.chance(0.35)) return playTask(S, p);
  const m = S.people.find(q => q.id === p.mentor && !q.gone && q.cell >= 0 && !q.down);
  if (m && !S.threat) { setTask(p, { type: 'learn', t: 90 + S.rng.int(0, 60), who: m.id }); if (goTo(S, p, c => near(c, m.cell, 2), m.cell, 2500)) return; p.path = null; return; }
  playTask(S, p);
}
function childSleep(S, p) {
  setTask(p, { type: 'sleep', bed: 0 });
  // their family's bedroom (a parent's bed), else the dormitory or hall
  const par = (p.parents || []).map(id => S.people.find(q => q.id === id && !q.gone && q.bed)).find(Boolean);
  const room = par && S.rooms.find(r => r.id === S.items.get(par.bed)?.room) || nearestRoom(S, p, 'dormitory') || nearestRoom(S, p, 'hall');
  if (room) goTo(S, p, roomGoal(S, room), room.cells[0]);
}
function playTask(S, p) {
  setTask(p, { type: 'play', t: 90 + S.rng.int(0, 80) });
  const social = S.rooms.filter(r => r.works && S.data.rooms.kinds[r.kind]?.social && r.kind !== 'tavern');
  if (social.length && S.rng.chance(0.45)) { const r = S.rng.pick(social); if (goTo(S, p, roomGoal(S, r), r.cells[0], 3000)) return; }
  // run about near home (outside when it is day and nothing threatens)
  const x = xOf(p.cell), y = yOf(p.cell), z = zOf(p.cell), tx = x + S.rng.int(-5, 5), tz = z + S.rng.int(-5, 5);
  if (tx >= 0 && tz >= 0 && tx < W && tz < D) goTo(S, p, c => c === idx(tx, y, tz), idx(tx, y, tz), 400);
}

// ------------------------------------------------------------------ visitors (PLAN §2.5)
function decideVisitor(S, p) {
  if (p.leaving) { setTask(p, { type: 'leave' }); if (!goTo(S, p, c => c === p.exit, p.exit)) p.gone = true; return; }
  setTask(p, { type: 'visit', t: 40 });
}
function doVisit(S, p, t) {
  const st = S.stock, N = p.needs;
  const tavern = nearestRoom(S, p, 'tavern');
  if (!tavern) { p.leaving = true; return done(S, p); }
  // a room for the night
  if (!p.rent) {
    const inn = S.rooms.filter(r => r.kind === 'inn' && r.works && !S.people.some(q => q.rent === r.id && !q.gone));
    if (inn.length) {
      inn.sort((a, b) => b.quality - a.quality);
      const r = p.stats.greed >= 7 ? inn[inn.length - 1] : inn[0];
      p.rent = r.id; const price = S.T.roomPrice + Math.round(r.quality / 6);
      p.coins -= price; st.coins += price; S.income.rooms += price;
      think(S, p, 'rented_room', roomQuality(S, r).tier.toLowerCase());
      log(S, `${p.short} rented an inn room for ${price} coins a night.`, 'coin', r.cells[0], p.id);
      S.sound.push('coin');
    } else if (!p.noRoom) { p.noRoom = true; think(S, p, 'no_room'); }
  }
  if ((isNight(S) || N.rest < 25) && p.rent) {
    const r = S.rooms.find(x => x.id === p.rent); const bed = r && [...r.cells].map(c => S.items.get(S.itemAt.get(c))).find(it => it?.kind === 'bed' && it.built);
    if (bed) { setTask(p, { type: 'sleep', bed: bed.id }); if (goTo(S, p, c => c === bed.cell, bed.cell)) return; }
  }
  if (isNight(S) && !p.rent && N.rest < 40) { N.rest = 60; }   // dozes on a bench
  if (N.drink < 60 && st.drink >= 1 && p.coins >= S.T.drinkPrice) {
    const served = S.people.some(q => q.task?.job === 'serve' && !q.gone);
    st.drink--; p.coins -= S.T.drinkPrice; st.coins += S.T.drinkPrice; S.income.drinks += S.T.drinkPrice; N.drink = 100;
    if (!served) think(S, p, 'served_slow'); else think(S, p, 'drank_ale');
    S.sound.push('coin');
  }
  if (N.food < 50 && st.meals >= 1 && p.coins >= 2) { st.meals--; p.coins -= 2; st.coins += 2; S.income.drinks += 2; N.food = 100; think(S, p, 'ate_table'); }
  // sit in the tavern a while
  setTask(p, { type: 'fun', t: 120 + S.rng.int(0, 60), room: tavern.id });
  goTo(S, p, roomGoal(S, tavern), tavern.cells[0]);
}

// ------------------------------------------------------------------ raiders and lurkers (PLAN §2.6)
function decideHostile(S, p) {
  const foe = nearestEnemy(S, p, p.kind === KIND.LURKER ? 14 : p.kind === KIND.BEAST ? 18 : 10);
  if (p.kind === KIND.BEAST && !foe && !p.fleeing) { setTask(p, { type: 'idle', t: 60 }); goTo(S, p, c => near(c, S.g.spots.wagon, 6), S.g.spots.wagon, 8000); p.bored = (p.bored || 0) + 1; if (p.bored > 12) p.fleeing = true; return; }
  if (p.fleeing) { setTask(p, { type: 'leave' }); if (!goTo(S, p, c => c === S.g.spots.roadWest || c === S.g.spots.roadEast || (p.kind === KIND.LURKER && S.g.flags[c] & FL.CAVERN), -1, 6000)) p.gone = true; return; }
  if (foe) { setTask(p, { type: 'fight', target: foe.id, run: true }); return; }
  setTask(p, { type: 'raid' });
  const stores = S.rooms.filter(r => r.kind === 'store' && r.cells.length);
  const goal = stores.length ? roomGoal(S, S.rng.pick(stores)) : (c => near(c, S.g.spots.wagon, 2));
  if (!goTo(S, p, goal, stores.length ? stores[0].cells[0] : S.g.spots.wagon, 8000)) {
    // nowhere to reach (gate shut, walls): a siege waits by its ram for the breach; raiders go for anyone, else give up
    const ram = p.siege && S.people.find(q => q.kind === KIND.ENGINE && !q.gone && q.engine === 'ram');
    if (ram) { setTask(p, { type: 'idle', t: 90 }); goTo(S, p, c => near(c, ram.cell, 3), ram.cell, 6000); return; }
    const anyone = S.people.find(q => !q.gone && !HOSTILE.has(q.kind) && q.kind !== KIND.VISITOR);
    if (!anyone || !goTo(S, p, c => near(c, anyone.cell, 1.45), anyone.cell, 8000)) { setTask(p, { type: 'idle', t: 80 }); p.bored = (p.bored || 0) + 1; if (p.bored > 6) p.fleeing = true; }
  }
}
function doRaid(S, p) {
  const st = S.stock;
  const took = Math.min(st.coins, 6) ;
  st.coins -= took; const food = Math.min(st.meals, 4); st.meals -= food; const ale = Math.min(st.drink, 4); st.drink -= ale;
  if (took + food + ale) log(S, `A ${p.kind === KIND.LURKER ? 'lurker' : 'raider'} took ${[took && `${took} coins`, food && `${food} meals`, ale && `${ale} ale`].filter(Boolean).join(', ')} from the stores.`, 'bad', p.cell, p.id);
  p.loot = (p.loot || 0) + took + food + ale;
  if (p.loot >= 6 || S.rng.chance(0.3)) p.fleeing = true;
  done(S, p);
}
export const _test = { dist, H, M };
