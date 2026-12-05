// Fellhost — the hero as a real 3D Tabard character (no 2D avatars): the class's gear (data/overlay.json look, plus any
// spoils the captain wears — F1.9) in the company's banner colours, on foot or riding the Fauna Kit horse (the same rider
// seat troop-look.js uses).
//
//   const h = await heroCharacter({ cls, banner, mount, body, gear })
//   h.group  h.update(dt)  h.act('attack' | 'cast' | 'hit' | 'die' | 'dodge', { id })  h.setMoving(speed m/s)
//   h.horseOk() → false when the horse is gone or broken · h.dismount() → the rider gets down (standUp clip), on foot
//
// Casting (F1.2, owner: "chain lightning … has no animations"): every ability plays its own Tabard clip
// (data/overlay.json castClips — staff casts, a wand cast, the bow, an arc cut, a lunge…). In the saddle the legs keep
// riding and only the UPPER body plays the cast (spine, arms, hands, head sampled from the clip over the riding pose).
import * as THREE from 'three';
import { createTabard } from '../../../../avatar-3d/tabard/js/tabard.js';
import { addAnims } from '../../../../avatar-3d/tabard/js/anims-extra.js';
import { troopItems, attackClip } from './troop-look.js';

const CAST_CLIP = { staff: 'castStaff', bow: 'bow', melee: 'overhead' };
/** Bones the saddle cast drives: everything above the hips (the legs stay on the horse). */
const UPPER = /^(spine_0[23]|neck|head|clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky|weapon)/;

/** The upper-body part of a clip as [bone, interpolant] pairs (quaternions only). */
function upperOf(clip, bones) {
  const out = [];
  for (const tr of clip.tracks) {
    const dot = tr.name.lastIndexOf('.'), bn = tr.name.slice(0, dot), prop = tr.name.slice(dot + 1);
    if (prop !== 'quaternion' || !UPPER.test(bn) || !bones[bn]) continue;
    out.push([bones[bn], tr.createInterpolant()]);
  }
  return out;
}

export async function heroCharacter({ cls, banner = 'redmarch', mount = true, body = 'male', texSize = 1024, gear = null }) {
  const look = { body, set: cls.look.set, weapon: cls.look.weapon, shield: !!cls.look.shield };
  const { items, banner: bannerSpec, D } = await troopItems({ look }, banner);
  // worn spoils (F1.9): Tabard ids (js/sim/gear.js tabardGear) each replace the class kit's piece in the same Tabard slot
  for (const id of gear || []) {
    const slot = D.items.items[id]?.slot; if (!slot) continue;
    for (let k = items.length - 1; k >= 0; k--) if (D.items.items[items[k]]?.slot === slot) items.splice(k, 1);
    items.push(id);
  }
  const t = await createTabard({ body, items, banner: bannerSpec, texSize, clip: 'idle' });
  const x = await addAnims(t);
  const atk = attackClip(look.weapon, D);
  const fallback = /staff/.test(look.weapon) ? CAST_CLIP.staff : /bow/.test(look.weapon) ? CAST_CLIP.bow : CAST_CLIP.melee;
  const castClips = new Map(cls.abilities.map(a => [a.id, a.clip || fallback]));
  await x.preload(['walk', 'run', 'standUp', atk, fallback, ...castClips.values()]).catch(() => {});
  const group = new THREE.Group(); group.name = 'hero';
  let horse = null, seat = null;
  if (mount) {
    const [{ loadAnimal }, { attachRider }] = await Promise.all([import('../../../../faunakit/js/models.js'), import('../../../../faunakit/js/rider.js')]);
    horse = await loadAnimal('horse_fal', { quality: 'high' });
    group.add(horse.group); group.add(t.group);
    try { seat = attachRider(horse.group, t.group, { saddle: horse.def.saddle }); } catch { seat = null; t.group.position.y = 1.2; }
    t.play('sit', 0);
  } else { group.add(t.group); t.play('idle', 0); }

  let speed = 0, busy = 0, move = 'idle', dying = false, fall = 0, twist = 0, twistT = 0;
  let upper = null, upperT = 0, upperDur = 0;           // the saddle cast: [bone, interpolant] list, time, length
  let getDown = 0;                                       // > 0 while the rider drops to the ground (dismount)
  const clipLen = name => x.clipFor(name)?.duration || 0.8;
  function setMoving(sp) {
    speed = sp;
    if (horse || busy > 0 || dying || getDown > 0) return;
    const want = sp > 4 ? 'run' : sp > 0.4 ? 'walk' : 'idle';
    if (want !== move) { move = want; t.play(want, 0.2); }
  }
  /** Every action animates on the key press (game-standards §14): clips on foot; in the saddle the upper body. */
  function act(a, o = {}) {
    if (dying) return;
    if (a === 'die') { dying = true; if (!horse) t.play('death', 0.15); return; }
    const clip = a === 'attack' ? atk : a === 'cast' ? (castClips.get(o.id) || fallback) : a === 'hit' ? 'hit' : a === 'dodge' ? 'run' : null;
    if (horse) {
      const c = (a === 'cast' || a === 'attack') && clip ? x.clipFor(clip) : null;
      if (c) { upper = upperOf(c, t.bones); upperT = 0; upperDur = Math.min(c.duration, a === 'cast' ? 1.4 : 0.9); return; }
      twist = a === 'cast' ? -0.5 : a === 'hit' ? 0.25 : 0.9; twistT = 0; return;
    }
    if (!clip) return;
    t.play(clip, 0.08); move = '';
    busy = a === 'hit' ? 0.35 : a === 'dodge' ? 0.3 : a === 'cast' ? Math.min(1.3, Math.max(0.55, clipLen(clip) * 0.85)) : 0.55;
  }
  /** Is the horse still there to sit on? (in the group, shown, real geometry, under the rider) */
  function horseOk() {
    if (!horse) return true;
    if (horse.group.parent !== group || !horse.group.visible) return false;
    let meshes = 0, broken = 0;
    horse.group.traverse(o => { if (!o.isMesh) return; meshes++; if (!o.visible || !o.geometry?.attributes?.position?.count || !o.material) broken++; });
    return meshes > 0 && broken < meshes;
  }
  /** F1.7: the mount went away (for any reason): the rider drops to the ground and gets up on foot, never sits on air. */
  function dismount() {
    if (!horse) return false;
    group.remove(horse.group); horse = null; seat = null; upper = null;
    t.group.rotation.set(0, 0, 0);
    getDown = 0.35; t.play(x.clipFor('standUp') ? 'standUp' : 'idle', 0.1); busy = Math.max(0.6, clipLen('standUp') * 0.8); move = '';
    api.mounted = false; api.onDismount?.();
    return true;
  }
  function update(dt) {
    if (busy > 0) { busy -= dt; if (busy <= 0) setMoving(speed); }
    if (getDown > 0) { getDown = Math.max(0, getDown - dt); t.group.position.y *= getDown > 0 ? 0.7 : 0; }
    if (horse) {
      if (dying) fall = Math.min(1, fall + dt / 0.9);
      horse.group.rotation.z = fall * fall * 1.45; horse.group.position.y = -fall * 0.25;
      horse.update(dt, { speed: dying ? 0 : speed });
    }
    t.update(dt);
    seat?.update();
    if (horse) {
      // the saddle cast: the cast clip's upper body laid over the riding pose
      if (upper) {
        upperT += dt;
        const k = Math.min(1, upperT / 0.12, (upperDur - upperT) / 0.15);   // ease in and out
        for (const [b, ip] of upper) { const v = ip.evaluate(Math.min(upperT, upperDur - 1e-3)); _q.fromArray(v); b.quaternion.slerp(_q, Math.max(0, k)); }
        if (upperT >= upperDur) upper = null;
      }
      // the saddle swing for anything without a clip: the rider turns into the blow and back (0.45 s)
      if (twist) { twistT += dt; const k = Math.sin(Math.min(1, twistT / 0.45) * Math.PI); t.group.rotation.y = twist * k * 0.8; t.group.rotation.x = Math.abs(twist) * k * 0.25; if (twistT > 0.45) { twist = 0; t.group.rotation.y = 0; t.group.rotation.x = 0; } }
      if (dying) t.group.rotation.z = fall * fall * 1.3;
    }
  }
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const api = {
    group, update, act, setMoving, tabard: t, get horse() { return horse; }, height: box.max.y, mounted: !!horse, horseOk, dismount, onDismount: null,
    get casting() { return !!upper || (busy > 0 && !horse); },
    dispose() { t.dispose?.(); },
  };
  return api;
}
const _q = new THREE.Quaternion();
