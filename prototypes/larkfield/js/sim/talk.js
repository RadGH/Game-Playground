// Larkfield — choosing what a person says (PLAN §2.19). PURE. Lines are hand-written per person (data/lines/*.txt →
// data/lines.json, helper C); this module picks one:
//   slot → keep blocks whose tags ALL match → score (more tags = higher; a line used in the last 5 days is out; a block
//   used in the last 2 days × 0.3; a mood tag that fits + 0.5) → pick from the top 3, seeded per person per day per slot
//   (co-op players hear the same thing) → expand the few templates ({player.short}, {player.name}, {farm.name},
//   {~a|b|c}). The anti-repeat memory is shared (one per person on the farm).
//
//   matches(tags, have)                         a block's tags against the moment's facts
//   pickLine(lines, slot, have, memory, { day, seed, person, vars })  → { text, g?, e?, key, block } | null
//   remember(memory, pick, day)                 mark a line and its block used
//   talkSlot(rec, day, talksToday)              'greet' (first talk of the day) · 'small' (second) · 'bye' (later)
//   timeBand(minute, season, data)              the `time` tag (sky.js timeName)
import { createRng, hashSeed } from './rng.js';

const NUMERIC = new Set(['lvl', 'hearts', 'year', 'players']);
function tagMatch(k, want, have) {
  const v = have[k];
  if (v === undefined || v === null) return false;
  if (NUMERIC.has(k)) {
    if (Array.isArray(want)) return v >= want[0] && v <= want[1];
    if (typeof want === 'string' && want.endsWith('+')) return v >= +want.slice(0, -1);
    return v === +want;
  }
  if (Array.isArray(want)) return want.includes(v) || (Array.isArray(v) && v.some(x => want.includes(x)));
  if (Array.isArray(v)) return v.includes(want);
  return String(v) === String(want);
}
export const matches = (tags = {}, have = {}) => Object.entries(tags).every(([k, w]) => tagMatch(k, w, have));

const slotOk = (blockSlot, slot) => blockSlot === slot || (slot.endsWith(':*') && blockSlot.startsWith(slot.slice(0, -1)));

export function pickLine(lines, slot, have, memory = {}, { day = 0, seed = 0, person = '', vars = {} } = {}) {
  const used = memory.used || {}, blocks = memory.blocks || {};
  const cands = [];
  (lines || []).forEach((b, bi) => {
    if (!slotOk(b.slot, slot) || !matches(b.tags, have)) return;
    const bkey = `${b.slot}#${bi}`;
    const blockMul = blocks[bkey] != null && day - blocks[bkey] < 2 ? 0.3 : 1;
    const n = Object.keys(b.tags || {}).length;
    const moodFit = b.tags?.mood && have.mood && tagMatch('mood', b.tags.mood, have) ? 0.5 : 0;
    b.lines.forEach((l, li) => {
      const key = `${bkey}.${li}`;
      if (used[key] != null && day - used[key] < 5) return;
      cands.push({ key, bkey, block: bi, line: l, score: (1 + n + moodFit) * blockMul });
    });
  });
  if (!cands.length) return null;
  cands.sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1));
  const top = cands.slice(0, 3);
  const r = createRng(hashSeed('talk', seed, person, day, slot));
  const c = top[Math.floor(r.next() * top.length)];
  const answers = Array.isArray(c.line.answers) ? c.line.answers.map(a => ({ ...a, text: expand(a.text, vars, r), reply: a.reply ? expand(a.reply, vars, r) : null })) : null;
  return { text: expand(c.line.text, vars, r), g: c.line.g, e: c.line.e, key: c.key, bkey: c.bkey, block: c.block, slot: c.bkey.split('#')[0], ...(answers ? { answers } : {}) };
}

export function remember(memory, pick, day) {
  if (!pick) return memory;
  memory.used ||= {}; memory.blocks ||= {};
  memory.used[pick.key] = day; memory.blocks[pick.bkey] = day;
  for (const [k, d] of Object.entries(memory.used)) if (day - d >= 5) delete memory.used[k];
  for (const [k, d] of Object.entries(memory.blocks)) if (day - d >= 2) delete memory.blocks[k];
  return memory;
}

export function expand(text, vars = {}, r = createRng(1)) {
  return String(text)
    .replace(/\{~([^}]+)\}/g, (_, opts) => { const o = opts.split('|'); return o[Math.floor(r.next() * o.length)]; })
    .replace(/\{([a-z_]+)\.([a-z_]+)\}/g, (m, a, b) => (vars[a]?.[b] != null ? String(vars[a][b]) : m));
}

/** The first talk of the day greets; the second is small talk; after that a short goodbye. */
export function talkSlot(talksToday) { return talksToday <= 0 ? 'greet' : talksToday === 1 ? 'small' : 'bye'; }
