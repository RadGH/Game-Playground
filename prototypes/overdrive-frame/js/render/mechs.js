// Mechs on screen: the Mech Kit's layered pictures (legs face movement, upper body faces the aim, paint tinted at run
// time) driven by the mission's mech state. Shares one WebGL baker with the City Kit sprites (one context).
import { MechBaker, mechLayers, composeMech, DIRS } from '../../../../mechkit/js/bake-mech.js';
import { LEG_ANIMS, UPPER_ANIMS } from '../../../../mechkit/js/rig.js';
import { dirOfHeading } from '../../../../citykit/js/iso.js';

/** The game's build (weapons as [L, R, SL, SR], items or ids) → the Mech Kit's build shape. */
export function kitBuild(b) {
  const id = x => (typeof x === 'string' ? x : x?.id) || null;
  const w = b.weapons || [];
  return { head: id(b.head), core: id(b.core), arms: id(b.arms), legs: id(b.legs), booster: id(b.booster), generator: id(b.generator), cooling: id(b.cooling), cpu: id(b.cpu),
    weapons: { armL: id(w[0]), armR: id(w[1]), shoulderL: id(w[2]), shoulderR: id(w[3]) } };
}

/** Upper-body pictures a mission uses: two idle frames (a slow breathe) and the recoil peak of each fire pose. */
const UPPER_SET = [['idle', 0], ['idle', 2], ['fire-L', 0], ['fire-R', 0], ['fire-shoulder', 0]];

const LEG_OF = { idle: 'idle', walk: 'walk', boost: 'boost', jump: 'jump', hover: 'hover', quickboost: 'quickboost', down: 'down', land: 'land' };

export class MechArt {
  constructor(baker) { this.mb = new MechBaker({ baker }); this.sets = new Map(); this.fireT = new Map(); }

  layersFor(build) {
    const kb = kitBuild(build), key = JSON.stringify(kb);
    if (!this.sets.has(key)) this.sets.set(key, mechLayers(this.mb, kb));
    return this.sets.get(key);
  }

  /** Remember a shot so the upper body plays its recoil. */
  fired(mechId, slot) { this.fireT.set(mechId, { slot, t: 0 }); }

  /** Everything this build will show in a mission, baked now (called during the dropship ride, with progress). */
  *prebakeSteps(build) {
    // the poses a fight shows constantly, in all 16 facings; the rarer ones (jump, land, down) bake the first time
    const L = this.layersFor(build);
    const legs = ['idle', 'walk', 'boost', 'quickboost', 'hover'];
    for (let d = 0; d < DIRS; d++) {
      for (const a of legs) for (let f = 0; f < LEG_ANIMS[a].frames; f++) yield () => L.legs(a, f, d);
      for (const [a, f] of UPPER_SET) yield () => L.upper(a, f, d);
    }
  }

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
    if (m.down) { const D = UPPER_ANIMS.down; uf = Math.min(D.frames - 1, Math.floor((m.downT || 0) * D.fps)); }
    try {
      const out = composeMech(ctx, L, legDir, aimDir, { legs: [m.down ? 'down' : la, m.down ? Math.min(LEG_ANIMS.down.frames - 1, Math.floor((m.downT || 0) * LEG_ANIMS.down.fps)) : lf], upper: [ua, uf] }, m.paint || 'maker', night, { x: sx, y: sy, zoom: zoom / this.mb.scale, alt });
      // hurt flash: brief white over the whole mech
      if (m.hurtT > 0.18) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25; composeMech(ctx, L, legDir, aimDir, { legs: [la, lf], upper: [ua, uf] }, { primary: '#ffffff', secondary: '#ffffff', accent: '#ffffff' }, 0, { x: sx, y: sy, zoom: zoom / this.mb.scale, alt, shadow: false }); ctx.restore(); }
      m._muzzles = out.muzzles; m._top = out.top;
    } catch (e) {
      if (!this._warned) { this._warned = true; console.warn('[overdrive] mech draw', e); }
    }
  };
}
