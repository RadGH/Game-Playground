// O21 (2026-12-10): the clothier through the real server — talk to the Weaver, "Show me your clothes." opens the
// clothier window with the stock and what you own; act 'clothes' buys (gold taken, owned, worn, seen by others), puts on
// an owned outfit for free, refuses with the reason when gold is short or you stand too far; the wardrobe drops a sold
// outfit you do not own.
// node --test prototypes/oathwild/tests/net/clothier.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './harness.mjs';
import { ACTS, parseFrame } from '../../js/net/protocol.js';

const meOf = (env, c) => { const R = env.room(c.code); const P = [...R.players.values()].find(p => p.char.id === c.charId); return R._test.unitOf(P); };

test('the protocol knows act clothes', () => {
  assert.ok(ACTS.clothes);
  assert.ok(parseFrame(JSON.stringify({ t: 'act', a: 'clothes', npc: 'widow_perrin', outfit: 'civ_homespun', colour: 'blue' })).msg);
});

test('the Weaver sells clothes: open, buy and wear, wear again for free, refused when short or far', async () => {
  const env = await setup();
  const a = await env.player('Cora');
  const b = await env.player('Dov', { code: a.code });
  const u = meOf(env, a), c = u.char;
  const npc = 'widow_perrin', at = env.W.book.npcs[npc].at;
  u.x = at[0] + 1.5; u.z = at[1];
  env.run(0.3);

  await a.send({ t: 'act', a: 'talk', npc });
  const talk = a.last('win');
  assert.ok(talk.options.some(o => o.id === 'service:clothier'), 'the Weaver offers her clothes');
  await a.send({ t: 'act', a: 'choose', npc, option: 'service:clothier' });
  const win = a.last('win');
  assert.equal(win.kind, 'clothier');
  assert.ok(win.stock.length >= 7 && win.tiers.length === 5);
  assert.deepEqual(win.owned, []);

  const dear = win.stock.at(-1), cheap = win.stock[0];
  c.gold = dear.price - 1;
  a.clear();
  await a.send({ t: 'act', a: 'clothes', npc, outfit: dear.id });
  assert.match(a.last('err')?.msg || '', /costs/, 'too dear: the reason');
  assert.equal(c.gold, dear.price - 1);

  c.gold = cheap.price + 10;
  a.clear();
  await a.send({ t: 'act', a: 'clothes', npc, outfit: cheap.id, colour: cheap.colours[0] });
  assert.ok(!a.last('err'), a.last('err')?.msg);
  assert.equal(c.gold, 10); assert.deepEqual(c.clothes, [cheap.id]);
  assert.equal(c.look.town.id, cheap.id); assert.equal(c.look.townOn, true);
  assert.equal(a.last('win').kind, 'clothier'); assert.deepEqual(a.last('win').owned, [cheap.id]);
  env.run(0.5);
  const seen = (() => { let L = null; for (const m of b.box) for (const x of [...(m.add || []), ...(m.units || [])]) if (x?.id === u.id && x.look) L = x.look; return L; })();
  assert.equal(seen?.town?.id, cheap.id, 'Dov sees the new clothes'); assert.equal(seen?.townOn, true);

  // the armour back on (Settings switch), then the owned outfit again: free
  await a.send({ t: 'act', a: 'display', town: false });
  assert.ok(!c.look.townOn);
  await a.send({ t: 'act', a: 'clothes', npc, outfit: cheap.id });
  assert.equal(c.gold, 10); assert.equal(c.look.townOn, true); assert.equal(c.clothes.length, 1);

  // the wardrobe: an outfit not owned is dropped, an owned one and a free town outfit are kept
  const other = win.stock.find(o => o.id !== cheap.id);
  await a.send({ t: 'act', a: 'wardrobe', look: { ...c.look, town: { id: other.id }, townOn: true } });
  assert.equal(c.look.town, undefined, 'not bought: not worn'); assert.ok(!c.look.townOn);
  await a.send({ t: 'act', a: 'wardrobe', look: { ...c.look, town: { id: 'town_tunic' }, townOn: true } });
  assert.equal(c.look.town.id, 'town_tunic', 'the free town clothes stay free');
  await a.send({ t: 'act', a: 'wardrobe', look: { ...c.look, town: { id: cheap.id }, townOn: true } });
  assert.equal(c.look.town.id, cheap.id);

  // walk away: refused
  u.x = at[0] + 40; u.z = at[1];
  env.run(0.3);
  a.clear();
  c.gold = 1e6;
  await a.send({ t: 'act', a: 'clothes', npc, outfit: other.id });
  assert.match(a.last('err')?.msg || '', /closer/i);
  assert.equal(c.clothes.length, 1);
});
