// Sound: the zoom-aware mix (effects quieter zoomed out and off screen, the ambient bed louder) and the music's mood
// picking and phrase planning. Pure parts only — the browser check is in city.spec.js ("sound").
import test from 'node:test';
import assert from 'node:assert/strict';
import { zoomGain, ambienceLevel, offscreenGain, bedMix, levelsFrom, Mix, ZOOM, CARRY } from '../../../citykit/js/world/mix.js';
import { pickMood, planPhrase, chordNotes, rng, MOODS, TENSION_CREATURES, TENSION_HOLD } from '../js/audio/music.js';
import { DEFAULT_SETTINGS } from '../js/save.js';

test('effects: full when zoomed in, a quarter at the widest, never louder as you pull back', () => {
  assert.equal(zoomGain(3), 1);
  assert.equal(zoomGain(ZOOM.full), 1);
  assert.ok(Math.abs(zoomGain(ZOOM.min) - 0.25) < 1e-9);
  let prev = Infinity;
  for (let z = 3; z >= 0.35; z -= 0.05) { const g = zoomGain(z); assert.ok(g <= prev + 1e-12, `zoom ${z.toFixed(2)}`); prev = g; }
  assert.ok(zoomGain(0.8) > 0.4 && zoomGain(0.8) < 0.9, 'halfway is in between');
});

test('ambient bed: partly there up close, full at the widest, rises as effects fall', () => {
  assert.ok(Math.abs(ambienceLevel(3) - ZOOM.bedClose) < 1e-9);
  assert.ok(ambienceLevel(1) > 0.3 && ambienceLevel(1) < 1);
  assert.equal(ambienceLevel(ZOOM.min), 1);
  for (let z = 0.4; z < 2; z += 0.1) assert.ok(ambienceLevel(z) >= ambienceLevel(z + 0.1) - 1e-12);
});

test('off screen: on screen is full, further out is quieter, far away is silent', () => {
  assert.equal(offscreenGain(0), 1);
  assert.ok(offscreenGain(0.25) < 1 && offscreenGain(0.25) > offscreenGain(1));
  assert.ok(offscreenGain(1) > 0 && offscreenGain(1) < 0.3);
  assert.equal(offscreenGain(3), 0);
});

test('the bed follows night, weather and city size', () => {
  const day = bedMix({ zoom: 0.4, night: 0, city: 0.5 }), dark = bedMix({ zoom: 0.4, night: 1, city: 0.5 });
  assert.ok(day.birds > 0.2 && dark.birds === 0, 'birds by day only');
  assert.ok(dark.insects > 0.2 && day.insects === 0, 'insects by night only');
  assert.equal(day.rain, 0); assert.equal(day.storm, 0);
  const wet = bedMix({ zoom: 0.4, rain: true }), storm = bedMix({ zoom: 0.4, rain: true, storm: true });
  assert.ok(wet.rain > 0.5 && storm.storm > 0.5 && storm.rain === 0, 'a storm replaces plain rain');
  assert.ok(bedMix({ zoom: 3, rain: true }).rain > 0.4, 'rain is heard zoomed in too');
  assert.ok(bedMix({ zoom: 0.4, city: 1 }).traffic > bedMix({ zoom: 0.4, city: 0.1 }).traffic, 'a bigger city has more traffic');
  assert.equal(bedMix({ zoom: 0.4, city: 0 }).traffic, 0);
  assert.ok(bedMix({ zoom: 0.4, city: 1 }).hum > 2 * bedMix({ zoom: 3, city: 1 }).hum, 'zooming out brings the bed in');
});

test('settings → levels: defaults, sliders, mute', () => {
  const d = levelsFrom(DEFAULT_SETTINGS);
  assert.deepEqual(d, { master: 0.8, effects: 1, ambience: 0.7, music: 0.5, muted: false });
  assert.equal(levelsFrom({ ...DEFAULT_SETTINGS, muted: true }).master, 0);
  assert.equal(levelsFrom({ musicVol: 0.2, sfxVol: 0, ambVol: 1.5 }).music, 0.2);
  assert.equal(levelsFrom({ sfxVol: 0 }).effects, 0, 'a slider at zero stays at zero');
  assert.equal(levelsFrom({ ambVol: 1.5 }).ambience, 1, 'clamped');
  assert.equal(levelsFrom({}).music, 0.5, 'old saves without the new sliders get defaults');
});

test('the mixer (no audio device): effect gain by zoom, distance and carry; ducks big blasts', () => {
  const m = new Mix(); let duck = null; m.onDuck((d, s) => { duck = [d, s]; });
  m.setZoom(2); assert.equal(m.effectGain('tower.shot'), 1);
  m.setZoom(0.35); assert.ok(Math.abs(m.effectGain('tower.shot') - 0.25) < 1e-9);
  assert.equal(m.effectGain('tower.shot', { global: true }), 1, 'UI sounds ignore zoom');
  assert.ok(m.effectGain('explosion.large') >= CARRY['explosion.large'], 'an orbital strike still booms zoomed out');
  m.setZoom(2); m.locate(() => 1);
  assert.ok(m.effectGain('tower.shot', { x: 0, z: 0 }) < 0.3, 'off screen is quieter');
  assert.equal(m.effectGain('tower.shot'), 1, 'no position, no distance cut');
  m.effectGain('explosion.large'); assert.ok(duck && duck[0] < 0.5, 'the strike ducks the music');
  duck = null; m.effectGain('explosion.small', { gain: 0.4 }); assert.equal(duck, null, 'a mortar launch does not');
  m.setActive(false); m.update(0.2); assert.ok(Object.values(m.state().beds).every(v => v === 0), 'no bed off the city view');
});

test('mood: calm by day, night after dusk, tension on alerts and big fights, held for a while', () => {
  let r = pickMood({ screen: 'title', night: 1, alert: true });
  assert.equal(r.mood, 'calm', 'title and world map play the calm theme');
  r = pickMood({ night: 0.2, now: 10 }); assert.equal(r.mood, 'calm');
  r = pickMood({ night: 0.7, now: 11 }, r.memory); assert.equal(r.mood, 'night');
  r = pickMood({ night: 0.5, now: 12 }, r.memory); assert.equal(r.mood, 'night', 'stays night through the dawn');
  r = pickMood({ night: 0.3, now: 13 }, r.memory); assert.equal(r.mood, 'calm');
  r = pickMood({ night: 0.5, now: 14 }, r.memory); assert.equal(r.mood, 'calm', 'and stays day through the dusk');
  r = pickMood({ night: 0, alert: true, now: 20 }, r.memory); assert.equal(r.mood, 'tension');
  r = pickMood({ night: 0, now: 20 + TENSION_HOLD - 1 }, r.memory); assert.equal(r.mood, 'tension', 'holds after the alert');
  r = pickMood({ night: 0, now: 20 + TENSION_HOLD + 1 }, r.memory); assert.equal(r.mood, 'calm');
  r = pickMood({ night: 0, creatures: TENSION_CREATURES, now: 100 }, r.memory); assert.equal(r.mood, 'tension', 'a big fight counts');
  r = pickMood({ night: 0, creatures: TENSION_CREATURES - 10, now: 101 }, r.memory); assert.equal(r.mood, 'tension');
  assert.equal(pickMood({ night: 0, creatures: 5, now: 0 }).mood, 'calm', 'a few creatures probing the wall do not');
});

test('phrases: seeded, varied over time, tension always drives, intros start sparse', () => {
  const a = rng(7), b = rng(7);
  for (let i = 0; i < 20; i++) assert.deepEqual(planPhrase(a, 'calm', i), planPhrase(b, 'calm', i), 'same seed, same music');
  const r = rng(99), plans = Array.from({ length: 40 }, (_, i) => planPhrase(r, 'calm', i));
  const sig = new Set(plans.map(p => JSON.stringify(p.layers) + p.arp.shape));
  assert.ok(sig.size >= 6, `phrases vary (${sig.size} kinds in 40)`);
  assert.ok(plans.every(p => p.layers.pad), 'pads always hold it together');
  assert.ok(!planPhrase(rng(3), 'calm', 0).layers.drums, 'the first phrase eases in');
  const t = rng(5); for (let i = 1; i < 20; i++) { const p = planPhrase(t, 'tension', i); assert.ok(p.layers.bass && p.layers.drums && !p.rest); }
  for (const m of Object.values(MOODS)) assert.ok(m.progs.every(p => p.every(d => d >= 0 && d < 7)));
  assert.ok(MOODS.tension.bpm > MOODS.calm.bpm && MOODS.calm.bpm > MOODS.night.bpm);
});

test('chords: triads (and sevenths) from the scale', () => {
  assert.deepEqual(chordNotes(57, 'aeolian', 0), [57, 60, 64], 'A minor');
  assert.deepEqual(chordNotes(57, 'aeolian', 5), [65, 69, 72], 'F major (VI)');
  assert.deepEqual(chordNotes(57, 'aeolian', 6, true), [67, 71, 74, 77], 'G7 (VII)');
});
