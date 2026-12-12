// Farhaul — the one rules core (docs/haulroad.md §14.1). PURE: no clocks, sockets, storage or Math.random inside; the time
// comes in on every command (`now`, play-time ms) and the random numbers from the world's seed. The browser worker (solo,
// H1b) and the Node co-op server (H19) both drive it with the same messages, so they always agree.
//
//   const sim = createSim(data)              data = { items: data/items.json, tuning: data/tuning.json (or tune.js's live object) }
//   sim.newWorld(opts)                       a fresh state (world.js newWorld)
//   sim.apply(state, command)                → { state, events } — a NEW state; the one passed in is never changed
//   sim.applyInPlace(state, command)         → { state, events } — the same rules, changing `state` itself (the hot path)
//
// Every command: { type, now, player? }. Time first moves to `now` (players wake, wind-ups finish, piles regrow, old sacks
// go), then the command runs. A command that can't run changes nothing and answers { type: 'refused', command, reason }
// (reasonText in text.js turns the reason into words).
//
//   join         { player, name }                     a second player arrives (co-op; their character comes with them later, H20)
//   tick         {}                                   only moves time
//   move         { at: [x, y, z] }                    where the player stands (the page walks; the sim records)
//   chop         { tree, hp, at, radius? }            one swing of the belt's axe at a Realm Kit tree
//   mine         { pile, kind, at, radius? }          one swing of the belt's pick at a rock pile (kind: stone | iron)
//   pickup       { drop }                             a drop within reach into the bag (what doesn't fit stays on the ground)
//   bagMove      { from: { c, i }, to: { c, i }, n? } drag a stack (c = 'bag' or a container id); merges or swaps
//   bagSplit     { c, i, n? }                         half (or n) into the first empty slot
//   bagQuickMove { from: { c, i }, to }               send a stack into another container wherever it fits
//   bagSort      { c }                                merge and order a container
//   bagDrop      { i, n? }                            drop from the bag at your feet
//   beltSelect   { slot }                             the tool in hand (axe, pick, scanner, builder, repair)
//   beltSwap     { i }                                put the tool in bag slot i on the belt; the old one takes its slot
//   useBed       { bed }                              this bed (a placed bed's id) is where you wake; placing one sets it too
//                                                     (debug worlds also take { id, at } — the H1 tests' beds)
//   build        { base?, at?, yaw?, row, patch? }    a Build Kit piece (row [i, j, k, face, piece, tier]) on a base, or the
//                                                     first foundation of a new base at / yaw; costs from the bag (build.js)
//   unbuild      { base, row, patch? }                take a piece down: 100 % back within 60 s, 75 % after
//   place        { kind, at, yaw, patch? }            a workbench, crate, bed or yard machine (data/recipes.json fixtures)
//   unplace      { fixture }                          take it away (a crate must be empty; a machine gives back what it held)
//   road         { surface, pts, probe? }             H5: lay a road segment (pts = Realm Kit planRoad's profile [x, z, y, …];
//                                                     probe = the ground at roadSamples, from the page) — roads.js
//   unroad       { road }                             take it up (road.refund of what it cost back)
//   upgradeRoad  { road, surface, probe? }            the same line in a better surface (pay the difference)
//   craft        { bench, recipe, n? }                make n of a workbench recipe, one after another (yard.js)
//   craftStop    {}                                   stop; the batch in hand comes back
//   openSack     { sack }                             take your sack's goods back
//   hurt         { amount }                           damage (creatures land in H17); cancels a Return wind-up
//   die          {}                                   knocked out (the death setting decides what drops)
//   returnHome   {}  · cancelReturn {}                Return to bed / base
//   grant        { item, n }                          debug only (a world made with debug: true)
//   debugEnd     {}                                   debug only: the world plays by the normal rules from now on (H11 browser check)
//   H8 vehicles (vehicles.js): vehicleBuy · vehicleBuild · vehicleEnter · vehicleExit · vehicleMove · vehicleHit · repairStart ·
//   repairStop · vehicleRefuel · vehicleModule · vehicleModuleOff · vehicleName · vehiclePaint · vehicleYard · vehicleRecall ·
//   vehicleRecover · grantCredits · grantVehicle (debug)
//   H10 towns (towns.js): townDeliver { town, from } · townBuy { town, service, item, n } · townSell { town, service, item, n } ·
//   grantTown { town, tier } (debug)
//   H11 levels (levels.js): learnBlueprint { node } · respec { town, service } (at the survey office) · grantXp { n } (debug).
//   H12 nodes (nodes.js): mineNode { node } · fillStart { node? | water: true, at } · fillStop {} · scan { filter?, rain? } ·
//   scannerBuy { town, service, tier } · setNodes { nodes } (debug); vehicle scanner masts pulse on their own (advance).
//   H13 map (map.js): pinsSet { pins } (the player's own pins, cleaned: 60 at most) · mapFilters { hidden } (chips turned off).
//   XP is given after every command for what its events report (levels.js awardXp: gathering, hand-ins, crafting,
//   machines, building past your high-water mark, vehicles built, towns' tier-ups); levelUp events follow.
import { newWorld as makeWorld, newPlayer } from './world.js';
import { REASON_TEXT } from './text.js';
import { itemOf, beltSlotOf } from './items.js';
import { split, moveSlot, quickMove, sortSlots } from './bag.js';
import { tune } from './tuning.js';
import { flatDist, validAt, giveItem, scatterDrops, takeAll } from './drops.js';
import { chop, mine, regrowPiles } from './gather.js';
import { die, hurt, startReturn, cancelReturn, moveTo, advanceLife } from './life.js';
import { build, unbuild, place, unplace, patchGround, bedWake } from './build.js';
import { layRoad, removeRoad, upgradeRoad } from './roads.js';
import { advanceYards, startCraft, stopCraft, advanceCraft } from './yard.js';
import { vehicleHandlers, advanceVehicles } from './vehicles.js';
import { townHandlers, advanceTowns, ensureTowns } from './towns.js';
import { levelHandlers, awardXp, ensureLevels } from './levels.js';
import { nodeHandlers, advanceNodes } from './nodes.js';
import { mapHandlers } from './map.js';

const BELT = ['axe', 'pick', 'scanner', 'builder', 'repair'];
const ALWAYS = new Set(['join', 'tick']);           // commands that work without a living player
const WHILE_DOWN = new Set(['pinsSet', 'mapFilters']); // H13: the map works while knocked out

/** data = { items, tuning, recipes, towns, pieces (buildkit/data/pieces.json) }; opts.ground = a ground source the sim
 *  trusts ({ heightAt, waterAt }: the co-op server's realm, the tests'); without one, build commands carry a height patch. */
export function createSim(data, { ground = null } = {}) {
  const groundFor = cmd => ground || patchGround(cmd.patch);
  const refuse = (command, reason, extra = {}) => {
    if (!Object.hasOwn(REASON_TEXT, reason)) throw new Error(`Farhaul sim: reason "${reason}" has no text in text.js`);
    return { type: 'refused', command, reason, ...extra };
  };

  /** A container the player can reach: their bag, or storage within reach.storage. */
  function containerFor(state, player, c) {
    if (c === 'bag') return { slots: player.bag };
    const box = typeof c === 'string' && Object.hasOwn(state.containers, c) ? state.containers[c] : null;
    if (!box) return { reason: 'noContainer' };
    if (flatDist(player.at, box.at) > tune(data, 'reach.storage')) return { reason: 'tooFar' };
    return { slots: box.slots };
  }

  const handlers = {
    join(state, cmd) {
      if (typeof cmd.player !== 'string' || !cmd.player) return { refused: 'noPlayer' };
      if (!state.players[cmd.player]) state.players[cmd.player] = newPlayer(data, cmd.player, cmd.name, state.world.landing);
      return { events: [{ type: 'joined', player: cmd.player }] };
    },
    tick: () => ({ events: [] }),

    move(state, cmd, p) {
      if (!validAt(cmd.at)) return { refused: 'badPosition' };
      return { events: moveTo(state, data, p, cmd.at) };
    },
    chop: (state, cmd, p, now) => chop(state, data, p, cmd, now),
    mine: (state, cmd, p, now) => mine(state, data, p, cmd, now),

    pickup(state, cmd, p) {
      const k = state.drops.findIndex(d => d.id === cmd.drop);
      if (k < 0) return { refused: 'gone' };
      const drop = state.drops[k];
      if (flatDist(p.at, drop.at) > tune(data, 'reach.pickup')) return { refused: 'tooFar' };
      const left = giveItem(state, data, p, drop.item, drop.n);
      const got = drop.n - left;
      if (!got) return { refused: 'bagFull', item: drop.item };
      const events = [{ type: 'picked', player: p.id, drop: drop.id, item: drop.item, n: got }];
      if (left) { drop.n = left; events.push({ type: 'bagFull', player: p.id, item: drop.item, left }); }
      else state.drops.splice(k, 1);
      return { events };
    },

    bagMove(state, cmd, p) {
      const a = containerFor(state, p, cmd.from?.c), b = containerFor(state, p, cmd.to?.c);
      if (a.reason || b.reason) return { refused: a.reason || b.reason };
      const r = moveSlot(data, a.slots, cmd.from.i, b.slots, cmd.to.i, cmd.n ?? null);
      if (!r.ok) return { refused: r.reason };
      return { events: [{ type: 'bagChanged', player: p.id, containers: [...new Set([cmd.from.c, cmd.to.c])] }] };
    },
    bagSplit(state, cmd, p) {
      const a = containerFor(state, p, cmd.c);
      if (a.reason) return { refused: a.reason };
      const r = split(data, a.slots, cmd.i, cmd.n ?? null);
      if (!r.ok) return { refused: r.reason };
      return { events: [{ type: 'bagChanged', player: p.id, containers: [cmd.c] }] };
    },
    bagQuickMove(state, cmd, p) {
      const a = containerFor(state, p, cmd.from?.c), b = containerFor(state, p, cmd.to);
      if (a.reason || b.reason) return { refused: a.reason || b.reason };
      if (a.slots === b.slots) return { refused: 'badSlot' };
      if (!a.slots[cmd.from.i]) return { refused: 'emptySlot' };
      const moved = quickMove(data, a.slots, cmd.from.i, b.slots);
      if (!moved) return { refused: 'containerFull' };
      return { events: [{ type: 'bagChanged', player: p.id, containers: [cmd.from.c, cmd.to], moved }] };
    },
    bagSort(state, cmd, p) {
      const a = containerFor(state, p, cmd.c);
      if (a.reason) return { refused: a.reason };
      if (!sortSlots(data, a.slots)) return { refused: 'sortNoRoom' };
      return { events: [{ type: 'bagChanged', player: p.id, containers: [cmd.c] }] };
    },
    bagDrop(state, cmd, p) {
      const s = Number.isInteger(cmd.i) ? p.bag[cmd.i] : undefined;
      if (s === undefined) return { refused: 'badSlot' };
      if (!s) return { refused: 'emptySlot' };
      const n = cmd.n == null ? s.n : Math.floor(cmd.n);
      if (!(n >= 1 && n <= s.n)) return { refused: 'badAmount' };
      s.n -= n;
      if (!s.n) p.bag[cmd.i] = null;
      const drops = scatterDrops(state, data, s.item, n, p.at, 1);
      return { events: drops.map(d => ({ type: 'dropped', drop: { ...d } })) };
    },

    beltSelect(state, cmd, p) {
      if (!BELT.includes(cmd.slot)) return { refused: 'badSlot' };
      p.held = cmd.slot;
      return { events: [{ type: 'beltChanged', player: p.id }] };
    },
    beltSwap(state, cmd, p) {
      const s = Number.isInteger(cmd.i) ? p.bag[cmd.i] : undefined;
      if (s === undefined) return { refused: 'badSlot' };
      if (!s) return { refused: 'emptySlot' };
      const slot = beltSlotOf(data, s.item);
      if (!slot) return { refused: 'notATool' };
      const old = p.belt[slot];
      p.belt[slot] = s.item;
      p.bag[cmd.i] = old ? { item: old, n: 1 } : null;
      return { events: [{ type: 'beltChanged', player: p.id, slot, item: s.item, old }] };
    },

    useBed(state, cmd, p) {
      const bed = cmd.bed;
      if (typeof bed === 'string') {
        const f = Object.hasOwn(state.fixtures, bed) ? state.fixtures[bed] : null;
        if (!f || f.kind !== 'bed') return { refused: 'noThing' };
        if (flatDist(p.at, f.at) > tune(data, 'reach.storage')) return { refused: 'tooFar' };
        p.bed = { id: f.id, at: bedWake(f) };
        return { events: [{ type: 'bedSet', player: p.id, bed: f.id }] };
      }
      if (!state.debug) return { refused: 'notAllowed' };
      if (!bed || typeof bed.id !== 'string' || !validAt(bed.at)) return { refused: 'badPosition' };
      p.bed = { id: bed.id, at: [...bed.at] };
      return { events: [{ type: 'bedSet', player: p.id, bed: bed.id }] };
    },
    build: (state, cmd, p, now) => build(state, data, p, cmd, now, groundFor(cmd)),
    unbuild: (state, cmd, p, now) => unbuild(state, data, p, cmd, now, groundFor(cmd)),
    place: (state, cmd, p, now) => place(state, data, p, cmd, now, groundFor(cmd)),
    unplace: (state, cmd, p, now) => unplace(state, data, p, cmd, now),
    road: (state, cmd, p, now) => layRoad(state, data, p, cmd, now, ground),
    unroad: (state, cmd, p, now) => removeRoad(state, data, p, cmd, now),
    upgradeRoad: (state, cmd, p, now) => upgradeRoad(state, data, p, cmd, now, ground),
    craft: (state, cmd, p, now) => startCraft(state, data, p, cmd, now),
    craftStop(state, cmd, p) {
      if (!p.crafting) return { refused: 'notCrafting' };
      return { events: stopCraft(state, data, p, 'stopped') };
    },
    openSack(state, cmd, p) {
      const k = state.sacks.findIndex(s => s.id === cmd.sack);
      if (k < 0) return { refused: 'noSack' };
      const sack = state.sacks[k];
      if (sack.owner !== p.id) return { refused: 'notYours' };
      if (flatDist(p.at, sack.at) > tune(data, 'reach.pickup')) return { refused: 'tooFar' };
      const moved = takeAll(state, data, p, sack.slots);
      if (!moved) return { refused: 'bagFull' };
      const events = [{ type: 'sackOpened', player: p.id, sack: sack.id, moved }];
      if (sack.slots.every(s => !s)) { state.sacks.splice(k, 1); events.push({ type: 'sackGone', sack: sack.id, owner: p.id }); }
      else events.push({ type: 'bagFull', player: p.id });
      return { events };
    },

    hurt(state, cmd, p, now) {
      if (!(typeof cmd.amount === 'number' && cmd.amount >= 0 && Number.isFinite(cmd.amount))) return { refused: 'badAmount' };
      return { events: hurt(state, data, p, cmd.amount, now) };
    },
    die: (state, cmd, p, now) => ({ events: die(state, data, p, now) }),
    returnHome: (state, cmd, p, now) => startReturn(state, data, p, now),
    cancelReturn: (state, cmd, p) => cancelReturn(state, data, p, 'cancelled'),

    /** Debug worlds only: the normal rules from now on (tier locks, blueprints) — a browser check grants first, then plays. */
    debugEnd(state) {
      if (!state.debug) return { refused: 'notAllowed' };
      state.debug = false;
      return { events: [{ type: 'debugEnded' }] };
    },
    grant(state, cmd, p) {
      if (!state.debug) return { refused: 'notAllowed' };
      if (!itemOf(data, cmd.item)) return { refused: 'badItem' };
      const n = Math.floor(cmd.n ?? 1);
      if (!(n >= 1)) return { refused: 'badAmount' };
      const left = giveItem(state, data, p, cmd.item, n);
      const events = [{ type: 'granted', player: p.id, item: cmd.item, n: n - left }];
      if (left) {
        for (const d of scatterDrops(state, data, cmd.item, left, p.at, 1)) events.push({ type: 'dropped', drop: { ...d } });
        events.push({ type: 'bagFull', player: p.id, item: cmd.item, left });
      }
      return { events };
    },
  };
  // H8: the vehicle commands (vehicles.js), with the sim's trusted ground (roads near: the co-op server, the tests)
  for (const [k, f] of Object.entries(vehicleHandlers)) handlers[k] = (state, cmd, p, now) => f(state, data, p, cmd, now, ground);
  // H10: the towns (towns.js)
  for (const [k, f] of Object.entries(townHandlers)) handlers[k] = (state, cmd, p, now) => f(state, data, p, cmd, now);
  // H11: levels and blueprints (levels.js)
  for (const [k, f] of Object.entries(levelHandlers)) handlers[k] = (state, cmd, p, now) => f(state, data, p, cmd, now);
  // H12: nodes and the scanner (nodes.js)
  for (const [k, f] of Object.entries(nodeHandlers)) handlers[k] = (state, cmd, p, now) => f(state, data, p, cmd, now);
  // H13: the map's pins and filters (map.js)
  for (const [k, f] of Object.entries(mapHandlers)) handlers[k] = (state, cmd, p, now) => f(state, data, p, cmd, now);

  /** Move the world's clock to `now` and run everything that was waiting for it. */
  function advance(state, now) {
    if (typeof now === 'number' && Number.isFinite(now) && now > state.clock.now) state.clock.now = now;
    const t = state.clock.now;
    ensureTowns(state, data);
    return [...ensureLevels(state, data), ...advanceLife(state, data, t), ...regrowPiles(state, data, t), ...advanceYards(state, data, t), ...advanceCraft(state, data, t), ...advanceVehicles(state, data, t), ...advanceTowns(state, data, t), ...advanceNodes(state, data, t)];
  }

  function applyInPlace(state, command) {
    const out = run(state, command);
    out.events.push(...awardXp(state, data, out.events));     // H11: XP for everything that happened (levels.js)
    return out;
  }
  function run(state, command) {
    const cmd = command && typeof command === 'object' ? command : {};
    const events = advance(state, cmd.now);
    const now = state.clock.now;
    const handler = Object.hasOwn(handlers, cmd.type) ? handlers[cmd.type] : null;
    if (!handler) { events.push(refuse(cmd.type ?? null, 'unknownCommand')); return { state, events }; }

    let player = null;
    if (!ALWAYS.has(cmd.type)) {
      player = typeof cmd.player === 'string' && Object.hasOwn(state.players, cmd.player) ? state.players[cmd.player] : null;
      if (!player) { events.push(refuse(cmd.type, 'noPlayer')); return { state, events }; }
      if (player.dead && !WHILE_DOWN.has(cmd.type)) { events.push(refuse(cmd.type, 'dead')); return { state, events }; }
    }
    const out = handler(state, cmd, player, now);
    if (out.refused) {
      const { refused, ...extra } = out;
      events.push(refuse(cmd.type, refused, extra));
    } else events.push(...out.events);
    return { state, events };
  }

  function apply(state, command) {
    return applyInPlace(structuredClone(state), command);
  }

  return { data, newWorld: opts => makeWorld(data, opts), apply, applyInPlace, advance };
}
