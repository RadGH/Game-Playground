// Spell Kit data: every visual is valid, every Oathwild spell has a visual, every texture is on disk and sized for
// a GPU. node --test avatar-3d/spellkit/tests/spellkit-data.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateVisuals, phaseLayers } from '../js/schema.js';
import { mergeVisuals } from '../js/visuals-data.js';

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PLAY = join(KIT, '..', '..');
// the kit's visuals with Oathwild's mapping on top, as the game loads them (K10: js/visuals-data.js)
const game = JSON.parse(readFileSync(join(PLAY, 'prototypes/oathwild/data/spell-visuals.json'), 'utf8'));
const data = mergeVisuals(JSON.parse(readFileSync(join(KIT, 'data/visuals.json'), 'utf8')), game);
const man = JSON.parse(readFileSync(join(KIT, 'textures/manifest.json'), 'utf8')).textures;
const tex = {
  sprites: Object.keys(man).filter(k => ['particle', 'flipbook', 'rune'].includes(man[k].kind)),
  maps: Object.keys(man).filter(k => man[k].kind !== 'flipbook'),
};

test('every visual and spell mapping is valid', () => {
  assert.deepEqual(validateVisuals(data, tex), []);
});

test('the validator catches broken layers (so the clean result above means something)', () => {
  const bad = structuredClone(data);
  bad.visuals.fire_bolt.impact.push({ type: 'glitter' }, { type: 'emitter', tex: 'no_such_sprite', burst: 3 }, { type: 'decal', tex: 'rune_{school}', color: 'pinkish' });
  bad.spells.firebolt = 'nope';
  const p = validateVisuals(bad, tex).join('\n');
  for (const want of ['unknown layer type glitter', 'no particle sprite no_such_sprite', 'colour pinkish', 'spell firebolt: visual nope']) assert.match(p, new RegExp(want));
});

test('every Oathwild spell has a visual, and the kinds the rules use all have a fallback', async () => {
  const { bootRules } = await import(pathToFileURL(join(PLAY, 'prototypes/oathwild/js/rules/boot.js')).href);
  const { spellRow, targetKind } = await import(pathToFileURL(join(PLAY, 'prototypes/oathwild/js/rules/spells.js')).href);
  const rules = await bootRules({ seed: 1 });
  const kinds = new Set();
  for (const id of Object.keys(rules.spells)) {
    assert.ok(data.spells[id], `${id} has no visual (run avatar-3d/spellkit/tools/map-spells.mjs)`);
    kinds.add(targetKind(spellRow(rules, id, { rank: 1 })));
  }
  for (const k of kinds) assert.ok(data.fallback[k], `no fallback for target kind ${k}`);
});

test('the owner\'s list is covered', () => {
  const v = data.visuals;
  for (const id of ['fire_bolt', 'frost_nova', 'ring_of_dawn', 'nature_heal', 'arcane_missile', 'chain_lightning', 'poison_cloud', 'shadow_bolt',
    'melee_slash', 'shapeshift_puff', 'summon_circle', 'aura_burning', 'aura_frozen', 'aura_blessed', 'aura_poisoned', 'aura_haste']) assert.ok(v[id], id);
  // 1. wind-up: hands light up — layers on the hand bones
  assert.ok(phaseLayers(v.fire_bolt, 'windup').filter(L => L.at === 'hands').length >= 3);
  // 2. ground: projected decal + a wall (shell) + several emitters, each with its own texture
  const g = phaseLayers(v.ring_of_dawn, 'linger');
  assert.ok(g.some(L => L.type === 'decal' && L.spin));
  assert.ok(g.some(L => L.type === 'shell' && L.shape === 'cylinder'));
  const emitterTex = new Set(g.filter(L => (L.type || 'emitter') === 'emitter').map(L => JSON.stringify(L.texs || L.tex)));
  assert.ok(emitterTex.size >= 4, `only ${emitterTex.size} distinct emitter textures`);
  // 3. impact: burst flipbook, shockwave, sparks, a fading decal, a light, shake
  const i = phaseLayers(v.fire_bolt, 'impact');
  for (const t of ['flipbook', 'decal', 'light', 'shake']) assert.ok(i.some(L => L.type === t), t);
  assert.ok(i.some(L => L.tex === 'ring_shock') && i.some(L => L.tex === 'spark_streak') && i.some(L => L.tex === 'scorch'));
});

test('textures: every file exists, sizes are powers of two and at most 1024', () => {
  const pow2 = n => n > 0 && (n & (n - 1)) === 0;
  for (const [id, t] of Object.entries(man)) {
    assert.ok(existsSync(join(KIT, 'textures', t.file)), `${id}: ${t.file} missing`);
    assert.ok(t.file.endsWith('.webp'), `${id} is not webp`);
    assert.ok(pow2(t.w) && pow2(t.h) && t.w <= 1024 && t.h <= 1024, `${id}: ${t.w}x${t.h}`);
    assert.ok(['codex', 'procedural'].includes(t.source), `${id}: source ${t.source}`);
  }
  // the particle atlas holds 64 cells
  const cells = Object.values(man).reduce((n, t) => n + (t.kind === 'flipbook' ? t.frames : ['particle', 'rune'].includes(t.kind) ? 1 : 0), 0);
  assert.ok(cells <= 64, `${cells} atlas cells`);
});
