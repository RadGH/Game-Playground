#!/usr/bin/env node
// Source scan for the bug classes Radley keeps reporting (docs/lessons-from-games.md Part 4 check 2; owner 2026-11-11:
// "I don't want to have to report the same bug again"). Run on any game folder; exits 1 when something is found.
//   node tools/game-lint.mjs prototypes/rogueloot [--json] [--strict]
//   node tools/game-lint.mjs --all                 every game in prototypes/ (what the publish gate runs)
// Runs by itself on files Claude edits: tools/hooks/game-lint-hook.mjs (Stop hook in ~/.claude/settings.json).
// Code rules skip tests/, tools/, vendor/, node_modules/, editor/, docs/, data/ and lines marked `lint-ok: <why>`.
// Data rules (banned names, "muster") read data/**/*.json. Game rules (What's new) are reported at line 0.
// The rendered-page rules (nested scrollers, sideways scroll, long decimals on screen) live in shared/test/screen-text.js
// and run in each game's walk test (tools/walk-screens.mjs).
import { readFileSync, readdirSync, statSync, existsSync, realpathSync } from 'node:fs';
import { join, relative, extname, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const RULES = [
  { id: 'browser-popup', re: /(?<![\w.])(?:window\.)?(alert|confirm|prompt)\s*\(/, why: 'browser popup: use shared/dialog.js (ask / tell / askText / showCode)' },
  { id: 'browser-tooltip', re: /\btitle\s*=\s*["'`$]|\.title\s*=(?!=)|setAttribute\(\s*['"]title['"]/, why: 'browser tooltip: use the styled tooltip (data-tip), never title=' },
  { id: 'json-import', re: /with\s*\{\s*type\s*:\s*['"]json['"]\s*\}/, why: 'import attributes kill Steam Deck browsers: fetch the JSON' },
  { id: 'raw-decimal', re: /\.toFixed\(\s*[3-9]\s*\)/, why: 'more than 2 decimals on screen: use shared/format.js', display: true },
  { id: 'muster', re: /\bmuster/i, why: 'the owner banned the word "muster" in every game' },
  { id: 'root-path', re: /(?:\b(?:src|href|action)\s*=\s*["'`]|\bfetch\(\s*["'`]|\bimport\s*\(\s*["'`]|\bfrom\s+["'`]|url\(\s*["']?)\/(?![\/*])/, why: 'a path starting with / breaks on GitHub Pages (the site lives under /Game-Playground/): use a relative path', staticOnly: true },
  { id: 'emoji-icon', re: /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u, why: 'emoji used as an icon: one icon style per game (SVG set)', soft: true },
];
// docs/banned-names.md. Only names that are unambiguous as a player-facing word; the "(as a …)" ones are checked when
// they are a whole name on their own ("Rage", "Focus", "Fury", "Heroic", "Chi", "Stealth", "Ambush", "Corruption").
const BANNED_PHRASES = ['Mythic', 'Keystone', 'War Mode', 'Horde', 'Alliance', 'Hearthstone', 'Delve', 'Delver', 'Renown', 'Rested XP',
  'Honored', 'Revered', 'Exalted', 'Combo Points', 'Barkskin', 'Totemic Recall',
  'Soul Shards', 'Soul Shard', 'Arcane Charge', 'Lay on Hands', 'Consecration', 'Mass Resurrection', 'Healing Wave',
  'Mirror Image', 'Leap of Faith', 'Hellfire', 'Starfall', 'Soulbound', 'Flight Path', 'Skyway', 'Attunement'];
// (owner 2026-11-26: common ability words are allowed — Garrote, Cheap Shot, Counterspell, Last Stand, Stealth, Ambush,
// Blink, Swipe, Maul, Rake, Prowl came off the list; docs/banned-names.md "Ability names")
// words banned in any NAME (a `name` field in data): owner 2026-11-26 — "Rim Strike", "Iron Gyre", "Breaching Shove"
const BANNED_NAME_WORDS = /\b(rim|gyre|shove)\b/i;
// Everyday words that are only banned as a NAME on their own (a druid's "Maul", a resource called "Rage"); "War Maul" or
// "rake the coals" is fine.
const BANNED_WHOLE = ['Rage', 'Focus', 'Fury', 'Heroic', 'Chi', 'Corruption', 'Mythic+'];
const PHRASE_RE = new RegExp(`(^|[^\\w'])(${BANNED_PHRASES.map(s => s.replace(/[+ ]/g, m => m === '+' ? '\\+' : '\\s+')).join('|')})(?![\\w])`);
const SKIP_DIRS = new Set(['tests', 'tools', 'vendor', 'node_modules', 'editor', 'research', 'docs', 'data', '.git', 'shots', 'test-results', 'ops']);
const DATA_SKIP = new Set(['node_modules', '.git', 'tests', 'fixtures', 'synced']);
const BAD_NAMES = /(^|[\\/])(beacon|analytics|tracker|tracking|ads?)\.(js|mjs)$/i;

/** Places that make a live AudioContext in a file that does not use shared/audio-wake.js. Not offline ones, not tests or tools. */
export function ownContexts(dir) {
  const out = [];
  (function walk(d) {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) { if (!SKIP_DIRS.has(n) && !['tests', 'tools', 'server'].includes(n)) walk(p); continue; }
      if (!/\.(m?js|html)$/.test(n)) continue;
      const text = readFileSync(p, 'utf8'); if (!/AudioContext/.test(text) || /audio-wake\.js['"]/.test(text)) continue;
      const alias = text.match(/\b(\w+)\s*=[^;\n]*(?<!Offline)(?:\bAudioContext|webkitAudioContext)\b/)?.[1];
      text.split('\n').forEach((line, i) => {
        if (/lint-ok/.test(line)) return; const code = line.replace(/(^|[^:'"`])\/\/.*$/, '$1').replace(/^\s*\*.*$/, '');
        if (/\bnew\s*\(?[^()\n;]*(?:\b|\.)(?:webkit)?AudioContext\b/.test(code) || (alias && new RegExp(`\\bnew\\s+${alias}\\b`).test(code))) out.push({ file: relative(dir, p), line: i + 1, text: line });
      });
    }
  })(dir);
  return out;
}

/** Bug report pictures taken in a way that comes out black (lessons rule 121): one try without the kit's retry, or a copy of
 *  the old "biggest canvas" reader. Reviewed exceptions: their canvas is 2D or keeps its picture (measured 2026-12-30). */
const OWN_PICTURE_OK = new Set(['arcline', 'overdrive-frame']);
export function blackPictures(dir) {
  const out = [], name = dir.replace(/[\\/]+$/, '').split(/[\\/]/).pop();
  (function walk(d) {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) { if (!SKIP_DIRS.has(n) && !['tests', 'tools', 'server'].includes(n)) walk(p); continue; }
      if (!/\.(m?js|html)$/.test(n)) continue;
      const text = readFileSync(p, 'utf8'), copy = !OWN_PICTURE_OK.has(name) && /querySelectorAll\(['"`]canvas['"`]\)/.test(text);
      text.split('\n').forEach((line, i) => {
        if (/lint-ok/.test(line) || /^\s*(\/\/|\*)/.test(line)) return;
        if (/\breporter\??\.screenshot\(\)/.test(line) || (copy && /\.toDataURL\(/.test(line))) out.push({ file: relative(dir, p), line: i + 1, text: line });
      });
    }
  })(dir);
  return out;
}

export function lintGame(dir, { strict = false } = {}) {
  const found = [];
  const own = existsSync(join(dir, 'server')) || existsSync(join(dir, 'ops'));   // served at its own origin: / paths are fine
  const push = (rule, file, line, text, why) => found.push({ rule, file, line, text: String(text).trim().slice(0, 120), why });
  (function walk(d) {
    for (const n of readdirSync(d)) {
      const p = join(d, n), st = statSync(p);
      if (st.isDirectory()) { if (!SKIP_DIRS.has(n)) walk(p); continue; }
      const ext = extname(n);
      if (!['.js', '.mjs', '.html', '.css'].includes(ext)) continue;
      const rel = relative(dir, p);
      if (BAD_NAMES.test(p)) push('blocked-name', rel, 0, n, 'ad/tracker blockers block this file name and the page dies');
      const display = /(^|[\\/])(client|ui|hud)([\\/]|$)|\.html$/.test(rel);          // screen code (not sim maths)
      const serverSide = /(^|[\\/])server([\\/]|$)/.test(rel);
      readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
        if (/lint-ok/.test(line)) return;
        const code = ext === '.css' ? line.replace(/\/\*.*?\*\//g, '') : line.replace(/(^|[^:'"`])\/\/.*$/, '$1').replace(/^\s*\*.*$/, '').replace(/<!--.*?-->/g, '');
        for (const r of RULES) {
          if (ext === '.css' && r.id !== 'root-path') continue;
          if (r.soft && !strict) continue;
          if (r.staticOnly && (own || serverSide)) continue;
          if (r.display && !(display && /textContent|innerHTML|innerText|<[a-z]/.test(code))) continue;
          if (r.re.test(code)) push(r.id, rel, i + 1, line, r.why);
        }
      });
    }
  })(dir);
  // data: banned names and "muster" in any string VALUE of data/**/*.json (keys are code, not text)
  const dataDir = join(dir, 'data');
  if (existsSync(dataDir)) (function walk(d) {
    for (const n of readdirSync(d)) {
      const p = join(d, n), st = statSync(p);
      if (st.isDirectory()) { if (!DATA_SKIP.has(n)) walk(p); continue; }
      if (extname(n) !== '.json' || st.size > 8e6) continue;
      let json; try { json = JSON.parse(readFileSync(p, 'utf8')); } catch { continue; }
      const rel = relative(dir, p), hits = new Set();
      (function visit(v, path) {
        if (typeof v === 'string') {
          if (/lint-ok/.test(v)) return;
          if (/\bmuster/i.test(v)) hits.add(`muster|${path}|${v}`);
          const m = v.match(PHRASE_RE); if (m) hits.add(`banned-name|${path}|${m[2]}: ${v}`);
          if (BANNED_WHOLE.includes(v.trim())) hits.add(`banned-name|${path}|${v}`);
          if (/(^|\.)name$/.test(path) && BANNED_NAME_WORDS.test(v)) hits.add(`banned-name|${path}|${v}`);
        } else if (Array.isArray(v)) v.forEach((x, i) => visit(x, `${path}[${i}]`));
        else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!/^(_|\$)?(comment|notes?|todo|why|source|ref)$/i.test(k)) visit(x, path ? `${path}.${k}` : k);
      })(json, '');
      for (const h of hits) { const [rule, path, text] = h.split('|'); push(rule, rel, 0, `${path}: ${text}`, rule === 'muster' ? 'the owner banned the word "muster" in every game' : 'banned name (docs/banned-names.md): invent an original one'); }
    }
  })(dataDir);
  // game-wide: one class styled at the top level of two of the game's stylesheets (lessons rule 52 — Overdrive Frame
  // 2026-11-18: the HUD's 6 px armour bar and every screen header were both `.of-bar`, squashing the headers; a card
  // badge `.of-tag` boxed the title tagline). Games on the strict walk (new games) or --strict; `lint-ok` on the line opts out.
  const walkFile = join(dir, 'tests', 'walk.mjs');
  if (strict || (existsSync(walkFile) && /strict:\s*true/.test(readFileSync(walkFile, 'utf8')))) {
    const cssDir = join(dir, 'css'), where = new Map();
    if (existsSync(cssDir)) for (const f of readdirSync(cssDir).filter(n => n.endsWith('.css'))) {
      const lines = readFileSync(join(cssDir, f), 'utf8').split('\n');
      let depth = 0, inComment = false;
      lines.forEach((raw, i) => {
        let line = raw; if (inComment) { const e = line.indexOf('*/'); if (e < 0) return; line = line.slice(e + 2); inComment = false; }
        line = line.replace(/\/\*.*?\*\//g, ''); const o = line.indexOf('/*'); if (o >= 0) { line = line.slice(0, o); inComment = true; }
        const m = depth === 0 && !/lint-ok/.test(raw) && line.match(/^\s*(\.[a-zA-Z][\w-]*)\s*\{/);
        if (m) { if (!where.has(m[1])) where.set(m[1], []); where.get(m[1]).push([f, i + 1]); }
        for (const c of line) { if (c === '{') depth++; else if (c === '}') depth = Math.max(0, depth - 1); }
      });
    }
    for (const [cls, at] of where) { const files = [...new Set(at.map(x => x[0]))]; if (files.length > 1) push('css-class-twice', 'css/' + at[1][0], at[1][1], `${cls} also in css/${at[0][0]}:${at[0][1]}`, 'one class styled in two stylesheets: name classes after their screen (lessons rule 52)'); }
  }
  // game-wide: every game stops iPhone page zoom itself — iOS ignores user-scalable=no, a pinch or double-tap zooms the
  // game and the player can't get back out (Wyrmroad 2026-11-21, lessons H4; owner: "include that for most games").
  // shared/no-zoom.js. A game that really wants page zoom puts a `.lint-page-zoom-ok` file in its folder.
  if (existsSync(join(dir, 'index.html')) && !existsSync(join(dir, '.lint-page-zoom-ok'))) {
    let stops = false;
    (function walk(d) {
      for (const n of readdirSync(d)) {
        if (stops) return;
        const p = join(d, n), st = statSync(p);
        if (st.isDirectory()) { if (!SKIP_DIRS.has(n) && n !== 'server' && n !== 'tests') walk(p); continue; }
        if (/\.(m?js|html)$/.test(n) && /no-zoom\.js|gesturestart/.test(readFileSync(p, 'utf8'))) stops = true;
      }
    })(dir);
    if (!stops) push('ios-zoom', 'index.html', 0, 'page zoom on', 'every game stops iPhone page zoom: call stopPageZoom() from shared/no-zoom.js at start-up');
  }
  // per file: a sound context made by the game itself must be able to come back after the player was in another app. iOS
  // stops it and lets it start again only from inside a finished tap (Girderfall 2026-12-30, before that Kindlewild and
  // Oddhaven; lessons rule 139). The Sound Lab (sfx/) does this for its own context.
  for (const f of ownContexts(dir)) push('sound-wake', f.file, f.line, f.text, "a sound context of the game's own goes silent for good when an iPhone player switches apps: hand it to keepAudioAwake() from shared/audio-wake.js in this file (or play through sfx/)");
  // per file: a bug report's picture goes through the UI Kit's reporter.shoot() (Larkfield, Wyrmroad 2026-12-30)
  for (const f of blackPictures(dir)) push('report-picture', f.file, f.line, f.text, "a 3D view read outside the frame that drew it comes back black: take the picture with `await reporter.shoot()` from uikit/js/report.js (it tries the next frames and drops a black one); check with node tools/report-picture.mjs <game>");
  // game-wide: the touch guard on the game page. On an iPhone a long press started a text selection over the whole
  // game (blue tint, handles on the XP bar), opened the copy bubble and took the finger off the stick; a double tap
  // zoomed and stuck (Deepmark 2026-12-06, lessons rule 30). The game's own `user-select: none` didn't help: Safari
  // only reads `-webkit-user-select`. A game without touch play puts a `.lint-no-touch` file in its folder.
  if (existsSync(join(dir, 'index.html')) && !existsSync(join(dir, '.lint-no-touch')) && !existsSync(join(dir, '.lint-page-zoom-ok'))) {
    const html = readFileSync(join(dir, 'index.html'), 'utf8');
    if (!/<script[^>]+src="[^"]*shared\/touch-guard\.js"/.test(html)) {
      push('touch-guard', 'index.html', 0, 'no touch guard', 'add <script type="module" src="../../shared/touch-guard.js"></script> right AFTER the import map (no text selection, callout or page zoom on phones)');
    }
  }
  // game-wide: no module script before the import map. Safari ignores an import map that comes after any module
  // script, so bare imports ('three') fail and the page never loads — the touch guard was first put above the map in
  // 18 pages (2026-12-06: a friend's guest page and the games stuck on their loading screen on iPhone; desktop Chrome
  // merges late maps, so every desktop check passed).
  if (existsSync(join(dir, 'index.html'))) {
    const html = readFileSync(join(dir, 'index.html'), 'utf8');
    const mapAt = html.indexOf('type="importmap"'), modAt = html.search(/<script[^>]*type="module"/);
    if (mapAt >= 0 && modAt >= 0 && modAt < mapAt) {
      push('module-before-importmap', 'index.html', html.slice(0, modAt).split('\n').length, 'a module script comes before the import map', 'move every <script type="module"> below the <script type="importmap"> (Safari ignores a late import map: the game never loads on iPhone)');
    }
  }
  // game-wide: a What's new button (shared/whats-new.js + data/changelog.json, or the game's own)
  const hasNews = existsSync(join(dir, 'data', 'changelog.json')) || existsSync(join(dir, '.lint-has-whats-new'));
  if (!hasNews) push('no-whats-new', '(game)', 0, basename(dir), "every published game has a What's new button: shared/whats-new.js + data/changelog.json");
  return found;
}

/**
 * Warnings: shown by the command, never a failure (the publish gate, the hook and tests/game-quality only read lintGame).
 *   no-lag-report  the game has a "Report a bug" entry but no "Send a lag report" (owner 2026-12-12: "standardize adding a
 *                  lag report in games too so I can give some diagnostic data about the low fps"; game-standards §5:
 *                  uikit/js/lagreport.js + shared/lagmeter.js). A game with no frames to measure puts a `.lint-no-lag-report` file in its folder.
 */
export function lintWarnings(dir) {
  const out = [];
  if (existsSync(join(dir, '.lint-no-lag-report'))) return out;
  let report = null, lagReport = false;
  (function walk(d) {
    for (const n of readdirSync(d)) {
      if (lagReport) return;
      const p = join(d, n), st = statSync(p);
      if (st.isDirectory()) { if (!SKIP_DIRS.has(n) && n !== 'server') walk(p); continue; }
      if (!/\.(m?js|html)$/.test(n)) continue;
      const text = readFileSync(p, 'utf8');
      if (/send a lag report|openLagReport|lagreport\.js/i.test(text)) lagReport = true;
      if (!report && /report a bug/i.test(text)) report = { file: relative(dir, p), line: text.split('\n').findIndex(l => /report a bug/i.test(l)) + 1 };
    }
  })(dir);
  if (report && !lagReport) out.push({ rule: 'no-lag-report', file: report.file, line: report.line, text: 'Report a bug, but no Send a lag report', why: 'the ☰ menu needs "Send a lag report" next to "Report a bug": uikit/js/lagreport.js + shared/lagmeter.js (game-standards §5)', warn: true });
  return out;
}

export function allGames(root = join(dirname(fileURLToPath(import.meta.url)), '..')) {
  const base = join(root, 'prototypes');
  return readdirSync(base).map(n => join(base, n)).filter(p => { try { return statSync(p).isDirectory() && existsSync(join(p, 'index.html')); } catch { return false; } });
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), flags = args.filter(a => a.startsWith('--')), dirs = args.filter(a => !a.startsWith('--'));
  const strict = flags.includes('--strict'), asJson = flags.includes('--json');
  const games = flags.includes('--all') ? allGames() : dirs;
  if (!games.length) { console.error('usage: node tools/game-lint.mjs <game folder>… | --all  [--json] [--strict]'); process.exit(2); }
  let total = 0; const all = {};
  for (const g of games) {
    const found = lintGame(g, { strict }); total += found.length; all[g] = found;
    if (asJson) continue;
    for (const w of lintWarnings(g)) console.log(`${g.replace(/\/$/, '')}/${w.file}:${w.line}  [warning: ${w.rule}] ${w.why}`);
    if (!found.length) { console.log(`game-lint: ${g} clean`); continue; }
    for (const f of found) console.log(`${g.replace(/\/$/, '')}/${f.file}:${f.line}  [${f.rule}] ${f.why}\n    ${f.text}`);
    console.log(`game-lint: ${found.length} problem(s) in ${g}\n`);
  }
  if (asJson) console.log(JSON.stringify(games.length === 1 ? all[games[0]] : all, null, 1));
  process.exit(total ? 1 : 0);
}
