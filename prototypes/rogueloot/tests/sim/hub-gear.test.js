// Live report #4 (2026-11-16): in co-op the other players must see your weapon and armour, and see it change. The
// roster carries each hero's drawn gear (compact: base + rarity per slot) and is sent again when an action changes it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHub } from '../../js/net/hub.js';
import { PROTOCOL } from '../../js/net/protocol.js';
import { loadContent } from '../../js/sim/content.js';
import { newCharacter } from '../../js/rules/character.js';
import { makeItem } from '../../js/rules/items.js';
import { makeRng } from '../../js/sim/rng.js';

const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const rng = makeRng(5), D = content.items;
const sock = () => { const got = []; return { got, send: d => got.push(JSON.parse(d)), last: t => [...got].reverse().find(m => m.t === t) }; };
const say = (H, m) => H.message(JSON.stringify(m));

test('the roster carries each hero\'s gear, and a weapon swap is sent to the others at once', () => {
  let t = 0; const hub = createHub({ now: () => (t += 50), seed: 7, content });
  const a = sock(), b = sock(), A = hub.accept(a), B = hub.accept(b);
  say(A, { t: 'hello', v: PROTOCOL }); say(B, { t: 'hello', v: PROTOCOL });
  const equip = { weapon: makeItem(D, rng, 1, { base: 'footman_sword' }), offhand: makeItem(D, rng, 1, { base: 'buckler' }), weapon2: makeItem(D, rng, 1, { base: 'hunting_bow' }), chest: makeItem(D, rng, 1, { base: 'hide_jerkin' }) };
  say(A, { t: 'create', character: { ...newCharacter({ name: 'Ana', path: 'fighter' }), equip } });
  say(B, { t: 'join', code: a.last('joined').code, character: newCharacter({ name: 'Bo', path: 'rogue' }) });
  const ana = () => b.last('roster').players.find(p => p.name === 'Ana');
  assert.deepEqual(ana().gear.weapon, { b: 'footman_sword', r: 'normal' });
  assert.equal(ana().gear.offhand.b, 'buckler'); assert.equal(ana().gear.chest.b, 'hide_jerkin');
  assert.equal(ana().gear.weapon2, undefined, 'the other weapon set is in the pack, not drawn');
  const rosters = b.got.filter(m => m.t === 'roster').length;
  say(A, { t: 'act', do: 'swap' });
  assert.equal(b.got.filter(m => m.t === 'roster').length, rosters + 1, 'a new roster went out');
  assert.equal(ana().gear.weapon.b, 'hunting_bow'); assert.equal(ana().gear.offhand, undefined);
  // an action that does not change what is drawn does not resend the roster
  say(A, { t: 'act', do: 'bar', i: 0, skill: null });
  assert.equal(b.got.filter(m => m.t === 'roster').length, rosters + 1);
});
