// Transit Kit — one call from a drag to everything a game needs to show, price and build a track. Pure.
//   layTrack({ from, to, kind, groundAt, waterAt, startY?, endY?, rates? })
//     → { ok, why?, plan, samples, profile, cost, kind, minRadius }
// from / to: { x, z, heading? } as planTrack. The kind gives the minimum radius, maximum grade, depth (metro) and
// prices (kinds.json); pass `radius` to plan a wider curve than the minimum.
import { planTrack, sampleTrack } from './track.js';
import { trackProfile, trackCost } from './profile.js';
import { kindOf } from './kinds.js';

export function layTrack({ from, to, kind = 'regional', groundAt, waterAt, startY, endY, radius = null, step = 0.25, rates = null, profile: profileOpts = null } = {}) {
  const K = kindOf(kind);
  const minRadius = K.minRadius;
  const plan = planTrack({ from, to, radius: Math.max(minRadius, radius || 0) });
  if (!plan.pieces.length) return { ok: false, why: plan.why || 'too short', plan, samples: [], profile: null, cost: null, kind, minRadius };
  const samples = sampleTrack(plan.pieces, step);
  // profile (optional): the host's own trackProfile options — clear, minSpan, cover… (a game with exaggerated relief
  // wants deeper cuttings before a tunnel: Railbloom, 2026-12-23)
  const profile = trackProfile(samples, { groundAt, waterAt, maxGrade: K.maxGrade, underground: K.underground || 0, startY, endY, ...(profileOpts || {}) });
  const cost = trackCost(profile, rates || K.cost);
  const why = plan.ok ? (profile.ok ? null : profile.why) : plan.why;
  return { ok: plan.ok && profile.ok, ...(why ? { why } : {}), plan, samples, profile, cost, kind, minRadius };
}
