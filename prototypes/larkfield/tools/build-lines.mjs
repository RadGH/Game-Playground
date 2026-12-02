#!/usr/bin/env node
// Larkfield lines (PLAN §2.19): data/lines/<person>.txt (readable, hand-written) → data/lines.json (what the sim's
// talk.js reads). Safe to run more than once; the output is the same for the same text. Copied in spirit from
// Oddhaven's tools/build-lines.mjs, with Larkfield's tag headers.
//   node prototypes/larkfield/tools/build-lines.mjs           write data/lines.json
//   node prototypes/larkfield/tools/build-lines.mjs --check   fail if data/lines.json is out of date or a line is bad
//
// A file: `# <slot> <tag>:<value> … {g:<gesture>} {e:<expression>}` starts a block; every non-empty line after it is
// one line of that block until the next header. A line may end with its own {g:…} {e:…}. Chat topics: the question
// is the block's line; `> good|neutral|poor: <answer> | <their reply>` rows are the 2–3 answers.
//   slots: greet · small · chat:<topic> · gift:loved|liked|neutral|disliked · birthday · bye · shop · request · event · festival
//   tags:  lvl:0-2 | lvl:5+ | lvl:3 · season · time:dawn|morning|day|evening|night · weather:<Biome Kit id> · mood · place ·
//          item · when (birthday: before|day|after) · weekday — a comma makes a list (time:dawn,morning)
// Lines are ≤ 140 characters; templates: {player.short} {player.name} {farm.name} {~a|b|c}.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const MAX_CHARS = 140;
export const SLOTS = /^(greet|small|bye|shop|birthday|request|event|festival|chat:[a-z_]+|gift:(loved|liked|neutral|disliked))$/;
export const TAGS = new Set(['lvl', 'season', 'time', 'weather', 'mood', 'place', 'item', 'when', 'weekday', 'players', 'project', 'news', 'festival', 'eve']);
export const GESTURES = new Set(['nod', 'head_shake', 'shrug', 'wave', 'laugh', 'chuckle', 'sigh', 'arms_crossed', 'hands_on_hips', 'scratch_head', 'point',
  'beckon', 'hand_on_chest', 'hands_clasped', 'thumbs_up', 'hand_to_forehead', 'wipe_brow', 'rub_hands', 'hug_self', 'look_away', 'lean_in', 'tip_hat',
  'hold_mug', 'check_notebook', 'think', 'wag_finger', 'shush']);
export const EXPRESSIONS = new Set(['neutral', 'happy', 'laughing', 'shy_pleased', 'surprised', 'sad', 'worried', 'annoyed', 'thinking', 'tired', 'proud']);
export const TEMPLATES = new Set(['player.short', 'player.name', 'farm.name']);
const SCORES = new Set(['good', 'neutral', 'poor']);

function marks(s) {
  const out = {};
  const text = s.replace(/\s*\{([ge]):([a-z_]+)\}/g, (_, k, v) => { out[k] = v; return ''; }).trim();
  return { text, ...out };
}
function tagValue(k, v) {
  if (k === 'lvl' || k === 'players') {
    if (/^\d+-\d+$/.test(v)) return v.split('-').map(Number);
    if (/^\d+\+$/.test(v)) return v;
    if (/^\d+$/.test(v)) return +v;
    throw new Error(`bad ${k}: ${v}`);
  }
  return v.includes(',') ? v.split(',') : v;
}

/** Parse one person's text → { blocks, problems } (pure; used by the tool and the tests). */
export function parseLines(text, file = '') {
  const blocks = [], problems = [];
  let cur = null;
  text.split(/\r?\n/).forEach((raw, i) => {
    const at = `${file}:${i + 1}`;
    const line = raw.trim();
    if (!line) return;
    if (line.startsWith('#')) {
      const head = line.slice(1).trim();
      if (!/^(greet|small|bye|shop|birthday|request|event|festival|chat|gift)( |:|$)/.test(head)) { cur = null; return; }   // any other # line is a comment
      const m = marks(head);
      const [slot, ...parts] = m.text.split(/\s+/);
      if (!SLOTS.test(slot)) { problems.push(`${at} unknown slot "${slot}"`); cur = null; return; }
      const tags = {};
      for (const p of parts) {
        const [k, v] = p.split(':');
        if (!TAGS.has(k) || v == null || v === '') { problems.push(`${at} unknown tag "${p}"`); continue; }
        try { tags[k] = tagValue(k, v); } catch (e) { problems.push(`${at} ${e.message}`); }
      }
      cur = { slot, tags, lines: [] };
      if (m.g) cur.g = m.g;
      if (m.e) cur.e = m.e;
      blocks.push(cur);
      return;
    }
    if (!cur) { problems.push(`${at} a line before any header`); return; }
    if (line.startsWith('>')) {
      const mm = /^>\s*(good|neutral|poor)\s*:\s*(.+?)(?:\s*\|\s*(.+))?$/.exec(line);
      const last = cur.lines[cur.lines.length - 1];
      if (!mm || !last) { problems.push(`${at} bad answer row`); return; }
      if (!SCORES.has(mm[1])) problems.push(`${at} bad score`);
      const reply = mm[3] ? marks(mm[3]) : null;
      (last.answers ||= []).push({ score: mm[1], text: mm[2].trim(), ...(reply ? { reply: reply.text, ...(reply.g ? { g: reply.g } : {}), ...(reply.e ? { e: reply.e } : {}) } : {}) });
      return;
    }
    const l = marks(line);
    const row = { text: l.text };
    const g = l.g || cur.g, e = l.e || cur.e;
    if (g) row.g = g;
    if (e) row.e = e;
    cur.lines.push(row);
  });
  // checks every line, answer and reply
  for (const b of blocks) {
    if (!b.lines.length) problems.push(`${file} ${b.slot} ${JSON.stringify(b.tags)}: an empty block`);
    for (const l of b.lines) {
      for (const t of [l.text, ...(l.answers || []).flatMap(a => [a.text, a.reply || ''])]) {
        if (t.length > MAX_CHARS) problems.push(`${file}: over ${MAX_CHARS} characters (${t.length}): ${t}`);
        for (const m of t.matchAll(/\{([^}]*)\}/g)) if (!m[1].startsWith('~') && !TEMPLATES.has(m[1])) problems.push(`${file}: unknown template {${m[1]}} in: ${t}`);
      }
      for (const x of [l, ...(l.answers || [])]) {
        if (x.g && !GESTURES.has(x.g)) problems.push(`${file}: unknown gesture ${x.g}`);
        if (x.e && !EXPRESSIONS.has(x.e)) problems.push(`${file}: unknown expression ${x.e}`);
      }
      if (b.slot.startsWith('chat:') && !(l.answers?.length >= 2 && l.answers.length <= 3)) problems.push(`${file} ${b.slot}: a chat line needs 2–3 answers`);
    }
    delete b.g; delete b.e;
  }
  return { blocks, problems };
}

const DOC = 'Built from data/lines/*.txt by tools/build-lines.mjs (helper C) — do not edit by hand; run the tool after changing a .txt. Per person: blocks of { slot, tags, lines: [{ text, g?, e?, answers? }] }. slot = greet | small | chat:<topic> | gift:<tier> | birthday | request | event | festival | bye | shop; tags = the header\'s filters (lvl [a, b] or "5+", season, time, weather, mood, place, item, when…); g = gesture id, e = expression id; a chat line carries answers [{ score: good | neutral | poor, text, reply?, g?, e? }].';

/** Every person's file → the lines.json object (+ problems). */
export function buildLines(dir) {
  const out = { _doc: DOC }, problems = [];
  for (const f of readdirSync(dir).filter(n => n.endsWith('.txt')).sort()) {
    const r = parseLines(readFileSync(new URL(f, dir), 'utf8'), f);
    out[f.replace(/\.txt$/, '')] = r.blocks;
    problems.push(...r.problems);
  }
  return { json: out, problems };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = new URL('../data/lines/', import.meta.url), file = new URL('../data/lines.json', import.meta.url);
  const { json, problems } = buildLines(dir);
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  const text = JSON.stringify(json, null, 1) + '\n';
  const count = Object.entries(json).filter(([k]) => !k.startsWith('_')).reduce((n, [, bs]) => n + bs.reduce((m, b) => m + b.lines.length, 0), 0);
  if (process.argv.includes('--check')) {
    const now = existsSync(file) ? readFileSync(file, 'utf8') : '';
    if (now !== text) { console.error('data/lines.json is out of date: run node prototypes/larkfield/tools/build-lines.mjs'); process.exit(1); }
    console.log(`lines.json is current: ${count} lines`);
  } else {
    writeFileSync(file, text);
    console.log(`${count} lines for ${Object.keys(json).length - 1} people → data/lines.json`);
  }
}
