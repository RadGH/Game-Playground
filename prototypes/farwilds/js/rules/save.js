// Far Wilds — the save on this device: the hero (Oathwild's character record + Far Wilds' own `fw` block), the world's
// seed, where the hero stands, packs cleared and when, and the game's own last-played time. Pure: the page stores the
// JSON (localStorage, js/client/main.js). Every field round-trips (lessons 36; tests/save.test.mjs).
//
//   packSave({ char, seed, at, cleared, playedAt, seconds })  → plain JSON
//   unpackSave(json)                                          → the same fields, checked (null when broken)
//   describe(save)                                            → { playedAt, lines }   (a save list / a cloud copy later)
export const SAVE_VERSION = 1;

export function packSave({ char, seed, at = null, cleared = {}, playedAt = null, seconds = 0 }) {
  return {
    v: SAVE_VERSION, seed, at: at ? [Math.round(at[0] * 10) / 10, Math.round(at[1] * 10) / 10] : null,
    cleared: { ...cleared }, playedAt, seconds: Math.round(seconds), char: structuredClone(char),
  };
}

export function unpackSave(json) {
  try {
    const s = typeof json === 'string' ? JSON.parse(json) : json;
    if (!s || s.v !== SAVE_VERSION || !s.char?.fw?.cls || !Number.isFinite(s.seed)) return null;
    return { seed: s.seed, at: Array.isArray(s.at) ? s.at : null, cleared: s.cleared || {}, playedAt: s.playedAt ?? null, seconds: s.seconds || 0, char: s.char };
  } catch { return null; }
}

export function describe(save, className = c => c) {
  const s = unpackSave(save);
  if (!s) return { playedAt: null, lines: [] };
  const h = Math.floor(s.seconds / 3600), m = Math.floor((s.seconds % 3600) / 60);
  return {
    playedAt: s.playedAt,
    lines: [`${s.char.name}, level ${s.char.level} ${className(s.char.fw.cls)}`, `World ${s.seed}`, `Played ${h ? `${h} h ` : ''}${m} min`],
  };
}
