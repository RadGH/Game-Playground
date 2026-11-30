#!/usr/bin/env node
// check-syntax.mjs <dir> [file…] — parse-check JavaScript files in ONE process (publish-stable's gate).
// Replaces one `node --check` per file: 4,000 process starts took ~4 minutes on Windows (2026-11-30).
// With no files given, checks every .js under <dir> (minus node_modules/ and vendor/); with files (paths relative to
// <dir>, e.g. from `git diff --name-only`), checks only those. A file passes if it parses as a module OR as a
// CommonJS script — the same rule node 22 uses for a .js file (syntax detection). Prints one line per bad file.
// Needs node --experimental-vm-modules (publish-stable.sh passes it). Exit 1 if any file does not parse.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import vm from 'node:vm';

let [dir, ...files] = process.argv.slice(2);
if (files[0] === '-') files = readFileSync(0, 'utf8').split(/\r?\n/).filter(Boolean);   // long lists come on stdin
if (!dir) { console.error('usage: check-syntax.mjs <dir> [file…]'); process.exit(2); }

function* walk(d) {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'vendor' || e.name === '.git') continue;
    const p = join(d, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (e.name.endsWith('.js')) yield p;
  }
}

const list = files.length
  ? files.filter(f => f.endsWith('.js') && !/(^|\/)(node_modules|vendor)\//.test(f)).map(f => join(dir, f)).filter(existsSync)
  : [...walk(dir)];

let bad = 0;
for (const f of list) {
  const src = readFileSync(f, 'utf8').replace(/^#!.*/, '');
  let ok = false, err;
  try { new vm.SourceTextModule(src, { identifier: f }); ok = true; } catch (e) { err = e; }
  if (!ok) { try { new vm.Script(`(function (exports, require, module, __filename, __dirname) {${src}\n})`, { filename: f }); ok = true; } catch { /* keep the module error */ } }
  if (!ok) { bad++; console.log(`  syntax error: ${relative(dir, f).replace(/\\/g, '/')} — ${String(err?.message || err).split('\n')[0]}`); }
}
console.error(`  checked ${list.length} file(s)`);
process.exit(bad ? 1 : 0);
