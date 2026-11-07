// The server's allow-list (server/static.js ALLOW) against what the page really loads: walk every static import (and
// `new URL('./x', import.meta.url)` fetch) from the game's pages, through every module they reach, and fail when one
// of them would be a 404 on the Roverlands server (it serves ONLY the allow-list), or does not exist at all.
// Also checks the browser-code rules: no `import ... with { type: 'json' }`, no file named like an ad tracker.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveStatic } from '../server/static.js';

const GAME = fileURLToPath(new URL('..', import.meta.url)), PLAY = resolve(GAME, '..', '..');
const ENTRIES = ['index.html', 'js/client/ui/dev.html', 'js/client/main.js', 'js/client/ui/index.js'].map(p => resolve(GAME, p)).filter(existsSync);
const BAD_NAMES = /^(beacon|analytics|tracker|track|ads?|adserver|pixel|telemetry)\.(m?js)$/i;

function walk() {
  const seen = new Set(), problems = [], todo = [...ENTRIES];
  const importmap = new Map();
  while (todo.length) {
    const file = todo.pop();
    if (seen.has(file)) continue; seen.add(file);
    if (!existsSync(file) || !statSync(file).isFile()) { problems.push(`missing: ${relative(PLAY, file)}`); continue; }
    if (!/\.(m?js|html)$/.test(file)) continue;
    const src = readFileSync(file, 'utf8'), dir = dirname(file);
    if (BAD_NAMES.test(basename(file))) problems.push(`blocker-unsafe file name: ${relative(PLAY, file)}`);
    if (file.endsWith('.html')) {
      const m = src.match(/<script type="importmap">([\s\S]*?)<\/script>/);
      if (m) for (const [k, v] of Object.entries(JSON.parse(m[1]).imports || {})) importmap.set(k, resolve(dir, v));
      for (const s of src.matchAll(/<script[^>]+src="([^"]+)"/g)) todo.push(resolve(dir, s[1]));
      for (const s of src.matchAll(/<link[^>]+href="([^"]+\.css)"/g)) todo.push(resolve(dir, s[1]));
      continue;
    }
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/([;{}),])\s*\/\/.*$/gm, '$1');     // comments name example paths
    if (/import[^;]*\bwith\s*\{\s*type\s*:/.test(code)) problems.push(`import attributes (break Steam Deck browsers): ${relative(PLAY, file)}`);
    const specs = [...code.matchAll(/(?:^|[^\w.])(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]/g), ...code.matchAll(/(?:^|[^\w.])import\s*['"]([^'"]+)['"]/g), ...code.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)].map(m => m[1]);
    const urls = [...code.matchAll(/new URL\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*,\s*import\.meta\.url\s*\)/g)].map(m => m[1]);
    for (const s of specs) {
      if (s.startsWith('/')) { problems.push(`absolute import ${s} in ${relative(PLAY, file)}`); continue; }
      if (s.startsWith('.')) { todo.push(resolve(dir, s)); continue; }
      if (s.startsWith('node:')) continue;
      const key = [...importmap.keys()].find(k => s === k || (k.endsWith('/') && s.startsWith(k)));
      if (key) todo.push(key.endsWith('/') ? resolve(importmap.get(key), s.slice(key.length)) : importmap.get(key));
      else if (s === 'three' || s.startsWith('three/')) todo.push(s === 'three' ? resolve(PLAY, 'vendor/three/three.module.js') : resolve(PLAY, 'vendor/three', s.slice(6)));
    }
    for (const u of urls) { const p = resolve(dir, u); if (!u.endsWith('/') && /\.\w+$/.test(basename(p))) todo.push(p); }   // a folder URL ('../../') is not a file, even when the checkout's own path has a dot in it
  }
  return { seen, problems };
}

test('every file the page loads is on the server allow-list and exists', () => {
  assert.ok(ENTRIES.length >= 2, 'the pages exist');
  const { seen, problems } = walk();
  for (const f of seen) {
    const rel = '/' + relative(PLAY, f).split('\\').join('/');
    if (!existsSync(f)) continue;
    if (!resolveStatic(PLAY, rel)) problems.push(`not served (add it to server/static.js ALLOW + tools/publish-roverlands.sh): ${rel}`);
  }
  assert.deepEqual(problems, []);
  assert.ok(seen.size > 30, `walked ${seen.size} files`);
});
