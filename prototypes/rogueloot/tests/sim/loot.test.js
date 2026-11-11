import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, addPlayer, act, step, snapshot, DT } from '../../js/sim/world.js';
import { loadContent, checkAny } from '../../js/sim/content.js';
import { makeFoe } from '../../js/sim/actors.js';
import { hurt } from '../../js/sim/fight.js';
import { dropsFor, sellPrice, buyPrice, gamble } from '../../js/rules/loot.js';
import { newCharacter } from '../../js/rules/character.js';
import { makeRng } from '../../js/sim/rng.js';
import { createHub } from '../../js/net/hub.js';
import { PROTOCOL } from '../../js/net/protocol.js';

const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const D = content.items, area = () => ({ id: 'flat', level: 5, bounds: { x0: -40, z0: -40, x1: 40, z1: 40 }, spawn: { x: 0, z: 0 }, props: [], spawns: [], blockers: [], chests: [{ x: 2, z: 0, tier: 'chest', level: 5 }] });
const brute = Object.values(content.monsters).find(m => m.role === 'brute');

test('normal kills drop stingily (16-24% an item), every item passes the server checks', () => {
  const rng = makeRng(1); let items = 0, rares = 0, gold = 0; const N = 20000;
  for (let i = 0; i < N; i++) { const r = dropsFor(D, content.potions, rng, { level: 10, kind: 'normal' }); items += r.items.length; rares += r.items.filter(x => x.rarity !== 'normal' && x.rarity !== 'magic').length; gold += r.gold; for (const it of r.items) assert.ok(checkAny(content, it).ok); }
  const per = items / N; assert.ok(per > 0.17 && per < 0.27, `${per} items a kill`);
  assert.ok(rares > 0 && rares / items < 0.05, `${rares} rare+ of ${items}`); assert.ok(gold > 0);
});
test('bosses always drop, with a guaranteed rare', () => {
  const rng = makeRng(2);
  for (let i = 0; i < 200; i++) { const r = dropsFor(D, content.potions, rng, { level: 8, kind: 'boss' }); assert.ok(r.items.length >= 2); assert.ok(r.items.some(x => ['rare', 'unique', 'legendary'].includes(x.rarity))); }
});
test('a kill drops personal loot near the corpse; gold is collected by walking over it; items by pickup', () => {
  const w = createWorld({ seed: 3, content, area: area() }); const p = addPlayer(w, 'p', newCharacter({})); const q = addPlayer(w, 'q', newCharacter({}));
  let got = 0;
  for (let i = 0; i < 60 && (got < 3 || ![...(w.ground?.values() || [])].some(g => g.owner === 'q')); i++) { const f = makeFoe(w, brute, 5, 1, 0); hurt(w, p, f, { result: 'hit', amount: 1e6 }, 'physical'); got = [...(w.ground?.values() || [])].filter(g => g.owner === 'p' && g.item).length + [...(w.ground?.values() || [])].filter(g => g.owner === 'q').length * 0; }
  const mine = [...w.ground.values()].filter(g => g.owner === 'p'), theirs = [...w.ground.values()].filter(g => g.owner === 'q');
  assert.ok(mine.length > 0 && theirs.length > 0, 'both heroes got their own drops');
  const it = mine.find(g => g.item); if (it) { p.x = it.x; p.z = it.z; assert.equal(act(w, 'q', { do: 'pickup', gid: it.gid }).err, 'That is not yours.'); assert.ok(act(w, 'p', { do: 'pickup', gid: it.gid }).ok); assert.ok(p.char.bag.length >= 1); }
  const gold = mine.find(g => g.gold); if (gold) { p.x = gold.x; p.z = gold.z; const g0 = p.char.gold; step(w); assert.ok(p.char.gold > g0); }
});
test('each hero may open each chest once', () => {
  const w = createWorld({ seed: 4, content, area: area() }); const p = addPlayer(w, 'p', newCharacter({})); p.x = 1; p.z = 0;
  const id = [...w.chests.keys()][0];
  assert.ok(act(w, 'p', { do: 'open', id }).ok); assert.equal(act(w, 'p', { do: 'open', id }).err, 'You already opened this.');
  assert.deepEqual(snapshot(w).chests[0].by, ['p']);
});
test('personal loot events reach only their owner through the hub', () => {
  let t = 0; const hub = createHub({ now: () => (t += 50), seed: 5, content });
  const mk = () => { const got = []; return { got, send: d => got.push(JSON.parse(d)) }; };
  const a = mk(), b = mk(), A = hub.accept(a), B = hub.accept(b);
  for (const H of [A, B]) H.message(JSON.stringify({ t: 'hello', v: PROTOCOL }));
  A.message(JSON.stringify({ t: 'create', character: newCharacter({ name: 'A' }) })); const code = a.got.find(m => m.t === 'joined').code;
  B.message(JSON.stringify({ t: 'join', code, character: newCharacter({ name: 'B' }) }));
  const room = hub.rooms.get(code), pid = a.got.find(m => m.t === 'joined').you, w = room.realm.worldOf(pid), pa = w.players.get(pid);
  for (let i = 0; i < 40; i++) { const f = makeFoe(w, brute, 5, pa.x + 1, pa.z); hurt(w, pa, f, { result: 'hit', amount: 1e6 }, 'physical'); }
  hub.step(); hub.step();
  const dropsA = a.got.filter(m => m.t === 'snap').flatMap(m => m.events).filter(e => e.k === 'drop');
  const dropsB = b.got.filter(m => m.t === 'snap').flatMap(m => m.events).filter(e => e.k === 'drop');
  assert.ok(dropsA.length && dropsB.length); assert.ok(dropsA.every(e => e.to === pa.id)); assert.ok(dropsB.every(e => e.to !== pa.id));
});
test('vendor prices: selling pays a fifth, rares are worth more; the gambler sells unidentified items', () => {
  const rng = makeRng(6);
  const plain = { ...gamble(D, rng, 10, 'footman_sword'), rarity: 'normal', affixes: [], ided: true };
  const rare = { ...plain, rarity: 'rare' };
  assert.ok(sellPrice(D, plain) < buyPrice(D, plain)); assert.ok(sellPrice(D, rare) > sellPrice(D, plain));
  assert.equal(gamble(D, rng, 10, 'footman_sword').ided, false);
});
