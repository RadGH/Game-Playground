// Farhaul — the save format (docs/haulroad.md §14.3). PURE: no storage here (the page keeps it in IndexedDB and offers
// Export / Import, H1b; the co-op server writes it to disk, H19). The realm itself is never saved — it is rebuilt from
// world.seed; the save is everything players changed. Plain JSON, versioned, with migration hooks.
//
//   SAVE_FORMAT, SAVE_VERSION
//   SAVED_KEYS / PLAYER_KEYS            every state and player field the save carries (a test keeps these in step with world.js)
//   MIGRATIONS                          { [fromVersion]: save => void } — each lifts a save one version, in place
//   toSave(state, { savedAt })          → a save object (savedAt = the real time of saving, given by the caller)
//   migrate(save, migrations?, target?) an older save → this version (throws SaveError 'tooNew' / 'noMigration')
//   fromSave(data, save)                → a sim state (missing fields from a newer game filled with their defaults)
//   exportSave(state, opts) / importSave(data, text)   a JSON string both ways (import throws SaveError on a bad file)
//
// Rule for later rounds: a new state field goes into SAVED_KEYS (or PLAYER_KEYS) and into the "every field" fixture in
// tests/save.test.mjs; a changed shape bumps SAVE_VERSION, adds a MIGRATIONS entry and keeps tests/fixtures/save-v1.json
// loading (never regenerate an old fixture).
import { newWorld, newPlayer, worldSettings } from './world.js';
import { newSlots } from './bag.js';
import { tune } from './tuning.js';

export const SAVE_FORMAT = 'farhaul-save';
export const SAVE_VERSION = 1;

export const SAVED_KEYS = ['world', 'online', 'debug', 'clock', 'rng', 'nextId', 'players', 'trees', 'felled', 'piles', 'drops', 'sacks', 'containers', 'bases', 'fixtures', 'towns', 'edits', 'vehicles'];
export const PLAYER_KEYS = ['id', 'name', 'at', 'health', 'bag', 'belt', 'held', 'outfit', 'weapons', 'chips', 'level', 'xp', 'points', 'blueprints', 'best', 'respecDay', 'pins', 'bed', 'dead', 'respawnAt', 'returning', 'homeReadyAt', 'nextSwingAt', 'crafting', 'credits', 'repairing', 'scanner', 'found', 'filling', 'mapHidden'];

export const MIGRATIONS = {};

export class SaveError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

export function toSave(state, { savedAt = null } = {}) {
  const body = {};
  for (const k of SAVED_KEYS) body[k] = structuredClone(state[k]);
  body.clock.lastRealTime = savedAt;
  return { format: SAVE_FORMAT, version: SAVE_VERSION, savedAt, state: body };
}

export function migrate(save, migrations = MIGRATIONS, target = SAVE_VERSION) {
  if (typeof save.version !== 'number' || !Number.isInteger(save.version) || save.version < 1) throw new SaveError('broken', 'The save has no version.');
  if (save.version > target) throw new SaveError('tooNew', 'This save comes from a newer version of the game.');
  while (save.version < target) {
    const step = migrations[save.version];
    if (!step) throw new SaveError('noMigration', `No way to update a version ${save.version} save.`);
    step(save);
    save.version += 1;
  }
  return save;
}

/** Fill fields a save doesn't have with a fresh world's / player's defaults, so old saves keep loading. */
export function fromSave(data, save) {
  const s = save.state;
  if (!s || typeof s !== 'object' || !s.world || typeof s.world.seed !== 'number') throw new SaveError('broken', 'The save has no world.');
  const fresh = newWorld(data, { seed: s.world.seed });
  const state = {};
  for (const k of SAVED_KEYS) state[k] = k in s ? structuredClone(s[k]) : fresh[k];
  state.world = { ...fresh.world, ...state.world, settings: worldSettings(state.world.settings) };
  state.clock = { ...fresh.clock, ...state.clock };
  const slots = Math.floor(tune(data, 'bag.slots'));
  for (const [id, p] of Object.entries(state.players || {})) {
    const base = newPlayer(data, id, p.name, state.world.landing);
    const player = {};
    for (const k of PLAYER_KEYS) player[k] = k in p ? p[k] : base[k];
    player.belt = { ...base.belt, ...player.belt };
    // H11: a player saved before levels has no high-water mark: null = back pay on the first tick (levels.js ensureLevels)
    if (!('best' in p)) player.best = null;
    // a bag never shrinks on load (nothing is lost); it grows when the bag size was tuned up
    if (player.bag.length < slots) player.bag = [...player.bag, ...newSlots(slots - player.bag.length)];
    state.players[id] = player;
  }
  return state;
}

export function exportSave(state, opts = {}) {
  return JSON.stringify(toSave(state, opts));
}

export function importSave(data, text) {
  let save;
  try { save = JSON.parse(text); } catch { throw new SaveError('notASave', 'That file is not a Farhaul save.'); }
  if (!save || typeof save !== 'object' || save.format !== SAVE_FORMAT) throw new SaveError('notASave', 'That file is not a Farhaul save.');
  return fromSave(data, migrate(save));
}
