// Larkfield — the farm world (PLAN §6.2, the sim contract). PURE: no DOM, no three.js, no Date.now / Math.random
// (seeded random from ./rng.js; `now` is passed in). The same module runs in the solo Worker (js/worker/sim-worker.js,
// rounds 1–3) and on the co-op server (round 4).
//
// ROUND 0: an interface stub written by the lead. Every method exists and returns the exact SHAPES the protocol
// (js/net/protocol.js) carries, so the Worker, the link and the UI can be wired before the rules exist. Helper B fills
// it in (round 1, B6) without changing the signatures; anything that must change is asked of the lead in the checklist.
//
//   const world = createFarmWorld({ seed, save, data, now })
//     seed   32-bit farm seed (a new farm); ignored when `save` is given (save.seed wins)
//     save   a save object from export() (PLAN §2.23), or null for a new farm
//     data   every JSON in data/ by file name without .json: { tuning, crops, items, shops, people, … }
//            (tuning as the raw file: entries { value, min, max, … }; read through tune(data, key))
//     now    ms (the caller's clock; only used to stamp savedAt / playMs — never for game time)
//
//   world.step(dt, inputs)       advance dt seconds; inputs: [{ player, seq, mx, mz, act, held }] (the 30 Hz `in` msgs)
//   world.apply(player, msg)     a validated `use` / `ui` / `drive` message → { ok, why?, events: [] }
//                                (`why` in plain words, written on the button or row: "Needs tilled soil")
//   world.snapshot(forPlayer, { full }) → the `d` of an `s` message: what that player needs within 60 m + their UI state
//   world.endDay()               the §2.1 overnight order → { summaries: { [player]: day.summary }, events: [] }
//   world.export()               the save object (§2.23), JSON-safe; createFarmWorld({ save: world.export() }) resumes it
//   world.events()               the `ev` messages since the last call (then cleared)
//   world.join(player, { name, look }) / world.leave(player)   seats (solo: 'p1' joins at start)
//   world.welcome(player)        the `welcome` message for a player who just joined
import { createRng, hashSeed } from './rng.js';

export const SAVE_VERSION = 1;
export const DAY_START = 360;    // 06:00 in minutes
export const DAY_END = 1560;     // 02:00 the next morning
const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/** A tuning number from data.tuning (the raw file), with a fallback while a key is missing. */
export function tune(data, key, fallback) {
  const e = data?.tuning?.[key];
  return e && typeof e === 'object' && 'value' in e ? e.value : fallback;
}

export const weekdayOf = day => WEEKDAYS[(day - 1) % 7];   // day 1 of every season is a Monday (G1)

/** A brand-new farm's save (§2.23). Round 1 (B6) fills farm arrays, bag, tools and the rest from data. */
export function newSave({ seed, data, now = 0, name = 'Lark Hollow', owner = 'p1' }) {
  return {
    v: SAVE_VERSION, id: 'farm_' + hashSeed('farm', seed).toString(36), name, seed, owner, createdAt: now, savedAt: now, playMs: 0,
    clock: { year: 1, season: 'spring', day: 1, minute: DAY_START },
    weather: { forecastBonus: 0 },
    purse: tune(data, 'econ.startCoins', 500), ledger: [], farmLevel: { level: 1, points: 0, milestones: {} },
    farm: { w: 0, h: 0, arrays: {}, placed: {} }, woodpile: { capacity: 400, batches: [] }, forest: { felled: {}, stumps: {}, planted: [] },
    buildings: [], animals: [], pets: [], vehicles: [], crates: [],
    prices: { index: {}, glut: {}, history: {} }, orders: [], contracts: [],
    projects: {}, stateLayer: { open: [], looks: {} },
    mail: [], log: [], intros: { seen: [], queue: [] }, festivals: { results: {} },
    people: {},
    players: {},
  };
}

export function createFarmWorld({ seed = 1, save = null, data = {}, now = 0 } = {}) {
  const S = save ? structuredClone(save) : newSave({ seed, data, now });
  const rng = createRng(hashSeed('world', S.seed, S.clock.year, S.clock.season, S.clock.day));
  let pending = [];
  let tick = 0;

  const realSecPerHour = () => tune(data, 'cal.realSecondsPerGameHour', 48);
  const player = id => S.players[id];

  function join(id, { name = 'Farmer', look = null } = {}) {
    if (!S.players[id]) {
      S.players[id] = {
        name, look, pos: [0, 0, 0], yaw: 0, energy: tune(data, 'energy.max', 100), max: tune(data, 'energy.max', 100), buff: null,
        bag: Array.from({ length: tune(data, 'bag.slots', 24) }, () => null), hotbar: 0, tools: {}, skills: {}, perks: {}, recipes: [], friends: {},
      };
    }
    pending.push({ type: 'ev', kind: 'player_join', key: 'join:' + id, data: { player: id, name } });
    return S.players[id];
  }
  function leave(id) { pending.push({ type: 'ev', kind: 'player_leave', key: 'leave:' + id, data: { player: id } }); }

  function clockView() {
    const c = S.clock;
    return { year: c.year, season: c.season, day: c.day, weekday: weekdayOf(c.day), minute: Math.floor(c.minute), paused: false, speed: 1 };
  }
  function weatherView() {
    // round 1 (B2): weather-day.js on biomekit/js/weather.js; the stub says "clear" with a clear outlook
    const out = [1, 2, 3].map(k => ({ season: S.clock.season, day: S.clock.day + k, kind: 'clear', sure: 'fairly' }));
    return { kind: 'clear', next: 'clear', mix: 0, wet: 0, snowCover: 0, dryness: 0, flash: 0, outlook: out };
  }

  function step(dt /* , inputs */) {
    tick++;
    S.clock.minute = Math.min(DAY_END, S.clock.minute + (dt * 60) / realSecPerHour());
    S.playMs += dt * 1000;
  }

  function apply(/* player, msg */) {
    return { ok: false, why: 'Not ready yet', events: [] };
  }

  function snapshot(forPlayer, { full = true } = {}) {
    const p = player(forPlayer);
    const me = p ? {
      id: forPlayer, pos: p.pos.slice(), yaw: p.yaw, energy: p.energy, max: p.max, tired: p.energy <= 0, buff: p.buff,
      held: null, bag: p.bag.slice(), hotbar: p.hotbar, tools: { ...p.tools }, act: { verb: 'auto', label: '', ok: false, why: 'Nothing here' },
      purse: S.purse, place: 'farm',
    } : null;
    return { clock: clockView(), weather: weatherView(), me, players: [], people: [], animals: [], pets: [], vehicles: [], crates: [], ...(full ? {} : { gone: [] }) };
  }

  function welcome(id) {
    return {
      type: 'welcome', you: id, code: null, v: 1,
      farm: { id: S.id, name: S.name, owner: S.owner, purse: S.purse, farmLevel: { level: S.farmLevel.level, points: S.farmLevel.points, next: 150 }, playMs: S.playMs },
      clock: clockView(), weather: weatherView(), stateLayer: structuredClone(S.stateLayer),
    };
  }

  function endDay() {
    const before = S.purse;
    const date = { year: S.clock.year, season: S.clock.season, day: S.clock.day };
    // round 1 (B1/B6): the overnight steps of PLAN §2.1 in order; the stub only rolls the calendar
    const perSeason = tune(data, 'cal.daysPerSeason', 28);
    S.clock.day++;
    if (S.clock.day > perSeason) {
      S.clock.day = 1;
      const i = ['spring', 'summer', 'autumn', 'winter'].indexOf(S.clock.season);
      S.clock.season = ['spring', 'summer', 'autumn', 'winter'][(i + 1) % 4];
      if (i === 3) S.clock.year++;
    }
    S.clock.minute = DAY_START;
    const summaries = {};
    for (const id of Object.keys(S.players)) {
      summaries[id] = { date, shipped: [], shippedTotal: 0, market: 0, skills: [], people: [], tomorrow: { weather: weatherView().outlook[0], ripen: [], birthdays: [], events: [] }, perks: [], purse: { before, after: S.purse }, farmPoints: 0, notes: [] };
    }
    return { summaries, events: [] };
  }

  function exportSave() { S.savedAt = now; return structuredClone(S); }
  function events() { const e = pending; pending = []; return e; }

  return { step, apply, snapshot, endDay, export: exportSave, events, join, leave, welcome, get tick() { return tick; }, get rng() { return rng; } };
}
