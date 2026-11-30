#!/usr/bin/env node
// unit-scope.mjs <old-ref> <new-ref> — which unit-test globs publish-stable runs (owner 2026-11-30: publishing must be
// fast; "Stop testing old games!"). Prints the globs from package.json "test:unit" whose folder changed between the
// published stable commit and the one being published, one per line — nothing when no tested folder changed.
//   - A glob's folder is the part before its tests/ folder: prototypes/wyrmroad/tests/sim/*.test.mjs -> prototypes/wyrmroad,
//     avatar-3d/chibi4/tests/*.test.js -> avatar-3d/chibi4. The glob runs when any changed file is inside that folder.
//   - The top-level tests/*.test.js (site-wide checks) run when tests/, shared/, data/ or a top-level file changed.
//   - tools/test-skip.json "skip": folders or test-file patterns never tested at publish (abandoned work). They still run by hand:
//     `npm run test:unit` runs everything.
//   - No <old-ref> (first publish) -> every glob not skipped.
// Used by tools/publish-stable.sh; run it by hand to see what a publish would test.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [oldRef, newRef = 'HEAD'] = process.argv.slice(2);
const globs = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts['test:unit']
  .replace(/^node\s+--test\s+/, '').split(/\s+/).filter(Boolean);
const skipFile = join(ROOT, 'tools', 'test-skip.json');
const skip = existsSync(skipFile) ? JSON.parse(readFileSync(skipFile, 'utf8')).skip.map(s => s.replace(/\/$/, '')) : [];

// "skip" entries are folders (prototypes/farhold) or test-file patterns with * (avatar-3d/tests/chibi3*.test.js).
// A glob that only SOME skipped files fall under is expanded into its remaining files.
const toRe = p => new RegExp('^' + p.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*') + '$');
const fileSkips = skip.filter(s => s.includes('*') || /\.m?js$/.test(s)).map(toRe);
const dirSkips = skip.filter(s => !s.includes('*') && !/\.m?js$/.test(s));
const expand = g => {   // tests/*.test.js -> the files it matches (only the last path part may have a *)
  const dir = g.slice(0, g.lastIndexOf('/')), re = toRe(g.slice(g.lastIndexOf('/') + 1));
  try { return readdirSync(join(ROOT, dir)).filter(f => re.test(f)).map(f => `${dir}/${f}`).sort(); } catch { return []; }
};
const owner = g => { const i = g.indexOf('tests/'); return i <= 0 ? '' : g.slice(0, i - 1); };
const changed = oldRef
  ? execFileSync('git', ['diff', '--name-only', oldRef, newRef], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }).split('\n').filter(Boolean)
  : null;

for (const g of globs) {
  const o = owner(g);
  if (o && dirSkips.some(s => o === s || o.startsWith(s + '/'))) continue;
  const hit = !changed || (o
    ? changed.some(f => f.startsWith(o + '/'))
    : changed.some(f => /^(tests|shared|data)\//.test(f) || !f.includes('/')));
  if (!hit) continue;
  const files = expand(g), keep = files.filter(f => !fileSkips.some(re => re.test(f)));
  if (keep.length === files.length) console.log(g);          // nothing skipped inside it: pass the glob as is
  else for (const f of keep) console.log(f);
}
