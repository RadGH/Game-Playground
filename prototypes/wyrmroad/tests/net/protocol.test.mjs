// The wire rules on their own: room codes (no look-alike letters), the hero check (junk heroes refused, real ones
// kept), input packing (presses survive merging), message shapes and per-type rate limits, server address pairing,
// and snapshots: a changes-only stream applied in order equals a full snapshot of the same moment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CODE_ALPHABET, newCode, cleanCode, cleanHero, cleanItem, cleanName, packInput, unpackInput, mergePresses, BITS, PROTOCOL, parseFrame, createBuckets, validate } from '../../js/net/protocol.js';
import { serverUrl } from '../../js/net/client.js';
import { createPacker, createLatest, applySnap } from '../../js/net/snap.js';
import { rollItem, starterGear } from '../../js/sim/items.js';
import { rng } from '../../js/sim/rng.js';
import { createBrawl, step } from '../../js/sim/brawl.js';
import { data, T, heroOf } from './harness.mjs';

test('room codes: four letters, never I or O (they read as 1 and 0)', () => {
  assert.ok(!/[IO]/.test(CODE_ALPHABET));
  const r = rng(5);
  for (let i = 0; i < 2000; i++) { const c = newCode(r); assert.match(c, /^[A-HJ-NP-Z]{4}$/); assert.equal(cleanCode(c.toLowerCase()), c); }
  assert.equal(cleanCode('AB1O'), null); assert.equal(cleanCode('ABOI'), null); assert.equal(cleanCode('ab-cd'), 'ABCD');
});

test('names: markup and control characters stripped, 16 characters at most', () => {
  assert.equal(cleanName('  <b>Ash</b>\u0000  '), 'bAsh/b');
  assert.equal(cleanName('x'.repeat(40)).length, 16);
  assert.equal(cleanName('   '), null);
});

test('a real hero passes: starter kit, rolled loot of every rarity; old spell slots are ignored', () => {
  const r = rng(9);
  for (const cls of Object.keys(data.classes.classes)) {
    const gear = starterGear(data.items, cls);
    for (let ch = 0; ch < 6; ch++) for (let k = 0; k < 30; k++) { const it = rollItem(data.items, { chapter: ch, cls, rand: r, minRarity: k % 2 ? 'storied' : 'common' }); if (it) { assert.ok(cleanItem(data.items, it, null, cls), JSON.stringify(it)); } }
    const h = cleanHero(data, { name: 'Ash', cls, level: 8, xp: data.classes.levels[7] + 5, gear, spells: ['frost_ring', 'whatever'], preset: { format: 'tabard-look', v: 5, body: 'male', hair: { id: 'short', color: '#222222' }, skin: '#c08060' }, story: { reached: 3 } });
    assert.ok(!h.error, h.error); assert.equal(h.level, 8); assert.equal(h.reached, 3); assert.equal(h.spells, undefined, 'the one spell comes with the class');
  }
  // legendary bases roll as legendary and pass
  const leg = data.items.items.find(b => b.legendary);
  assert.ok(cleanItem(data.items, rollItem(data.items, { chapter: 5, base: leg.id, rand: rng(2) }), leg.slot, leg.cls[0]));
});

test('junk heroes are refused, each with a reason the screen can show', () => {
  const ok = heroOf('vanguard', 'Ann');
  const bad = [
    null, [], { ...ok, cls: 'wizard' }, { ...ok, cls: '__proto__' }, { ...ok, level: 0 }, { ...ok, level: 21 }, { ...ok, level: 2.5 },
    { ...ok, gear: { weapon: { uid: 'x', base: 'no_such_item', rarity: 'common', bonus: [] } } },
    { ...ok, gear: { head: { ...ok.gear.weapon } } },                                                       // a sword on the head
    { ...ok, gear: { weapon: { ...starterGear(data.items, 'duelist').weapon } } },                           // another class's weapon
    { ...ok, gear: { weapon: { ...ok.gear.weapon, rarity: 'mythic' } } },
    { ...ok, gear: { weapon: { ...ok.gear.weapon, rarity: 'common', bonus: [{ stat: 'power', v: 2 }] } } }, // common has no lines
    { ...ok, gear: { weapon: { ...ok.gear.weapon, rarity: 'rare', bonus: [{ stat: 'power', v: 999 }] } } }, // out of range
    { ...ok, gear: { weapon: { ...ok.gear.weapon, rarity: 'rare', bonus: [{ stat: 'power', v: 2 }, { stat: 'power', v: 2 }] } } },
    { ...ok, gear: { weapon: { ...ok.gear.weapon, rarity: 'rare', bonus: [{ stat: 'speed', v: 2 }] } } },
    { ...ok, gear: { wings: ok.gear.weapon } }, { ...ok, gear: [] },
  ];
  for (const h of bad) { const r = cleanHero(data, h); assert.ok(r.error, 'refused: ' + JSON.stringify(h)?.slice(0, 120)); assert.equal(typeof r.error, 'string'); }
  // odd but harmless fields are cleaned, not refused
  const r = cleanHero(data, { ...ok, name: '', xp: 1e12, preset: { format: 'tabard-look', hair: { id: 'x'.repeat(80), color: '#fff' }, 'bad key': 1, deep: { a: { b: 1 } }, slots: { mainhand: { item: 'legend_blade' } } }, story: { reached: 99 } });
  assert.ok(!r.error); assert.equal(r.name, 'Vanguard'); assert.equal(r.xp, data.classes.levels[2] - 1, 'xp kept inside the level');
  assert.equal(r.reached, 5, 'no choices yet: the road ends at Crownhollow (Acts II/III follow choices)'); assert.equal(r.preset.hair.color, '#3b2618', 'a bad colour → the default'); assert.equal(r.preset.hair.id, 'short', 'an over-long id → the default'); assert.equal(r.preset.deep, undefined); assert.equal(r.preset.slots, undefined, 'no gear claims');
  assert.equal(cleanHero(data, { ...ok, preset: { look: 'not a preset' } }).preset, null, 'not a preset: a default traveller is drawn');
});

test('inputs: packed small, presses survive being used together', () => {
  // four buttons (round 3): Light, Heavy, Spell / Action presses; Defend + a held spell button as held bits
  const i = { mx: 0.5, mz: -1, defend: true, attack: true, spell: true, spellHeld: true };
  const u = unpackInput(packInput(i));
  assert.equal(u.mx, 0.5); assert.equal(u.mz, -1); assert.ok(u.defend && u.attack && u.spell && u.spellHeld && !u.heavy);
  assert.deepEqual(Object.keys(BITS).sort(), ['attack', 'defend', 'heavy', 'spell', 'spellHeld'], 'no old buttons on the wire');
  assert.ok(PROTOCOL >= 2, 'the four-button protocol: an older page is told to reload');
  assert.equal(unpackInput([0, 0]), null); assert.equal(unpackInput([0.5, 0, 0]), null);
  assert.equal(unpackInput([900, -900, 0]).mx, 1, 'clamped');
  const m = mergePresses({ mx: 1, heavy: false }, { mx: -1, heavy: true, defend: true });
  assert.equal(m.mx, 1); assert.ok(m.heavy); assert.ok(!m.defend, 'held keys come from the newer input only');
});

test('messages: unknown types, extra fields, wrong types and oversized frames are refused', () => {
  assert.equal(validate({ t: 'join', code: 'ABCD' }), null);
  assert.equal(validate({ t: 'join' }), 'field:code');
  assert.equal(validate({ t: 'join', code: 'ABCD', x: 1 }), 'extra:x');
  assert.equal(validate({ t: 'toString' }), 'type');
  assert.equal(validate({ t: 'in', s: 1, i: 'no' }), 'field:i');
  assert.equal(parseFrame('{').bad, 'json');
  assert.equal(parseFrame('x'.repeat(17000)).bad, 'size');
  let now = 0; const b = createBuckets(() => now);
  let n = 0; for (let i = 0; i < 200; i++) if (b.take('in')) n++;
  assert.equal(n, 150, 'a burst of 150 input messages, then the limit');
  now += 1000; n = 0; for (let i = 0; i < 200; i++) if (b.take('in')) n++;
  assert.equal(n, 75, '75 a second after that (inputs go 60 a second)');
});

test('the room server address pairs with the page server', () => {
  const at = href => { const u = new URL(href); return { hostname: u.hostname, host: u.host, port: u.port, protocol: u.protocol, search: u.search }; };
  assert.equal(serverUrl(at('http://192.168.1.34:8400/prototypes/wyrmroad/')), 'ws://192.168.1.34:8640/ws');
  assert.equal(serverUrl(at('http://192.168.1.34:8401/prototypes/wyrmroad/')), 'ws://192.168.1.34:8641/ws');
  assert.equal(serverUrl(at('https://192.168.1.34:8442/prototypes/wyrmroad/')), 'wss://192.168.1.34:8642/ws');
  assert.equal(serverUrl(at('https://192.168.1.34:8441/prototypes/wyrmroad/')), 'wss://192.168.1.34:8643/ws');
  assert.equal(serverUrl(at('https://games.radgh.com/playground/prototypes/wyrmroad/')), 'wss://games.radgh.com/ws/wyrmroad');
  assert.equal(serverUrl(at('http://x:8401/?server=ws://y:9/ws')), 'ws://y:9/ws');
});

test('snapshots: a changes-only stream equals a full snapshot of the same moment', () => {
  const G = createBrawl({ data, T, chapter: 'thornwood', seed: 4, heroes: ['vanguard', 'arcanist'].map((c, i) => ({ pid: 'p' + i, cls: c, level: 4, gear: starterGear(data.items, c), ctrl: 'bot' })) });
  const P = createPacker(), L = createLatest();
  // 50 s in, then on until a fight is on (when sections clear depends on how the foes move)
  for (let i = 1; i <= 60 * 120; i++) { step(G, {}); if (i % 3 === 0) { applySnap(L, P.pack(G, { step: i })); if (i >= 60 * 50 && G.foes.length) break; } }
  const F = applySnap(createLatest(), P.pack(G, { full: true, step: 0 }));
  const strip = m => JSON.stringify([...m.values()].sort((a, b) => a.id - b.id));
  assert.ok(G.foes.length > 0, 'mid-fight');
  assert.equal(strip(L.heroes), strip(F.heroes)); assert.equal(strip(L.foes), strip(F.foes)); assert.equal(strip(L.props), strip(F.props));
  assert.equal(L.camX, F.camX); assert.equal(L.phase, F.phase);
});
