// Fellhost — the hero as a real 3D Tabard character (no 2D avatars): the class's gear (data/overlay.json look) in the
// company's banner colours, on foot or riding the Fauna Kit horse (the same rider seat troop-look.js uses).
//
//   const h = await heroCharacter({ cls, banner, mount, body })
//   h.group  h.update(dt, { speed })  h.act('attack' | 'cast' | 'hit' | 'die' | 'dodge')  h.setMoving(speed m/s)
import * as THREE from 'three';
import { createTabard } from '../../../../avatar-3d/tabard/js/tabard.js';
import { addAnims } from '../../../../avatar-3d/tabard/js/anims-extra.js';
import { troopItems, attackClip } from './troop-look.js';

const CAST_CLIP = { staff: 'castStaff', bow: 'bow', melee: 'overhead' };

export async function heroCharacter({ cls, banner = 'redmarch', mount = true, body = 'male', texSize = 1024 }) {
  const look = { body, set: cls.look.set, weapon: cls.look.weapon, shield: !!cls.look.shield };
  const { items, banner: bannerSpec, D } = await troopItems({ look }, banner);
  const t = await createTabard({ body, items, banner: bannerSpec, texSize, clip: 'idle' });
  const x = await addAnims(t);
  const atk = attackClip(look.weapon, D);
  const cast = /staff/.test(look.weapon) ? CAST_CLIP.staff : /bow/.test(look.weapon) ? CAST_CLIP.bow : CAST_CLIP.melee;
  await x.preload(['walk', 'run', atk, cast]).catch(() => {});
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
  function setMoving(sp) {
    speed = sp;
    if (horse || busy > 0 || dying) return;
    const want = sp > 4 ? 'run' : sp > 0.4 ? 'walk' : 'idle';
    if (want !== move) { move = want; t.play(want, 0.2); }
  }
  /** Every action animates on the key press (game-standards §14): clips on foot, a lean-and-swing in the saddle. */
  function act(a) {
    if (dying) return;
    if (a === 'die') { dying = true; if (!horse) t.play('death', 0.15); return; }
    if (horse) { twist = a === 'cast' ? -0.5 : a === 'hit' ? 0.25 : 0.9; twistT = 0; return; }
    const clip = a === 'attack' ? atk : a === 'cast' ? cast : a === 'hit' ? 'hit' : a === 'dodge' ? 'run' : null;
    if (!clip) return;
    t.play(clip, 0.08); busy = a === 'hit' ? 0.35 : a === 'dodge' ? 0.3 : 0.55; move = '';
  }
  function update(dt) {
    if (busy > 0) { busy -= dt; if (busy <= 0) setMoving(speed); }
    if (horse) {
      if (dying) fall = Math.min(1, fall + dt / 0.9);
      horse.group.rotation.z = fall * fall * 1.45; horse.group.position.y = -fall * 0.25;
      horse.update(dt, { speed: dying ? 0 : speed });
    }
    t.update(dt);
    seat?.update();
    if (horse) {
      // the saddle swing: the rider turns into the blow and back (0.45 s)
      if (twist) { twistT += dt; const k = Math.sin(Math.min(1, twistT / 0.45) * Math.PI); t.group.rotation.y = twist * k * 0.8; t.group.rotation.x = Math.abs(twist) * k * 0.25; if (twistT > 0.45) { twist = 0; t.group.rotation.y = 0; t.group.rotation.x = 0; } }
      if (dying) t.group.rotation.z = fall * fall * 1.3;
    }
  }
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  return { group, update, act, setMoving, tabard: t, horse, height: box.max.y, dispose() { t.dispose?.(); } };
}
