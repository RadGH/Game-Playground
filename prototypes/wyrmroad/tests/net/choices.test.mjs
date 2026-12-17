// R7 online (protocol 6): the hero brings their choices (story.flags, cleaned); the HOST's choices shape the chapter;
// a choice in the street that changes the chapter is the host's alone (a guest's answer is refused with a reason);
// a hero's own choice (the Blood Bell) is answered on that hero's device and changes only that hero.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, heroOf, data } from './harness.mjs';
import { cleanHero, validate } from '../../js/net/protocol.js';

const chOf = id => data.chapters.chapters.find(c => c.id === id);

test('the hero brings their choices: known ones only', () => {
  const h = cleanHero(data, heroOf('warden', 'Ann', { story: { reached: 3, flags: { vessa_fate: 'spare', blood_bell: 'nope', fake: 'x' } } }));
  assert.ok(!h.error); assert.deepEqual(h.flags, { vessa_fate: 'spare' });
  assert.equal(validate({ t: 'choose', choice: 'fenmere_ferry', pick: 'pay' }), null);
  assert.ok(validate({ t: 'choose', choice: 'x'.repeat(40), pick: 'pay' }));
});

async function room(env, { chapter, section = 0, host = {}, guest = {} }) {
  const a = env.client('Ann'), b = env.client('Ben');
  a.send({ t: 'create' }); b.send({ t: 'join', code: a.room.code });
  a.send({ t: 'me', hero: heroOf('vanguard', 'Ann', { level: 12, xp: data.classes.levels[11], story: { reached: 12, choices: { act1: 'hold' }, ...host } }) });
  b.send({ t: 'me', hero: heroOf('arcanist', 'Ben', { level: 12, xp: data.classes.levels[11], story: { reached: 2, ...guest } }) });
  a.send({ t: 'pick', chapter, section }); a.send({ t: 'start' }); b.send({ t: 'ready', on: true });
  a.send({ t: 'ready', on: true }); b.send({ t: 'ready', on: true });
  const R = env.room(a.room.code);
  if (R.phase === 'play') { await a.load(); await b.load(); }
  env.run(0.1);
  return { a, b, R };
}

test('the host\'s choices shape the room\'s chapter', async () => {
  const env = setup();
  const { R } = await room(env, { chapter: 'kingsway', host: { flags: { vessa_fate: 'spare', grell_chase: 'chase' } }, guest: { flags: { caravan: 'chest' } } });
  assert.equal(R.phase, 'play');
  assert.equal(R.G.flags.vessa_fate, 'spare'); assert.equal(R.G.flags.caravan, undefined, 'a guest\'s choices are their own');
  const ben = R.G.heroes.find(h => h.name === 'Ben'); assert.equal(ben.flags.caravan, 'chest');
});

test('a choice that changes the chapter is the host\'s; a hero\'s own (the Blood Bell) is each hero\'s', async () => {
  const env = setup();
  const at = chOf('fenmere').sections.findIndex(s => s.spot);
  const { a, b, R } = await room(env, { chapter: 'fenmere', section: at });
  for (let k = 0; k < 400 && !R.G.waitSpot; k++) env.run(0.05, () => { for (const h of R.G.heroes) h.x += 0.05; });
  assert.ok(R.G.waitSpot, 'the ferry holds the fight');
  const sp = R.G.props.find(p => p.type === 'spot');
  for (const h of R.G.heroes) { h.x = sp.x - 0.4; h.z = sp.z; }
  b.send({ t: 'choose', choice: 'fenmere_ferry', pick: 'pay' }); env.run(0.05);
  assert.ok(b.errs.some(e => e.code === 'choose'), 'a guest is told the host answers this one'); assert.ok(!sp.used);
  a.send({ t: 'choose', choice: 'fenmere_ferry', pick: 'fight' }); env.run(0.05);
  assert.ok(sp.used); assert.equal(R.G.flags.fenmere_ferry, 'fight');
  // the Blood Bell on the Kingsway: Ben rings it for himself, Ann is untouched
  const env2 = setup();
  const r2 = await room(env2, { chapter: 'kingsway' });
  const bell = r2.R.G.props.find(p => p.choice === 'blood_bell');
  for (const h of r2.R.G.heroes) { h.x = bell.x - 0.4; h.z = bell.z; }
  const ben = r2.R.G.heroes.find(h => h.name === 'Ben'), ann = r2.R.G.heroes.find(h => h.name === 'Ann'), p0 = ben.stats.power, a0 = ann.stats.power;
  r2.b.send({ t: 'choose', choice: 'blood_bell', pick: 'ring' }); env2.run(0.05);
  assert.equal(ben.stats.power, Math.round(p0 * 1.15)); assert.equal(ann.stats.power, a0);
  assert.equal(r2.R.seats.find(s => s.name === 'Ben').hero.flags.blood_bell, 'ring', 'the room remembers it for his next chapter');
});
