// Road Kit — how a junction is controlled, from what meets there. Pure.
//
//   autoControl(legs, type) → 'roundabout' | 'signal' | 'allstop' | 'stop-minor' | 'none'
//   approachRule(node, legs, legIndex) → 'signal' | 'stop' | 'yield' | 'free'   (what a driver on that leg sees)
//   CONTROLS: the choices a player can set on a junction.
import { kindOf } from './kinds.js';
import { wrapPi } from './curve.js';

export const CONTROLS = ['signal', 'allstop', 'stop-minor', 'none'];
export const CONTROL_LABEL = { signal: 'Traffic signals', allstop: 'All-way stop', 'stop-minor': 'Stop signs on the side roads', none: 'No control', roundabout: 'Roundabout (yield on entry)' };

const rank = lg => kindOf(lg.kind).rank;

export function autoControl(legs, type = 'junction') {
  if (type === 'roundabout') return 'roundabout';
  if (legs.length < 3) return 'none';
  if (legs.some(l => rank(l) < 0)) return 'none';             // paths (rank −1) meet without signs or signals
  // the through road (the best-ranked straight pair) against the best of the rest
  const major = majorLegs(legs);
  const top = Math.min(...[...major].map(i => rank(legs[i])));
  const minor = Math.max(...legs.filter((l, i) => !major.has(i)).map(rank));
  // ramp terminals: signals where a busy road meets two ramps, else stop on the ramp
  if (legs.some(l => l.kind === 'ramp')) return top >= 3 && legs.length >= 4 ? 'signal' : 'stop-minor';
  if (top <= 1) return legs.length >= 4 ? 'allstop' : 'stop-minor';
  if (minor <= 1) return 'stop-minor';
  if (top === 2 && minor === 2) return legs.length >= 4 ? 'allstop' : 'stop-minor';
  return 'signal';
}

/** The "major" legs of a stop-minor junction: the two highest-ranked legs that run on nearly straight through. */
export function majorLegs(legs) {
  if (legs.length < 2) return new Set(legs.map((l, i) => i));
  let best = null;
  for (let i = 0; i < legs.length; i++) for (let j = i + 1; j < legs.length; j++) {
    const straight = -Math.cos(wrapPi(legs[i].h - legs[j].h));            // 1 = opposite
    const score = (rank(legs[i]) + rank(legs[j])) * 10 + straight * 4;
    if (!best || score > best.score) best = { score, i, j };
  }
  return new Set([best.i, best.j]);
}

export function approachRule(control, legs, i) {
  switch (control) {
    case 'signal': return 'signal';
    case 'allstop': return 'stop';
    case 'roundabout': return 'yield';
    case 'stop-minor': return majorLegs(legs).has(i) ? 'free' : 'stop';
    default: return legs.length >= 3 ? 'yield-right' : 'free';
  }
}
