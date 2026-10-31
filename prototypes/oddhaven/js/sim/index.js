// The Oddhaven sim. Pure and seeded: no clock, no randomness, no DOM, no network (PLAN rule 8), and it imports nothing
// bare, so the same files run in a module Worker, a Node room and node --test.
//
//   const sim = createSim({ seed, data, town });      new world
//   const sim = createSim({ data, town, save });      from sim.save()
//   sim.tick([commands])                              one tick, 1/4 of a real second at 1x
//   sim.drainEvents()                                 what happened since the last call
// See README-sim.md for the full API and worker.js for the protocol.

import { createClock } from './clock.js';
import { createRoads } from './roads.js';
import { buildPlaces } from './places.js';
import { generateResidents, indexStaff } from './residents.js';
import { personRates, peekNeeds } from './needs.js';
import { wakeUp, checkNeeds, orderArrived, canBeOrdered } from './people.js';
import { stepTraffic, flipCar, clearCar, buildObstacleIndex } from './traffic.js';
import { updateLevels, positionOf } from './levels.js';
import { runBills } from './economy.js';
import { say } from './log.js';
import { controlCommand, releaseAll } from './control.js';
import { hashString } from './rng.js';

export const SAVE_VERSION = 2;

/** A save from before M2: everything new starts empty. */
function upgrade(s) {
  if (s.v === 1) { s.v = 2; s.live = []; s.held = []; s.nextLive = 1; }
  return s;
}

function buildContext(data, town) {
  const k = data.balance, needIds = data.actions.needs;
  const roads = createRoads(town);
  const { places, byBuilding, byTag } = buildPlaces(town, data.buildings.kinds, roads);
  const actions = data.actions.actions.map(a => ({ ...a, refillArr: needIds.map(id => a.refill?.[id] || 0), interruptible: !!a.interruptible }));
  const c = {
    k, d: data, town, roads, places, byBuilding, tags: byTag, needIds,
    clock: createClock(k.clock),
    actionById: Object.fromEntries(actions.map(a => [a.id, a])),
    autoActions: actions.filter(a => a.auto),
    outings: actions.filter(a => a.outing),
    jobById: Object.fromEntries(data.jobs.jobs.map(j => [j.id, j])),
    raceById: Object.fromEntries(data.people.races.map(r => [r.id, r])),
    traitById: Object.fromEntries(data.people.traits.map(r => [r.id, r])),
    quirkById: Object.fromEntries(data.people.quirks.map(r => [r.id, r])),
    feelingIds: data.people.feelings,
    noRefill: new Float64Array(needIds.length),
    carSeats: { ...k.control.carSeats },
    staff: {}, rates: [], bias: [], out: [], s: null,
  };
  c.obstaclesByKey = buildObstacleIndex(c);
  return c;
}

/** Things worked out from a person and never saved: decay rates and personality biases. */
function indexPeople(c) {
  c.rates = c.s.people.map(p => personRates(p, c));
  c.bias = c.s.people.map(p => {
    const b = {};
    const rows = [...p.traits.map(t => c.traitById[t]), ...p.quirks.map(q => c.quirkById[q])];
    for (const r of rows) for (const [tag, v] of Object.entries(r.bias || {})) b[tag] = (b[tag] || 0) + v;
    return b;
  });
  indexStaff(c);
}

function newState(c, seed) {
  const s = {
    v: SAVE_VERSION, townId: c.town.id, seed, rng: seed | 0, t: 0,
    people: [], households: [], cars: [], trips: [], nextTrip: 1,
    slots: c.places.map(() => ({})), obstacles: [], nextObstacle: 1, junctions: {},
    live: [], held: [], nextLive: 1,
    focus: { points: [], party: [] },
    log: [], output: {}, visits: {}, stats: { trips: 0, resets: 0, billsRun: 0 },
  };
  c.s = s;
  generateResidents(c);
  return s;
}

export function createSim({ seed = 1, data, town, save = null }) {
  const c = buildContext(data, town);
  if (save) {
    const parsed = upgrade(typeof save === 'string' ? JSON.parse(save) : save);
    if (parsed.v !== SAVE_VERSION) throw new Error(`save: version ${parsed.v}, this game reads ${SAVE_VERSION}`);
    if (parsed.townId !== town.id) throw new Error(`save: made on town ${parsed.townId}, loaded on ${town.id}`);
    delete parsed.savedAt;
    c.s = parsed;
  } else newState(c, seed);
  indexPeople(c);

  const K = c.k, clock = c.clock;

  function command(cmd) {
    const s = c.s, refuse = why => say(c, 'cmd.refused', { cmd: cmd.kind, why });
    const person = id => s.people[id];
    switch (cmd.kind) {
      case 'focus': s.focus = { points: (cmd.points || []).map(f => ({ x: f.x, z: f.z })), party: [...(cmd.party || [])] }; return;
      case 'order': {
        const p = person(cmd.who), o = cmd.order;
        if (!p || !o) return refuse('no such person');
        if (!canBeOrdered(c, p)) return refuse('queue full');
        if (o.kind === 'use' && !c.actionById[o.action]) return refuse('no such action');
        if (o.place !== undefined && !c.places[o.place]) return refuse('no such place');
        if (o.kind === 'go' && o.place === undefined) return refuse('no such place');
        if (o.kind === 'chat' && !person(o.person)) return refuse('no such person');
        if (o.kind === 'work' && !p.job) return refuse('no job');
        p.orders.push({ ...o });
        orderArrived(c, p);
        return;
      }
      case 'cancelOrders': { const p = person(cmd.who); if (p) p.orders = []; return; }
      case 'autonomy': {
        const h = s.households[cmd.household];
        if (!h || !K.autonomy.levels[cmd.level]) return refuse('no such household or level');
        h.autonomy = cmd.level;
        return;
      }
      case 'flipCar': if (!flipCar(c, cmd.trip)) refuse('no such car'); return;
      case 'clearCar': if (!clearCar(c, cmd.trip)) refuse('no such car'); return;
      case 'placeObstacle': {
        const e = c.roads.edgeById(cmd.edge);
        if (!e) return refuse('no such road');
        const id = s.nextObstacle++;
        s.obstacles = [...s.obstacles, { id, edgeIndex: e.i, pos: cmd.pos ?? e.len / 2, len: cmd.len ?? 12, dir: cmd.dir ?? 0 }];
        say(c, 'obstacle', { id });
        return;
      }
      case 'clearObstacle': s.obstacles = s.obstacles.filter(o => o.id !== cmd.id); return;
      default: if (!controlCommand(c, cmd)) refuse('unknown command');
    }
  }

  function tick(commands = []) {
    const s = c.s;
    s.t++;
    const t = s.t;
    for (const cmd of commands) command(cmd);
    if (t % K.levels.everyTicks === 0) updateLevels(c);
    stepTraffic(c);
    const l0 = K.levels.l0CheckTicks, l1 = K.levels.l1CheckTicks, people = s.people;
    for (let i = 0; i < people.length; i++) {
      const p = people[i];
      if (p.lv < 2 && (t + i) % (p.lv === 0 ? l0 : l1) === 0) checkNeeds(c, p);
      if (p.wake <= t) wakeUp(c, p);
    }
    if (t % clock.ticksPerDay === (clock.tickAt(1, 0) % clock.ticksPerDay)) {
      if (clock.day(t) % K.economy.billsEveryDays === 0) { runBills(c); s.stats.billsRun++; }
    }
    return s;
  }

  return {
    get state() { return c.s; },
    get context() { return c; },
    clock, tick,
    get t() { return c.s.t; },
    drainEvents() { const e = c.out; c.out = []; return e; },
    hash: () => hashString(JSON.stringify(c.s)),
    save: (now = null) => JSON.stringify({ ...c.s, savedAt: now }),
    /** Run the town forward after time away, background only, capped. */
    catchUp(realMs) {
      releaseAll(c);     // nobody is at the wheel while the town runs on without you
      const max = K.saves.catchUpDays * clock.ticksPerDay;
      const n = Math.min(max, Math.floor(realMs / 1000 * clock.tps));
      const keep = c.s.focus;
      c.s.focus = { points: [], party: [] };
      for (let i = 0; i < n; i++) tick();
      c.s.focus = keep;
      c.out = [];
      return n;
    },
    positionOf: id => positionOf(c, c.s.people[id]),
    needsOf: id => peekNeeds(c, c.s.people[id]),
    routeById: id => c.roads.byId(id),
  };
}
