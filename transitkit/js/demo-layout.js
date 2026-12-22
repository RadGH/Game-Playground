// Transit Kit — the review page's starting network on the demo terrain (seed 3, 128 tiles): a regional main line over
// the river and through the ridge with a branch (a switch) to the lake, a tram loop, a maglev on its beams over the
// river, a metro under it, a high-speed line in the south and a hyperloop in the east. Pure; also used by a test.
import { layTrack } from './lay.js';
import { sampleTrack, planTrack } from './track.js';
import { trackProfile } from './profile.js';
import { createLine } from './runner.js';
import { kindOf } from './kinds.js';

export function buildDemo(graph, T) {
  const log = [], lines = [];
  const g = { groundAt: T.heightAt, waterAt: T.waterAt };
  const lay = (kind, from, to, extra = {}) => {
    const r = layTrack({ from, to, kind, ...g, ...extra });
    if (!r.plan.pieces.length) { log.push(`${kind}: ${r.why}`); return null; }
    if (!r.ok) log.push(`${kind}: ${r.why}`);
    const id = graph.addTrack({ pieces: r.plan.pieces, ys: r.profile.y, kinds: r.profile.kind, kind });
    return { id, r };
  };
  const station = (edge, s, name, kind) => {
    const res = graph.addStation({ edge, s, length: kindOf(kind).stationLength, name, kind });
    if (!res.ok) { log.push(`${name}: ${res.why}`); return null; }
    return res.id;
  };
  const line = (ids, opts) => { const l = createLine(graph, ids.filter(Boolean), opts); if (l.ok) lines.push(l); else log.push(`line ${opts.name}: ${l.why}`); return l; };

  // regional main line west → east, then a branch off it to the lake
  const main = lay('regional', { x: 10, z: 40, heading: 0 }, { x: 118, z: 46 });
  const w = station(main.id, 6, 'Westmere', 'regional');
  const m = station(main.id, 58, 'Ferry Hill', 'regional');
  const e = station(main.id, main.r.plan.length - 6, 'Ridgeway', 'regional');
  // the branch leaves the main line between Westmere and Ferry Hill, heading east, and curves south to the lake shore
  const near = graph.nearest(46, 40.6, 2);
  const branch = lay('regional', { x: near.x, z: near.z, heading: near.heading }, { x: 76, z: 92 }, { startY: near.y });
  const lakeEdge = branch && graph.edge(branch.id);
  const l = lakeEdge ? station(branch.id, lakeEdge.length - 6, 'Lakeside', 'regional') : null;
  line([w, m, e], { name: 'Valley Line', trains: 3 });
  if (l) line([w, l], { name: 'Lake Line', trains: 2, color: '#5ab0ff' });

  // a tram loop in the south-west (an oval that closes on itself, its ends pinned to one height)
  const ovalPieces = (x0, z0, len, r) => [
    { type: 'line', x0, z0, x1: x0 + len, z1: z0 },
    { type: 'arc', cx: x0 + len, cz: z0 + r, r, a0: -Math.PI / 2, a1: Math.PI / 2, dir: 1 },
    { type: 'line', x0: x0 + len, z0: z0 + 2 * r, x1: x0, z1: z0 + 2 * r },
    { type: 'arc', cx: x0, cz: z0 + r, r, a0: Math.PI / 2, a1: 3 * Math.PI / 2, dir: 1 },
  ];
  {
    const pieces = ovalPieces(12, 108, 16, 4), K = kindOf('tram');
    const samples = sampleTrack(pieces);
    const p0 = trackProfile(samples, { ...g, maxGrade: K.maxGrade });
    const prof = trackProfile(samples, { ...g, maxGrade: K.maxGrade, startY: p0.y[0], endY: p0.y[0] });
    const id = graph.addTrack({ pieces, ys: prof.y, kinds: prof.kind, kind: 'tram' });
    const a = station(id, 8, 'Market Square', 'tram'), b = station(id, 16 + Math.PI * 4 + 8, 'Old Mill', 'tram');
    line([a, b], { name: 'Tram 1', kind: 'tram', trains: 3 });
  }

  // maglev in the north, on its beams over the river
  const mag = lay('maglev', { x: 4, z: 12, heading: 0.05 }, { x: 70, z: 20 });
  if (mag) { const a = station(mag.id, 6, 'North Gate', 'maglev'), b = station(mag.id, mag.r.plan.length - 6, 'Sky Park', 'maglev'); line([a, b], { name: 'Maglev', kind: 'maglev', trains: 1 }); }

  // metro under the river
  const met = lay('metro', { x: 14, z: 64, heading: 0 }, { x: 60, z: 66 });
  if (met) { const a = station(met.id, 4, 'Riverside', 'metro'), b = station(met.id, met.r.plan.length - 4, 'Docks', 'metro'); line([a, b], { name: 'Metro M1', kind: 'metro', trains: 2 }); }

  // high-speed line across the south: over the lake's outflow country and through the ridge
  const hs = lay('highspeed', { x: 4, z: 94, heading: -0.12 }, { x: 114, z: 72 });
  if (hs) { const a = station(hs.id, 6, 'South Cross', 'highspeed'), b = station(hs.id, hs.r.plan.length - 6, 'Eastport', 'highspeed'); line([a, b], { name: 'Express', kind: 'highspeed', trains: 1 }); }

  // hyperloop in the east, on pylons
  const hyp = lay('hyperloop', { x: 121, z: 2, heading: Math.PI / 2 }, { x: 125, z: 122 });
  if (hyp) { const a = station(hyp.id, 3, 'Loop North', 'hyperloop'), b = station(hyp.id, hyp.r.plan.length - 3, 'Loop East', 'hyperloop'); line([a, b], { name: 'Hyperloop', kind: 'hyperloop', trains: 1 }); }

  void planTrack;
  return { lines, log };
}
