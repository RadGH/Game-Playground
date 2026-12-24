// Phaseglass: one level being played. No DOM, no drawing — the page, the node tests and the browser check all drive
// this same object, so a test that solves a level travels the road a player does.
import { evaluate, stepCharges, clampSource, canMove, canFlip, canTune, canHue, canTap, families, emitters, wavelengths, norm, turnOf, pitchSpread, posAt, drifting, timed, periodOf, TAU, DEFAULT_RULES } from './rules/field.js';
import { startState, answerState } from './rules/levels.js';

export function createPlay({ rules = DEFAULT_RULES, on = () => {} } = {}) {
  const P = { level: null, state: null, charges: [], results: [], smooth: [], picked: -1, solved: false, solvedFor: 0, moves: 0, seconds: 0, hint: null, pulse: [] };
  const R = () => (typeof rules === 'function' ? rules() : rules);

  P.load = level => {
    P.level = level; P.state = startState(level);
    if (level.free) level.sources.forEach((d, i) => { P.state.sources[i].flip = !!d.flip; });      // (Open Water: a light keeps the way it was turned)
    P.charges = level.targets.map(() => 0); P.smooth = level.targets.map(() => 0); P.pulse = level.sources.map(() => 0);
    P.results = evaluate(level, P.state, R());
    P.solved = false; P.solvedFor = 0; P.moves = 0; P.seconds = 0; P.hint = null; P.hints = 0;
    P.kal = kaleidoscope(level);
    const buds = level.targets.filter(t => t.want !== 'still'), mid = buds.length ? buds : level.targets;
    P.heart = mid.length ? [mid.reduce((a, t) => a + t.x, 0) / mid.length, mid.reduce((a, t) => a + t.y, 0) / mid.length] : [0, 0];      // where the solve's bloom starts
    P.picked = level.sources.findIndex(canMove);
    if (P.picked < 0) P.picked = level.sources.findIndex(canTap);
    P.beats = level.sources.some(d => d.pitch || canTune(d));
    P.drifts = drifting(level);                                       // R4: something here moves by itself (a light, a target, the ripple spacing)
    P.verb = level.sources.some(canTune) ? 'tunes' : level.sources.some(canHue) ? 'colours' : 'turns';      // what a tap does here (the line under the field)                      // a level whose water can beat (chapter 3)
    on('load', level);
  };
  /** Where light i IS right now (a light that drifts: the middle of its path is `state.sources[i]`, this is the light itself). */
  P.pos = i => posAt(P.level.sources[i], P.state.sources[i], P.state.t);
  /** True while the water changes by itself (beats, or something drifts): a state may only need waiting for. */
  P.waits = () => !!P.level && !P.solved && timed(P.level, P.state);
  /** How far the level's own cycle has come round, 0..1 (0 where nothing repeats). */
  P.cycle01 = () => { const T = P.level ? periodOf(P.level, P.state, R()) : 0; return T ? ((P.state.t / T) % 1 + 1) % 1 : 0; };
  P.usable = i => { const d = P.level?.sources[i]; return !!d && (canMove(d) || canTap(d)); };

  /** The usable light nearest a point, within `reach` units (-1 = none). */
  P.nearest = (x, y, reach = 1.2) => {
    let best = -1, bd = reach;
    P.state.sources.forEach((s, i) => { if (!P.usable(i)) return; const [px, py] = P.pos(i), d = Math.min(Math.hypot(px - x, py - y), Math.hypot(s.x - x, s.y - y)); if (d < bd) { bd = d; best = i; } });      // (a drifting light: the light itself, or the middle of its path)
    return best;
  };
  P.pick = i => { if (P.usable(i) && i !== P.picked) { P.picked = i; on('pick', i); } return P.picked; };
  P.cycle = dir => {
    const n = P.level.sources.length;
    for (let k = 1; k <= n; k++) { const i = ((P.picked + dir * k) % n + n) % n; if (P.usable(i)) return P.pick(i); }
    return P.picked;
  };
  P.grab = i => { if (!P.usable(i)) return false; P.pick(i); P.pulse[i] = 1; P.moves++; on('grab', i); return true; };
  /** Put a light somewhere (kept where it may be). → true when it moved. */
  P.moveTo = (i, x, y) => {
    const def = P.level.sources[i], s = P.state.sources[i];
    if (!def || !canMove(def)) return false;
    const [nx, ny] = clampSource(def, x, y, P.level.mirrors);
    if (nx === s.x && ny === s.y) return false;
    s.x = nx; s.y = ny;
    if (P.hint && P.hint.i === i && Math.hypot(nx - P.hint.x, ny - P.hint.y) < 0.12) P.hint = null;
    return true;
  };
  P.nudge = (i, dx, dy) => { const s = P.state.sources[i]; return s ? P.moveTo(i, s.x + dx, s.y + dy) : false; };
  /** A tap on a light that can be tuned: its pitch steps to the next in its list (and round again). */
  P.tune = i => {
    const def = P.level.sources[i], s = P.state.sources[i];
    if (!def || !canTune(def)) return false;
    s.pitch = def.tunes[(def.tunes.indexOf(s.pitch) + 1) % def.tunes.length]; P.pulse[i] = 1; P.moves++;
    if (P.hint && P.hint.i === i && P.hint.pitch === s.pitch && !canMove(def)) P.hint = null;
    on('tune', i); return true;
  };
  /** A tap on a light that changes colour: it steps to the next colour in its list (and round again). */
  P.hue = i => {
    const def = P.level.sources[i], s = P.state.sources[i];
    if (!def || !canHue(def)) return false;
    s.tone = def.hues[(def.hues.indexOf(s.tone) + 1) % def.hues.length]; P.pulse[i] = 1; P.moves++;
    if (P.hint && P.hint.i === i && P.hint.tone === s.tone && !canMove(def)) P.hint = null;
    on('hue', i); return true;
  };
  /** A tap on a light: it turns inside out, steps its pitch or changes colour — whichever this light does. */
  P.flip = i => {
    const def = P.level.sources[i];
    if (def && canTune(def)) return P.tune(i);
    if (def && canHue(def)) return P.hue(i);
    if (!def || !canFlip(def)) return false;
    P.state.sources[i].flip = !P.state.sources[i].flip; P.pulse[i] = 1; P.moves++;
    if (P.hint && P.hint.i === i && P.hint.flip === P.state.sources[i].flip && !canMove(def)) P.hint = null;
    on('flip', i); return true;
  };

  /** Advance time: measure the targets, fill or drain them, notice the solve. */
  P.tick = dt => {
    if (!P.level) return;
    const r = R();
    // the level's clock (the beat rides on it): once solved the water holds its breath, so the picture made stays
    P.state.t += dt * (P.solved ? Math.max(0, 1 - P.solvedFor / 0.5) : 1);
    P.results = evaluate(P.level, P.state, r);
    const before = P.charges.map(c => c >= 1);
    const all = stepCharges(P.charges, P.results, dt, r);
    for (let i = 0; i < P.results.length; i++) {
      P.smooth[i] += (P.results[i].I - P.smooth[i]) * Math.min(1, dt * 14);
      if (!before[i] && P.charges[i] >= 1) on('fill', i);
    }
    for (let i = 0; i < P.pulse.length; i++) P.pulse[i] = Math.max(0, P.pulse[i] - dt * 2.2);
    if (P.solved) P.solvedFor += dt;
    else { P.seconds += dt; if (all) { P.solved = true; P.solvedFor = 0; P.hint = null; on('solved', P.level); } }
  };

  /** True when every light is where (and as) the level's listed answer has it. */
  P.atAnswer = () => {
    const ans = answerState(P.level);
    return P.level.sources.every((d, i) => { const a = ans.sources[i], s = P.state.sources[i]; return !(canMove(d) && Math.hypot(a.x - s.x, a.y - s.y) > 0.12) && !(canFlip(d) && a.flip !== s.flip) && !(canTune(d) && a.pitch !== s.pitch) && !(canHue(d) && a.tone !== s.tone); });
  };

  /** The next light that is not where the level's listed answer puts it → { i, x, y, flip } (null = nothing to show). */
  P.showHint = () => {
    const ans = answerState(P.level);
    const list = P.level.sources.map((d, i) => ({ d, i, a: ans.sources[i], s: P.state.sources[i] }))
      .filter(o => (canMove(o.d) && Math.hypot(o.a.x - o.s.x, o.a.y - o.s.y) > 0.12) || (canFlip(o.d) && o.a.flip !== o.s.flip) || (canTune(o.d) && o.a.pitch !== o.s.pitch) || (canHue(o.d) && o.a.tone !== o.s.tone));
    if (!list.length) { P.hint = null; return null; }
    const next = list.find(o => o.i !== P.hint?.i) || list[0];
    P.hints++;
    P.hint = { i: next.i, x: next.a.x, y: next.a.y, flip: next.a.flip, pitch: next.a.pitch, needsFlip: canFlip(next.d) && next.a.flip !== next.s.flip, needsTune: canTune(next.d) && next.a.pitch !== next.s.pitch, tone: next.a.tone, needsHue: canHue(next.d) && next.a.tone !== next.s.tone, needsMove: canMove(next.d), drifts: !!next.d.drift };
    on('hint', P.hint); return P.hint;
  };

  /**
   * How close each target is to content, 0..1 (1 = content): a bud's light against what it needs, a hollow's stillness
   * against what it needs. The HUD's pips show this; the shader draws the same thing on the target itself.
   */
  P.closeness = () => {
    const r = R();
    return P.results.map(t => (t.want === 'still' ? 1 - Math.sqrt(Math.min(1, Math.max(0, (t.I - r.still) / 0.55))) : Math.min(1, t.I / r.bright)));
  };

  /** How fast the water beats right now, in beats a second (0 = every light in tune, or the level is solved and holding). */
  P.beatHz = () => (P.level && !P.solved ? pitchSpread(P.level, P.state) * (R().beat ?? DEFAULT_RULES.beat) : 0);

  /** Plain numbers for the picture (render/view.js draw). */
  P.scene = () => {
    const lv = P.level, r = R();
    if (!lv) return { frame: 0 };
    const ems = emitters(lv, P.state), lam = wavelengths(lv, r, P.state.t), T = periodOf(lv, P.state, r);
    // R4: the paths of the pieces that drift (a circle, or a line to and fro), drawn faintly under them
    const paths = [];
    const path = (d, at, held) => { if (d.drift) paths.push(d.drift.kind === 'sway' ? { kind: 2, x: at.x, y: at.y, a: d.drift.dx || 0, b: d.drift.dy || 0, held } : { kind: 1, x: at.x, y: at.y, a: d.drift.r || 0, b: 0, held }); };
    lv.sources.forEach((d, i) => path(d, P.state.sources[i], canMove(d)));
    lv.targets.forEach(t => path(t, t, false));
    const toneN = [0, 0]; for (const e of ems) toneN[e.tone ? 1 : 0]++;
    return {
      emitters: ems, turn: turnOf(P.state, r), beats: P.beats, paths, cycle: T ? (P.state.t / T) % 1 : null, duo: families(lv) === 2 ? 1 : 0, k: [TAU / lam[0], TAU / (lam[1] || lam[0])], toneN, norm: [norm(toneN[0]), norm(toneN[1])],
      kal: P.kal, burstN: P.kal ? Math.round(TAU / P.kal.seg) : 0, solveAt: P.heart,
      sources: lv.sources.map((d, i) => ({ x: P.pos(i)[0], y: P.pos(i)[1], kind: d.move === 'fixed' ? 0 : d.move === 'free' ? 1 : 2, flip: P.state.sources[i].flip, picked: i === P.picked && !P.solved, flips: canFlip(d), pulse: P.pulse[i], pitch: P.state.sources[i].pitch || 0, tunes: canTune(d) ? d.tunes.length : 0, tuneAt: canTune(d) ? d.tunes.indexOf(P.state.sources[i].pitch) : 0, tone: P.state.sources[i].tone || 0, hues: canHue(d) ? d.hues : null })),
      targets: lv.targets.map((t, i) => ({ x: posAt(t, t, P.state.t)[0], y: posAt(t, t, P.state.t)[1], still: t.want === 'still', fill: P.charges[i], I: P.smooth[i], tone: t.tone || 0 })),
      rails: lv.sources.filter(d => d.move === 'rail').map(d => d.rail),
      mirrors: lv.mirrors || [],
      hint: P.hint ? { x: P.hint.x, y: P.hint.y, a: 1, ...(P.hint.needsMove ? { fx: P.state.sources[P.hint.i].x, fy: P.state.sources[P.hint.i].y } : {}) } : null,
      solved: P.solved ? P.solvedFor : -1, gate: [r.bright, r.still], frame: 1,
    };
  };
  return P;
}

/**
 * Two mirrors that meet at one point make a kaleidoscope: → { x, y (the point), a0 (the first mirror's angle),
 * seg (the angle between them: a mirror line every `seg` all the way round) }, or null for any other level.
 */
export function kaleidoscope(level) {
  const m = level.mirrors || [];
  if (m.length !== 2 || !m[0].ray || !m[1].ray) return null;
  const tip = q => (q.ray === 1 ? [q.x1, q.y1, q.x2, q.y2] : [q.x2, q.y2, q.x1, q.y1]);
  const [ax, ay, bx, by] = tip(m[0]), [cx, cy, dx, dy] = tip(m[1]);
  if (Math.hypot(ax - cx, ay - cy) > 1e-3) return null;
  const a0 = Math.atan2(by - ay, bx - ax), a1 = Math.atan2(dy - cy, dx - cx);
  let seg = Math.abs(a1 - a0); if (seg > Math.PI) seg = TAU - seg;
  return seg > 0.05 ? { x: ax, y: ay, a0, seg } : null;
}
