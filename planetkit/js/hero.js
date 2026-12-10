// Planet Kit — the player's body (M4: step out of the ship as a Tabard character and walk anywhere).
//
//   const hero = createHero({ THREE, scene, quality: 'low' | 'medium' | 'high', look })   // look: optional, see below
//   await hero.ready                              // the body, its gear and its moving clips are loaded and built
//   await hero.warm(renderer, camera, scene)      // every shader and every clip built before it shows; adds hero.group to scene
//   hero.set({ speed, moving, run, air, vy, swim, turn, grounded })   // every frame, from the walking controller
//   hero.update(dt)                               // picks and blends the clips, leans, floats
//   hero.group                                    // place and turn THIS: its own frame is the walker's (see below)
//   hero.height, hero.radius, hero.swimDepth, hero.footY(), hero.stats, hero.tabard, hero.dispose()
//
// hero.group's own frame: y up, metres, the soles of the feet at y = 0 when standing, the body facing +z (its left hand
// toward +x). Turn the group about its y to face the way the walker goes.
//
// Inputs (hero.set; anything left out keeps its last value):
//   speed     m/s along the ground (the drawn speed — the walk and run play at exactly this pace, so no foot slides)
//   moving    true while the walker wants to move (false = stand, even if a little speed is left over)
//   run       the run button: runs once speed is above ~1.8 m/s (above ~2.5 m/s the body runs anyway)
//   air       true while off the ground (a jump or a fall); vy = up speed in m/s (a jump starts when air turns true with vy > 1)
//   grounded  false = in the air too (air || !grounded)
//   swim      0 = dry, 0..1 = wading (water depth / hero.swimDepth), 1 = swimming
//   turn      rad/s, positive = turning left (counter-clockwise seen from above): the body leans into the turn
//
// Water: while wading keep hero.group on the bottom, as on land. While swimming (swim = 1) keep it hero.swimDepth
// (1.3 m) BELOW the water surface — the body floats with its shoulders at the surface. Switching at depth = swimDepth
// keeps the body where it was (no jump either way).
//
// look (optional): a Tabard appearance preset ({ format: 'tabard-look', … }: avatar-3d/tabard/js/preset.js), or Tabard's
// own inputs { body, items, look }. None given: the traveller the player made in the Tabard dressing room (same site), else
// a Trailwarden explorer with a travelling cape. Weapons are carried put away (at the hip / on the back).
//
// Clips (avatar-3d/tabard: the animation library + the extra clips):
//   idle      the library idle (a weapon idle when a weapon is in the hand)
//   walk      Tabard's grounded walk (heel-toe roll, feet planted), played at speed / walkSpeed (0.5–1.7×)
//   run       Tabard's run (feet planted), played at speed / runSpeed (0.6–2.4×)
//   wade      the walk, arms carried out for balance (the controller slows the walker in water)
//   jump      Jump_Start from just after its push-off (the controller has already left the ground), then Jump_Loop
//   fall      Jump_Loop (walked off a ledge)
//   land      Jump_Land from first contact, shorter when landing on the move
//   swim      Swim_Fwd_Loop at speed / swimSpeed; Swim_Idle_Loop (treading water) when still
// Tabard has no wade clip (the walk + arms out stands in) and no climb / board clip yet.
//
// heroStep() below is the clip-choosing state machine on its own (no three.js): planetkit/tests/hero.test.mjs.

const TABARD = '../../avatar-3d/tabard/js/';

/** Gait numbers (m/s). walkSpeed / runSpeed are replaced by the body's own once it is built. */
export const GAIT = {
  walkSpeed: 1.45, runSpeed: 4.8, swimSpeed: 1.2,
  walkMax: 1.7,            // faster than walkMax × walkSpeed the walk would need too many steps a minute: run
  runAsk: 1.8,             // with the run button, run from this speed
  still: 0.25, start: 0.35,  // stand below `still`, walk above `start` (a little gap so it doesn't flicker)
  swimAt: 0.98,            // swim at or above this
  wadeRunMax: 0.5,         // deeper than this share of swimDepth: no running, only wading
  jumpVy: 1.0,             // leaving the ground faster than this upward = a jump, else a fall
  fallAfter: 0.18,         // s in the air before a plain fall shows (steps and bumps stay on the walk)
  landAfter: 0.22,         // s in the air before landing plays the landing
};
/** The library clips' timings used here (seconds in the clip). */
export const CLIP_TIME = {
  jumpFrom: 0.11, jumpRate: 2.0, jumpLen: 1.38,   // Jump_Start: the push-off crouch is its first 0.13 s
  landFrom: 0.08, landRate: 1.8, landHold: 0.42, landHoldMoving: 0.2,   // Jump_Land: lowest at 0.21 s, up by 0.8 s
};
/** The library / Tabard clip name each motion plays. */
export const CLIP_OF = { idle: 'idle', walk: 'walk', wade: 'walk', run: 'run', jump: 'Jump_Start', air: 'Jump_Loop', fall: 'Jump_Loop', land: 'Jump_Land', swim: 'Swim_Fwd_Loop', tread: 'Swim_Idle_Loop' };
const FADE = { idle: 0.25, walk: 0.2, wade: 0.25, run: 0.2, jump: 0.08, air: 0.25, fall: 0.25, land: 0.06, swim: 0.3, tread: 0.3 };

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** A fresh state for heroStep. */
export function heroState() { return { motion: 'idle', modeT: 0, airT: 0, lean: 0, wade: 0 }; }

/**
 * One frame of the clip choice. Pure: same state + input + dt → same result. Mutates `st`, returns
 *   { motion, clip, changed, fade, rate, seek, lean, wade }
 * motion: idle | walk | wade | run | jump | air | fall | land | swim | tread; clip: the name to play (CLIP_OF);
 * changed: play it now (with `fade` s); rate: its playback speed; seek: start it at this time (s) or null;
 * lean: sideways lean (rad, + = toward the left / +x); wade: 0..1 how far into wading (arms out).
 */
export function heroStep(st, inp, dt, K = GAIT) {
  const speed = Math.max(0, +inp.speed || 0), swim = clamp(+inp.swim || 0, 0, 1);
  const moving = inp.moving !== false && speed >= (st.motion === 'idle' || st.motion === 'tread' ? K.start : K.still);
  const inAir = !!inp.air || inp.grounded === false;
  const prev = st.motion;
  let next = prev, seek = null;
  st.modeT += dt;
  if (swim >= K.swimAt) {
    st.airT = 0;
    next = moving ? 'swim' : 'tread';
  } else if (inAir) {
    st.airT += dt;
    if (prev === 'jump') { if (st.modeT >= (CLIP_TIME.jumpLen - CLIP_TIME.jumpFrom) / CLIP_TIME.jumpRate) next = 'air'; }
    else if (prev === 'air' || prev === 'fall') next = prev;
    else if ((+inp.vy || 0) > K.jumpVy && (prev !== 'swim' && prev !== 'tread')) { next = 'jump'; seek = CLIP_TIME.jumpFrom; }
    else if (st.airT >= K.fallAfter) next = 'fall';
  } else {
    const wasAir = st.airT;
    st.airT = 0;
    if ((prev === 'jump' || prev === 'air' || prev === 'fall') && wasAir >= K.landAfter) { next = 'land'; seek = CLIP_TIME.landFrom; }
    else if (prev === 'land' && st.modeT < (moving ? CLIP_TIME.landHoldMoving : CLIP_TIME.landHold)) next = 'land';
    else next = groundGait(st, speed, moving, !!inp.run, swim, K);
  }
  const changed = next !== prev || seek !== null;
  if (changed) { st.motion = next; st.modeT = 0; }
  // rate: walk and run at the ground speed (no foot slide), swim at its stroke pace, the jump and landing sped up
  let rate = 1;
  if (next === 'walk' || next === 'wade') rate = clamp(speed / K.walkSpeed, 0.5, K.walkMax);
  else if (next === 'run') rate = clamp(speed / K.runSpeed, 0.6, 2.4);
  else if (next === 'swim') rate = clamp(speed / K.swimSpeed, 0.6, 1.8);
  else if (next === 'jump') rate = CLIP_TIME.jumpRate;
  else if (next === 'land') rate = moving ? CLIP_TIME.landRate * 1.4 : CLIP_TIME.landRate;
  // lean into a turn as a runner does (tan lean = v·ω / g), strongly softened and capped at 5° (owner 2026-12-10:
  // 12° read as uncanny), on the ground only; eased (~0.25 s)
  const turn = +inp.turn || 0;
  const LEAN_MAX = 5 * Math.PI / 180;
  const want = !inAir && swim < K.swimAt ? clamp(Math.atan(speed * turn / 9.81) * 0.35, -LEAN_MAX, LEAN_MAX) : 0;
  st.lean += (want - st.lean) * (1 - Math.exp(-dt / 0.25));
  // wading: arms come out as the water rises (eased ~0.3 s)
  const wadeWant = swim < K.swimAt ? clamp((swim - 0.15) / 0.5, 0, 1) : 0;
  st.wade += (wadeWant - st.wade) * (1 - Math.exp(-dt / 0.3));
  return { motion: next, clip: CLIP_OF[next], changed, fade: FADE[next] ?? 0.2, rate, seek, lean: st.lean, wade: st.wade };
}

function groundGait(st, speed, moving, run, swim, K) {
  if (!moving) return 'idle';
  const deep = swim >= K.wadeRunMax;
  const fastWalk = K.walkMax * K.walkSpeed;
  const wasRun = st.motion === 'run';
  const runs = !deep && ((run && speed >= K.runAsk) || speed > (wasRun ? fastWalk * 0.92 : fastWalk));
  if (runs) return 'run';
  return swim > 0.15 ? 'wade' : 'walk';
}

// ------------------------------------------------------------------ drawing (three.js and Tabard load on first use)

let mods = null;
const loadMods = () => (mods ??= Promise.all([
  import(TABARD + 'tabard.js'), import(TABARD + 'anims-extra.js'), import(TABARD + 'preset.js'),
]).then(([tabard, extra, preset]) => ({ tabard, extra, preset })));

const QUALITY = {
  low: { texSize: 512, cloth: 'low' },
  medium: { texSize: 'auto', cloth: 'high' },
  high: { texSize: 1024, cloth: 'high' },
};
/** The explorer worn when no look is given and no traveller is saved: Trailwarden leathers + a travelling cape. */
export const DEFAULT_ITEMS = ['trailwarden_head', 'shoulders_trailwarden', 'chest_trailwarden', 'belt_trailwarden', 'bracers_trailwarden', 'hands_trailwarden', 'legs_trailwarden', 'feet_trailwarden', 'sword_arming', 'cape_wanderer'];
/** Every clip the hero can play (warm builds them all). */
export const HERO_CLIPS = ['idle', 'walk', 'run', 'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Swim_Fwd_Loop', 'Swim_Idle_Loop'];

/** What to build from a look: { body, items, look, banner, bannerOn, showHelm, showCape, faceOpen } */
async function inputsOf(look, M) {
  const data = await M.tabard.loadTabardData();
  if (!look) look = M.preset.readTraveller(data);
  if (!look) return { body: 'male', items: DEFAULT_ITEMS.filter(id => data.items.items[id]), look: null };
  if (look.format === M.preset.PRESET_FORMAT) {
    const r = M.preset.resolvePreset(look, { data });
    return { body: r.body, items: r.items, look: r.look, banner: r.banner, bannerOn: r.bannerOn, showHelm: r.showHelm, showCape: r.showCape, faceOpen: r.faceOpen };
  }
  return { body: look.body === 'female' ? 'female' : 'male', items: (look.items || []).filter(id => data.items.items[id]), look: look.look || null };
}

export function createHero({ THREE, scene = null, quality = 'medium', look = null } = {}) {
  const Q = QUALITY[quality] || QUALITY.medium;
  const group = new THREE.Group(); group.name = 'planetkit-hero';
  const pivot = new THREE.Group(); pivot.name = 'hero-pivot'; group.add(pivot);   // the lean and the float move this
  const st = heroState();
  const inp = { speed: 0, moving: false, run: false, air: false, vy: 0, swim: 0, turn: 0, grounded: true };
  const K = { ...GAIT };
  const stats = { ms: 0, clip: 'idle', motion: 'idle', tris: 0, draws: 0 };
  let t = null, x = null, disposed = false, stowedHidden = false;
  const _q = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _v = new THREE.Vector3(), _m = new THREE.Matrix4();
  const hero = {
    group, stats, quality,
    /** Standing height (m, soles to the top of the head or headwear) and the body's collision radius (m). */
    height: 1.8, radius: 0.3,   // radius: the body (shoulders), not the cape or shoulder guards
    /** How far below the water surface hero.group sits while swimming (m); also the wading depth where swimming starts. */
    swimDepth: 1.3,
    get tabard() { return t; },
    get motion() { return st.motion; },
    ready: null,
    set(o = {}) { for (const k in o) if (k in inp) inp[k] = o[k]; },
    update,
    warm,
    footY,
    dispose,
  };

  hero.ready = (async () => {
    const M = await loadMods();
    const L = await inputsOf(look, M);
    t = await M.tabard.createTabard({ ...L, clip: 'idle', texSize: Q.texSize, clothDetail: Q.cloth });
    if (disposed) { t.dispose(); return hero; }
    x = await M.extra.addAnims(t);
    await x.warm(['walk', 'run']);   // the new walk and run are built once per body (5-40 ms each), here, not on the first step
    K.walkSpeed = x.walkSpeed || K.walkSpeed; K.runSpeed = x.runSpeed || K.runSpeed;
    t.sheathe(true);   // an explorer: weapons at the hip / on the back
    t.group.traverse(o => { if (o.isMesh) o.castShadow = true; });
    pivot.add(t.group);
    t.update(0);
    measure();
    return hero;
  })();

  function measure() {
    group.updateMatrixWorld(true);
    const box = new THREE.Box3();
    // the skinned bounds in the idle pose: sample the body mesh's vertices through the skeleton
    t.group.traverse(o => {
      if (!o.isSkinnedMesh || !o.visible) return;
      const p = o.geometry.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); box.expandByPoint(v); }
    });
    _m.copy(group.matrixWorld).invert(); box.applyMatrix4(_m);
    if (isFinite(box.max.y)) {
      hero.height = +box.max.y.toFixed(3);
    }
    const s = t.stats(); stats.tris = s.triangles; stats.draws = s.draws;
  }

  // the clean pose of bones this file turns after Tabard's update (put back before the next update, so a turn never
  // stacks on last frame's when the mixer leaves a bone alone)
  const clean = new Map();
  function restore() { for (const [b, q] of clean) b.quaternion.copy(q); clean.clear(); }
  function keep(b) { if (!clean.has(b)) clean.set(b, b.quaternion.clone()); }

  const actionOf = name => t._mixer._actions.find(a => a.getClip().name === name);
  function applyRate(d) {
    if (d.motion === 'walk' || d.motion === 'wade' || d.motion === 'run') { if (x.current === d.clip) x.setCurrentRate(d.rate); return; }
    const a = actionOf(d.clip); if (!a) return;
    a.timeScale = d.rate;
    if (d.changed && d.seek != null) a.time = d.seek;
  }

  function update(dt) {
    if (!t) return;
    const t0 = performance.now();
    dt = Math.min(Math.max(dt, 0), 0.1);
    const d = heroStep(st, inp, dt, K);
    if (d.changed) t.play(d.clip, d.fade);
    applyRate(d);
    restore();
    t.update(dt);
    // swimming: the library swim clips float the body round the clip's own origin (the surface); lift it by the share
    // of swim clip showing, so the hips stay put through the blend and group + swimDepth is the surface
    let w = 0;
    for (const a of t._mixer._actions) { const n = a.getClip().name; if ((n === 'Swim_Fwd_Loop' || n === 'Swim_Idle_Loop') && a.isRunning()) w += a.getEffectiveWeight(); }
    pivot.position.y = hero.swimDepth * Math.min(1, w);
    // weapons put away (at the hip / on the back) are left out while swimming: they stuck up out of the water
    const hide = w > 0.5;
    if (hide !== stowedHidden) { stowedHidden = hide; t.group.traverse(o => { if (o.userData.held) o.visible = !hide; }); }
    pivot.rotation.z = -d.lean;   // + lean = toward +x (the body's left): about +z that is a negative turn
    if (d.wade > 0.01) armsOut(d.wade * (d.motion === 'idle' ? 0.6 : 1));
    stats.motion = d.motion; stats.clip = d.clip;
    stats.ms = performance.now() - t0;
  }

  // wading: the upper arms lifted out from the sides (up to ~28°), turned about the body's forward axis
  function armsOut(k) {
    t.group.updateMatrixWorld(true);
    t.root.getWorldQuaternion(_qa);
    for (const [n, sgn] of [['upperarm_l', -1], ['upperarm_r', 1]]) {
      const b = t.bones[n]; if (!b) continue;
      keep(b);
      b.getWorldQuaternion(_q);
      _v.set(0, 0, 1).applyQuaternion(_qa).applyQuaternion(_q.invert()).normalize();
      b.quaternion.multiply(_q.setFromAxisAngle(_v, sgn * 0.62 * k));
    }
    for (const [n, sgn] of [['lowerarm_l', 1], ['lowerarm_r', 1]]) {   // forearms a little forward and up
      const b = t.bones[n]; if (!b) continue;
      keep(b);
      b.quaternion.multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), -sgn * 0.25 * k));
    }
    t.group.updateMatrixWorld(true);
  }

  /** The lowest foot bone's height in hero.group's frame (m): ~0.05–0.1 standing; for a ground check or a camera. */
  function footY() {
    if (!t) return 0;
    group.updateMatrixWorld(true);
    _m.copy(group.matrixWorld).invert();
    let y = Infinity;
    for (const n of ['foot_l', 'foot_r', 'ball_l', 'ball_r']) { const b = t.bones[n]; if (b) y = Math.min(y, _v.setFromMatrixPosition(b.matrixWorld).applyMatrix4(_m).y); }
    return isFinite(y) ? y : 0;
  }

  /**
   * Build everything before the hero shows (lessons rule 29): every clip it can play is built and posed once, and the
   * renderer compiles the body's shaders with this scene's lights off to the side (KHR_parallel_shader_compile). Then
   * hero.group goes into the scene, posed in the idle. Call it after the scene's lights exist.
   */
  async function warm(renderer, camera, sc = scene) {
    await hero.ready;
    if (!t) return hero;
    const mixer = t._mixer;
    // each clip's first frame through the real play path (actions and their bindings made now, not mid-walk)
    for (const c of HERO_CLIPS) { t.play(c, 0); t.update(1 / 60); }
    t.play('idle', 0); t.update(0);
    st.motion = 'idle'; st.modeT = 0;
    if (sc && !group.parent) sc.add(group);
    group.updateMatrixWorld(true);
    if (renderer?.compileAsync) await Promise.race([renderer.compileAsync(group, camera, sc || group).catch(() => {}), new Promise(r => setTimeout(r, 6000))]);
    else if (renderer?.compile) renderer.compile(sc || group, camera);
    void mixer;
    measure();
    return hero;
  }

  function dispose() {
    disposed = true;
    group.parent?.remove(group);
    if (t) { t.dispose(); pivot.remove(t.group); }
    t = null;
  }
  return hero;
}

// ------------------------------------------------------------------ townsfolk as Tabard bodies

/**
 * N townsfolk as full Tabard bodies, dressed by job (Tabard js/trades.js dressFor) — for the few people nearest the
 * walker. Tabard has no instanced crowd path: each body is its own skinned mesh + face + hair (+ a hat), about 4–6
 * draws. What makes a crowd cheaper is already built in: people dressed alike share ONE body texture and one face
 * texture (Tabard TEXTURE_SHARING), clips are built once per body type for everyone (anims-extra shared cache), and
 * bodies are built a slice per frame (createTabard `pace`) so a crowd never stalls a frame.
 *
 *   const folk = createTabardFolk({ THREE, scene, quality, count, people })   // people: Schedule Kit roster entries
 *   await folk.ready; await folk.warm(renderer, camera, scene)
 *   folk.set(i, { pos: [x, y, z] | Vector3, facing: rad about y, speed: m/s, q?: Quaternion (whole turn, wins over facing) })
 *   folk.update(dt)      folk.group (holds every body)      folk.stats { ms, tris, draws, count }      folk.dispose()
 * Each body's frame is the hero's: feet at y = 0, facing +z.
 */
export function createTabardFolk({ THREE, scene = null, quality = 'medium', count = 4, people = null } = {}) {
  const texSize = quality === 'high' ? 'auto' : 512;
  const group = new THREE.Group(); group.name = 'planetkit-tabard-folk';
  const bodies = new Array(count).fill(null);
  const want = Array.from({ length: count }, () => ({ pos: new THREE.Vector3(), facing: 0, speed: 0, q: null, motion: 'idle' }));
  const stats = { ms: 0, tris: 0, draws: 0, count: 0, buildMs: 0 };
  let disposed = false;
  const nextFrame = () => new Promise(r => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 16)));
  const ready = (async () => {
    const M = await loadMods();
    const trades = await import(TABARD + 'trades.js');
    const [W, D] = await Promise.all([trades.loadTrades(), M.tabard.loadTabardData()]);
    const t0 = performance.now();
    for (let i = 0; i < count && !disposed; i++) {
      const p = people?.[i] || { id: 'folk-' + i, role: 'villager', seed: trades.hashOf('planetkit-folk', i) };
      const body = trades.hashOf(p.seed ?? p.id, 'body') % 2 ? 'female' : 'male';
      const d = trades.dressFor(p, W, D.items, { sex: body, tools: false });
      const tb = await M.tabard.createTabard({ body, items: d.items, clip: 'idle', texSize, clothDetail: 'low', pace: nextFrame });
      if (disposed) { tb.dispose(); break; }
      const x = await M.extra.addAnims(tb);
      await x.warm(['walk']);
      tb.sheathe(true);
      group.add(tb.group);
      bodies[i] = { t: tb, x, motion: 'idle' };
    }
    stats.buildMs = performance.now() - t0;
    count0();
  })();
  function count0() {
    let tris = 0, draws = 0, n = 0;
    for (const b of bodies) if (b) { const s = b.t.stats(); tris += s.triangles; draws += s.draws; n++; }
    stats.tris = tris; stats.draws = draws; stats.count = n;
  }
  return {
    group, stats, ready,
    set(i, o = {}) {
      const w = want[i]; if (!w) return;
      if (o.pos) Array.isArray(o.pos) ? w.pos.fromArray(o.pos) : w.pos.copy(o.pos);
      if (o.facing != null) w.facing = o.facing;
      if (o.speed != null) w.speed = o.speed;
      if (o.q !== undefined) w.q = o.q ? (w.q || new THREE.Quaternion()).copy(o.q) : null;
    },
    update(dt) {
      const t0 = performance.now();
      for (let i = 0; i < count; i++) {
        const b = bodies[i]; if (!b) continue;
        const w = want[i], g = b.t.group;
        g.position.copy(w.pos);
        if (w.q) g.quaternion.copy(w.q); else g.rotation.set(0, w.facing, 0);
        const m = w.speed >= (b.motion === 'walk' ? GAIT.still : GAIT.start) ? 'walk' : 'idle';
        if (m !== b.motion) { b.t.play(m, 0.25); b.motion = m; }
        if (m === 'walk' && b.x.current === 'walk') b.x.setCurrentRate(clamp(w.speed / (b.x.walkSpeed || GAIT.walkSpeed), 0.5, GAIT.walkMax));
        b.t.update(dt);
      }
      stats.ms = performance.now() - t0;
    },
    /** As hero.warm: shaders compiled with the scene's lights before the bodies show; adds folk.group to the scene. */
    async warm(renderer, camera, sc = scene) {
      await ready;
      for (const b of bodies) if (b) { b.t.play('walk', 0); b.t.update(1 / 60); b.t.play('idle', 0); b.t.update(0); b.motion = 'idle'; }
      if (sc && !group.parent) sc.add(group);
      group.updateMatrixWorld(true);
      if (renderer?.compileAsync) await Promise.race([renderer.compileAsync(group, camera, sc || group).catch(() => {}), new Promise(r => setTimeout(r, 6000))]);
      count0();
    },
    dispose() {
      disposed = true;
      group.parent?.remove(group);
      for (const b of bodies) if (b) { group.remove(b.t.group); b.t.dispose(); }
      bodies.fill(null);
    },
  };
}
