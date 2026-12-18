// Crownmarch — the units on the page: the sim worker link, the drawn positions (between the last two sim steps, lessons
// rule 28), Fellhost's three-tier army renderer (full Tabard close up, baked instanced soldiers, far picture cards),
// a ground mark under every unit in its seat's colour (R2: a solid disc for soldiers, a ring for workers — they read at
// the play zoom on a phone, lessons rule 104), selection rings, order markers and the screen points selection reads.
//
//   const U = createUnits({ renderer, scene, camera, M, kinds, tuning, quality, seats, data, ages })
//   await U.ready(progress)               the worker built the March; the army baked (shaders warmed)
//   U.spawn(kind, n, x, z, seat) → ids    U.order(ids, x, z)   U.stop(ids)   U.cmd(seat, msg) → the sim's answer
//   U.update(dt)                          interpolate, draw, marks, rings, markers
//   U.points(project) → [{ id, kind, seat, x, y, top, depth }]  on screen
//   U.selected (Set)  U.list (records)  U.byId
import * as THREE from 'three';
import { createArmyRenderer } from '../../../fellhost/js/render/army.js';
import { SNAP, STEP, FLAG, REBELS } from '../sim/sim.js';

/** The strategy camera's tiers (PLAN "Performance budget"): full Tabard bodies only for the selection when zoomed right
 *  in (a pool of 4 on phones: each full body costs ~4 ms of a slowed phone's processor); baked soldiers to ~30 m (phones) / ~80 m (desktop) across the ground from the camera; picture cards beyond (the
 *  hand-over band sits past the usual play zoom, so a group at play distance is not caught half-dithered). A zoomed-out
 *  view is all cards (2 triangles a unit). The baked tier is lighter than Fellhost's (~1,000 / ~1,600 triangles). */
export const TIERS = {
  low: { nearR: 20, near: 4, farR: 30, band: 8, budget: 1000, fullR: 10 },
  medium: { nearR: 30, near: 16, farR: 80, band: 12, budget: 1400, fullR: 18 },
  high: { nearR: 34, near: 24, farR: 100, band: 14, budget: 1700, fullR: 22 },
};

/** The faction whose armour every seat's troops wear (colours come from the seat). */
export const SHARED_LOOK = 'redmarch';
/** The Rebels' colours (deserters change to them). */
export const REBEL_SEAT = { name: 'Rebels', livery: 'rebels', team: '#4a4a46', mark: '#2a2a28' };

export function createUnits({ renderer, scene, camera, M, spec, kinds, tuning, quality = 'medium', seats, data = null, ages = null, testKinds = false }) {
  const worker = new Worker(new URL('../sim/worker.js', import.meta.url), { type: 'module' });
  const list = [], byId = new Map(), selected = new Set();
  // the army's groups: every seat, then the Rebels
  const groupOf = seat => (seat === REBELS ? seats.length : seat);
  const battle = { soldiers: [], groups: [...seats, REBEL_SEAT].map((s, i) => ({ livery: 'seat' + i })), time: 0 };
  const simSoldiers = [];            // one per sim unit (the snapshot's order)
  const extras = [];                 // the page's own people drawn with the army (townsfolk, the wagon's team): after the sim's
  let prev = null, cur = null, recvAt = 0, simMs = 0, ready = null, refN = 0;
  const waits = new Map();
  const ask = (m) => new Promise(r => { const ref = ++refN; waits.set(ref, r); worker.postMessage({ ...m, ref }); });
  const listeners = new Set();
  worker.onmessage = e => {
    const m = e.data;
    if (m.ref && waits.has(m.ref)) { waits.get(m.ref)(m); waits.delete(m.ref); }
    if (m.t === 'ready') ready?.(m);
    else if (m.t === 'units') for (const u of m.list) addUnit(u);
    else if (m.t === 'snap') {
      prev = cur; cur = { time: m.time, n: m.n, buf: m.buf }; recvAt = performance.now(); simMs = m.simMs;
      for (const u of m.born || []) addUnit(u);
      for (const ev of m.ev) for (const f of listeners) f(ev);
    }
  };
  worker.onerror = e => console.error('crownmarch: sim worker', e.message || e);
  function addUnit(u) {
    if (byId.has(u.id)) return;
    const K = kinds[u.kind] || {};
    const r = { id: u.id, kind: u.kind, seat: u.seat, index: u.index, x: 0, z: 0, y: 0, yaw: 0, moving: false, dead: false, gone: false, carry: false, working: false, draw: K.draw || 'army', soldier: !!K.soldier };
    list[u.index] = r; byId.set(u.id, r);
    simSoldiers[u.index] = { i: u.index, id: u.id, troop: u.kind, g: groupOf(u.seat), x: 0, z: 0, px: 0, pz: 0, yaw: 0, act: 0, actT: 0, alive: r.draw === 'army', look: (u.id * 40503) & 65535, side: u.seat, hero: false, fled: false, burn: 0, deadAt: r.draw === 'army' ? -1 : -1e9, fixed: false };
  }

  // ---------------------------------------------------------------- the army renderer (Fellhost's three tiers)
  const T = TIERS[quality] || TIERS.medium;
  const drawnKinds = Object.entries(kinds).filter(([k, row]) => !k.startsWith('_') && row.look && (!row.test || testKinds));
  const army = createArmyRenderer({
    renderer, scene, camera, quality: quality === 'low' ? 'phone' : 'desktop', groundAt: M.walkY,
    qualityOverride: T, nearOnly: s => selected.has(s.id),
    // one bake per troop kind serves every seat: the armour look is one shared faction, each seat's colour rides on the
    // livery mask (team) — so more players never mean more bakes or more graphics memory
    kinds: [...seats, REBEL_SEAT].flatMap((st, i) => drawnKinds.map(([k, row]) => ({ key: `${k}|seat${i}`, troop: { id: k, ...row }, faction: SHARED_LOOK, team: st.team, side: i, capacity: 1600 }))),
  });

  // ---------------------------------------------------------------- ground marks: a disc (soldier) or a ring (worker) in the seat's colour
  const markGeo = { disc: new THREE.CircleGeometry(0.78, 20).rotateX(-Math.PI / 2), ring: new THREE.RingGeometry(0.5, 0.8, 22).rotateX(-Math.PI / 2), rim: new THREE.RingGeometry(0.78, 0.98, 22).rotateX(-Math.PI / 2) };
  const markMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const rimMat = new THREE.MeshBasicMaterial({ color: '#1c1210', transparent: true, opacity: 0.78, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const marks = {
    disc: new THREE.InstancedMesh(markGeo.disc, markMat, 2400), ring: new THREE.InstancedMesh(markGeo.ring, markMat, 2400), rim: new THREE.InstancedMesh(markGeo.rim, rimMat, 4800),
  };
  for (const [k, m] of Object.entries(marks)) { m.count = 0; m.frustumCulled = false; m.renderOrder = 2; m.name = 'unit marks ' + k; scene.add(m); }
  const seatCol = [...seats, REBEL_SEAT].map(s => new THREE.Color(s.mark || s.team));

  // ---------------------------------------------------------------- selection rings + order markers (one draw each)
  const ringGeo = new THREE.RingGeometry(0.95, 1.22, 28).rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffd35a', transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const rings = new THREE.InstancedMesh(ringGeo, ringMat, 1600); rings.count = 0; rings.frustumCulled = false; rings.renderOrder = 3; rings.name = 'selection rings';
  scene.add(rings);
  const slotGeo = new THREE.CircleGeometry(0.32, 12).rotateX(-Math.PI / 2);
  const slotMat = new THREE.MeshBasicMaterial({ color: '#9fe0a0', transparent: true, opacity: 0.7, depthWrite: false });
  const slots = new THREE.InstancedMesh(slotGeo, slotMat, 1600); slots.count = 0; slots.frustumCulled = false; slots.renderOrder = 3; scene.add(slots);
  const marker = new THREE.Group(); marker.name = 'order marker'; marker.visible = false; scene.add(marker);
  const mRing = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7fe08a', transparent: true, depthWrite: false }));
  const mArrow = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.2, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#7fe08a', transparent: true, depthWrite: false }));
  marker.add(mRing, mArrow); mRing.renderOrder = mArrow.renderOrder = 4;
  let markT = -1, markAt = [0, 0, 0], slotList = [], markCol = '#7fe08a';
  const _m = new THREE.Matrix4(), _c = new THREE.Color();

  function showOrder(o, col = '#7fe08a') {
    if (!o) return;
    markAt = [o.goal[0], M.walkY(o.goal[0], o.goal[1]), o.goal[1]]; markT = 0; slotList = o.slots || [];
    mRing.material.color.set(col); mArrow.material.color.set(col);
    marker.visible = true;
  }

  function interp() {
    if (!cur) return 0;
    const a = prev ? Math.min(1, (performance.now() - recvAt) / (STEP * 1000)) : 1;
    const n = cur.n, B = cur.buf, P = prev && prev.n === n ? prev.buf : null;
    for (let i = 0; i < n; i++) {
      const s = simSoldiers[i], r = list[i]; if (!s || !r) continue;
      const o = i * SNAP;
      const x0 = P ? P[o] : B[o], z0 = P ? P[o + 1] : B[o + 1];
      const seat = B[o + 6], fl = B[o + 7];
      if (seat !== r.seat) { r.seat = seat; s.g = groupOf(seat); s.side = seat; s.kind = undefined; selected.delete(r.id); }
      r.dead = !!(fl & FLAG.dead); r.gone = !!(fl & FLAG.gone); r.carry = !!(fl & FLAG.carry); r.working = !!(fl & FLAG.working);
      s.px = x0; s.pz = z0; s.x = B[o]; s.z = B[o + 1];
      // the sim's yaw 0 = facing north (-z); a Tabard body at rotation 0 faces +z
      s.yaw = Math.PI - B[o + 2]; s.act = B[o + 3]; s.actT = B[o + 4];
      if (r.draw === 'army') {
        if (r.gone) { s.alive = false; s.deadAt = -1e9; }
        else if (r.dead && s.alive) { s.alive = false; s.deadAt = cur.time; }
      }
      if (r.dead || r.gone) selected.delete(r.id);
      r.x = x0 + (B[o] - x0) * a; r.z = z0 + (B[o + 1] - z0) * a; r.yaw = B[o + 2]; r.moving = B[o + 5] > 0; r.y = M.walkY(r.x, r.z);
    }
    battle.time = cur.time;
    // the page's own people ride after the sim's units (their index moves only when the sim adds a unit)
    if (extras.length) { battle.soldiers = simSoldiers.concat(extras); for (let k = 0; k < extras.length; k++) extras[k].i = simSoldiers.length + k; }
    else battle.soldiers = simSoldiers;
    return a;
  }

  function drawMarks() {
    let nd = 0, nr = 0, nm = 0;
    for (const r of list) {
      if (!r || r.dead || r.gone) continue;
      const K = kinds[r.kind]; if (!K || K.marker === 'none') continue;
      const ci = r.seat === REBELS ? seatCol.length - 1 : r.seat;
      _m.makeTranslation(r.x, r.y + 0.05, r.z);
      _c.copy(seatCol[ci] || seatCol[0]);
      if (K.marker === 'ring') { marks.ring.setMatrixAt(nr, _m); marks.ring.setColorAt(nr, _c); nr++; }
      else { if (r.draw === 'wagon') _m.makeScale(2.4, 1, 2.4).setPosition(r.x, r.y + 0.05, r.z); marks.disc.setMatrixAt(nd, _m); marks.disc.setColorAt(nd, _c); nd++; }
      marks.rim.setMatrixAt(nm++, _m);
    }
    for (const [k, n] of [['disc', nd], ['ring', nr], ['rim', nm]]) { const m = marks[k]; m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }

  const api = {
    worker, list, byId, selected, army, battle, extras, groupOf,
    /** A page-side person drawn with the army (townsfolk): { troop, seat, x, z, yaw, act } — move it yourself each frame. */
    extra(troop, seat) { const s = { i: 0, id: -1, troop, g: groupOf(seat), x: 0, z: 0, px: 0, pz: 0, yaw: 0, act: 0, actT: 0, alive: true, look: (extras.length * 7919 + 13) & 65535, side: seat, hero: false, fled: false, burn: 0, deadAt: -1, fixed: true }; extras.push(s); return s; },
    dropExtra(s) { const k = extras.indexOf(s); if (k >= 0) extras.splice(k, 1); },
    on(f) { listeners.add(f); return () => listeners.delete(f); },
    async ready(progress = () => {}) {
      const got = new Promise(r => { ready = r; });
      const T0 = Object.fromEntries(Object.keys(tuning).map(k => [k, tuning[k]]));
      worker.postMessage({ t: 'init', spec, kinds, tuning: T0, seed: 1, data, ages });
      for (const st of seats) worker.postMessage({ t: 'seat', seat: { name: st.name, livery: st.livery, team: st.team, empire: !!st.empire } });
      const [r] = await Promise.all([got, army.prepare((t, p) => progress(t, p))]);
      return r;
    },
    async spawn(kind, n, x, z, seat = 0) { const m = await ask({ t: 'spawn', kind, n, x, z, seat }); return m.list.map(u => u.id); },
    async order(ids, x, z) { const m = await ask({ t: 'order', ids, x, z }); showOrder(m.order); return m.order; },
    /** An empire's order to the sim (build, line, chop, unpack, upgrade, age, train, econ, gate, pulldown) → { ok, reason, … } */
    async cmd(seat, msg) { const m = await ask({ t: 'cmd', seat, msg }); return m.res; },
    showOrder,
    stop(ids) { worker.postMessage({ t: 'stop', ids }); },
    setCell(i, j, what) { worker.postMessage({ t: 'cell', i, j, what }); },
    setGate(i, j, open) { worker.postMessage({ t: 'gate', i, j, open }); },
    tuning(values) { worker.postMessage({ t: 'tuning', values }); },
    pause(on) { worker.postMessage({ t: 'pause', on }); },
    probe: () => ask({ t: 'probe' }),
    update(dt) {
      const a = interp();
      if (cur) army.update(battle, a, dt);
      drawMarks();
      // rings under the selection, at the drawn feet
      let k = 0;
      for (const id of selected) { const r = byId.get(id); if (!r) continue; _m.makeTranslation(r.x, r.y + 0.08, r.z); if (r.draw === 'wagon') _m.makeScale(2.2, 1, 2.2).setPosition(r.x, r.y + 0.08, r.z); rings.setMatrixAt(k++, _m); }
      rings.count = k; rings.instanceMatrix.needsUpdate = true;
      // the order marker: a ring that closes in and an arrow that drops, the slots glowing, then all fade
      if (markT >= 0) {
        markT += dt;
        const life = tuning.markerSecs || 1.6, t = markT / life;
        if (t >= 1) { markT = -1; marker.visible = false; slots.count = 0; }
        else {
          marker.position.set(markAt[0], markAt[1] + 0.1, markAt[2]);
          const s = 1.6 - 0.6 * Math.min(1, t * 3); mRing.scale.setScalar(s);
          mArrow.position.y = 1.4 + 3 * Math.max(0, 1 - t * 4) + Math.sin(markT * 8) * 0.15;
          mRing.material.opacity = mArrow.material.opacity = 1 - t * t;
          slotMat.opacity = 0.7 * (1 - t);
          let q = 0; for (const [x, z] of slotList) { _m.makeTranslation(x, M.walkY(x, z) + 0.06, z); slots.setMatrixAt(q++, _m); if (q >= 1600) break; }
          slots.count = q; slots.instanceMatrix.needsUpdate = true;
        }
      }
    },
    /** Every unit's screen spot (feet and head) for selecting: project([x, y, z]) → [px, py, depth] | null. */
    points(project, height = 1.8) {
      const out = [];
      for (const r of list) {
        if (!r || r.dead || r.gone) continue;
        const f = project(r.x, r.y, r.z); if (!f) continue;
        const h = project(r.x, r.y + (r.draw === 'wagon' ? 3 : height), r.z);
        out.push({ id: r.id, kind: r.kind, seat: r.seat, x: f[0], y: f[1], top: h ? h[1] : f[1], depth: f[2] });
      }
      return out;
    },
    stats: () => ({ units: list.filter(r => r && !r.dead && !r.gone).length, simMs, ...army.stats() }),
  };
  return api;
}
