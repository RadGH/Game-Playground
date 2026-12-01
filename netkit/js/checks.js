// Net Kit — the rules a network must keep, as a readable list of what is wrong ([] = all good). Pure. Each rule has a
// test that breaks it on purpose (tests/network.test.mjs "checks fail when broken").
//
//   reach     every place and way out is the end of a road, and all roads are one connected network
//   crossing  a road line meeting a water line anywhere off a bridge / ford span
//   deck      a deck end not at its road's height, or not on its bank; a dry deck not clear of the water
//   downhill  a river, stream or channel surface that rises downstream
//   wall      a road through a town / bailey wall with no gate there
//   wet       a place, house, wall or road point (off a deck) standing in water
//   grade     a road steeper than its tier allows (off the decks; 60% slack: a stretch between a deck and a junction that cannot meet both is spread evenly)

import { segCross, segDist } from '../../worldbuild/js/core.js';
import { findCrossings } from './crossings.js';
import { riverAt } from './rivers.js';
import { ROAD } from './roads.js';

export function checkNetwork(net) {
  const out = [];
  const bad = (rule, text, at = null) => out.push({ rule, text, at });
  const { roads, places, exits, crossings, waters } = net;
  // reach: union-find over places and roads
  const parent = new Map();
  const find = k => { while (parent.get(k) !== k) k = parent.get(k); return k; };
  const join = (a, b) => { if (!parent.has(a)) parent.set(a, a); if (!parent.has(b)) parent.set(b, b); parent.set(find(a), find(b)); };
  for (const rd of roads) { join(rd.id, rd.id); for (const e of rd.ends) join(rd.id, e.place || e.road); }
  for (const p of [...places, ...exits]) if (!roads.some(rd => rd.ends.some(e => e.place === p.id))) bad('reach', `${p.name} (${p.kind}) has no road`, p.at);
  const roots = new Set([...places, ...exits].filter(p => parent.has(p.id)).map(p => find(p.id)));
  if (roots.size > 1) bad('reach', `the roads form ${roots.size} separate networks`);
  for (const rd of roads) for (const e of rd.ends) if (e.road && !roads.some(o => o.id === e.road)) bad('reach', `${rd.id} ends on a missing road ${e.road}`);
  // crossing: every road × water meeting lies on a deck span
  for (const h of findCrossings(roads, waters)) {
    const rd = roads.find(r => r.id === h.road), k = h.seg;
    if (!rd || rd.deckSeg?.[k]) continue;
    bad('crossing', `${rd.id} (${rd.tier}) crosses ${h.river} with no bridge or ford`, h.at);
  }
  // deck: ends at the road's height and on the bank
  for (const c of crossings) {
    const D = c.deck, s = c.spec;
    if (!D?.length) { bad('deck', `${c.id}: no deck`); continue; }
    if (Math.abs(D[0][1] - s.ya) > 0.03 || Math.abs(D[D.length - 1][1] - s.yb) > 0.03) bad('deck', `${c.id}: deck ends ${D[0][1]} / ${D[D.length - 1][1]} not at ${s.ya} / ${s.yb}`, c.at);
    const rd = roads.find(r => r.id === c.road);
    if (!rd) { bad('reach', `${c.id} is on a road that is gone (${c.road})`, c.at); continue; }
    const ia = rd.pts.findIndex(p => Math.abs(p[0] - s.a[0]) < 0.02 && Math.abs(p[1] - s.a[1]) < 0.02), ib = rd.pts.findIndex(p => Math.abs(p[0] - s.b[0]) < 0.02 && Math.abs(p[1] - s.b[1]) < 0.02);
    if (ia < 0 || ib < 0) bad('deck', `${c.id}: the road does not run onto both deck ends`, c.at);
    else if (Math.abs(rd.y[ia] - s.ya) > 0.03 || Math.abs(rd.y[ib] - s.yb) > 0.03) bad('deck', `${c.id}: road height ${rd.y[ia]} / ${rd.y[ib]} at the deck ends ${s.ya} / ${s.yb}`, c.at);
    for (const [p, y] of [[s.a, s.ya], [s.b, s.yb]]) { const g = net.T.heightAt(p[0], p[1]); if (g > y + 0.15 || g < y - 0.6) bad('deck', `${c.id}: bank ${g.toFixed(2)} m under a deck end at ${y}`, p); }
    if (!c.wet) { const mid = D[Math.floor(D.length / 2)][1]; if (mid < c.surface + 0.4) bad('deck', `${c.id}: deck ${mid} only ${(mid - c.surface).toFixed(2)} m over the water`, c.at); }
  }
  // downhill
  for (const w of waters) if (w.kind !== 'moat') for (let i = 1; i < w.surface.length; i++) if (w.surface[i] > w.surface[i - 1] + 1e-6) { bad('downhill', `${w.id} rises ${(w.surface[i] - w.surface[i - 1]).toFixed(3)} m at point ${i}`, w.pts[i]); break; }
  // walls: every road through a ring crosses at a gate
  for (const t of net.towns || []) for (const w of t.walls || []) for (const ring of w.rings || []) {
    const L = ring.line;
    for (const rd of roads) for (let k = 0; k < rd.pts.length - 1; k++) for (let i = 0; i < L.length; i++) {
      const h = segCross({ x: rd.pts[k][0], z: rd.pts[k][1] }, { x: rd.pts[k + 1][0], z: rd.pts[k + 1][1] }, { x: L[i][0], z: L[i][1] }, { x: L[(i + 1) % L.length][0], z: L[(i + 1) % L.length][1] });
      if (!h) continue;
      const g = (w.gates || []).find(G => Math.hypot(G.centre[0] - h.x, G.centre[1] - h.z) <= G.width / 2 + 4.5);
      if (!g) bad('wall', `${rd.id} (${rd.tier}) goes through ${t.place.name}'s ${ring.kind} wall with no gate`, [h.x, h.z]);
    }
  }
  // wet
  for (const p of places) if (riverAt(waters, p.at[0], p.at[1], 0)) bad('wet', `${p.name} stands in water`, p.at);
  for (const t of net.towns || []) for (const h of [...t.houses, ...(t.wallHouses || [])]) { const a = h.house.at; if (riverAt(waters, a[0], a[1], 0)) bad('wet', `a house of ${t.place.name} stands in water`, a); }
  for (const t of net.towns || []) for (const w of t.walls || []) for (const r of w.rings || []) { const p = r.line.find(q => riverAt(waters, q[0], q[1], 0)); if (p) bad('wet', `${t.place.name}'s ${r.kind} wall stands in water`, p); }
  for (const rd of roads) for (let i = 0; i < rd.pts.length; i++) {
    if (rd.deckSeg?.[i] || rd.deckSeg?.[i - 1]) continue;
    const w = net.waterAt?.(rd.pts[i][0], rd.pts[i][1]);
    if (w && w.depth > 0.25) { bad('wet', `${rd.id} runs through ${w.depth.toFixed(1)} m of water`, rd.pts[i]); break; }
  }
  // grade
  for (const rd of roads) {
    const G = ROAD.tiers[rd.tier].grade * 1.6;   // (a stretch pinned at both ends steeper than the tier allows is spread evenly: it may run a little over)
    for (let i = 1; i < rd.pts.length; i++) {
      if (rd.deckSeg?.[i - 1]) continue;
      const ds = Math.hypot(rd.pts[i][0] - rd.pts[i - 1][0], rd.pts[i][1] - rd.pts[i - 1][1]);
      if (ds > 0.5 && Math.abs(rd.y[i] - rd.y[i - 1]) / ds > G) { bad('grade', `${rd.id} (${rd.tier}) climbs ${(100 * Math.abs(rd.y[i] - rd.y[i - 1]) / ds).toFixed(0)}%`, rd.pts[i]); break; }
    }
  }
  return out;
}
