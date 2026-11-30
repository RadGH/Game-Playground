#!/usr/bin/env node
// unit-scope.mjs <old-ref> <new-ref> — which unit-test globs publish-stable runs (owner 2026-11-30: publishing must be
// fast; "Stop testing old games!"). Prints the globs from package.json "test:unit" whose folder changed between the
// published stable commit and the one being published, one per line — nothing when no tested folder changed.
//   - A glob's folder is the part before its tests/ folder: prototypes/wyrmroad/tests/sim/*.test.mjs -> prototypes/wyrmroad,
//     avatar-3d/chibi4/tests/*.test.js -> avatar-3d/chibi4. The glob runs when any changed file is inside that folder.
//   - The top-level tests/*.test.js (site-wide checks) run when tests/, shared/, data/ or a top-level file changed.
//   - tools/test-skip.json "skip": folders never tested at publish (abandoned games). Their tests still run by hand:
//     `npm run test:unit` runs everything.
//   - No <old-ref> (first publish) -> every glob not skipped.
// Used by tools/publish-stable.sh; run it by hand to see what a publish would test.
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [oldRef, newRef = 'HEAD'] = process.argv.slice(2);
const globs = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts['test:unit']
  .replace(/^node\s+--test\s+/, '').split(/\s+/).filter(Boolean);
const skipFile = join(ROOT, 'tools', 'test-skip.json');
const skip = existsSync(skipFile) ? JSON.parse(readFileSync(skipFile, 'utf8')).skip.map(s => s.replace(/\/$/, '')) : [];

const owner = g => { const i = g.indexOf('tests/'); return i <= 0 ? '' : g.slice(0, i - 1); };
const changed = oldRef
  ? execFileSync('git', ['diff', '--name-only', oldRef, newRef], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }).split('\n').filter(Boolean)
  : null;

for (const g of globs) {
  const o = owner(g);
  if (o && skip.some(s => o === s || o.startsWith(s + '/'))) continue;
  if (!changed) { console.log(g); continue; }
  const hit = o
    ? changed.some(f => f.startsWith(o + '/'))
    : changed.some(f => /^(tests|shared|data)\//.test(f) || !f.includes('/'));
  if (hit) console.log(g);
}
