// Farhaul — the "server in a worker" (docs/haulroad.md §14.1). The page never touches the rules: it posts commands here
// with `now` from its play-time clock and draws what comes back. The co-op server (H19) runs the same js/sim/ with the
// same messages, so solo and online always agree.
//
// Page → worker                                       Worker → page
//   { op: 'new', opts, tuning }                         { op: 'ready', view, felled }          a fresh world
//   { op: 'load', text, landing, garage, tuning,        { op: 'ready', view, felled }          an exported / stored save (landing:
//     places, townLook, town }                          this realm's start spot, for a save made on another size;
//                                                       garage: the Landing's garage pad, H8, for a save made before it;
//                                                       H10: places = where the towns' boards and services stand (set on
//                                                       every load: the realm decides), townLook + town = the Landing's
//                                                       look and ground, to move an older save's start spots)
//                                                       { op: 'error', code, message }         a save that would not load
//   { op: 'cmd', cmd }                                  { op: 'events', events, view }
//   { op: 'tune', key, value }                          (nothing: the next command reads it)
//   { op: 'save', id, savedAt }                         { op: 'saved', id, text, describe }
//
// `view` is what the page draws from: this player, the goods on the ground, the rock piles touched so far, the sacks,
// the clock and the world settings; the bases and the edits (roads, pads: H5) only when they changed (js/simlink.js keeps the last), the placed things,
// storage and the towns (H3). Small (a bag of 20 slots and a few drops), so it goes with every reply.
// (the rules core is imported when the first message comes: since H8 its graph has a top-level await — Drive Kit's
// fleet.js reads modules.json — and a module worker whose evaluation awaits sets onmessage too late: the page's first
// message was lost now and then and the loading screen hung)
import { exportSave, importSave, SaveError } from './sim/save.js';
import { REALM_SIZE, moveToRealm, moveToFrontier } from './sim/world.js';

const ME = 'p1';
let sim = null, state = null, data = null;

async function loadData(tuning) {
  if (data) { if (tuning) data.tuning = { ...tuning }; return data; }
  const get = u => fetch(new URL(u, import.meta.url)).then(r => r.json());
  const [items, recipes, towns, pieces, vehicles, presets, levels, nodes] = await Promise.all([get('../data/items.json'), get('../data/recipes.json'), get('../data/towns.json'), get('../../../buildkit/data/pieces.json'), get('../data/vehicles.json'), get('../../../drivekit/data/vehicles.json'), get('../data/levels.json'), get('../data/nodes.json')]);
  // the live tuning values from the page (shared/tune.js: { key: value }); the file itself when none were sent
  const tun = tuning || await (await fetch(new URL('../data/tuning.json', import.meta.url))).json();
  data = { items, tuning: { ...tun }, recipes, towns, pieces, vehicles, presets, levels, nodes };
  const { createSim } = await import('./sim/sim.js');
  sim = createSim(data);
  return data;
}

let basesSent = null;      // the bases go with a reply only when they changed (a big base is ~30 kB of rows)
let editsSent = null;      // H5: the roads and pads likewise (~450 bytes a road)
function view() {
  const p = state.players[ME];
  const bj = JSON.stringify(state.bases);
  const bases = bj === basesSent ? undefined : JSON.parse(bj);
  basesSent = bj;
  const ej = JSON.stringify(state.edits || {});
  const edits = ej === editsSent ? undefined : JSON.parse(ej);
  editsSent = ej;
  return {
    bases,
    edits,
    fixtures: structuredClone(state.fixtures),
    containers: structuredClone(state.containers),
    vehicles: structuredClone(state.vehicles || {}),
    debug: !!state.debug,
    towns: structuredClone(state.towns),
    me: structuredClone(p),
    drops: structuredClone(state.drops),
    piles: structuredClone(state.piles),
    trees: structuredClone(state.trees),
    sacks: structuredClone(state.sacks.filter(s => s.owner === ME)),
    clock: state.clock.now,
    world: structuredClone(state.world),
  };
}

/** A few lines about the save for the title's Continue button and the export file (never an invented time). */
function describe() {
  const p = state.players[ME];
  const goods = p.bag.reduce((n, s) => n + (s ? s.n : 0), 0);
  return { seed: state.world.seed, name: state.world.name, playMs: state.clock.now, goods, felled: state.felled.length, dropGoods: state.world.settings.dropGoodsOnDeath };
}

self.onmessage = async ev => {
  const m = ev.data || {};
  try {
    if (m.op === 'new') {
      await loadData(m.tuning);
      basesSent = null; editsSent = null;
      state = sim.newWorld({ ...m.opts, realmSize: REALM_SIZE, player: ME });
      self.postMessage({ op: 'ready', view: view(), felled: [...state.felled] });
    } else if (m.op === 'load') {
      await loadData(m.tuning);
      basesSent = null; editsSent = null;
      try { state = importSave(data, m.text); }
      catch (e) {
        if (e instanceof SaveError) { self.postMessage({ op: 'error', code: e.code, message: e.message }); return; }
        throw e;
      }
      // H0: a world saved on H1's 32 km realm wakes at this realm's Landing (nothing carried or stored is lost)
      if (m.landing) moveToRealm(state, { size: REALM_SIZE, landing: m.landing });
      // H8: a save from before the garage pad gets this realm's
      if (m.garage && !state.world.garage) state.world.garage = { at: [...m.garage.at], yaw: m.garage.yaw || 0 };
      // H10: the towns' places from this realm; a save from before the frontier Landing moves its start spots
      if (m.places) state.world.places = structuredClone(m.places);
      if (m.townLook && m.landing) moveToFrontier(state, { look: m.townLook, landing: m.landing, garage: m.garage, town: m.town });
      // H12: the realm's nodes (a save from before them, or from another version of the placement)
      if (Array.isArray(m.nodes)) { state.world.nodes = structuredClone(m.nodes); state.world.nodesVersion = m.nodesVersion ?? null; }
      if (!state.players[ME]) sim.applyInPlace(state, { type: 'join', player: ME, now: state.clock.now });
      self.postMessage({ op: 'ready', view: view(), felled: [...state.felled] });
    } else if (m.op === 'cmd') {
      if (!state) return;
      const { events } = sim.applyInPlace(state, { player: ME, ...m.cmd });
      self.postMessage({ op: 'events', seq: m.seq ?? null, events, view: view() });
    } else if (m.op === 'tune') {
      if (data) data.tuning[m.key] = m.value;
    } else if (m.op === 'save') {
      if (!state) return;
      self.postMessage({ op: 'saved', id: m.id, text: exportSave(state, { savedAt: m.savedAt ?? null }), describe: describe() });
    }
  } catch (e) {
    self.postMessage({ op: 'error', code: 'crash', message: String(e?.message || e) });
  }
};
