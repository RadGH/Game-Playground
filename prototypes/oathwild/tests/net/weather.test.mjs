// Weather through the real hub + world room (lessons rule 35: a forced storm must reach a client; rule 36: the save
// keeps it). node --test prototypes/oathwild/tests/net/weather.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './harness.mjs';
import { PROTOCOL, parseFrame } from '../../js/net/protocol.js';
import { normWeather, stepWeather, forceWeather, regionNumbers, numbersAt, strikesBetween, regionOdds, weatherWire, WEATHER_CHOICES, WEATHER_SETUP } from '../../js/world/weather.js';

test('a new world has weather in every region, sent in the world state', async () => {
  const env = await setup();
  const a = await env.player('Wren');
  env.run(0.2);
  const ws = a.last('wstate');
  assert.ok(ws?.wx?.r, 'the world state carries the weather');
  for (const id of env.W.terrain.regionIds) {
    const row = ws.wx.r[id];
    assert.ok(Array.isArray(row) && WEATHER_CHOICES.some(c => c.key === row[0]), `${id} has a weather (${row})`);
  }
  assert.equal(typeof ws.wxs, 'number', 'the lightning seed comes too');
});

test('dev command: a forced storm reaches every client in the world, rolling in over its seconds', async () => {
  const env = await setup({ build: 'dev' });
  const a = await env.player('Ash');
  const b = await env.player('Bea', { code: a.code });
  env.run(0.2); a.clear(); b.clear();
  assert.ok(parseFrame(JSON.stringify({ t: 'devWeather', key: 'storm', secs: 4 })).msg, 'the protocol lets it through');
  await a.send({ t: 'devWeather', key: 'storm', secs: 4 });
  env.run(0.2);
  for (const c of [a, b]) {
    const w = c.last('wstate')?.wx?.r;
    assert.ok(w, `${c.name} heard about it`);
    for (const row of Object.values(w)) { assert.equal(row[1] ?? row[0], 'storm'); assert.equal(row[4], 1, 'held'); }
    assert.ok(c.all('say').some(m => /Thunderstorm/.test(m.text)), `${c.name} was told`);
  }
  env.run(5);
  const done = b.last('wstate').wx.r;
  for (const row of Object.values(done)) assert.deepEqual([row[0], row[1]], ['storm', null], 'the storm has arrived');
  // the drawn numbers on b's side: heavy rain, lightning, a dark sky
  const n = regionNumbers(Object.values(done)[0]);
  assert.ok(n.rain > 0.9 && n.lightning > 0.9 && n.gloom > 0.5, JSON.stringify(n));
  // a locked storm stays; releasing it lets the clock choose again
  env.run(30);
  assert.equal(Object.values(env.room(a.code).ws.weather.regions)[0].a, 'storm');
  await a.send({ t: 'devWeather', release: true });
  env.run(0.2);
  assert.ok(Object.values(a.last('wstate').wx.r).every(r => r[4] === 0), 'released');
});

test('the dev command does nothing on a build that is not dev', async () => {
  const env = await setup();
  const a = await env.player('Orm');
  env.run(0.2);
  const before = JSON.stringify(env.room(a.code).ws.weather);
  await a.send({ t: 'devWeather', key: 'storm', instant: true });
  env.run(0.2);
  assert.equal(JSON.stringify(env.room(a.code).ws.weather), before);
});

test('save and load: the weather (and a hold on it) survives the world being put away', async () => {
  const env = await setup({ build: 'dev' });
  const a = await env.player('Fen');
  await a.send({ t: 'devWeather', key: 'fog', region: 'thornmere_wilds', instant: true });
  env.run(0.2);
  const R = env.room(a.code);
  const want = JSON.stringify(R.ws.weather.regions);
  a.close();
  env.tick(100000); env.run(0.1);
  env.tick(200000); env.run(0.1);
  assert.ok(!env.hub.rooms.has(a.code), 'put away');
  assert.equal(env.store.loadWorld(a.code).state.weather.regions.thornmere_wilds.a, 'fog', 'the save has it');
  const b = env.client('Fen2');
  await b.send({ t: 'hello', v: PROTOCOL, device: 'dev-fen-00000001' });
  await b.send({ t: 'join', code: a.code, char: a.charId });
  const R2 = env.room(a.code);
  assert.ok(R2 && R2 !== R, 'opened from the save');
  assert.equal(JSON.stringify(R2.ws.weather.regions), want, 'every weather field came back');
  env.run(0.2);
  assert.equal(b.last('wstate').wx.r.thornmere_wilds[0], 'fog');
  assert.equal(b.last('wstate').wx.r.thornmere_wilds[4], 1, 'still held');
});

test('the clock: each region holds a weather for minutes, then rolls a new one from its own odds', () => {
  const wx = normWeather(null, { seed: 9, regions: ['brightwater_vale', 'thornmere_wilds'] });
  const seen = { brightwater_vale: new Set(), thornmere_wilds: new Set() };
  let changes = 0;
  for (let t = 0; t < 3600 * 40; t += 0.5) {                         // forty hours
    if (stepWeather(wx, 0.5, { seed: 9 })) changes++;
    for (const [id, R] of Object.entries(wx.regions)) seen[id].add(R.a);
  }
  const holdMid = (WEATHER_SETUP.holdMinutes[0] + WEATHER_SETUP.holdMinutes[1]) / 2 * 60;
  assert.ok(changes > 40 * 3600 / holdMid / 2, `changes happen (${changes})`);
  for (const [id, s] of Object.entries(seen)) {
    assert.ok(s.has('storm') || s.has('rain'), `${id} gets wet weather (${[...s]})`);
    assert.ok(!s.has('snow') && !s.has('blizzard'), 'no snow in the lowlands');
  }
  // the same seed gives the same weather (every server agrees with its own save)
  const a = normWeather(null, { seed: 5, regions: ['brightwater_vale'] }), b = normWeather(null, { seed: 5, regions: ['brightwater_vale'] });
  for (let i = 0; i < 4000; i++) { stepWeather(a, 1, { seed: 5 }); stepWeather(b, 1, { seed: 5 }); }
  assert.deepEqual(a, b);
  // Thornmere storms more than the Vale
  const odds = id => { const o = regionOdds(id); const tot = Object.values(o).reduce((s, v) => s + v, 0); return (o.storm || 0) / tot; };
  assert.ok(odds('thornmere_wilds') > odds('brightwater_vale') && odds('brightwater_vale') > 0.02, 'storms are real but not constant');
});

test('across the border the two regions blend; lightning strikes are the same for everyone', async () => {
  const env = await setup();
  const T = env.W.terrain;
  const wx = normWeather(null, { seed: 1, regions: T.regionIds });
  forceWeather(wx, 'clear', { region: T.map.border.west, instant: true });
  forceWeather(wx, 'storm', { region: T.map.border.east, instant: true });
  const wire = weatherWire(wx);
  const z = 0, bx = T.borderX(z);
  const west = numbersAt(wire, T, bx - 200, z), east = numbersAt(wire, T, bx + 200, z), mid = numbersAt(wire, T, bx, z);
  assert.ok(west.rain < 0.01 && east.rain > 0.99, 'each side its own');
  assert.ok(mid.rain > 0.3 && mid.rain < 0.7, `blended on the line (${mid.rain})`);
  const s1 = strikesBetween(77, 0, 600, 1), s2 = strikesBetween(77, 0, 600, 1);
  assert.deepEqual(s1, s2, 'same seed, same strikes');
  assert.ok(s1.length > 30 && s1.length < 120, `a storm strikes every few seconds (${s1.length} in 10 min)`);
  assert.equal(strikesBetween(77, 0, 600, 0).length, 0, 'no lightning without a storm');
  assert.ok(s1.every(s => s.dist >= WEATHER_SETUP.strikeMetres[0] && s.dist <= WEATHER_SETUP.strikeMetres[1]));
});
