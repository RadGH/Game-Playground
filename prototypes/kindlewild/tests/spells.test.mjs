// Every spell in spells.json casts on a sandbox session and does what it says, made of world rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSession, prepareData } from '../js/game/session.js';
import { data, rawCopy, steps, count, fingerprint } from './helpers.mjs';

const X = 64, Y = 64, X2 = 76, Y2 = 68;

/** A fresh lived-in sandbox; a hurt sheep and two goblins next to the target. */
function scene(d = data()) {
  const s = createSession(d, { mode: 'sandbox', recipe: 'greenvale', seed: 7, W: 128, H: 128, everything: true, endlessMana: true, villages: false, fish: false });
  const w = s.sim.world;
  // a dry, open patch of grass around the target so the spell has something to act on
  for (let y = Y - 20; y <= Y + 20; y++) for (let x = X - 20; x <= X + 20; x++) { const i = y * w.W + x; w.mat[i] = 0; w.life[i] = 0; w.ground[i] = w.M.id.grass; w.height[i] = 80; w.flag[i] = 0; w.temp[i] = w.M.ambient; }
  w.wakeAll();
  const C = s.sim.creatures;
  const sheep = C.add('sheep', X + 2, Y); sheep.hp = 3;
  const gob = C.add('goblin', X - 1, Y); gob.hp = gob.maxHp = 400;
  const gob2 = C.add('goblin', X + 8, Y + 6); gob2.hp = gob2.maxHp = 400;
  s.step();   // creatures join the spatial hash on their first tick
  return { s, w, C, sheep, gob, gob2 };
}
const heightAt = (w, x, y) => w.height[y * w.W + x];
const events = (s) => { const e = {}; s.sim.on('*', (t) => { e[t] = (e[t] || 0) + 1; }); return e; };

// what each spell must visibly do (by `secs` game seconds after the cast)
const CHECKS = {
  fireball: { secs: 2, ok: ({ e }) => e.blast > 0 },
  rain: { secs: 0.1, ok: ({ w, r0 }) => w.rain.length > r0 },
  storm: { secs: 0.1, ok: ({ w, r0 }) => w.rain.length > r0 && w.rain.at(-1).storm },
  acidrain: { secs: 0.1, ok: ({ w, r0, s }) => w.rain.length > r0 && s.sim.spells.active.some(a => a.kind === 'acid') },
  holyrain: { secs: 0.1, ok: ({ w, r0, s }) => w.rain.length > r0 && s.sim.spells.active.some(a => a.kind === 'holy') },
  earth: { secs: 0.1, ok: ({ w }) => count(w, 'boulder', [X - 1, Y - 1, X2 + 1, Y2 + 1]) > 8 },
  lightning: { secs: 0.2, ok: ({ e }) => e.lightning > 0 },
  chain: { secs: 1, ok: ({ e, gob }) => e.lightning > 0 && gob.hp < 400 },
  meteor: { secs: 3, ok: ({ e, w }) => e.meteor > 0 && heightAt(w, X, Y) < 80 },
  shower: { secs: 4, ok: ({ e }) => e.meteor > 0 },
  frost: { secs: 0.1, ok: ({ w, gob }) => w.temp[Y * w.W + X] < w.M.ambient && gob.frozen > 0 },
  growth: { secs: 0.1, ok: ({ w }) => count(w, 'seed', [X - 12, Y - 12, X + 12, Y + 12]) + count(w, 'flowers', [X - 12, Y - 12, X + 12, Y + 12]) + count(w, 'tallgrass', [X - 12, Y - 12, X + 12, Y + 12]) > 3 },
  heal: { secs: 0.1, ok: ({ sheep }) => sheep.hp > 3 },
  barrier: { secs: 0.2, ok: ({ w }) => w.barriers.length === 1 && w.shield[Y * w.W + X] === 1 },
  missiles: { secs: 3, ok: ({ gob }) => gob.hp < 400 },
  gale: { secs: 0.1, ok: ({ w }) => w.windLocked && w.wind.strength > 1 && w.wind.x > 0.9 },
  bless: { secs: 0.1, ok: ({ s }) => s.sim.spells.blessAt(X, Y) && !s.sim.spells.blessAt(0, 0) },
  quake: { secs: 0.2, ok: ({ e, gob }) => gob.hp < 400 && e.sound > 0 },
  spring: { secs: 2, ok: ({ w }) => w.mat[Y * w.W + X] === w.M.id.spring && count(w, 'water', [X - 4, Y - 4, X + 4, Y + 4]) > 0 },
  sinkhole: { secs: 0.1, ok: ({ w }) => heightAt(w, X, Y) < 80 },
  firewall: { secs: 0.2, ok: ({ w }) => { let n = 0; for (let x = X; x <= X2; x++) for (let y = Y - 1; y <= Y2 + 1; y++) if (w.flag[y * w.W + x] & 1) n++; return n > 5; } },
  tornado: { secs: 1, ok: ({ s }) => s.sim.spells.active.some(a => a.kind === 'tornado') },
  smite: { secs: 0.2, ok: ({ gob, e }) => gob.hp < 400 && e.blast > 0 },
  volcano: { secs: 0.2, ok: ({ w }) => w.mat[Y * w.W + X] === w.M.id.vent && heightAt(w, X + 6, Y) > 80 },
  void: { secs: 0.1, ok: ({ w, s }) => count(w, 'void') > 0 && s.sim.spells.active.some(a => a.kind === 'pull') },
  fireflies: { secs: 0.1, ok: ({ s, wisps0 }) => (s.sim.creatures.counts.wisp || 0) >= wisps0 + 6 },
};

test('every spell in spells.json has a check here (adding a spell means adding its test)', () => {
  assert.deepEqual(Object.keys(data().spells.spells).sort(), Object.keys(CHECKS).sort());
});

for (const id of Object.keys(data().spells.spells)) {
  test(`spell ${id}: casts without throwing and changes the world`, () => {
    const { s, w, C, sheep, gob, gob2 } = scene();
    const e = events(s);
    const r0 = w.rain.length, wisps0 = C.counts.wisp || 0;
    const fp0 = fingerprint(w), n0 = C.list.filter(c => c.alive).length, a0 = s.sim.spells.active.length;
    const casts = [];
    s.sim.on('cast', (ev) => casts.push(ev));
    const res = s.use('spell:' + id, X, Y, { x2: X2, y2: Y2 });
    assert.ok(res.ok, `use() accepted it (${res.reason || ''})`);
    assert.equal(casts.length, 1);
    assert.equal(casts[0].ok, true, 'the cast reported it did something');
    steps(s, Math.ceil(CHECKS[id].secs * 30));
    const changed = fingerprint(w) !== fp0 || C.list.filter(c => c.alive).length !== n0 || s.sim.spells.active.length !== a0 || w.rain.length !== r0;
    assert.ok(changed, 'the world changed (cells, creatures, a lasting effect or a cloud)');
    assert.ok(CHECKS[id].ok({ s, w, e, C, sheep, gob, gob2, r0, wisps0 }), `${id} did not do its thing`);
    steps(s, 60);   // and keeps running for a while without throwing
  });
}

test('an unknown spell id casts nothing', () => {
  const { s } = scene();
  assert.equal(s.sim.spells.cast('no-such-spell', X, Y), false);
});

test('a line spell costs by length, a flat line spell (gale) does not', () => {
  const { s } = scene();
  const S = s.sim.spells;
  const short = S.costOf('earth', 10, 10, { x2: 12, y2: 10 }), long = S.costOf('earth', 10, 10, { x2: 40, y2: 10 });
  assert.ok(long > short * 5, `${short} vs ${long}`);
  assert.equal(S.costOf('gale', 10, 10, { x2: 12, y2: 10 }), S.costOf('gale', 10, 10, { x2: 90, y2: 10 }));
  assert.equal(S.costOf('meteor', 0, 0), data().spells.spells.meteor.cost);
});

test('meteor crater depth is read from spells.json (crater 0 vs 30 in a copy)', () => {
  const depth = (crater) => {
    const copy = rawCopy();
    copy.spells.spells.meteor.crater = crater;
    const { s, w } = scene(prepareData(copy));
    s.sim.spells.cast('meteor', X, Y);
    steps(s, 70);
    return 80 - heightAt(w, X, Y);
  };
  assert.equal(depth(0), 0, 'no crater');
  assert.ok(depth(30) > 10, 'a deep crater');
});

test('spell level raises the power (a level 3 fireball reaches further than level 0)', () => {
  const reach = (level) => {
    const { s, w } = scene();
    s.sim.spells.cast('fireball', X, Y, { level });
    steps(s, 25);
    let far = 0;
    for (let y = Y - 20; y <= Y + 20; y++) for (let x = X - 20; x <= X + 20; x++) if (w.ground[y * w.W + x] === w.M.id.scorched) far = Math.max(far, Math.hypot(x - X, y - Y));
    return far;
  };
  assert.ok(reach(3) > reach(0));
});
