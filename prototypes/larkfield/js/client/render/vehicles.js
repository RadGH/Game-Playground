// Larkfield — vehicles in the world (PLAN §5.3, §7 Round 3 "Lead"; helper V's notes in agent/larkfield-checklist.md V3):
// every vehicle, trailer, attachment and crate the sim's snapshot lists (s.d.vehicles / trailers / crates), drawn with
// the Vehicle Kit (vehiclekit/js/kit.js: one atlas, one material for all of them). Positions are DRAWN ones: your own
// vehicle comes from the app's prediction (stepVehicle at 1/30 s, blended), everyone else's is eased onto the snapshot
// (no teleports); a trailer follows the DRAWN hitch each frame (followTrailer — rules 28 / 51).
//
// Looks: wheels roll by the metres moved, front wheels and the steering wheel turn, an attachment lowers and spins while
// it works, mud rises from the sills (snapshot `mud`, set by the sim after rain), the paint is the save's colour.
// Lights: at dusk / night and in rain or fog the headlamps glow and throw two warm pools on the ground ahead (additive
// decals, also written into the lamp-light mask so the ground under them keeps its day colours — like the street lamps);
// the tail lamps glow red at night and brighter while braking; the reverse lamps while reversing.
//
//   const V = createVehicles(scene, { heightAt, style, mask })        mask = the lamps' mask scene (lamps.mask)
//   V.sync(snap, drawn)       drawn = { [vehicleId]: { pos, yaw, steer?, speed? } } — the app's predicted own vehicle
//   V.update(dt, { lights: 0..1 (dark / rain / fog), t })
//   V.seatWorld(vehicleId, seat) → { at: [x, y, z] (the hip point), yaw } | null       the seated person's spot
//   V.near([x, z], r) → [{ id, kind, d, seats, speed }]                                 Get in / Hitch for the context button
//   V.drawnOf(id) → { pos, yaw } · V.stats
import * as THREE from 'three';
import { buildModel, setLook, animateModel, vehicleMaterial } from '../../../../../vehiclekit/js/kit.js';
import { modelSpec } from '../../../../../vehiclekit/js/spec.js';
import { followTrailer, trailerSpec } from '../../sim/trailer.js';

/** the sim's vehicle kind → the Vehicle Kit model (data/vehicles.json look.art; a tractor with the cab upgrade = look.cab) */
export function artOf(data, kind, v = {}) {
  const row = data?.vehicles?.[kind] || data?.implements?.[kind] || null;
  const look = row?.look || {};
  if (v.cab && look.cab) return look.cab;
  return look.art || kind;
}

function radial(size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [t, a] of [[0, 1], [0.5, 0.55], [0.85, 0.12], [1, 0]]) g.addColorStop(t, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const ease = (a, b, k) => a + (b - a) * k;
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

export function createVehicles(scene, { data = {}, heightAt = () => 0, style = null, mask = null } = {}) {
  const root = new THREE.Group(); root.name = 'vehicles'; scene.add(root);
  const styled = o => { style?.(o); return o; };
  const V = new Map();          // id → { id, kind, model, spec, pos, yaw, steer, speed, implement, impl, lamps, mud, paint, seen }
  const TR = new Map();         // trailer id → { id, kind, model, pos, yaw }
  // the lamp looks: one pool texture, one material for the warm pools, one for the mask copy
  const poolTex = radial(64);
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: '#ffbe6e', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, fog: false });
  poolMat.userData.bsSkip = true;
  const maskMat = new THREE.MeshBasicMaterial({ map: poolTex, color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, fog: false });
  const poolGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const headMat = new THREE.MeshBasicMaterial({ color: '#fff2d0', fog: false }); headMat.userData.bsSkip = true;
  const tailMat = new THREE.MeshBasicMaterial({ color: '#ff3020', fog: false }); tailMat.userData.bsSkip = true;
  const revMat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }); revMat.userData.bsSkip = true;
  const lampGeo = new THREE.BoxGeometry(0.2, 0.14, 0.06);
  const maskRoot = new THREE.Group(); maskRoot.name = 'headlight mask'; mask?.add(maskRoot);
  let lightsNow = 0;

  function lampsFor(rec) {
    const L = rec.model.userData.sockets?.lamps; if (!L) return null;
    const out = { head: [], tail: [], rev: [], pools: [], maskPools: [] };
    const frame = rec.model.userData.holder || rec.model;
    for (const p of L.head || []) { const m = new THREE.Mesh(lampGeo, headMat); m.position.set(...p); m.visible = false; frame.add(m); out.head.push(m); }
    for (const p of L.tail || []) { const m = new THREE.Mesh(lampGeo, tailMat); m.position.set(...p); m.visible = false; frame.add(m); out.tail.push(m); }
    for (const p of L.reverse || []) { const m = new THREE.Mesh(lampGeo, revMat); m.position.set(...p); m.visible = false; frame.add(m); out.rev.push(m); }
    // two pools ahead of the headlamps: long ovals, 4–11 m out (decals: placed on the ground every frame)
    for (let i = 0; i < Math.min(2, (L.head || []).length); i++) {
      const pm = new THREE.Mesh(poolGeo, poolMat); pm.renderOrder = 4; pm.frustumCulled = false; pm.name = 'headlight pool'; root.add(pm); out.pools.push(pm);
      const mm = new THREE.Mesh(poolGeo, maskMat); mm.frustumCulled = false; maskRoot.add(mm); out.maskPools.push(mm);
    }
    return out;
  }
  function fitImplement(rec, kind) {
    if (rec.impl) { rec.model.userData.holder.remove(rec.impl); rec.impl = null; }
    rec.implKind = kind || null;
    if (!kind) return;
    try {
      const art = artOf(data, kind);
      const m = buildModel(art); m.name = 'implement ' + kind;
      const S = rec.model.userData.sockets, at = art === 'snow_plough' ? S.front : S.mount;
      if (at) m.position.set(...at);
      rec.model.userData.holder.add(styled(m)); rec.impl = m;
    } catch (e) { console.warn('[larkfield] implement', kind, e?.message); }
  }
  function make(v) {
    const art = artOf(data, v.kind, v);
    let model;
    try { model = buildModel(art, { paint: v.paint || undefined, mud: v.mud || 0 }); } catch (e) { console.warn('[larkfield] vehicle', v.kind, e?.message); return null; }
    model.name = 'vehicle ' + v.id;
    model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    styled(model); root.add(model);
    const rec = { id: v.id, kind: v.kind, art, model, spec: modelSpec(art), pos: v.pos.slice(), yaw: v.yaw, steer: 0, speed: 0, mud: v.mud || 0, paint: v.paint, implKind: null, impl: null, lowered: 0 };
    rec.lamps = lampsFor(rec);
    return rec;
  }
  function makeTrailer(t) {
    const art = artOf(data, t.kind);
    let model;
    try { model = buildModel(art); } catch (e) { console.warn('[larkfield] trailer', t.kind, e?.message); return null; }
    model.name = 'trailer ' + t.id; model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    styled(model); root.add(model);
    return { id: t.id, kind: t.kind, model, pos: t.pos.slice(), yaw: t.yaw, spec: trailerSpec(data, t.kind) };
  }
  function drop(rec) {
    root.remove(rec.model);
    for (const p of rec.lamps?.pools || []) root.remove(p);
    for (const p of rec.lamps?.maskPools || []) maskRoot.remove(p);
  }

  // crates: one small wooden box per crate (in a bed slot, on the ground or carried), instanced
  const crateGeo = new THREE.BoxGeometry(0.5, 0.34, 0.4); crateGeo.translate(0, 0.17, 0);
  const crateMat = new THREE.MeshLambertMaterial({ color: '#b9874f' }); crateMat.userData.kind = 'prop';
  const crates = new THREE.InstancedMesh(crateGeo, crateMat, 64); crates.name = 'crates'; crates.count = 0; crates.frustumCulled = false; crates.castShadow = true;
  root.add(styled(crates));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  let crateList = [];

  const api = {
    root,
    sync(snap, drawn = {}) {
      const seen = new Set();
      for (const v of snap?.vehicles || []) {
        seen.add(v.id);
        let rec = V.get(v.id);
        if (rec && rec.art !== artOf(data, v.kind, v)) { drop(rec); V.delete(v.id); rec = null; }
        if (!rec) { rec = make(v); if (!rec) continue; V.set(v.id, rec); }
        rec.snap = v;
        rec.own = drawn[v.id] || null;
        if ((v.paint || null) !== (rec.paint || null)) { rec.paint = v.paint; setLook(rec.model, { paint: v.paint || undefined }); }
        if (Math.abs((v.mud || 0) - rec.mud) > 0.04) { rec.mud = v.mud || 0; setLook(rec.model, { mud: rec.mud }); if (rec.impl) setLook(rec.impl, { mud: rec.mud }); }
        const ik = v.implement?.kind || null;
        if (ik !== rec.implKind) fitImplement(rec, ik);
      }
      for (const [id, rec] of V) if (!seen.has(id)) { drop(rec); V.delete(id); }
      const tseen = new Set();
      for (const t of snap?.trailers || []) {
        tseen.add(t.id);
        let rec = TR.get(t.id);
        if (!rec) { rec = makeTrailer(t); if (!rec) continue; TR.set(t.id, rec); }
        rec.snap = t;
      }
      for (const [id, rec] of TR) if (!tseen.has(id)) { root.remove(rec.model); TR.delete(id); }
      crateList = snap?.crates || [];
    },
    update(dt, { lights = 0, dark = lights, t = 0 } = {}) {
      lightsNow = lights;
      const k = Math.min(1, dt * 8);
      for (const rec of V.values()) {
        const s = rec.snap; if (!s) continue;
        const prev = rec.pos.slice();
        if (rec.own) { rec.pos = rec.own.pos.slice(); rec.yaw = rec.own.yaw; rec.steer = ease(rec.steer, rec.own.steer ?? s.steer ?? 0, k); rec.speed = rec.own.speed ?? s.speed; }
        else if (Math.hypot(s.pos[0] - rec.pos[0], s.pos[2] - rec.pos[2]) > 10) { rec.pos = s.pos.slice(); rec.yaw = s.yaw; }
        else { rec.pos = [ease(rec.pos[0], s.pos[0], k), s.pos[1], ease(rec.pos[2], s.pos[2], k)]; rec.yaw += wrap(s.yaw - rec.yaw) * k; rec.steer = ease(rec.steer, s.steer || 0, k); rec.speed = s.speed; }
        const y = heightAt(rec.pos[0], rec.pos[2]);
        rec.model.position.set(rec.pos[0], y, rec.pos[2]);
        rec.model.rotation.set(0, 0, 0); rec.model.rotation.y = rec.yaw;
        rec.model.rotateX(-(s.pitch || 0)); rec.model.rotateZ(s.roll || 0);
        // wheels roll by the drawn metres (signed by which way it goes)
        const moved = Math.hypot(rec.pos[0] - prev[0], rec.pos[2] - prev[2]), fwd = (rec.pos[0] - prev[0]) * Math.sin(rec.yaw) + (rec.pos[2] - prev[2]) * Math.cos(rec.yaw);
        rec.lowered = ease(rec.lowered, s.implement?.lowered ? 1 : 0, Math.min(1, dt * 4));
        animateModel(rec.model, { roll: moved < 5 ? Math.sign(fwd) * moved : 0, steer: rec.steer });
        if (rec.impl) animateModel(rec.impl, { lowered: rec.lowered, spin: s.implement?.lowered && Math.abs(rec.speed) > 0.05 ? dt * 6 : 0 });
        // lamps
        const L = rec.lamps; if (!L) continue;
        const on = lights > 0.05 && rec.kind !== 'bicycle' && s.seats?.[0] != null;     // only with someone at the wheel
        for (const m of L.head) m.visible = on;
        for (const m of L.tail) { m.visible = on || !!s.brake; m.scale.setScalar(s.brake ? 1.25 : 1); }
        for (const m of L.rev) m.visible = !!s.rev;
        const heads = rec.model.userData.sockets.lamps.head || [];
        L.pools.forEach((p, i) => {
          const h = heads[i]; if (!h) return;
          // a long warm oval 7 m ahead of each lamp, a little outward
          const lx = h[0] * 1.3, lz = h[2] + 4.2, c = Math.cos(rec.yaw), sn = Math.sin(rec.yaw);
          const wx = rec.pos[0] + lx * c + lz * sn, wz = rec.pos[2] - lx * sn + lz * c;
          for (const mm of [p, L.maskPools[i]]) {
            mm.visible = on;
            mm.position.set(wx, heightAt(wx, wz) + 0.08, wz); mm.rotation.set(0, rec.yaw, 0); mm.scale.set(2.4, 1, 6);
          }
        });
      }
      // the pools only show against the dark: by day in the rain the lamps glow and the pools all but vanish
      poolMat.opacity = 0.2 * lights * dark; maskMat.opacity = Math.min(1, lights * dark * 1.2);
      headMat.color.setRGB(1, 0.95, 0.82).multiplyScalar(0.6 + 5.5 * lights);       // past the pixel pass's threshold in the dark
      tailMat.color.setRGB(1, 0.19, 0.12).multiplyScalar(0.8 + 2.4 * lights);
      // trailers: hitched ones follow the DRAWN hitch every frame; loose ones sit where the snapshot says
      for (const tr of TR.values()) {
        const s = tr.snap; if (!s) continue;
        const tow = s.hitchedTo ? V.get(s.hitchedTo) : null;
        if (tow && tr.spec) {
          const H = tow.model.userData.sockets?.hitch, c = Math.cos(tow.yaw), sn = Math.sin(tow.yaw);
          const hitch = H ? [tow.pos[0] + H[0] * c + H[2] * sn, tow.pos[2] - H[0] * sn + H[2] * c] : [tow.pos[0], tow.pos[2]];
          const g = { kind: tr.kind, pos: tr.pos.slice(), yaw: tr.yaw };
          try { followTrailer(g, tr.spec, hitch, tow.yaw, 80 * Math.PI / 180); tr.pos = g.pos; tr.yaw = g.yaw; } catch { tr.pos = s.pos.slice(); tr.yaw = s.yaw; }
        } else { tr.pos = s.pos.slice(); tr.yaw = s.yaw; }
        const prev = tr.model.position.clone();
        tr.model.position.set(tr.pos[0], heightAt(tr.pos[0], tr.pos[2]), tr.pos[2]); tr.model.rotation.set(0, tr.yaw, 0);
        const moved = tr.model.position.distanceTo(prev);
        animateModel(tr.model, { roll: moved < 5 ? moved : 0 });
      }
      // crates: in a bed slot (the holder's DRAWN pose), on the ground, or carried in front of a person (app sets at)
      let n = 0;
      for (const c of crateList) {
        if (n >= 64) break;
        let at = null, yaw = 0;
        if (c.in) {
          const h = V.get(c.in.vehicle) || TR.get(c.in.vehicle);
          const slots = h?.model.userData.sockets?.bed?.slots;
          const sl = slots?.[c.in.slot];
          if (h && sl) { h.model.updateMatrixWorld(); v3.set(sl[0], sl[1], sl[2]).applyMatrix4(h.model.matrixWorld); at = [v3.x, v3.y, v3.z]; yaw = h.yaw; }
        } else if (c.at) at = [c.at[0], heightAt(c.at[0], c.at[2] ?? c.at[1]), c.at[2] ?? c.at[1]];
        else if (c.drawnAt) at = c.drawnAt;
        if (!at) continue;
        crates.setMatrixAt(n++, m4.compose(v3.set(at[0], at[1], at[2]), q.setFromAxisAngle(up, yaw), one));
      }
      crates.count = n; crates.instanceMatrix.needsUpdate = true;
      void t;
    },
    seatWorld(id, seat = 0) {
      const rec = V.get(id); if (!rec) return null;
      const S = rec.model.userData.sockets?.seats?.[seat]; if (!S) return null;
      rec.model.updateMatrixWorld();
      v3.set(...S.at).applyMatrix4(rec.model.matrixWorld);
      return { at: [v3.x, v3.y, v3.z], yaw: rec.yaw + (S.yaw || 0), pose: S.pose };
    },
    near(p, r = 3) {
      const out = [];
      for (const rec of V.values()) {
        const s = rec.snap; if (!s) continue;
        // distance to the body's box (not its centre): a long truck is reachable from its door
        const c = Math.cos(rec.yaw), sn = Math.sin(rec.yaw), dx = p[0] - rec.pos[0], dz = p[1] - rec.pos[2];
        const lx = dx * c - dz * sn, lz = dx * sn + dz * c, d = rec.model.userData.dims || {};
        const hw = (d.width || 2) / 2, hl = (d.length || 4) / 2;
        const ex = Math.max(0, Math.abs(lx) - hw), ez = Math.max(0, Math.abs(lz) - hl), dd = Math.hypot(ex, ez);
        if (dd <= r) out.push({ id: rec.id, kind: rec.kind, d: dd, seats: s.seats, speed: s.speed, trailer: s.trailer, implement: s.implement, pos: rec.pos.slice() });
      }
      return out.sort((a, b) => a.d - b.d);
    },
    trailersNear(p, r = 4) { const out = []; for (const t of TR.values()) { const d = Math.hypot(t.pos[0] - p[0], t.pos[2] - p[1]); if (d <= r && !t.snap?.hitchedTo) out.push({ id: t.id, kind: t.kind, d }); } return out.sort((a, b) => a.d - b.d); },
    drawnOf(id) { const r = V.get(id); return r ? { pos: r.pos.slice(), yaw: r.yaw } : null; },
    get list() { return [...V.values()].map(r => ({ id: r.id, kind: r.kind, pos: r.pos.map(x => +x.toFixed(2)), yaw: +r.yaw.toFixed(2), implement: r.implKind, mud: r.mud, lit: lightsNow > 0.05 })); },
    get stats() { return { vehicles: V.size, trailers: TR.size, crates: crates.count, lights: +lightsNow.toFixed(2) }; },
    warm() { return vehicleMaterial(); },
  };
  return api;
}
