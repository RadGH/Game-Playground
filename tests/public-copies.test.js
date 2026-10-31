// The public copies of Tumblefair, Knockabout and Roverlands (rads-game-server server/rgs NOT_PUBLIC) leave the Kestrel
// trial out (its .sh scripts trip the release leak check). 2026-10-30: Thousandvale's appearance-core.js, which all
// three load, imported avatar-3d/kestrel/kit/js/form-pick.js, the file 404'd on the live sites and their look code died.
// This follows every STATIC import from each game's page and fails if one lands in a folder the public copy leaves out.
// (Dynamic imports behind a switch, like Thousandvale's ?chars=kestrel, are allowed: they never load in normal play.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEFT_OUT = ['avatar-3d/kestrel/', 'prototypes/thousandvale/js/sim/', 'prototypes/thousandvale/js/net/'];

function staticImports(entry) {
  const seen = new Set(), bad = [];
  const visit = (file, from) => {
    const rel = path.relative(ROOT, file);
    if (seen.has(rel)) return; seen.add(rel);
    if (LEFT_OUT.some(d => rel.startsWith(d))) { bad.push(`${rel} <- ${from}`); return; }
    if (!/\.(m?js|html)$/.test(file) || !fs.existsSync(file)) return;
    const src = fs.readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');   // line comments first: one saying parts/* would open a fake block
    const re = /(?:^|[;\s])import\s+(?:[^'"()]*?\sfrom\s*)?['"]([^'"]+)['"]|<script[^>]+src=['"]([^'"]+)['"]/gm;
    for (const m of src.matchAll(re)) {
      const u = m[1] || m[2];
      if (!u || (m[1] && !/^\.{1,2}\//.test(u)) || /^(https?:|data:|\/)/.test(u)) continue;   // bare names go through the import map (three)
      visit(path.resolve(path.dirname(file), u), rel);
    }
  };
  visit(path.join(ROOT, entry), 'page');
  return bad;
}

for (const game of ['tumblefair', 'knockabout', 'roverlands']) {
  test(`${game}: nothing it loads up front is left out of its public copy`, () => {
    assert.deepEqual(staticImports(`prototypes/${game}/index.html`), []);
  });
}

// The Vehicles page lives in avatar-3d, which every public copy holds. What it pulls from a game is imported dynamically
// and a missing game only blanks that game's cards (js/vehicle-gallery.js), so the page itself and every model file must
// still stay clear of the folders the copies leave out.
const MODELS = 'prototypes/roverlands/js/client/models';
for (const entry of ['avatar-3d/vehicles.html', ...fs.readdirSync(path.join(ROOT, MODELS)).map(f => `${MODELS}/${f}`)]) {
  test(`${entry}: nothing it imports is left out of a public copy`, () => {
    assert.deepEqual(staticImports(entry), []);
  });
}
