// Farhaul — roads and the ground edits the sim keeps (docs/haulroad.md §13; H5). PURE (changes the state it is given).
//
// A road is laid start to end (≤ road.maxLength m a segment) in a surface — dirt, gravel or paved (data/recipes.json
// roads; width and steepest grade from tuning). The page plans its profile with Realm Kit's planRoad (graded, cut / fill
// ≤ 6 m, 1 : 1.5 banks) and sends the profile; the sim checks it again before anyone pays: length, grade per surface,
// cut / fill against the ground, no water (bridges are H15), no town land (lots and fields: a town's whole plan — Realm
// Kit has no fields outside towns), nothing of a base in the way, the goods. Upgrades keep the profile and widen it
// (pay the difference, good by good); removing gives back road.refund (75 %) of everything paid.
//
// Every road (and every foundation's pad, js/sim/build.js) is one entry of state.edits; editList(state) turns them into
// Realm Kit edit records (realmkit/js/groundedits.js), which the page lays into realm.edits — the list a co-op server
// will send (sync the list, never the ground). The newest change lies on top (an upgraded road moves to the end).
//
//   state.edits { [id]: road | pad }   road { id, kind: 'road', owner, surface, w, pts: [x, z, y, …], length, paid, placedAt }
//                                      pad  { id, kind: 'pad', base, cell: [i, j, k], x, z, w, d, yaw, y }
//
// The ground a road is checked on: the sim's ground source ({ heightAt, waterAt, noBuildAt }: tests, the co-op server's
// realm) or, in the browser worker, a probe the page sends with the command: the values at roadSamples(rec), in order
// ({ h: [], wet: [0|1], lot: [0|1] }) — the same points the sim reads, so the page can't send a different line.
//
//   ROAD_SURFACES                         ['dirt', 'gravel', 'paved'] (by rank)
//   surfaceOf(data, s)                    { id, name, rank, per10, width, grade } | null
//   roadLength(pts) · roadCost(data, surface, length) · roadSamples({ w, pts }) · probeGround({ w, pts }, probe)
//   checkRoad(state, data, { surface, w, pts }, ground, { upgrade?, player? })  → { ok, reason, text, length, grade, cut, cost }
//   layRoad / removeRoad / upgradeRoad (state, data, p, cmd, now, ground)          the sim's commands
//   editList(state) → [Realm Kit records]   editsJSON(state) → { format, edits }
import { tune } from './tuning.js';
import { count, remove as takeFrom } from './bag.js';
import { flatDist, giveOrDrop } from './drops.js';
import { nextId } from './world.js';
import { kitBase, fixtureOf } from './build.js';
import { tierOpen } from './towns.js';
import { gate } from './levels.js';

export const ROAD_SURFACES = ['dirt', 'gravel', 'paved'];
export const MAX_CUT = 6;                // Realm Kit's EDIT_RULES.maxCut (the deepest cut / highest fill under a road)
export const EDITS_FORMAT = 'realmkit-ground-edits/1';
const r2 = v => Math.round(v * 100) / 100;

export function surfaceOf(data, s) {
  if (!ROAD_SURFACES.includes(s)) return null;
  const R = data.recipes.roads?.[s]; if (!R) return null;
  return { id: s, name: R.name, short: R.short, rank: R.rank, per10: R.per10, unlock: R.unlock ?? 1, width: tune(data, `road.${s}.width`), grade: tune(data, `road.${s}.grade`) };
}

/** Horizontal length of a profile [x, z, y, …]. */
export function roadLength(pts) {
  let L = 0;
  for (let i = 3; i < pts.length; i += 3) L += Math.hypot(pts[i] - pts[i - 3], pts[i + 1] - pts[i - 2]);
  return L;
}

/** The goods a road of this surface and length takes: per10 for every 10 m, rounded up. */
export function roadCost(data, surface, length) {
  const S = surfaceOf(data, surface), out = {}, L = Math.round(length * 10) / 10;      // (to the decimetre: the page and the sim agree)
  for (const [g, n] of Object.entries(S.per10)) out[g] = Math.max(1, Math.ceil(L / 10 * n - 1e-6));
  return out;
}

/** The points the ground is read at: every profile point, and every 2 m along each stretch on the middle line and both
 *  edges (in that order — the probe the page sends follows it). */
export function roadSamples({ w, pts }) {
  const out = [], hw = w / 2, n = pts.length / 3;
  for (let i = 0; i < n; i++) out.push([pts[i * 3], pts[i * 3 + 1]]);
  for (let i = 0; i < n - 1; i++) {
    const ax = pts[i * 3], az = pts[i * 3 + 1], bx = pts[i * 3 + 3], bz = pts[i * 3 + 4], L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-6) continue;
    const ux = (bx - ax) / L, uz = (bz - az) / L, k = Math.max(1, Math.ceil(L / 2));
    for (let s = 0; s <= k; s++) {
      const x = ax + (bx - ax) * s / k, z = az + (bz - az) * s / k;
      out.push([x, z], [x - uz * hw, z + ux * hw], [x + uz * hw, z - ux * hw]);
    }
  }
  return out.map(([x, z]) => [r2(x), r2(z)]);
}

/** A ground source from the page's probe (values at roadSamples(rec), in order). Points not in it read as unknown. */
export function probeGround(rec, probe) {
  if (!probe || typeof probe !== 'object') return null;
  const S = roadSamples(rec), { h, wet, lot } = probe;
  if (!Array.isArray(h) || h.length !== S.length || !h.every(Number.isFinite)) return null;
  const at = new Map();
  S.forEach(([x, z], i) => at.set(x + ',' + z, i));
  const idx = (x, z) => at.get(r2(x) + ',' + r2(z));
  return {
    heightAt: (x, z) => { const i = idx(x, z); return i === undefined ? NaN : h[i]; },
    waterAt: (x, z) => { const i = idx(x, z); return i !== undefined && Array.isArray(wet) && wet[i] ? h[i] + 1 : null; },
    noBuildAt: (x, z) => { const i = idx(x, z); return i !== undefined && Array.isArray(lot) && lot[i] ? 'town' : null; },
  };
}

const pct = g => `${Math.round(g * 100)} %`;
/** A refusal with its own words (the reason key has a plain sentence in text.js; `text` says exactly why). */
const no = (reason, text, extra = {}) => ({ ok: false, reason, text, ...extra });

/** Everything a road must pass before it is laid (or upgraded). The page's ghost runs the same function. */
export function checkRoad(state, data, { surface, w, pts }, ground, { upgrade = false, player = null, ignore = null } = {}) {
  const S = surfaceOf(data, surface);
  if (!S) return no('badRoad', 'That is not a road surface.');
  if (!Array.isArray(pts) || pts.length < 6 || pts.length % 3 || pts.length > 3 * 80 || !pts.every(Number.isFinite)) return no('badRoad', 'That road has no line.');
  if (Math.abs(w - S.width) > 0.01) return no('badRoad', `A ${S.short.toLowerCase()} road is ${S.width} m wide.`);
  const length = roadLength(pts), info = { length: +length.toFixed(1) };
  if (length < tune(data, 'road.minLength') - 1e-6) return no('roadShort', `Too short: a road needs ${tune(data, 'road.minLength')} m or more.`, info);
  const maxL = tune(data, 'road.maxLength');
  if (length > maxL + 0.5) return no('roadLong', `Too long: ${Math.round(length)} m (${maxL} m at most a segment). Lay it in parts.`, info);
  // the grade between profile points (what the walker and the wheels climb)
  let grade = 0;
  for (let i = 3; i < pts.length; i += 3) {
    const L = Math.hypot(pts[i] - pts[i - 3], pts[i + 1] - pts[i - 2]);
    if (L > 0.5) grade = Math.max(grade, Math.abs(pts[i + 2] - pts[i - 1]) / L);
  }
  info.grade = +grade.toFixed(3);
  if (grade > S.grade + 0.006) return no('roadSteep', `Too steep: ${pct(grade)} here, ${pct(S.grade)} allowed for ${S.short.toLowerCase()}. Add a bend or go round the rise.`, info);
  if (!ground) return no('noGround', 'The ground there isn’t ready yet. Try again.', info);
  // cut and fill under the middle line (an upgrade keeps its profile: the ground under it already is the road)
  let cut = 0, fill = 0;
  if (!upgrade) {
    for (let i = 0; i < pts.length; i += 3) {
      const h = ground.heightAt(pts[i], pts[i + 1]);
      if (!Number.isFinite(h)) return no('noGround', 'The ground there isn’t ready yet. Try again.', info);
      cut = Math.max(cut, h - pts[i + 2]); fill = Math.max(fill, pts[i + 2] - h);
    }
  }
  info.cut = +cut.toFixed(2); info.fill = +fill.toFixed(2);
  if (Math.max(cut, fill) > MAX_CUT + 0.05) return no('roadCut', `Needs a ${Math.max(cut, fill).toFixed(1)} m ${cut > fill ? 'cutting' : 'fill'} (${MAX_CUT} m at most). Go round it.`, info);
  // water and town land along the middle line and both edges
  for (const [x, z] of roadSamples({ w, pts })) {
    const h = ground.heightAt(x, z), wl = ground.waterAt?.(x, z);
    if (wl != null && Number.isFinite(h) && wl > h + 0.05) return no('roadWater', 'Water in the way: a road can’t cross a river or a lake (bridges come later).', info);
    if (ground.noBuildAt?.(x, z)) return no('townLot', 'Town land: roads can’t cross a town’s lots and fields. End it at a gate.', info);
  }
  // a base or a placed thing in the way
  const hw = w / 2;
  const nearLine = (x, z, r) => { for (let i = 3; i < pts.length; i += 3) { if (segDist(x, z, pts[i - 3], pts[i - 2], pts[i], pts[i + 1]) < hw + r) return true; } return false; };
  for (const f of Object.values(state.fixtures || {})) if (nearLine(f.at[0], f.at[2], fixtureOf(data, f.kind)?.radius ?? 1)) return no('baseInWay', `${fixtureOf(data, f.kind)?.name || 'A placed thing'} is in the way: move it first.`, info);
  for (const id of Object.keys(state.bases || {})) {
    const b = state.bases[id]; if (!nearLine(b.at[0], b.at[2], 300)) continue;
    for (const c of kitBase(state, data, id).near(b.at[0], b.at[2], 400)) if (nearLine(c.x, c.z, c.r ?? 2.9)) return no('baseInWay', 'A base is in the way.', info);
  }
  // reach (the sim only: the page's ghost shows the line wherever you aim)
  if (player && !nearLine(player.at[0], player.at[2], tune(data, 'road.reach') - hw)) return no('tooFar', 'Too far away. Move closer to the road.', info);
  return { ok: true, reason: '', text: '', ...info, ignore };
}

function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, ll = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / ll));
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}

const short = (p, cost) => { for (const [g, n] of Object.entries(cost)) if (count(p.bag, g) < n) return { item: g, need: n, have: count(p.bag, g) }; return null; };
function giveBack(state, data, p, goods) {
  const events = [];
  for (const [g, n] of Object.entries(goods)) {
    if (!(n > 0)) continue;
    const { drops } = giveOrDrop(state, data, p, g, n);
    for (const d of drops) events.push({ type: 'dropped', drop: { ...d } });
    if (drops.length) events.push({ type: 'bagFull', player: p.id, item: g, left: drops.reduce((s, d) => s + d.n, 0) });
  }
  return events;
}
const refusal = r => ({ refused: r.reason, text: r.text });
const cleanPts = pts => (Array.isArray(pts) ? pts.map(v => (Number.isFinite(+v) ? r2(+v) : NaN)) : null);
const groundOf = (ground, rec, probe) => ground || probeGround(rec, probe);

/** road { surface, pts: [x, z, y, …], probe? } — lay a new segment. */
export function layRoad(state, data, p, cmd, now, ground) {
  const S = surfaceOf(data, cmd.surface);
  if (!S) return { refused: 'badRoad', text: 'That is not a road surface.' };
  if (!tierOpen(state, S.unlock)) return { refused: 'tierLocked', tier: S.unlock };
  const bp = gate(state, data, p, 'road', cmd.surface); if (bp) return bp;     // H11
  const pts = cleanPts(cmd.pts);
  if (!pts || !pts.every(Number.isFinite)) return { refused: 'badRoad', text: 'That road has no line.' };
  const rec = { surface: cmd.surface, w: S.width, pts };
  const r = checkRoad(state, data, rec, groundOf(ground, rec, cmd.probe), { player: p });
  if (!r.ok) return refusal(r);
  const cost = roadCost(data, cmd.surface, r.length);
  const miss = short(p, cost);
  if (miss) return { refused: 'needGoods', ...miss };
  for (const [g, n] of Object.entries(cost)) takeFrom(p.bag, g, n);
  const id = nextId(state, 'r');
  state.edits ||= {};
  state.edits[id] = { id, kind: 'road', owner: p.id, surface: cmd.surface, w: S.width, pts, length: r.length, paid: { ...cost }, placedAt: now };
  return { events: [{ type: 'roadBuilt', player: p.id, road: id, surface: cmd.surface, length: r.length, grade: r.grade, cost }] };
}

/** unroad { road } — take a road up: road.refund of everything paid for it back. */
export function removeRoad(state, data, p, cmd) {
  const e = typeof cmd.road === 'string' && Object.hasOwn(state.edits || {}, cmd.road) ? state.edits[cmd.road] : null;
  if (!e || e.kind !== 'road') return { refused: 'noRoad' };
  const pts = e.pts, hw = e.w / 2;
  let near = false;
  for (let i = 3; i < pts.length && !near; i += 3) if (segDist(p.at[0], p.at[2], pts[i - 3], pts[i - 2], pts[i], pts[i + 1]) <= tune(data, 'road.reach') - hw) near = true;
  if (!near) return { refused: 'tooFar' };
  const share = tune(data, 'road.refund'), refund = {};
  for (const [g, n] of Object.entries(e.paid || {})) { const k = Math.floor(n * share + 1e-9); if (k > 0) refund[g] = k; }
  delete state.edits[e.id];
  return { events: [{ type: 'roadRemoved', player: p.id, road: e.id, refund }, ...giveBack(state, data, p, refund)] };
}

/** upgradeRoad { road, surface, probe? } — the same line, a better surface: wider, a tighter grade, the difference paid. */
export function upgradeRoad(state, data, p, cmd, now, ground) {
  const e = typeof cmd.road === 'string' && Object.hasOwn(state.edits || {}, cmd.road) ? state.edits[cmd.road] : null;
  if (!e || e.kind !== 'road') return { refused: 'noRoad' };
  const S = surfaceOf(data, cmd.surface), old = surfaceOf(data, e.surface);
  if (!S) return { refused: 'badRoad', text: 'That is not a road surface.' };
  if (!tierOpen(state, S.unlock)) return { refused: 'tierLocked', tier: S.unlock };
  const bp = gate(state, data, p, 'road', cmd.surface); if (bp) return bp;     // H11
  if (S.rank <= old.rank) return { refused: 'notBetter', text: `This road is already ${old.short.toLowerCase()}${S.rank < old.rank ? ', better than that' : ''}.` };
  const rec = { surface: cmd.surface, w: S.width, pts: e.pts };
  const r = checkRoad({ ...state, fixtures: state.fixtures }, data, rec, groundOf(ground, rec, cmd.probe), { upgrade: true, player: p });
  if (!r.ok) return refusal(r);
  const cost = upgradeCost(data, e, cmd.surface);
  const miss = short(p, cost);
  if (miss) return { refused: 'needGoods', ...miss };
  for (const [g, n] of Object.entries(cost)) takeFrom(p.bag, g, n);
  const paid = { ...e.paid };
  for (const [g, n] of Object.entries(cost)) paid[g] = (paid[g] || 0) + n;
  delete state.edits[e.id];                       // back in at the end: the newest change lies on top
  state.edits[e.id] = { ...e, surface: cmd.surface, w: S.width, paid, upgradedAt: now };
  return { events: [{ type: 'roadUpgraded', player: p.id, road: e.id, from: e.surface, surface: cmd.surface, cost }] };
}

/** What an upgrade costs: the new surface's goods for this length less what the old surface's goods already cover,
 *  good by good (a good the new surface doesn't use is not given back). */
export function upgradeCost(data, e, surface) {
  const now = roadCost(data, surface, e.length), was = roadCost(data, e.surface, e.length), out = {};
  for (const [g, n] of Object.entries(now)) { const d = n - (was[g] || 0); if (d > 0) out[g] = d; }
  return out;
}

/** The sim's edits as Realm Kit records (realm.edits.load / add take these as they are). */
export function editList(state) {
  return Object.values(state.edits || {}).map(e => e.kind === 'road'
    ? { id: e.id, kind: 'road', w: e.w, pts: e.pts.slice(), meta: { surface: e.surface, owner: e.owner } }
    : { id: e.id, kind: 'pad', x: e.x, z: e.z, w: e.w, d: e.d, yaw: e.yaw, y: e.y, meta: e.fixture ? { fixture: e.fixture } : { base: e.base } })
    // H8: the Landing's garage pad (the world's, not a player's: never saved as an edit)
    .concat(state.world?.garage ? [garagePad(state.world.garage)] : [])
    // H12: a clear patch round every node (Realm Kit: no trees, shrubs, grass or small rocks through it; the ground and its
    // colours unchanged) — the world's, from its nodes: never saved as an edit
    .concat((state.world?.nodes || []).map(nodeClear));
}
/** H12: the patch kept clear round a node (its piece's radius + 1.5 m). */
export const nodeClear = n => ({ id: 'node:' + n.id, kind: 'clear', x: n.at[0], z: n.at[2], r: Math.round((n.r + 1.5) * 100) / 100, meta: { node: n.id } });
/** H8: the levelled ground under the Landing's garage pad (the vehicle_pad's size + a margin). */
export const GARAGE_PAD = [5.6, 9.6];
export const garagePad = g => ({ id: 'garage', kind: 'pad', x: g.at[0], z: g.at[2], w: GARAGE_PAD[0], d: GARAGE_PAD[1], yaw: g.yaw || 0, y: g.at[1], meta: { garage: true } });
export const editsJSON = state => ({ format: EDITS_FORMAT, edits: editList(state) });
