// Far Wilds F4 — how a hit FEELS (owner plan: "physics on impact: knockback, ragdolls, debris, lasting ground marks;
// phone budget"). Beside Oathwild's sim, never inside it:
//   * Weight — a thrown body flies by its weight: Oathwild's knock (js/rules/combat.js knockUnit) throws every body the
//     same; here the flight it set is scaled by the body's size and rank (a rat flies, an ogre slides, a boss barely
//     moves), and a heavy blow of yours that carries no knock of its own still shoves light bodies a little
//     (knockUnit, so the sim's own ground check stops it at walls, water and cliffs).
//   * Tumbles — a small monster killed by a big blow (a spell, a crit, your Ultimate, a blow worth more than it had
//     left) is thrown: its body flies on an arc away from the blow, turning over, bounces, skids and lies where it stops
//     (a code tumble on the dying body; no physics engine). At most `T.maxTumbles` at once.
//   * Debris — chunks of what was hit (stone, ice, bone, bark, cinders, crystal…) jump out and bounce on the ground:
//     one instanced mesh, a fixed pool, gravity + bounce + fade, nothing made while playing.
//   * Marks — scorch, frost, blood, cracks, poison, holy light, shadow and claw marks stay on the ground where spells
//     and big blows land and fade over half a minute: one instanced mesh of draped quads over a painted 4 × 4 atlas
//     (drawn in code), a fixed pool, oldest reused.
//   * Hit-stop and shake — Oathwild's spell-look already freezes the world a few hundredths of a second on your big hits
//     and shakes the camera; Graphics → Hit pause / Camera shake switch them (comfort). Kills, crits and Ultimates get a
//     longer pause here.
//   * Ultimates — a ring of force where it lands (everything near is thrown by its weight), a short slow motion, the
//     camera's view widens for a moment, a ring of cracks and a burst of debris.
// Graphics switches: Debris, Ground marks, Thrown bodies (tumbles), Hit pause, Camera shake; each is checked every time.
//
//   const IM = createImpacts({ app, P, THREE, scene, heightAt })
//   IM.knock(e) (before the body's flight is drawn)  IM.hit(e, row)  IM.death(e)  IM.pruned()  IM.ultimate(at, row)
//   IM.frame(dt) → world dt multiplier (slow motion)  IM.warm(ov)  IM.state()  IM.clear()
import { knockUnit } from '../../../oathwild/js/rules/combat.js';
import { weightK as weightOf, throwsBody, ultimatePush, bigBlow } from '../rules/feel.js';

const MARK_TILES = ['scorch', 'frost', 'blood', 'cracks', 'poison', 'holy', 'shadow', 'claw', 'char', 'arcane', 'nature', 'storm'];
const MARK_OF = { fire: 'scorch', ice: 'frost', lightning: 'storm', holy: 'holy', shadow: 'shadow', nature: 'nature', arcane: 'arcane', physical: 'cracks', poison: 'poison', blood: 'blood', bleed: 'blood' };
// debris colours by what is hit / by the element of the blow (hex)
const CHUNK = {
  stone: ['#7a6e60', '#5e5448', '#8c8270'], ice: ['#d8f2ff', '#a8dcff', '#eefaff'], bone: ['#e8dfc8', '#cfc4a4', '#b8ad8c'], bark: ['#6a4a2c', '#4e3620', '#7c5a38'],
  cinder: ['#ff7a2a', '#2a1a14', '#c8400e'], crystal: ['#c8a8ff', '#8a6ae0', '#e8d8ff'], flesh: ['#6a1a14', '#8a2a1c', '#4a100c'], slime: ['#7ae04a', '#4aa02a', '#a8f070'],
  holy: ['#fff2c0', '#ffd870', '#ffffff'], shadow: ['#2a1640', '#140c1c', '#5a3a80'], storm: ['#fff6b0', '#b8c0ff', '#ffffff'],
};
const CHUNK_OF_EL = { fire: 'cinder', ice: 'ice', lightning: 'storm', holy: 'holy', shadow: 'shadow', arcane: 'crystal', poison: 'slime', nature: 'bark' };
const FAMILY_CHUNK = { undead: 'bone', skeleton: 'bone', construct: 'stone', golem: 'stone', elemental: 'crystal', plant: 'bark', beast: 'flesh', humanoid: 'flesh', ooze: 'slime', spirit: 'crystal' };

export function createImpacts({ app, P, THREE, scene, heightAt }) {
  const T = { maxTumbles: 6, ...(app.T?.impact || {}) };
  const low = app.quality === 'low';
  const G = () => app.settings.gfx || {};
  const on = k => G()[k] !== false;
  const world = P.world, actors = P.actors;

  // ------------------------------------------------------------------ weight
  /** How far a body flies for a metre of push: small bodies more, big ones less, bosses hardly at all. */
  function weightK(u) {
    if (!u) return 1;
    return weightOf(sizeOf(u), u.fwBoss ? 'boss' : u.rank);
  }
  const sizeOf = u => { const A = actors.get(u.id); return (A?.height || 1.8) * (A?.baseScale || 1) * (u.fwScale || 1); };

  /** Oathwild threw a body: its flight is scaled by its weight (and the drawn throw with it). */
  function knock(e) {
    const u = world.units.get(e.who); if (!u || u.kind === 'player') return;
    const k = weightK(u);
    if (u.flight && Math.abs(k - 1) > 0.02) { u.flight.dx *= k; u.flight.dz *= k; }
    e.to = [e.from[0] + (e.to[0] - e.from[0]) * k, e.from[1] + (e.to[1] - e.from[1]) * k];
    if (k > 1.2) e.air = Math.min(0.6, (e.air || 0.3) * 1.25);
  }

  // ------------------------------------------------------------------ hits: a shove, debris, a mark, the pause
  const lastBlow = new Map();       // unit id → { from:[x,z], big, at, el, spell }
  function hit(e, row) {
    // (a body this blow killed has already left the sim: its drawn state still knows where it was)
    const t = world.units.get(e.to) || P.S.units.get(e.to)?.u, from = world.units.get(e.from) || P.S.units.get(e.from)?.u;
    if (!t || !from) return;
    const mine = e.from === 'hero', el = row?.element || e.element || 'physical';
    const big = bigBlow({ crit: e.crit, spell: e.spell, mult: row?.mult || 0, amount: e.amount, maxHp: t.maxHp || 1e9 });
    lastBlow.set(e.to, { from: [from.x, from.z], big, at: performance.now(), el, spell: e.spell || null, ult: !!(e.spell && e.spell === P.loadout?.ult) });
    if (!mine) return;
    // a heavy blow with no knock of its own still shoves a light body (its weight decides how far)
    if (big && t.alive && !row?.knock && t.kind === 'monster' && !t.flight) {
      const k = weightK(t);
      if (k >= 1) knockUnit(world, from, t, { push: e.crit ? 0.7 : 0.45 });   // (its 'knock' event comes back through knock(): the weight is laid on there)
    }
    const y = heightAt(t.x, t.z);
    if (on('debris')) chunks(t.x, y + Math.min(1.4, sizeOf(t) * 0.55), t.z, big ? (low ? 5 : 8) : (low ? 2 : 4), chunkKind(t, el), [t.x - from.x, t.z - from.z], big ? 1.2 : 0.8);
    if (on('marks') && e.spell && row && (row.shape === 'ground' || row.explode || row.shape === 'around' || row.radius)) {
      // one mark per spell per spot a moment (a storm's many ticks leave one, not fifty)
      const key = `${e.spell}|${Math.round(t.x / 3)}|${Math.round(t.z / 3)}`;
      if (!markedAt.has(key) || performance.now() - markedAt.get(key) > 4000) { markedAt.set(key, performance.now()); mark(t.x, t.z, MARK_OF[el] || 'cracks', Math.min(2.2, 0.8 + (row.radius || row.explode?.radius || 2) * 0.22)); }
    }
    if (e.crit && on('marks') && el === 'physical' && (t.fwBleeds ?? true)) mark(t.x, t.z, 'blood', 0.9);
    if (e.crit || big) pause(e.crit ? 0.07 : 0.045);
  }
  const markedAt = new Map();
  function chunkKind(u, el) {
    if (el && CHUNK_OF_EL[el] && el !== 'nature') return CHUNK_OF_EL[el];
    const def = world.rules?.data?.monsters?.monsters?.[u.defId] || {};
    return FAMILY_CHUNK[def.family] || FAMILY_CHUNK[def.kind] || (/golem|stone|rock/.test(u.defId || '') ? 'stone' : /skelet|bone|lich/.test(u.defId || '') ? 'bone' : /tree|treant|root/.test(u.defId || '') ? 'bark' : 'flesh');
  }

  // ------------------------------------------------------------------ deaths: tumbles
  const tumbling = [], pending = new Map(), skips = { noBlow: 0, small: 0, heavy: 0, off: 0, noBody: 0 };
  let thrown = 0;
  function death(e) {
    const u = P.S.units.get(e.who); if (!u?.hostile) return;
    const b = lastBlow.get(e.who); lastBlow.delete(e.who);
    if (!b || performance.now() - b.at > 600) { skips.noBlow++; return; }
    const uu = world.units.get(e.who);
    const k = weightK(uu || u.u);
    if (on('marks') && (b.el === 'physical' || b.el === 'blood') && k >= 1) mark(u.x, u.z, 'blood', 1.1 + Math.random() * 0.4);
    if (!on('tumble') || !throwsBody(b, k, !!u.info?.boss)) { skips[!(b.big || b.ult) ? 'small' : k < 1 ? 'heavy' : 'off']++; return; }
    const a = actors.get(e.who); if (!a?.root) { skips.noBody++; return; }
    pending.set(e.who, { a, from: b.from, k, ult: b.ult });
  }
  /** After the step's bodies went to the corpse list (play.js pruneUnits): their throws start. */
  function pruned() {
    for (const [id, p] of pending) {
      pending.delete(id);
      if (tumbling.length >= T.maxTumbles) tumbling.shift().done = true;
      const r = p.a.root, dx = r.position.x - p.from[0], dz = r.position.z - p.from[1], l = Math.hypot(dx, dz) || 1;
      const sp = (3.6 + Math.random() * 2.2) * Math.min(1.6, p.k) * (p.ult ? 1.5 : 1);
      const spin = (5 + Math.random() * 5) * (Math.random() < 0.5 ? -1 : 1);
      thrown++;
      tumbling.push({ a: p.a, vx: dx / l * sp, vz: dz / l * sp, vy: 3.8 + Math.random() * 2 + (p.ult ? 2 : 0), spin, ax: dz / l, az: -dx / l, rot: 0, t: 0, bounces: 0, rest: 0, done: false });
    }
  }
  function stepTumbles(dt) {
    for (let i = tumbling.length - 1; i >= 0; i--) {
      const f = tumbling[i], r = f.a.root;
      if (f.done || !r.parent) { tumbling.splice(i, 1); continue; }
      f.t += dt;
      if (f.rest > 0) {
        // landed: the body rights itself onto the ground over a moment (the death pose lies flat)
        f.rest -= dt; const k = Math.max(0, f.rest / 0.25);
        r.rotation.x = f.rx * k; r.rotation.z = f.rz * k;
        if (f.rest <= 0) { r.rotation.x = 0; r.rotation.z = 0; tumbling.splice(i, 1); }
        continue;
      }
      const nx = r.position.x + f.vx * dt, nz = r.position.z + f.vz * dt;
      const place = P.place;
      if (place && !place.walkable(nx, nz)) { f.vx *= -0.3; f.vz *= -0.3; } else { r.position.x = nx; r.position.z = nz; }
      f.vy -= 20 * dt; r.position.y += f.vy * dt;
      f.rot += f.spin * dt;
      r.rotation.x = f.ax * f.rot; r.rotation.z = f.az * f.rot;
      const gy = heightAt(r.position.x, r.position.z);
      if (r.position.y <= gy) {
        r.position.y = gy;
        if (Math.abs(f.vy) < 2.2 || f.bounces >= 2) {
          f.rest = 0.25; f.rx = r.rotation.x % (Math.PI * 2); f.rz = r.rotation.z % (Math.PI * 2);
          if (on('debris')) chunks(r.position.x, gy + 0.2, r.position.z, low ? 2 : 4, 'stone', [f.vx, f.vz], 0.6);
          continue;
        }
        f.vy = -f.vy * 0.32; f.vx *= 0.55; f.vz *= 0.55; f.spin *= 0.6; f.bounces++;
        if (on('debris')) chunks(r.position.x, gy + 0.2, r.position.z, low ? 2 : 3, 'stone', [f.vx, f.vz], 0.5);
      }
    }
  }

  // ------------------------------------------------------------------ debris: one instanced mesh, a fixed pool
  const NCH = low ? 72 : 140;
  const chGeo = new THREE.IcosahedronGeometry(0.11, 0);
  const chMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const chMesh = new THREE.InstancedMesh(chGeo, chMat, NCH);
  chMesh.name = 'fw debris'; chMesh.frustumCulled = false; chMesh.castShadow = false;
  chMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NCH * 3), 3);
  const chunk = Array.from({ length: NCH }, () => ({ live: false, x: 0, y: -9999, z: 0, vx: 0, vy: 0, vz: 0, s: 1, r: 0, rs: 0, life: 0 }));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E3 = new THREE.Euler(), Vp = new THREE.Vector3(), Vs = new THREE.Vector3(), C = new THREE.Color();
  const hide = i => { M.makeScale(0, 0, 0); chMesh.setMatrixAt(i, M); };
  for (let i = 0; i < NCH; i++) hide(i);
  scene.add(chMesh);
  let chNext = 0, chLive = 0;
  function chunks(x, y, z, n, kind, dir = [0, 0], power = 1) {
    const cols = CHUNK[kind] || CHUNK.stone;
    const dl = Math.hypot(dir[0], dir[1]) || 1;
    for (let k = 0; k < n; k++) {
      const i = chNext; chNext = (chNext + 1) % NCH;
      const c = chunk[i], a = Math.random() * Math.PI * 2, out = (1.5 + Math.random() * 2.5) * power;
      Object.assign(c, { live: true, x, y, z, vx: Math.cos(a) * out + dir[0] / dl * 2.2 * power, vz: Math.sin(a) * out + dir[1] / dl * 2.2 * power, vy: (2.5 + Math.random() * 3.5) * power, s: 0.5 + Math.random() * 0.7, r: Math.random() * 6, rs: (Math.random() - 0.5) * 18, life: 1.6 + Math.random() * 1.2, bounced: 0 });
      C.set(cols[k % cols.length]); chMesh.setColorAt(i, C);
    }
    chMesh.instanceColor.needsUpdate = true;
  }
  function stepChunks(dt) {
    chLive = 0;
    let moved = false;
    for (let i = 0; i < NCH; i++) {
      const c = chunk[i]; if (!c.live) continue;
      c.life -= dt;
      if (c.life <= 0) { c.live = false; hide(i); moved = true; continue; }
      chLive++;
      c.vy -= 16 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.r += c.rs * dt;
      const gy = heightAt(c.x, c.z) + 0.05;
      if (c.y < gy) { c.y = gy; if (c.vy < -1.2 && c.bounced < 2) { c.vy = -c.vy * 0.35; c.bounced++; } else c.vy = 0; c.vx *= 0.55; c.vz *= 0.55; c.rs *= 0.5; }
      const fade = Math.min(1, c.life / 0.5);
      Vp.set(c.x, c.y, c.z); Q.setFromEuler(E3.set(c.r, c.r * 0.7, c.r * 0.3)); Vs.setScalar(c.s * fade);
      M.compose(Vp, Q, Vs); chMesh.setMatrixAt(i, M); moved = true;
    }
    if (moved) chMesh.instanceMatrix.needsUpdate = true;
    chMesh.visible = chLive > 0;          // (no draw at all while nothing flies; visibility is not a shader change)
  }

  // ------------------------------------------------------------------ marks: draped quads on a painted atlas
  const NM = low ? 28 : 48, LIFE = 26, FADE = 9;
  const atlas = paintAtlas(THREE);
  const mkGeo = new THREE.PlaneGeometry(1, 1, 1, 1); mkGeo.rotateX(-Math.PI / 2);
  const aMark = new THREE.InstancedBufferAttribute(new Float32Array(NM * 3), 3);   // tile, alpha, heat (F5: a fresh burn glows, then cools)
  mkGeo.setAttribute('aMark', aMark);
  const mkMat = new THREE.ShaderMaterial({
    // (this three.js does not define USE_LOGDEPTHBUF for a ShaderMaterial by itself: the realm's log depth is asked for here,
    // and js/client/logdepth.js writes it — without it the marks sat behind the ground)
    defines: app.world?.view?.renderer?.capabilities?.logarithmicDepthBuffer ? { USE_LOGDEPTHBUF: '', USE_LOGARITHMIC_DEPTH_BUFFER: '' } : {},      // (C2: three r186 reads the second name)
    uniforms: { map: { value: atlas } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `attribute vec3 aMark; varying vec2 vUv; varying float vA; varying float vTile; varying float vHeat;
      void main() { vUv = uv; vA = aMark.y; vTile = aMark.x; vHeat = aMark.z; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vA; varying float vTile; varying float vHeat;
      void main() { vec2 cell = vec2(mod(vTile, 4.0), 3.0 - floor(vTile / 4.0)); vec4 c = texture2D(map, (vUv + cell) / 4.0); if (c.a * vA < 0.01) discard;
        // the painted orange of a burn (red well over blue) glows while the mark is fresh and cools to a dull brown
        float hot = smoothstep(0.08, 0.35, c.r - c.b) * step(0.25, c.r) * step(0.0, vHeat), h = max(vHeat, 0.0);
        vec3 col = mix(c.rgb, c.rgb * vec3(0.55, 0.42, 0.36), hot * (1.0 - h)) + c.rgb * hot * h * 1.6;
        gl_FragColor = vec4(col, c.a * vA); }`,
  });
  const mkMesh = new THREE.InstancedMesh(mkGeo, mkMat, NM);
  mkMesh.name = 'fw marks'; mkMesh.frustumCulled = false; mkMesh.renderOrder = 2;
  const marks = Array.from({ length: NM }, () => ({ live: false, life: 0 }));
  for (let i = 0; i < NM; i++) { M.makeScale(0, 0, 0); mkMesh.setMatrixAt(i, M); }
  scene.add(mkMesh);
  let mkNext = 0, mkLive = 0;
  const up = new THREE.Vector3(0, 1, 0), nrm = new THREE.Vector3(), Qr = new THREE.Quaternion();
  function mark(x, z, kind, size = 1.5, alpha = 0.9) {
    const tile = MARK_TILES.indexOf(kind); if (tile < 0) return;
    const i = mkNext; mkNext = (mkNext + 1) % NM;
    // the quad leans with the ground (four samples round it) and sits a hair over it
    const d = Math.max(0.6, size * 0.5), hx1 = heightAt(x + d, z), hx0 = heightAt(x - d, z), hz1 = heightAt(x, z + d), hz0 = heightAt(x, z - d);
    nrm.set(hx0 - hx1, 2 * d, hz0 - hz1).normalize();
    if (nrm.y < 0.6) return;                   // a wall or a cliff face: no mark
    Q.setFromUnitVectors(up, nrm); Qr.setFromAxisAngle(up, Math.random() * Math.PI * 2); Q.multiply(Qr);
    // (0.2 m over the ground the game stands on: the drawn ground and paving can sit a little above it; from the camera it lies flat)
    const y = Math.max(heightAt(x, z), (hx0 + hx1 + hz0 + hz1) / 4) + 0.12;
    Vp.set(x, y, z); Vs.set(size * 2, 1, size * 2);
    M.compose(Vp, Q, Vs); mkMesh.setMatrixAt(i, M); mkMesh.instanceMatrix.needsUpdate = true;
    const heat = kind === 'scorch' || kind === 'char' ? 1 : -1;   // (-1: not a burn, the shader leaves its colours alone)
    aMark.setXYZ(i, tile, alpha, heat); aMark.needsUpdate = true;
    marks[i] = { live: true, life: LIFE, tile, alpha, heat };
  }
  function stepMarks(dt) {
    mkLive = 0; let ch = false;
    for (let i = 0; i < NM; i++) {
      const m = marks[i]; if (!m.live) continue;
      m.life -= dt;
      if (m.life <= 0 || !on('marks')) { m.live = false; aMark.setY(i, 0); M.makeScale(0, 0, 0); mkMesh.setMatrixAt(i, M); mkMesh.instanceMatrix.needsUpdate = true; ch = true; continue; }
      mkLive++;
      if (m.life < FADE) { aMark.setY(i, (m.alpha ?? 0.9) * m.life / FADE); ch = true; }
      if (m.heat > 0) { m.heat = Math.max(0, m.heat - dt / 6); aMark.setZ(i, m.heat); ch = true; }
    }
    if (ch) aMark.needsUpdate = true;
    mkMesh.visible = mkLive > 0;
  }

  // ------------------------------------------------------------------ the pause, slow motion, the Ultimate's punch
  let stop = 0, slow = 0, slowK = 1, kick = 0;
  function pause(sec) { if (!on('hitStop')) return; stop = Math.max(stop, sec); }
  function ultimate(at, row) {
    const R = Math.max(5, (row?.radius || row?.explode?.radius || row?.place?.radius || 5) + 2.5);
    for (const u of world.units.values()) {
      if (u.kind !== 'monster' || !u.alive || u.fwAloft) continue;
      const d = Math.hypot(u.x - at[0], u.z - at[1]); if (d > R) continue;
      const k = weightK(u);
      knockUnit(world, { x: at[0], z: at[1], id: 'hero' }, u, { push: ultimatePush(R, d), down: k >= 1 ? 0.6 : 0.2 });
    }
    // F5 (lead's F4 note: the Ultimate left one huge flat black smear): a ring of cracks where it lands and three small
    // burns of its element round it, each turned at random, none overlapping the next
    if (on('marks')) { mark(at[0], at[1], 'cracks', Math.min(2.4, R * 0.3), 0.7); const a0 = Math.random() * 6.28; for (let i = 0; i < 3; i++) { const a = a0 + i / 3 * Math.PI * 2; mark(at[0] + Math.cos(a) * R * 0.55, at[1] + Math.sin(a) * R * 0.55, MARK_OF[row?.element] || 'scorch', 0.8 + Math.random() * 0.3, 0.8); } }
    if (on('debris')) { const y = heightAt(at[0], at[1]) + 0.3; for (let i = 0; i < 4; i++) chunks(at[0], y, at[1], low ? 5 : 9, i % 2 ? 'stone' : (CHUNK_OF_EL[row?.element] || 'stone'), [0, 0], 1.6); }
    pause(0.12);
    if (on('hitStop')) { slow = 0.45; slowK = 0.35; }
    kick = 1;
    if (app.settings.shake !== false) P.fx.kit?.shake?.(0.6);
    app.sfx('explosion.large');
  }
  const cam = () => app.world?.view?.camera;
  let fov0 = null;
  function frame(dt) {
    stepTumbles(dt); stepChunks(dt); stepMarks(dt);
    if (markedAt.size > 200) markedAt.clear();
    // (C4: a blow on a body that never fell — it walked off or slept — was remembered for good)
    if (lastBlow.size > 120) { const old = performance.now() - 10000; for (const [k, b] of lastBlow) if (b.at < old) lastBlow.delete(k); }
    // the view widens for a moment on an Ultimate (a projection change only)
    const c = cam();
    if (c && (kick > 0 || (fov0 != null && c.fov !== fov0))) {
      fov0 ??= c.fov;
      kick = Math.max(0, kick - dt * 1.6);
      c.fov = fov0 + 7 * Math.sin(Math.min(1, kick) * Math.PI) * (app.settings.shake !== false ? 1 : 0.4);
      if (kick <= 0) c.fov = fov0;
      c.updateProjectionMatrix();
    }
    let k = 1;
    if (stop > 0) { stop -= dt; k = 0.06; }
    else if (slow > 0) { slow -= dt; k = slowK + (1 - slowK) * (1 - Math.max(0, slow) / 0.45) ** 2; }
    return k;
  }
  async function warm(ov) {
    // both pools drawn once behind the loading screen (shown, far below the world) so their programs are built
    chunks(0, -500, 0, 1, 'stone'); mark(0, 0, 'scorch', 0.01);
    try { await ov.warm(chMesh, { hidden: false }); await ov.warm(mkMesh, { hidden: false }); } catch { /* a warm-up only */ }
    for (const c of chunk) c.live = false; for (let i = 0; i < NCH; i++) hide(i); chMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < NM; i++) { marks[i].live = false; aMark.setY(i, 0); M.makeScale(0, 0, 0); mkMesh.setMatrixAt(i, M); } aMark.needsUpdate = true; mkMesh.instanceMatrix.needsUpdate = true;
  }
  function clear() {
    for (const f of tumbling) { f.a.root.rotation.x = 0; f.a.root.rotation.z = 0; } tumbling.length = 0; pending.clear();
    for (const c of chunk) c.live = false; for (let i = 0; i < NCH; i++) hide(i); chMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < NM; i++) { marks[i].live = false; aMark.setY(i, 0); M.makeScale(0, 0, 0); mkMesh.setMatrixAt(i, M); } aMark.needsUpdate = true; mkMesh.instanceMatrix.needsUpdate = true;
  }
  return {
    knock, hit, death, pruned, ultimate, frame, warm, clear, weightK, mark, chunks, pause,
    state: () => ({ tumbling: tumbling.length, thrown, skips: { ...skips }, debris: chLive, marks: mkLive, stop: Math.max(0, stop), slow: Math.max(0, slow), pools: { debris: NCH, marks: NM } }),
    dispose() { scene.remove(chMesh); scene.remove(mkMesh); chGeo.dispose(); chMat.dispose(); mkGeo.dispose(); mkMat.dispose(); atlas.dispose(); },
  };
}

/** The marks' 4 × 4 atlas, painted in code (white-free, soft edges; alpha carries the shape). */
function paintAtlas(THREE) {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S * 4;
  const x = cv.getContext('2d');
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const cell = (i, draw) => { x.save(); x.translate((i % 4) * S, Math.floor(i / 4) * S); x.beginPath(); x.rect(0, 0, S, S); x.clip(); draw(); x.restore(); };
  const blot = (cx, cy, r, inner, outer) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, inner); g.addColorStop(1, outer); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
  const splats = (n, col, rmax) => { for (let k = 0; k < n; k++) { const a = rnd() * 7, d = rnd() * S * 0.36; blot(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, 4 + rnd() * rmax, col, 'rgba(0,0,0,0)'); } };
  /** A burn mark: r = its radius (share of the cell), licks = flame tongues at the edge, glow = how much hot crack */
  const burn = (r, licks, glow) => {
    const c = S / 2;
    // the scorched patch: warm browns, ragged at the edge (overlapping blots), never pure black
    for (let k = 0; k < 26; k++) { const a = rnd() * 6.28, d = rnd() * S * r * 0.55; blot(c + Math.cos(a) * d, c + Math.sin(a) * d, S * (0.12 + rnd() * 0.14), `rgba(${70 + rnd() * 24 | 0},${46 + rnd() * 14 | 0},${30 + rnd() * 10 | 0},0.4)`, 'rgba(60,38,24,0)'); }
    // pale ash in the middle (a burn is grey ash ringed with black char, not a black disc)
    blot(c, c, S * r * 0.5, 'rgba(132,122,112,0.42)', 'rgba(120,110,100,0)');
    // flame licks: thin dark tongues out from the edge
    for (let k = 0; k < licks; k++) { const a = k / licks * 6.28 + rnd() * 0.6, L = S * (r * 0.75 + rnd() * r * 0.35); x.save(); x.translate(c, c); x.rotate(a); const g = x.createLinearGradient(S * r * 0.3, 0, L, 0); g.addColorStop(0, 'rgba(36,22,14,0.55)'); g.addColorStop(1, 'rgba(36,22,14,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(S * r * 0.3, -S * 0.045); x.quadraticCurveTo(L * 0.8, -S * 0.02, L, 0); x.quadraticCurveTo(L * 0.8, S * 0.02, S * r * 0.3, S * 0.045); x.fill(); x.restore(); }
    // the charred rim: a darker ring just inside the edge
    const g = x.createRadialGradient(c, c, S * r * 0.45, c, c, S * r * 0.95); g.addColorStop(0, 'rgba(28,18,12,0)'); g.addColorStop(0.6, 'rgba(30,18,12,0.62)'); g.addColorStop(1, 'rgba(26,16,10,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    // grain: ash flecks and small burnt specks
    for (let k = 0; k < 140; k++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * S * r * 0.9; x.fillStyle = rnd() < 0.5 ? `rgba(150,140,128,${0.18 + rnd() * 0.25})` : `rgba(20,12,8,${0.25 + rnd() * 0.3})`; x.fillRect(c + Math.cos(a) * d, c + Math.sin(a) * d, 1 + rnd() * 2, 1 + rnd() * 2); }
    // hot cracks in the middle (orange: the shader makes them glow while fresh, then cool)
    x.lineCap = 'round';
    for (let k = 0; k < 5; k++) { let px = c, py = c, a = k / 5 * 6.28 + rnd() * 0.7; x.strokeStyle = `rgba(255,${120 + rnd() * 50 | 0},40,${glow})`; x.lineWidth = 1.6 + rnd() * 1.4; x.beginPath(); x.moveTo(px, py); for (let st = 0; st < 4; st++) { a += (rnd() - 0.5) * 1.1; px += Math.cos(a) * S * r * 0.16; py += Math.sin(a) * S * r * 0.16; x.lineTo(px, py); } x.stroke(); }
    blot(c, c, S * r * 0.22, `rgba(255,140,50,${glow * 0.45})`, 'rgba(255,120,40,0)');
  };
  const cracks = (col, w, n) => { x.strokeStyle = col; x.lineCap = 'round'; for (let k = 0; k < n; k++) { let px = S / 2, py = S / 2, a = k / n * 6.28 + rnd() * 0.5; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); for (let s = 0; s < 6; s++) { a += (rnd() - 0.5) * 0.9; px += Math.cos(a) * S * 0.07; py += Math.sin(a) * S * 0.07; x.lineTo(px, py); } x.stroke(); } };
  // 0 scorch (F5: a burn, not a black disc — scorched brown ground broken up by grain, a darker charred rim with ragged
  // flame licks, ash flecks, and glowing orange cracks in the middle that the shader cools as the mark ages)
  cell(0, () => burn(0.44, 7, 0.55));
  // 1 frost
  cell(1, () => { blot(S / 2, S / 2, S * 0.47, 'rgba(220,244,255,0.75)', 'rgba(180,220,255,0)'); x.strokeStyle = 'rgba(255,255,255,0.8)'; x.lineWidth = 2; for (let k = 0; k < 12; k++) { const a = k / 12 * 6.28; x.beginPath(); x.moveTo(S / 2, S / 2); x.lineTo(S / 2 + Math.cos(a) * S * 0.42, S / 2 + Math.sin(a) * S * 0.42); x.stroke(); } splats(10, 'rgba(255,255,255,0.5)', 6); });
  // 2 blood (dark, small)
  cell(2, () => { splats(9, 'rgba(70,6,10,0.85)', 16); blot(S / 2, S / 2, S * 0.2, 'rgba(60,4,8,0.9)', 'rgba(60,4,8,0)'); });
  // 3 cracks
  cell(3, () => { blot(S / 2, S / 2, S * 0.3, 'rgba(30,22,16,0.45)', 'rgba(30,22,16,0)'); cracks('rgba(20,14,10,0.9)', 3, 7); cracks('rgba(20,14,10,0.6)', 1.5, 9); });
  // 4 poison
  cell(4, () => { blot(S / 2, S / 2, S * 0.45, 'rgba(60,120,30,0.7)', 'rgba(40,90,20,0)'); splats(12, 'rgba(120,220,70,0.55)', 10); });
  // 5 holy light (soft gold ring)
  cell(5, () => { const g = x.createRadialGradient(S / 2, S / 2, S * 0.2, S / 2, S / 2, S * 0.48); g.addColorStop(0, 'rgba(255,230,150,0.0)'); g.addColorStop(0.6, 'rgba(255,220,120,0.7)'); g.addColorStop(1, 'rgba(255,220,120,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); blot(S / 2, S / 2, S * 0.18, 'rgba(255,250,220,0.6)', 'rgba(255,240,200,0)'); });
  // 6 shadow stain
  cell(6, () => { blot(S / 2, S / 2, S * 0.48, 'rgba(24,10,40,0.85)', 'rgba(24,10,40,0)'); splats(8, 'rgba(70,30,110,0.5)', 12); });
  // 7 claw (three rakes)
  cell(7, () => { x.strokeStyle = 'rgba(40,10,10,0.85)'; x.lineCap = 'round'; for (let k = -1; k <= 1; k++) { x.lineWidth = 6; x.beginPath(); x.moveTo(S * 0.2, S * 0.5 + k * 18 - 20); x.quadraticCurveTo(S * 0.5, S * 0.5 + k * 18, S * 0.82, S * 0.5 + k * 18 + 22); x.stroke(); } });
  // 8 char (a smaller, hotter burn)
  cell(8, () => burn(0.36, 5, 0.85));
  // 9 arcane (rune ring)
  cell(9, () => { x.strokeStyle = 'rgba(180,120,255,0.75)'; x.lineWidth = 3; x.beginPath(); x.arc(S / 2, S / 2, S * 0.38, 0, 7); x.stroke(); x.lineWidth = 2; x.beginPath(); x.arc(S / 2, S / 2, S * 0.28, 0, 7); x.stroke(); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.28; x.beginPath(); x.moveTo(S / 2 + Math.cos(a) * S * 0.28, S / 2 + Math.sin(a) * S * 0.28); x.lineTo(S / 2 + Math.cos(a + 0.4) * S * 0.38, S / 2 + Math.sin(a + 0.4) * S * 0.38); x.stroke(); } });
  // 10 nature (flattened leaves)
  cell(10, () => { for (let k = 0; k < 16; k++) { const a = rnd() * 7, d = rnd() * S * 0.38; x.save(); x.translate(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d); x.rotate(rnd() * 7); x.fillStyle = `rgba(${60 + rnd() * 40 | 0},${110 + rnd() * 60 | 0},40,0.8)`; x.beginPath(); x.ellipse(0, 0, 9, 4, 0, 0, 7); x.fill(); x.restore(); } });
  // 11 storm (scorched forks)
  cell(11, () => { blot(S / 2, S / 2, S * 0.25, 'rgba(20,20,30,0.7)', 'rgba(20,20,30,0)'); cracks('rgba(40,40,70,0.85)', 2.5, 6); splats(5, 'rgba(200,200,255,0.5)', 4); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
  return t;
}
