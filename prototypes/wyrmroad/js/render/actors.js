// Everyone on the road: heroes (Tabard, dressed from their gear, looking as their saved preset), story people (Tabard),
// the Rook Gang / Lantern Order foes and the beasts (fal.ai bodies) and the giants (built from the kits, giants.js) —
// since R2 (2026-12-16) there is no other kind of body. Each actor follows the sim's view state: drawn between steps
// (lerp p → now, rule 28), facing its `dir` with heroes turned ~25° toward the camera, one clip per state and one-shot
// clips from `move` events timed to their `dur`. Enemy wind-ups glow and show a "!" (rule 39). Drawn height = data height
// (rule 21). Bodies are cached by their spec and pooled; while a new one builds the old body (or a brief stand-in capsule
// on the very first frames) stays on screen.
import * as THREE from 'three';
import { blobTex, angleMaskTex, glyphAtlas } from './kit.js';

/** Player colours (ring under each hero; the HUD uses the same four). */
export const HERO_COLORS = ['#f2c14e', '#3ec7c0', '#ef5b4c', '#a77df0'];
export const HERO_HEIGHT = 1.75;
const THREAT = new THREE.Color('#ff6a3a');
const FRIEND_TELL = new THREE.Color('#ffd36a');
const ICE = new THREE.Color('#5aa8ff');
const HITME = new THREE.Color('#ffe08a'), CALM = new THREE.Color('#fff0c8');
/** A Tabard build's pace: its heavy steps (clone, face + hair, paint) one animation frame apart (R2.7, Tabard `pace`). */
const nextFrame = () => new Promise(r => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));
const TURN = 0.44;   // ~25°: heroes face partly toward the camera so faces read

// ------------------------------------------------------------------------------------------------ outline (inverted hull)
// One program each for skinned and rigid bodies; per-actor clones only carry the opacity (dead fade), so no recompiles.
function outlineMaterial(skinned, thickness) {
  const m = new THREE.MeshBasicMaterial({ color: 0x1c1410, side: THREE.BackSide, alphaHash: true });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace(skinned ? '#include <skinning_vertex>' : '#include <begin_vertex>',
      (skinned ? '#include <skinning_vertex>' : '#include <begin_vertex>') + `\n transformed += normalize(${skinned ? 'objectNormal' : 'normal'}) * ${thickness.toFixed(4)};`);
  };
  m.customProgramCacheKey = () => 'wyrm-outline-' + (skinned ? 's' : 'r') + thickness.toFixed(4);
  return m;
}
const OUTLINE = { skinned: null, rigid: null };
function outlineBase(skinned) {
  const k = skinned ? 'skinned' : 'rigid';
  if (!OUTLINE[k]) OUTLINE[k] = outlineMaterial(skinned, skinned ? 0.011 : 0.016);
  return OUTLINE[k];
}

/**
 * R6.5: the matrix pass skips a body that did not move. The crowd throttle steps most foes every 2nd / 3rd / 8th frame,
 * but three.js still walked and multiplied every bone of every body every frame (~1,200 bones in a 16-foe fight — the
 * biggest share of the phone frame's matrix work). The actor's own nodes (group → yaw → pivot → holder) are rebuilt only
 * when their transform really changes, and the body below them (bones AND its meshes) is walked only on frames its
 * clip stepped or it moved: a foe standing in the ring between two steps of its clip is skipped whole (its skin, meshes
 * and bones agree — nothing of it changed); a moving one is walked every frame, so motion stays smooth. The blob shadows (one instanced draw),
 * rings and labels beside the body keep updating themselves.
 */
function stepGate(obj) {
  if (obj.userData.wyGate) return;
  obj.userData.wyGate = true;
  const up = obj.updateMatrixWorld;
  obj.updateMatrixWorld = function (force) { if (this.userData.wyStep === false) return; up.call(this, force); };
}
const _settle = new THREE.Matrix4();
function settle(a, stepped) {
  let moved = false;
  for (const o of a.chain || (a.chain = [a.group, a.yawG, a.pivot, a.holder])) {
    if (o.matrixAutoUpdate) { o.matrixAutoUpdate = false; o.updateMatrix(); o.matrixWorldNeedsUpdate = true; moved = true; continue; }
    _settle.compose(o.position, o.quaternion, o.scale);
    // a millimetre-scale nudge (the ring's spacing pass, interpolation) is not a move: the body stays where it is drawn
    const e = _settle.elements, m = o.matrix.elements;
    let d = 0; for (let i = 0; i < 16; i++) d = Math.max(d, Math.abs(e[i] - m[i]));
    if (d > 0.003) { o.matrix.copy(_settle); o.matrixWorldNeedsUpdate = true; moved = true; }
  }
  // moving bodies are walked every frame (smooth), standing ones only on the frames their clip steps
  if (a.body) { stepGate(a.body.obj); a.body.obj.userData.wyStep = stepped || moved; }
}

/**
 * Bones sent to the GPU only on frames the body moved (R2.7, the Dungeon Kit F3 lesson: three re-sends every skinned
 * mesh's bone texture each render — with the crowd throttle half the foes move every other frame, so the other half of
 * the uploads were the same pose again). body.bonesDirty() after each update; the renderer's skeleton.update then runs.
 */
function lazyBones(body) {
  if (body.bonesDirty) return;
  shareSkeletons(body.obj);
  const sks = [];
  body.obj.traverse(o => { if (o.isSkinnedMesh && o.skeleton && !sks.includes(o.skeleton)) sks.push(o.skeleton); });
  for (const sk of sks) { const up = sk.update.bind(sk); sk.wrDirty = true; sk.update = () => { if (sk.wrDirty) { up(); sk.wrDirty = false; } }; }
  body.bonesDirty = () => { for (const sk of sks) sk.wrDirty = true; };
}

/**
 * One skeleton for every garment of a body (R4.8): a Tabard person is ~7 skinned meshes (body, face, hair, each piece
 * worn), each with its OWN Skeleton over the SAME bones — so every frame the same 65 bone matrices were worked out and
 * sent to the GPU seven times. Meshes whose skeleton has the same bones (the same objects, in order) and the same bind
 * inverses now draw from the first one. Nothing else changes: the bones, the clips and the bind matrices stay.
 */
function shareSkeletons(obj) {
  const seen = [];
  obj.traverse(o => {
    if (!o.isSkinnedMesh || !o.skeleton) return;
    const sk = o.skeleton;
    const same = seen.find(s => s !== sk && s.bones.length === sk.bones.length && s.bones.every((b, i) => b === sk.bones[i])
      && s.boneInverses.every((m, i) => m.elements.every((v, k) => Math.abs(v - sk.boneInverses[i].elements[k]) < 1e-5)));
    if (same) o.skeleton = same; else if (!seen.includes(sk)) seen.push(sk);
  });
}

/** A capsule in the actor's colour, shown only until the first real body is ready (never an empty spot). */
function standIn(color, h) {
  const g = new THREE.Group();
  const m = new THREE.MeshToonMaterial({ color: new THREE.Color(color).multiplyScalar(0.7) });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, h - 0.9, 4, 10), m); body.position.y = h / 2 - 0.1; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), m); head.position.y = h - 0.3; g.add(head);
  return { obj: g, kind: 'stand', h, mats: [m], play() {}, loop() {}, update() {}, dispose() { m.dispose(); body.geometry.dispose(); head.geometry.dispose(); } };
}

// ------------------------------------------------------------------------------------------------ giants and hints
/**
 * A giant that lives behind the street's back edge (Ossmara, the Undermaw, the Undermaw's Hand — sim: def.backEdge).
 * It faces the street, most of it behind the back edge; while hidden it rears there (the sim says it can't be hit).
 * When a part comes down (`expose`: e.part, not hidden, e.x/e.z where the strike landed) the body lunges forward and
 * leans down so its front reaches that spot, glows (tint) and a gold ring marks the spot.
 */
function placeGiant(a, e, dt) {
  a.body?.setPart?.(e.hidden ? null : e.part);
  const front = (a.body?.front || 1.5) * (a.scale || 1), down = e.part && !e.hidden && e.state !== 'dead';
  // hidden: its head just behind the back edge (head at homeZ + 1.4 ≈ 1 m behind the curb); down: its head on the spot
  const want = down ? e.z - front * 0.92 : (e.homeZ ?? Math.min(e.z, -3.4)) + 1.4 - front;
  a.bz = a.bz == null ? want : a.bz + (want - a.bz) * Math.min(1, dt * (down ? 9 : 3));
  a.group.position.z = a.bz;
  a.giantLean = (a.giantLean || 0) + ((down ? 0.32 : 0) - (a.giantLean || 0)) * Math.min(1, dt * 8);
  if (a.hitRing) {
    a.hitRing.visible = down;
    if (down) { const k = 1 + 0.12 * Math.sin(performance.now() / 120); a.hitRing.position.set(e.x, 0.05, e.z); a.hitRing.scale.set(1.6 * k, 1, 1.2 * k); }
  }
}
/**
 * The renderer hints SIM puts on enemies (enemies.json `render`): ghost (see-through), glass (green-glass sheen), veins
 * (a faint root-green glow), pale (bleached), wet (dark and glossy), tint (a colour cast). Colour and number changes on
 * the body's own material clones only — no shader is rebuilt (rule 29: alphaHash is already on).
 */
function applyHints(body, r) {
  const tint = r.tint ? new THREE.Color(r.tint) : null, glass = r.glass ? new THREE.Color(r.glass) : null;
  for (const m of body.mats) {
    if (m.side === THREE.BackSide) continue;
    if (r.pale) m.color.lerp(new THREE.Color('#dcdcd2'), 0.42);
    if (r.wet) { m.color.multiplyScalar(0.78); if (m.roughness != null) m.roughness = Math.min(m.roughness, 0.38); }
    if (tint && !r.big) { m.color.lerp(tint, r.ghost ? 0.6 : 0.3); if (m.emissive) { m.emissive.copy(tint); m.emissiveIntensity = r.ghost ? 0.45 : 0.18; } }   // (a giant ghost's colour is its recolour: hd-models.json)
    if (r.veins && m.emissive && !tint) { m.emissive.set(r.veins); m.emissiveIntensity = 0.22; }
    if (glass && m.emissive) { m.color.lerp(glass, 0.25); m.emissive.copy(glass); m.emissiveIntensity = 0.3; }
    if (m.emissive) { m.userData.baseEmissive = m.emissive.clone(); m.userData.baseEI = m.emissiveIntensity; }
    m.userData.baseColor = m.color.clone();
  }
  body.alpha = Math.min(body.alpha ?? 1, r.ghost ? 0.6 : r.glass ? 0.88 : 1);
}

// ------------------------------------------------------------------------------------------------ the cast
/**
 * createActors({ scene, data, quality }) → { sync(G, alpha, dt), handle(events, G), get(id), clear(), preload(ch, heroes), setVisible(on), ready() }
 * Every body comes from js/render/hd.js (Tabard people, fal monsters, kit-built giants); a hero entity carries cls, gear,
 * preset (and a road weapon's pickup); a story person `side: 'npc'` + its speaker id; a foe its kind.
 */
/** Is this hero's off hand a ward focus? (cached per gear object) */
const wardCache = new WeakMap();
let wardData = null;
function wardOf(e) {
  const g = e.gear; if (!g || !wardData) return false;
  if (!wardCache.has(g)) { const b = g.offhand && wardData.items.items.find(x => x.id === g.offhand.base); wardCache.set(g, b?.offKind === 'ward'); }
  return wardCache.get(g);
}
export function createActors({ scene, data, quality = 'high', camera = null }) {
  wardData = data;
  const low = quality === 'low';
  const root = new THREE.Group(); root.name = 'actors'; scene.add(root);
  const actors = new Map();           // entity id → actor
  const pool = new Map();             // body key → [bodies] (foes that left, ready for the next of their kind)
  const atlas = glyphAtlas();
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, color: 0xffffff });
  const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  // R10.3: every body's blob shadow in ONE instanced draw (was a draw each: 20 in a squad fight); placed after each sync
  const BLOBS = 64, blobs = new THREE.InstancedMesh(blobGeo, blobMat, BLOBS);
  blobs.name = 'blob shadows'; blobs.renderOrder = 1; blobs.frustumCulled = false; blobs.count = 0; root.add(blobs);
  const _bm = new THREE.Matrix4(), _bp = new THREE.Vector3(), _bs = new THREE.Vector3(), _bq = new THREE.Quaternion();
  function placeBlobs() {
    let n = 0;
    for (const a of actors.values()) {
      if (!a.group.visible || n >= BLOBS) continue;
      const g = a.group.position;
      _bm.compose(_bp.set(g.x, 0.025, g.z), _bq, _bs.set(a.blobW, 1, a.blobD));
      blobs.setMatrixAt(n++, _bm);
    }
    blobs.count = n; blobs.instanceMatrix.needsUpdate = true;
  }
  const ringGeo = new THREE.RingGeometry(0.42, 0.5, 40).rotateX(-Math.PI / 2);
  const reviveGeo = new THREE.RingGeometry(0.62, 0.8, 48).rotateX(-Math.PI / 2);
  const clockGeo = new THREE.RingGeometry(0.86, 0.94, 48).rotateX(-Math.PI / 2);
  // ring UVs are planar, so the angle mask works; one material per hero (its own fill level)

  // ---- the models (hd.js): Tabard people, fal monsters, kit-built giants — loaded once, then every actor gets its body
  let hd = null, hdLoad = null;
  function loadHd() {
    if (!hdLoad) hdLoad = import('./hd.js').then(async m => { const kit = await m.loadHdKit(); hd = kit ? { kit, build: m.buildHd } : null; if (hd) refresh(); else console.warn('[wyrmroad] the character models could not load'); })
      .catch(err => { console.warn('[wyrmroad] the character models are not available', err?.message); hd = null; });
    return hdLoad;
  }
  loadHd();
  /** The ink outline of a body (one shared program; per-body clones carry only the fade). */
  function hull(mesh) {
    if (low) return null;
    const base = outlineBase(true), om = base.clone(); om.onBeforeCompile = base.onBeforeCompile; om.customProgramCacheKey = base.customProgramCacheKey;
    const h = new THREE.SkinnedMesh(mesh.geometry, om); h.castShadow = false; h.frustumCulled = false; h.userData.outline = true;
    h.bind(mesh.skeleton, mesh.bindMatrix); mesh.parent.add(h);
    return om;
  }
  /** How many bodies are building now: a chapter that loads behind its cover builds them one frame step at a time. */
  let paced = false;
  function bodyKeyFor(e) {
    if (!hd) return null;
    const spec = hd.kit.specFor(data, e);
    if (!spec) return null;
    return {
      key: spec.key, hd: true, giant: spec.type === 'giant',
      make: async () => {
        // heroes' capes on Tabard's fine cloth grid (at most 4); a body built while the chapter loads waits a frame
        // between its heavy steps (Tabard `pace`), so the loading cover keeps moving
        // on Low, story people and Tabard foes past 13 m from the camera are drawn as Tabard's two-mesh far model (P2)
        const lod = low && camera ? { far: e.side === 'hero' ? 9 : 13, band: 2, camera } : null;
        try { return await hd.build(spec, { hull, low, lod, clothDetail: e.side === 'hero' && !low ? 'high' : 'low', pace: paced ? nextFrame : null }); }
        catch (err) { console.error('[wyrmroad] a model failed to build:', spec.body || spec.giant, err?.message); return standIn('#6a7050', 1.7); }
      },
    };
  }
  function getBody(spec) {
    const list = pool.get(spec.key);
    if (list && list.length) return Promise.resolve(list.pop());
    return spec.make();
  }
  function release(spec, body) {
    if (!spec || body.kind === 'stand') { body.dispose(); return; }
    body.obj.removeFromParent();
    const list = pool.get(spec.key) || []; pool.set(spec.key, list);
    if (list.length < 6) list.push(body); else body.dispose();
  }

  function makeActor(e, G) {
    const hero = e.side === 'hero';
    const def = hero || e.side === 'npc' ? null : (data.enemies.foes[e.kind] || data.enemies.bosses[e.kind]);
    const height = hero ? HERO_HEIGHT : (e.height || (def?.height || 1.7) * (e.officer ? 1.1 : 1));
    const color = hero ? HERO_COLORS[(G.heroes.indexOf(e)) % 4] : (e.side === 'ally' ? '#c8a060' : '#6a7050');
    const group = new THREE.Group(); group.name = 'actor:' + e.id; root.add(group);
    const yawG = new THREE.Group(); group.add(yawG);            // facing
    const pivot = new THREE.Group(); yawG.add(pivot);          // tumbles and spins (rotates about mid-height)
    const holder = new THREE.Group(); pivot.add(holder);
    pivot.position.y = height * 0.5; holder.position.y = -height * 0.5;
    let ring = null, revive = null, clock = null;
    if (hero || e.side === 'ally' || e.officer) {   // (R4: an officer stands on a gold ring — the one to fell to break his squad)
      ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: e.officer && !hero ? '#f0c040' : color, transparent: true, opacity: 0.9, depthWrite: false })); ring.position.y = 0.03; ring.renderOrder = 2; group.add(ring);
      if (e.officer && !hero) ring.scale.setScalar(1.35);
    }
    if (hero) {
      const mk = (geo, c) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, alphaMap: angleMaskTex(), alphaTest: 0.999, side: THREE.DoubleSide, depthWrite: false })); m.position.y = 0.04; m.visible = false; m.renderOrder = 3; group.add(m); return m; };
      revive = mk(reviveGeo, '#7cf0a0'); clock = mk(clockGeo, '#ff7a5a');
      const back = new THREE.Mesh(reviveGeo, new THREE.MeshBasicMaterial({ color: 0x10241a, transparent: true, opacity: 0.55, depthWrite: false })); back.position.y = 0.035; back.visible = false; group.add(back); revive.userData.back = back;
    }
    // the "!" over a foe winding up
    const tellMat = new THREE.SpriteMaterial({ map: atlas.tex.clone(), color: THREAT, depthTest: false, transparent: true });
    { const r = atlas.rects['!'], t = tellMat.map; t.needsUpdate = true; t.repeat.set(r.w / atlas.W, r.h / atlas.H); t.offset.set(r.x / atlas.W, 1 - (r.y + r.h) / atlas.H); }
    const tell = new THREE.Sprite(tellMat); tell.visible = false; tell.renderOrder = 20; tell.scale.set(0.42, 0.63, 1); group.add(tell);

    // a giant at the street's back edge (enemies.json backEdge): a gold ring marks where its part has come down to be hit
    let hitRing = null;
    if (def?.backEdge) { hitRing = new THREE.Mesh(reviveGeo, new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.9, depthWrite: false })); hitRing.visible = false; hitRing.renderOrder = 3; root.add(hitRing); }
    const a = {
      id: e.id, hero, side: e.side, kind: e.kind, def, height, group, yawG, pivot, holder, blobW: 0.8, blobD: 0.48, ring, revive, clock, tell, color, hitRing, back: !!def?.backEdge, bz: null,
      body: null, spec: null, wantKey: '',
      yaw: (e.dir || 1) > 0 ? Math.PI / 2 : -Math.PI / 2, shotT: 0, shotAnim: null, prevState: e.state, stateT: 0,
      flash: 0, flashColor: new THREE.Color(1, 1, 1), windT: 0, windDur: 0, fade: 1, spin: 0, lean: 0, scale: 1, lastTint: '',
    };
    a.e = e;
    setBody(a, standIn(color, height), null);
    requestBody(a, e);
    actors.set(e.id, a);
    return a;
  }

  function setBody(a, body, spec) {
    if (a.body) { a.holder.remove(a.body.obj); release(a.spec, a.body); }
    a.body = body; a.spec = spec; a.holder.add(body.obj); body.obj.userData.wyStep = true; a.holder.matrixWorldNeedsUpdate = true;
    a.scale = a.height / body.h; body.obj.scale.setScalar(a.scale);
    if (a.def?.render && !body.hinted) { applyHints(body, a.def.render); body.hinted = true; }
    lazyBones(body); body.bonesDirty?.();
    // Tabard hair and capes swing fully only near the camera (Tabard O16b): the side camera is ~15 m away, so everyone but
    // the heroes on High is drawn calm — no swing simulation for crowds and foes (R2.7)
    if (!body.tabard?.lod) body.tabard?.setLodDistance?.(a.hero && !low ? 0 : 15);
    a.lastTint = '';
    // keep the clip the old body was playing
    if (a.shotAnim && a.shotT > 0) body.play(a.shotAnim, { dur: a.shotT });
    else body.loop(a.loopName || 'idle');
  }
  function requestBody(a, e) {
    const spec = bodyKeyFor(e);
    if (!spec || spec.key === a.wantKey) return;
    a.wantKey = spec.key;
    const p = getBody(spec);
    p.then(body => {
      if (!actors.has(a.id) || a.wantKey !== spec.key) { release(spec, body); return; }
      setBody(a, body, spec);
    }).catch(err => console.error('wyrmroad: body build failed', e.kind, err));
  }

  /** Ask every actor for its body again (the models finished loading). */
  function refresh() { for (const a of actors.values()) if (a.e) requestBody(a, a.e); }

  function removeActor(a) {
    actors.delete(a.id);
    if (a.body) { a.holder.remove(a.body.obj); release(a.spec, a.body); a.body = null; }
    a.group.removeFromParent();
    a.tell.material.map.dispose(); a.tell.material.dispose();
    if (a.hitRing) { root.remove(a.hitRing); a.hitRing.material.dispose(); }
    for (const m of [a.ring, a.revive, a.clock, a.revive?.userData.back]) if (m) m.material.dispose();
    if (a.ward) { a.ward.geometry.dispose(); a.ward.material.dispose(); }
  }

  // ---------------------------------------------------------------------------------------------- per-frame
  const tmpC = new THREE.Color();
  let frameNo = 0, crowd = false, big = false;   // the view never writes to G
  function loopFor(a, e, G, speed) {
    switch (e.state) {
      case 'roll': return ['run', 1.5];   // after the roll's own clip (a 'move' event) ends
      case 'block': return [e.cls === 'warden' || a.def?.shield ? 'block' : 'guard', 1];
      case 'enter': return ['walk', Math.max(0.7, Math.min(1.8, speed / 2.2))];
      case 'march': return ['walk', Math.max(0.7, Math.min(1.6, speed / 2.2))];   // a squad walking in in its shape (R4)
      case 'flee': return ['run', 1.2];                                            // fodder running off when their officer fell
      case 'held': return ['hit', 0.6];
      case 'rise': return [a.body?.kind === 'giant' ? 'idle' : 'jump', 0.5];
      case 'calm': return ['idle', 0.6];
      default: break;
    }
    const an = e.anim || 'idle';
    if (an === 'block' && !a.hero) return ['block', 1];   // a guard edging in behind its shield (R4 pattern step)
    if (an === 'walk' || speed > 0.6) return speed > 5.5 ? ['run', Math.max(0.8, Math.min(1.6, speed / 6))] : ['walk', Math.max(0.6, Math.min(2, speed / (a.height * 1.25)))];
    if (an === 'run') return ['run', 1];
    if (an === 'jump' || e.y > 0.05) return [a.body?.kind === 'giant' ? 'idle' : 'jump', 1];
    if (G.cinematic) return [e.loop || 'idle', 1];           // a story stage: standing at ease, or a held pose it asked for
    return [G.phase === 'fight' || !a.hero ? 'ready' : 'idle', 1];
  }

  function syncOne(a, e, G, alpha, dt) {
    const x = e.px != null ? e.px + (e.x - e.px) * alpha : e.x;
    const y = e.py != null ? e.py + (e.y - e.py) * alpha : e.y;
    const z = e.pz != null ? e.pz + (e.z - e.pz) * alpha : e.z;
    const speed = a.lastX != null && dt > 0 ? Math.hypot(x - a.lastX, (z - a.lastZ)) / dt : 0;
    a.speed = a.speed == null ? speed : a.speed + (speed - a.speed) * Math.min(1, dt * 10);
    a.lastX = x; a.lastZ = z;
    a.group.position.set(x, y, z);
    a.drawn = a.group.position;
    if (a.back) placeGiant(a, e, dt);
    // climbing out of the ground / fading in (state 'rise', for def.rise seconds)
    a.riseK = e.state === 'rise' ? Math.min(1, a.stateT / Math.max(0.2, a.def?.rise || 1)) : 1;
    if (e.state === 'rise' && (a.def?.riseHow || 'ground') === 'ground') a.group.position.y = y - a.height * 0.95 * (1 - a.riseK) ** 1.5;

    // rebuild when the look changes (gear, look, a ground weapon picked up or broken) — asked only when one of those
    // changed (R4.8: working out a hero's spec every frame was most of a phone frame's script time)
    a.e = e;
    if (a.hero) {
      const pk = e.pickup?.id || '';
      if (e.gear !== a.seenGear || e.preset !== a.seenPreset || pk !== a.seenPick || e.cls !== a.seenCls) {
        const sig = JSON.stringify([e.cls, e.gear, e.preset, pk]);
        a.seenGear = e.gear; a.seenPreset = e.preset; a.seenPick = pk; a.seenCls = e.cls;
        if (sig !== a.seenSig) { a.seenSig = sig; requestBody(a, e); }
      }
    }

    // facing: heroes partly toward the camera; foes a little; giants side-on
    const turn = a.back ? Math.PI / 2 : e.turn ?? (a.hero ? TURN : (a.body?.kind === 'giant' ? 0.12 : 0.28));   // giants face the street; a story stage sets its own
    const want = (e.dir || 1) > 0 ? Math.PI / 2 - turn : -Math.PI / 2 + turn;
    let d = want - a.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    a.yaw += d * Math.min(1, dt * 18);
    a.yawG.rotation.y = a.yaw;

    // state changes
    const st = e.state;
    if (st !== a.prevState) { onState(a, e, a.prevState, st); a.prevState = st; a.stateT = 0; }
    a.stateT += dt;

    const body = a.body;
    if (a.shotT > 0) a.shotT -= dt;
    const lying = st === 'down' || st === 'out' || st === 'dead' || st === 'air';
    if (lying) {
      a.shotT = 0;
      if (body && body.anim !== 'dead') body.play('dead', { dur: st === 'air' ? 0.45 : 0.6, fade: 0.06 });
    } else if (st === 'hurt' || st === 'held') {
      a.shotT = 0;
      if (body && (body.anim !== 'hit' || a.hitAgain)) body.play('hit', { dur: 0.45, fade: 0.05 });
    } else if (a.shotT <= 0) {
      const [n, rate] = loopFor(a, e, G, a.speed);
      a.loopName = n;
      if (body) body.loop(n, rate, a.getupFade || 0.15, a.speed);   // (the ground speed: a high-detail body times its walk / run by it)
      a.getupFade = 0;
    }
    a.hitAgain = false;

    // tumbles: held dangles, frozen stops
    const spin = 0; let lean = 0;
    a.spin = 0;
    if (st === 'held') lean = -0.35;
    if (st === 'hurt') lean = Math.max(0, 0.25 - a.stateT) * -1.2;
    a.lean += (lean - a.lean) * Math.min(1, dt * 14);
    a.pivot.rotation.x = spin + (a.giantLean || 0);
    a.pivot.rotation.z = 0;
    a.holder.rotation.x = a.lean;
    // crowd throttle: with many bodies on screen, foes that are only walking animate on alternate frames (twice the
    // step), foes standing in the ring every third (R4.8: twelve of them wait at once), foes still off screen (a squad
    // marching in) every eighth — heroes, and anyone striking, hurt or falling, every frame
    a.animAcc = (a.animAcc || 0) + (e.freezeT > 0 ? 0 : dt);
    const busy = a.hero || a.shotT > 0 || lying || st === 'hurt' || st === 'held' || a.flash > 0;
    const off = !a.hero && G.camX != null && Math.abs(x - G.camX) > (G.T?.viewWidth || 17) / 2 + 2;
    const every = a.hero || !crowd ? 1 : off ? 8 : busy ? (big ? 2 : 1) : a.speed < 0.3 ? (big ? 4 : 3) : 2;
    let stepped = !!body && (every === 1 || (a.id + frameNo) % every === 0);
    if (stepped) {
      // a far Tabard body steps its clip every second frame (Tabard P2): on the others nothing of it moved (R10.3)
      if (body.update(a.animAcc) === false) stepped = false; else body.bonesDirty?.();
      a.animAcc = 0;
    }
    settle(a, stepped);

    // blob shadow shrinks with height; hero ring
    const hs = Math.max(0.35, 1 - y * 0.35), bw = (a.body?.kind === 'giant' ? 1.1 : 0.8) * Math.max(0.8, a.height / 1.7);
    a.blobW = bw * hs; a.blobD = bw * 0.6 * hs;   // (drawn with the others in placeBlobs)
    if (a.ring) { a.ring.position.y = 0.03 - y; a.ring.visible = st !== 'gone' && st !== 'dead' && !G.cinematic; }
    // R3: blocking with a ward focus (the Arcanist's Mana Ward) shows a shell of light in front — there is no shield to raise
    if (a.hero) {
      const ward = st === 'block' && wardOf(e);
      if (ward && !a.ward) {
        a.ward = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 14, -Math.PI / 2, Math.PI), new THREE.MeshBasicMaterial({ color: '#6ab4ff', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        a.ward.scale.set(0.55, 1.45, 1.1); a.group.add(a.ward);
      }
      if (a.ward) {
        a.ward.visible = !!ward;
        if (ward) { a.ward.position.set((e.dir || 1) * 0.32, 1.0, 0.05); a.ward.rotation.y = (e.dir || 1) > 0 ? Math.PI : 0; a.ward.material.opacity = 0.36 + 0.1 * Math.sin((a.wardT = (a.wardT || 0) + dt) * 7); }
      }
    }

    // revive ring + down clock for a hero who is out
    if (a.revive) {
      const out = st === 'out';
      a.revive.visible = a.clock.visible = a.revive.userData.back.visible = out;
      if (out) {
        const k = Math.min(1, (e.reviveT || 0) / (G.T.reviveTime || 2));
        a.revive.material.alphaTest = Math.max(0.002, 1 - Math.max(0.004, k));
        const c = Math.min(1, Math.max(0, (e.downClock || 0) / (G.T.downTime || 3)));
        a.clock.material.alphaTest = Math.max(0.002, 1 - Math.max(0.004, c));
        a.revive.position.y = a.clock.position.y = 0.04 - y; a.revive.userData.back.position.y = 0.035 - y;
      }
    }

    // wind-up tell
    if (a.windT > 0) {
      a.windT -= dt;
      const k = 1 - Math.max(0, a.windT) / Math.max(0.05, a.windDur);
      a.tell.visible = true; a.tell.position.y = a.height + 0.45 + k * 0.1;
      const s = 0.36 + 0.18 * k + (a.windT < 0.08 ? 0.15 : 0); a.tell.scale.set(s * 0.67, s, 1);
      a.tell.material.opacity = 0.65 + 0.35 * k;
    } else a.tell.visible = false;

    // visibility: i-frame blink, dead fade, gone
    let vis = st !== 'gone';
    if (e.invT > 0 && st !== 'out' && st !== 'dead' && st !== 'down') vis = vis && (Math.floor(G.t * 14) % 2 === 0);
    a.group.visible = vis;
    // the fallen fade out inside the sim's T.deadFade (1.2 s, R4.8: fewer bodies to draw in a crowd)
    if (st === 'dead') { const D = G.T?.deadFade || 1.2; a.fade = Math.max(0, 1 - Math.max(0, a.stateT - D * 0.45) / (D * 0.5)); } else a.fade = 1;
    if (st === 'rise' && a.def?.riseHow === 'fade') a.fade *= a.riseK;
    a.fade *= a.body?.alpha ?? 1;
    tint(a, e, G, dt);
  }

  function onState(a, e, from, to) {
    if (from === 'down' && to !== 'down' && to !== 'out' && to !== 'dead') { a.getupFade = 0.45; if (a.shotAnim !== 'getup') a.shotT = 0; }   // (a Tabard get-up clip keeps playing)
    if (from === 'out' && to === 'idle') { a.getupFade = 0.45; a.shotT = 0; }
    if (to === 'dead' || to === 'out') { a.windT = 0; }
    if (to !== 'move') { a.windT = 0; }
  }

  /** Flash / tell / burn / ice / fade on this actor's own materials (uniform changes only). */
  function tint(a, e, G, dt) {
    if (a.flash > 0) a.flash = Math.max(0, a.flash - dt * 9);
    const body = a.body; if (!body) return;
    let em = null, ek = 0;
    if (a.flash > 0.01) { em = a.flashColor; ek = a.flash * 0.26; }      // a short, light flash: the body still reads under it
    else if (a.windT > 0) { const k = 1 - Math.max(0, a.windT) / Math.max(0.05, a.windDur); em = e.team === 0 ? FRIEND_TELL : THREAT; ek = 0.12 + 0.3 * k * (0.7 + 0.3 * Math.sin(G.t * 40)); }
    else if (e.burnT > 0) { em = tmpC.setRGB(1, 0.45, 0.1); ek = 0.25 + 0.25 * Math.abs(Math.sin(G.t * 23)); }
    else if (a.back && e.part && !e.hidden && e.state !== 'dead') { em = HITME; ek = 0.1 + 0.1 * (0.5 + 0.5 * Math.sin(G.t * 9)); }   // a warm pulse that keeps the body readable (the gold ring marks the spot)   // its part is down: hit it now
    else if (e.state === 'calm') { em = CALM; ek = 0.18; }
    if (em && body.kind === 'giant') ek *= 0.22;   // the kit's rock shader takes an emissive far more strongly than a painted body
    const ice = e.freezeT > 0;
    const key = (em ? em.getHexString() + ek.toFixed(2) : '-') + (ice ? 'i' : '') + a.fade.toFixed(2);
    if (key === a.lastTint) return;
    a.lastTint = key;
    for (const m of body.mats) {
      if (m.side === THREE.BackSide) { m.opacity = a.fade; continue; }
      m.opacity = a.fade;
      if (!m.emissive) continue;
      if (!m.userData.baseColor) { m.userData.baseColor = m.color.clone(); m.userData.baseEmissive = m.userData.baseEmissive || m.emissive.clone(); m.userData.baseEI = m.userData.baseEI ?? m.emissiveIntensity; }
      if (em) { m.emissive.copy(em); m.emissiveIntensity = ek; }
      else { m.emissive.copy(m.userData.baseEmissive); m.emissiveIntensity = m.userData.baseEI; }
      if (ice) { m.color.copy(m.userData.baseColor).lerp(ICE, 0.55); if (!em) { m.emissive.set('#1a4a8a'); m.emissiveIntensity = 0.35; } } else m.color.copy(m.userData.baseColor);
    }
  }

  // ---------------------------------------------------------------------------------------------- api
  return {
    root, actors,
    /** extra: R7's people standing at a spot in the street (view.js spotPeople) — drawn like story people, never fought. */
    sync(G, alpha, dt, extra = []) {
      frameNo++;
      let bodies = 0; for (const x of actors.values()) if (x.body && x.body.kind !== 'stand') bodies++;
      crowd = bodies > (low ? 6 : 8);
      big = low && bodies > 14;   // R6.5: a full squad fight on a phone — the waiting ring steps every 4th frame
      const seen = new Set();
      for (const e of G.heroes) { seen.add(e.id); syncOne(actors.get(e.id) || makeActor(e, G), e, G, alpha, dt); }
      for (const e of G.foes) { seen.add(e.id); syncOne(actors.get(e.id) || makeActor(e, G), e, G, alpha, dt); }
      for (const e of extra) { seen.add(e.id); syncOne(actors.get(e.id) || makeActor(e, G), e, G, alpha, dt); }
      for (const a of [...actors.values()]) if (!seen.has(a.id)) removeActor(a);
      placeBlobs();
    },
    /** One-shot clips, flashes and tells from this frame's events. */
    handle(events, G) {
      for (const ev of events) {
        if (ev.type === 'move') {
          const a = actors.get(ev.id); if (!a) continue;
          const anim = ev.anim === 'getup' ? 'ready' : ev.anim;
          if (ev.anim === 'block' || ev.anim === 'run') continue;          // held states: their loop comes from the state
          // lying → standing: a Tabard body gets up with its own clip (standUp, through the get-up grace); others blend
          if (ev.anim === 'getup') { if (a.body?.standUp?.(0.6)) { a.shotT = 0.6; a.shotAnim = 'getup'; a.shotKind = 'getup'; } else { a.getupFade = 0.45; a.shotT = 0; } continue; }
          if (ev.anim === 'jump' && !ev.dur) { if (a.body) a.body.play('jump', { dur: 0.8 }); a.shotT = 0.8; a.shotAnim = 'jump'; a.shotKind = 'jump'; continue; }
          const dur = ev.dur || 0.5;
          a.shotT = dur; a.shotAnim = anim; a.shotKind = ev.kind;
          if (a.body) a.body.play(anim, { dur, fade: 0.06, wind: ev.wind || 0 });
          if (!a.hero && ev.wind > 0.12) { a.windT = ev.wind; a.windDur = ev.wind; }
        } else if (ev.type === 'hit' || ev.type === 'armor') {
          const a = actors.get(ev.id); if (!a) continue;
          a.flash = ev.type === 'armor' ? 0.6 : 1; a.flashColor.set(ev.type === 'armor' ? '#c0c8d0' : (a.hero ? '#ff5a4a' : '#ffffff'));
          if (ev.type === 'hit') { a.windT = 0; a.hitAgain = true; }
        } else if (ev.type === 'block' || ev.type === 'shieldblock' || ev.type === 'perfect') {
          const a = actors.get(ev.id); if (!a) continue;
          a.flash = 0.7; a.flashColor.set(ev.type === 'perfect' ? '#ffe28a' : '#9ec8ff');
        } else if (ev.type === 'heal') {
          const a = actors.get(ev.id); if (a) { a.flash = 0.6; a.flashColor.set('#7cf0a0'); }
        }
      }
    },
    get(id) { return actors.get(id) || null; },
    /** Build every body a chapter needs before its fights (so a spawn never waits on a build). */
    async preload(ch, heroes = []) {
      await loadHd();
      const kinds = new Set();
      for (const s of ch.sections) { for (const q of s.squads || []) { if (q.officer) kinds.add(q.officer.kind); for (const k of Object.keys(q.troops || {})) kinds.add(k); } for (const w of s.waves || []) for (const f of w) kinds.add(f.split('@')[0]); if (s.boss) kinds.add(s.boss); }
      if (ch.ally) kinds.add(data.chapters.allies[ch.ally]?.foe);
      for (const b of Object.values(data.enemies.bosses)) for (const mv of b.moves || []) for (const s of mv.summon || []) if (kinds.has(Object.keys(data.enemies.bosses).find(k => data.enemies.bosses[k] === b))) kinds.add(s);
      // one ready body per foe kind (and each hero) waits in the pool, so the first spawn never builds (or compiles)
      // mid-fight; built behind the chapter's loading cover, a frame between each Tabard body's heavy steps (R2.7)
      const warm = [], specs = [];
      for (const h of heroes) { const s = bodyKeyFor({ ...h, side: 'hero' }); if (s) specs.push(['hero ' + (h.name || h.cls), s]); }
      // (R5.2: a kind drawn in several variants — picked by the foe's id — gets one of each)
      for (const k of kinds) { const keys = new Set(); for (let id = 0; id < 8; id++) { const s = bodyKeyFor({ side: 'foe', kind: k, id }); if (s && !keys.has(s.key)) { keys.add(s.key); specs.push([k, s]); } } }
      paced = true;
      try {
        for (const [what, spec] of specs) {
          if ((pool.get(spec.key) || []).length || warm.some(([s]) => s.key === spec.key)) continue;
          try { const b = await spec.make(); b.obj.position.set(0, -60, 0); root.add(b.obj); b.tabard?.lod?.warm(); warm.push([spec, b]); } catch (err) { console.error('wyrmroad: preload failed', what, err); }   // (the far model's shaders warmed too)
        }
      } finally { paced = false; }
      return { warm, done: () => { for (const [spec, b] of warm) { b.obj.position.set(0, 0, 0); release(spec, b); } } };
    },
    clear() { for (const a of [...actors.values()]) removeActor(a); placeBlobs(); },
    /** The models are loaded (the first chapter waits for this). */
    ready: () => loadHd(),
    setVisible(on) { root.visible = on; },
  };
}
