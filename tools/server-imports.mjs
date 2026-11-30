#!/usr/bin/env node
// server-imports.mjs <entry> [--allow a,b,c] — every repo file a Node server imports (static + literal dynamic
// imports, followed recursively), as repo-relative paths. With --allow (the release's folder list, e.g. the ALLOW
// list in rads-game-server server/rgs), prints only the files OUTSIDE it and exits 1 if there are any.
// Why: 2026-11-30 the Oathwild world server release lacked housekit/ (terrain.js had started importing it), the
// droplet refused to start it and rolled back. Run before a release: node tools/server-imports.mjs
//   prototypes/oathwild/server/main.mjs --allow "$(…ALLOW list…)"
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const entry = resolve(ROOT, args[0] || '');
const ai = args.indexOf('--allow');
const allow = ai >= 0 ? args[ai + 1].split(/[\s,]+/).filter(Boolean).map(s => s.replace(/\/$/, '')) : null;

const strip = s => s.replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1').replace(/\/\*[\s\S]*?\*\//g, '');
const RES = [/\bimport\s+[^'"`;]*?from\s*['"]([^'"]+)['"]/g, /\bexport\s+[^'"`;]*?from\s*['"]([^'"]+)['"]/g,
  /\bimport\s*['"]([^'"]+)['"]/g, /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  /new\s+URL\s*\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url/g];   // data files read by URL count too

const seen = new Set(), queue = [entry];
while (queue.length) {
  const f = queue.pop();
  if (seen.has(f) || !existsSync(f) || statSync(f).isDirectory()) continue;
  seen.add(f);
  if (!/\.m?js$/.test(f)) continue;
  const src = strip(readFileSync(f, 'utf8'));
  for (const re of RES) for (const m of src.matchAll(re)) {
    const sp = m[1].split('?')[0];
    if (/^\.{1,2}\//.test(sp)) queue.push(resolve(dirname(f), sp));
  }
}
const files = [...seen].map(f => relative(ROOT, f).replace(/\\/g, '/')).filter(f => !f.startsWith('..')).sort();
if (!allow) { console.log(files.join('\n')); process.exit(0); }
const outside = files.filter(f => !allow.some(a => f === a || f.startsWith(a + '/')));
for (const f of outside) console.log(f);
process.exit(outside.length ? 1 : 0);
