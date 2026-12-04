// Icon Kit — per-game icon coverage (Codex backlog row "Icon Kit", 2026-12-01).
//
// For one game: every spell, item, move and button it shows, read from the game's OWN data by a small adapter
// (js/coverage/<game>.js, listed in data/coverage-games.json), and which picture each one gets:
//
//   authored  art made for this one thing in the game's current look (a Codex painting picked for it, an item
//             picture drawn from the worn 3D model)
//   legacy    a picture made for this thing, but from an older or simpler set: the old icon library, a game's own
//             line glyph, a drawn stand-in still waiting for its painting
//   generic   a shared picture standing in because nothing was made for it (the kit's "some fire spell" glyph,
//             a slot outline, an info mark)
//   missing   nothing is drawn at all
//
// It also finds REPEATS on a hotbar: two buttons on the same bar that show the same picture (a player can't tell them
// apart at a glance). A repeat with a generic picture in it is the one to fix first.
//
// Pure: no DOM, no fetch. The adapters get `readJson(url)` / `readText(url)` from the caller (fetch in the browser,
// fs under Node), so tests run every adapter on the real game data.
//
// An entry (what an adapter returns, one per thing the game draws):
//   { id, name, group: 'spell'|'passive'|'item'|'move'|'button', source, picture, bars: [barId…], why, sub?, draw? }
//   picture  a stable key for the picture shown ('kit:fire-bolt', 'wr:info'…): equal keys = the same picture
//   bars     the hotbars it can sit on together (a class's action bar); [] = never on a bar
//   draw     optional (size) => html, for the review page only

export const SOURCES = Object.freeze({
  authored: { label: 'Authored art', note: 'made for this one thing in the game\'s look' },
  legacy: { label: 'Legacy glyph', note: 'made for it, from an older or simpler set' },
  generic: { label: 'Generic fallback', note: 'a shared picture: nothing was made for it' },
  missing: { label: 'Missing', note: 'nothing is drawn' },
});
export const SOURCE_IDS = Object.freeze(Object.keys(SOURCES));
export const GROUPS = Object.freeze({
  spell: 'Spells', passive: 'Passives', move: 'Moves', item: 'Items', button: 'Buttons',
});

/** painted art, or a drawn ability-library icon (round 4: made for this one ability, in the small-size style) */
const isPainted = g => !!g?.vector || (!!g?.file && !/\.svg$/i.test(g.file));

/**
 * A spell as the Icon Kit draws it (`kit.iconFor`): a fallback pick is generic; a painted glyph picked by name or by
 * element + kind is authored; a named pick shown as a drawn stand-in (its painting is the wrong colour, or not
 * painted yet) is legacy.
 */
export function kitSpellSource(kit, row, cls, look = {}) {
  const pick = kit.iconFor(row, cls, look);
  const g = kit.glyph(pick.glyph);
  const drawn = pick.spec.glyphArt === 'drawn' || !isPainted(g);
  const source = pick.fallback ? 'generic' : drawn ? 'legacy' : 'authored';
  return { source, picture: `kit:${pick.glyph}${drawn ? ':drawn' : ''}`, why: `${g?.name || pick.glyph}: ${pick.why}`, pick };
}

/** An item as the Icon Kit draws it (`kit.itemIconFor`): its own base picture painted = authored, drawn = legacy. */
export function kitItemSource(kit, item) {
  const pick = kit.itemIconFor(item);
  const g = kit.glyph(pick.glyph);
  const source = pick.fallback ? 'generic' : isPainted(g) ? 'authored' : 'legacy';
  return { source, picture: `kit:${pick.glyph}`, why: `${g?.name || pick.glyph}: ${pick.why}${source === 'legacy' ? ' (old item picture until its painting lands)' : ''}`, pick };
}

/** Problems with an adapter's entries (an empty list = fine). */
export function validateEntries(entries) {
  const errs = [], seen = new Set();
  if (!Array.isArray(entries)) return ['entries is not a list'];
  entries.forEach((e, i) => {
    const at = `entry ${i} (${e?.id ?? '?'})`;
    if (!e || typeof e !== 'object') { errs.push(`${at}: not an object`); return; }
    if (!e.id) errs.push(`${at}: no id`);
    if (!e.name) errs.push(`${at}: no name`);
    if (!GROUPS[e.group]) errs.push(`${at}: unknown group "${e.group}"`);
    if (!SOURCES[e.source]) errs.push(`${at}: unknown source "${e.source}"`);
    if (e.source !== 'missing' && !e.picture) errs.push(`${at}: no picture key`);
    if (e.bars != null && !Array.isArray(e.bars)) errs.push(`${at}: bars is not a list`);
    const k = `${e.group}|${e.id}|${(e.bars || []).join(',')}`;
    if (seen.has(k)) errs.push(`${at}: listed twice`);
    seen.add(k);
  });
  return errs;
}

/**
 * Pictures shown more than once on the same hotbar. One row per (bar, picture) that two or more entries share:
 * { bar, picture, ids, names, generic } — `generic` when any of them is a generic fallback (fix these first).
 * Missing pictures are not repeats (they are already counted as missing).
 */
export function findRepeats(entries) {
  const by = new Map();
  for (const e of entries) {
    if (e.source === 'missing' || !e.picture) continue;
    for (const bar of e.bars || []) {
      const k = `${bar}\u0000${e.picture}`;
      if (!by.has(k)) by.set(k, { bar, picture: e.picture, list: [] });
      by.get(k).list.push(e);
    }
  }
  const out = [];
  for (const { bar, picture, list } of by.values()) {
    const uniq = [...new Map(list.map(e => [e.id, e])).values()];
    if (uniq.length < 2) continue;
    out.push({ bar, picture, ids: uniq.map(e => e.id), names: uniq.map(e => e.name), generic: uniq.some(e => e.source === 'generic') });
  }
  return out.sort((a, b) => (b.generic - a.generic) || (b.ids.length - a.ids.length) || a.bar.localeCompare(b.bar) || a.picture.localeCompare(b.picture));
}

/**
 * The numbers for one game: totals by source (whole list and per group), the share with authored art, and the
 * hotbar repeats. `unique: true` (default) counts a thing shown on several bars once (a spell two classes share).
 */
export function coverage(entries, { unique = true } = {}) {
  const list = unique ? [...new Map(entries.map(e => [`${e.group}|${e.id}`, e])).values()] : entries;
  const zero = () => Object.fromEntries(SOURCE_IDS.map(s => [s, 0]));
  const bySource = zero(), byGroup = {};
  for (const e of list) {
    bySource[e.source] = (bySource[e.source] || 0) + 1;
    (byGroup[e.group] ??= zero())[e.source]++;
  }
  const total = list.length;
  const repeats = findRepeats(entries);
  const flagged = new Set();
  for (const r of repeats) for (const id of r.ids) flagged.add(`${r.bar}|${id}`);
  return {
    total, bySource, byGroup,
    authoredShare: total ? bySource.authored / total : 0,
    repeats,
    genericRepeats: repeats.filter(r => r.generic),
    flagged,
  };
}

/** Plain-words share: 0.4567 → "46%" (never "45.67%"). */
export const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : '0%');

/**
 * Read a simple array literal from a game's source file, e.g. `const WINS = [['bag', 'bag', 'Bag'], …];`, so an adapter
 * can list the buttons a game builds in code without importing that (DOM-using) file. Strings, numbers, nested arrays
 * only. Returns null when it is not there or is not that simple.
 */
export function arrayLiteral(text, name) {
  const m = new RegExp(`const\\s+${name}\\s*=\\s*\\[`).exec(String(text || ''));
  if (!m) return null;
  let i = m.index + m[0].length - 1, depth = 0, q = null;
  const start = i;
  for (; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
    if (c === '\'' || c === '"' || c === '`') q = c;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) break;
  }
  const src = text.slice(start, i + 1)
    .replace(/'((?:[^'\\]|\\.)*)'/g, (_, s) => JSON.stringify(s.replace(/\\'/g, '\'')))
    .replace(/,\s*]/g, ']');
  try { return JSON.parse(src); } catch { return null; }
}

/**
 * Run one game's adapter. `game`: a row of data/coverage-games.json. `env`: { kit, root (URL of the playground root),
 * readJson(url), readText(url), importModule(url) }. Returns { game, entries, bars, notes, sources, problems, stats }.
 */
export async function collectGame(game, env) {
  if (!game?.adapter) throw new Error(`coverage: ${game?.name || game?.id || 'game'} has no adapter yet`);
  const mod = await env.importModule(new URL(game.adapter, env.base || new URL('../', import.meta.url)).href);
  const adapter = mod.default || mod;
  const out = await adapter.collect(env);
  const entries = out.entries || [];
  return { game, entries, bars: out.bars || {}, notes: out.notes || [], sources: out.sources || adapter.sources || [], problems: validateEntries(entries), stats: coverage(entries) };
}
