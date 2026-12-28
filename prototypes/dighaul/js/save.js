// Dig and Haul saves: this device's settings (small, written often) and the game itself (the simulation's own save,
// written every little while and when the page is hidden), both in localStorage inside try/catch so a private window
// still plays. Export / import moves a game between devices as a file. Pure cleaning, so node can test it.
export const SETTINGS_KEY = 'dighaul.settings', GAME_KEY = 'dighaul.game', SAVE_FILE_V = 1;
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
  return {
    settings: () => cleanSettings(get(SETTINGS_KEY)),
    writeSettings: s => set(SETTINGS_KEY, s),
    game: () => { const g = get(GAME_KEY); return looksLikeGame(g) ? g : null; },
    writeGame: g => set(GAME_KEY, g),
    clearGame: () => { try { store?.removeItem(GAME_KEY); } catch { /* nothing to clear */ } },
  };
}
