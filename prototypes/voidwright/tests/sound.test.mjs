// Music moods, ambience layers and the sound settings (owner 2026-11-16: more interesting music; ambience stays when
// music is off; separate sliders). Run: node --test prototypes/voidwright/tests/sound.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickMood, planPhrase, rng, MOODS, GROOVES, chordNotes, SCALES, COMBAT_HOLD, MIN_DWELL, makeMotif, varyMotif, walkProg, euclid } from '../js/core/music.js';
import { bedMix } from '../js/core/ambience.js';
import { prefsFrom, levelsFrom, duckFor, SOUND_DEFAULTS } from '../js/core/mix.js';

// ------------------------------------------------------------------ moods follow the game
const run = (steps) => { let mem = {}, out = []; for (const s of steps) { const r = pickMood(s, mem); mem = r.memory; out.push(r); } return out; };

test('docked plays the station music at once, the title plays open-space music', () => {
  assert.equal(pickMood({ mode: 'docked', tier: 8, hostiles: 9, combatAgo: 0 }).mood, 'station');
  assert.equal(pickMood({ mode: 'title' }).mood, 'cruise');
});

test('a fight starts battle music at once and it holds after the last shot, then drifts back', () => {
  const r = run([{ mode: 'fly', tier: 2, now: 0 }, { mode: 'fly', tier: 2, combatAgo: 0.5, hostiles: 2, now: 20 }, { mode: 'fly', tier: 2, combatAgo: 9, now: 29 }, { mode: 'fly', tier: 2, combatAgo: 9 + COMBAT_HOLD, now: 20 + COMBAT_HOLD + 1 }]);
  assert.deepEqual(r.map(x => x.mood), ['cruise', 'combat', 'combat', 'cruise']);
});

test('three hostiles closing in count as a fight even before a shot', () => {
  assert.equal(pickMood({ mode: 'fly', hostiles: 3, combatAgo: 99, now: 5 }).mood, 'combat');
  assert.equal(pickMood({ mode: 'fly', hostiles: 2, combatAgo: 99, now: 5 }).mood, 'cruise');
});

test('battle intensity climbs with how many ships and how dangerous the star is', () => {
  const i = (h, tier) => pickMood({ mode: 'fly', combatAgo: 0, hostiles: h, tier, now: 1 }).intensity;
  assert.equal(i(1, 1), 1); assert.equal(i(4, 1), 2); assert.equal(i(9, 1), 3); assert.equal(i(3, 8), 3);
});

test('dangerous stars and alien space get their own travelling music, with hysteresis on alien', () => {
  assert.equal(pickMood({ mode: 'fly', tier: 7 }).mood, 'danger');
  assert.equal(pickMood({ mode: 'fly', tier: 2, alien: 0.8 }).mood, 'alien');
  // alien switches on at 0.6 and only off below 0.3
  const r = run([{ mode: 'fly', alien: 0.7, now: 0 }, { mode: 'fly', alien: 0.45, now: MIN_DWELL + 1 }, { mode: 'fly', alien: 0.2, now: 2 * MIN_DWELL + 2 }]);
  assert.deepEqual(r.map(x => x.mood), ['alien', 'alien', 'cruise']);
});

test('calm moods hold for a while so passing an alien wreck does not flip the music back and forth', () => {
  const r = run([{ mode: 'fly', now: 0 }, { mode: 'fly', alien: 1, now: 2 }, { mode: 'fly', alien: 1, now: MIN_DWELL + 1 }]);
  assert.deepEqual(r.map(x => x.mood), ['cruise', 'cruise', 'alien']);
});

test('jumping keeps whatever was playing', () => {
  const r = run([{ mode: 'fly', tier: 8, now: 0 }, { mode: 'jumping', tier: 1, now: 30 }]);
  assert.equal(r[1].mood, 'danger');
});

// ------------------------------------------------------------------ variation over long play
test('phrase plans: same seed same plan, and over an hour every section and many layer mixes turn up', () => {
  const a = planPhrase(rng(7), 'cruise', 3, 'full'), b = planPhrase(rng(7), 'cruise', 3, 'full');
  assert.deepEqual(a, b);
  for (const mood of Object.keys(MOODS)) {
    const r = rng(11); let prev = null; const sections = new Set(), mixes = new Set();
    for (let i = 0; i < 150; i++) { const p = planPhrase(r, mood, i, prev); prev = p.section; sections.add(p.section); mixes.add(JSON.stringify(p.layers) + p.arp.shape + p.motifVar + p.groove % 3); assert.ok(p.layers.pad); }
    assert.ok(sections.size >= 4, `${mood}: sections ${[...sections]}`);
    assert.ok(mixes.size >= 25, `${mood}: only ${mixes.size} different phrases in 150`);
  }
});

test('battle phrases (after the intro) always keep the drums and bass', () => {
  const r = rng(3); let prev = null;
  for (let i = 0; i < 60; i++) { const p = planPhrase(r, 'combat', i, prev); prev = p.section; if (i && p.section !== 'break') assert.ok(p.layers.perc && p.layers.bass); }
});

test('every mood and combat intensity has drum patterns of 16 steps; alien has no kick', () => {
  for (const [mood, g] of Object.entries(GROOVES)) {
    const lists = mood === 'combat' ? Object.values(g) : [g];
    for (const list of lists) for (const v of list) for (const pat of Object.values(v)) assert.equal(pat.length, 16, `${mood} ${pat}`);
  }
  assert.equal(MOODS.alien.mix.kick, 0);
  assert.deepEqual(Object.keys(GROOVES.combat), ['1', '2', '3']);
});

test('chords work in 5-, 6- and 7-note scales; motifs vary but stay recognisable', () => {
  for (const sc of Object.keys(SCALES)) for (let d = 0; d < 7; d++) { const c = chordNotes(48, sc, d, true); assert.equal(c.length, 4); assert.ok(c.every(Number.isFinite)); assert.ok(c[0] < c[1] && c[1] < c[2]); }
  const m = makeMotif(rng(5));
  assert.equal(m.length, 16);
  assert.notDeepEqual(varyMotif(m, 'up'), m); assert.deepEqual(varyMotif(m, 'same'), m);
  assert.equal(varyMotif(m, 'thin').filter((v, i) => i % 2 && v != null).length, 0);
  const p = walkProg(rng(9), 4, 6); assert.equal(p[0], 0); assert.ok(p.every(x => x >= 0 && x < 6));
  assert.equal(euclid(5, 16).filter(Boolean).length, 5);
});

// ------------------------------------------------------------------ ambience
test('ambience: docked = station chatter, no engine; flying = void + engine that grows with speed; alien and danger layers', () => {
  const d = bedMix({ mode: 'docked' });
  assert.equal(d.station, 1); assert.equal(d.engine, 0); assert.ok(d.void > 0);
  const slow = bedMix({ mode: 'fly', speed: 0 }), fast = bedMix({ mode: 'fly', speed: 600, thrust: 1 });
  assert.ok(slow.engine > 0 && fast.engine > slow.engine); assert.equal(slow.station, 0); assert.equal(slow.void, 1);
  assert.equal(bedMix({ mode: 'fly', alien: 0.8 }).alien, 0.8);
  assert.equal(bedMix({ mode: 'fly', tier: 2 }).ping, 0); assert.ok(bedMix({ mode: 'fly', tier: 8 }).ping > 0.9);
  assert.ok(bedMix({ mode: 'title' }).void > 0);
});

// ------------------------------------------------------------------ settings
test('old prefs (volume + muted only) keep working and gain the new sliders', () => {
  const p = prefsFrom({ volume: 0.4, muted: true, quality: 0.5, shake: 0 });
  assert.equal(p.volume, 0.4); assert.equal(p.muted, true); assert.equal(p.quality, 0.5); assert.equal(p.shake, 0);
  assert.equal(p.sfxVol, SOUND_DEFAULTS.sfxVol); assert.equal(p.musicVol, SOUND_DEFAULTS.musicVol); assert.equal(p.ambVol, SOUND_DEFAULTS.ambVol);
});

test('bad saved numbers are fixed; a zero stays zero; unknown keys pass through', () => {
  const p = prefsFrom({ volume: 'abc', sfxVol: '0.3', musicVol: 0, ambVol: 75, muted: 'true', future: 1 });
  assert.equal(p.volume, SOUND_DEFAULTS.volume); assert.equal(p.sfxVol, 0.3); assert.equal(p.musicVol, 0); assert.equal(p.ambVol, 0.75); assert.equal(p.muted, true); assert.equal(p.future, 1);
  assert.deepEqual(prefsFrom(null), prefsFrom({})); assert.deepEqual(prefsFrom([1]), prefsFrom({}));
  assert.equal(prefsFrom({ volume: 7 }).volume, 0.07); assert.equal(prefsFrom({ volume: -1 }).volume, 0); assert.equal(prefsFrom({ volume: 500 }).volume, 1);
  assert.equal(prefsFrom({ music: false }).musicVol, 0);
});

test('levels: mute silences the master only, so unmuting brings every slider back', () => {
  const l = levelsFrom({ volume: 0.6, musicVol: 0, ambVol: 0.5, sfxVol: 0.8, muted: false });
  assert.deepEqual(l, { master: 0.6, effects: 0.8, music: 0, ambience: 0.5, muted: false });
  const m = levelsFrom({ volume: 0.6, muted: true });
  assert.equal(m.master, 0); assert.equal(m.ambience, SOUND_DEFAULTS.ambVol);
});

test('ducking: big wrecks and your own ship push the music down hard, small or far-off ones barely or not at all', () => {
  assert.deepEqual(duckFor({ t: 'death', r: 200 }), [0.3, 2]);
  assert.deepEqual(duckFor({ t: 'death', r: 20, player: true }, 0), [0.2, 2.4]);
  assert.ok(duckFor({ t: 'death', r: 200 }, 0.5)[0] > 0.3);
  assert.equal(duckFor({ t: 'death', r: 200 }, 0.1), null);
  assert.equal(duckFor({ t: 'boom', r: 20 }), null);
  assert.ok(duckFor({ t: 'jump' }));
  assert.equal(duckFor({ t: 'hit' }), null);
});
