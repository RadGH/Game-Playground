// node --test prototypes/oathwild/tests/rules/purity.test.mjs
//
// js/rules/ is PURE: no three.js, no DOM, no storage, no fetch, no wall clock, no unseeded dice, no
// timers, no sockets — so the same modules run on the server, in the browser and in these tests,
// and a fight replays exactly from its seed. Only js/rules/farhold.js reaches outside js/rules/
// (Farhold, Emberveil, Thousandvale's rules, shared/format.js, shared/crowd.js), so there is one list of what
// Oathwild borrows. Only boot.js may read files (once, at start-up).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RULES = join(dirname(fileURLToPath(import.meta.url)), '../../js/rules');
const files = readdirSync(RULES).filter(f => f.endsWith('.js'));
const code = f => readFileSync(join(RULES, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

const BANNED = [
  [/from ['"]three['"]|import\(['"]three['"]\)/, 'three.js'], [/\bwindow\./, 'window'], [/\bdocument\./, 'document'],
  [/\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/, 'storage'], [/\bfetch\(/, 'fetch'], [/\bXMLHttpRequest\b|\bWebSocket\b/, 'network'],
  [/Math\.random\(/, 'Math.random'], [/Date\.now\(|new Date\(/, 'wall clock'], [/performance\.now\(/, 'performance.now'],
  [/from ['"]node:|from ['"]ws['"]/, 'node built-ins / sockets'], [/\bsetTimeout\(|\bsetInterval\(/, 'timers (the world clock is world.t)'],
  [/\bconsole\.log\(/, 'console.log'],
];
const LOADERS = new Set(['boot.js']);

test('no rules file touches three.js, the DOM, storage, the network, clocks, timers or unseeded dice', () => {
  const bad = [];
  for (const f of files) for (const [re, what] of BANNED) if (re.test(code(f)) && !(LOADERS.has(f) && /fetch|node built-ins/.test(what))) bad.push(`${f}: ${what}`);
  assert.deepEqual(bad, []);
});

test('only farhold.js imports from outside js/rules (Farhold, Emberveil, Thousandvale rules, shared/format.js, shared/crowd.js)', () => {
  const bad = [];
  for (const f of files) {
    for (const m of code(f).matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)) {
      const spec = m[1];
      if (f === 'farhold.js') {
        if (!/^\.\.\/\.\.\/\.\.\/(farhold\/js|emberveil\/js|thousandvale\/js\/rules)\/[\w-]+\.js$|^\.\.\/\.\.\/\.\.\/\.\.\/shared\/(format|crowd)\.js$/.test(spec)) bad.push(`${f}: ${spec}`);
        continue;
      }
      if (LOADERS.has(f) && spec === 'node:fs/promises') continue;
      if (!/^\.\/[\w-]+\.js$/.test(spec)) bad.push(`${f}: ${spec}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('every rules module loads in plain Node', async () => {
  for (const f of files) await assert.doesNotReject(import(pathToFileURL(join(RULES, f)).href), f);
});

test('seeded everywhere: every Farhold call that rolls dice is handed a generator', () => {
  const bad = [];
  for (const f of files) {
    const c = code(f);
    for (const m of c.matchAll(/\.makeEnemy\(([^;]*?)\)/g)) if (m[1].split(',').length < 3) bad.push(`${f}: makeEnemy without rng`);
    for (const m of c.matchAll(/rpg\.strike\(([^;]*?)\)/g)) if (!/rng/.test(m[1])) bad.push(`${f}: rpg.strike without the world rng`);
    for (const m of c.matchAll(/loot\.generate\(([^;]*?)\)/g)) if (!/rng/.test(m[1])) bad.push(`${f}: loot.generate without rng`);
    if (/\brpg\.rng\(\)|rules\.rng\(\)/.test(c)) bad.push(`${f}: a shared engine rng — use the world's or the container's`);
  }
  assert.deepEqual(bad, []);
});
