// Cairnhollow — furniture the House Kit draws (furniture.json `kit`): water wheels (the frame, and the rotor that turns
// while water runs past), market stalls and the market cross. The kit loads only once the town has one of them.
//   const kp = createKitPieces({ scene, mirror, data, quality }) · kp.update(dt, viewLevel)
import * as THREE from 'three';
import { W, D, TILE, LEVEL, F, idx, xOf, yOf, zOf } from '../sim/consts.js';
import { WHEEL } from '../../../../housekit/js/camp-pieces.js';
import { houseKit } from './hk.js';

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const at = c => [xOf(c) * TILE + 1, yOf(c) * LEVEL, zOf(c) * TILE + 1];

export function createKitPieces({ scene, mirror, data, quality = 'medium' }) {
  const group = new THREE.Group(); group.name = 'kit pieces'; scene.add(group);
  let hk = null, loading = null, sig = '', built = null, rotors = [];
  const load = () => loading ||= houseKit(quality).then(k => (hk = k));
  /** Which way a piece faces: a wheel's +z toward its water; others back to a wall, else by the cell. */
  function facing(it) {
    const c = it.cell, x = xOf(c), y = yOf(c), z = zOf(c);
    if (data.furniture.items[it.kind]?.needs === 'water') for (const [dx, dz] of N4) for (const ny of [y, y - 1]) { const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= D || ny < 0) continue; const n = idx(nx, ny, nz); if (mirror.g.fkind[n] === F.WATER && mirror.g.fluid[n] >= 1) return [Math.atan2(-dz, dx), dx, dz]; }   // the axle (local x) points at the water: the wheel turns in it, parallel to the bank
    for (const [dx, dz] of N4) { const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= D || mirror.g.mat[idx(nx, y, nz)]) return [Math.atan2(-dx, -dz), 0, 0]; }
    return [((c * 2654435761) >>> 0) % 4 * Math.PI / 2, 0, 0];
  }
  function clear() { if (built) { group.remove(built.group); built.dispose?.(); built = null; } for (const r of rotors) { group.remove(r.pivot); r.town.dispose?.(); } rotors = []; }
  function build(view) {
    clear();
    const Fu = data.furniture.items;
    const items = (mirror.items || []).filter(it => Fu[it.kind]?.kit && yOf(it.cell) <= view);
    if (!items.length) return;
    if (!hk) { load().then(() => { sig = ''; }); return; }
    const props = [];
    for (const it of items) {
      const [f, dx, dz] = facing(it), [x, y, z] = at(it.cell);
      const wheel = Fu[it.kind].needs === 'water';
      // a wheel stands over the bank's edge: one footing on the bank, the wheel turning in the water lane
      const px = x + dx * 1.6, pz = z + dz * 1.6;
      for (const kind of Fu[it.kind].kit) {
        // a ballista turns on its turntable toward what it shoots at (its bolt end, −z, toward the aim)
        if (kind === 'ballista' && it.built) {
          const town = hk.build({ seed: it.id, props: [{ kind, at: [0, 0], facing: 0, y: 0 }] });
          const pivot = new THREE.Group(); pivot.position.set(x, y, z); pivot.rotation.y = (it.aim ?? f) + Math.PI; pivot.add(town.group);
          town.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
          group.add(pivot); rotors.push({ pivot, town, item: it.id, aimer: true });
          continue;
        }
        if (kind === 'water-wheel-rotor') {
          if (!it.built) continue;
          const town = hk.build({ seed: it.id, props: [{ kind, at: [0, 0], facing: 0, y: -WHEEL.axle }] });
          const pivot = new THREE.Group(); pivot.position.set(px, y + WHEEL.axle, pz); pivot.rotation.y = f;
          const spin = new THREE.Group(); spin.add(town.group); pivot.add(spin);
          town.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
          group.add(pivot); rotors.push({ pivot, spin, town, item: it.id });
          continue;
        }
        props.push({ kind, at: [wheel ? px : x, wheel ? pz : z], facing: f, y, ghost: !it.built });
      }
    }
    const solid = props.filter(p => !p.ghost);
    if (solid.length) {
      built = hk.build({ seed: 11, props: solid.map(({ kind, at: a, facing: f, y }) => ({ kind, at: a, facing: f, y })) });
      built.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      group.add(built.group);
    }
  }
  return {
    update(dt, view) {
      const s = view + '|' + (hk ? 1 : 0) + '|' + (mirror.items || []).filter(it => data.furniture.items[it.kind]?.kit).map(it => `${it.id}:${it.built ? 1 : 0}`).join(',');
      if (s !== sig) { sig = s; build(view); }
      for (const r of rotors) {
        const it = mirror.items.find(x => x.id === r.item); if (!it) continue;
        if (r.aimer) { if (it.aim != null) { const want = it.aim + Math.PI; let d = want - r.pivot.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); r.pivot.rotation.y += d * (1 - Math.exp(-dt * 4)); } continue; }
        if (it.turning) r.spin.rotation.x -= dt * 0.9;
      }
    },
  };
}
