// Sound: the camera-height mix (effects quieter zoomed out, the street's beds giving way to the wind), what lies under
// the camera (traffic, water, towns, a passing train), settings → levels, repeat limits, the horn picker, the event →
// sound table (only real Sound Lab ids, nothing banned, nothing looping for a one-shot) and the music's age → style.
//   node --test prototypes/railbloom/tests/audio.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { effectsZoom, townZoom, windZoom, waterZoom, bedMix, sampleArea, peopleNear, trainNear, posGain, panOf, levelsFrom, createThrottle, pickHorn, HORN, SOUNDS, LIMITS, DIST } from '../js/audio/mix.js';
import { pickMood, moodForAge, planPhrase, chordNotes, rng, MOODS, AGE_MOODS, NIGHT_ON } from '../js/audio/music.js';
import { settingsHtml } from '../js/audio/audio.js';
import { N, WATER, LAND } from '../js/sim/worldgen.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SFX = join(HERE, '../../../sfx');
const catalog = JSON.parse(readFileSync(join(SFX, 'data/catalog.json'), 'utf8'));
const byId = new Map(catalog.sounds.map(s => [s.id, s]));
const banned = JSON.parse(readFileSync(join(SFX, 'data/recordings/banned.json'), 'utf8')).banned;
const ages = JSON.parse(readFileSync(join(HERE, '../data/ages.json'), 'utf8')).list;
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

test('effects: full close up, a quarter at the widest, never louder pulling back', () => {
  assert.equal(effectsZoom(DIST.min), 1);
  assert.equal(effectsZoom(DIST.fxNear), 1);
  assert.ok(near(effectsZoom(DIST.max), DIST.fxFloor));
  let prev = Infinity;
  for (let d = 6; d <= 520; d *= 1.1) { const g = effectsZoom(d); assert.ok(g <= prev + 1e-12, `dist ${d.toFixed(1)}`); prev = g; }
  assert.ok(effectsZoom(120) > 0.4 && effectsZoom(120) < 0.95, 'halfway is in between');
});

test('beds by height: the street close up, the wind from high above', () => {
  assert.equal(townZoom(10), 1); assert.equal(townZoom(400), 0);
  assert.ok(windZoom(10) < 0.2 && windZoom(500) === 1);
  assert.ok(waterZoom(250) > townZoom(250), 'water carries further than the street');
  const busy = { land: 0.9, forest: 0.1, roads: 0.5, traffic: 0.3, sea: 0, river: 0 };
  const close = bedMix({ dist: 20, area: busy, people: 0.8 }), high = bedMix({ dist: 480, area: busy, people: 0.8 });
  assert.ok(close.traffic > 0.6 && high.traffic === 0, 'traffic close up only');
  assert.ok(close.people > 0.5 && high.people === 0);
  assert.ok(high.wind > 0.9 && close.wind < 0.2, 'the wind takes over');
  assert.equal(bedMix({ dist: 20, area: { land: 1 } }).traffic, 0, 'no roads, no traffic');
  const quiet = bedMix({ dist: 20, area: { ...busy, roads: 0.1, traffic: 0.02 } });
  assert.ok(close.traffic > quiet.traffic * 2, 'a busier street is louder');
});

test('day and night: birds and people by day, insects by night, quieter traffic at night', () => {
  const area = { land: 0.8, forest: 0.4, roads: 0.3, traffic: 0.2 };
  const day = bedMix({ dist: 25, night: 0, area, people: 0.5 }), dark = bedMix({ dist: 25, night: 1, area, people: 0.5 });
  assert.ok(day.birds > 0.2 && dark.birds === 0);
  assert.ok(dark.insects > 0.2 && day.insects === 0);
  assert.ok(dark.people < day.people * 0.5 && dark.traffic < day.traffic);
});

test('water: the sea and rivers under the camera', () => {
  const sea = bedMix({ dist: 30, area: { sea: 0.5 } }), river = bedMix({ dist: 30, area: { river: 0.2, land: 0.8 } }), dry = bedMix({ dist: 30, area: { land: 1 } });
  assert.ok(sea.sea > 0.8 && sea.river === 0);
  assert.ok(river.river > 0.4 && river.sea === 0);
  assert.equal(dry.sea + dry.river, 0);
  assert.equal(bedMix({ dist: 500, area: { sea: 1 } }).sea, 0, 'too high to hear the surf');
});

test('sampling the map: land, forest, roads with traffic, sea and river; off the map counts as nothing', () => {
  const world = { N, water: new Uint8Array(N * N), land: new Uint8Array(N * N) };
  const traffic = new Uint8Array(N * N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const i = z * N + x;
    if (x < 40) world.water[i] = WATER.SEA; else if (x === 100) world.water[i] = WATER.RIVER; else if (x > 200) world.land[i] = LAND.FOREST;
    if (z === 128 && x >= 120 && x < 160) traffic[i] = 128;
  }
  const town = sampleArea(world, traffic, 140, 128, 10);
  assert.ok(town.roads > 0 && town.traffic > 0 && town.sea === 0 && town.land === 1);
  const shore = sampleArea(world, traffic, 40, 60, 12);
  assert.ok(shore.sea > 0.3 && shore.land > 0.3);
  assert.ok(sampleArea(world, traffic, 100, 60, 6).river > 0.1);
  assert.ok(sampleArea(world, traffic, 230, 60, 10).forest > 0.9);
  const edge = sampleArea(world, traffic, 250, 250, 20);
  assert.ok(edge.land + edge.sea + edge.river < 0.5, 'samples past the edge are silent, not stretched');
  assert.deepEqual(sampleArea(null, null, 0, 0, 5), { land: 0, forest: 0, roads: 0, traffic: 0, sea: 0, river: 0 });
});

test('people: a big town near the camera is busy, a far or tiny one is not', () => {
  const towns = [{ hall: [100, 100], pop: 6000 }, { hall: [220, 40], pop: 60 }];
  assert.ok(peopleNear(towns, 102, 98, 10) > 0.8);
  assert.ok(peopleNear(towns, 220, 40, 10) < 0.05);
  assert.equal(peopleNear(towns, 30, 220, 10), 0);
  assert.equal(peopleNear([], 0, 0, 5), 0);
});

test('a train within a few tiles rumbles; further away it is gone', () => {
  assert.equal(trainNear(0.5, 40), 1);
  assert.equal(trainNear(30, 40), 0);
  assert.ok(trainNear(3, 40) > 0 && trainNear(3, 40) < 1);
  assert.ok(bedMix({ dist: 20, train: 1 }).rumble > bedMix({ dist: 400, train: 1 }).rumble, 'louder close up');
  assert.equal(bedMix({ dist: 20, train: 0 }).rumble, 0);
});

test('place: full in the middle of the view, quieter and panned to its side', () => {
  assert.equal(posGain(0, 0, 50), 1);
  assert.ok(posGain(40, 0, 50) < posGain(10, 0, 50));
  assert.ok(posGain(40, 0, 400) > posGain(40, 0, 50), 'zoomed out, the same distance is nearer the middle');
  const east = [1, 0];
  assert.ok(panOf(20, 0, east, 30) > 0.3 && panOf(-20, 0, east, 30) < -0.3);
  assert.equal(panOf(0, 25, east, 30), 0, 'straight ahead / behind: centred');
  assert.ok(Math.abs(panOf(1e4, 0, east, 30)) <= 0.85);
});

test('settings → levels: defaults, sliders, mute, both naming styles', () => {
  assert.deepEqual(levelsFrom({}), { master: 0.8, music: 0.5, effects: 1, ambience: 0.7, muted: false });
  assert.equal(levelsFrom({ muted: true, volume: 1 }).master, 0);
  assert.equal(levelsFrom({ sfxVol: 0 }).effects, 0, 'a slider at zero stays at zero');
  assert.equal(levelsFrom({ ambVol: 1.5 }).ambience, 1, 'clamped');
  assert.equal(levelsFrom({ musicVol: '0.3' }).music, 0.3, 'strings from storage');
  assert.deepEqual(levelsFrom({ master: 0.4, music: 0.2, effects: 0.6, ambience: 0.1 }), { master: 0.4, music: 0.2, effects: 0.6, ambience: 0.1, muted: false });
});

test('repeat limits: dragging a zone is not forty brushes; another kind still plays', () => {
  const ok = createThrottle();
  let n = 0; for (let i = 0; i < 40; i++) if (ok('zone', i * 0.005)) n++;   // forty tiles painted in a fifth of a second
  assert.equal(n, LIMITS.zone[0]);
  assert.ok(ok('build', 0.2), 'other kinds are counted on their own');
  assert.ok(ok('zone', 1), 'after the window it plays again');
  assert.ok(ok('age', 0) && !ok('age', 5), 'a second age swell within the window is dropped');
});

test('horns: only from a running train near the camera, spaced out', () => {
  const cam = { tx: 100, tz: 100, dist: 40 }, always = () => 0;
  const heads = [{ line: 'L1', train: 0, x: 104, z: 100, v: 90, kind: 'regional' }, { line: 'L2', train: 0, x: 250, z: 250, v: 90, kind: 'regional' }];
  const mem = {};
  assert.equal(pickHorn(heads, cam, 100, mem, always)?.line, 'L1');
  assert.equal(pickHorn(heads, cam, 101, mem, always), null, 'the region waits between horns');
  assert.equal(pickHorn(heads, cam, 100 + HORN.gap + 1, mem, always), null, 'that train waits longer; the far one is out of earshot');
  assert.equal(pickHorn(heads, cam, 100 + HORN.perTrain + 1, mem, always)?.line, 'L1');
  assert.equal(pickHorn([{ ...heads[0], v: 0 }], cam, 1000, {}, always), null, 'standing at a platform: no horn');
  assert.equal(pickHorn([{ ...heads[0], hidden: true }], cam, 1000, {}, always), null, 'in a tunnel: no horn');
  assert.equal(pickHorn(heads, cam, 1000, {}, () => 0.99), null, 'and only now and then');
});

test('every game moment plays a real Sound Lab id or our own stand-in; nothing banned, no loop for a one-shot', () => {
  const bannedFiles = new Set(banned.map(b => b.file));
  for (const kind of ['build', 'zone', 'clear', 'buy', 'bad', 'station', 'horn', 'fire', 'siren', 'age', 'milestone']) assert.ok(SOUNDS[kind], kind);
  for (const [kind, R] of Object.entries(SOUNDS)) {
    const have = R.ids.filter(id => byId.has(id));
    assert.ok(have.length || R.synth, `${kind}: no Sound Lab id and no stand-in`);
    for (const id of have) {
      const e = byId.get(id);
      assert.ok(!e.loop, `${kind}: ${id} is a loop`);
      assert.ok(e.library?.files?.length, `${kind}: ${id} has no recording`);
      for (const f of e.library.files) assert.ok(!bannedFiles.has(f), `${kind}: ${id} plays banned ${f}`);
    }
    assert.ok(!R.ids.some(id => /fanfare|levelup|victory/.test(id)), `${kind}: no jingles or fanfares (lessons 88)`);
    if (R.then) assert.ok(SOUNDS[R.then], `${kind} → ${R.then}`);
    assert.ok(LIMITS[kind], `${kind} has a repeat limit`);
  }
});

test('the beds that use recordings are real looping Sound Lab beds', async () => {
  const src = readFileSync(join(HERE, '../js/audio/audio.js'), 'utf8');
  const ids = [...src.matchAll(/'(ambience\.[a-z.]+)'/g)].map(m => m[1]);
  assert.ok(ids.length >= 4);
  for (const id of ids) assert.ok(byId.get(id)?.loop, `${id} is a loop in the catalog`);
});

test('music: each age has its own style, night is held through dusk and dawn, the title is never night', () => {
  assert.equal(AGE_MOODS.length, ages.length, 'one style per age');
  assert.deepEqual(ages.map(a => moodForAge(a.id)), ['today', 'smart', 'green', 'neon']);
  assert.equal(moodForAge(9), 'neon'); assert.equal(moodForAge(-1), 'today'); assert.equal(moodForAge(undefined), 'today');
  let r = pickMood({ age: 1, night: 0.2 });
  assert.deepEqual([r.mood, r.night], ['smart', false]);
  r = pickMood({ age: 1, night: NIGHT_ON }, r.memory); assert.equal(r.night, true);
  r = pickMood({ age: 1, night: 0.5 }, r.memory); assert.equal(r.night, true, 'stays night through the dawn');
  r = pickMood({ age: 1, night: 0.3 }, r.memory); assert.equal(r.night, false);
  r = pickMood({ age: 1, night: 0.5 }, r.memory); assert.equal(r.night, false, 'stays day through the dusk');
  assert.equal(pickMood({ screen: 'title', age: 3, night: 1 }, { nightOn: true }).night, false);
  const styles = new Set(Object.values(MOODS).map(m => JSON.stringify(m.parts)));
  assert.equal(styles.size, 4, 'four different line-ups');
  assert.ok(MOODS.green.parts.drums !== 'synth' && !MOODS.green.mix.kick, 'the Green Age has no kick');
  assert.equal(MOODS.neon.parts.pad, 'saw', 'the Neon Age is synthwave');
  assert.equal(MOODS.today.parts.comp, 'piano');
});

test('phrases: seeded, varied, always something holding the harmony, intros ease in, night has fewer drums', () => {
  for (const mood of AGE_MOODS) {
    const a = rng(7), b = rng(7);
    for (let i = 0; i < 12; i++) assert.deepEqual(planPhrase(a, mood, i), planPhrase(b, mood, i), `${mood}: same seed, same music`);
    const r = rng(99), plans = Array.from({ length: 60 }, (_, i) => planPhrase(r, mood, i));
    assert.ok(plans.every(p => p.layers.pad || p.layers.comp), `${mood}: harmony always there`);
    assert.ok(new Set(plans.map(p => JSON.stringify(p.layers) + p.arp.shape)).size >= 5, `${mood}: phrases vary`);
    assert.ok(!planPhrase(rng(3), mood, 0).layers.drums && !planPhrase(rng(3), mood, 0).layers.bass, `${mood}: the first phrase eases in`);
    for (const p of MOODS[mood].progs) assert.ok(p.every(d => d >= 0 && d < 7));
  }
  const count = night => { const r = rng(5); let d = 0; for (let i = 1; i < 400; i++) if (planPhrase(r, 'today', i, night).layers.drums) d++; return d; };
  assert.ok(count(true) < count(false) * 0.6, 'night thins the drums');
  assert.deepEqual(chordNotes(48, 'ionian', 0), [48, 52, 55], 'C major');
  assert.deepEqual(chordNotes(48, 'ionian', 5), [57, 60, 64], 'A minor (vi)');
  assert.deepEqual(chordNotes(57, 'aeolian', 0), [57, 60, 64], 'A minor');
});

test('settings section: four sliders and mute in the game\'s classes, no tooltips, rounded numbers', () => {
  const html = settingsHtml({ volume: 0.55, musicVol: 0, muted: true });
  assert.equal((html.match(/type="range"/g) || []).length, 4);
  assert.ok(html.includes('rb-slider') && html.includes('rb-seg') && html.includes('rb-field'));
  assert.ok(!/\stitle=/.test(html), 'no title= tooltips');
  assert.ok(html.includes('value="55"') && html.includes('>55%<') && html.includes('>0%<'));
  assert.ok(/data-audio-mute="true" aria-pressed="true"/.test(html));
  assert.ok(settingsHtml({}).includes('>80%<'), 'defaults when the setting was never saved');
});
