// Farhaul — goods on the ground (felled logs, mined stone and ore, a full bag's overflow, goods dropped by hand) and the
// pick-up: a drop within pick-up reach flies to the settler and lands in the bag (design §5.1: "pick-ups fly to you
// within 3 m"). The sim owns the drops (js/sim/drops.js); this draws them and sends `pickup` when one arrives.
// Placeholder pictures until Icon Kit / item models (H18): a Biome Kit driftwood piece for a log, a Biome Kit stone for
// stone and ore (ore tinted rust).
//
//   const drops = createDrops({ THREE, scene, realm, tune, BK, wind, send, onFull })
//   drops.update(dt, walker, view)      every frame: draw, start flights, send pick-ups
//   drops.hold(ids)                      goods dropped by hand: left alone until the settler has walked away from them
//   drops.stats                          { drawn, flying }
const LOOK = {
  log: { kind: 'driftwood', size: 1.2, tone: '#b08a62' },
  stone: { kind: 'stone', size: 0.42, tone: '#d8d2c8' },
  iron_ore: { kind: 'stone', size: 0.42, tone: '#b4704c' },
  other: { kind: 'stone', size: 0.36, tone: '#c9c2a8' },
};
const MAX = 96;

export function createDrops({ THREE, scene, realm, tune, BK, wind = null, send, onFull = () => {} }) {
  const meshes = {};
  for (const kind of new Set(Object.values(LOOK).map(l => l.kind))) {
    const P = BK.PROPS.kinds[kind];
    const geo = BK.propGeometry(kind, { look: 1, lod: 1 }).geometry;
    const m = new THREE.InstancedMesh(geo, BK.kitMaterials({ wind })[P.material], MAX);
    geo.setAttribute('aSM', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2));
    m.castShadow = true; m.receiveShadow = true; m.count = 0; m.frustumCulled = false; m.name = 'farhaul drops ' + kind;
    meshes[kind] = { mesh: m, P, n: 0 };
    scene.add(m);
  }
  const fly = new Map();               // drop id → { x, y, z, t }
  const sent = new Set();              // pick-ups waiting for the sim's answer
  const noFit = new Map();             // drop id → the bag it did not fit in (tried again when the bag changes)
  const held = new Set();              // dropped by hand: not picked up again until you have walked away from it once
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), e = new THREE.Euler();
  const stats = { drawn: 0, flying: 0 };
  let t = 0;

  function spin(id) { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return (h % 628) / 100; }

  return {
    stats,
    /** Goods the player dropped by hand stay put until they walk away (no flying straight back into the bag). */
    hold(ids) { for (const id of ids) held.add(id); },
    update(dt, W, view) {
      t += dt;
      for (const k of Object.values(meshes)) k.n = 0;
      if (!view) return;
      const bagKey = JSON.stringify(view.me.bag) + JSON.stringify(view.me.belt);
      const reach = tune('reach.pickup'), speed = tune('pickup.flySpeed');
      const live = new Set();
      for (const d of view.drops) {
        live.add(d.id);
        const L = LOOK[d.item] || LOOK.other, M = meshes[L.kind];
        if (M.n >= MAX) continue;
        const gy = realm.groundAt(d.at[0], d.at[2]);
        let x = d.at[0], y = gy + 0.05, z = d.at[2];
        const dist = Math.hypot(W.x - x, W.z - z);
        if (noFit.has(d.id) && noFit.get(d.id) !== bagKey) noFit.delete(d.id);
        if (held.has(d.id) && dist > reach + 0.5) held.delete(d.id);
        const f = fly.get(d.id);
        if (!f && dist <= reach && !noFit.has(d.id) && !held.has(d.id) && !sent.has(d.id) && !view.me.dead) fly.set(d.id, { x, y, z, t: 0 });
        if (f) {
          // fly toward the settler's middle, a little arc up, faster as it goes
          f.t += dt;
          const tx = W.x, ty = W.y + 1.0, tz = W.z, dx = tx - f.x, dy = ty - f.y, dz = tz - f.z, l = Math.hypot(dx, dy, dz);
          const step = Math.min(l, speed * (0.6 + f.t * 2) * dt);
          if (l > 1e-3) { f.x += dx / l * step; f.y += dy / l * step + Math.sin(Math.min(1, f.t * 3) * Math.PI) * 0.6 * dt; f.z += dz / l * step; }
          x = f.x; y = f.y; z = f.z;
          if (l < 0.45 && !sent.has(d.id)) {
            sent.add(d.id);
            send('pickup', { drop: d.id }).then(events => {
              sent.delete(d.id); fly.delete(d.id);
              const r = events.find(ev => ev.type === 'refused');
              if (r) { noFit.set(d.id, bagKey); if (r.reason === 'bagFull') onFull(d.item); }
              else if (events.some(ev => ev.type === 'bagFull')) { noFit.set(d.id, JSON.stringify(view.me.bag)); onFull(d.item); }
            });
          }
          if (f.t > 4) fly.delete(d.id);      // stuck somewhere: let it fall back and try again
        }
        const sc = L.size / M.P.ref * (f ? Math.max(0.35, 1 - f.t * 0.8) : 1);
        e.set(L.kind === 'driftwood' ? 0 : spin(d.id), spin(d.id) + (f ? t * 6 : 0), 0);
        m4.compose(p.set(x, y, z), q.setFromEuler(e), s.setScalar(sc));
        M.mesh.setMatrixAt(M.n, m4);
        M.mesh.setColorAt(M.n, c.set(L.tone));
        M.n++;
      }
      for (const id of fly.keys()) if (!live.has(id)) fly.delete(id);
      for (const id of noFit.keys()) if (!live.has(id)) noFit.delete(id);
      for (const id of held) if (!live.has(id)) held.delete(id);
      stats.drawn = 0; stats.flying = fly.size;
      for (const k of Object.values(meshes)) {
        k.mesh.count = k.n; stats.drawn += k.n;
        k.mesh.instanceMatrix.needsUpdate = true;
        if (k.mesh.instanceColor) k.mesh.instanceColor.needsUpdate = true;
      }
    },
  };
}
