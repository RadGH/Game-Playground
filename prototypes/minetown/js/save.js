// Mine Town saves: this device's settings (small, written often) and the mine itself (the simulation's own save, written
// every little while and when the page is hidden), both in localStorage inside try/catch so a private window still
// plays. Export / import moves a mine between devices as a file. Pure cleaning, so the node test can round-trip it.
export const SETTINGS_KEY = 'minetown.settings', GAME_KEY = 'minetown.game', SAVE_FILE_V = 1;
export const SETTING_CHOICES = { sound: ['off', 'soft', 'full'], quality: ['auto', 'low', 'medium', 'high', 'custom'], fps: [30, 60, 120, 0], shake: [false, true], hints: [false, true] };
export const GFX_CHOICES = { base: ['low', 'medium', 'high'], light: ['plain', 'soft'], glow: [false, true], particles: ['few', 'normal', 'many'], water: [false, true], sky: [false, true], life: [false, true], detail: [false, true], scale: [0.5, 0.75, 1] };
export const defaultSettings = () => ({ sound: 'full', quality: 'auto', fps: 60, shake: true, hints: true, gfx: {}, frameTime: false, zoom: 0, told: {} });

export function cleanSettings(raw) {
  const out = defaultSettings(), s = raw && typeof raw === 'object' ? raw : {};
  for (const k of Object.keys(SETTING_CHOICES)) if (SETTING_CHOICES[k].includes(s[k])) out[k] = s[k];
  out.frameTime = !!s.frameTime;
  if (Number.isFinite(s.zoom) && s.zoom >= 16 && s.zoom <= 84) out.zoom = s.zoom;
  if (s.gfx && typeof s.gfx === 'object') for (const k of Object.keys(GFX_CHOICES)) if (GFX_CHOICES[k].includes(s.gfx[k])) out.gfx[k] = s.gfx[k];
  if (s.told && typeof s.told === 'object') for (const [k, v] of Object.entries(s.told)) if (v) out.told[String(k).slice(0, 24)] = 1;
  return out;
}
/** Is this a mine the game can load? (the simulation checks the rest when it loads it) */
export function looksLikeGame(g) { return !!g && typeof g === 'object' && g.v === 1 && typeof g.tile === 'string' && g.miner && g.town && typeof g.town.coins === 'number'; }
/** The lines a save shows on the title: what the mine has reached. */
export function describeGame(g, eraName = n => `Era ${n}`) {
  if (!looksLikeGame(g)) return null;
  const built = Object.keys(g.town.built || {}).length, secs = Math.round(g.stats?.played || 0);
  return { playedAt: g.at || 0, lines: [`${built} buildings`, `${Math.round((g.stats?.deepest || 0) * 2)} m deep`, `${Math.floor(secs / 3600)} h ${Math.floor(secs % 3600 / 60)} min played`], era: eraName };
}
export function exportText(game) { return JSON.stringify({ app: 'minetown', file: SAVE_FILE_V, game }); }
export function importText(text) { let o; try { o = JSON.parse(text); } catch { return null; } if (!o || o.app !== 'minetown' || !looksLikeGame(o.game)) return null; return o.game; }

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
