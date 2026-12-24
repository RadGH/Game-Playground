// R2: beats. A light a little out of tune makes the water sweep in time; chapter 3's levels; the tap that tunes; the
// time-aware bot; the chapter's mood, map and voicing; the solve picture's crop and name; the wide map.
//   node --test "prototypes/phaseglass/tests/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emitters, intensityAt, evaluate, shortfall, shortfallOver, beating, pitchSpread, turnOf, canTune, stepCharges, PITCH_K, DEFAULT_RULES } from '../js/rules/field.js';
import { flatten, startState, answerState, levelProblems } from '../js/rules/levels.js';
import { createPlay } from '../js/play.js';
import { solveShare, solveAny, need, randomState, rng } from '../tools/solver.mjs';
import { MOODS } from '../js/render/moods.js';
import { mapLayout, passageScene, MAP_WIDE } from '../js/render/scenes.js';
import { VOICINGS, voicing, solveRoll, droneBeat, tuneNote, pitch } from '../js/audio/score.js';
import { controlsLine } from '../js/input.js';
import { pictureCrop, pictureName, PICTURE } from '../js/ui/picture.js';

const book = JSON.parse(readFileSync(new URL('../data/levels.json', import.meta.url), 'utf8'));
const levels = flatten(book), byId = id => levels.find(l => l.id === id);
const ch3 = levels.filter(l => l.chapter === 'slow-tides');
const R = DEFAULT_RULES, T = 1 / R.beat;
const run = (P, seconds) => { for (let t = 0; t < seconds; t += 1 / 60) P.tick(1 / 60); };
const two = (pitch = 1) => ({ sources: [{ x: -1, y: 0, move: 'fixed' }, { x: 1, y: 0, move: 'free', pitch }], targets: [{ x: 0, y: 3, want: 'bright' }] });

test('two lights of one pitch hold still; a step apart, the water at a spot swells and fades once a beat', () => {
  const same = two(0), st = startState(same);
  assert.equal(beating(same, st), false); assert.equal(pitchSpread(same, st), 0);
  for (const t of [0, 1.7, 6]) assert.ok(Math.abs(evaluate(same, { ...st, t })[0].I - evaluate(same, st)[0].I) < 1e-12, 'in tune: time changes nothing');
  const lv = two(1), s = startState(lv);
  assert.equal(beating(lv, s), true); assert.equal(pitchSpread(lv, s), 1);
  const I = t => evaluate(lv, { ...s, t })[0].I, seen = Array.from({ length: 40 }, (_, k) => I(k / 40 * T));
  assert.ok(Math.max(...seen) > 0.99 && Math.min(...seen) < 0.01, 'through one beat the spot goes from still to full light');
  assert.ok(Math.abs(I(1.3) - I(1.3 + T)) < 1e-9 && Math.abs(I(1.3) - I(1.3 + 3 * T)) < 1e-9, 'and comes round exactly every beat');
  assert.ok(Math.abs(turnOf({ t: T }) - 1) < 1e-12);
  // two steps apart beats twice as fast
  const lv2 = two(2), s2 = startState(lv2), J = t => evaluate(lv2, { ...s2, t })[0].I;
  assert.ok(Math.abs(J(0.9) - J(0.9 + T / 2)) < 1e-9);
  // an odd beat speed changes it: the knob is read
  assert.ok(Math.abs(evaluate(lv, { ...s, t: 2 }, { ...R, beat: 0.25 })[0].I - evaluate(lv, { ...s, t: 5 })[0].I) < 1e-9);
});

test('a step of pitch also draws the ripples closer; mirror images keep their light\'s pitch', () => {
  const e = { x: 0, y: 0, sign: 1, tone: 0, pitch: 1 }, f = { x: 0, y: 0, sign: -1, tone: 0, pitch: 0 };
  // a sharp light against a turned in-tune light at the same spot: still where their ripples line up, i.e. every lam / PITCH_K out
  assert.ok(intensityAt(0, 0, [e, f], 0, 2) < 1e-12);
  assert.ok(intensityAt(2 / PITCH_K / 2, 0, [e, f], 0, 2) > 0.999, 'half that far out they are opposed, so the turned pair is bright');
  const lv = { sources: [{ x: 1, y: 0, move: 'free', pitch: -1 }], mirrors: [{ x1: -2, y1: 8, x2: -2, y2: -8 }] }, ems = emitters(lv, startState(lv));
  assert.deepEqual(ems.map(x => x.pitch), [-1, -1]);
  assert.equal(beating(lv, startState(lv)), false, 'a light and its own image are in tune with each other');
});

test('solved somewhere in the beat: a state counts when every target is content together for long enough', () => {
  const lv = { ...two(1), targets: [{ x: 0, y: 3, want: 'bright' }, { x: 0.3, y: -3.4, want: 'bright' }] }, s = startState(lv);
  const over = shortfallOver(lv, s);
  assert.equal(over.err, 0, 'two buds near the middle line breathe together');
  const at = evaluate(lv, { ...s, t: over.at + 0.5 });
  assert.ok(at.every(r => r.ok), 'at the moment it names they are both open');
  // a bud and a hollow at the same spot can never be content together
  const never = { ...two(1), targets: [{ x: 0, y: 3, want: 'bright' }, { x: 0, y: 3, want: 'still' }] };
  assert.ok(shortfallOver(never, startState(never)).err > 0.3);
  // in still water it is the plain measure
  const still = two(0), ss = startState(still);
  assert.equal(shortfallOver(still, ss).err, shortfall(still, ss));
  // asking for a longer stretch is stricter
  assert.ok(shortfallOver(lv, s, R, { span: 3.4 }).err >= shortfallOver(lv, s, R, { span: 0.3 }).err);
  assert.ok(shortfallOver(lv, s, R, { span: 6 }).err > 0, 'no bud of two detuned lights stays open for six seconds of a ten second beat');
});

test('chapter 3, Slow Tides: seven levels that teach tuning, then timing, then both', () => {
  assert.deepEqual(ch3.map(l => l.id), ['out-of-tune', 'together', 'ebb-and-flow', 'still-point', 'three-tides', 'tide-glass', 'slack-water']);
  assert.equal(book.chapters[2].map, 'tide');
  for (const l of ch3) {
    assert.deepEqual(levelProblems(l), []);
    assert.ok(beating(l, startState(l)), `${l.id}: the water beats when the level opens`);
    assert.ok(l.targets.length >= 2 && l.targets.every(t => Math.abs(t.x) <= 3.7 && Math.abs(t.y) <= 5.5), `${l.id}: targets on the screen`);
    assert.ok(l.hint.length <= 60);
  }
  // 1: only a tap; in tune the water holds still, and neither wrong pitch ever solves it
  const one = byId('out-of-tune');
  assert.ok(one.sources.every(s => s.move === 'fixed') && canTune(one.sources[1]) && one.sources[1].tunes.length === 3);
  assert.equal(beating(one, answerState(one)), false);
  for (const p of one.sources[1].tunes) { const s = startState(one); s.sources[1].pitch = p; assert.equal(need(one, s, R, { span: 0.25 }) === 0, p === 0, `pitch ${p}`); }
  // 2, 3: pure timing — nothing can be tuned, the answer itself beats
  for (const id of ['together', 'ebb-and-flow', 'three-tides', 'tide-glass']) { assert.ok(!byId(id).sources.some(canTune), id); assert.ok(beating(byId(id), answerState(byId(id))), `${id}: its answer is a moment, not a place`); }
  assert.ok(byId('ebb-and-flow').targets.some(t => t.want === 'still'));
  // 4: tune AND place; 6: a mirror (4 sources); 7: a tap, a rail and a free light at once
  assert.equal(beating(byId('still-point'), answerState(byId('still-point'))), false);
  assert.ok(canTune(byId('still-point').sources[1]) && byId('still-point').sources[1].move === 'free');
  assert.equal(emitters(byId('tide-glass'), startState(byId('tide-glass'))).length, 4);
  const fin = byId('slack-water');
  assert.ok(fin.sources.some(canTune) && fin.sources.some(s => s.move === 'rail') && fin.targets.length === 4);
  assert.notEqual(answerState(fin).sources.find((_, i) => canTune(fin.sources[i])).pitch, fin.sources.find(canTune).pitch, 'the finale uses the tap');
});

test('chapter 3 grows harder; every listed answer holds for over a second of the beat and forgives a thumb; the bot finishes each', () => {
  const share = ch3.map(l => solveShare(l, startState(l), { samples: 3000 }));
  assert.ok(share[1] > 0.14 && share[1] === Math.max(...share.slice(1)), `the first timing level is a breather (${share.map(s => s.toFixed(4)).join(' ')})`);
  assert.ok(share[6] === Math.min(...share) && share[6] > 0.0015 && share[6] < 0.012, `the finale is hard but fair (${share[6]})`);
  for (const lv of ch3) {
    const a = answerState(lv);
    assert.equal(need(lv, a, R, { span: 1.3 }), 0, `${lv.id}: the answer holds for 1.3 s`);
    let hit = 0, n = 0;
    lv.sources.forEach((d, i) => {
      if (d.move === 'fixed') return;
      for (let k = 0; k < 12; k++) {
        const st = answerState(lv), ang = k / 12 * Math.PI * 2;
        st.sources[i].x += Math.cos(ang) * 0.15; st.sources[i].y += Math.sin(ang) * 0.15;
        if (d.move === 'rail') { const [x1, y1, x2, y2] = d.rail, dx = x2 - x1, dy = y2 - y1, t = Math.min(1, Math.max(0, ((st.sources[i].x - x1) * dx + (st.sources[i].y - y1) * dy) / (dx * dx + dy * dy))); st.sources[i].x = x1 + t * dx; st.sources[i].y = y1 + t * dy; }
        n++; if (need(lv, st) === 0) hit++;
      }
    });
    if (n) assert.ok(hit / n >= 0.5, `${lv.id}: ${hit} of ${n} small slips still solve it`);
    assert.ok(solveAny(lv, startState(lv), { tries: 8 }).solved, `${lv.id}: the bot`);
  }
  // random states of a level with a tunable light use every pitch
  const rand = rng(5), seen = new Set();
  for (let k = 0; k < 60; k++) seen.add(randomState(byId('still-point'), startState(byId('still-point')), rand).sources[1].pitch);
  assert.deepEqual([...seen].sort(), [-1, 0, 1]);
});

test('play: the clock runs, a tap steps the pitch round its list, and a solve stops the water', () => {
  const seen = [], P = createPlay({ on: w => seen.push(w) });
  P.load(byId('out-of-tune'));
  assert.equal(P.beats, true); assert.equal(P.picked, 1, 'the light that can be tuned is picked'); assert.equal(P.usable(0), false);
  assert.ok(Math.abs(P.beatHz() - 2 * R.beat) < 1e-12);
  run(P, 12); assert.equal(P.solved, false, 'a whole beat out of tune: nothing'); assert.ok(P.state.t > 11.9);
  const h = P.showHint(); assert.equal(h.needsTune, true); assert.equal(h.needsMove, false); assert.equal(h.pitch, 0);
  assert.equal(P.flip(1), true); assert.equal(P.state.sources[1].pitch, 1); assert.ok(P.hint, 'not there yet: the hint stays');
  assert.equal(P.tune(1), true); assert.equal(P.state.sources[1].pitch, 0); assert.equal(P.hint, null); assert.equal(P.beatHz(), 0);
  assert.equal(P.tune(0), false, 'a light that cannot be tuned');
  run(P, 1.2); assert.equal(P.solved, true); assert.deepEqual(seen.filter(x => x === 'tune').length, 2);
  P.tune(1); assert.equal(P.state.sources[1].pitch, 2, 'round again');
  const sc = P.scene();
  assert.equal(sc.beats, true); assert.equal(sc.sources[1].tunes, 3); assert.equal(sc.sources[1].tuneAt, 0); assert.equal(sc.sources[1].pitch, 2); assert.equal(sc.emitters[1].pitch, 2);
  // a timing level: at the answer, waiting solves it within one beat, and then the clock stops (the picture stays)
  const Q = createPlay(); Q.load(byId('ebb-and-flow'));
  const a = answerState(Q.level); Q.level.sources.forEach((d, i) => { if (d.move !== 'fixed') Q.moveTo(i, a.sources[i].x, a.sources[i].y); });
  let t = 0; while (!Q.solved && t < T + 1.5) { Q.tick(1 / 60); t += 1 / 60; }
  assert.equal(Q.solved, true, `solved after ${t.toFixed(1)} s of waiting`);
  assert.ok(Math.abs(Q.scene().turn - Q.state.t * R.beat) < 1e-9);
  run(Q, 1); const t1 = Q.state.t; run(Q, 2);
  assert.equal(Q.state.t, t1, 'the water holds its breath'); assert.equal(Q.beatHz(), 0);
  assert.ok(Q.results.every(r => r.ok), 'and every target is still content in the held picture');
  assert.equal(controlsLine('keys', true), 'Arrows move · Space tunes · Tab picks'); assert.equal(controlsLine('pad', false), 'Stick moves · A turns · LB RB pick');
});

test('level data: tunes are checked', () => {
  const ok = { id: 'x', name: 'X', sources: [{ x: 0, y: -2, move: 'fixed' }, { x: 0, y: 2, move: 'fixed', pitch: 1, tunes: [1, 0] }], targets: [{ x: 2, y: 0, want: 'bright' }], answer: [null, { pitch: 0 }] };
  assert.deepEqual(levelProblems(ok), []);
  assert.ok(levelProblems({ ...ok, sources: [ok.sources[0], { ...ok.sources[1], tunes: [0, -1] }] }).length, 'its starting pitch must be in the list');
  assert.ok(levelProblems({ ...ok, sources: [ok.sources[0], { ...ok.sources[1], flips: true }] }).length, 'a tap does one thing');
  assert.ok(levelProblems({ ...ok, answer: [null, { pitch: 2 }] }).length, 'the answer must be reachable');
  assert.ok(levelProblems({ ...ok, sources: [ok.sources[0], { ...ok.sources[1], pitch: 3, tunes: [3, 0] }] }).length, 'two steps at most');
});

test('chapter 3 is its own place: colours, shot silk, breathing trails, a fold in two, its own map, its own voice', () => {
  const m = MOODS['slow-tides'], a = MOODS['first-light'], b = MOODS['looking-glasses'];
  assert.ok(m && m.silk === 1 && m.breathe === 1 && m.facet === 0 && m.fold === 2 && m.burstN === 5);
  assert.notDeepEqual(m.ramp, a.ramp); assert.notDeepEqual(m.ramp, b.ramp); assert.ok(![a.ui.accent, b.ui.accent].includes(m.ui.accent));
  assert.ok(!a.silk && !b.silk, 'the earlier chapters keep their own water');
  for (const l of book.later || []) assert.ok(MOODS[l.id] && !book.chapters.some(c => c.id === l.id));
  // the passage: lights slide out of tune (no jump), and the water drifts
  const p0 = passageScene(3, 0, 2, { beat: 0.22 }), p1 = passageScene(3, 1.2, 2, { beat: 0.22 }), p2 = passageScene(3, 5, 2, { beat: 0.22 });
  assert.equal(p0.emitters[1].pitch, 0); assert.ok(p1.emitters[1].pitch > 0 && p1.emitters[1].pitch < 1); assert.equal(p2.emitters[1].pitch, 1); assert.equal(p2.emitters[2].pitch, -1);
  assert.ok(Math.abs(p0.emitters[1].phase) === 0 && p2.emitters[1].phase !== 0 && p2.fold.n === 2 && p2.beats);
  assert.equal(passageScene(3, 5, 8).emitters[1].pitch, undefined, 'the other passages are as they were');
  // the voice
  const v = voicing('slow-tides');
  assert.ok(v.beats && v.roll === 'tide' && v.drone[0] !== voicing('first-light').drone[0] && v.drone[0] !== voicing('looking-glasses').drone[0]);
  const roll = solveRoll(3, 'slow-tides');
  assert.ok(pitch(roll[0]) < pitch(roll[1]) && pitch(roll[1]) > pitch(roll[2]) && new Set(roll).size === roll.length, 'the solve comes in like a tide: low, high, low …');
  assert.deepEqual(droneBeat(0), { offset: 0, gain: 0 }); assert.deepEqual(droneBeat(0.2), { offset: 0.2, gain: 1 });
  assert.ok(pitch(tuneNote(1, 'slow-tides')) > pitch(tuneNote(0, 'slow-tides')) && pitch(tuneNote(0, 'slow-tides')) > pitch(tuneNote(-1, 'slow-tides')));
  assert.ok(Object.keys(VOICINGS).length >= 3);
});

test('the map: a crescent for chapter 3 on a phone; on a wide screen every chapter is laid out across it', () => {
  const c = mapLayout('tide', 7);
  for (const [i, p] of c.entries()) { assert.ok(Math.abs(p[0]) <= 3.4 && Math.abs(p[1]) <= 5.6); for (const q of c.slice(i + 1)) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) >= 2.6); }
  assert.ok(c[0][1] < 0 && c[6][1] > 0 && Math.min(...c.map(p => p[0])) === c[3][0], 'it opens to the right, top to bottom');
  for (const ch of book.chapters) {
    const n = ch.levels.length, tall = mapLayout(ch.map, n), wide = mapLayout(ch.map, n, { wide: true });
    assert.equal(wide.length, n); assert.notDeepEqual(wide, tall);
    const xs = wide.map(p => p[0]), ys = wide.map(p => p[1]);
    assert.ok(Math.max(...xs) - Math.min(...xs) >= 12 && Math.max(...xs) - Math.min(...xs) > 3 * (Math.max(...tall.map(p => p[0])) - Math.min(...tall.map(p => p[0]))) / 2, `${ch.id}: much wider than the phone's column`);
    assert.ok(xs.every(x => Math.abs(x) <= MAP_WIDE.w / 2 - 1) && ys.every(y => Math.abs(y) <= MAP_WIDE.h / 2 - 0.6), `${ch.id}: inside the wide box`);
    for (const [i, p] of wide.entries()) for (const q of wide.slice(i + 1)) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) >= 2.2, `${ch.id}: two levels too close`);
  }
});

test('the solve picture: a 4 : 5 crop of the field inside the canvas, and a file named for the level', () => {
  assert.equal(PICTURE.w / PICTURE.h, 0.8);
  for (const [cw, ch, cx, cy, sc] of [[585, 1266, 292, 633, 65], [1170, 2532, 585, 1266, 130], [1280, 800, 640, 400, 47.4], [1920, 1080, 960, 540, 67], [400, 300, 200, 150, 20]]) {
    const c = pictureCrop(cw, ch, cx, cy, sc);
    assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= cw + 1 && c.y + c.h <= ch + 1, `inside ${cw} × ${ch}`);
    assert.ok(Math.abs(c.w / c.h - 0.8) < 0.01, 'four to five');
    assert.ok(Math.abs(c.x + c.w / 2 - cx) <= Math.max(2, Math.abs(cw / 2 - cx) + 2), 'centred on the field');
  }
  assert.equal(pictureCrop(585, 1266, 292, 633, 65).w, 585, 'a phone: the whole width');
  assert.ok(pictureCrop(1280, 800, 640, 400, 47.4).w < 600, 'a desktop: the field\'s column, not the whole wide screen');
  assert.equal(pictureName({ id: 'slack-water' }), 'phaseglass-slack-water.png'); assert.equal(pictureName({ id: 'Odd Name!' }), 'phaseglass-odd-name.png'); assert.equal(pictureName(null), 'phaseglass-water.png');
});

test('no browser popups in the picture code: the share sheet has its own button, and sharing falls back to a download', () => {
  const src = readFileSync(new URL('../js/ui/picture.js', import.meta.url), 'utf8').replace(/\/\/[^\n]*/g, '');
  assert.doesNotMatch(src, /\balert\(|\bconfirm\(|\bprompt\(|window\.open\(/);
  assert.match(src, /navigator\.canShare\?\.\(\{ files: \[file\] \}\)/); assert.match(src, /download="\$\{name\}"/); assert.match(src, /AbortError/);
});

test('atAnswer: true only when every light is placed, turned and tuned as the listed answer has it', () => {
  const P = createPlay(); P.load(byId('still-point'));
  assert.equal(P.atAnswer(), false);
  const a = answerState(P.level).sources[1];
  P.moveTo(1, a.x, a.y); assert.equal(P.atAnswer(), false, 'placed but not tuned');
  while (P.state.sources[1].pitch !== a.pitch) P.flip(1);
  assert.equal(P.atAnswer(), true);
  const src = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  assert.match(src, /play\.beatHz\(\) > 0 && play\.atAnswer\(\)\) screens\.line\('Now wait for the water to come round\.'\)/, 'the page says so once the hinted lights are in place and only waiting is left');
});
