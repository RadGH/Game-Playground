// R1: the kaleidoscope rules, chapter 2's levels, the moods, the map, the sound voicings and the feel numbers.
//   node --test "prototypes/phaseglass/tests/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emitters, intensityAt, clampSource, mirrorDist, norm, evaluate, MIRROR_GAP, DEFAULT_RULES, MAX_EMITTERS } from '../js/rules/field.js';
import { flatten, startState, answerState } from '../js/rules/levels.js';
import { createPlay, kaleidoscope } from '../js/play.js';
import { solveShare, randomState, rng } from '../tools/solver.mjs';
import { MOODS, moodOf, rampColour } from '../js/render/moods.js';
import { mapLayout, mapScene, passageScene, attract } from '../js/render/scenes.js';
import { VOICINGS, voicing, mixFor, solveRoll, answerNote, grabNote, stirGain, pitch, FLAT_CENTS } from '../js/audio/score.js';
import { dragScale } from '../js/input.js';
import { cleanSave } from '../js/save.js';

const book = JSON.parse(readFileSync(new URL('../data/levels.json', import.meta.url), 'utf8'));
const levels = flatten(book), byId = id => levels.find(l => l.id === id);
const ch2 = levels.filter(l => l.chapter === 'looking-glasses');
const run = (P, seconds) => { for (let t = 0; t < seconds; t += 1 / 60) P.tick(1 / 60); };
const wedge = (ax, ay, half) => { const h = half * Math.PI / 180, L = 20; return [{ x1: ax - Math.sin(h) * L, y1: ay + Math.cos(h) * L, x2: ax, y2: ay, ray: 2 }, { x1: ax, y1: ay, x2: ax + Math.sin(h) * L, y2: ay + Math.cos(h) * L, ray: 1 }]; };

test('brightness is measured against twice the number of arrows: two lights as before, a ring can pass 1', () => {
  assert.equal(norm(1), 1); assert.equal(norm(2), 4); assert.equal(norm(6), 12);
  const six = Array.from({ length: 6 }, (_, i) => ({ x: 3 * Math.cos(i * Math.PI / 3), y: 3 * Math.sin(i * Math.PI / 3), sign: 1, tone: 0 }));
  assert.ok(Math.abs(intensityAt(0, 0, six, 0, 2) - 3) < 1e-9, 'the middle of a ring of six: all six agree → 36 / 12');
});

test('two mirrors at 90, 60, 45 and 30 degrees close into a ring of 4, 6, 8 and 12 lights, all the same way from the point', () => {
  for (const [half, n] of [[45, 4], [30, 6], [22.5, 8], [15, 12]]) {
    const lv = { sources: [{ x: 0.4, y: 3, move: 'free' }], mirrors: wedge(0, -1, half) };
    const ems = emitters(lv, startState(lv), 99);
    assert.equal(ems.length, n, `${half * 2}°`);
    const r = ems.map(e => Math.hypot(e.x, e.y + 1));
    assert.ok(Math.max(...r) - Math.min(...r) < 1e-6, 'a ring');
    const k = kaleidoscope(lv);
    assert.ok(Math.abs(k.seg - half * 2 * Math.PI / 180) < 1e-9 && k.x === 0 && k.y === -1);
    // the picture is the same in every wedge: a spot and its mirror image are equally bright
    const m = lv.mirrors[1], d = mirrorDist(1, 2, m), nx = -(m.y2 - m.y1) / 20, ny = (m.x2 - m.x1) / 20;
    assert.ok(Math.abs(intensityAt(1, 2, ems, 0, 2.6) - intensityAt(1 - 2 * d * nx, 2 - 2 * d * ny, ems, 0, 2.6)) < 1e-6);
  }
  assert.equal(kaleidoscope({ mirrors: [{ x1: -2, y1: 8, x2: -2, y2: -8 }] }), null);
});

test('a free light stays in front of every mirror, and settles in the corner of a wedge', () => {
  const mirrors = wedge(0, -1, 30), def = { move: 'free' };
  for (const [x, y] of [[-4, -6], [4, 6], [0, -6], [-3, 0], [3.9, 1], [0, -1]]) {
    const [cx, cy] = clampSource(def, x, y, mirrors);
    for (const m of mirrors) assert.ok(mirrorDist(cx, cy, m) >= MIRROR_GAP - 1e-3, `${x},${y} → ${cx.toFixed(2)},${cy.toFixed(2)}`);
  }
  assert.deepEqual(clampSource(def, 0.5, 4, mirrors), [0.5, 4], 'a spot inside is left alone');
  // random legal states of every mirror level are legal
  const rand = rng(3);
  for (const lv of levels.filter(l => l.mirrors)) for (let k = 0; k < 40; k++) {
    const s = randomState(lv, startState(lv), rand);
    lv.sources.forEach((d, i) => { if (d.move === 'free') for (const m of lv.mirrors) assert.ok(mirrorDist(s.sources[i].x, s.sources[i].y, m) >= MIRROR_GAP - 1e-3, lv.id); });
  }
});

test('chapter 2, Looking Glasses: seven levels that teach the ring and then twist it', () => {
  assert.deepEqual(ch2.map(l => l.id), ['corner', 'sixfold', 'snowflake', 'dark-glass', 'hall-of-two', 'twelvefold', 'rose-window']);
  const count = id => emitters(byId(id), startState(byId(id)), 99).length;
  assert.equal(count('corner'), 4); assert.equal(count('sixfold'), 6); assert.equal(count('snowflake'), 12);
  assert.equal(count('dark-glass'), 4); assert.equal(count('twelvefold'), 12); assert.equal(count('rose-window'), 12);
  assert.ok(count('hall-of-two') > 8 && count('hall-of-two') <= MAX_EMITTERS, 'facing mirrors: a long row, inside the cap');
  assert.ok(byId('dark-glass').mirrors.some(m => m.soft) && emitters(byId('dark-glass'), startState(byId('dark-glass'))).some(e => e.sign < 0), 'dark glass turns its image');
  assert.ok(byId('snowflake').sources.some(s => s.move === 'rail') && byId('rose-window').sources.some(s => s.flips) && byId('rose-window').sources.some(s => s.move === 'rail'));
  assert.equal(answerState(byId('rose-window')).sources.find((_, i) => byId('rose-window').sources[i].flips).flip, true, 'the finale uses the turn');
  for (const l of ch2) {
    assert.ok(kaleidoscope(l) || l.id === 'hall-of-two', `${l.id} is a kaleidoscope`);
    for (const t of l.targets) for (const m of l.mirrors) assert.ok(mirrorDist(t.x, t.y, m) >= 0.7, `${l.id}: a target clear of the glass`);
    for (const t of l.targets) assert.ok(Math.abs(t.x) <= 3.7 && Math.abs(t.y) <= 5.5, `${l.id}: targets on the screen`);
  }
});

test('chapter 2 grows harder, and every listed answer forgives a thumb', () => {
  const share = ch2.map(l => solveShare(l, startState(l), { samples: 4000 }));
  assert.ok(share[0] > 0.12, `the first is a breather (${share[0]})`);
  assert.ok(share[0] === Math.max(...share) && share[6] === Math.min(...share), share.map(s => s.toFixed(4)).join(' '));
  assert.ok(share[6] > 0.0008 && share[6] < 0.012, `the finale is hard but fair (${share[6]})`);
  for (const lv of ch2) {
    let hit = 0, n = 0;
    lv.sources.forEach((d, i) => {
      if (d.move === 'fixed') return;
      for (let k = 0; k < 12; k++) {
        const st = answerState(lv), a = k / 12 * Math.PI * 2;
        [st.sources[i].x, st.sources[i].y] = clampSource(d, st.sources[i].x + Math.cos(a) * 0.15, st.sources[i].y + Math.sin(a) * 0.15, lv.mirrors);
        n++; if (evaluate(lv, st).every(r => r.ok)) hit++;
      }
    });
    assert.ok(hit / n >= 0.5, `${lv.id}: ${hit} of ${n} small slips still solve it`);
  }
});

test('the picture gets the ring, the bloom\'s heart, the hint\'s thread and how close each target is', () => {
  const P = createPlay(); P.load(byId('sixfold')); P.tick(0.016);
  let sc = P.scene();
  assert.equal(sc.emitters.length, 6); assert.deepEqual(sc.norm, [12, 1]); assert.equal(sc.burstN, 6);
  assert.ok(sc.kal && sc.mirrors.every(m => m.ray));
  assert.ok(Math.abs(sc.k[0] - Math.PI * 2 / 2.6) < 1e-9, 'the level brings its own ripple spacing');
  const buds = P.level.targets.filter(t => t.want === 'bright');
  assert.ok(Math.abs(sc.solveAt[0] - buds.reduce((a, t) => a + t.x, 0) / buds.length) < 1e-9);
  assert.ok(P.closeness().every(v => v >= 0 && v <= 1) && P.closeness().some(v => v < 1));
  const h = P.showHint(); sc = P.scene();
  assert.equal(P.hints, 1); assert.equal(sc.hint.fx, P.state.sources[h.i].x, 'the thread starts at the light');
  P.moveTo(h.i, h.x, h.y); run(P, 1.2);
  assert.equal(P.solved, true); assert.deepEqual(P.closeness(), P.level.targets.map(() => 1));
  assert.ok(P.scene().solved > 0);
});

test('a near miss reads as nearly full: closeness climbs as the light comes in', () => {
  const P = createPlay(); P.load(byId('two-stones'));
  const a = answerState(P.level).sources[1], s0 = { ...P.state.sources[1] }, seen = [];
  for (let k = 0; k <= 20; k++) { P.moveTo(1, s0.x + (a.x - s0.x) * k / 20, s0.y + (a.y - s0.y) * k / 20); P.tick(0.001); seen.push(P.closeness()[0]); }
  assert.equal(seen[20], 1); assert.ok(seen[0] < 0.6);
  assert.ok(seen.some(v => v > 0.6 && v < 1), 'there are in-between readings on the way');
});

test('every chapter is its own place: colours, flavour, screen accents', () => {
  for (const ch of book.chapters) assert.ok(MOODS[ch.id], `${ch.id} has a mood`);
  for (const l of book.later || []) assert.ok(MOODS[l.id], `${l.id} has a mood`);
  const a = MOODS['first-light'], b = MOODS['looking-glasses'];
  assert.notDeepEqual(a.ramp, b.ramp); assert.notEqual(a.facet, b.facet); assert.notEqual(a.ui.accent, b.ui.accent); assert.notEqual(a.turn, b.turn);
  for (const m of Object.values(MOODS)) { assert.equal(m.ramp.length, 4); assert.ok(m.ramp.flat().every(v => v >= 0 && v <= 1)); assert.ok(m.bg.every(v => v < 0.08), 'the dark stays dark'); assert.match(m.ui.accent, /^#[0-9a-f]{6}$/); }
  assert.deepEqual(rampColour('first-light', 0), a.ramp[0]); assert.deepEqual(rampColour('first-light', 1), a.ramp[3]);
  assert.deepEqual(rampColour('first-light', 1.25).map(v => +v.toFixed(6)), rampColour('first-light', 0.75).map(v => +v.toFixed(6)), 'past the end it runs back: no jump');
  assert.equal(moodOf('nowhere'), a);
});

test('the map: every level has a spot on the screen, apart from the others; the water is made by what is solved', () => {
  for (const ch of book.chapters) {
    const n = ch.levels.length, spots = mapLayout(ch.map, n);
    assert.equal(spots.length, n);
    for (const [i, p] of spots.entries()) {
      assert.ok(Math.abs(p[0]) <= 3.4 && Math.abs(p[1]) <= 5.6, `${ch.id} ${i}`);
      for (const q of spots.slice(i + 1)) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) >= 2.6, `${ch.id}: two levels too close`);
    }
  }
  assert.notDeepEqual(mapLayout('path', 7), mapLayout('rose', 7));
  const nodes = [{ x: 0, y: -3, state: 'solved' }, { x: 2, y: 0, state: 'open' }, { x: 0, y: 3, state: 'locked' }];
  const sc = mapScene(nodes, 1, { fade: 1 });
  assert.equal(sc.emitters.length, 2, 'locked levels send nothing'); assert.equal(sc.targets.length, 3);
  assert.ok(sc.targets[0].I >= sc.gate[0] && sc.targets[0].fill === 1, 'a solved level is an open bud');
  assert.ok(sc.targets[1].I < sc.gate[0] && sc.targets[1].I > 0.3 && sc.targets[2].I < 0.1);
  assert.ok(mapScene(nodes, 1, { fade: 0 }).emitters.every(e => e.sign === 0), 'a page going out has no water');
  assert.equal(passageScene(3, 0).fold.a, 0); assert.equal(passageScene(3, 9, 8).fold.a, 1); assert.equal(passageScene(3, 9, 8).fold.n, 8);
  assert.equal(attract(1).emitters.length, 3);
});

test('each chapter has its own voicing; a bud sits flat until the light arrives; mirrors answer', () => {
  for (const ch of book.chapters) assert.ok(VOICINGS[ch.id], `${ch.id} has a voicing`);
  const a = voicing('first-light'), b = voicing('looking-glasses');
  assert.notDeepEqual(a.buds, b.buds); assert.notEqual(a.wave, b.wave); assert.notDeepEqual(a.echo, b.echo); assert.notDeepEqual(a.drone, b.drone);
  for (const v of Object.values(VOICINGS)) { assert.equal(new Set(v.buds).size, 8); assert.equal(v.drone.length, 3); assert.ok(v.scale.every((n, i) => i === 0 || pitch(n) > pitch(v.scale[i - 1])), 'the scale climbs'); }
  const R = DEFAULT_RULES, mix = I => mixFor([{ I, want: 'bright', ok: I >= R.bright }], [0], R, 'looking-glasses').buds[0];
  assert.equal(mix(0.05).cents, -FLAT_CENTS + 0); assert.equal(mix(0.72).cents, 0); assert.equal(mix(2.5).cents, 0);
  assert.ok(mix(0.6).cents < 0 && mix(0.6).cents > mix(0.4).cents, 'sliding into tune');
  assert.equal(mix(0.9).note, b.buds[0]);
  assert.equal(mixFor([{ I: 0.9, want: 'still', ok: false }], [0], R, 'looking-glasses').hollows[0].note, b.hollows[0]);
  assert.equal(answerNote('E3', 'looking-glasses'), 'B5'); assert.equal(answerNote('D3', 'first-light'), null);
  const up = solveRoll(3, 'first-light'), glass = solveRoll(3, 'looking-glasses');
  assert.ok(up.every((n, i) => i === 0 || pitch(n) > pitch(up[i - 1])), 'First Light rolls upward');
  assert.deepEqual(glass, [...glass].reverse(), 'Looking Glasses rings a palindrome');
  assert.notEqual(grabNote(0, 'first-light'), grabNote(0, 'looking-glasses'));
  assert.equal(stirGain(0), 0); assert.ok(stirGain(4) > 0.1 && stirGain(4) < stirGain(12)); assert.equal(stirGain(50), 1);
});

test('a slow finger moves the light by less than itself; a quick one, one to one; the knobs are read', () => {
  const T = { dragGain: 1, dragFine: 0.5, dragFineBelow: 120 };
  assert.equal(dragScale(10, T), 0.5); assert.equal(dragScale(600, T), 1);
  assert.ok(dragScale(110, T) > 0.5 && dragScale(110, T) < 1);
  assert.equal(dragScale(10, { ...T, dragFine: 1 }), 1, 'fine control off');
  assert.equal(dragScale(600, { ...T, dragGain: 1.5 }), 1.5);
  assert.ok(dragScale(100, { ...T, dragFineBelow: 30 }) > dragScale(100, T));
});

test('the save remembers which chapters have been walked into', () => {
  assert.deepEqual(cleanSave({ seen: { 'looking-glasses': true, nope: 0 } }).seen, { 'looking-glasses': true });
  assert.deepEqual(cleanSave({}).seen, {});
});

test('the water and the map keep the browser from starting a fling (it swallowed the next tap)', () => {
  const input = readFileSync(new URL('../js/input.js', import.meta.url), 'utf8'), screens = readFileSync(new URL('../js/ui/screens.js', import.meta.url), 'utf8');
  assert.match(input, /canvas\.addEventListener\('touchstart', e => \{ if \(e\.cancelable\) e\.preventDefault\(\); \}, \{ passive: false \}\)/);
  assert.match(screens, /addEventListener\('touchmove', e => \{[^\n]*e\.preventDefault\(\); \}, \{ passive: false \}\)/);
});
