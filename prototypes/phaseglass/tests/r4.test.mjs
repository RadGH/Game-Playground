// Phaseglass R4: drift (pieces that move by themselves), chapter 5, a fairer Prism, the whole game's ending, the trail
// lines that a comment had swallowed, Drift's water in Open Water.
//   node --test prototypes/phaseglass/tests/r4.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { emitters, intensityAt, evaluate, wavelengths, driftAt, driftReach, posAt, drifting, timed, periodOf, shortfallOver, shortfall, clampSource, mirrorDist, families, FIELD, MAX_EMITTERS, MIRROR_GAP, TAU } from '../js/rules/field.js';
import { startState, answerState, levelProblems, flatten } from '../js/rules/levels.js';
import { createPlay, kaleidoscope } from '../js/play.js';
import { need, solve, solveShare } from '../tools/solver.mjs';
import { MOODS, moodOf } from '../js/render/moods.js';
import { mapLayout, mapScene, passageScene, endingScene, endingLength, ENDING, MAP_WIDE } from '../js/render/scenes.js';
import { VOICINGS, cycleNote, solveRoll, mixFor, pitch } from '../js/audio/score.js';
import { GLASS, cleanFree, freeLevel, freeDrift } from '../js/free.js';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const book = JSON.parse(read('../data/levels.json'));
const levels = flatten(book), ch5 = levels.filter(l => l.chapter === 'drift'), byId = id => levels.find(l => l.id === id);
const run = (P, s, dt = 1 / 60) => { for (let t = 0; t < s && !P.solved; t += dt) P.tick(dt); return P.solved; };
/** 12 runs of the bot from the start, each a different seed (tools/bot-steps.mjs uses the same ones). */
const bot = (lv, maxSteps = 6000) => { const st = []; for (let k = 0; k < 12; k++) { const r = solve(lv, startState(lv), { seed: 1 + k * 7919, maxSteps }); st.push(r.solved ? r.steps : Infinity); } return st.sort((a, b) => a - b); };
const base = (extra = {}) => ({ id: 't', name: 't', wavelength: 2.6, sources: [{ x: 0, y: -2, move: 'fixed' }, { x: 0, y: 2, move: 'free' }], targets: [{ x: 1.5, y: 0, want: 'bright' }], answer: [], ...extra });

test('drift: a circle comes round once a period, a swing goes to and fro and is slow at its ends', () => {
  const o = { kind: 'orbit', r: 1.1, period: 12 };
  const at = (p, x, y, why) => assert.ok(Math.abs(p[0] - x) < 1e-9 && Math.abs(p[1] - y) < 1e-9, why || `${p} is not (${x}, ${y})`);
  at(driftAt(o, 0), 1.1, 0); at(driftAt(o, 3), 0, 1.1);
  at(driftAt(o, 12), 1.1, 0, 'back where it began');
  at(driftAt({ ...o, dir: -1 }, 3), 0, -1.1, 'the other way round');
  for (let t = 0; t < 12; t += 0.7) assert.ok(Math.abs(Math.hypot(...driftAt(o, t)) - 1.1) < 1e-9);
  const s = { kind: 'sway', dx: 1.7, dy: 0, period: 10 };
  assert.deepEqual(driftAt(s, 0), [0, 0]);
  assert.ok(Math.abs(driftAt(s, 2.5)[0] - 1.7) < 1e-9 && Math.abs(driftAt(s, 7.5)[0] + 1.7) < 1e-9);
  assert.ok(Math.abs(driftAt(s, 2.5)[0] - driftAt(s, 2.4)[0]) < Math.abs(driftAt(s, 0.1)[0] - driftAt(s, 0)[0]) / 10, 'slow at the end of the swing');
  at(driftAt({ ...o, phase: 0.25 }, 0), 0, 1.1, 'a phase starts it part of the way round');
  at(driftAt({ ...o, period: 6 }, 3), -1.1, 0, 'a shorter period goes round faster');
  assert.equal(driftReach(o), 1.1); assert.equal(driftReach(s), 1.7); assert.equal(driftReach(null), 0);
  assert.deepEqual(driftAt(null, 5), [0, 0]);
});

test('drift: a light is measured where it IS, not where it is listed; the picture gets the same spot', () => {
  const lv = base({ sources: [{ x: 0, y: -2, move: 'fixed', drift: { kind: 'orbit', r: 1, period: 12 } }, { x: 0, y: 2, move: 'free' }] });
  const s = startState(lv);
  assert.deepEqual(emitters(lv, { ...s, t: 3 })[0].x.toFixed(6), '0.000000'); assert.equal(+emitters(lv, { ...s, t: 3 })[0].y.toFixed(6), -1);
  const a = evaluate(lv, { ...s, t: 0 })[0].I, b = evaluate(lv, { ...s, t: 3 })[0].I, c = evaluate(lv, { ...s, t: 12 })[0].I;
  assert.notEqual(a.toFixed(4), b.toFixed(4), 'the water at a bud changes as the light circles');
  assert.ok(Math.abs(a - c) < 1e-9, '… and is the same again a period later');
  assert.equal(drifting(lv), true); assert.equal(timed(lv, s), true); assert.equal(periodOf(lv, s), 12);
  assert.equal(drifting(byId('two-stones')), false); assert.equal(periodOf(byId('two-stones'), startState(byId('two-stones'))), 0);
  const P = createPlay(); P.load(lv); P.tick(3);
  const sc = P.scene();
  assert.ok(Math.abs(sc.sources[0].x - 0) < 1e-6 && Math.abs(sc.sources[0].y + 1) < 1e-6, 'drawn where it is');
  assert.deepEqual([sc.emitters[0].x, sc.emitters[0].y], [sc.sources[0].x, sc.sources[0].y], 'drawn = measured (lessons rule 22)');
  assert.deepEqual(sc.paths, [{ kind: 1, x: 0, y: -2, a: 1, b: 0, held: false }], 'its path is drawn round the spot it is listed at');
  assert.ok(Math.abs(sc.cycle - 0.25) < 1e-9); assert.ok(Math.abs(P.cycle01() - 0.25) < 1e-9);
});

test('drift: a target may drift too, and is measured (and drawn) where it has got to', () => {
  const lv = base({ targets: [{ x: 1.5, y: 0, want: 'bright', drift: { kind: 'sway', dx: 0, dy: 1, period: 8 } }] });
  const s = startState(lv), ems = emitters(lv, s), lam = wavelengths(lv);
  assert.ok(Math.abs(evaluate(lv, { ...s, t: 2 })[0].I - intensityAt(1.5, 1, ems, 0, lam[0])) < 1e-9, 'at the end of its swing it reads the water there');
  assert.ok(Math.abs(evaluate(lv, { ...s, t: 0 })[0].I - intensityAt(1.5, 0, ems, 0, lam[0])) < 1e-9);
  assert.deepEqual(posAt(lv.targets[0], lv.targets[0], 2).map(v => +v.toFixed(6)), [1.5, 1]);
  const P = createPlay(); P.load(lv); P.tick(2);
  assert.ok(Math.abs(P.scene().targets[0].y - 1) < 1e-6);
  assert.equal(P.scene().paths[0].kind, 2);
  assert.equal(periodOf(lv, s), 8);
});

test('breath: every ripple spacing swells and shrinks, and comes back', () => {
  const lv = base({ breath: { amp: 0.1, period: 12 }, targets: [{ x: 1.5, y: 1.2, want: 'bright' }] });
  assert.equal(wavelengths(lv, undefined, 0)[0], 2.6);
  assert.ok(Math.abs(wavelengths(lv, undefined, 3)[0] - 2.86) < 1e-9 && Math.abs(wavelengths(lv, undefined, 9)[0] - 2.34) < 1e-9);
  assert.ok(Math.abs(wavelengths(lv, undefined, 12)[0] - 2.6) < 1e-9);
  const duo = base({ tones: [{ wavelength: 2.6 }, { wavelength: 2 }], breath: { amp: 0.1, period: 12 } });
  assert.ok(Math.abs(wavelengths(duo, undefined, 3)[1] - 2.2) < 1e-9, 'both colours breathe');
  assert.equal(periodOf(lv, startState(lv)), 12);
  const s = startState(lv);
  assert.notEqual(evaluate(lv, { ...s, t: 0 })[0].I.toFixed(4), evaluate(lv, { ...s, t: 3 })[0].I.toFixed(4));
  const P = createPlay(); P.load(lv); P.tick(3);
  assert.ok(Math.abs(P.scene().k[0] - TAU / 2.86) < 1e-9, 'the picture draws the spacing the rules measure with');
});

test('the period of a level: the smallest time after which everything is back (drifts, the breath, a beat)', () => {
  const lv = base({ sources: [{ x: 0, y: -2, move: 'fixed', drift: { kind: 'orbit', r: 1, period: 6 } }, { x: 0, y: 2, move: 'free', pitch: 1 }], targets: [{ x: 1.5, y: 0, want: 'bright', drift: { kind: 'orbit', r: 0.5, period: 4 } }] });
  assert.equal(periodOf(lv, startState(lv)), 60, '6 s, 4 s and a 10 s beat');
  for (const l of levels) { const T = periodOf(l, answerState(l)); assert.ok(T === 0 || (T >= 4 && T <= 20), `${l.id}: nobody waits longer than 20 s (${T})`); }
  for (const l of ch5) assert.ok(periodOf(l, answerState(l)) > 0 && periodOf(l, startState(l)) <= 12, `${l.id}: comes round within 12 s`);
});

test('solved somewhere in the period: the same answer by brute force', () => {
  for (const lv of ch5) {
    const a = answerState(lv), T = periodOf(lv, a), over = shortfallOver(lv, a);
    assert.equal(over.err, 0, `${lv.id}: the listed answer comes round`);
    // by brute force, every 0.05 s: there is a full second in which nothing is short
    let streak = 0, best = 0;
    for (let t = 0; t < T * 2; t += 0.05) { if (shortfall(lv, { ...a, t }) === 0) { streak += 0.05; best = Math.max(best, streak); } else streak = 0; }
    assert.ok(best >= 1.0, `${lv.id}: content together for ${best.toFixed(2)} s`);
    assert.ok(shortfallOver(lv, startState(lv), undefined, { span: 0.25 }).err > 0, `${lv.id}: the start never comes round by itself`);
  }
});

test('a light that drifts keeps its whole path on the field and in front of the glass', () => {
  const def = { move: 'free', drift: { kind: 'orbit', r: 0.9, period: 12 } };
  assert.deepEqual(clampSource(def, 99, 99), [FIELD.maxX - 0.9, FIELD.maxY - 0.9]);
  assert.deepEqual(clampSource(def, -99, -99), [FIELD.minX + 0.9, FIELD.minY + 0.9]);
  const car = byId('carousel'), d = car.sources[0];
  for (const [x, y] of [[-9, 0], [9, 3], [0, -9], [2.5, -1], [-3, 6]]) {
    const [cx, cy] = clampSource(d, x, y, car.mirrors);
    for (let t = 0; t < d.drift.period; t += 0.5) { const [px, py] = posAt(d, { x: cx, y: cy }, t); for (const m of car.mirrors) assert.ok(mirrorDist(px, py, m) >= MIRROR_GAP - 1e-6, `(${x}, ${y}) at ${t} s`); assert.ok(Math.abs(px) <= FIELD.maxX + 1e-9 && Math.abs(py) <= FIELD.maxY + 1e-9); }
  }
  // (nothing changed for a light that does not drift)
  assert.deepEqual(clampSource({ move: 'free' }, 99, -99), [FIELD.maxX, FIELD.minY]);
});

test('level data checks: a drift needs a kind, whole seconds and a path on the field; a rail light does not drift', () => {
  const ok = base({ sources: [{ x: 0, y: -2, move: 'fixed', drift: { kind: 'orbit', r: 1, period: 12 } }, { x: 0, y: 2, move: 'free' }] });
  assert.deepEqual(levelProblems(ok), []);
  const bad = d => levelProblems(base({ sources: [{ x: 0, y: -2, move: 'fixed', ...d }, { x: 0, y: 2, move: 'free' }] })).length;
  assert.ok(bad({ drift: { kind: 'zigzag', r: 1, period: 12 } }) > 0);
  assert.ok(bad({ drift: { kind: 'orbit', r: 1, period: 7.5 } }) > 0);
  assert.ok(bad({ drift: { kind: 'orbit', r: 9, period: 12 } }) > 0);
  assert.ok(bad({ x: 3.5, drift: { kind: 'orbit', r: 1, period: 12 } }) > 0, 'its path leaves the field');
  assert.ok(bad({ move: 'rail', rail: [-1, -2, 1, -2], drift: { kind: 'orbit', r: 1, period: 12 } }) > 0);
  assert.ok(levelProblems(base({ breath: { amp: 0.5, period: 12 } })).length > 0);
  assert.ok(levelProblems(base({ targets: [{ x: 3.8, y: 0, want: 'bright', drift: { kind: 'orbit', r: 1, period: 12 } }] })).length > 0);
  const five = base({ sources: [0, 1, 2].map(i => ({ x: -2 + i * 2, y: -3, move: 'fixed', drift: { kind: 'orbit', r: 0.5, period: 12 } })), targets: [0, 1].map(i => ({ x: -1 + i * 2, y: 3, want: 'bright', drift: { kind: 'orbit', r: 0.5, period: 12 } })) });
  assert.ok(levelProblems(five).some(p => /4 pieces/.test(p)), 'the picture draws four paths');
});

test('chapter 5, Drift: seven levels, each with something that moves by itself, valid, and harder as it goes', () => {
  assert.equal(book.chapters.length, 5); assert.equal(book.chapters[4].id, 'drift'); assert.equal(book.chapters[4].map, 'spiral');
  assert.deepEqual(ch5.map(l => l.name), ['Orbit', 'Pendulum', 'Driftwood', 'Wanderer', 'Swell', 'Carousel', 'Last Chord']);
  for (const lv of ch5) { assert.deepEqual(levelProblems(lv), [], lv.id); assert.equal(drifting(lv), true, `${lv.id}: something moves by itself`); assert.ok(emitters(lv, startState(lv), 99).length <= MAX_EMITTERS); }
  assert.equal(byId('orbit').sources.find(s => s.drift).drift.kind, 'orbit'); assert.equal(byId('orbit').sources.find(s => s.drift).move, 'fixed');
  assert.equal(byId('pendulum').sources.find(s => s.drift).drift.kind, 'sway');
  assert.ok(byId('driftwood').targets.filter(t => t.drift).length === 2 && !byId('driftwood').sources.some(s => s.drift), 'Driftwood: the buds drift, the lights hold still');
  assert.ok(byId('wanderer').sources.some(s => s.drift && s.move === 'free'), 'Wanderer: a circling light whose circle is the player\'s to move');
  assert.ok(byId('swell').breath && !byId('swell').sources.some(s => s.drift), 'Swell: only the ripple spacing moves');
  assert.ok(kaleidoscope(byId('carousel')) && byId('carousel').sources[0].drift, 'Carousel: a circling light in a kaleidoscope');
  assert.equal(emitters(byId('carousel'), startState(byId('carousel'))).length, 6, '… a ring of six that all circle');
  const share = ch5.map(l => solveShare(l, startState(l), { samples: 1500 }));
  assert.ok(share[0] > 0.15 && share[0] === Math.max(...share), `the first is the gentlest (${share[0]})`);
  assert.ok(share[6] < 0.012 && share[6] > 0.001 && share[6] === Math.min(...share), `Last Chord is the hardest, and fair (${share[6]})`);
  assert.deepEqual(book.later, [], 'nothing is still to come');
  assert.equal(levels.length, 36);
});

test('Last Chord brings the journey together: a mirror, two colours, a light out of tune, a light to turn, a light that circles', () => {
  const lv = byId('last-chord');
  assert.equal(lv.no, lv.of); assert.equal(levels[levels.length - 1].id, 'last-chord');
  assert.equal((lv.mirrors || []).length, 1, 'Looking Glasses');
  assert.equal(families(lv), 2, 'Colours'); assert.ok(lv.targets.some(t => t.tone === 2) && lv.sources.some(s => s.tone === 2));
  assert.ok(lv.sources.some(s => s.pitch), 'Slow Tides');
  assert.ok(lv.sources.some(s => s.flips) && lv.sources.some(s => s.move === 'rail'), 'First Light');
  assert.ok(lv.sources.some(s => s.drift && s.move === 'free'), 'Drift');
  assert.notEqual(answerState(lv).sources.find((_, i) => lv.sources[i].flips).flip, startState(lv).sources.find((_, i) => lv.sources[i].flips).flip, 'the listed answer uses the turn');
  assert.equal(lv.mood, 'last-chord');
  const m = moodOf('last-chord');
  assert.ok(m.duo && m.rampB && m.flow && m.silk && m.swirl > 1, 'its water wears every chapter');
  assert.equal(periodOf(lv, answerState(lv)), 10, 'the beat and the circle come round together');
});

test('chapter 5 in real play: the listed answer solves it within one period; idling two minutes does not; the hint says what to drag', () => {
  for (const lv of ch5) {
    const P = createPlay(); P.load(lv);
    assert.equal(run(P, 120, 1 / 30), false, `${lv.id}: left alone, it never solves itself`);
    P.load(lv);
    const a = answerState(lv);
    lv.sources.forEach((d, i) => { if (d.move !== 'fixed') P.moveTo(i, a.sources[i].x, a.sources[i].y); if (d.flips && P.state.sources[i].flip !== a.sources[i].flip) P.flip(i); });
    assert.equal(P.waits(), true, `${lv.id}: all that is left is to wait`); assert.equal(P.atAnswer(), true);
    assert.equal(run(P, periodOf(lv, a) + 2), true, `${lv.id}: the answer comes round within one period`);
    assert.equal(P.waits(), false);
    const t = P.state.t; for (let k = 0; k < 120; k++) P.tick(1 / 60);
    assert.ok(P.state.t - t < 0.3, `${lv.id}: once solved the water holds its breath (nothing drifts on)`);
  }
  const P = createPlay(); P.load(byId('wanderer'));
  const h = P.showHint();
  assert.equal(h.drifts, true); assert.equal(h.needsMove, true);
  assert.match(read('../js/main.js'), /h\.drifts && h\.needsMove[^\n]*'Bring the middle of its path to the gold ring\.'/);
  P.load(byId('orbit')); assert.equal(P.showHint().drifts, false, 'Orbit: the light to move is the still one');
});

test('chapter 5 forgives a thumb: half the small slips round every answer still count', () => {
  for (const lv of ch5) {
    let hit = 0, n = 0;
    for (const [i, d] of lv.sources.entries()) {
      if (d.move === 'fixed') continue;
      for (let k = 0; k < 12; k++) {
        const st = answerState(lv), a = k / 12 * TAU;
        [st.sources[i].x, st.sources[i].y] = clampSource(d, st.sources[i].x + Math.cos(a) * 0.15, st.sources[i].y + Math.sin(a) * 0.15, lv.mirrors);
        n++; if (need(lv, st) === 0) hit++;
      }
    }
    assert.ok(n > 0 && hit / n >= 0.5, `${lv.id}: ${hit} of ${n} slips still solve it`);
  }
});

test('fair to the bot: Prism, White Bud and all of chapter 5 finish from every one of 12 seeds, the middle run short', () => {
  const limit = { prism: 300, 'white-bud': 150, orbit: 60, pendulum: 120, driftwood: 120, wanderer: 150, swell: 200, carousel: 250, 'last-chord': 400 };
  for (const [id, mid] of Object.entries(limit)) {
    const st = bot(byId(id), mid * 5 + 1);
    assert.ok(st[11] <= mid * 5, `${id}: every run finishes (slowest ${st[11]})`);
    assert.ok(st[6] <= mid, `${id}: the middle run takes ${st[6]} small moves (at most ${mid})`);
  }
  // (R3's Prism: the middle run never finished — 6 of 12 — and the one seed that was reported took about 4,500)
  const share = solveShare(byId('prism'), startState(byId('prism')), { samples: 6000 }), ch4 = levels.filter(l => l.chapter === 'colours');
  assert.ok(share > 0.004 && share < 0.012, `Prism is still a finale (${share})`);
  assert.equal(share, Math.min(...ch4.map(l => solveShare(l, startState(l), { samples: 6000 }))), '… the hardest of its chapter');
  for (const id of ['mirrors', 'tones']) assert.ok(byId('prism')[id], `Prism keeps its ${id}`);
  assert.ok(byId('prism').sources.some(s => s.hues && s.move === 'rail') && byId('prism').sources.some(s => s.tone === 2) && byId('prism').targets.some(t => t.tone === 2) && byId('prism').targets.some(t => t.want === 'still'), 'Prism keeps every idea it had');
});

test('nothing else moved: chapters 1-3 and the other five levels of chapter 4 are R3\'s, byte for byte', () => {
  assert.equal(createHash('sha1').update(JSON.stringify(book.chapters.slice(0, 3).map(ch => ({ ...ch, levels: ch.levels.map(({ hint, ...l }) => l) })))).digest('hex'), 'eb6f353e0f890a5ae8e6fc8dde6167cf5f897046');
  const keep = book.chapters[3].levels.filter(l => !['prism', 'white-bud'].includes(l.id));
  assert.deepEqual(keep.map(l => l.id), ['two-waters', 'shared-stone', 'short-water', 'either-or', 'two-tunings']);
  assert.equal(createHash('sha256').update(JSON.stringify(keep)).digest('hex').slice(0, 16), 'fb9edddbc77e3ae8');
});

test('the trail lines a comment had swallowed since R2 are code again (turn, mix, hue, colour spin)', () => {
  const src = read('../js/render/view.js');
  for (const u of ['uDecay', 'uZoom', 'uRot', 'uMix', 'uHue', 'uSpin']) assert.match(src, new RegExp(`^\\s*tu\\.${u}\\.value = `, 'm'), `${u} is set on a line of its own`);
  for (const line of src.split('\n')) { const c = line.indexOf('//'); if (c >= 0) assert.doesNotMatch(line.slice(c), /\b(tu|U|lensU)\.u[A-Z]\w*\.value\s*=[^=]/, `an assignment sits behind a comment: ${line.trim().slice(0, 80)}`); }
  for (const f of ['../js/main.js', '../js/play.js', '../js/render/scenes.js', '../js/ui/screens.js', '../js/audio/engine.js', '../js/input.js', '../js/free.js'])
    for (const line of read(f).split('\n')) { const c = line.search(/(^|[^:'"`/])\/\/ /); if (c >= 0) assert.doesNotMatch(line.slice(c), /;\s+(tu|U|app|P|S|A|V)\.[\w.]+\s*=[^=][^;]*;/, `${f}: code behind a comment: ${line.trim().slice(0, 90)}`); }
});

test('Drift has its own place: a mood, a map, a passage, a voicing; every level\'s look and every chapter\'s exists', () => {
  const m = MOODS.drift;
  assert.ok(m.flow === 1 && m.swirl > 1 && m.spin && m.breathe > 0, 'a turning spiral of colour, trails that swirl and breathe');
  const others = ['first-light', 'looking-glasses', 'slow-tides', 'colours'].map(id => MOODS[id]);
  for (const o of others) { assert.ok(!o.flow, 'only Drift flows'); assert.notDeepEqual(o.ramp, m.ramp); assert.notEqual(o.fold, m.fold); assert.notEqual(o.burstN || o.fold, m.burstN); }
  for (const c of book.chapters) { assert.ok(MOODS[c.id], `${c.id} has a mood`); assert.ok(VOICINGS[c.id], `${c.id} has a voicing`); assert.equal(mapLayout(c.map, c.levels.length).length, c.levels.length); }
  for (const l of levels) if (l.mood) assert.ok(MOODS[l.mood], `${l.id}: its look "${l.mood}" exists`);
  const sh = read('../js/render/shaders.js'), vw = read('../js/render/view.js');
  for (const u of ['uPath', 'uPathB', 'uPathCount', 'uFlow', 'uFoldRot']) { assert.match(sh, new RegExp(`uniform [\\w ]+ ${u}\\b`), `${u} in the shader`); assert.match(vw, new RegExp(`${u}: \\{ value`), `${u} set by the picture`); }
  assert.match(sh, /uniform vec4 uPath\[4\]/);
});

test('the spiral map: every level apart from the others on a phone and on a wide screen; its water circles, its buds stand still', () => {
  for (const wide of [false, true]) {
    const p = mapLayout('spiral', 7, { wide });
    assert.deepEqual(p[6], [0, 0], 'the last level in the middle');
    for (const [i, a] of p.entries()) {
      assert.ok(wide ? Math.abs(a[0]) <= MAP_WIDE.w / 2 - 1 && Math.abs(a[1]) <= MAP_WIDE.h / 2 - 0.4 : Math.abs(a[0]) <= 3.4 && Math.abs(a[1]) <= 5.6, `${wide} ${i}`);
      for (const b of p.slice(i + 1)) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) >= 2.5, 'two levels too close');
    }
    const r = p.slice(0, 6).map(a => Math.hypot(a[0] / (wide ? 7.3 : 3.25), a[1] / (wide ? 3.1 : 5.4)));
    for (let i = 1; i < 6; i++) assert.ok(r[i] < r[i - 1], 'it winds inward');
  }
  const nodes = mapLayout('spiral', 7).map(([x, y], i) => ({ x, y, side: 1, state: i < 3 ? 'solved' : i < 5 ? 'open' : 'locked' }));
  const a = mapScene(nodes, 1, { spin: 1 }), b = mapScene(nodes, 4, { spin: 1 }), still = mapScene(nodes, 4);
  assert.equal(a.emitters.length, 5);
  assert.notDeepEqual(a.emitters.map(e => [e.x, e.y]), b.emitters.map(e => [e.x, e.y]), 'the lights circle');
  assert.deepEqual(a.targets.map(t => [t.x, t.y]), b.targets.map(t => [t.x, t.y]), 'the buds (and the buttons on them) do not move');
  for (const [i, e] of b.emitters.entries()) assert.ok(Math.abs(Math.hypot(e.x - nodes[i].x, e.y - nodes[i].y) - 0.34) < 1e-9);
  assert.deepEqual(still.emitters.map(e => [e.x, e.y]), nodes.slice(0, 5).map(n => [n.x, n.y]), 'other chapters\' maps stand as before');
});

test('the passage into Drift: the fold wheels, easing in, never faster than a turn in twelve seconds', () => {
  let last = 0;
  for (let age = 0; age <= 12; age += 0.1) {
    const s = passageScene(40 + age, age, 4, { spin: 1 });
    assert.ok(s.fold.rot >= last - 1e-9, 'it only turns one way');
    assert.ok(s.fold.rot - last <= 0.1 * TAU / 12 + 1e-6, `never faster than a turn in 12 s (at ${age.toFixed(1)} s)`);
    last = s.fold.rot;
    assert.ok(s.emitters.every(e => Number.isFinite(e.x) && Number.isFinite(e.y)));
  }
  assert.equal(passageScene(40, 0, 4, { spin: 1 }).fold.rot, 0);
  assert.ok(last > 3, 'it has come most of a turn round after 12 s');
  assert.equal(passageScene(40, 3, 6).fold.rot, 0, 'the other passages do not turn');
  assert.match(read('../js/main.js'), /spin: pm\.spin && !app\.save\.settings\.motion \? 1 : 0/, 'not with Reduce motion');
});

test('the ending of the whole game: five parts, then five open buds in one ring and nothing still to come', () => {
  const chs = book.chapters.map(c => ({ id: c.id, map: c.map, solved: c.levels.map(() => true), fold: MOODS[c.id].fold, beat: MOODS[c.id].silk ? 0.16 : 0, duo: !!MOODS[c.id].duo, spin: !!MOODS[c.id].spin }));
  assert.equal(endingLength(chs.length), 39);
  let last = 0;
  for (let age = 0; age <= 40; age += 0.25) {
    const r = endingScene(age, chs, 0);
    assert.ok(r.opened >= last); last = r.opened;
    assert.ok(r.scene.emitters.length <= MAX_EMITTERS && r.scene.targets.length <= 8 && r.scene.emitters.every(e => Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.sign)));
    if (age < 5 * ENDING.part) assert.equal(r.mood, chs[Math.floor(age / ENDING.part)].id);
  }
  assert.equal(last, 36 + 5, 'every level wakes, then every chapter');
  const a = endingScene(4 * ENDING.part + 1, chs, 0), b = endingScene(4 * ENDING.part + 3, chs, 0);
  assert.equal(a.mood, 'drift');
  assert.notDeepEqual(a.scene.targets.map(t => [t.x.toFixed(3), t.y.toFixed(3)]), b.scene.targets.map(t => [t.x.toFixed(3), t.y.toFixed(3)]), 'Drift\'s constellation turns as it wakes');
  const c1 = endingScene(1, chs, 0), c2 = endingScene(3, chs, 0);
  assert.deepEqual(c1.scene.targets.map(t => [t.x, t.y]), c2.scene.targets.map(t => [t.x, t.y]), 'the others stand still');
  for (const wide of [false, true]) for (let st = 0; st < 6; st += 0.5) for (const t of endingScene(4 * ENDING.part + st, chs, 0, { wide }).scene.targets) assert.ok(Math.abs(t.x) <= (wide ? 4.6 : 4.5) && Math.abs(t.y) <= 5.2, `turning, it stays on the screen (${wide}, ${st}: ${t.x.toFixed(2)}, ${t.y.toFixed(2)})`);
  const ring = endingScene(5 * ENDING.part + 8, chs, 0).scene;
  assert.deepEqual(ring.targets.map(t => t.fill), [1, 1, 1, 1, 1]); assert.equal(ring.burstN, 5); assert.ok(ring.solved > 0);
  const scr = read('../js/ui/screens.js');
  assert.match(scr, /kind: \(app\.book\.later \|\| \[\]\)\.length \? 'later' : 'whole'/, 'the map\'s last page is the whole water once nothing is to come');
  assert.match(scr, /data-act="ending"[^\n]*Watch the ending/);
});

test('chapter 4 has its chapter card back: only the last chapter of the book goes straight to the ending', () => {
  const src = read('../js/main.js');
  assert.match(src, /ch === app\.book\.chapters\[app\.book\.chapters\.length - 1\]\) return app\.go\('ending'\)/);
  assert.match(src, /if \(app\.isLastOfChapter\(lv\)\) return chapterDone \? app\.go\('chapter', ch\) : app\.go\('levels'\)/);
  assert.equal(book.chapters[book.chapters.length - 1].id, 'drift'); assert.equal(book.chapters[3].id, 'colours');
});

test('Drift\'s sound: a chord of stacked fifths, a figure of eight steps that goes round with the level, a solve that is a round', () => {
  const V = VOICINGS.drift;
  assert.equal(V.cycle.length, 8);
  for (let k = 0; k < 8; k++) { assert.equal(cycleNote(k, 'drift'), V.cycle[k]); assert.ok(pitch(cycleNote(k, 'drift')) > 0); }
  assert.equal(cycleNote(8, 'drift'), cycleNote(0, 'drift'), 'it comes round'); assert.equal(cycleNote(-1, 'drift'), cycleNote(7, 'drift'));
  for (const id of ['first-light', 'looking-glasses', 'slow-tides', 'colours']) assert.equal(cycleNote(0, id), null, 'only Drift has it');
  assert.ok(!V.buds.concat(V.scale).some(n => /^(A#|F|C|D#|G#)\d/.test(n)), 'G with no third: fifths on fifths and the notes between');
  const roll = solveRoll(2, 'drift'), up = roll.slice(0, roll.length / 2 + 1);
  assert.deepEqual(roll.slice(up.length), up.slice(2), 'a round: the same notes come in again behind the first');
  const lv = byId('last-chord'), P = createPlay(); P.load(lv); P.tick(0.1);
  const mix = mixFor(P.results, P.charges, { bright: 0.72, still: 0.12 }, 'drift', lv.targets.map(t => t.tone || 0));
  assert.equal(mix.buds.length, 3); assert.equal(mix.hollows.length, 1); assert.ok(mix.buds.every(b => V.buds.includes(b.note)));
  assert.match(read('../js/main.js'), /if \(k !== app\.cycleStep\) \{ if \(app\.cycleStep >= 0\) audio\.cycle\(k\); app\.cycleStep = k; \}/, 'a step is heard once, when the cycle reaches it');
});

test('Open Water in Drift\'s water: every light circles, none in step, and stays in front of every kind of glass', () => {
  for (const glass of Object.keys(GLASS)) {
    const setup = cleanFree({ glass, n: 6, mood: 'drift' }, ['first-light', 'drift'], []), lv = freeLevel(setup, { drift: true });
    assert.equal(lv.wavelength, 2.6);
    assert.ok(lv.sources.every(s => s.drift && s.move === 'free'), glass);
    for (let t = 0; t < 60; t += 1.5) {
      const ems = emitters(lv, { ...startState(lv), t }, 99);
      assert.ok(ems.length <= MAX_EMITTERS, `${glass}: ${ems.length} lights and images`);
      for (const [i, d] of lv.sources.entries()) { const [x, y] = posAt(d, d, t); for (const m of lv.mirrors || []) assert.ok(mirrorDist(x, y, m) >= MIRROR_GAP - 1e-6, `${glass} light ${i} at ${t} s`); }
    }
  }
  assert.equal(new Set([0, 1, 2, 3, 4, 5].map(i => JSON.stringify(freeDrift(i)))).size, 6);
  assert.ok(!freeLevel(cleanFree({ n: 3 }, ['first-light'], [])).sources.some(s => s.drift), 'the other waters hold still');
  assert.match(read('../js/main.js'), /freeLevel\(app\.free, \{ duo: duoMoods\(\)\.includes\(app\.free\.mood\), drift: !!moodOf\(app\.free\.mood\)\.spin \}\)/);
});

test('a drifting light is taken by the light itself or by the middle of its path', () => {
  const lv = base({ sources: [{ x: 0, y: -2, move: 'fixed' }, { x: 0, y: 2, move: 'free', drift: { kind: 'orbit', r: 1, period: 12 } }] });
  const P = createPlay(); P.load(lv); P.tick(3);                     // the light is now at (0, 3), its middle at (0, 2)
  assert.deepEqual(P.pos(1).map(v => +v.toFixed(6)), [0, 3]);
  assert.equal(P.nearest(0, 3.2, 0.5), 1, 'by the light'); assert.equal(P.nearest(0.1, 2, 0.5), 1, 'by its middle'); assert.equal(P.nearest(3, -4, 0.5), -1);
  P.moveTo(1, 1, 1);
  assert.deepEqual([P.state.sources[1].x, P.state.sources[1].y], [1, 1], 'a drag moves the middle');
  assert.deepEqual(P.pos(1).map(v => +v.toFixed(6)), [1, 2], '… and the light with it');
});

test('What\'s new says what R4 brought, in plain words', () => {
  const log = JSON.parse(read('../data/changelog.json')), e = (log.entries || log).find(x => x.id === '2026-12-24-drift');
  assert.equal(e.date, '2026-12-24'); assert.match(e.title, /Drift/);
  assert.ok(e.items.length >= 4 && e.items.every(t => !/\.js|shader|uniform|R4\b|bot\b/i.test(t)));
});

test('colour-blind check, the designed colours: rose and blue pieces stay far apart for every kind of eye, and each has a frame of its own shape', async () => {
  const { KINDS, seenApart, simulate, deltaE, hex } = await import('./cvd.mjs');
  // (the simulation itself: white stays white, black black; red and green fall together for eyes without red or green cones, and stay apart without blue ones)
  for (const k of Object.keys(KINDS)) { assert.ok(deltaE(simulate([1, 1, 1], k), [1, 1, 1]) < 3, k); assert.ok(deltaE(simulate([0, 0, 0], k), [0, 0, 0]) < 1); }
  assert.ok(seenApart([1, 0, 0], [0, 0.6, 0], 'deutan') < seenApart([1, 0, 0], [0, 0.6, 0], 'normal') / 2 && seenApart([1, 0, 0], [0, 0.6, 0], 'tritan') > 80);
  const sh = read('../js/render/shaders.js'), m = /vec3 famCol\(float t\) \{ return t < 0\.5 \? vec3\(([\d., ]+)\) : t < 1\.5 \? vec3\(([\d., ]+)\) : vec3\(([\d., ]+)\); \}/.exec(sh);
  assert.ok(m, 'the pieces\' colours are in the shader as plain numbers');
  const [rose, blue, white] = m.slice(1).map(v => v.split(',').map(Number));
  for (const k of ['normal', 'protan', 'deutan', 'tritan']) {
    assert.ok(seenApart(rose, blue, k) >= 80, `rose against blue for ${k}: ${seenApart(rose, blue, k).toFixed(0)}`);
    assert.ok(seenApart(rose, white, k) >= 50 && seenApart(blue, white, k) >= 45, `each against white for ${k}`);
  }
  // R3's pieces (the water's colours with a third of white): eyes without red cones saw 64 between them, and 40-44 against white
  assert.ok(seenApart([1, 0.51, 0.384], [0.335, 0.79, 1], 'protan') < 70, 'the old colours were closer (the test can tell)');
  assert.ok(seenApart(rose, blue, 'grey') < 15, 'with no colour at all the two are alike: the shapes must carry it');
  assert.match(sh, /vec2 famFrame\(vec2 q, float r, float w, float px, float t\)/, 'a frame per colour');
  assert.match(sh, /return vec2\(t > 0\.5 && t < 1\.5 \? 0\.0 : ring, t < 0\.5 \? 0\.0 : dia\);/, 'rose: the round frame; blue: the diamond; white: both');
  assert.equal((sh.match(/famFrame\(q, /g) || []).length, 4, 'on buds, on lights that stay, on lights to hold, on the ring of a light out of tune');
  const css = read('../css/phaseglass.css'), pip = c => hex(new RegExp(`\\.pg-pip\\.is-${c} \\{ --pip: (#[0-9a-f]{6})`).exec(css)[1]);
  for (const k of ['normal', 'protan', 'deutan', 'tritan']) assert.ok(seenApart(pip('rose'), pip('blue'), k) >= 55, `the pips for ${k}`);
});

test('a level may wear a look of its own, and the page reads it', () => {
  assert.match(read('../js/main.js'), /mode === 'play' \? play\.level\.mood \|\| play\.level\.chapter/);
  assert.equal(levels.filter(l => l.mood).map(l => l.id).join(), 'last-chord');
});
