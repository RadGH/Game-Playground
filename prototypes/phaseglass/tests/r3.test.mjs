// Phaseglass R3: colours (two families of light), chapter 4, the ending, touch feedback, Open Water.
//   node --test prototypes/phaseglass/tests/r3.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { emitters, intensityAt, evaluate, beating, pitchSpread, canHue, canTap, families, clampSource, shortfallOver, MAX_EMITTERS, DEFAULT_RULES } from '../js/rules/field.js';
import { startState, answerState, levelProblems, flatten } from '../js/rules/levels.js';
import { createPlay } from '../js/play.js';
import { need, solveShare, solveAny } from '../tools/solver.mjs';
import { MOODS } from '../js/render/moods.js';
import { mapLayout, mapScene, passageScene, endingScene, endingLength, ENDING, strandOf } from '../js/render/scenes.js';
import { VOICINGS, mixFor, hueNote, solveRoll } from '../js/audio/score.js';
import { PATTERNS, hapticKind, createHaptics } from '../js/haptics.js';
import { GLASS, TAPS, cleanFree, freeLevel, blankFree } from '../js/free.js';
import { controlsLine } from '../js/input.js';

const book = JSON.parse(readFileSync(new URL('../data/levels.json', import.meta.url), 'utf8'));
const levels = flatten(book), ch4 = levels.filter(l => l.chapter === 'colours'), byId = id => levels.find(l => l.id === id);
const run = (P, s) => { for (let t = 0; t < s && !P.solved; t += 0.05) P.tick(0.05); };
const duo = { id: 't', name: 't', tones: [{ wavelength: 2.4 }, { wavelength: 2.4 }], sources: [{ x: -1, y: 0, move: 'fixed', tone: 0 }, { x: 1, y: 0, move: 'fixed', tone: 0 }, { x: 0, y: 3, move: 'fixed', tone: 1 }, { x: 0, y: -3, move: 'free', tone: 1 }], targets: [{ x: 0, y: 1, want: 'bright' }] };

test('two colours of light: ripples only meet their own colour', () => {
  const s = startState(duo), ems = emitters(duo, s), rose = intensityAt(0, 1, ems, 0, 2.4);
  const moved = startState(duo); moved.sources[3].x = 2; moved.sources[3].y = 1;
  assert.equal(intensityAt(0, 1, emitters(duo, moved), 0, 2.4), rose, 'moving a blue light changes nothing in the rose water');
  assert.notEqual(intensityAt(0, 1, emitters(duo, moved), 1, 2.4), intensityAt(0, 1, ems, 1, 2.4), '… and everything in the blue');
  assert.equal(families(duo), 2); assert.equal(families(byId('two-stones')), 1);
});

test('a white bud wants both colours at once; a hollow wants every colour still', () => {
  const at = (want, tone) => evaluate({ ...duo, targets: [{ x: 0, y: 1, want, tone }] }, startState(duo))[0].I;
  const a = at('bright', 0), b = at('bright', 1);
  assert.equal(at('bright', 2), Math.min(a, b));
  assert.equal(at('still', 0), Math.max(a, b));
  assert.notEqual(a, b);
});

test('a light of both colours is one light in each family; a tap steps a light through its colours', () => {
  const lv = { ...duo, sources: [{ x: 0, y: 0, move: 'fixed', tone: 2 }, { x: 1, y: 2, move: 'fixed', tone: 0, hues: [0, 1] }] };
  const ems = emitters(lv, startState(lv));
  assert.deepEqual(ems.map(e => e.tone), [0, 1, 0]);
  assert.ok(canHue(lv.sources[1]) && canTap(lv.sources[1]) && !canHue(lv.sources[0]));
  const seen = []; const P = createPlay({ on: (w, i) => seen.push(w) }); P.load({ ...lv, targets: [] });
  assert.equal(P.picked, 1); assert.equal(P.verb, 'colours');
  assert.ok(P.flip(1)); assert.equal(P.state.sources[1].tone, 1); assert.deepEqual(emitters(lv, P.state).map(e => e.tone), [0, 1, 1]);
  P.flip(1); assert.equal(P.state.sources[1].tone, 0); assert.ok(seen.includes('hue'));
  assert.equal(P.scene().duo, 1); assert.deepEqual(P.scene().sources[1].hues, [0, 1]);
  assert.match(controlsLine('keys', P.verb), /Space colours/);
});

test('beats stay inside a colour: lights of different colours never beat against each other', () => {
  const lv = { ...duo, sources: [{ x: -1, y: 0, move: 'fixed', tone: 0 }, { x: 1, y: 0, move: 'fixed', tone: 0 }, { x: 0, y: 3, move: 'fixed', tone: 1, pitch: 1 }, { x: 0, y: -3, move: 'fixed', tone: 1, pitch: 1 }] };
  assert.equal(beating(lv, startState(lv)), false);
  lv.sources[1].pitch = 1;
  assert.equal(beating(lv, startState(lv)), true); assert.equal(pitchSpread(lv, startState(lv)), 1);
  assert.equal(beating(byId('two-tunings'), startState(byId('two-tunings'))), true);
});

test('chapter 4, Colours: seven levels, each with two colours, valid, and harder as it goes', () => {
  assert.deepEqual(ch4.map(l => l.name), ['Two Waters', 'Shared Stone', 'White Bud', 'Short Water', 'Either Or', 'Two Tunings', 'Prism']);
  for (const lv of ch4) { assert.equal(families(lv), 2, lv.id); assert.deepEqual(levelProblems(lv), []); assert.ok(lv.targets.some(t => t.tone), `${lv.id} asks for the second colour`); }
  assert.ok(byId('shared-stone').sources.some(s => s.tone === 2) && byId('white-bud').targets.some(t => t.tone === 2));
  assert.notEqual(byId('short-water').tones[0].wavelength, byId('short-water').tones[1].wavelength);
  const share = ch4.map(l => solveShare(l, startState(l), { samples: 3000 }));
  assert.ok(share[0] > 0.05 && share[0] === Math.max(...share.filter((_, i) => ch4[i].id !== 'either-or')), `the first is the gentlest (${share[0]})`);
  assert.ok(share[6] < 0.012 && share[6] > 0.0005 && share[6] === Math.min(...share), `Prism is the hardest, and fair (${share[6]})`);
  assert.equal(levels.filter(l => ['first-light', 'looking-glasses', 'slow-tides', 'colours'].includes(l.chapter)).length, 29);      // (R4: Drift is built — tests/r4.test.mjs — and nothing is left to come)
});

test('chapter 4 forgives a thumb: half the small slips round every answer still count; nothing solves itself', () => {
  for (const lv of ch4) {
    let hit = 0, n = 0;
    for (const [i, d] of lv.sources.entries()) {
      if (d.move === 'fixed') continue;
      for (let k = 0; k < 12; k++) {
        const st = answerState(lv), a = k / 12 * Math.PI * 2;
        [st.sources[i].x, st.sources[i].y] = clampSource(d, st.sources[i].x + Math.cos(a) * 0.15, st.sources[i].y + Math.sin(a) * 0.15, lv.mirrors);
        n++; if (need(lv, st) === 0) hit++;
      }
    }
    if (n) assert.ok(hit / n >= 0.5, `${lv.id}: ${hit} of ${n} slips still solve it`);
    assert.ok(need(lv, startState(lv), undefined, { span: 0.25 }) > 0.05, `${lv.id} is not close to solved when it opens`);
    assert.ok(solveAny(lv, startState(lv), { tries: 8 }).solved, `${lv.id}: the bot finishes it`);
  }
  const tt = byId('two-tunings');
  assert.equal(shortfallOver(tt, answerState(tt), DEFAULT_RULES, { span: 1.3 }).err, 0, 'Two Tunings: its answer holds 1.3 s of every beat');
  const eo = byId('either-or'), wrong = answerState(eo); wrong.sources[3].tone = 0;
  assert.ok(need(eo, wrong) > 0.1, 'Either Or: the other colour never comes close');
});

test('Either Or is solved by one tap; the hint says so; Prism is solved through its listed answer', () => {
  const P = createPlay(); P.load(byId('either-or'));
  const h = P.showHint(); assert.ok(h.needsHue && !h.needsMove && h.tone === 1);
  P.flip(3); run(P, 2); assert.equal(P.solved, true);
  const Q = createPlay(); Q.load(byId('prism'));
  byId('prism').answer.forEach((a, i) => { if (!a) return; if (a.x != null) Q.moveTo(i, a.x, a.y); while (a.tone != null && Q.state.sources[i].tone !== a.tone) Q.flip(i); });
  run(Q, 2); assert.equal(Q.solved, true);
});

test('chapters 1 to 3 are the levels that are live (not a spot moved)', () => {
  const sum = createHash('sha1').update(JSON.stringify(book.chapters.slice(0, 3).map(ch => ({ ...ch, levels: ch.levels.map(({ hint, ...l }) => l) })))).digest('hex');   // hints may be reworded (12-24); spots may not move
  assert.equal(sum, 'eb6f353e0f890a5ae8e6fc8dde6167cf5f897046');
});

test('the Colours mood, map, passage and voicing', () => {
  const m = MOODS.colours;
  assert.ok(m.duo === 1 && m.rampB.length === 4 && m.ramp.length === 4 && m.trailHue > 0 && m.fold === 3);
  for (const id of ['first-light', 'looking-glasses', 'slow-tides']) assert.ok(!MOODS[id].duo && !MOODS[id].trailHue, `${id} keeps one colour of light`);
  assert.equal(book.chapters[3].map, 'braid');
  const tall = mapLayout('braid', 7), wide = mapLayout('braid', 7, { wide: true });
  assert.equal(tall[3][0], 0); assert.ok(tall[0][0] < 0 && tall[1][0] > 0 && wide[0][0] < wide[6][0]);
  assert.deepEqual(tall.map(p => strandOf(p)), wide.map(p => strandOf(p, true)), 'a level is on the same strand (the same colour) on a phone and on a wide screen');
  assert.deepEqual(tall.map(p => strandOf(p)), [-1, 1, -1, 1, 1, -1, 1]);
  const sc = mapScene(tall.map(([x, y]) => ({ x, y, side: strandOf([x, y]), state: 'solved' })), 1, { duo: true });
  assert.deepEqual(sc.toneN, [4, 3]); assert.equal(sc.duo, 1);
  const ps = passageScene(3, 1, 3, { duo: true });
  assert.deepEqual(ps.emitters.map(e => e.tone), [0, 1, 0, 1]); assert.deepEqual(ps.toneN, [2, 2]);
  const V = VOICINGS.colours, res = [{ I: 1, want: 'bright' }, { I: 1, want: 'bright' }, { I: 1, want: 'bright' }, { I: 0.5, want: 'still' }];
  const mix = mixFor(res, [1, 1, 1, 0], DEFAULT_RULES, 'colours', [0, 1, 2, 0]);
  assert.deepEqual(mix.buds.map(b => b.note), [V.buds[0], V.budsB[0], V.budsW[0]]);
  assert.deepEqual(mix.buds.map(b => b.wave), ['triangle', 'sine', 'sine']);
  assert.equal(mixFor(res, [1, 1, 1, 0], DEFAULT_RULES, 'first-light').buds[1].note, VOICINGS['first-light'].buds[1], 'the other chapters sound as before');
  assert.equal(hueNote(1, 'colours'), V.budsB[0]); assert.equal(hueNote(0, 'colours'), V.buds[0]);
  assert.ok(solveRoll(3, 'colours').length > 4);
});

test('the ending plays the journey out: a part per chapter, then every chapter in one ring', () => {
  // (the four chapters R3 had, with one still to come; the whole game of five is in tests/r4.test.mjs)
  const chs = book.chapters.slice(0, 4).map((c, i) => ({ id: c.id, map: c.map, solved: c.levels.map((_, k) => !(i === 1 && k === 2)), fold: MOODS[c.id].fold, beat: MOODS[c.id].silk ? 0.16 : 0, duo: !!MOODS[c.id].duo }));
  let last = 0;
  for (let age = 0; age <= endingLength(chs.length) + 1; age += 0.25) {
    const r = endingScene(age, chs, 1);
    assert.ok(r.opened >= last, 'buds only ever open'); last = r.opened;
    assert.ok(r.scene.emitters.length <= MAX_EMITTERS && r.scene.targets.length <= 8);
    assert.ok(r.scene.emitters.every(e => Number.isFinite(e.x) && Number.isFinite(e.sign)));
    if (age < chs.length * ENDING.part) { assert.equal(r.mood, chs[r.part].id); assert.equal(r.part, Math.floor(age / ENDING.part)); assert.equal(r.scene.solved, -1); }
    else assert.equal(r.mood, 'ending');
  }
  assert.equal(endingScene(-0.02, chs, 1).part, 0, 'a clock a hair early is still the first part');
  const mid = endingScene(ENDING.part + 4.9, chs, 1);
  assert.equal(mid.scene.targets[2].fill, 0, 'a level never solved stays shut'); assert.equal(mid.scene.targets[1].fill, 1);
  assert.equal(mid.scene.emitters.length, 6);
  assert.ok(endingScene(3 * ENDING.part + 3, chs, 1).scene.duo === 1 && endingScene(2 * ENDING.part + 3, chs, 1).scene.beats);
  const ring = endingScene(chs.length * ENDING.part + 8, chs, 1).scene;
  assert.equal(ring.targets.length, 5); assert.equal(ring.burstN, 5); assert.ok(ring.solved > 0);
  assert.deepEqual(ring.targets.map(t => t.fill), [1, 0, 1, 1, 0], 'a ring of five: open for each chapter finished, shut for the unfinished one and the one still to come');
  assert.equal(endingScene(endingLength(chs.length) + 0.1, chs, 1).done, true);
  assert.equal(last, 28 + 3);
  assert.ok(ENDING.card < ENDING.ring);
});

test('touch feedback: Android vibrates, an iPhone ticks where it can, anything else stays quiet', () => {
  assert.equal(hapticKind({ vibrate: true, ios: false }), 'vibrate');
  assert.equal(hapticKind({ vibrate: false, ios: true, switchInput: true }), 'tick');
  assert.equal(hapticKind({ vibrate: false, ios: true, switchInput: false }), 'none');
  assert.equal(hapticKind({ vibrate: false, ios: false, switchInput: true }), 'none');
  for (const [name, p] of Object.entries(PATTERNS)) { assert.ok(p.ticks >= 1 && p.ticks <= 3, name); assert.ok([].concat(p.ms).every(v => v > 0 && v <= 80), `${name}: short`); assert.ok([].concat(p.ms).reduce((a, b) => a + b, 0) <= 200, `${name}: under a fifth of a second`); }
  const H = createHaptics();                                          // (node: no vibrate, not an iPhone)
  assert.equal(H.kind, 'none'); assert.equal(H.pulse('tap'), false);
  const calls = []; Object.defineProperty(globalThis, 'navigator', { value: { vibrate: ms => calls.push(ms), userAgent: 'Android' }, configurable: true });
  let on = true; const A = createHaptics({ enabled: () => on });
  assert.equal(A.kind, 'vibrate'); assert.equal(A.pulse('solved'), true); assert.deepEqual(calls, [PATTERNS.solved.ms]);
  on = false; assert.equal(A.pulse('tap'), false); assert.equal(calls.length, 1, 'the setting turns it off');
  assert.equal(A.pulse('nothing'), false);
});

test('Open Water: any setup is a field with nothing to solve, and never more lights than the picture can sum', () => {
  const moods = ['first-light', 'looking-glasses', 'slow-tides', 'colours'], two = ['colours'];
  assert.deepEqual(cleanFree(null).lights.length, blankFree().n);
  for (const glass of Object.keys(GLASS)) for (const mood of moods) for (const tap of Object.keys(TAPS)) {
    const F = cleanFree({ glass, mood, tap, n: 99 }, moods, two), lv = freeLevel(F, { duo: two.includes(mood) });
    assert.equal(F.n, GLASS[glass].lights); assert.equal(lv.sources.length, F.n); assert.equal(lv.targets.length, 0);
    assert.ok(emitters(lv, startState(lv), 99).length <= MAX_EMITTERS, `${glass} in ${mood}: ${emitters(lv, startState(lv), 99).length} lights and images`);
    assert.ok(lv.sources.every(s => s.move === 'free' && canTap(s)));
    assert.equal(F.tap === 'colour', tap === 'colour' && mood === 'colours', 'colour taps only in water of two colours');
    assert.equal(families(lv), mood === 'colours' ? 2 : 1);
    for (const m of lv.mirrors || []) for (const s of lv.sources) assert.ok((m.x2 - m.x1) * (s.y - m.y1) - (m.y2 - m.y1) * (s.x - m.x1) > 0, `${glass}: a light starts in front of the glass`);
  }
  const P = createPlay(); P.load(freeLevel(cleanFree({ n: 3, tap: 'tune' }), {}));
  P.flip(0); assert.equal(P.state.sources[0].pitch, 1); assert.ok(P.beatHz() > 0);
  run(P, 3); assert.equal(P.solved, false, 'nothing to solve');
  assert.deepEqual(P.scene().solveAt, [0, 0]);
  assert.equal(cleanFree({ mood: 'colours', tap: 'colour' }, ['first-light']).mood, 'first-light', 'a mood not yet reached falls back');
  const kept = cleanFree({ n: 2, lights: [{ x: 1.5, y: -2, flip: true, pitch: -1, tone: 1 }] }, moods, two);
  assert.deepEqual(kept.lights[0], { x: 1.5, y: -2, flip: true, pitch: -1, tone: 0 }); assert.equal(kept.lights.length, 2);
  const again = freeLevel(kept, {}); const Q = createPlay(); Q.load(again);
  assert.equal(Q.state.sources[0].flip, true); assert.equal(Q.state.sources[0].pitch, -1);
});
