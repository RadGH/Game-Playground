// The game page's side of online play: the server address, class abilities → the server's spell kinds, a declared
// company keeps the captain's class and banner, two friends in a quick-battle room get one battle whose setup says how
// to draw each captain, and the hero's held attack (the 'strike' spell) lands on every page the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadRules } from '../../js/rules.js';
import { makeTuning } from '../../../../shared/tune.js';
import { createHub } from '../../js/net/hub.js';
import { cleanCompany, SPELLS } from '../../js/net/protocol.js';
import { makeBattle, applyInput } from '../../js/net/battle-net.js';
import { serverUrl } from '../../js/play/online.js';
import { spellKind } from '../../js/play/net-hero.js';

const R = await loadRules();
const T = makeTuning(JSON.parse(await readFile(new URL('../../data/tuning.json', import.meta.url), 'utf8')));

test('the server address: this host on 8690 (http) / 8691 (https), ?server= wins', () => {
  assert.equal(serverUrl({ protocol: 'http:', hostname: 'localhost', search: '' }), 'ws://localhost:8690/ws');
  assert.equal(serverUrl({ protocol: 'https:', hostname: '192.168.1.111', search: '' }), 'wss://192.168.1.111:8691/ws');
  assert.equal(serverUrl({ protocol: 'http:', hostname: 'x', search: '?server=ws://h:1/ws' }), 'ws://h:1/ws');
  assert.equal(serverUrl({ protocol: 'https:', hostname: 'games.radgh.com', host: 'games.radgh.com', search: '' }), 'wss://games.radgh.com/ws/fellhost');
});

test('every class ability maps onto a spell the server knows', () => {
  for (const c of R.classes) for (const a of c.abilities) assert.ok(SPELLS.includes(spellKind(a)), `${c.name} ${a.name}`);
  assert.equal(spellKind(R.byClass.stormcaller.abilities[0]), 'chain');
  assert.ok(SPELLS.includes('strike'));
});

test('two friends in a quick battle: one battle, each captain drawn with their own class and banner', () => {
  let t = 1e6;
  const hub = createHub({ troops: R.troops, W: R.world, T, now: () => t, seed: 3 });
  const mk = name => { const c = { got: [] }; c.conn = hub.accept({ send: s => c.got.push(JSON.parse(s)) }); c.send = m => c.conn.message(JSON.stringify(m)); c.last = k => [...c.got].reverse().find(m => m.t === k); c.send({ t: 'hello', v: 1, name }); return c; };
  const a = mk('Brenna'), b = mk('Osric');
  const company = (cls, banner) => ({ troops: { spearman: 40, bowman: 20 }, hero: { name: 'x', mount: true, cls, banner } });
  assert.equal(cleanCompany(company('stormcaller', 'calder'), R.troops).hero.cls, 'stormcaller');
  assert.equal(cleanCompany({ troops: { militia: 3 }, hero: { cls: '<b>' } }, R.troops).hero.cls, null, 'only plain ids pass');
  a.send({ t: 'create', mode: 'skirmish', public: false, company: company('stormcaller', 'calder') });
  const code = a.last('room').code;
  b.send({ t: 'join', code, company: company('warrior', 'ashford') });
  assert.equal(a.last('room').seats.length, 2);
  a.send({ t: 'start' });
  for (let k = 0; k < 4; k++) { t += 50; hub.step(); }
  const sa = a.last('start'), sb = b.last('start');
  assert.ok(sa && sb && sa.battle === sb.battle, 'one battle for both');
  const heroes = sa.setup.heroes;
  assert.ok(heroes.some(h => h.cls === 'stormcaller' && h.banner === 'calder') && heroes.some(h => h.cls === 'warrior' && h.banner === 'ashford'));
  // the held attack: a stamped 'strike' hits the same soldiers on two copies of the battle
  const b1 = makeBattle(sa.setup, R.troops), b2 = makeBattle(sa.setup, R.troops);
  const h = b1.heroes[0], foe = b1.soldiers.find(s => s.side === 1), fx = foe.x, fz = foe.z;
  for (const bb of [b1, b2]) { bb.moveHero(fx, fz - 2, 0, h.g); applyInput(bb, [1, 'c', h.g, SPELLS.indexOf('strike'), fx, fz, 0], 28); }
  assert.ok(b1.soldiers[foe.i].hp < b1.soldiers[foe.i].max, 'the strike landed');
  assert.equal(b1.hash(), b2.hash(), 'and the same on both pages');
});
