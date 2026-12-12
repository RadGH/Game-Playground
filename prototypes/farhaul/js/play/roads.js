// Farhaul — the road tool (H5, design §13): the Builder's Roads group. Use at a start, then at an end (up to
// road.maxLength m): Realm Kit's planRoad grades the line for the chosen surface (dirt, gravel, paved), the ghost shows
// it on the ground — green when it fits, red with the reason in words — and the card shows its length, its steepest
// grade against the surface's limit and its cost. A laid road's end is the next one's start (keep pressing Use to go
// on); Turn or Take down drops the start. Ends snap to your road ends, Realm Kit's own roads and town gates.
// With no start: aiming at one of your roads with a better surface chosen upgrades it (pay the difference); Take down
// removes the road under the crosshair (75 % back).
//
// The sim decides (js/sim/roads.js): the ghost runs the same checkRoad on the realm's ground, and the command carries
// the probe (the ground at the sim's own sample points) so the worker can check it too.
//
//   const roads = createRoadTool({ THREE, world, link, data, tune, toast })
//   roads.aimAt(hit, surface) → aim (the builder's card reads it) · roads.use() · roads.remove() · roads.cancel()
//   roads.hide() · roads.start · roads.snaps (tests)
import { planRoad } from '../../../../realmkit/js/groundedits.js';
import { checkRoad, surfaceOf, roadCost, upgradeCost, roadLength } from '../sim/roads.js';
import { townLots, realmGround, roadProbe, roadSnaps } from '../roadground.js';
import { count } from '../sim/bag.js';
import { displayName } from '../sim/items.js';
import { reasonText } from '../sim/text.js';
import { viewOpen, tierLockText } from '../sim/towns.js';
import { gateText } from '../sim/levels.js';

const pct = g => `${Math.round(g * 100)} %`;

export function createRoadTool({ THREE, world, link, data, tune, toast }) {
  const R = world.realm, lots = townLots(R), ground = realmGround(R, lots), snaps = roadSnaps(R);
  const W = world.ctl.walker;
  let start = null;                  // { x, z, what } — the next road's start (snapped)
  let aim = null;
  let pin = null;                    // tests and pictures: { x, z } stands in for the crosshair (roads.pin)

  // ------------------------------------------------------------------ the ghost: a ribbon over the planned line + end posts
  const MAXV = 2 * 200;
  const pos = new Float32Array(MAXV * 3), col = new Float32Array(MAXV * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  const idx = []; for (let i = 0; i < MAXV / 2 - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(idx);
  // (drawn over everything, grass and bushes included: a ghost you can always see; the posts stand in the world)
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false });
  const ribbon = new THREE.Mesh(geo, mat); ribbon.frustumCulled = false; ribbon.renderOrder = 50; ribbon.visible = false;
  world.scene.add(ribbon);
  const postGeo = new THREE.CylinderGeometry(0.18, 0.18, 2.4, 8); postGeo.translate(0, 1.2, 0);
  const postMat = [0x2fbf5a, 0xe8452c, 0xf0b44c].map(color => new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  const posts = [0, 1].map(() => { const m = new THREE.Mesh(postGeo, postMat[0]); m.visible = false; world.scene.add(m); return m; });
  const GOOD = [0.12, 0.72, 0.32], BAD = [0.92, 0.2, 0.1];

  function drawLine(pts, w, ok, limit) {
    const n = Math.min(pts.length / 3, MAXV / 2);
    for (let i = 0; i < n; i++) {
      const x = pts[i * 3], z = pts[i * 3 + 1], y = pts[i * 3 + 2];
      const j = Math.min(n - 1, i + 1), k = Math.max(0, i - 1);
      let dx = pts[j * 3] - pts[k * 3], dz = pts[j * 3 + 1] - pts[k * 3 + 1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      // this stretch's grade: red where it is over the surface's limit even when the whole is green elsewhere
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), run = Math.hypot(pts[b * 3] - pts[a * 3], pts[b * 3 + 1] - pts[a * 3 + 1]);
      const steep = run > 0.5 && Math.abs(pts[b * 3 + 2] - pts[a * 3 + 2]) / run > limit + 0.006;
      const c = !ok || steep ? BAD : GOOD;
      for (const s of [-1, 1]) {
        const px = x - dz * s * w / 2, pz = z + dx * s * w / 2;
        // drawn over whichever is higher, the planned road or today's ground (so a cutting still shows)
        const gy = Math.max(y, R.groundAt(px, pz)) + 0.12;
        const v = i * 2 + (s > 0 ? 1 : 0);
        pos.set([px, gy, pz], v * 3); col.set(c, v * 3);
      }
    }
    geo.setDrawRange(0, Math.max(0, (n - 1) * 6));
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    ribbon.visible = n >= 2;
  }
  function post(k, x, z, kind) { const m = posts[k]; m.position.set(x, R.groundAt(x, z), z); m.material = postMat[kind]; m.visible = true; }
  function hide() { ribbon.visible = false; for (const m of posts) m.visible = false; }

  // ------------------------------------------------------------------ what's what
  const myRoads = () => Object.values(link.view?.edits || {}).filter(e => e.kind === 'road');
  const me = () => link.view?.me;
  const have = g => count(me()?.bag || [], g);
  const needText = cost => { for (const [g, n] of Object.entries(cost)) { const h = have(g); if (h < n) return `Needs ${n} ${displayName(data, g, n)} (you have ${h})`; } return ''; };
  /** An end snapped onto a road end of yours, a town gate or a Realm Kit road → { x, z, what } */
  function snap(x, z) {
    const r = tune('road.snap');
    let best = null, bd = Infinity;
    for (const e of myRoads()) for (const k of [0, e.pts.length - 3]) { const d = Math.hypot(e.pts[k] - x, e.pts[k + 1] - z); if (d < r && d < bd) { bd = d; best = { x: e.pts[k], z: e.pts[k + 1], what: 'end' }; } }
    if (best) return best;
    for (const [gx, gz] of snaps.gates) { const d = Math.hypot(gx - x, gz - z); if (d < r * 1.5 && d < bd) { bd = d; best = { x: gx, z: gz, what: 'gate' }; } }
    if (best) return best;
    for (const [ax, az, bx, bz] of snaps.roads) {
      if (Math.min(ax, bx) - r > x || Math.max(ax, bx) + r < x || Math.min(az, bz) - r > z || Math.max(az, bz) + r < z) continue;
      const dx = bx - ax, dz = bz - az, ll = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / ll));
      const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(px - x, pz - z);
      if (d < r && d < bd) { bd = d; best = { x: px, z: pz, what: 'road' }; }
    }
    return best || { x, z, what: null };
  }
  /** Your road whose core is under (x, z) (the newest), or null. */
  function roadAt(x, z) {
    const E = R.edits, o = E.at(x, z, R.heightAt(x, z));
    if (!o.on || o.core > 0) return null;
    const e = link.view?.edits?.[o.id];
    return e?.kind === 'road' ? e : null;
  }
  const fakeState = () => ({ bases: link.view?.bases || {}, fixtures: link.view?.fixtures || {} });
  const SNAPWORD = { end: 'joins your road', gate: 'at the town gate', road: 'joins the road' };

  /** The aim for this frame: hit = the builder's crosshair hit, surface = the chosen one. */
  function aimAt(hit, surface) {
    const S = surfaceOf(data, surface);
    if (pin) hit = { point: { x: pin.x, y: R.groundAt(pin.x, pin.z), z: pin.z } };
    if (!hit) { hide(); return (aim = null); }
    const p = snap(hit.point.x, hit.point.z);
    const label = S.name;
    // H10: a surface the Landing hasn't opened yet
    if (!viewOpen(link.view, S.unlock)) { hide(); return (aim = { kind: 'road', mode: 'locked', surface, ok: false, reason: tierLockText(data, S.unlock), cost: S.per10, label }); }
    const bpLock = gateText(link.view, data, 'road', surface);      // H11: the surface's blueprint
    if (bpLock) { hide(); return (aim = { kind: 'road', mode: 'locked', surface, ok: false, reason: bpLock, cost: S.per10, label }); }
    if (!start) {
      // an upgrade (your road under the crosshair, a better surface chosen), else a start
      const r = roadAt(hit.point.x, hit.point.z), nearEnd = r && [0, r.pts.length - 3].some(k => Math.hypot(r.pts[k] - hit.point.x, r.pts[k + 1] - hit.point.z) < tune('road.snap'));
      if (r && !nearEnd && surfaceOf(data, r.surface).rank < S.rank) {
        const c = checkRoad(fakeState(), data, { surface, w: S.width, pts: r.pts }, ground, { upgrade: true });
        const cost = upgradeCost(data, r, surface);
        const reason = c.ok ? needText(cost) : c.text;
        drawLine(r.pts, S.width, !reason, S.grade); post(0, r.pts[0], r.pts[1], reason ? 1 : 0); post(1, r.pts[r.pts.length - 3], r.pts[r.pts.length - 2], reason ? 1 : 0);
        return (aim = { kind: 'road', mode: 'upgrade', road: r.id, surface, ok: !reason, reason, cost, label: `Upgrade to ${S.short.toLowerCase()}`, okText: `${Math.round(r.length)} m of ${surfaceOf(data, r.surface).short.toLowerCase()} road: use to upgrade (pay the difference)` });
      }
      hide(); post(0, p.x, p.z, p.what ? 2 : 0);
      let reason = '';
      const h = R.heightAt(p.x, p.z), wl = R.waterAt(p.x, p.z);
      if (wl != null && wl > h + 0.05) reason = 'Water here: start on dry land.';
      else if (ground.noBuildAt(p.x, p.z)) reason = 'Town land: start outside the town (its gates snap).';
      return (aim = { kind: 'road', mode: 'start', at: p, surface, ok: !reason, reason, cost: roadCost(data, surface, 10), label, okText: `${p.what ? `Use: start here (${SNAPWORD[p.what]})` : 'Use: start a road here'} · cost a 10 m` });
    }
    // a start is set: the line to here, planned for this surface
    const a = [start.x, start.z], b = [p.x, p.z], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1) { hide(); post(0, a[0], a[1], 2); return (aim = { kind: 'road', mode: 'end', surface, ok: false, reason: 'Aim where the road should end.', cost: {}, label }); }
    const plan = planRoad(R, { pts: [a, b], w: S.width, grade: S.grade });
    const rec = { surface, w: S.width, pts: plan.rec.pts };
    const c = checkRoad(fakeState(), data, rec, ground);
    const length = roadLength(rec.pts), cost = roadCost(data, surface, length);
    let reason = c.ok ? '' : c.text;
    if (!reason) reason = needText(cost);
    drawLine(rec.pts, S.width, !reason, S.grade);
    post(0, a[0], a[1], reason ? 1 : start.what ? 2 : 0); post(1, b[0], b[1], reason ? 1 : p.what ? 2 : 0);
    const gradeLine = `${Math.round(length)} m · steepest ${pct(c.grade ?? plan.grade)} (${pct(S.grade)} allowed)`;
    return (aim = { kind: 'road', mode: 'end', surface, ok: !reason, reason: reason ? `${reason}` : '', cost, label, rec, end: p, length, grade: c.grade ?? plan.grade,
      okText: `${gradeLine}${p.what ? ' · ' + SNAPWORD[p.what] : ''}`, info: c.ok ? gradeLine : null });
  }

  const refusedText = e => e.text || (e.reason === 'needGoods' && e.item ? `Needs ${e.need} ${displayName(data, e.item, e.need)} (you have ${e.have})` : reasonText(e.reason));
  async function use() {
    const A = aim; if (!A) return false;
    if (!A.ok) { toast(A.reason, 'warn'); return false; }
    if (A.mode === 'start') { start = { ...A.at }; return true; }
    await link.send('move', { at: [W.x, W.y, W.z] });
    let ev;
    if (A.mode === 'upgrade') {
      const e = link.view.edits[A.road], S = surfaceOf(data, A.surface);
      ev = await link.send('upgradeRoad', { road: A.road, surface: A.surface, probe: roadProbe(R, lots, { w: S.width, pts: e.pts }) });
    } else ev = await link.send('road', { surface: A.surface, pts: A.rec.pts, probe: roadProbe(R, lots, A.rec) });
    const r = ev.find(e => e.type === 'refused');
    if (r) { toast(refusedText(r), 'warn'); return false; }
    const done = ev.find(e => e.type === 'roadBuilt' || e.type === 'roadUpgraded');
    if (done?.type === 'roadBuilt') { start = { x: A.end.x, z: A.end.z, what: 'end' }; toast(`${surfaceOf(data, A.surface).name}: ${Math.round(done.length)} m laid. Use again to go on, Turn to stop.`, 'info'); }
    else if (done) toast(`Upgraded to ${surfaceOf(data, done.surface).short.toLowerCase()}.`, 'info');
    return true;
  }
  async function remove(hit) {
    if (start) { start = null; return true; }
    const r = hit && roadAt(hit.point.x, hit.point.z);
    if (!r) { toast('Aim at one of your roads to take it up.', 'warn'); return false; }
    await link.send('move', { at: [W.x, W.y, W.z] });
    const ev = await link.send('unroad', { road: r.id });
    const rf = ev.find(e => e.type === 'refused');
    if (rf) { toast(refusedText(rf), 'warn'); return false; }
    const back = Object.entries(ev.find(e => e.type === 'roadRemoved')?.refund || {}).map(([g, n]) => `${n} ${displayName(data, g, n)}`).join(', ');
    toast(back ? `Road taken up: ${back} back.` : 'Road taken up.', 'info');
    return true;
  }

  return {
    aimAt, use, remove, hide, snap, roadAt,
    cancel() { const had = !!start; start = null; return had; },
    get start() { return start; }, set start(v) { start = v; },
    get aim() { return aim; }, snaps, lots,
    get pin() { return pin; }, set pin(v) { pin = v; },
  };
}
