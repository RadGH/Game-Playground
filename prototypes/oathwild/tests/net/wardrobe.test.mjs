// The wardrobe (P2a 2026-12-04): a hero already in a world changes their looks — body, skin, face, hair, banner and the
// display toggles — with act 'wardrobe'. The server keeps the clean look (cleanLook) and the Tabard preset (cleanPreset),
// leaves the gear alone, and everyone near gets the new look in the unit info (they redraw the hero). Junk is cleaned,
// a non-object is refused, a woman never keeps a beard.
// node --test prototypes/oathwild/tests/net/wardrobe.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './harness.mjs';
import { PROTOCOL, ACTS, parseFrame } from '../../js/net/protocol.js';
import { charPreset, lookFromPreset, bannerOf, displayOfLook } from '../../js/game/tabard-look.js';
import { normalizePreset, withLook } from '../../../../avatar-3d/tabard/js/preset.js';
import { generateBanner, encodeBanner } from '../../../../avatar-3d/tabard/js/banner.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { classDef } from '../../js/rules/classes.js';

test('the protocol knows act wardrobe (a look object and a preset object)', () => {
  assert.ok(ACTS.wardrobe);
  assert.ok(parseFrame(JSON.stringify({ t: 'act', a: 'wardrobe', look: { body: 'female' }, preset: { format: 'tabard-look', v: 3 } })).msg);
  assert.ok(parseFrame(JSON.stringify({ t: 'act', a: 'wardrobe', look: 'female' })).bad, 'a string is not a look');
  assert.ok(parseFrame(JSON.stringify({ t: 'act', a: 'wardrobe', look: { x: 'y'.repeat(5000) } })).bad, 'too big');
});

test('a hero changes their look in the world: everyone near sees it, the preset follows, the gear stays', async () => {
  const env = await setup();
  const ann = env.client('Ann');
  await ann.send({ t: 'hello', v: PROTOCOL, device: 'dev-ann-00000002' });
  const def = classDef(env.rules, 'warrior');
  const old = normalizePreset({ body: 'male', name: 'Ann', hair: { id: 'short', color: '#3b2618' }, face: { beard: 'full' } });
  await ann.send({ t: 'charNew', name: 'Ann', cls: 'warrior', background: 'farmhand', attributes: suggestedSpread(env.rules, def.primary.slice(0, 3)), look: lookFromPreset(old), preset: old });
  const made = ann.last('chars').made;
  await ann.send({ t: 'worldNew', name: 'Ann world', public: true });
  const code = ann.last('worlds').made;
  await ann.send({ t: 'join', code, char: made });
  const bea = await env.player('Bea', { code });
  env.run(0.5);
  const annId = ann.last('enter').you;
  const lookOf = c => { let L = null; for (const m of c.box) for (const u of [...(m.add || []), ...(m.units || [])]) if (u?.id === annId && u.look) L = u.look; return L; };
  const gearBefore = JSON.stringify(ann.last('me').char.gear);
  assert.equal(lookOf(bea).hair.id, 'short');

  // the wardrobe's save: a new face, hair, body, a banner on the shield and cape, the helmet hidden
  const banner = generateBanner('Oakridge Watch');
  const look = { body: 'female', skin: { color: '#8d5a3b' }, hair: { id: 'flowing_waves', color: '#c4542a' }, eyes: { id: 'round', color: '#2f6b8a' },
    brows: { id: 'straight' }, extras: { id: 'none' }, facialHair: { id: 'full' }, cloth: null, banner: encodeBanner(banner), bannerOn: ['offhand', 'back'], showHelm: false };
  const preset = withLook(charPreset(ann.last('me').char), charPreset({ name: 'Ann', look }));
  await ann.send({ t: 'act', a: 'wardrobe', look, preset });
  env.run(0.5);
  const seen = lookOf(bea);
  assert.equal(seen.body, 'female'); assert.equal(seen.hair.id, 'flowing_waves'); assert.equal(seen.hair.color, '#c4542a');
  assert.equal(seen.facialHair.id, 'none', 'no beard on the woman');
  assert.equal(bannerOf(seen).banner.layers[0]?.charge, banner.layers[0]?.charge, 'Bea sees the banner');
  assert.deepEqual(seen.bannerOn, ['offhand', 'back']);
  assert.equal(displayOfLook(seen).showHelm, false);
  const me = ann.last('me').char;
  assert.equal(me.look.skin.color, '#8d5a3b');
  assert.equal(me.preset.body, 'female'); assert.equal(me.preset.hair.id, 'flowing_waves'); assert.equal(me.preset.showHelm, false);
  assert.equal(me.preset.name, 'Ann');
  assert.equal(JSON.stringify(me.gear), gearBefore, 'the armour stays as equipped');

  // junk is cleaned (bad colours fall back, unknown fields dropped); a look that is not an object is refused
  await ann.send({ t: 'act', a: 'wardrobe', look: { body: 'male', hair: { id: 'NOT OK!', color: 'red' }, evil: '<script>' } });
  env.run(0.3);
  const j = ann.last('me').char.look;
  assert.equal(j.hair.id, 'short'); assert.equal(j.hair.color, '#3b2618'); assert.ok(!('evil' in j));
  assert.ok(!ann.last('me').char.preset, 'no preset sent: the old one is dropped (pages rebuild it from the look)');
});

test("the innkeeper's mirror opens the wardrobe (talk option → service 'mirror')", async () => {
  const { rules, W } = await import('../world/setup.mjs');
  const QS = await import('../../js/world/quests.js');
  const { createWorldState, flagsFor } = await import('../../js/rules/world-state.js');
  const { createCharacter } = await import('../../js/rules/levels.js');
  const { makeRng } = await import('../../js/rules/farhold.js');
  const book = W.book, ws = createWorldState({ seed: 3 });
  const c = createCharacter(rules, { id: 'm1', name: 'Mira', background: 'farmhand', attributes: suggestedSpread(rules, ['str', 'con', 'dex']), cls: 'warrior' }, makeRng(3)).char;
  const ctx = { playerId: c.id, level: 1, flags: flagsFor(ws, c.id), char: c };
  const inn = Object.values(book.npcs).find(n => (n.services || []).some(s => s.kind === 'mirror'));
  assert.ok(inn, 'someone has a mirror');
  const t = QS.talkTo(book, ws, inn.id, ctx);
  const opt = t.options.find(o => o.id === 'service:mirror');
  assert.ok(opt && opt.text, 'the mirror is offered in the talk');
  const r = QS.choose(book, rules, ws, inn.id, opt.id, { ...ctx, pick: 0, rng: null });
  assert.equal(r.open?.kind, 'mirror');
});
