// Node tests for Sound Lab's music: the mood state machine (priority, settle, hold), beat / bar alignment and
// cross-fade timing, ducking, playlists, and the engine driven with a fake audio context and fake <audio> elements
// (every gain ramp is recorded, so the fades can be checked to the hundredth of a second). Plus the data: every
// track file exists, is CC0 and credited, every set has the moods and stingers a game asks for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Director, resolveMood, playableMood, nextGridTime, transition, duckLevel, nextTrack, resumeAt, sliderGain, PRIORITY, HOLD, SETTLE, DUCK, MOODS } from '../js/music-core.js';
import { Music } from '../js/music.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SFX = path.join(HERE, '..'), ROOT = path.join(SFX, '..');
const catalog = JSON.parse(fs.readFileSync(path.join(SFX, 'data/music.json'), 'utf8'));
const sources = JSON.parse(fs.readFileSync(path.join(SFX, 'data/music-sources.json'), 'utf8'));

// ------------------------------------------------------------------ the state machine
test('priority: boss > combat > menu > dungeon > night > town > explore; ties go to the newest', () => {
  const r = new Map([['place', { mood: 'town', at: 0 }], ['time', { mood: 'night', at: 1 }]]);
  assert.equal(resolveMood(r), 'night');
  r.set('fight', { mood: 'combat', at: 2 }); assert.equal(resolveMood(r), 'combat');
  r.set('boss', { mood: 'boss', at: 3 }); assert.equal(resolveMood(r), 'boss');
  r.set('screen', { mood: 'menu', at: 4 }); assert.equal(resolveMood(r), 'boss');
  assert.equal(resolveMood(new Map([['a', { mood: 'town', at: 1 }], ['b', { mood: 'town', at: 2 }]])), 'town');
  assert.equal(resolveMood(new Map([['a', { mood: 'combat', at: 0, until: 5 }]]), 6), null, 'an expired hold no longer counts');
  assert.deepEqual(Object.keys(PRIORITY).sort(), [...MOODS].sort());
});

test('director: a fight switches at once, a calm change waits SETTLE s, combat holds HOLD s after release', () => {
  const d = new Director();
  d.request('place', 'explore', 0);
  assert.deepEqual(d.update(0), { mood: 'explore', changed: true }, 'the first mood starts straight away');
  d.request('place', 'town', 1);
  assert.equal(d.update(1).mood, 'explore'); assert.equal(d.update(1 + SETTLE - 0.1).mood, 'explore', 'not yet');
  assert.deepEqual(d.update(1 + SETTLE), { mood: 'town', changed: true });
  d.request('place', 'explore', 10); d.update(10); d.request('place', 'town', 11);
  assert.equal(d.update(10 + SETTLE + 0.5).mood, 'town', 'flip-flopping at a town edge never switched');
  d.request('fight', 'combat', 20);
  assert.deepEqual(d.update(20), { mood: 'combat', changed: true }, 'combat: no settle');
  d.request('boss', 'boss', 21); assert.equal(d.update(21).mood, 'boss');
  d.release('boss', 30); d.release('fight', 30);
  assert.equal(d.update(30 + HOLD.combat - 0.1).mood, 'boss', 'boss holds');
  assert.equal(d.update(30 + HOLD.boss + 0.1).mood, 'boss', 'combat done too, but the calm change still settles');
  assert.equal(d.update(30 + HOLD.boss + SETTLE + 0.2).mood, 'town');
  d.request('fight', 'combat', 50); d.update(50); d.release('fight', 51); d.request('fight', 'combat', 53);
  assert.equal(d.update(57).mood, 'combat', 'a new blow inside the hold keeps the fight music');
  assert.equal(d.snapshot(57).requests.find(r => r.source === 'fight').left, null);
});

test('playable mood: a set without a mood falls back (boss → combat, dungeon → night → explore)', () => {
  const set = { moods: { explore: ['a'], combat: ['b'], menu: ['c'] } };
  assert.equal(playableMood(set, 'boss'), 'combat');
  assert.equal(playableMood(set, 'dungeon'), 'explore');
  assert.equal(playableMood(set, 'town'), 'explore');
  assert.equal(playableMood(set, 'menu'), 'menu');
  assert.equal(playableMood({ moods: {} }, 'town'), null);
  assert.equal(playableMood({ moods: { explore: ['a'], night: ['n'] }, fallback: { dungeon: 'night' } }, 'dungeon'), 'night');
});

test('beat and bar grid', () => {
  const g = { bpm: 120, offset: 0.1, beatsPerBar: 4 };   // a beat every 0.5 s, a bar every 2 s
  assert.equal(nextGridTime(0, g), 0.1);
  assert.ok(Math.abs(nextGridTime(0.35, g) - 0.6) < 1e-9);
  assert.ok(Math.abs(nextGridTime(0.6, g) - 0.6) < 1e-9, 'on a beat: now');
  assert.ok(Math.abs(nextGridTime(2.2, g, 'bar') - 4.1) < 1e-9);
  assert.equal(nextGridTime(3, null), null);
});

test('cross-fade timing: into a fight on the next beat, out on the next bar, slow calm fades', () => {
  const grid = { bpm: 120, offset: 0, beatsPerBar: 4 };
  const fight = transition('explore', 'combat', { pos: 10.3, grid });
  assert.equal(fight.wait, 0.2); assert.equal(fight.align, 'beat'); assert.equal(fight.fadeIn, 0.9); assert.equal(fight.fadeOut, 1.5);
  const boss = transition('combat', 'boss', { pos: 3.1, grid });
  assert.equal(boss.wait, 0.4); assert.equal(boss.fadeIn, 0.6);
  const calm = transition('combat', 'explore', { pos: 9, grid });
  assert.equal(calm.wait, 1); assert.equal(calm.align, 'bar'); assert.equal(calm.fadeOut, 3.5); assert.equal(calm.fadeIn, 4);
  const town = transition('explore', 'town', { pos: 4.5, grid: { bpm: 60, offset: 0, beatsPerBar: 4 } });
  assert.equal(town.wait, 0, 'a bar 3.5 s away is too far to wait for'); assert.equal(town.align, 'none');
  assert.equal(transition('explore', 'combat', { pos: 5, grid: null }).wait, 0, 'no trusted beat: switch now');
  assert.deepEqual(transition(null, 'menu'), { wait: 0, align: 'none', fadeOut: 0, fadeIn: 1.5 });
  assert.equal(transition('town', null).fadeOut, 2);
});

test('ducking: the deepest ducker wins; none = 1', () => {
  assert.equal(duckLevel(new Map()), 1);
  assert.equal(duckLevel(new Map([['talk', DUCK.dialog], ['voice', DUCK.voice]])), DUCK.voice);
  assert.ok(DUCK.stinger < DUCK.voice && DUCK.voice < DUCK.dialog && DUCK.dialog < 1);
  assert.equal(sliderGain(0.5), 0.25); assert.equal(sliderGain(2), 1); assert.equal(sliderGain(-1), 0);
});

test('playlists take turns; a mood heard a moment ago resumes where it was', () => {
  assert.equal(nextTrack(['a', 'b'], null), 'a'); assert.equal(nextTrack(['a', 'b'], 'a'), 'b'); assert.equal(nextTrack(['a', 'b'], 'b'), 'a');
  assert.equal(nextTrack(['a'], 'a'), 'a'); assert.equal(nextTrack([], 'a'), null);
  const memo = { a: { pos: 42, at: 100 } };
  assert.equal(resumeAt(memo, 'a', 150, { end: 200 }), 42);
  assert.equal(resumeAt(memo, 'a', 300, { end: 200 }), 0, 'too long ago: from the top');
  assert.equal(resumeAt(memo, 'a', 150, { end: 45 }), 0, 'right at the end: from the top');
});

// ------------------------------------------------------------------ the engine, with fakes
function fakeParam(log, name) {
  const p = { value: 1, events: [] };
  for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'setTargetAtTime']) p[k] = (v, t, c) => { p.events.push([k, +v.toFixed(4), +t.toFixed(3), c]); if (k === 'setValueAtTime') p.value = v; log.push([name, k, v, t]); return p; };
  p.cancelScheduledValues = () => { p.events.push(['cancel']); return p; };
  return p;
}
function fakeWorld() {
  const log = [], world = { time: 0, log };
  let n = 0;
  const node = name => ({ gain: fakeParam(log, name), connect(x) { return x; }, disconnect() {} });
  world.ctx = { state: 'running', get currentTime() { return world.time; }, destination: {}, resume: async () => {}, createGain: () => node(`gain${n++}`),
    createAnalyser: () => ({ fftSize: 0, connect() {}, getFloatTimeDomainData(a) { a.fill(0.1); } }),
    createMediaElementSource: el => { const s = node('src'); s.el = el; el.gainNode = null; return s; } };
  world.els = [];
  world.createElement = () => { const el = { src: '', currentTime: 0, paused: true, readyState: 4, volume: 1, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute() {}, load() {}, addEventListener() {},
    play() { this.paused = false; return Promise.resolve(); }, pause() { this.paused = true; } }; world.els.push(el); return el; };
  return world;
}
const flush = () => new Promise(r => setImmediate(r));
function engine(world, opts = {}) {
  const m = new Music({ catalog, base: 'http://x/sfx/', context: world.ctx, autoUnlock: false, now: () => world.time, createElement: world.createElement, ...opts });
  return m;
}
const gainOf = v => v.gain.gain.events;

test('engine: nothing sounds before the first tap; after it the wanted mood starts and fades in', async () => {
  const w = fakeWorld(), m = engine(w);
  m.request('screen', 'menu');
  assert.equal(m.state().playing, null, 'no tap yet: silent');
  assert.equal(m.stinger('levelup'), false, 'and no stingers');
  m.unlock(); await flush();
  const s = m.state();
  assert.equal(s.playing, 'menu'); assert.equal(s.track, 'medieval-kings-feast');
  const v = m.current;
  assert.match(v.el.src, /assets\/music\/medieval-kings-feast\.mp3$/);
  assert.equal(v.el.paused, false);
  assert.equal(v.el.currentTime, catalog.tracks['medieval-kings-feast'].head, 'starts after its leading silence');
  const ramp = gainOf(v).find(e => e[0] === 'linearRampToValueAtTime');
  assert.deepEqual(ramp.slice(1, 3), [1, 1.5], 'fades in over 1.5 s');
  clearInterval(m._timer);
});

test('engine: explore → combat waits for the next beat, then cross-fades (out 1.5 s, in 0.9 s); back resumes the walk track', async () => {
  const w = fakeWorld(), m = engine(w); m.unlock(); clearInterval(m._timer);
  m.request('place', 'explore'); await flush();
  const walk = m.current, t = catalog.tracks[walk.track];
  assert.equal(walk.track, 'medieval-exploration'); assert.ok(t.bpm, 'the walk track has a trusted beat');
  w.time = 30; walk.el.currentTime = 20.05;
  m.request('fight', 'combat');
  const st = m.state();
  assert.equal(st.pending.mood, 'combat'); assert.equal(st.pending.align, 'beat');
  const beatLen = 60 / t.bpm, due = nextGridTime(20.05, { bpm: t.bpm, offset: t.offset });
  assert.ok(Math.abs(st.pending.in - (due - 20.05)) < 0.011 && st.pending.in <= beatLen, `waits ${st.pending.in} s for the beat`);
  w.time += st.pending.in; m.step(); await flush();
  assert.equal(m.state().playing, 'combat'); assert.equal(m.current.track, 'medieval-battle');
  const out = gainOf(walk).filter(e => e[0] === 'linearRampToValueAtTime').pop(), inn = gainOf(m.current).filter(e => e[0] === 'linearRampToValueAtTime').pop();
  assert.equal(out[1], 0.0001); assert.ok(Math.abs(out[2] - (w.time + 1.5)) < 0.01, 'walk track fades out over 1.5 s');
  assert.equal(inn[1], 1); assert.ok(Math.abs(inn[2] - (w.time + 0.9)) < 0.01, 'battle fades in over 0.9 s');
  // the fight ends: combat holds 6 s, then the calm change settles 3 s, then waits for a bar
  const walkPos = walk.el.currentTime;
  m.release('fight'); w.time += HOLD.combat - 1; m.step(); assert.equal(m.state().playing, 'combat');
  w.time += 1.05; m.step(); w.time += SETTLE; m.current.el.currentTime = 12.34; m.step();
  const p = m.state().pending; assert.equal(p.mood, 'explore'); assert.equal(p.align, 'bar');
  w.time += p.in; m.step(); await flush();
  assert.equal(m.state().playing, 'explore'); assert.equal(m.current.track, 'medieval-exploration', 'the same walk track');
  assert.equal(m.current.el.currentTime, walkPos, 'picked up where it left off');
  assert.equal(m.state().lastSwitch.fadeIn, 4);
});

test('engine: ducking under a dialog and a stinger, and back', async () => {
  const w = fakeWorld(), m = engine(w); m.unlock(); clearInterval(m._timer);
  m.request('place', 'town'); await flush();
  const bed = m.bed.gain;
  m.duck('talk', true);
  assert.equal(bed.events.filter(e => e[0] === 'setTargetAtTime').pop()[1], DUCK.dialog);
  assert.equal(m.state().duck, DUCK.dialog);
  assert.ok(m.stinger('quest'));
  assert.equal(m.state().stinger, 'quest'); assert.equal(m.state().duck, DUCK.stinger, 'a stinger pushes the bed further');
  assert.match(m.stingVoice.el.src, /medieval-quest\.mp3$/);
  w.time += catalog.tracks['medieval-quest'].end + 0.1; m.step();
  assert.equal(m.state().stinger, null); assert.equal(m.state().duck, DUCK.dialog, 'back to the dialog duck');
  m.duck('talk', false); assert.equal(m.state().duck, 1);
  assert.equal(bed.events.filter(e => e[0] === 'setTargetAtTime').pop()[1], 1);
  assert.equal(m.stinger('no-such'), false);
});

test('engine: mute and volume 0 let go of the tracks; unmute starts the wanted mood again', async () => {
  const w = fakeWorld(), m = engine(w); m.unlock(); clearInterval(m._timer);
  m.request('place', 'explore'); await flush();
  m.setMuted(true);
  assert.equal(m.state().playing, null); assert.equal(m.state().audible, false);
  assert.equal(m.stinger('victory'), false);
  m.setMuted(false); await flush();
  assert.equal(m.state().playing, 'explore');
  m.setVolume(0); assert.equal(m.state().playing, null);
  m.setVolume(0.5); await flush(); assert.equal(m.state().playing, 'explore');
  assert.equal(m.master.gain.events.filter(e => e[0] === 'setTargetAtTime').pop()[1], 0.25, 'the slider is a curve');
});

test('engine: a track nearing its end cross-fades into the next of the same mood', async () => {
  const w = fakeWorld(), m = engine(w); m.unlock(); clearInterval(m._timer);
  m.request('place', 'town'); await flush();
  const first = m.current, t = catalog.tracks[first.track];
  first.el.currentTime = t.end - 2.5; w.time = 5; m.step(); await flush();
  assert.notEqual(m.current, first); assert.equal(m.current.track, 'medieval-old-tower-inn');
  assert.equal(m.state().lastSwitch.align, 'track-end');
  assert.ok(m.voices.length <= 4, 'never more than four tracks loaded');
});

test('engine: boss falls back to combat in a set without a boss track; a quick change of mind cancels the switch', async () => {
  const w = fakeWorld(), m = engine(w, { set: 'playful' }); m.unlock(); clearInterval(m._timer);
  m.request('place', 'explore'); await flush();
  m.request('boss', 'boss'); w.time += 1; m.step(); await flush();
  assert.equal(m.state().playing, 'combat');
  const w2 = fakeWorld(), m2 = engine(w2); m2.unlock(); clearInterval(m2._timer);
  m2.request('place', 'explore'); await flush();
  m2.request('fight', 'combat'); w2.time += 1; m2.step(); await flush();
  assert.equal(m2.state().playing, 'combat');
  m2.release('fight', 0); w2.time += SETTLE + 0.1; m2.current.el.currentTime = 0.5; m2.step();
  assert.equal(m2.state().pending?.mood, 'explore', 'waiting for the bar');
  m2.request('fight', 'combat'); m2.step();
  assert.equal(m2.state().pending, null, 'a new blow before the bar: the switch is called off');
  assert.equal(m2.state().playing, 'combat');
});

// ------------------------------------------------------------------ the data
test('every set has the moods and stingers its games ask for; every file exists, is levelled and credited', () => {
  const need = { medieval: ['menu', 'town', 'explore', 'night', 'dungeon', 'combat', 'boss'], playful: ['menu', 'explore', 'town', 'combat'] };
  for (const [id, moods] of Object.entries(need)) {
    const set = catalog.sets[id]; assert.ok(set, id);
    for (const m of moods) assert.ok(set.moods[m]?.length, `${id}.${m}`);
    for (const s of ['victory', 'levelup', 'quest', 'defeat']) assert.ok(set.stingers[s], `${id} stinger ${s}`);
  }
  const credits = JSON.parse(fs.readFileSync(path.join(ROOT, 'shared/credits.json'), 'utf8')).groups.find(g => g.id === 'music');
  for (const [id, t] of Object.entries(catalog.tracks)) {
    const f = path.join(SFX, t.file);
    assert.ok(fs.existsSync(f), f); assert.equal(fs.statSync(f).size, t.bytes, `${id} matches its measured file`);
    assert.equal(t.license, 'CC0 1.0', id);
    const target = sources.tracks.find(s => s.id === id).target ?? (t.kind === 'stinger' ? sources.targets.stinger : sources.targets.bed);
    assert.ok(Math.abs(t.lufs - target) <= 1, `${id} at ${t.lufs} LUFS, aims ${target}`);
    assert.ok(t.peak <= -1, `${id} peak ${t.peak}`);
    assert.ok(t.end > t.head && t.end <= t.dur + 0.01, id);
    if (t.kind === 'bed') assert.ok(t.dur > 20, `${id} long enough to be a bed`);
    else assert.ok(t.dur < 15, `${id} short enough to be a stinger`);
    assert.ok(credits.items.some(c => c.title === t.title && c.author === t.author), `${id} credited`);
  }
  assert.ok(credits.items.some(c => c.games.includes('oathwild')));
});
