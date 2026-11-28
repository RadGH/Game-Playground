// Mechs on screen: the Mech Kit's layered pictures (legs face movement, upper body faces the aim, paint tinted at run
// time) driven by the mission's mech state. Shares one WebGL baker with the City Kit sprites (one context).
import { MechBaker, mechLayers, composeMech, DIRS } from '../../../../mechkit/js/bake-mech.js';
import { LEG_ANIMS, UPPER_ANIMS } from '../../../../mechkit/js/rig.js';
import { dirOfHeading } from '../../../../citykit/js/iso.js';

/** The game's build (weapons as [L, R, SL, SR], items or ids) → the Mech Kit's build shape. */
export function kitBuild(b) {
  const id = x => (typeof x === 'string' ? x : x?.model || x?.id) || null;   // crafted weapons draw their Mech Kit model
  const w = b.weapons || [];
  return { head: id(b.head), core: id(b.core), arms: id(b.arms), legs: id(b.legs), booster: id(b.booster), generator: id(b.generator), cooling: id(b.cooling), cpu: id(b.cpu),
    weapons: { armL: id(w[0]), armR: id(w[1]), shoulderL: id(w[2]), shoulderR: id(w[3]) } };
}

/** The poses a mission shows, per facing (owner report: "loading screen takes a while"). Fewer frames where the
 *  motion is short or subtle; the walk keeps all 8. `load` = baked before the drop, the rest in the first seconds. */
const LEG_SET = { idle: [0], walk: [0, 1, 2, 3, 4, 5, 6, 7], boost: [0, 2], quickboost: [1], hover: [0, 2], jump: [2], land: [1], down: [2, 5] };
const LOAD_LEGS = ['idle', 'walk'];
const UPPER_SET = [['idle', 0], ['idle', 2], ['fire-L', 0], ['fire-R', 0], ['fire-shoulder', 0], ['down', 2], ['down', 5]];
// owner report #114: 'down' was never baked, so a downed teammate or a destroyed enemy frame fell back to the standing
// pose. Now it is (with the rest), and a frame that goes down buckles over half a second: knees, then flat.
const DOWN_FRAMES = [2, 5];
// a destroyed enemy frame is a burnt-out wreck: its paint goes to scorched metal once it has fallen
const WRECK_PAINT = { primary: '#2b2d31', secondary: '#3b3c40', accent: '#5a3422', glow: '#4a2a18' };   // glow: a dull ember, its lights are out
const nearestOf = (list, f) => list.reduce((b, x) => (Math.abs(x - f) < Math.abs(b - f) ? x : b), list[0]);
const upperSig = b => { const w = b.weapons || {}; return [b.core, b.head, b.arms, b.booster, w.armL, w.armR, w.shoulderL, w.shoulderR].map(x => x || '-').join(','); };

const LEG_OF = { idle: 'idle', walk: 'walk', boost: 'boost', jump: 'jump', hover: 'hover', quickboost: 'quickboost', down: 'down', land: 'land' };

export class MechArt {
  constructor(baker) {
    // #115: the picture cache holds the most recently used layers; with 1,400 (the Mech Kit default) four frames'
    // poses didn't fit, the oldest facings were dropped, and a bot turning into one was drawn standing (frame 0) as it
    // moved — sliding. Room for four frames' walk and idle in every facing, plus a re-bake budget (below) for the rest.
    this.mb = new MechBaker({ baker, maxLayers: 2600 }); this.sets = new Map(); this.fireT = new Map(); this.downAt = new Map();
    this._budget = 0; this._budgetT = -1;
  }

  /** A pose that fell out of the cache (or was never baked) bakes again on the spot, a few per drawn frame across
   *  every frame on screen, so a walk never freezes into a slide; anything past the budget waits a frame. */
  _ensure(L, kb, kind, anim, frame, dir, t) {
    if (this._has(kb, kind, anim, frame, dir)) return true;
    if (this._budgetT !== t) { this._budgetT = t; this._budget = 2; }
    if (this._budget <= 0) return false;
    this._budget--;
    try { if (kind === 'L') L.legs(anim, frame, dir); else L.upper(anim, frame, dir); } catch { return false; }
    return this._has(kb, kind, anim, frame, dir);
  }

  /** Seconds since this frame went down, on the drawing clock (an enemy wreck's sim timer stops when it dies, and a
   *  co-op copy never gets one), so every frame that falls plays the same collapse. */
  _downFor(m, t) {
    if (!m.down) { this.downAt.delete(m.id); return 0; }
    if (!this.downAt.has(m.id)) { if (this.downAt.size > 200) this.downAt.clear(); this.downAt.set(m.id, t - Math.min(1, m.downT || 0)); }
    return t - this.downAt.get(m.id);
  }

  layersFor(build) {
    const kb = kitBuild(build), key = JSON.stringify(kb);
    if (!this.sets.has(key)) this.sets.set(key, mechLayers(this.mb, kb));
    return this.sets.get(key);
  }

  /** Remember a shot so the upper body plays its recoil. */
  fired(mechId, slot) { this.fireT.set(mechId, { slot, t: 0 }); }

  /** Everything this build will show in a mission, baked now (called during the dropship ride, with progress). */
  /** Bake steps: 'load' = standing + walking in all 16 facings (before the drop); 'rest' = every other pose. */
  *prebakeSteps(build, part = 'load') {
    const L = this.layersFor(build);
    for (let d = 0; d < DIRS; d++) {
      for (const [a, frames] of Object.entries(LEG_SET)) if (LOAD_LEGS.includes(a) === (part === 'load')) for (const f of frames) yield () => L.legs(a, f, d);
      for (const [a, f] of UPPER_SET) if ((a === 'idle' && f === 0) === (part === 'load')) yield () => L.upper(a, f, d);
    }
  }
  _has(kb, kind, anim, frame, dir) { return this.mb.cache.has(kind === 'L' ? `L|${kb.legs}|${anim}|${frame}|${dir}` : `U|${upperSig(kb)}|${anim}|${frame}|${dir}`); }

  /** The View's mechDrawer. */
  draw = (ctx, m, sx, sy, zoom, night, t, alt) => {
    const L = this.layersFor(m.build);
    const legDir = dirOfHeading(m.face, DIRS, 0), aimDir = dirOfHeading(m.aim, DIRS, 0);
    const la = LEG_OF[m.anim] || 'idle', LA = LEG_ANIMS[la];
    let lf = Math.floor((m.animT || 0) * LA.fps);
    lf = LA.once ? Math.min(LA.frames - 1, lf) : lf % LA.frames;
    let ua = m.down ? 'down' : 'idle', uf = (Math.floor(t * 1.5) % 2) * 2;
    const f = this.fireT.get(m.id);
    if (!m.down && f) {     // recoil: the peak pose for a moment after each shot
      f.t += 1 / 60;
      if (f.t < 0.09) { ua = f.slot >= 2 ? 'fire-shoulder' : f.slot === 0 ? 'fire-L' : 'fire-R'; uf = 0; } else this.fireT.delete(m.id);
    }
    const downFor = this._downFor(m, t), wreck = m.team === 'enemy' && m.dead;
    if (m.down) { const D = UPPER_ANIMS.down; uf = nearestOf(DOWN_FRAMES, Math.min(D.frames - 1, Math.floor(downFor * D.fps))); }
    let legA = m.down ? 'down' : la, legF = m.down ? Math.min(LEG_ANIMS.down.frames - 1, Math.floor(downFor * LEG_ANIMS.down.fps)) : lf;
    if (LEG_SET[legA]) legF = nearestOf(LEG_SET[legA], legF);
    if (ua === 'idle') uf = uf ? 2 : 0;
    // a pose missing from the cache bakes now within a small budget (_ensure); past it, this frame borrows one that
    // is there (walk/idle) and the next frame tries again
    const kb = L.build;
    if (!this._ensure(L, kb, 'L', legA, legF, legDir, t)) { legA = this._has(kb, 'L', 'walk', 0, legDir) ? 'walk' : 'idle'; legF = 0; }
    if (!this._ensure(L, kb, 'U', ua, uf, aimDir, t)) { ua = 'idle'; uf = 0; }
    const fallen = wreck && downFor > 0.6, paint = fallen ? WRECK_PAINT : m.paint || 'maker';
    lf = legF;
    try {
      const out = composeMech(ctx, L, legDir, aimDir, { legs: [legA, legF], upper: [ua, uf] }, paint, night, { x: sx, y: sy, zoom: zoom / this.mb.scale, alt });
      // hurt flash: brief white over the whole mech
      if (m.hurtT > 0.18) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25; composeMech(ctx, L, legDir, aimDir, { legs: [legA, legF], upper: [ua, uf] }, { primary: '#ffffff', secondary: '#ffffff', accent: '#ffffff' }, 0, { x: sx, y: sy, zoom: zoom / this.mb.scale, alt, shadow: false }); ctx.restore(); }
      m._muzzles = out.muzzles; m._top = out.top;
    } catch (e) {
      if (!this._warned) { this._warned = true; console.warn('[overdrive] mech draw', e); }
    }
  };
}
