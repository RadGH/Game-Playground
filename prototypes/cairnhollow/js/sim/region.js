// Cairnhollow — the region map (R4c, PLAN §3): the home valley and the open land around it, where a grown town can send
// settlers to found a second (and third) settlement. Pure: the page draws it, node tests check it.
//   regionSites(seed, home) → [{ id, name, kind, size, seed, x, y, blurb, home? }]   (x, y in 0..100 × 0..64)
//   canFound(S, region) → why not, or ''
import { makeRng, hash } from './rng.js';
import { KIND, SIZES } from './consts.js';

const PRE = ['Stone', 'Ash', 'Silver', 'Elder', 'Thorn', 'Mist', 'Raven', 'Iron', 'Willow', 'Frost', 'Amber', 'Deep', 'High', 'Wolf', 'Bright', 'Hollow', 'Bracken', 'Cold', 'Copper', 'Linden'];
const SUF = ['ford', 'mere', 'fell', 'holm', 'reach', 'dale', 'crag', 'wick', 'barrow', 'stead', 'gate', 'brook', 'combe', 'shaw'];
const KINDS = [
  { kind: 'valley', blurb: 'A river valley under a mountain: good soil, timber, stone' },
  { kind: 'lake', blurb: 'A lake shore: still water, wide fields, a mountain to dig' },
  { kind: 'volcano', blurb: 'A fire mountain: lava near the top for forges, gold underground, ash fields' },
];

/** The region: the home valley in the middle, six sites around it. Same seed → the same region. */
export function regionSites(seed, home = { kind: 'valley', size: SIZES.small, name: 'Home' }) {
  const r = makeRng(hash(seed, 'region'));
  const names = new Set([home.name]);
  const name = () => { for (let k = 0; k < 20; k++) { const n = r.pick(PRE) + r.pick(SUF); if (!names.has(n)) { names.add(n); return n; } } return 'Farstead'; };
  const sites = [{ id: 0, name: home.name, kind: home.kind, size: home.size, seed, x: 50, y: 32, home: true, blurb: 'Your first settlement' }];
  for (let i = 0; i < 6; i++) {
    // around the home valley, one in each sixth of the circle, at a ride of two to four days
    const a = (i / 6) * Math.PI * 2 + r.range(-0.35, 0.35), d = r.range(19, 30);
    const k = KINDS[(i + r.int(0, 2)) % KINDS.length];
    sites.push({ id: i + 1, name: name(), kind: k.kind, blurb: k.blurb, size: r.pick([SIZES.small, SIZES.small, SIZES.medium]), seed: r.int(1, 99999),
      x: Math.round(50 + Math.cos(a) * d * 1.45), y: Math.round(32 + Math.sin(a) * d * 0.95), days: Math.round(d / 9) });
  }
  return sites;
}

/** May this town send settlers out now? */
export function canFound(S, region) {
  const adults = S.people.filter(p => p.kind === KIND.CITIZEN && !p.gone && !p.leaving && !p.child).length;
  if ((S.bestRank || 0) < 2) return 'Your town must be known as a village first (fame 40)';
  if (adults < 10) return `At least 10 grown townsfolk, so the town can spare a few (now ${adults})`;
  if (region && region.towns && region.towns.length >= 3) return 'Three settlements is as many as one people can hold together';
  return '';
}
