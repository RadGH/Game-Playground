// Spell Kit — layered, phased spell visuals for three.js games (owner 2026-11-23: "more elaborate spell effects like
// in [a classic MMO]": hands that light up while you aim, ground spells with a projected rune, a rising see-through wall and many
// textured emitters, and real impacts).
//
//   import { createSpellKit } from '../../avatar-3d/spellkit/js/spellkit.js';
//   const kit = await createSpellKit({ THREE, scene, camera, renderer, visuals, heightAt, quality: 'high' });
//   kit.warm();                                                     // compile every material now, not mid-fight
//   const w = kit.windup(hero.group, 'fire_bolt', { hands: [bones.hand_l, bones.hand_r] });
//   const aim = kit.indicator('circle', { at, radius: 4, kind: 'friendly' });  aim.set({ at }) … aim.stop();
//   const tg = kit.indicator('ring', { at, radius: 6, inner: 2, kind: 'danger', fill: 0 });  tg.set({ fill }) … tg.flash(0.3);
//   kit.release(w);
//   const hit = await kit.missile(handPos, target, 'fire_bolt');  kit.impact(hit, 'fire_bolt');
//   kit.ground(at, 'ring_of_dawn', { radius: 5, seconds: 8 });     kit.aura(target, 'aura_burning');
//   every frame: kit.update(dt)  (and add kit.shakeOffset to the camera if you want the kit's camera shake)
//
// Visuals are data (spell-visuals.json): per phase (windup / release / travel / impact / linger / aura / beam / sweep)
// a list of layers: emitter, flipbook, decal, shell, ribbon, arc, sweep, mesh, light, shake, cloud (a storm cloud / sky
// rift hanging over an area, 2026-12-04). README.md has the fields.
// Builds on avatar-3d/js/spellfx.js: its element palettes and names are the kit's colours.
import { ELEMENT_PALETTE, elementName } from '../../js/spellfx.js';
import { loadSpellTextures } from './textures.js';
import { validateVisuals } from './schema.js';
import { mergeVisuals, KIT_VISUALS_URL } from './visuals-data.js';
import { seeded, emitAngles, areaStage, dropPlan, missileBend, bentPoint } from './patterns.js';
import { ParticlePool, Emitter } from './particles.js';
import {
  Pool, makeGround, drape, shellGeometries, makeShell, makeRibbon, fillRibbon, meshGeometries, makeGlow, makeLight,
} from './layers.js';

const TEXTURES = new URL('../textures/', import.meta.url);

/** Extra colour sets beyond spellfx's elements (school name → palette). Hex numbers. */
export const EXTRA_PALETTE = {
  blood: { hot: 0xff9a8a, mid: 0xd0202a, deep: 0x5a0610, smoke: 0x2a0608 },
  fel: { hot: 0xeaffb0, mid: 0x8adf20, deep: 0x2a6a08, smoke: 0x1a2a08 },
  dawn: { hot: 0xffffff, mid: 0xffd27a, deep: 0xff9a3a, smoke: 0xfff0d0 },
  moon: { hot: 0xffffff, mid: 0xc8d8ff, deep: 0x6a80d0, smoke: 0xd0d8ff },
  haste: { hot: 0xffffff, mid: 0x9af0ff, deep: 0x2a9ad0, smoke: 0xc0f0ff },
};
/** Texture school for `{school}` in texture names (rune_{school}). */
const TEX_SCHOOL = { ice: 'frost', frost: 'frost', fire: 'fire', holy: 'holy', nature: 'nature', arcane: 'arcane', shadow: 'shadow',
  lightning: 'lightning', poison: 'poison', physical: 'arcane', bleed: 'shadow', blood: 'shadow', fel: 'poison', dawn: 'holy', moon: 'arcane', haste: 'lightning', true: 'arcane' };

// Pool sizes per quality. Since the Oathwild spell-look round (2026-11-26, "TRIPLE the amount of graphics") every
// visual draws ~3x the pieces and phones draw the same counts as desktops: 'low' only has smaller pools and budget
// (the global cap, which the pressure() slow-down keeps storms under) and 2 lights instead of 6 — never 0, so a
// phone's spells still light the ground (lights are pooled and never toggled: lessons rule 29).
export const QUALITY = {
  high: { budget: 9000, normalShare: 0.5, ground: 220, shells: { cylinder: 40, cone: 6, funnel: 6, dome: 10, sphere: 12 }, ribbons: 80, glows: 16, glowsBy: { shard: 32, core: 24, hammer: 4, sword: 6, axe: 4, mace: 4 }, lights: 6 },
  low: { budget: 6000, normalShare: 0.5, ground: 160, shells: { cylinder: 28, cone: 4, funnel: 4, dome: 6, sphere: 8 }, ribbons: 56, glows: 12, glowsBy: { shard: 24, core: 18, hammer: 3, sword: 4, axe: 3, mace: 3 }, lights: 2 },
};
/** A contrasting accent per school (the Paladin's gold + cyan): sparks, rims and shards that pop off the main colour. */
export const ACCENT = {
  fire: 0xffe25a, ice: 0xe6d6ff, frost: 0xe6d6ff, holy: 0x9de9ff, dawn: 0x9de9ff, nature: 0xfff07a, arcane: 0x7af0ff,
  shadow: 0xff5ad0, lightning: 0xfff6b0, poison: 0xd07aff, physical: 0xffa040, bleed: 0xffb050, blood: 0xffb050,
  fel: 0xfff07a, moon: 0xfff0c0, haste: 0xfff6b0, true: 0xffffff,
};
/** Phases that play once and are done (decals etc. default to a 1 s life). */
const ONE_SHOT = new Set(['impact', 'release', 'point', 'area', 'ghost']);

/**
 * Points spread over a spell's TRUE shape (Thousandvale's ringPoints / arcPoints / fillPoints): the impact is repeated
 * at each so an area reads at its real size. o: at [x,y,z], dir {x,z}, radius, angle (radians, arc), length (line), n.
 * shape: 'arc' (across a swing, at 0.75 x the reach) | 'ring' (round the rim) | 'line' (along a beam) | 'disc' (filling
 * a circle, golden-angle spiral) | 'point'. Pure (no three.js): returns [[x, y, z], …].
 */
export function shapePoints(shape, { at = [0, 0, 0], dir = { x: 0, z: 1 }, radius = 3, angle = 1.6, length = 8, n = 6 } = {}) {
  const [x0, y0, z0] = Array.isArray(at) ? at : [at.x, at.y, at.z];
  const dl = Math.hypot(dir.x, dir.z) || 1, dx = dir.x / dl, dz = dir.z / dl;
  const out = [];
  if (shape === 'ring') for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push([x0 + Math.sin(a) * radius, y0, z0 + Math.cos(a) * radius]); }
  else if (shape === 'arc') {
    const r = radius * 0.75, a0 = Math.atan2(dx, dz);
    for (let i = 0; i < n; i++) { const a = a0 + (n === 1 ? 0 : (i / (n - 1) - 0.5) * angle); out.push([x0 + Math.sin(a) * r, y0, z0 + Math.cos(a) * r]); }
  } else if (shape === 'line') for (let i = 0; i < n; i++) { const d = length * (i + 0.5) / n; out.push([x0 + dx * d, y0, z0 + dz * d]); }
  else if (shape === 'disc') for (let i = 0; i < n; i++) { const r = radius * Math.sqrt((i + 0.5) / n), a = i * 2.39996; out.push([x0 + Math.sin(a) * r, y0, z0 + Math.cos(a) * r]); }
  else out.push([x0, y0, z0]);
  return out;
}

const rnd = (r) => Array.isArray(r) ? r[0] + Math.random() * (r[1] - r[0]) : (r ?? 0);
const env = (t, life, fin, fout, stopAt) => {
  let e = fin > 0 ? Math.min(1, t / fin) : 1;
  if (Number.isFinite(life) && fout > 0) e = Math.min(e, Math.max(0, (life - t) / fout));
  if (stopAt != null) e = Math.min(e, Math.max(0, 1 - (t - stopAt) / Math.max(0.05, fout || 0.3)));
  return Math.max(0, e);
};

export async function createSpellKit(opts = {}) {
  const kit = new SpellKit(opts);
  await kit.load(opts);
  return kit;
}

export class SpellKit {
  constructor({ THREE, scene, camera, renderer = null, quality = 'high', heightAt = null, onShake = null, budget = null } = {}) {
    if (!THREE || !scene) throw new Error('createSpellKit needs { THREE, scene }');
    this.THREE = THREE; this.scene = scene; this.camera = camera; this.renderer = renderer;
    this.quality = quality === 'low' ? 'low' : 'high';
    this.Q = { ...QUALITY[this.quality] }; if (budget) this.Q.budget = budget;
    this.heightAt = heightAt;   // (x, z) → ground y; null = flat ground at y 0
    this.onShake = onShake;
    this.effects = new Set();
    this.time = 0; this.waits = [];
    this.trauma = 0; this.shakeOffset = new THREE.Vector3(); this.shakeOn = true;   // shakeOn: the game's Settings toggle
    this.visuals = {}; this.spellMap = {}; this.fallback = {};
    this._v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    this.counts = { spawnRefused: 0, stolen: 0 };
  }

  async load({ visuals = null, textures = null } = {}) {
    const THREE = this.THREE, Q = this.Q;
    this.tex = await loadSpellTextures(THREE, textures ? new URL(textures, location.href) : TEXTURES);
    // K10: the visuals are the kit's own (data/visuals.json); a game's file holds its mapping and says kitVisuals: true
    if (visuals) {
      const raw = typeof visuals === 'string' || visuals instanceof URL ? await fetch(visuals).then(r => r.json()) : visuals;
      if (raw.kitVisuals) this.kitBase = await fetch(KIT_VISUALS_URL).then(r => r.json());   // kept: a later setVisuals of a game file merges too
      this.setVisuals(raw);
    }
    this.root = new THREE.Group(); this.root.name = 'spellkit'; this.scene.add(this.root);
    // particles: two pools, two draw calls
    this.pools = {
      add: new ParticlePool(THREE, { capacity: Q.budget, atlas: this.tex.atlas, cellsPerRow: this.tex.cellsPerRow, blending: THREE.AdditiveBlending, name: 'glow' }),
      normal: new ParticlePool(THREE, { capacity: Math.round(Q.budget * Q.normalShare), atlas: this.tex.atlas, cellsPerRow: this.tex.cellsPerRow, blending: THREE.NormalBlending, name: 'smoke' }),
    };
    this.root.add(this.pools.add.mesh, this.pools.normal.mesh);
    // pooled layers
    const add = it => { this.root.add(it.obj); return it; };
    this.grounds = new Pool(() => add(makeGround(THREE, this.tex)), Q.ground);
    this.shellGeo = shellGeometries(THREE);
    this.shells = {};
    for (const [k, g] of Object.entries(this.shellGeo)) this.shells[k] = new Pool(() => add(makeShell(THREE, this.tex, g)), Q.shells[k] ?? 4);
    this.ribbons = new Pool(() => add(makeRibbon(THREE, this.tex)), Q.ribbons);
    this.meshGeo = meshGeometries(THREE);
    this.glows = {};
    // glowsBy: busier shapes get bigger pools (a 5-missile volley = 5 shards in the air per caster; meteors, orbs = cores)
    for (const [k, g] of Object.entries(this.meshGeo)) this.glows[k] = new Pool(() => add(makeGlow(THREE, g)), Q.glowsBy?.[k] ?? Q.glows);
    this.lights = new Pool(() => add(makeLight(THREE)), Q.lights);
    return this;
  }

  /** visuals: a game's visuals object ({ visuals, spells, fallback }; with kitVisuals: true the kit's own visuals are
   *  put under its own — known once load() has fetched them), or the kit's own file. */
  setVisuals(data) {
    if (data?.kitVisuals && this.kitBase) data = mergeVisuals(this.kitBase, data);
    const vis = { ...(data.visuals || data) };
    // `ref`: borrow another visual's phases, then change what the entry lists (school, scale, a phase…)
    for (const [id, v] of Object.entries(vis)) {
      let base = v, guard = 0;
      while (base.ref && vis[base.ref] && guard++ < 8) base = { ...vis[base.ref], ...base, ref: vis[base.ref].ref };
      vis[id] = base;
    }
    this.visuals = vis;
    this.spellMap = data.spells || {};
    this.problems = validateVisuals(data, this.tex?.ids());
    if (this.problems.length) console.warn('spellkit: visual data problems —\n' + this.problems.join('\n'));
    this.fallback = data.fallback || {};
  }

  // ---------------------------------------------------------------------------------------------- budget
  liveParticles() { return this.pools.add.n + this.pools.normal.n; }
  overBudget() { const o = this.liveParticles() >= this.Q.budget; if (o) this.counts.spawnRefused++; return o; }
  /** emitters slow down as the budget fills: full rate below 60%, down to 20% at the cap */
  pressure() { const f = this.liveParticles() / this.Q.budget; return f < 0.6 ? 1 : Math.max(0.2, 1 - (f - 0.6) / 0.4 * 0.8); }

  // ---------------------------------------------------------------------------------------------- lookup
  /**
   * The visual for a game spell: spells map (id → visual id or { visual, school, scale }), then fallback by
   * `<targetKind>:<element>`, then `<targetKind>`, then 'generic'. `row` (optional) = { kind, element }.
   */
  visualFor(spellId, row = null) {
    let m = this.spellMap[spellId];
    if (typeof m === 'string') m = { visual: m };
    if (!m && row) {
      const k = this.fallback[`${row.kind}:${row.element}`] || this.fallback[row.kind];
      if (k) m = typeof k === 'string' ? { visual: k, school: row.element } : { school: row.element, ...k };
    }
    if (!m || !this.visuals[m.visual]) m = { ...(m || {}), visual: this.visuals.generic ? 'generic' : Object.keys(this.visuals)[0] };
    return m;
  }

  /** visual id or a spell id or { visual, school, scale } → { def, school, scale } */
  resolve(id, extra = {}) {
    if (id && id.def) return { ...id, scale: id.scale * (extra.scale ?? 1), school: extra.school || id.school };   // already resolved
    let ref = typeof id === 'object' && id ? id : (this.visuals[id] ? { visual: id } : this.visualFor(id));
    const def = this.visuals[ref.visual];
    if (!def) throw new Error('spellkit: unknown visual ' + JSON.stringify(id));
    return { id: ref.visual, def, school: extra.school || ref.school || def.school || 'arcane', scale: (extra.scale ?? 1) * (ref.scale ?? 1), palette: ref.palette || extra.palette || null };
  }

  // ---------------------------------------------------------------------------------------------- phases
  /** Hands light up and gather power. Loops until release()/stop(). */
  windup(caster, visual, { hands = null, scale, school, height = 1.8 } = {}) {
    const r = this.resolve(visual, { scale, school });
    const fx = this.effect(r, 'windup', { caster, hands, height, loop: true });
    fx.addLayers(r.def.windup);
    return { fx, visual: r, caster, hands, height, stop: () => fx.stop(), release: o => this.release({ fx, visual: r, caster, hands, height }, o) };
  }

  /** End a windup with the release flash at the hands. */
  release(handle, { scale } = {}) {
    if (!handle) return null;
    handle.fx?.stop();
    const r = scale ? { ...handle.visual, scale: handle.visual.scale * scale } : handle.visual;
    if (!r.def.release) return null;
    const fx = this.effect(r, 'release', { caster: handle.caster, hands: handle.hands, height: handle.height });
    fx.addLayers(r.def.release);
    return fx;
  }

  /**
   * Targeting indicator. shape: circle | cone | line (rect) | ring (a circle with a safe middle: `inner` metres).
   * opts: at, dir, radius, length, width, angle (radians), inner, kind: valid | invalid | friendly | hostile | neutral,
   * valid (false → invalid colour), color/edge (override).
   * A TELEGRAPH (a monster's blow coming — Oathwild D5): `fill` 0..1 (null = the aiming look) fills the shape from the
   * inside out (centre / caster / the ring's inner edge) to the rim; drawn with normal blending so it reads on bright
   * ground; `flash(seconds)` lights the whole shape as the blow lands, fades it out and stops it.
   * Returns { set(opts), flash(seconds), stop() }.
   */
  indicator(shape = 'circle', opts = {}) {
    const THREE = this.THREE, it = this.grounds.get();
    const st = { shape, at: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, 1), radius: 3, length: 8, width: 1.6, angle: Math.PI / 2, inner: 0, kind: 'valid', fill: null, t: 0, alive: true, flash: 0, flashFor: 0 };
    const SH = { circle: 1, cone: 2, line: 3, rect: 3, ring: 4 };
    const COL = { valid: [0x9af0ff, 0x2a80c0], friendly: [0xa8ffb0, 0x2a9a40], hostile: [0xffb070, 0xd02a10], invalid: [0xff8080, 0x901010], neutral: [0xfff0c0, 0xa08040], danger: [0xff5a2a, 0x7a0c06] };
    const self = this;
    const handle = {
      set(o = {}) {
        if (!st.alive) return handle;
        if (o.at) toVec(o.at, st.at);
        if (o.dir) { st.dir.set(o.dir.x, 0, o.dir.z); if (st.dir.lengthSq() < 1e-6) st.dir.set(0, 0, 1); st.dir.normalize(); }
        for (const k of ['radius', 'length', 'width', 'angle', 'kind', 'inner']) if (o[k] != null) st[k] = o[k];
        if ('fill' in o) st.fill = o.fill == null ? null : Math.max(0, Math.min(1, o.fill));
        if (o.valid === false) st.kind = 'invalid'; else if (o.valid === true && st.kind === 'invalid') st.kind = 'valid';
        const sh = SH[st.shape] || 1;
        let box;
        if (sh === 1 || sh === 4) box = [-st.radius, st.radius, -st.radius, st.radius];
        else if (sh === 2) { const w = Math.sin(Math.min(Math.PI / 2, st.angle / 2)) * st.length; box = [-w, w, st.angle > Math.PI ? -st.length : -0.2, st.length]; }
        else box = [-st.width / 2, st.width / 2, 0, st.length];
        drape(it, self.heightAt, st.at.x, st.at.z, st.dir, box, 0.06);
        const u = it.u;
        u.uShape.value = sh; u.uHalf.value = sh === 1 || sh === 4 ? st.radius : st.length * 0.5;
        u.uDims.value.set(sh === 3 ? st.length : (sh === 1 || sh === 4 ? st.radius : st.length), sh === 2 ? st.angle : st.width, 0);
        u.uInner.value = sh === 4 ? Math.min(st.inner, st.radius - 0.2) : 0;
        u.uFill.value = st.fill == null ? -1 : st.fill;
        const c = o.color != null ? [o.color, o.edge ?? o.color] : COL[st.kind] || COL.valid;
        u.uCol.value.set(c[0]); u.uEdge.value.set(c[1]);
        u.uMap.value = self.tex.map('ring_reticle'); u.uRim.value = self.tex.map('band_runes');
        it.obj.material.blending = st.fill == null ? THREE.AdditiveBlending : THREE.NormalBlending;
        it.obj.visible = true;
        return handle;
      },
      /** the blow landed: the whole shape lights up and fades over `seconds`, then the indicator stops */
      flash(seconds = 0.3) { if (!st.alive) return handle; st.flash = 1; st.flashFor = Math.max(0.05, seconds); if (st.fill != null) { st.fill = 1; it.u.uFill.value = 1; } return handle; },
      stop() { if (st.alive) { st.alive = false; it.u.uFill.value = -1; it.u.uFlash.value = 0; it.obj.material.blending = THREE.AdditiveBlending; if (it.owner === me) self.grounds.put(it); self.indicators.delete(tick); } },
      get state() { return st; },
    };
    const tick = dt => {
      st.t += dt; it.u.uTime.value = st.t;
      if (st.flashFor > 0) {
        st.flash = Math.max(0, st.flash - dt / st.flashFor);
        it.u.uFlash.value = st.flash; it.u.uOpacity.value = Math.min(1, 0.25 + st.flash);
        if (st.flash <= 0) handle.stop();
        return;
      }
      it.u.uOpacity.value = Math.min(1, st.t / 0.12);
    };
    const me = { steal: () => { st.alive = false; this.indicators.delete(tick); } }; it.owner = me;
    tick.kill = () => { st.alive = false; };   // clear(): the handle goes dead, so a later set() can't touch a reused item
    (this.indicators ||= new Set()).add(tick);
    handle.set(opts);
    return handle;
  }

  /**
   * A missile from → to (Vector3 / Object3D — an Object3D is followed, aimed at its chest). Or { dir, range }.
   * Resolves with the arrival point. opts: speed, arc, height (target chest height), scale, school.
   */
  missile(from, to, visual, { speed, arc, dir = null, range = 25, height = 1.8, scale, school, delay = 0, track = null, bend = null, layers = null } = {}) {
    const THREE = this.THREE, r = this.resolve(visual, { scale, school });
    const tr = r.def.travel || {};
    const start = toVec(from, new THREE.Vector3());
    const end = new THREE.Vector3();
    const target = to && to.isObject3D ? to : null;
    const aimAt = () => {
      if (target) { target.getWorldPosition(end); end.y += height * 0.6; }
      else if (to) toVec(to, end);
      else end.copy(start).addScaledVector(dir || new THREE.Vector3(0, 0, 1), range);
      return end;
    };
    aimAt();
    const fx = this.effect(r, 'travel', { point: start.clone(), loop: true });
    fx.missile = start.clone(); fx.missileVel = new THREE.Vector3();
    fx.dir.subVectors(end, start).normalize();
    fx.addLayers(layers || tr.layers || []);
    // bend: this missile's own curve in a volley ({ side, up, speed } from patterns.missileBend) — a sideways and upward
    // hump that starts at the hand and ends exactly on the target, and its own speed
    const sp = (speed ?? tr.speed ?? 16) * (bend?.speed ?? 1), ar = arc ?? tr.arc ?? 0;
    const _a = [0, 0, 0], _b = [0, 0, 0];
    let t = -delay; const prev = new THREE.Vector3().copy(start);
    let done = null;
    // track(out): a game-driven missile (a server projectile) — it goes where track() says each frame, starting from
    // `from` (the hand) and easing onto the tracked path over 0.12 s, until the returned handle's stop()
    const p = new Promise(resolve => {
      done = resolve;
      if (track) {
        const want = new THREE.Vector3(); let k0 = 0;
        fx.mover = dt => {
          t += dt; if (t < 0) return;
          track(want); k0 = Math.min(1, k0 + dt / 0.12);
          prev.copy(fx.missile);
          fx.missile.lerpVectors(start, want, k0);
          if (k0 >= 1) fx.missile.copy(want);
          fx.missileVel.subVectors(fx.missile, prev).divideScalar(Math.max(dt, 1e-4));
          if (fx.missileVel.lengthSq() > 1e-6) fx.dir.copy(fx.missileVel).normalize();
          fx.point.copy(fx.missile);
        };
        return;
      }
      fx.mover = dt => {
        t += dt; if (t < 0) return;
        aimAt();
        const dist = start.distanceTo(end), dur = Math.max(0.05, dist / sp);
        const k = Math.min(1, t / dur);
        prev.copy(fx.missile);
        if (bend) {
          _a[0] = start.x; _a[1] = start.y; _a[2] = start.z; _b[0] = end.x; _b[1] = end.y; _b[2] = end.z;
          const q = bentPoint(_a, _b, k, { arc: ar, side: bend.side, up: bend.up }); fx.missile.set(q[0], q[1], q[2]);
        } else {
          fx.missile.lerpVectors(start, end, k);
          fx.missile.y += ar * dist * 4 * k * (1 - k);
        }
        fx.missileVel.subVectors(fx.missile, prev).divideScalar(Math.max(dt, 1e-4));
        if (fx.missileVel.lengthSq() > 1e-6) fx.dir.copy(fx.missileVel).normalize();
        fx.point.copy(fx.missile);
        if (k >= 1) { fx.mover = null; fx.stop(); resolve(end.clone()); }
      };
    });
    p.fx = fx;
    /** end it where it is now (a server bolt that hit or ran out); resolves with that point */
    p.stop = () => { if (!fx.mover) return; fx.mover = null; fx.stop(); done(fx.missile.clone()); };
    p.where = () => fx.missile;
    return p;
  }

  /**
   * A ghost weapon (Oathwild #199): the visual's `ghost` phase at `at` — its mesh layers with `drop` fall onto the
   * point over `fall` seconds (the spell's own delay, so the hammer lands with the blast). opts: fall, dir, scale.
   */
  ghost(at, visual, { scale, school, fall = null, dir = null, radius = 1.5 } = {}) {
    const r = this.resolve(visual, { scale, school });
    if (!r.def.ghost) return null;
    const fx = this.effect(r, 'ghost', { point: toVec(at, new this.THREE.Vector3()), radius, dir });
    fx.fall = fall;
    fx.addLayers(r.def.ghost);
    return fx;
  }

  /** The burst where something lands. opts: scale, school, normal, radius, dir. */
  impact(at, visual, { scale, school, radius = 1.5, dir = null, target = null, height = 1.8 } = {}) {
    const r = this.resolve(visual, { scale, school });
    const fx = this.effect(r, 'impact', { point: toVec(at, new this.THREE.Vector3()), radius, dir, target, height });
    fx.addLayers(r.def.impact || []);
    return fx;
  }

  /**
   * The impact repeated over a spell's true shape (shapePoints): each point plays the visual's `point` phase (or its
   * impact when it has none), `every` seconds apart; then its `area` phase once at the centre with the real radius.
   * o: shape (arc|ring|line|disc), at, dir, radius, angle, length, n, every, y (lift of each point off the ground).
   */
  spread(visual, { shape = 'ring', at, dir = { x: 0, z: 1 }, radius = 3, angle = 1.6, length = 8, n = 8, every = 0.025, y = 0.5, scale, school, area = true } = {}) {
    const r = this.resolve(visual, { scale, school });
    const c = toVec(at, new this.THREE.Vector3());
    const pts = shapePoints(shape, { at: [c.x, c.y, c.z], dir, radius, angle, length, n });
    const phase = r.def.point ? 'point' : 'impact';
    const d3 = new this.THREE.Vector3(dir.x, 0, dir.z);
    pts.forEach((q, i) => {
      const go = () => {
        const v = new this.THREE.Vector3(q[0], this.heightAt ? this.heightAt(q[0], q[2]) + y : q[1], q[2]);
        this.effect(r, phase, { point: v, radius: Math.max(0.8, radius / Math.max(2, Math.sqrt(n))), dir: d3 }).addLayers(r.def[phase] || []);
      };
      if (i === 0 || !every) go(); else this.wait(i * every).then(go);
    });
    if (area && r.def.area) {
      const g = c.clone(); if (this.heightAt) g.y = this.heightAt(g.x, g.z);
      this.effect(r, 'area', { point: g, radius, dir: d3, length }).addLayers(r.def.area);
    }
    return pts;
  }

  /** Lingering ground effect (projected rune, rising wall, emitters). Returns a handle with stop(). */
  ground(at, visual, { radius, seconds, scale, school, dir = null, length } = {}) {
    const r = this.resolve(visual, { scale, school });
    const L = r.def.linger || {};
    const sec = seconds ?? L.seconds ?? 6;
    const fx = this.effect(r, 'linger', { point: toVec(at, new this.THREE.Vector3()), radius: radius ?? L.radius ?? 4, dir, length: length ?? L.length ?? 8, seconds: sec });
    if (this.heightAt) fx.point.y = this.heightAt(fx.point.x, fx.point.z);
    fx.addLayers(L.layers || []);
    return { fx, stop: () => fx.stop() };
  }

  /**
   * An AREA spell (a hailstorm, a fire pillar, a meteor shower…): placed on the ground at `at`, it plays the visual's
   * `storm` block — an optional telegraph (storm.warn: a circle filling on the ground for warn.seconds, then flashing),
   * the strike (the visual's impact phase, or storm.strike; one-shot, at the centre with the real radius), the lasting layers (storm.layers, for
   * storm.seconds) and the falling pieces (storm.drop: each piece flies from the sky onto its own spot in the circle,
   * drop.layers while falling and drop.impact where it lands; spread evenly by patterns.dropPlan), then storm.end.
   * Budget: drops come `drop.every` apart (`drop.everyLow` on phone quality) and are skipped as the particle budget
   * fills (kit.pressure()). opts: radius, seconds, warn (seconds, 0 = none), dir, scale, school, seed.
   * `drops: false` (2026-12-04, a game whose SERVER picks where the pieces land — Oathwild's Meteor Storm): no pieces of
   * its own; the game calls `handle.drop(spot, { warn })` for each one: a small telegraph circle fills on that spot for
   * `warn` s (drop.warn, default 0.7; radius drop.mark or opts.mark) and the piece falls from the sky to land as it
   * fills — never thinned by the budget, the mark is the fair warning. Returns { fx, stop(), plan, drop(spot, o) }.
   */
  area(at, visual, { radius, seconds, warn, dir = null, scale, school, seed, drops = true, mark = null } = {}) {
    const THREE = this.THREE, r = this.resolve(visual, { scale, school });
    const S = r.def.storm || {};
    const R = (radius ?? S.radius ?? 4) * r.scale, sec = seconds ?? S.seconds ?? 5;
    const W = warn ?? (typeof S.warn === 'object' ? S.warn.seconds : S.warn) ?? 0;
    const c = toVec(at, new THREE.Vector3()); if (this.heightAt) c.y = this.heightAt(c.x, c.z);
    const fx = this.effect(r, 'storm', { point: c, radius: R / r.scale, dir, seconds: W + sec });
    const D = S.drop, low = this.quality === 'low';
    const sd = seed ?? (this._casts = (this._casts || 0) + 1);
    const plan = D && drops !== false ? dropPlan({ ...D, every: (low && D.everyLow) || D.every }, sec, R, sd) : [];
    const marks = [];   // manual drops waiting to land: { tel, t0, warn, land, launched }
    const rng = seeded(sd * 31 + 7);
    let next = 0, struck = false, ended = false, tel = null, live = true;
    if (W > 0) tel = this.indicator('circle', { at: c, radius: R, kind: S.warn?.kind || 'danger', fill: 0 });
    const sky = new THREE.Vector3(), land = new THREE.Vector3();
    const slant = D?.slant || [0, 0];
    fx.mover = () => {
      const st = areaStage({ warn: W, seconds: sec, fadeOut: 0 }, fx.t);
      if (!live) { fx.mover = null; return; }
      if (st.stage === 'warn') { tel?.set({ fill: st.k }); return; }
      if (!struck) {
        struck = true;
        if (tel) { tel.flash(0.25); tel = null; }
        const strike = S.strike || r.def.impact;   // the strike = the visual's impact phase (or storm.strike)
        if (strike) this.effect(r, 'impact', { point: c.clone(), radius: R / r.scale, dir }).addLayers(strike);
        fx.addLayers(S.layers || []);
      }
      const s = fx.t - W;
      while (next < plan.length && plan[next].t <= s) {
        const d = plan[next++];
        if (rng() > this.pressure()) continue;   // the budget is filling: fewer pieces, never a pile-up
        land.set(c.x + d.x, 0, c.z + d.z); land.y = this.heightAt ? this.heightAt(land.x, land.z) : c.y;
        if (D.marked) drop(land.clone());   // drop.marked: each piece gets its own mark first (as the game's server drops do)
        else launch(land, D.fall ?? 0.45);
      }
      // manual drops (the server's spots): the mark fills, the piece leaves the sky `fall` s before it is full
      for (let i = marks.length - 1; i >= 0; i--) {
        const m = marks[i], k = (fx.t - m.t0) / m.warn;
        m.tel?.set({ fill: Math.max(0, Math.min(1, k)) });
        if (!m.launched && fx.t >= m.t0 + m.warn - m.fall) { m.launched = true; launch(m.land, Math.max(0.1, Math.min(m.fall, m.t0 + m.warn - fx.t + m.fall))); }
        if (k >= 1) { m.tel?.flash(0.22); marks.splice(i, 1); }
      }
      if (s >= sec && !marks.length) {
        if (!ended) { ended = true; if (S.end) this.effect(r, 'impact', { point: c.clone(), radius: R / r.scale, dir }).addLayers(S.end); }
        fx.mover = null;
      }
    };
    const launch = (spot, fall) => {
      const h = (D.height ?? 12) * r.scale;
      sky.set(spot.x + slant[0] * h * 0.25, spot.y + h, spot.z + (slant[1] ?? 0) * h * 0.25);
      const ds = Array.isArray(D.scale) ? D.scale[0] + rng() * (D.scale[1] - D.scale[0]) : (D.scale ?? 1);
      const piece = { ...r, scale: r.scale * ds };
      if (D.beam) {   // a bolt from the sky (lightning): drop.layers are arcs, the hit is at once
        this.beam(sky.clone(), [spot.clone()], piece, { seconds: D.beamSeconds ?? 0.22, hop: 0, layers: D.layers });
        if (D.impact) this.effect(piece, 'impact', { point: spot.clone(), radius: 0.8 }).addLayers(D.impact);
      } else this.missile(sky.clone(), spot.clone(), piece, { speed: sky.distanceTo(spot) / fall, arc: 0, layers: D.layers || [] })
        .then(p => { if (D.impact) this.effect(piece, 'impact', { point: p, radius: 0.8 }).addLayers(D.impact); });
    };
    const stop = () => { live = false; tel?.stop(); tel = null; for (const m of marks) m.tel?.stop(); marks.length = 0; fx.stop(); };
    /** a piece onto `spot` ([x, z] / [x, y, z] / Vector3) in `warn` s, with its own small telegraph circle */
    const drop = (spot, o = {}) => {
      if (!live || !D) return null;
      const p = Array.isArray(spot) && spot.length === 2 ? new THREE.Vector3(spot[0], 0, spot[1]) : toVec(spot, new THREE.Vector3());
      p.y = this.heightAt ? this.heightAt(p.x, p.z) : c.y;
      const wn = Math.max(0.05, o.warn ?? D.warn ?? 0.7);
      const tl = (o.mark ?? mark ?? D.mark ?? 1.5) > 0 ? this.indicator('circle', { at: p, radius: (o.mark ?? mark ?? D.mark ?? 1.5), kind: o.kind || D.markKind || 'danger', fill: 0 }) : null;
      marks.push({ tel: tl, t0: fx.t, warn: wn, fall: Math.min(wn, D.fall ?? 0.45), land: p, launched: false });
      if (!fx.mover) fx.mover = mover;   // the storm's own time ran out: keep going until this one lands
      return tl;
    };
    const mover = fx.mover;
    return { fx, stop, plan, drop };
  }

  /**
   * An EMITTER spell: a carrier (a slow orb, a spinning wheel, a totem on the ground) that shoots child spells while
   * it lasts, then bursts. The visual's `emit` block: carrier { move: forward | still, speed, seconds, height, layers },
   * child (a visual id: its travel layers fly, its impact plays where each lands; a beam visual zaps instead), pattern
   * (radial | spiral | fan | random | targets — patterns.emitAngles), count (per pulse), every (seconds between pulses,
   * `everyLow` on phone quality), spin (radians the pattern turns each pulse), fan, range, speed (the child's), drop
   * (metres a child sinks over its flight), impacts (share of children that play their impact), pulse (layers at the
   * carrier each pulse), end { pattern, count, range, layers } (the final burst).
   * opts: dir (forward), at (where a still carrier stands), targets (Object3Ds / points for pattern 'targets'),
   * seconds, scale, school. Returns { fx, stop() }.
   */
  emitter(from, visual, { dir = null, at = null, targets = null, seconds, scale, school } = {}) {
    const THREE = this.THREE, r = this.resolve(visual, { scale, school });
    const E = r.def.emit || {}, C = E.carrier || {}, low = this.quality === 'low';
    const sec = seconds ?? C.seconds ?? 3;
    const fwd = new THREE.Vector3(dir?.x ?? 0, 0, dir?.z ?? 1); if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, 1); fwd.normalize();
    const still = C.move === 'still';
    const pos = still ? toVec(at || from, new THREE.Vector3()) : toVec(from, new THREE.Vector3());
    if (still && this.heightAt) pos.y = this.heightAt(pos.x, pos.z) + (C.height ?? 0) * r.scale;
    const fx = this.effect(r, 'emit', { point: pos.clone(), dir: fwd, seconds: sec + (C.linger ?? 0) });
    fx.missile = pos.clone(); fx.missileVel = new THREE.Vector3();
    fx.addLayers(C.layers || []);
    const child = E.child ? this.resolve(E.child) : null;
    const childR = child ? { ...child, school: E.childSchool === 'own' ? r.school : child.school, scale: child.scale * r.scale } : null;
    const every = Math.max(0.03, (low && E.everyLow) || E.every || 0.25);
    const base = Math.atan2(fwd.x, fwd.z), rng = seeded((this._casts = (this._casts || 0) + 1) * 977);
    let pulse = 0, nextAt = E.first ?? 0, live = true, ended = false;
    const tmp = new THREE.Vector3(), end = new THREE.Vector3(), org = new THREE.Vector3();
    const off = new THREE.Vector3(...(E.from || [0, 0, 0])).multiplyScalar(r.scale);   // where children leave the carrier (a totem's top)
    const origin = () => org.copy(fx.missile).add(off);
    const targetPos = (t, out) => toVec(t, out, t?.isObject3D ? 1.1 : 0);
    const shoot = (angles, range, list = null) => {
      if (!childR) return;
      angles.forEach((a, i) => {
        if (list) targetPos(list[i], end);
        else { origin(); end.set(org.x + Math.sin(a) * range, org.y - (E.drop ?? 0) * r.scale, org.z + Math.cos(a) * range); }
        if (childR.def.kind === 'beam') {
          this.beam(origin().clone(), [end.clone()], childR, { seconds: E.zapSeconds ?? 0.25, hop: 0 });
          if (childR.def.impact) this.effect(childR, 'impact', { point: end.clone(), radius: 1, dir: fwd }).addLayers(childR.def.impact);
        } else {
          this.missile(origin().clone(), end.clone(), childR, { speed: (E.speed ?? childR.def.travel?.speed ?? 14) * r.scale, arc: E.arc ?? 0 })
            .then(p => { if (childR.def.impact && (E.impacts ?? 1) > rng()) this.effect(childR, 'impact', { point: p, radius: 0.8, dir: fwd }).addLayers(childR.def.impact); });
        }
      });
    };
    const fire = () => {
      const pattern = E.pattern || 'radial', count = E.count ?? 4, range = (E.range ?? 6) * r.scale;
      if (pattern === 'targets') {
        const near = (targets || []).map(t => ({ t, d: targetPos(t, tmp).distanceTo(origin()) })).filter(o => o.d <= range && o.d > 0.8).sort((a, b) => a.d - b.d);
        if (near.length) { const list = []; for (let i = 0; i < Math.min(count, near.length); i++) list.push(near[(pulse + i) % near.length].t); shoot(list.map(() => 0), range, list); }
        else shoot(emitAngles('random', { count, rng }), range * (0.4 + 0.5 * rng()));
      } else shoot(emitAngles(pattern, { count, pulse, spin: E.spin ?? 0.5, fan: E.fan ?? 1.2, base, rng }), range);
      if (E.pulse) this.effect(r, 'impact', { point: fx.missile.clone(), radius: 1, dir: fwd }).addLayers(E.pulse);
    };
    fx.mover = dt => {
      if (!live) { fx.mover = null; return; }
      if (!still && fx.t < sec) {   // drift forward, hugging the ground at its height
        fx.missileVel.copy(fwd).multiplyScalar((C.speed ?? 3) * r.scale);
        fx.missile.addScaledVector(fx.missileVel, dt);
        if (this.heightAt) fx.missile.y += ((this.heightAt(fx.missile.x, fx.missile.z) + (C.height ?? 1.2) * r.scale) - fx.missile.y) * Math.min(1, dt * 3);
      }
      fx.point.copy(fx.missile);
      while (fx.t >= nextAt && nextAt < sec) {
        if (rng() <= this.pressure()) fire();
        pulse++; nextAt += every;
      }
      if (fx.t >= sec && !ended) {
        ended = true;
        const B = E.end;
        if (B?.count) shoot(emitAngles(B.pattern || 'radial', { count: B.count, pulse, spin: 0, base, rng }), (B.range ?? E.range ?? 6) * r.scale);
        const burst = B?.layers || r.def.impact;   // the final burst = the visual's impact phase (or emit.end.layers)
        if (burst) this.effect(r, 'impact', { point: fx.missile.clone(), radius: 1.5, dir: fwd }).addLayers(burst);
        fx.mover = null; fx.stop();
      }
    };
    const stop = () => { live = false; fx.stop(); };
    return { fx, stop };
  }

  /** Looping body effect (buffs/debuffs) on an Object3D. Returns { stop() }. */
  aura(target, visual, { height = 1.8, scale, school, seconds = Infinity } = {}) {
    const r = this.resolve(visual, { scale, school });
    const fx = this.effect(r, 'aura', { target, caster: target, height, loop: !Number.isFinite(seconds), seconds });
    fx.addLayers(r.def.aura || []);
    return { fx, stop: () => fx.stop() };
  }

  /**
   * Arcs between points: from → each target in turn (chain lightning), or a held channel beam. points: Vector3s or
   * Object3Ds (followed). opts.seconds, opts.hop (seconds between jumps, the chain grows link by link).
   */
  beam(from, points, visual, { seconds, hop = 0.08, scale, school, height = 1.8, layers = null } = {}) {
    const r = this.resolve(visual, { scale, school });
    const B = r.def.beam || {};
    const fx = this.effect(r, 'beam', { point: toVec(points[0] || from, new this.THREE.Vector3()), seconds: seconds ?? B.seconds ?? 0.6, height });
    fx.chain = [from, ...points]; fx.hop = hop;
    fx.addLayers(layers || B.layers || []);
    return { fx, stop: () => fx.stop() };
  }

  /** Weapon trail: follows `weapon` (Object3D) from base to tip offsets (local metres). */
  trail(weapon, visual, { base = [0, 0, 0], tip = [0, 0.9, 0], seconds = 0.45, scale, school, target = null } = {}) {
    const r = this.resolve(visual, { scale, school });
    const fx = this.effect(r, 'sweep', { caster: weapon, seconds, target });
    fx.weapon = weapon; fx.base = new this.THREE.Vector3(...base); fx.tip = new this.THREE.Vector3(...tip);
    fx.addLayers(r.def.sweep || []);
    return { fx, stop: () => fx.stop() };
  }

  /**
   * A weapon swing drawn at the spell's TRUE reach without needing the weapon: a crescent ribbon sweeping `angle`
   * radians round `at` (the caster's feet) across `dir`, from `inner` x radius out to the radius, `height` m up, in
   * `seconds`. angle >= 2 pi = a full spin (Whirlwind). Uses the visual's sweep layers (colour, texture), or a default.
   * opts.overhead: the arc stands up (a vertical chop / slam) instead of lying flat.
   */
  swing(at, visual, { dir = { x: 0, z: 1 }, radius = 3, angle = 1.8, seconds = 0.2, height = 1.1, inner = 0.3, tail = 1.1, overhead = false, scale, school } = {}) {
    const r = this.resolve(visual, { scale, school });
    // spin (visual data, for angle >= 2 pi): { turns, seconds, height, reach (share of the radius), tail (radians),
    // inner } — a spin attack round the caster at waist height, steady speed, the ring kept inside the radius
    const SP = angle >= Math.PI * 2 - 0.01 ? r.def.spin : null;
    let linear = false;
    if (SP) {
      angle = Math.PI * 2 * (SP.turns ?? 1.5); seconds = SP.seconds ?? seconds; height = SP.height ?? height;
      radius *= SP.reach ?? 1; inner = SP.inner ?? inner; tail = SP.tail ?? tail; linear = true;
    }
    const fx = this.effect(r, 'sweep', { point: toVec(at, new this.THREE.Vector3()), seconds: seconds + 0.5 });
    fx.swingArc = { a0: Math.atan2(dir.x, dir.z), angle, R: radius, inner, h: height, seconds, tail: SP ? Math.min(angle, tail) : Math.min(angle, tail * (angle > 6 ? 2.2 : 1)), overhead, linear };
    const L = (r.def.sweep || []).filter(l => l.type === 'sweep');
    fx.addLayers(L.length ? L : [{ type: 'sweep', color: 'white', edge: 'mid', tex: 'band_mist' }, { type: 'sweep', color: 'hot', edge: 'accent', tex: 'band_light', inner: 0.75 }]);
    return fx;
  }

  /**
   * A weapon swing along a MEASURED path (a basic attack: Oathwild data/swing-visuals.json, measured from the real clip
   * by tools/measure-swings.mjs): `path` = keyframes [t, hx, hy, hz, dx, dy, dz] in `obj`'s own frame (t = seconds
   * into the clip, h = the hand, d = the blade's direction); the ribbon runs from h + d*b0 to h + d*b1, its head
   * following the clip's own time (x `speed`), its tail `tail` seconds of clip behind. Starts `delay` s from now.
   * Emitter layers with at:'tip' ride the blade's tip as it moves (sparks thrown off the swing). `back` (< 0): the far
   * end of a two-ended weapon, for sweep layers with end:'back'. Returns the effect (null while it waits for `delay`).
   */
  pathSwing(obj, visual, { path, from, to, speed = 1, b0 = 0.25, b1 = 1, back = 0, tail = 0.09, delay = 0, scale, school } = {}) {
    if (!obj || !path?.length) return null;
    // the stroke starts `delay` from now: the whole effect waits (its sparks and its ribbon start together)
    if (delay > 0) { this.wait(delay).then(() => { if (obj.parent) this.pathSwing(obj, visual, { path, from, to, speed, b0, b1, back, tail, scale, school }); }); return null; }
    const r = this.resolve(visual, { scale, school });
    const t0 = from ?? path[0][0], t1 = to ?? path[path.length - 1][0];
    const fx = this.effect(r, 'sweep', { caster: obj, seconds: (t1 - t0) / speed + 0.5 });
    fx.weapon = obj; fx.tip = new this.THREE.Vector3(); fx.pathArc = { path, t0, t1, speed, b0, b1, back, tail };
    pathAt(path, t0, fx.tip, b1);
    const L = r.def.sweep || [];
    fx.addLayers(L.some(l => l.type === 'sweep') ? L : [{ type: 'sweep', color: 'white', edge: 'mid', tex: 'band_mist' }, ...L]);
    return fx;
  }

  /**
   * One whole cast, phase by phase (the Spell Lab and quick game use): windup → release → travel/beam/sweep →
   * impact → linger / aura. opts: caster, hands, target (Object3D or point), at (ground point), dir, windup
   * (seconds), radius, seconds, weapon, onPhase(name). Resolves when the last phase has started.
   */
  async cast(visual, o = {}) {
    const THREE = this.THREE, r = this.resolve(visual, { scale: o.scale, school: o.school });
    const d = r.def, kind = d.kind || 'missile';
    const ph = n => o.onPhase?.(n);
    const casterPos = o.caster ? toVec(o.caster, new THREE.Vector3()) : new THREE.Vector3();
    const tgtPos = o.target ? toVec(o.target, new THREE.Vector3()) : (o.at ? toVec(o.at, new THREE.Vector3()) : casterPos.clone().add(new THREE.Vector3(0, 0, 6)));
    const at = o.at ? toVec(o.at, new THREE.Vector3()) : (kind === 'nova' || kind === 'self' || kind === 'shift' ? casterPos.clone() : tgtPos.clone());
    const dir = o.dir ? o.dir.clone() : new THREE.Vector3().subVectors(tgtPos, casterPos).setY(0).normalize();
    const R = { ...r, scale: r.scale };
    if (d.windup && kind !== 'melee' && kind !== 'shift') {
      ph('windup');
      const w = this.windup(o.caster, R, { hands: o.hands });
      await this.wait(o.windup ?? d.windupTime ?? 0.8);
      ph('release'); this.release(w);
    } else if (d.release) { ph('release'); this.effect(R, 'release', { caster: o.caster, hands: o.hands }).addLayers(d.release); }
    const hand = handPoint(this, o.caster, o.hands, 1, new THREE.Vector3());
    if (kind === 'missile') {
      ph('travel');
      const n = d.travel?.count || 1;
      const hits = [];
      const seed = (this._casts = (this._casts || 0) + 1);
      for (let i = 0; i < n; i++) hits.push(this.missile(hand.clone(), o.target || tgtPos, R, { delay: i * (d.travel?.every ?? 0.12), bend: this.bendFor(d, i, seed) }).then(p => { if (i === 0) ph('impact'); this.impact(p, R, { dir, target: o.target?.isObject3D ? o.target : null }); return p; }));
      const p = await hits[0];
      if (d.linger) { ph('linger'); this.ground(p, R, { radius: o.radius, seconds: o.seconds }); }
      await Promise.all(hits);
    } else if (kind === 'ground' || kind === 'nova' || kind === 'summon' || kind === 'line') {
      if (d.travel) {   // falls from the sky / thrown
        ph('travel');
        const from = d.travel.from === 'sky' ? at.clone().add(new THREE.Vector3(-3, 14, -2)) : hand.clone();
        await this.missile(from, at, R, {});
      }
      if (d.ghost && !d.travel) { ph('ghost'); this.ghost(at, R, { fall: 0.35, dir }); await this.wait(0.35); }   // a ghost weapon lands, then the blast (Oathwild #199)
      if (kind === 'line' && d.beam) { ph('beam'); this.beam(hand.clone(), [at.clone().addScaledVector(dir, o.length ?? 8).setY(at.y + 1)], R, {}); }
      if (kind === 'nova' && d.sweep) this.swing(casterPos, R, { dir, radius: o.radius ?? 4, angle: Math.PI * 2.2, seconds: 0.4 });
      if (d.impact) { ph('impact'); this.impact(at, R, { radius: o.radius ?? d.linger?.radius ?? 4, dir }); }
      if (d.point || d.area) this.spread(R, kind === 'line' ? { shape: 'line', at, dir, length: o.length ?? 8, n: 6 } : { shape: kind === 'nova' ? 'ring' : 'disc', at, radius: o.radius ?? d.linger?.radius ?? 4, n: kind === 'nova' ? 12 : 9 });
      if (d.linger) { ph('linger'); this.ground(at, R, { radius: o.radius, seconds: o.seconds, dir, length: o.length }); }
    } else if (kind === 'beam') {
      ph('beam');
      const pts = o.chain || [o.target || tgtPos];
      const b = this.beam(o.caster && o.hands ? o.hands[1] || o.caster : hand.clone(), pts, R, { seconds: o.seconds });
      if (d.impact) { ph('impact'); pts.forEach((p, i) => this.wait(i * (b.fx.hop || 0.08)).then(() => this.impact(toVec(p, new THREE.Vector3(), p.isObject3D ? 1.1 : 0), R, {}))); }
      if (d.point || d.area) { const e0 = toVec(pts[pts.length - 1], new THREE.Vector3()); this.spread(R, { shape: 'line', at: hand, dir, length: hand.distanceTo(e0), n: 6, area: false }); }
      await this.wait(b.fx.seconds);
    } else if (kind === 'cone') {
      ph('impact');
      this.impact(hand.clone(), R, { dir, radius: o.radius ?? 5 });
      if (d.point || d.area) this.spread(R, { shape: 'arc', at: casterPos, dir, radius: o.radius ?? 5, angle: 1.2, n: 6 });
    } else if (kind === 'melee') {
      ph('sweep');
      if (o.weapon && d.sweep && !d.point) this.trail(o.weapon, R, { tip: o.tip, base: o.base, seconds: d.sweepTime ?? 0.4 });
      else this.swing(casterPos, R, { dir, radius: o.radius ?? 3, angle: 1.9, seconds: 0.2 });
      if (d.ghost) { ph('ghost'); this.ghost(toVec(o.target || tgtPos, new THREE.Vector3()), R, { fall: d.hitDelay ?? 0.25, dir }); }
      await this.wait(d.hitDelay ?? 0.25);
      ph('impact'); this.impact(toVec(o.target || tgtPos, new THREE.Vector3(), 1.1), R, { dir });
      if (d.point || d.area) this.spread(R, { shape: 'arc', at: casterPos, dir, radius: o.radius ?? 3, angle: 1.8, n: 6 });
    } else if (kind === 'area') {
      ph('area');
      const a = this.area(at, R, { radius: o.radius, seconds: o.seconds, dir });
      await this.wait((a.fx.seconds ?? 0) * 0.5);
    } else if (kind === 'emitter') {
      ph('emit');
      const still = d.emit?.carrier?.move === 'still';
      this.emitter(hand.clone(), R, { dir, at: still ? at : null, targets: o.chainTargets || o.chain || (o.target ? [o.target] : null) });
      await this.wait(0.3);
    } else if (kind === 'self' || kind === 'shift') {
      if (d.impact) { ph('impact'); this.impact(casterPos, R, { target: o.caster, radius: o.radius ?? 2 }); }
      if (d.point || d.area) this.spread(R, { shape: 'ring', at: casterPos, radius: o.radius ?? 3, n: 12 });
      if (d.aura && o.caster) { ph('aura'); const a = this.aura(o.caster, R, { seconds: o.seconds ?? d.auraTime ?? 4 }); }
      if (d.linger) { ph('linger'); this.ground(casterPos, R, { radius: o.radius, seconds: o.seconds }); }
    }
  }

  /**
   * Missile i of a volley's own curve: the visual's travel.bend ({ side, up, speed } ranges) seeded by `seed` (a cast
   * counter: every volley differs, the same seed repeats). null when the visual has no bend (a single straight bolt).
   */
  bendFor(def, i, seed = 1) { const b = def?.travel?.bend; return b && (def.travel.count || 1) > 1 ? missileBend(i, b, seed) : null; }

  /** resolves after `sec` seconds of KIT time (so slow motion stretches cast sequences too) */
  wait(sec) { return new Promise(ok => this.waits.push({ at: this.time + sec, ok })); }

  // ---------------------------------------------------------------------------------------------- frame
  update(dt) {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    if (this.waits.length) {
      const due = this.waits.filter(w => w.at <= this.time); this.waits = this.waits.filter(w => w.at > this.time);
      due.forEach(w => w.ok());
    }
    for (const fx of this.effects) { fx.update(dt); if (fx.done) { fx.free(); this.effects.delete(fx); } }
    if (this.indicators) for (const t of this.indicators) t(dt);
    this.pools.add.update(dt, this.heightAt); this.pools.normal.update(dt, this.heightAt);
    // camera shake: trauma squared, decays
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const s = this.trauma * this.trauma * 0.22;
    this.shakeOffset.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }

  shake(strength = 0.5, seconds = 0.3) {
    if (!this.shakeOn) return;
    this.trauma = Math.min(1, this.trauma + strength);
    this.onShake?.(strength, seconds);
  }

  /**
   * Compile every material now (call once after load, and after the game's own scene is set up). Shows every pooled
   * object for one compile pass, then hides it again. Returns the number of programs the renderer compiled.
   */
  warm(renderer = this.renderer, camera = this.camera) {
    if (!renderer || !camera) return 0;
    const before = renderer.info.programs?.length ?? 0;
    const shown = [];
    this.root.traverse(o => { if (o.isMesh && !o.visible) { o.visible = true; shown.push(o); } });
    renderer.compile(this.scene, camera);
    for (const o of shown) o.visible = false;
    return (renderer.info.programs?.length ?? 0) - before;
  }

  /** counts for HUDs and tests */
  stats() {
    let draws = (this.pools.add.n ? 1 : 0) + (this.pools.normal.n ? 1 : 0), objects = 0;
    this.root.traverse(o => { if (o.isMesh && o.visible && !o.name.startsWith('spellkit-particles')) { draws++; objects++; } });
    const lightsOn = this.lights.items.filter(l => l.busy).length;
    return {
      particles: this.liveParticles(), glow: this.pools.add.n, smoke: this.pools.normal.n, budget: this.Q.budget,
      effects: this.effects.size, draws, objects, lights: this.lights.items.length, lightsOn,
      refused: this.counts.spawnRefused, stolen: this.counts.stolen, quality: this.quality,
    };
  }

  /** stop and drop every running effect (the pools stay ready) */
  clear() {
    for (const fx of this.effects) fx.free();
    this.effects.clear();
    if (this.indicators) { for (const t of this.indicators) t.kill?.(); this.grounds.each(it => { if (it.busy && it.obj.material.uniforms.uShape.value > 0) this.grounds.put(it); }); this.indicators.clear(); }
    this.pools.add.clear(); this.pools.normal.clear();
    this.waits = [];
  }

  dispose() {
    this.clear();
    this.scene.remove(this.root);
    const geos = new Set(), mats = new Set();
    this.root.traverse(o => { if (o.geometry) geos.add(o.geometry); if (o.material) mats.add(o.material); });
    for (const g of [...Object.values(this.shellGeo), ...Object.values(this.meshGeo)]) geos.add(g);
    geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose());
    this.lights.each(l => l.obj.dispose?.());
    this.tex.dispose();
    this.root.clear();
  }

  effect(r, phase, o) { const fx = new Effect(this, r, phase, o); this.effects.add(fx); return fx; }
}

// ================================================================================================ helpers
function toVec(v, out, yUp = 0) {
  if (!v) return out.set(0, 0, 0);
  if (v.isVector3) out.copy(v);
  else if (v.isObject3D) { v.getWorldPosition(out); out.y += yUp; }
  else if (Array.isArray(v)) out.set(v[0], v[1], v[2]);
  else out.set(v.x || 0, v.y || 0, v.z || 0);
  return out;
}

const _q = { a: null };
/** Palm position of a hand: the hand bone moved most of the way toward its first finger bone; or a body offset. */
function handPoint(kit, caster, hands, i, out) {
  const THREE = kit.THREE;
  const b = hands && (hands[i] || hands[0]);
  if (b && b.isObject3D) {
    b.getWorldPosition(out);
    const c = b.children.find(ch => ch.isBone);
    if (c) { if (!_q.a) _q.a = new THREE.Vector3(); c.getWorldPosition(_q.a); out.lerp(_q.a, 0.7); }
    return out;
  }
  if (b && b.isVector3) return out.copy(b);
  if (!caster) return out.set(0, 1.2, 0);
  toVec(caster, out);
  if (caster.isObject3D) {
    if (!_q.q) { _q.q = new THREE.Quaternion(); _q.r = new THREE.Vector3(); _q.f = new THREE.Vector3(); }
    caster.getWorldQuaternion(_q.q);
    _q.r.set(i === 0 ? 0.32 : -0.32, 0, 0).applyQuaternion(_q.q); _q.f.set(0, 0, 0.3).applyQuaternion(_q.q);
    out.add(_q.r).add(_q.f); out.y += 1.15;
  } else out.y += 1.15;
  return out;
}

// ================================================================================================ effects
class Effect {
  constructor(kit, r, phase, o = {}) {
    const THREE = kit.THREE;
    this.kit = kit; this.r = r; this.phase = phase;
    this.school = r.school; this.scale = r.scale;
    const el = elementName(r.school);
    const base = EXTRA_PALETTE[r.school] || ELEMENT_PALETTE[el] || ELEMENT_PALETTE.arcane;
    this.pal = { ...base, accent: ACCENT[r.school] ?? ACCENT[el] ?? base.hot, ...(r.def.palette || {}), ...(r.palette || {}), white: 0xffffff, black: 0x000000 };
    this.texSchool = TEX_SCHOOL[r.school] || TEX_SCHOOL[el] || 'arcane';
    this.caster = o.caster || null; this.hands = o.hands || null; this.target = o.target || null;
    this.height = o.height ?? 1.8;
    this.point = o.point || (o.caster ? toVec(o.caster, new THREE.Vector3()) : new THREE.Vector3());
    this.radius = (o.radius ?? 2) * this.scale;
    this.length = (o.length ?? 8) * this.scale;
    this.dir = new THREE.Vector3(0, 0, 1);
    if (o.dir) this.dir.copy(o.dir).normalize();
    else if (o.caster?.isObject3D) { o.caster.getWorldDirection(this.dir); }
    this.seconds = o.seconds ?? null;
    this.phaseLength = o.loop ? Infinity : (o.seconds ?? Infinity);
    this.density = r.def.density ?? 1;
    this.oneShot = ONE_SHOT.has(phase);
    this.layers = []; this.t = 0; this.stopped = false; this.done = false; this.stopAt = null;
  }

  /** how long a decal/shell/mesh/light lives when its layer gives no life: the phase, or 1 s for one-shot phases */
  defaultLife() { return this.oneShot ? 1 : (Number.isFinite(this.phaseLength) ? this.phaseLength : Infinity); }
  subst(id) { return String(id).replace('{school}', this.texSchool); }
  color(c) {
    const v = typeof c === 'string' && c[0] !== '#' ? (this.pal[c] ?? 0xffffff) : (typeof c === 'string' ? parseInt(c.slice(1), 16) : c);
    const col = this.kit._col || (this.kit._col = new this.kit.THREE.Color());
    col.setHex(v);
    return [col.r, col.g, col.b];
  }
  colors(list) {
    const l = Array.isArray(list) ? list : [list];
    const a = this.color(l[0]), b = this.color(l[1] ?? l[0]), c = this.color(l[2] ?? l[1] ?? l[0]);
    return [a, b, c];
  }
  hex(c) { const [r, g, b] = this.color(c); return new this.kit.THREE.Color(r, g, b); }

  /** anchor function(s) for a layer's `at` */
  anchors(at) {
    const kit = this.kit, fx = this;
    const yUp = (L) => L;
    switch (at || 'point') {
      case 'hands': return [0, 1].map(i => out => handPoint(kit, fx.caster, fx.hands, i, out));
      case 'hand_l': return [out => handPoint(kit, fx.caster, fx.hands, 0, out)];
      case 'hand_r': return [out => handPoint(kit, fx.caster, fx.hands, 1, out)];
      case 'caster': return [out => toVec(fx.caster || fx.point, out)];
      case 'chest': return [out => toVec(fx.caster || fx.target || fx.point, out, fx.height * 0.6)];
      case 'head': return [out => toVec(fx.target || fx.caster || fx.point, out, fx.height * 1.02)];
      case 'feet': case 'target': return [out => toVec(fx.target || fx.caster || fx.point, out)];
      case 'body': return [out => toVec(fx.target || fx.caster || fx.point, out, fx.height * 0.5)];
      case 'missile': return [out => out.copy(fx.missile || fx.point)];
      case 'ground': return [out => { out.copy(fx.point); if (kit.heightAt) out.y = kit.heightAt(out.x, out.z); return out; }];
      case 'tip': return [out => out.copy(fx.tip).applyMatrix4(fx.weapon.matrixWorld)];
      default: return [out => out.copy(fx.point)];
    }
  }

  addLayers(list) {
    for (const L of list || []) {
      if (L.quality && L.quality !== this.kit.quality) continue;
      const T = LAYERS[L.type || 'emitter'];
      if (!T) { console.warn('spellkit: unknown layer type ' + L.type); continue; }
      if (T === LAYERS.emitter || T === LAYERS.flipbook) { for (const a of this.anchors(L.at)) this.layers.push(T(this, L, a)); }
      else this.layers.push(T(this, L, this.anchors(L.at)[0]));
    }
    return this;
  }

  update(dt) {
    this.t += dt;
    this.mover?.(dt);
    if (this.seconds != null && Number.isFinite(this.seconds) && this.t >= this.seconds && !this.stopped && !ONE_SHOT.has(this.phase)) this.stop();
    let alive = false;
    for (const l of this.layers) { if (!l.done) { l.update(dt); if (!l.done) alive = true; } }
    if (this.mover) alive = true;
    if (!alive) this.done = true;
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true; this.stopAt = this.t;
    for (const l of this.layers) l.stop?.();
  }

  free() { for (const l of this.layers) l.free?.(); this.layers.length = 0; this.done = true; }
}

// ================================================================================================ layer types
// Each returns { update(dt), stop(), free(), done }.
const LAYERS = {
  emitter(fx, L, anchor) { return new Emitter(fx.kit, fx, L, anchor); },
  cloud(fx, L, anchor) { return new Cloud(fx.kit, fx, L, anchor); },
  flipbook(fx, L, anchor) {
    return new Emitter(fx.kit, fx, { burst: L.count ?? 1, rate: 0, life: L.life ?? 0.6, size: L.size ?? 2, spread: 0, speed: 0, alpha: L.alpha ?? [1, 1, 0],
      sizeCurve: L.sizeCurve ?? [0.8, 1, 1.1], max: L.count ?? 1, duration: 0.01, ...L, tex: L.tex || 'fx_burst' }, anchor);
  },

  decal(fx, L, anchor) {
    const kit = fx.kit, THREE = kit.THREE, it = kit.grounds.get();
    const half = (L.rad != null ? L.rad * fx.radius : (L.size ?? 2) * 0.5 * fx.scale);
    const life = L.life ?? fx.defaultLife();
    // cone: the decal is only the wedge (full angle, radians) in front of its anchor along the effect's direction
    // (breath, sprays); ahead / aheadRad: its centre moves that many metres (share of the radius) forward
    const ahead = L.aheadRad != null ? L.aheadRad * fx.radius : (L.ahead ?? 0) * fx.scale;
    const p = new THREE.Vector3(); anchor(p);
    const lay = { done: false, t: -(L.delay || 0), stopAt: null, it, last: p.clone() };
    const u = it.u;
    u.uShape.value = 0; u.uMap.value = kit.tex.map(fx.subst(L.tex || 'rune_{school}'));
    u.uCol.value.copy(fx.hex(L.color || 'mid')); u.uEdge.value.copy(fx.hex(L.edge || 'deep'));
    u.uHalf.value = half; u.uRot.value = L.rot ?? (L.cone ? 0 : Math.random() * 6.28); u.uOpacity.value = 0; u.uScale.value = 1;
    u.uCone.value.x = L.cone ? L.cone / 2 : 0; u.uCone.value.y = ahead;
    it.obj.material.blending = L.blend === 'normal' ? THREE.NormalBlending : THREE.AdditiveBlending;
    it.obj.renderOrder = L.blend === 'normal' ? 4 : 5;
    const place = () => drape(it, kit.heightAt, lay.last.x, lay.last.z, fx.dir, [-half, half, ahead - half, ahead + half], L.lift ?? 0.04 + (L.layer || 0) * 0.01);
    place();
    const me = { steal: () => { lay.done = true; kit.counts.stolen++; } }; it.owner = me;
    const fin = L.fadeIn ?? 0.15, fout = L.fadeOut ?? 0.5;
    lay.update = dt => {
      lay.t += dt; if (lay.t < 0) return;
      if (L.follow) { anchor(p); if (p.distanceToSquared(lay.last) > 0.0025) { lay.last.copy(p); place(); } }
      it.obj.visible = true;
      let e = env(lay.t, life, fin, fout, lay.stopAt);
      if (L.pulse) e *= 1 - L.pulse[0] + L.pulse[0] * (0.5 + 0.5 * Math.sin(lay.t * L.pulse[1] * 6.283));
      u.uOpacity.value = (L.opacity ?? 1) * e;
      u.uRot.value += (L.spin || 0) * dt;
      if (L.grow) { const k = Math.min(1, lay.t / (L.grow[2] ?? 0.3)); const ease = 1 - (1 - k) ** 3; u.uScale.value = L.grow[0] + (L.grow[1] - L.grow[0]) * ease; }
      if (lay.t >= life || (lay.stopAt != null && lay.t - lay.stopAt > fout)) lay.free();
    };
    lay.stop = () => { if (lay.stopAt == null) lay.stopAt = Math.max(0, lay.t); };
    lay.free = () => { if (!lay.freed) { lay.freed = true; u.uCone.value.x = 0; u.uCone.value.y = 0; if (it.busy && it.owner === me) kit.grounds.put(it); } lay.done = true; };
    return lay;
  },

  shell(fx, L, anchor) {
    const kit = fx.kit, THREE = kit.THREE;
    const pool = kit.shells[L.shape || 'cylinder'] || kit.shells.cylinder;
    const it = pool.get(), u = it.u, m = it.obj;
    const life = L.life ?? fx.defaultLife();
    const R = (L.rad != null ? L.rad * fx.radius : (L.radius ?? 1) * fx.scale), H = (L.height ?? 2) * fx.scale;
    const lay = { done: false, t: -(L.delay || 0), stopAt: null };
    u.uMap.value = kit.tex.map(fx.subst(L.tex || 'band_light'));
    u.uCol.value.copy(fx.hex(L.color || 'hot')); u.uEdge.value.copy(fx.hex(L.edge || 'mid'));
    u.uRepeat.value.set(...(L.repeat || [3, 1])); u.uScroll.value.set(0, 0); u.uFade.value = L.fade ?? 1.2; u.uOpacity.value = 0;
    const p = new THREE.Vector3();
    m.rotation.set(0, Math.random() * 6.28, 0);
    const me = { steal: () => { lay.done = true; kit.counts.stolen++; } }; it.owner = me;
    const fin = L.fadeIn ?? 0.2, fout = L.fadeOut ?? 0.5;
    lay.update = dt => {
      lay.t += dt; if (lay.t < 0) return;
      anchor(p);
      if (L.at === 'ground' || L.at == null) { if (kit.heightAt) p.y = kit.heightAt(p.x, p.z); }
      m.position.copy(p); m.position.y += (L.y ?? -0.15) * fx.scale;
      const g = L.grow ? L.grow[0] + (L.grow[1] - L.grow[0]) * (1 - (1 - Math.min(1, lay.t / (L.grow[2] ?? 0.4))) ** 3) : 1;
      const hg = L.heightGrow ? L.heightGrow[0] + (L.heightGrow[1] - L.heightGrow[0]) * Math.min(1, lay.t / (L.heightGrow[2] ?? 0.4)) : 1;
      m.scale.set(R * g, H * hg, R * g);
      m.rotation.y += (L.spin || 0) * dt;
      const sc = L.scroll || [0, -0.4];
      u.uScroll.value.x += sc[0] * dt; u.uScroll.value.y += sc[1] * dt;
      let e = env(lay.t, life, fin, fout, lay.stopAt);
      if (L.pulse) e *= 1 - L.pulse[0] + L.pulse[0] * (0.5 + 0.5 * Math.sin(lay.t * L.pulse[1] * 6.283));
      u.uOpacity.value = (L.opacity ?? 0.8) * e;
      m.visible = true;
      if (lay.t >= life || (lay.stopAt != null && lay.t - lay.stopAt > fout)) lay.free();
    };
    lay.stop = () => { if (lay.stopAt == null) lay.stopAt = Math.max(0, lay.t); };
    lay.free = () => { if (!lay.freed) { lay.freed = true; if (it.busy && it.owner === me) pool.put(it); } lay.done = true; };
    return lay;
  },

  mesh(fx, L, anchor) {
    const kit = fx.kit, THREE = kit.THREE;
    const pool = kit.glows[L.kind || 'core'] || kit.glows.core;
    const it = pool.get(), u = it.u, m = it.obj;
    const life = L.life ?? fx.defaultLife();
    const lay = { done: false, t: -(L.delay || 0), stopAt: null };
    u.uCol.value.copy(fx.hex(L.color || 'hot')); u.uEdge.value.copy(fx.hex(L.edge || 'mid')); u.uOpacity.value = 0;
    const p = new THREE.Vector3(), look = new THREE.Vector3();
    const size = (L.size ?? 0.4) * fx.scale, st = L.stretch ?? 1;
    const spin = L.spin || [0, 0, 0];
    const me = { steal: () => { lay.done = true; kit.counts.stolen++; } }; it.owner = me;
    const fin = L.fadeIn ?? 0.05, fout = L.fadeOut ?? 0.15;
    // a ghost weapon (Oathwild #199): `rot` its starting turn (radians; the pooled mesh keeps no old turn), `drop`:
    // [height, seconds] it falls from above its anchor onto it, faster and faster (an effect's `fall` option sets the
    // seconds so it lands on the spell's own moment); `yaw` turns it to face the effect's direction
    const drop = L.drop ? [L.drop[0] * fx.scale, fx.fall ?? L.drop[1] ?? 0.35] : null;
    if (L.rot || drop || L.yaw) m.rotation.set(...(L.rot || [0, 0, 0]));
    if (L.yaw && fx.dir) m.rotation.y += Math.atan2(fx.dir.x, fx.dir.z);
    lay.update = dt => {
      lay.t += dt; if (lay.t < 0) return;
      anchor(p); if (L.offset) p.add(look.set(...L.offset).multiplyScalar(fx.scale));
      if (drop) { const k = Math.min(1, lay.t / Math.max(0.01, drop[1])); p.y += drop[0] * (1 - k * k); }
      m.position.copy(p);
      if (L.align !== false && fx.missileVel && fx.missileVel.lengthSq() > 1e-4) { look.copy(p).add(fx.missileVel); m.lookAt(look); m.rotateZ(lay.t * (spin[2] || 0)); }
      else { m.rotation.x += spin[0] * dt; m.rotation.y += spin[1] * dt; m.rotation.z += spin[2] * dt; }
      const k = L.grow ? L.grow[0] + (L.grow[1] - L.grow[0]) * Math.min(1, lay.t / (L.grow[2] ?? 0.3)) : 1;
      const pul = L.pulse ? 1 + L.pulse[0] * Math.sin(lay.t * L.pulse[1] * 6.283) : 1;
      m.scale.set(size * k * pul, size * k * pul, size * k * pul * st);
      u.uOpacity.value = (L.opacity ?? 1) * env(lay.t, life, fin, fout, lay.stopAt);
      m.visible = true;
      if (lay.t >= life || (lay.stopAt != null && lay.t - lay.stopAt > fout)) lay.free();
    };
    lay.stop = () => { if (lay.stopAt == null) lay.stopAt = Math.max(0, lay.t); };
    lay.free = () => { if (!lay.freed) { lay.freed = true; if (it.busy && it.owner === me) pool.put(it); } lay.done = true; };
    return lay;
  },

  light(fx, L, anchor) {
    const kit = fx.kit, THREE = kit.THREE;
    const lay = { done: false, t: -(L.delay || 0), stopAt: null, stop() { if (lay.stopAt == null) lay.stopAt = Math.max(0, lay.t); }, free() { if (it && it.busy && it.owner === me) kit.lights.put(it); lay.done = true; } };
    let it = null, me = null;
    if (!kit.lights.items.length) { lay.done = true; lay.update = () => {}; return lay; }   // low quality: no lights
    it = kit.lights.get(); const l = it.obj;
    const life = L.life ?? fx.defaultLife();
    l.color.copy(fx.hex(L.color || 'mid')); l.distance = (L.range ?? 6) * fx.scale; l.intensity = 0;
    const p = new THREE.Vector3();
    me = { steal: () => { lay.done = true; } }; it.owner = me;
    const fin = L.fadeIn ?? 0.04, fout = L.fadeOut ?? (Number.isFinite(life) ? life * 0.8 : 0.3);
    lay.update = dt => {
      lay.t += dt; if (lay.t < 0) return;
      anchor(p); l.position.copy(p); l.position.y += (L.y ?? 0.6) * fx.scale;
      const fl = L.flicker ? 1 - L.flicker * Math.random() : 1;
      l.intensity = (L.intensity ?? 4) * env(lay.t, life, fin, fout, lay.stopAt) * fl;
      if (lay.t >= life || (lay.stopAt != null && lay.t - lay.stopAt > fout)) lay.free();
    };
    return lay;
  },

  shake(fx, L) {
    const lay = { done: false, t: -(L.delay || 0), stop() {}, free() { lay.done = true; } };
    lay.update = dt => { lay.t += dt; if (lay.t >= 0) { fx.kit.shake((L.strength ?? 0.4) * Math.min(1.5, fx.scale), L.seconds ?? 0.3); lay.done = true; } };
    return lay;
  },

  // trail behind a moving anchor (missile, hand)
  ribbon(fx, L, anchor) {
    const kit = fx.kit, THREE = kit.THREE, it = kit.ribbons.get(), u = it.u;
    const pts = [], ages = [];
    const keep = L.seconds ?? 0.25, step = (L.step ?? 0.12) * fx.scale;
    u.uCol.value.copy(fx.hex(L.color || 'hot')); u.uEdge.value.copy(fx.hex(L.edge || 'mid')); u.uOpacity.value = L.opacity ?? 1;
    u.uMap.value = kit.tex.map(fx.subst(L.tex || 'band_mist')); u.uTexMix.value = L.tex ? (L.texMix ?? 0.7) : 0;
    it.obj.material.blending = L.blend === 'normal' ? THREE.NormalBlending : THREE.AdditiveBlending;
    const p = new THREE.Vector3();
    const lay = { done: false, t: 0, stopAt: null };
    const me = { steal: () => { lay.done = true; kit.counts.stolen++; } }; it.owner = me;
    const fades = [];
    lay.update = dt => {
      lay.t += dt;
      for (let i = 0; i < ages.length; i++) ages[i] += dt;
      if (lay.stopAt == null) {
        anchor(p);
        if (!pts.length || pts[0].distanceTo(p) > step) { pts.unshift(p.clone()); ages.unshift(0); }
        else { pts[0].copy(p); }
      }
      while (ages.length && (ages[ages.length - 1] > keep || pts.length > it.N)) { ages.pop(); pts.pop(); }
      fades.length = pts.length;
      for (let i = 0; i < pts.length; i++) fades[i] = Math.max(0, 1 - ages[i] / keep) * (1 - i / Math.max(1, pts.length));
      u.uScroll.value -= dt * (L.scroll ?? 2);
      fillRibbon(THREE, it, pts, { width: (L.width ?? 0.3) * fx.scale, camPos: kit.camera.position, taper: L.taper ?? 0.9, fades });
      if (lay.stopAt != null && pts.length < 2) lay.free();
    };
    lay.stop = () => { lay.stopAt = lay.t; };
    lay.free = () => { if (!lay.freed) { lay.freed = true; if (it.busy && it.owner === me) kit.ribbons.put(it); } lay.done = true; };
    return lay;
  },

  // jagged lightning between the chain's points (beam phase). Each hop borrows one ribbon.
  arc(fx, L) {
    const kit = fx.kit, THREE = kit.THREE;
    const chain = fx.chain || [fx.caster, fx.point];
    const hops = [];
    const life = L.life ?? fx.seconds ?? 0.6;
    const lay = { done: false, t: -(L.delay || 0), stopAt: null, next: 0 };
    const segs = L.segs ?? 14, jit = (L.jitter ?? 0.35) * fx.scale;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
    const anchorOf = (v, out) => (v && v.isObject3D && !v.isBone ? toVec(v, out, fx.height * 0.6) : toVec(v, out));
    const fork = L.fork ?? 0;
    for (let i = 0; i < chain.length - 1; i++) {
      for (let f = 0; f <= fork; f++) {
        const it = kit.ribbons.get();
        it.u.uCol.value.copy(fx.hex(L.color || 'hot')); it.u.uEdge.value.copy(fx.hex(L.edge || 'mid'));
        it.u.uTexMix.value = 0; it.obj.material.blending = THREE.AdditiveBlending;
        const me = { steal: () => { kit.counts.stolen++; } }; it.owner = me;
        hops.push({ it, me, i, f, pts: Array.from({ length: segs + 1 }, () => new THREE.Vector3()), on: false });
      }
    }
    const reshape = h => {
      anchorOf(chain[h.i], a); anchorOf(chain[h.i + 1], b);
      const d = a.distanceTo(b);
      side.subVectors(b, a).normalize(); up.set(0, 1, 0).cross(side).normalize();
      const w = up.clone(), v = side.clone().cross(up).normalize();
      for (let k = 0; k <= segs; k++) {
        const s = k / segs, env2 = Math.sin(Math.PI * s);
        h.pts[k].lerpVectors(a, b, s)
          .addScaledVector(w, (Math.random() - 0.5) * 2 * jit * env2 * (h.f ? 1.8 : 1) * Math.min(1, d / 3))
          .addScaledVector(v, (Math.random() - 0.5) * 2 * jit * env2 * (h.f ? 1.8 : 1) * Math.min(1, d / 3));
      }
    };
    const fades = new Array(segs + 1).fill(1);
    lay.update = dt => {
      lay.t += dt; if (lay.t < 0) return;
      lay.next -= dt;
      const refresh = lay.next <= 0; if (refresh) lay.next = L.every ?? 0.05;
      const e = env(lay.t, life, 0.02, L.fadeOut ?? 0.15, lay.stopAt);
      for (const h of hops) {
        const shownAt = h.i * (fx.hop ?? 0.08);
        if (lay.t < shownAt) continue;
        if (refresh || !h.on) reshape(h);
        h.on = true;
        h.it.u.uOpacity.value = e * (h.f ? 0.55 : 1) * (0.75 + 0.25 * Math.random());
        fillRibbon(THREE, h.it, h.pts, { width: (L.width ?? 0.22) * fx.scale * (h.f ? 0.6 : 1), camPos: kit.camera.position, taper: 0, fades });
      }
      if (lay.t >= life || (lay.stopAt != null && e <= 0)) lay.free();
    };
    lay.stop = () => { if (lay.stopAt == null) lay.stopAt = Math.max(0, lay.t); };
    lay.free = () => { if (!lay.freed) { lay.freed = true; for (const h of hops) if (h.it.busy && h.it.owner === h.me) kit.ribbons.put(h.it); } lay.done = true; };
    return lay;
  },

  // weapon sweep: the strip between the blade's base and tip over the last few frames — or, from kit.swing(), a
  // crescent drawn analytically at the true reach (no weapon needed)
  sweep(fx, L) {
    if (fx.swingArc) return swingLayer(fx, L);
    if (fx.pathArc) return pathLayer(fx, L);
    const kit = fx.kit, THREE = kit.THREE, it = kit.ribbons.get(), u = it.u;
    const keep = L.seconds ?? 0.18;
    u.uCol.value.copy(fx.hex(L.color || 'hot')); u.uEdge.value.copy(fx.hex(L.edge || 'mid')); u.uOpacity.value = L.opacity ?? 1;
    u.uMap.value = kit.tex.map(fx.subst(L.tex || 'band_mist')); u.uTexMix.value = L.tex ? 0.6 : 0;
    it.obj.material.blending = THREE.AdditiveBlending;
    const pairs = [], ages = [], flat = [], fades = [];
    const lay = { done: false, t: 0, stopAt: null };
    const me = { steal: () => { lay.done = true; kit.counts.stolen++; } }; it.owner = me;
    lay.update = dt => {
      lay.t += dt;
      for (let i = 0; i < ages.length; i++) ages[i] += dt;
      if (lay.stopAt == null && fx.weapon) {
        fx.weapon.updateWorldMatrix(true, false);
        const b = fx.base.clone().applyMatrix4(fx.weapon.matrixWorld), t = fx.tip.clone().applyMatrix4(fx.weapon.matrixWorld);
        pairs.unshift([b, t]); ages.unshift(0);
      }
      while (ages.length && (ages[ages.length - 1] > keep || pairs.length > it.N)) { ages.pop(); pairs.pop(); }
      flat.length = 0; fades.length = 0;
      pairs.forEach((p, i) => { flat.push(p[0], p[1]); fades.push(Math.max(0, 1 - ages[i] / keep)); });
      fillRibbon(THREE, it, flat, { mode: 'sweep', fades });
      if (lay.stopAt != null && pairs.length < 2) lay.free();
    };
    lay.stop = () => { lay.stopAt = lay.t; };
    lay.free = () => { if (!lay.freed) { lay.freed = true; if (it.busy && it.owner === me) kit.ribbons.put(it); } lay.done = true; };
    return lay;
  },
};
LAYERS.trail = LAYERS.ribbon;

/** kit.swing()'s crescent: base/tip pairs round the arc from the trailing edge to the leading edge, every frame. */
function swingLayer(fx, L) {
  const kit = fx.kit, THREE = kit.THREE, it = kit.ribbons.get(), u = it.u, S = fx.swingArc;
  u.uCol.value.copy(fx.hex(L.color || 'hot')); u.uEdge.value.copy(fx.hex(L.edge || 'mid')); u.uOpacity.value = L.opacity ?? 1;
  u.uMap.value = kit.tex.map(fx.subst(L.tex || 'band_mist')); u.uTexMix.value = L.tex ? 0.6 : 0;
  it.obj.material.blending = THREE.AdditiveBlending;
  const M = 24, pts = Array.from({ length: M * 2 }, () => new THREE.Vector3()), fades = new Array(M).fill(1);
  const lay = { done: false, t: -(L.delay || 0), stopAt: null };
  const me = { steal: () => { lay.done = true; kit.counts.stolen++; } }; it.owner = me;
  const c = fx.point, inner = (L.inner ?? S.inner), fout = L.fadeOut ?? 0.22;
  lay.update = dt => {
    lay.t += dt; if (lay.t < 0) return;
    const k = Math.min(1, lay.t / S.seconds), e = S.linear ? k : 1 - (1 - k) ** 2;
    // L.phase: this ribbon runs that many radians behind the first (a second blade opposite: phase pi); L.y: lift (m)
    const ph = L.phase ?? 0, ly = (L.y ?? 0) * fx.scale;
    const head = -S.angle / 2 + S.angle * e - ph, back = Math.max(-S.angle / 2 - ph, head - S.tail);
    const fadeAll = lay.t > S.seconds ? Math.max(0, 1 - (lay.t - S.seconds) / fout) : 1;
    for (let i = 0; i < M; i++) {
      const f = i / (M - 1), a = head + (back - head) * f;
      if (S.overhead) {   // a vertical arc over the front: from up high, down to the ground in front
        const fa = Math.atan2(Math.sin(S.a0), Math.cos(S.a0)), up = (a + S.angle / 2) / Math.max(1e-3, S.angle);   // 0 = top, 1 = ground
        const pitch = Math.PI * 0.5 * (1 - up), rr = S.R * (0.35 + 0.65 * up);
        const fx0 = Math.sin(fa), fz0 = Math.cos(fa);
        pts[i * 2].set(c.x + fx0 * rr * inner, c.y + S.h + Math.sin(pitch) * S.R * 0.55 * inner, c.z + fz0 * rr * inner);
        pts[i * 2 + 1].set(c.x + fx0 * rr, c.y + 0.25 + Math.sin(pitch) * S.R * 0.6, c.z + fz0 * rr);
      } else {
        const ang = S.a0 + a, sx = Math.sin(ang), sz = Math.cos(ang);
        const tilt = S.linear ? (L.tilt ?? 0.15) * Math.sin(ang + ph) : 0;   // a spin's blade rises and dips a little round the turn
        // a spin's band leans (inner edge low, outer edge high) so it reads from a low camera, not edge-on
        pts[i * 2].set(c.x + sx * S.R * inner, c.y + S.h + ly + tilt * 0.5 - (S.linear ? (L.lean ?? 0.4) * fx.scale : 0), c.z + sz * S.R * inner);
        pts[i * 2 + 1].set(c.x + sx * S.R, c.y + S.h + ly + 0.15 + tilt, c.z + sz * S.R);
      }
      fades[i] = (1 - f) * fadeAll;
    }
    fillRibbon(THREE, it, pts, { mode: 'sweep', fades });
    if (lay.t > S.seconds + fout) lay.free();
  };
  lay.stop = () => {};
  lay.free = () => { if (!lay.freed) { lay.freed = true; if (it.busy && it.owner === me) kit.ribbons.put(it); } lay.done = true; };
  return lay;
}
/** The point `k` metres along the blade at clip time `t` of a measured swing path (obj-local), into `out`. */
function pathAt(path, t, out, k) {
  let i = 0;
  while (i < path.length - 2 && path[i + 1][0] < t) i++;
  const a = path[i], b = path[Math.min(path.length - 1, i + 1)];
  const f = b[0] > a[0] ? Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))) : 0;
  const L = j => a[j] + (b[j] - a[j]) * f;
  let dx = L(4), dy = L(5), dz = L(6); const n = Math.hypot(dx, dy, dz) || 1; dx /= n; dy /= n; dz /= n;
  return out.set(L(1) + dx * k, L(2) + dy * k, L(3) + dz * k);
}
/** kit.pathSwing()'s ribbon: the blade's sweep between b0 and b1 along the measured path, head on the clip's clock. */
function pathLayer(fx, L) {
  const kit = fx.kit, THREE = kit.THREE, it = kit.ribbons.get(), u = it.u, S = fx.pathArc;
  u.uCol.value.copy(fx.hex(L.color || 'hot')); u.uEdge.value.copy(fx.hex(L.edge || 'mid')); u.uOpacity.value = L.opacity ?? 1;
  u.uMap.value = kit.tex.map(fx.subst(L.tex || 'band_mist')); u.uTexMix.value = L.tex ? 0.6 : 0;
  it.obj.material.blending = THREE.AdditiveBlending;
  const M = 20, pts = Array.from({ length: M * 2 }, () => new THREE.Vector3()), fades = new Array(M).fill(1);
  const lay = { done: false, t: -(L.delay || 0), stopAt: null };
  const me = { steal: () => { lay.done = true; kit.counts.stolen++; } }; it.owner = me;
  // L.end 'back': the weapon's other end (a quarterstaff swings both); L.inner: start part-way up the blade; L.reach: past the tip
  const lo = L.end === 'back' ? -S.b0 : S.b0, hi = L.end === 'back' ? S.back : S.b1;
  const inner = L.inner ?? 0, b0 = lo + (hi - lo) * inner, b1 = hi * (L.reach ?? 1), tail = S.tail * (L.tail ?? 1);
  const fout = L.fadeOut ?? 0.18;
  lay.update = dt => {
    lay.t += dt; if (lay.t < 0) return;
    // the head rides the clip's clock to the end of the stroke; then the whole arc stays and fades over fadeOut s
    const hT = S.t0 + lay.t * S.speed, head = Math.min(hT, S.t1), back = Math.max(S.t0, head - tail);
    const fadeAll = hT > S.t1 ? 1 - (hT - S.t1) / S.speed / fout : 1;
    if (fadeAll <= 0) { lay.free(); return; }
    const obj = fx.weapon; obj.updateWorldMatrix(true, false);
    const mw = obj.matrixWorld;
    for (let i = 0; i < M; i++) {
      const f = i / (M - 1), t = head + (back - head) * f;
      pathAt(S.path, t, pts[i * 2], b0).applyMatrix4(mw);
      pathAt(S.path, t, pts[i * 2 + 1], b1).applyMatrix4(mw);
      fades[i] = (1 - f) ** 1.1 * fadeAll;
    }
    pathAt(S.path, head, fx.tip, S.b1);              // the 'tip' anchor (obj-local; applied with obj.matrixWorld)
    fillRibbon(THREE, it, pts, { mode: 'sweep', fades });
  };
  lay.stop = () => {};
  lay.free = () => { if (!lay.freed) { lay.freed = true; if (it.busy && it.owner === me) kit.ribbons.put(it); } lay.done = true; };
  return lay;
}
export const LAYER_TYPES = Object.keys(LAYERS);

// ================================================================================================ cloud (2026-12-04)
/**
 * A storm cloud (or a burning sky rift) hanging `y` m over the effect's point (owner 2026-12-04: "spells like blizzard
 * to create a cloud above that rains down instead of a ground effect"). Made of the kit's own pooled particles, so it
 * costs no draw call and no new material: smoky puffs in three layers (a dark belly, the body, a paler top) that turn
 * round the centre (`swirl`, faster near the middle), grow out from the centre over `form` s and keep being reborn so
 * the cloud billows; when the effect stops they are not replaced and the cloud thins away over a puff's life.
 * Fields: rad (share of the effect radius, 1.1), y (7), thick (1.4), puffs (36 alive in the body), size [3, 5],
 * swirl (0.35 rad/s), form (0.8), color (3 stops, dark storm grey), edge, alpha (0.75 peak), texs (smoke),
 * glow { color, alpha, size, count } (light under the belly, additive), wisps (count: trails hanging below),
 * rift { color, rad, count, size } (a ring of fire / light torn in the underside, additive, falling sparks).
 */
class Cloud {
  constructor(kit, fx, L, anchor) {
    this.fx = fx; this.L = L; this.t = 0; this.done = false;
    const y = L.y ?? 7, th = L.thick ?? 1.4, rad = L.rad ?? 1.1, size = L.size || [3, 5], n = L.puffs ?? 36, sw = L.swirl ?? 0.35;
    const col = L.color || ['#5a6170', '#3a3f4a', '#1c1f26'], edge = L.edge || '#0a0c10', a = L.alpha ?? 0.75;
    const texs = L.texs || ['smoke_1', 'smoke_2', 'smoke_3', 'smoke_4'];
    const life = L.life || [2.4, 3.4], mean = (life[0] + life[1]) / 2;
    const base = { blend: 'normal', texs, follow: true, shape: 'disc', dir: 'random', speed: [0.05, 0.25], spread: 0, life, sizeCurve: [0.55, 1, 1.12], spin: [0.05, 0.2], edge, delay: L.delay || 0 };
    // body / belly / top: the radius grows over `form` (this.grow scales each `rad` below)
    this.parts = [
      { L: { ...base, rad, offset: [0, y, 0], rate: n / mean, burst: Math.round(n * 0.45), max: Math.round(n * 1.3), size, color: col, alpha: [0, a, 0], swirl: sw }, rad },
      { L: { ...base, rad: rad * 0.55, offset: [0, y - th * 0.45, 0], rate: n * 0.35 / mean, burst: Math.round(n * 0.2), max: Math.round(n * 0.5), size: [size[0] * 1.1, size[1] * 1.15], color: [col[2], col[2], '#101216'], alpha: [0, Math.min(1, a * 1.1), 0], swirl: sw * 1.6 }, rad: rad * 0.55 },
      { L: { ...base, rad: rad * 0.8, offset: [0, y + th * 0.5, 0], rate: n * 0.3 / mean, burst: Math.round(n * 0.12), max: Math.round(n * 0.45), size: [size[0] * 0.9, size[1]], color: [col[0], col[0], col[1]], alpha: [0, a * 0.6, 0], swirl: sw * 0.7 }, rad: rad * 0.8 },
    ];
    if (L.wisps) this.parts.push({ L: { ...base, rad: rad * 0.85, offset: [0, y - th * 0.6, 0], dir: 'down', speed: [0.6, 1.4], spread: 0.15, life: [1.1, 1.7], rate: L.wisps / 1.4, max: Math.round(L.wisps * 1.4), size: [size[0] * 0.35, size[0] * 0.55], sizeCurve: [0.6, 1, 1.6], color: [col[1], col[1], col[2]], alpha: [0, a * 0.45, 0], swirl: sw }, rad: rad * 0.85 });
    if (L.glow) { const g = L.glow; this.parts.push({ L: { tex: 'dot_soft', follow: true, shape: 'disc', rad: rad * (g.rad ?? 0.7), offset: [0, y - th * 0.55, 0], dir: 'random', speed: [0, 0.1], spread: 0, life: [0.9, 1.5], rate: (g.count ?? 10) / 1.2, burst: Math.round((g.count ?? 10) * 0.5), max: Math.round((g.count ?? 10) * 1.4), size: g.size || [size[0] * 1.2, size[1] * 1.4], sizeCurve: [0.8, 1, 0.9], color: g.color || ['mid', 'mid', 'deep'], edge: 'deep', alpha: [0, g.alpha ?? 0.3, 0], swirl: sw, delay: L.delay || 0 }, rad: rad * (g.rad ?? 0.7) }); }
    if (L.rift) {
      const R = L.rift, rr = R.rad ?? 0.35;
      // the tear: flames licking round a ring on the underside, a hot core in it (a few metres across, never the rift's
      // width: a big additive core blows out under bloom), sparks raining out of it
      this.parts.push({ L: { texs: R.texs || ['flame_1', 'flame_2', 'flame_3', 'flame_5'], follow: true, shape: 'ring', rad: rr, jitter: 0.25, offset: [0, y - th * 0.6, 0], dir: 'down', speed: [0.3, 0.9], spread: 0.3, life: [0.35, 0.6], rate: (R.count ?? 40) / 0.45, max: Math.round((R.count ?? 40) * 1.3), size: R.size || [0.9, 1.6], sizeCurve: [0.5, 1, 0.4], rot: 0, color: R.color || ['hot', 'mid', 'deep'], edge: 'deep', alpha: [0, 1, 0], swirl: sw * 2.2, delay: L.delay || 0 }, rad: rr });
      this.parts.push({ L: { tex: 'dot_soft', follow: true, shape: 'disc', rad: rr * 0.8, offset: [0, y - th * 0.65, 0], dir: 'random', speed: [0, 0.1], life: [0.5, 0.8], rate: 10, burst: 4, max: 10, size: R.coreSize || [2.2, 3], color: R.core || ['white', 'hot', 'mid'], edge: 'deep', alpha: [0, R.coreAlpha ?? 0.4, 0], swirl: sw, delay: L.delay || 0 }, rad: rr * 0.8 });
      this.parts.push({ L: { tex: 'spark_streak', follow: true, shape: 'disc', rad: rr * 1.2, offset: [0, y - th * 0.7, 0], dir: 'down', speed: [4, 8], spread: 0.12, life: [0.5, 0.9], rate: R.sparks ?? 24, max: Math.round((R.sparks ?? 24) * 1.2), size: [0.05, 0.09], stretch: 0.08, color: ['white', 'hot', 'mid'], edge: 'deep', alpha: [0, 1, 0], delay: L.delay || 0 }, rad: rr * 1.2 });
    }
    this.form = Math.max(0.01, L.form ?? 0.8);
    for (const p of this.parts) { p.em = new Emitter(kit, fx, p.L, anchor); }
    this.grow(0);
  }
  grow(k) { const g = 0.3 + 0.7 * Math.min(1, k); for (const p of this.parts) p.L.rad = p.rad * g; }
  update(dt) {
    this.t += dt; this.grow((this.t - (this.L.delay || 0)) / this.form);
    let alive = false;
    for (const p of this.parts) { if (!p.em.done) { p.em.update(dt); if (!p.em.done) alive = true; } }
    this.done = !alive;
  }
  stop() { for (const p of this.parts) p.em.stop(); }
  free() { for (const p of this.parts) p.em.free(); this.done = true; }
}
