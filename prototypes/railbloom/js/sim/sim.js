// The sim: one object a host drives (the solo worker or the room server). Pure — the host passes days in.
//
//   const sim = createSim({ data, tuning, state? , opts? })   data = { buildings, ages } (the JSON files)
//   sim.command(pid, cmd) → { ok, why?, cost? }       every player action (see COMMANDS)
//   sim.day()                                          one game day (monthly work runs on day 0 of each month)
//   sim.changes() → what changed since the last call  (tiles, buildings, towns, money, events…) for the pages
//   sim.snapshot() / sim.save() / createSim({ state: loadState(save) })
import { createState, addPlayer, saveState, snapshotOf, purseOf } from './state.js';
import { N } from './worldgen.js';
import { DAYS_PER_MONTH, TILE_LAYERS } from './consts.js';
import { cmdBuy, cmdShare, cmdGift, cmdRoad, cmdZone, cmdPlace, cmdClear } from './build.js';
import { growDay, growMonth } from './growth.js';
import { updateGrids } from './utilities.js';
import { updateMaps } from './maps.js';
import { townsMonth, checkAge } from './towns.js';
import { makeRng } from './rng.js';
import { cmdMission } from './missions.js';
import { feedMonth, feedEvent } from './voice.js';
import { cmdRail, cmdStation, cmdLine, cmdLineEdit, railClear, railMonth } from './rail.js';

export function prepareData(data) {
  const byId = {};
  for (const b of data.buildings.list) byId[b.id] = b;
  return { ...data, byId, ages: data.ages.list, transit: data.transit || { kinds: {} } };
}

export function createSim({ data, tuning, state = null, opts = {} }) {
  const D = data.byId ? data : prepareData(data);
  const S = state || createState({ ...opts, tuning });
  Object.defineProperty(S, '_T', { value: tuning, writable: true, enumerable: false, configurable: true });
  Object.defineProperty(S, '_D', { value: D, writable: true, enumerable: false, configurable: true });
  const rng = makeRng(S.rngState);
  S._powerDirty = true; S._zonesDirty = true; S._linksDirty = true;
  // first month's maps so land value and cover exist before anything grows
  if (!state) { updateGrids(S); updateMaps(S); }

  const COMMANDS = {
    buy: cmdBuy, share: cmdShare, gift: cmdGift, road: cmdRoad, zone: cmdZone, place: cmdPlace,
    clear(S, pid, cmd) { const r = cmdClear(S, pid, cmd); const n = railClear(S, pid, cmd.rect || [0, 0, 0, 0]); return r.ok || !n ? r : { ok: true, cost: 0, rail: n }; },
    rail: cmdRail, station: cmdStation, line: cmdLine, lineEdit: cmdLineEdit,
    mission: cmdMission,
    tax(S, pid, { town, kind, value }) {
      const t = S.towns[town];
      if (!t) return { ok: false, why: 'No such town' };
      if (t.owner !== pid && !S.options.sharedMoney) return { ok: false, why: 'Only the town\'s owner sets its taxes' };
      if (!['r', 'c', 'i'].includes(kind)) return { ok: false, why: 'Pick a tax' };
      t.tax[kind] = Math.max(0, Math.min(20, Math.round(+value)));
      return { ok: true };
    },
    rename(S, pid, { town, name }) {
      const t = S.towns[town];
      if (!t || t.owner !== pid) return { ok: false, why: 'Only the town\'s owner renames it' };
      name = String(name || '').trim().slice(0, 28);
      if (!name) return { ok: false, why: 'Type a name' };
      t.name = name; return { ok: true };
    },
  };

  function command(pid, cmd) {
    if (!S.players[pid]) return { ok: false, why: 'Not in this game' };
    const f = COMMANDS[cmd?.type];
    if (!f) return { ok: false, why: 'Unknown action' };
    try { return f(S, pid, cmd); } catch (e) { return { ok: false, why: 'Something went wrong', err: String(e?.stack || e).slice(0, 400) }; }
  }

  function day() {
    S.day++;
    if (S._powerDirty) updateGrids(S);
    growDay(S, rng);
    if (S.day % DAYS_PER_MONTH === 0) {
      updateGrids(S);
      railMonth(S);
      updateMaps(S);
      townsMonth(S);
      growMonth(S, rng);
      feedMonth(S);
      checkAge(S);                         // the calendar runs even before the first town
      S._mapsDirty = true;
    }
    S.rngState = rng.state();
  }

  /** Everything that changed since the last call, compact; typed arrays so a worker can transfer them. */
  function changes() {
    const out = { day: S.day, age: S.age, research: S.research, researchMonth: S.researchMonth, purse: S.purse };
    const dirty = S._dirty;
    if (dirty && dirty.size) {
      const n = dirty.size, at = new Int32Array(n);
      let k = 0; for (const i of dirty) at[k++] = i;
      const t = { at, bld: new Int32Array(n), roadH: new Float32Array(n) };
      for (const L of TILE_LAYERS) t[L] = new Uint8Array(n);
      for (let j = 0; j < n; j++) { const i = at[j]; for (const L of TILE_LAYERS) t[L][j] = S[L][i]; t.bld[j] = S.bld[i]; t.roadH[j] = S.roadH[i]; }
      out.tiles = t;
      dirty.clear();
    }
    if (S._bchg && S._bchg.size) {
      out.buildings = { up: [], rm: [] };
      for (const id of S._bchg) { const b = S.buildings[id]; if (b) out.buildings.up.push(b); else out.buildings.rm.push(id); }
      S._bchg.clear();
    }
    out.towns = S.towns; out.parcels = S.parcels; out.players = S.players; out.order = S.order; out.options = S.options;
    if ((S.day % DAYS_PER_MONTH === 0 && S._monthSent !== S.day) || S._townsDirty) {
      S._monthSent = S.day; out.month = { budget: S.budget, grids: S.grids, history: S.history.slice(-1), researchParts: S.researchParts, milestones: S.milestones }; S._townsDirty = false; }
    if (S._mapsDirty) { out.maps = { traffic: S.maps.traffic.slice() }; S._mapsDirty = false; }
    if (S._events && S._events.length) { for (const e of S._events) feedEvent(S, e); out.events = S._events; S._events = []; }
    if (S._feedDirty) { out.feed = S.feed; S._feedDirty = false; }
    if (S._railDirty) { out.rail = S.rail; S._railDirty = false; }
    if (S._linesDirty) { out.lines = S.lines; S._linesDirty = false; }
    return out;
  }

  return {
    S, command, day, changes,
    snapshot: () => snapshotOf(S),
    save: () => saveState(S),
    map: (name) => S.maps[name] ? S.maps[name].slice() : null,
    addPlayer: (p) => addPlayer(S, p, tuning),
    setTuning(T) { S._T = T; },
    purse: (pid) => purseOf(S, pid),
  };
}
