// Fellhost — the save: one company + its world (the overworld's moving part; the land is rebuilt from the seed).
// localStorage, every access wrapped (private windows, blocked storage), and travels to the account through
// shared/rgs-cloudsave.js while signed in. describeSaves() is the conflict kit's summary (game-standards §3).
export const SAVE_KEY = 'fellhost.save.v1';
export const SAVE_VERSION = 1;

const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { /* blocked */ } },
};

/** The save object from a company + world state. playedAt = when the game last saved PLAY (never "now" on load). */
export function makeSave(company, world, playedAt) {
  return { v: SAVE_VERSION, playedAt, company: structuredClone(company), world: structuredClone(world) };
}
/** Parse + check a save string; null when missing or broken. */
export function parseSave(text) {
  if (!text) return null;
  try {
    const s = JSON.parse(text);
    if (!s || s.v !== SAVE_VERSION || !s.company?.roster || !s.world?.player || typeof s.world.seed !== 'number') return null;
    s.company.spoils ||= []; s.company.stats ||= { battles: 0, won: 0, lost: 0, foes: 0, lostMen: 0 }; s.company.hero ||= { xp: 0, level: 1, mount: true };
    return s;
  } catch { return null; }
}
export const loadSave = () => parseSave(ls.get(SAVE_KEY));
export function writeSave(save) { return ls.set(SAVE_KEY, JSON.stringify(save)); }
export const clearSave = () => ls.del(SAVE_KEY);

/** The cloud conflict kit: last played + a few stats lines for each copy ({ save: text }). */
export function describeSaves(values) {
  const s = parseSave(values?.save);
  if (!s) return { playedAt: null, lines: values?.save ? ['A save this version cannot read'] : ['No company yet'] };
  const c = s.company, men = Object.values(c.roster).reduce((a, r) => a + r.n, 0);
  return {
    playedAt: typeof s.playedAt === 'number' ? s.playedAt : null,
    lines: [`${c.name}, ${c.cls ? c.cls[0].toUpperCase() + c.cls.slice(1) : 'captain'}`, `Day ${s.world.day}`, `${men} troops, ${c.silver} silver`, `${c.stats?.won || 0} battles won`],
  };
}

// ------------------------------------------------------------------ settings (per device)
export const SETTINGS_KEY = 'fellhost.settings';
export const DEFAULT_SETTINGS = { quality: 'auto', sound: true, volume: 0.8, shake: true };
export function loadSettings() { try { return { ...DEFAULT_SETTINGS, ...(JSON.parse(ls.get(SETTINGS_KEY) || '{}') || {}) }; } catch { return { ...DEFAULT_SETTINGS }; } }
export function writeSettings(s) { ls.set(SETTINGS_KEY, JSON.stringify(s)); }
