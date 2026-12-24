// Phaseglass: one level being played. No DOM, no drawing — the page, the node tests and the browser check all drive
// this same object, so a test that solves a level travels the road a player does.
import { evaluate, stepCharges, clampSource, canMove, canFlip, emitters, wavelengths, TAU, DEFAULT_RULES } from './rules/field.js';
import { startState, answerState } from './rules/levels.js';

export function createPlay({ rules = DEFAULT_RULES, on = () => {} } = {}) {
  const P = { level: null, state: null, charges: [], results: [], smooth: [], picked: -1, solved: false, solvedFor: 0, moves: 0, seconds: 0, hint: null, pulse: [] };
  const R = () => (typeof rules === 'function' ? rules() : rules);

  P.load = level => {
    P.level = level; P.state = startState(level);
    P.charges = level.targets.map(() => 0); P.smooth = level.targets.map(() => 0); P.pulse = level.sources.map(() => 0);
    P.results = evaluate(level, P.state, R());
    P.solved = false; P.solvedFor = 0; P.moves = 0; P.seconds = 0; P.hint = null;
    P.picked = level.sources.findIndex(canMove);
    if (P.picked < 0) P.picked = level.sources.findIndex(canFlip);
    on('load', level);
  };
  P.usable = i => { const d = P.level?.sources[i]; return !!d && (canMove(d) || canFlip(d)); };

  /** The usable light nearest a point, within `reach` units (-1 = none). */
  P.nearest = (x, y, reach = 1.2) => {
    let best = -1, bd = reach;
    P.state.sources.forEach((s, i) => { if (!P.usable(i)) return; const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = i; } });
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
    const [nx, ny] = clampSource(def, x, y);
    if (nx === s.x && ny === s.y) return false;
    s.x = nx; s.y = ny;
    if (P.hint && P.hint.i === i && Math.hypot(nx - P.hint.x, ny - P.hint.y) < 0.12) P.hint = null;
    return true;
  };
  P.nudge = (i, dx, dy) => { const s = P.state.sources[i]; return s ? P.moveTo(i, s.x + dx, s.y + dy) : false; };
  P.flip = i => {
    const def = P.level.sources[i];
    if (!def || !canFlip(def)) return false;
    P.state.sources[i].flip = !P.state.sources[i].flip; P.pulse[i] = 1; P.moves++;
    if (P.hint && P.hint.i === i && P.hint.flip === P.state.sources[i].flip && !canMove(def)) P.hint = null;
    on('flip', i); return true;
  };

  /** Advance time: measure the targets, fill or drain them, notice the solve. */
  P.tick = dt => {
    if (!P.level) return;
    const r = R();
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

  /** The next light that is not where the level's listed answer puts it → { i, x, y, flip } (null = nothing to show). */
  P.showHint = () => {
    const ans = answerState(P.level);
    const list = P.level.sources.map((d, i) => ({ d, i, a: ans.sources[i], s: P.state.sources[i] }))
      .filter(o => (canMove(o.d) && Math.hypot(o.a.x - o.s.x, o.a.y - o.s.y) > 0.12) || (canFlip(o.d) && o.a.flip !== o.s.flip));
    if (!list.length) { P.hint = null; return null; }
    const next = list.find(o => o.i !== P.hint?.i) || list[0];
    P.hint = { i: next.i, x: next.a.x, y: next.a.y, flip: next.a.flip, needsFlip: canFlip(next.d) && next.a.flip !== next.s.flip, needsMove: canMove(next.d) };
    on('hint', P.hint); return P.hint;
  };

  /** Plain numbers for the picture (render/view.js draw). */
  P.scene = () => {
    const lv = P.level, r = R();
    if (!lv) return { frame: 0 };
    const ems = emitters(lv, P.state), lam = wavelengths(lv, r);
    const toneN = [0, 0]; for (const e of ems) toneN[e.tone ? 1 : 0]++;
    return {
      emitters: ems, k: [TAU / lam[0], TAU / (lam[1] || lam[0])], toneN,
      sources: lv.sources.map((d, i) => ({ x: P.state.sources[i].x, y: P.state.sources[i].y, kind: d.move === 'fixed' ? 0 : d.move === 'free' ? 1 : 2, flip: P.state.sources[i].flip, picked: i === P.picked && !P.solved, flips: canFlip(d), pulse: P.pulse[i] })),
      targets: lv.targets.map((t, i) => ({ x: t.x, y: t.y, still: t.want === 'still', fill: P.charges[i], I: P.smooth[i] })),
      rails: lv.sources.filter(d => d.move === 'rail').map(d => d.rail),
      mirrors: lv.mirrors || [],
      hint: P.hint ? { x: P.hint.x, y: P.hint.y, a: 1 } : null,
      solved: P.solved ? P.solvedFor : -1, gate: [r.bright, r.still], frame: 1,
    };
  };
  return P;
}
