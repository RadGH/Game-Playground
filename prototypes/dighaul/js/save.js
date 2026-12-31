// Dig and Haul saves: this device's settings (small, written often) and the game itself (the simulation's own save,
// written every little while and when the page is hidden), both in localStorage inside try/catch so a private window
// still plays. Export / import moves a game between devices as a file. Pure cleaning, so node can test it.
export const SETTINGS_KEY = 'dighaul.settings', GAME_KEY = 'dighaul.game', SAVE_FILE_V = 1;
/** Where a save that could not be read is kept (one copy, the newest), so it can be recovered. */
export const DAMAGED_KEY = 'dighaul.game.damaged';
export const DAMAGED_TEXT = "Your saved game couldn't be read, so a new one was started. The old one was kept as a copy.";
export const DAMAGED_NO_COPY_TEXT = "Your saved game couldn't be read, so a new one was started. There wasn't room to copy the old one, so it has been left as it was and the new game isn't being saved.";
export const SAVE_FAILED_TEXT = "Couldn't save: this browser's storage is full or blocked. Your progress is safe while this tab stays open.";
/** Says when to tell the player a save failed: once, until a save works again. Not counted while the page is out of sight. */
export function createSaveWarning() {
  let told = false;
  return (ok, visible = true) => { if (ok) { told = false; return false; } if (told || !visible) return false; told = true; return true; };
}
export const SETTING_CHOICES = { sound: ['off', 'soft', 'full'], music: [false, true], quality: ['auto', 'low', 'medium', 'high', 'custom'], fps: [30, 60, 120, 0], shake: [false, true], hints: [false, true] };
export const GFX_CHOICES = { base: ['low', 'medium', 'high'], light: ['plain', 'soft'], glow: [false, true], particles: ['few', 'normal', 'many'], sky: [false, true], detail: [false, true], scale: [0.5, 0.75, 1] };
export const defaultSettings = () => ({ sound: 'full', music: true, quality: 'auto', fps: 60, shake: true, hints: true, gfx: {}, frameTime: false, zoom: 0, told: {} });

export function cleanSettings(raw) {
  const out = defaultSettings(), s = raw && typeof raw === 'object' ? raw : {};
  for (const k of Object.keys(SETTING_CHOICES)) if (SETTING_CHOICES[k].includes(s[k])) out[k] = s[k];
  out.frameTime = !!s.frameTime;
  if (Number.isFinite(s.zoom) && s.zoom >= 20 && s.zoom <= 120) out.zoom = s.zoom;
  if (s.gfx && typeof s.gfx === 'object') for (const k of Object.keys(GFX_CHOICES)) if (GFX_CHOICES[k].includes(s.gfx[k])) out.gfx[k] = s.gfx[k];
  if (s.told && typeof s.told === 'object') for (const [k, v] of Object.entries(s.told)) if (v) out.told[String(k).slice(0, 24)] = 1;
  return out;
}
/** Is this a game the simulation can load? (it checks the rest when it loads it). v2 (R1): platforms on the top of their tile; a v1 save is moved on load. */
export function looksLikeGame(g) { return !!g && typeof g === 'object' && (g.v === 1 || g.v === 2) && typeof g.tile === 'string' && !!g.m && !!g.hq && typeof g.hq.credits === 'number' && Array.isArray(g.objs); }
/** The lines a save shows on the title. `playedAt` is the time the GAME wrote when it saved, never "now". */
export function describeGame(g, stageName = n => `Stage ${n}`) {
  if (!looksLikeGame(g)) return null;
  const secs = Math.round((g.tick || 0) / 30);
  return { playedAt: g.at || 0, lines: [stageName(g.hq.level || 1), `${Math.round((g.stats?.deepest || 0) * 3)} m deep`, `${g.stats?.delivered || 0} lumps home`, `${Math.floor(secs / 3600)} h ${Math.floor(secs % 3600 / 60)} min played`] };
}
export function exportText(game) { return JSON.stringify({ app: 'dighaul', file: SAVE_FILE_V, game }); }
export function importText(text) { let o; try { o = JSON.parse(text); } catch { return null; } if (!o || o.app !== 'dighaul' || !looksLikeGame(o.game)) return null; return o.game; }

export function createSaves(store = globalThis.localStorage) {
  const get = k => { try { return JSON.parse(store?.getItem(k) || 'null'); } catch { return null; } };
  const set = (k, v) => { try { store?.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  let unsaved = null;   // the newest game that would not write: still offered while the page is open
  let damaged = null;   // an unreadable save not yet copied aside: nothing may be written over it
  const keepCopy = () => { if (damaged == null) return true; try { store.setItem(DAMAGED_KEY, damaged); damaged = null; return true; } catch { return false; } };
  return {
    /** The saved game at start-up. `trial(game)` throws when the game cannot really be played: that save, like
     *  one that is not a game at all, is moved aside. `kept`: false when the copy could not be made. */
    loadGame(trial = () => {}) {
      const none = { game: null, damaged: false, kept: false };
      let raw = null; try { raw = store?.getItem(GAME_KEY) ?? null; } catch { /* blocked: nothing to read */ }
      if (raw == null) return none;
      try {
        const g = JSON.parse(raw);
        if (g === null) return none;
        if (!looksLikeGame(g)) throw new Error('not a game');
        trial(g);
        return { game: g, damaged: false, kept: false };
      } catch (err) {
        console.warn('saved game unreadable:', err);
        damaged = raw; const kept = keepCopy();
        if (kept) try { store.removeItem(GAME_KEY); } catch { /* the copy is safe either way */ }
        return { game: null, damaged: true, kept };
      }
    },
    settings: () => cleanSettings(get(SETTINGS_KEY)),
    writeSettings: s => set(SETTINGS_KEY, s),
    game: () => { const g = unsaved || (damaged == null ? get(GAME_KEY) : null); return looksLikeGame(g) ? g : null; },
    writeGame: g => { const ok = keepCopy() && set(GAME_KEY, g); unsaved = ok ? null : g; return ok; },
    clearGame: () => { unsaved = null; if (damaged != null) return; try { store?.removeItem(GAME_KEY); } catch { /* nothing to clear */ } },
  };
}
