// Farhaul — the nodes and the scanner drawn in the world (H12). The sim owns the rules (js/sim/nodes.js); this draws:
//   • every node within node.viewRadius as its Biome Kit piece (by kind and purity: biomekit/js/props/nodes.js), sat on the
//     lowest ground under its footprint (a pool: its rim and skirt cover a gentle slope); trees, shrubs, grass and small
//     rocks keep off it through a Realm Kit 'clear' patch per node (js/sim/roads.js editList)
//   • the slow bubble of an oil seep (a few domes of oil swelling and popping on its pool, BK.POOL_Y over its seat)
//   • the scanner's pulse: a ring of light running out over the ground at scanner.ringSpeed (its band follows the land:
//     from under the ground to over head height at the world grid's height at every point round it), a beam of light over
//     every node it passes (and a ping), fading
//   • colliders for the walker and the vehicles (the measured outlines of the solid pieces)
//
//   const nodes = createNodes({ THREE, world, data, tune, BK })
//   nodes.set(list)                    the world's nodes (state.world.nodes)
//   nodes.update(dt, x, z)             every frame
//   nodes.near(x, z, reach) → { node, dist } | null       the node whose edge is within reach
//   nodes.colliders(x, z, r) → [[x, z, radius]]
//   nodes.pulse({ at, radius, seen, from })               start a ring (seen = node ids the sim says it reaches)
//   nodes.pulses                        the rings running now ({ at, radius, r, from }) — the map draws them too
//   nodes.drawn                         how many pieces are drawn

const BUBBLES = 10;

export function createNodes({ THREE, world, data, tune, BK }) {
  const realm = world.realm, group = new THREE.Group(); group.name = 'farhaul nodes'; world.scene.add(group);
  let list = [], built = null, builtKey = '', frame = 0;
  const pieceOf = n => data.nodes.kinds[n.kind].pieces[n.purity];
  const lookOf = n => { let h = 0; for (const c of n.id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 3; };

  /** Where a node's piece stands: the lowest ground under its footprint (pools: the ground at the middle). */
  function seat(n) {
    const P = pieceOf(n), r = P.width / 2, K = data.nodes.kinds[n.kind];
    const mid = realm.groundAt(n.at[0], n.at[2]);
    let lo = mid;
    for (let a = 0; a < 10; a++) lo = Math.min(lo, realm.groundAt(n.at[0] + Math.cos(a / 10 * 6.2832) * r * (K.work === 'fill' ? 0.92 : 0.75), n.at[2] + Math.sin(a / 10 * 6.2832) * r * (K.work === 'fill' ? 0.92 : 0.75)));
    // a pool's mound ends in a skirt 0.17 m under its foot: no gap on the low side, its rim never buried on the high one
    if (K.work === 'fill') return Math.min(mid, lo + 0.12);
    return lo - 0.05;
  }
  const seats = new Map();
  function rebuild(x, z) {
    const R = tune('node.viewRadius');
    const near = list.filter(n => Math.hypot(n.at[0] - x, n.at[2] - z) < R);
    const key = near.map(n => n.id).join(',');
    if (key === builtKey) return;
    builtKey = key;
    built?.dispose();
    const items = near.map(n => {
      if (!seats.has(n.id)) seats.set(n.id, seat(n));
      const P = pieceOf(n);
      return { kind: P.prop, x: n.at[0], y: seats.get(n.id), z: n.at[2], rot: n.yaw, scale: P.width / BK.PROPS.kinds[P.prop].ref, look: lookOf(n) };
    });
    built = BK.buildProps(items, { quality: world.quality === 'low' ? 'low' : 'medium', wind: world.wind });
    group.add(built.group);
  }

  // ------------------------------------------------------------------ an oil seep's bubble
  const bubGeo = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const bubMat = new THREE.MeshStandardMaterial({ color: 0x2c2238, roughness: 0.18, metalness: 0.2, emissive: 0x1a1226 });
  const bubbles = new THREE.InstancedMesh(bubGeo, bubMat, BUBBLES); bubbles.count = 0; bubbles.frustumCulled = false; bubbles.name = 'oil bubbles';
  group.add(bubbles);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  function updateBubbles(t, x, z) {
    let k = 0;
    for (const n of list) {
      if (n.kind !== 'oil' || Math.hypot(n.at[0] - x, n.at[2] - z) > 80) continue;
      const R = pieceOf(n).width / 2, y0 = (seats.get(n.id) ?? n.at[1]) + BK.POOL_Y - 0.02;
      for (let b = 0; b < 3 && k < BUBBLES; b++) {
        const ph = ((t / 3.2) + b / 3 + n.at[0] * 0.013) % 1, a = b * 2.1 + n.yaw, d = R * 0.22 * b;
        const size = ph < 0.85 ? 0.05 + 0.28 * ph : 0.3 * (1 - (ph - 0.85) / 0.15);
        m4.compose(v.set(n.at[0] + Math.cos(a) * d, y0, n.at[2] + Math.sin(a) * d), q, s.set(size, size * 0.8, size));
        bubbles.setMatrixAt(k++, m4);
      }
    }
    bubbles.count = k; bubbles.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------ the scanner's ring and the beams over what it finds
  const SEG = 160;
  // a wall of light, bright at the ground and fading upward (normal blending: it reads over bright grass and snow alike)
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, vertexColors: true });
  const pulses = [];
  function makeRing() {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array((SEG + 1) * 2 * 3), col = new Float32Array((SEG + 1) * 2 * 4), idx = [];
    for (let i = 0; i < SEG; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, b, c, b, d, c); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(idx);
    const m = new THREE.Mesh(g, ringMat.clone()); m.frustumCulled = false; m.renderOrder = 5; m.name = 'scanner ring';
    group.add(m);
    return m;
  }
  const beamGeo = new THREE.CylinderGeometry(0.5, 1.4, 40, 10, 1, true); beamGeo.translate(0, 20, 0);
  const beams = [];
  let audio = null;
  function ping(pitch = 1) {
    try {
      audio ||= new AudioContext();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.type = 'sine'; o.frequency.setValueAtTime(880 * pitch, t); o.frequency.exponentialRampToValueAtTime(1320 * pitch, t + 0.08);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.4);
    } catch { /* no sound on this device */ }
  }
  function beam(n, isNew) {
    const col = new THREE.Color(data.nodes.kinds[n.kind].colour);
    const m = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.position.set(n.at[0], seats.get(n.id) ?? n.at[1], n.at[2]); m.renderOrder = 6; m.name = 'scanner beam';
    group.add(m); beams.push({ m, t: 0, life: isNew ? 6 : 3.5 });
    ping(isNew ? 1.25 : 1);
  }

  function updateRings(dt) {
    const speed = tune('scanner.ringSpeed');
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.r = Math.min(p.radius, p.r + speed * dt);
      if (p.r >= p.radius) p.hold += dt;
      const fade = p.r >= p.radius ? Math.max(0, 1 - p.hold / 0.8) : 1;
      if (fade <= 0) { p.mesh.removeFromParent(); p.mesh.geometry.dispose(); p.mesh.material.dispose(); pulses.splice(i, 1); continue; }
      const pos = p.mesh.geometry.attributes.position, col = p.mesh.geometry.attributes.color;
      const c = new THREE.Color(p.from === 'hand' ? 0x5eeed2 : 0xf5bf74), k = fade * (0.6 + 0.4 * (1 - p.r / p.radius));
      for (let j = 0; j <= SEG; j++) {
        const a = j / SEG * Math.PI * 2, x = p.at[0] + Math.cos(a) * p.r, z = p.at[2] + Math.sin(a) * p.r;
        const h = realm.planH(x, z);
        pos.setXYZ(j * 2, x, h - 1.5, z); pos.setXYZ(j * 2 + 1, x, h + 4.5, z);
        col.setXYZW(j * 2, c.r, c.g, c.b, Math.min(1, 1.1 * k)); col.setXYZW(j * 2 + 1, c.r, c.g, c.b, 0.05 * k);
      }
      pos.needsUpdate = true; col.needsUpdate = true;
      // the nodes it has reached get their beam
      for (const id of p.seen) {
        if (p.done.has(id)) continue;
        const n = list.find(x => x.id === id); if (!n) { p.done.add(id); continue; }
        if (Math.hypot(n.at[0] - p.at[0], n.at[2] - p.at[2]) <= p.r) { p.done.add(id); beam(n, p.found.includes(id)); }
      }
    }
    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i]; b.t += dt;
      const f = Math.max(0, 1 - b.t / b.life);
      b.m.material.opacity = 0.55 * f; b.m.scale.set(1, 0.6 + 0.4 * Math.min(1, b.t * 3), 1);
      if (f <= 0) { b.m.removeFromParent(); b.m.material.dispose(); beams.splice(i, 1); }
    }
  }

  let time = 0;
  const api = {
    group,
    set(nodes) { list = nodes || []; builtKey = ''; },
    get list() { return list; },
    get drawn() { return built?.stats.props || 0; },
    get pulses() { return pulses; },
    update(dt, x, z) {
      time += dt;
      if (frame++ % 30 === 0) rebuild(x, z);
      updateBubbles(time, x, z);
      updateRings(dt);
    },
    near(x, z, reach) {
      let best = null, bd = Infinity;
      for (const n of list) {
        const d = Math.hypot(n.at[0] - x, n.at[2] - z) - n.r;
        if (d < reach && d < bd) { bd = d; best = n; }
      }
      return best ? { node: best, dist: Math.max(0, bd), y: seats.get(best.id) ?? best.at[1] } : null;
    },
    colliders(x, z, r) {
      const out = [];
      for (const n of list) {
        const P = pieceOf(n), K = BK.PROPS.kinds[P.prop];
        if (!K.solid || Math.hypot(n.at[0] - x, n.at[2] - z) > r + P.width) continue;
        const sc = P.width, c = Math.cos(n.yaw), sn = Math.sin(n.yaw);
        for (const [cx, cz, cr] of K.looks[lookOf(n)].cols) {
          // a prop's local (x, z) turned by its yaw the way three.js turns it about y
          out.push([n.at[0] + (cx * c + cz * sn) * sc, n.at[2] + (-cx * sn + cz * c) * sc, cr * sc]);
        }
      }
      return out;
    },
    pulse({ at, radius, seen = [], found = [], from = 'hand' }) {
      pulses.push({ at: [...at], radius, r: 0, hold: 0, seen, found, from, done: new Set(), mesh: makeRing(), startedAt: performance.now() });
      if (from === 'hand') ping(0.8);
    },
  };
  return api;
}
