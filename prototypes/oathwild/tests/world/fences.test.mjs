// No stray fence pieces (owner #266, 2026-12-05: "a stray fence piece in the middle of a field, maybe also the cause of a
// grass patch inside the crops"). Six hand-placed "fence-rail" props stood alone — two in the Miller's Field, four as the
// corners of a pen nobody built — and three town trees and a corner of Lark Tower stood in the crops (each left a bare
// patch: the crops keep clear of everything standing). Every fence is now a run: the House Kit's yard / farm fences, or
// hand-placed pieces that join end to end; and nothing but farm things (scarecrows, haystacks, the quest's flour sacks)
// stands inside a field.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { W } from './setup.mjs';

const T = W.terrain, P = W.town;
const FARM_THINGS = /^(haystack|scarecrow-post|sacks|pumpkins)$/;
const near = (p, q, r = 0.6) => Math.hypot(p[0] - q[0], p[1] - q[1]) < r;
/** A hand-placed fence piece as a segment (its box's long side, along its own x: world (cos f, -sin f)). */
const seg = p => { const h = (p.box?.[0] || 3) / 2, c = Math.cos(p.facing || 0), s = -Math.sin(p.facing || 0); return { a: [p.at[0] - c * h, p.at[1] - s * h], b: [p.at[0] + c * h, p.at[1] + s * h], prop: p }; };
/** How deep inside field f a point is (metres; < 0 = outside). */
function depth(f, x, z) {
  const c = Math.cos(-f.angle), s = Math.sin(-f.angle);
  const lx = (x - f.at[0]) * c - (z - f.at[1]) * s, lz = (x - f.at[0]) * s + (z - f.at[1]) * c;
  return Math.min(f.size[0] / 2 - Math.abs(lx), f.size[1] / 2 - Math.abs(lz));
}
const inField = (x, z, pad = 0) => T.map.fields.find(f => depth(f, x, z) > pad) || null;
const fencePropsOf = props => (props || []).filter(p => /fence/.test(p.art) && p.art !== 'grave-fence');   // grave railings are single plots' rails

/** Every fence piece that touches no other piece at either end. */
function loneSegments(segs) {
  return segs.filter(f => !segs.some(g => g !== f && (near(g.a, f.a) || near(g.b, f.a) || near(g.a, f.b) || near(g.b, f.b))));
}

test('#266 every town, yard and farm fence segment joins another (no piece stands alone)', () => {
  assert.ok(P.fences.length > 100, 'the towns have fences');
  assert.deepEqual(loneSegments(P.fences).map(f => `${f.kind} ${f.a} → ${f.b}`), []);
});

test('#266 hand-placed fence pieces join end to end in every region (Vale and Ashfield)', () => {
  const ash = JSON.parse(readFileSync(new URL('../../data/regions/ashfield-placements.json', import.meta.url), 'utf8'));
  for (const [where, props] of [['vale', W.data.placements.props], ['ashfield', ash.props]]) {
    const segs = fencePropsOf(props).map(seg);
    assert.deepEqual(loneSegments(segs).map(s => `${where} ${s.prop.art} at ${s.prop.at}`), [], `${where}: a lone fence piece`);
  }
  // the check catches the old data: the rail that stood alone in the Miller's Field
  assert.equal(loneSegments([seg({ art: 'fence-rail', at: [-190, 96], facing: 0, box: [3.04, 0.3] }), seg({ art: 'fence-rail', at: [-222, 116], facing: 2.06, box: [3.04, 0.3] })]).length, 2);
});

test('#266 no fence inside a field except its own fence round the edge', () => {
  const bad = [];
  for (const p of fencePropsOf(W.data.placements.props)) if (inField(p.at[0], p.at[1], -1.5)) bad.push(`fence prop ${p.art} at ${p.at} in ${inField(p.at[0], p.at[1], -1.5).id}`);
  for (const fe of P.fences) for (let t = 0; t <= 1; t += 0.25) {
    const x = fe.a[0] + (fe.b[0] - fe.a[0]) * t, z = fe.a[1] + (fe.b[1] - fe.a[1]) * t;
    const f = inField(x, z, 1.5);                       // more than 1.5 m inside a field's edge
    if (f) bad.push(`${fe.farm ? `farm ${fe.farm}` : fe.kind} fence at ${x.toFixed(0)},${z.toFixed(0)} inside ${f.id}`);
  }
  assert.deepEqual(bad, []);
  // the old rails would have been caught
  assert.ok(inField(-190, 96, -1.5) && inField(-222, 116, -1.5));
});

test('#266 nothing but farm things stands in the crops (no tree, building or yard piece)', () => {
  const bad = [];
  const pl = W.data.placements;
  for (const p of pl.props || []) if (!FARM_THINGS.test(p.art) && inField(p.at[0], p.at[1], -(p.r || 0.8))) bad.push(`prop ${p.art} at ${p.at}`);
  for (const b of pl.buildings || []) { const r = (b.footprint || 6) / 2; if (inField(b.at[0], b.at[1], -r)) bad.push(`building ${b.id} at ${b.at}`); }
  for (const h of P.houses) if (!h.farm && inField(h.at[0], h.at[1], -3)) bad.push(`house ${h.id} at ${h.at}`);
  for (const t of P.trees || []) if (inField(t.x, t.z, -t.crown * 0.7)) bad.push(`town tree ${t.art} at ${t.x},${t.z} in ${inField(t.x, t.z, -t.crown * 0.7).id}`);
  for (const o of pl.objects || []) if (!FARM_THINGS.test(o.art || '') && inField(o.at[0], o.at[1])) bad.push(`object ${o.id}`);
  assert.deepEqual(bad, []);
});
