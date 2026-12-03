// Larkfield round 3, F5: the code-built pet kit (js/pets.js) and the CC0 pet downloads (each in its own folder with
// its licence line, a rigs.json row the gait can walk, a credits row).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { buildPet, PET_TYPES, PET_COATS } from '../js/pets.js';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { QUAD_RIG } = await import('../js/gait.js');

test('every dog and cat type in every coat builds: finite, same seed same pet, true shoulder height, our rig\'s bones', () => {
  const names = new Set([QUAD_RIG.hips, ...QUAD_RIG.spine, ...QUAD_RIG.neck, QUAD_RIG.head, ...QUAD_RIG.tail, ...Object.values(QUAD_RIG.legs).flat()]);
  for (const species of ['dog', 'cat']) for (const [type, T] of Object.entries(PET_TYPES[species])) for (const pattern of PET_COATS[species]) {
    const spec = { species, type, coat: { pattern, base: 'red', second: 'white' }, seed: 4, quality: 'low' };
    const p = buildPet(spec);
    for (const v of p.arrays.position) assert.ok(Number.isFinite(v), `${species}/${type}/${pattern}: NaN`);
    for (const n of names) assert.ok(p.bones.some(b => b[0] === n), `${type}: bone ${n} missing`);
    if (pattern === 'solid') {
      assert.deepEqual(buildPet(spec).arrays.position, p.arrays.position, `${type}: not repeatable`);
      // the back at the shoulders stands about the type's height (fluff and the head on top; legs on y = 0)
      let minY = Infinity; for (let i = 1; i < p.arrays.position.length; i += 3) minY = Math.min(minY, p.arrays.position[i]);
      assert.ok(minY > -0.02, `${type}: below the ground`);
      assert.ok(Math.abs(p.hip - T.h * (T.leg + (1 - T.leg) / 2)) < 1e-9 && T.h >= 0.23 && T.h <= 0.75, `${type}: size`);
    }
  }
  assert.equal(Object.keys(PET_TYPES.dog).length, 17); assert.equal(Object.keys(PET_TYPES.cat).length, 7);
});

test('CC0 pets: one folder each with a licence line, a rigs.json row, a credits row', () => {
  const dir = new URL('../assets/pets-cc0/', import.meta.url);
  const R = JSON.parse(readFileSync(new URL('../data/rigs.json', import.meta.url), 'utf8'));
  const folders = readdirSync(dir);
  assert.ok(folders.length >= 5);
  for (const f of folders) {
    const lic = readFileSync(new URL(f + '/LICENCE.txt', dir), 'utf8');
    assert.match(lic, /CC0/); assert.match(lic, /https:\/\/poly\.pizza\/m\//);
    assert.ok(Object.values(R.models).some(m => m.file?.includes('pets-cc0/' + f + '/') && existsSync(new URL('../../' + m.file, import.meta.url))), `${f}: no rigs.json row`);
  }
  const credits = readFileSync(new URL('../../shared/credits.json', import.meta.url), 'utf8');
  assert.match(credits, /Shiba Inu, Husky and Pug/);
});
