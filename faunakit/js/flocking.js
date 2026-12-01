// Fauna Kit — the flocking system (three.js half). A flock of one bird kind flying by the rules in flocking-sim.js
// (swarm / V formation / soaring / loose group / a hunting predator), drawn as ONE instanced mesh (one draw call for
// hundreds of birds), every wing beat, glide flex, bank, tail fan and head turn done on the graphics card.
//
//   import { createFlock } from '<playground>/faunakit/js/kit.js';
//   const flock = createFlock({ kind: 'songbird', count: 150, bounds: { x: 0, z: 0, r: 80 }, heightAt });
//   scene.add(flock.group);                     // the kit's update(dt, camera) moves it every frame (or flock.update)
//
// createFlock(opts) → { group, sim, birds, update(dt, camera), scatter(point, { radius }), land(), takeOff(),
//                       setPreset(name), setThreats(list), debug(), stats(), dispose() }
// opts: kind, count, preset ('auto' by kind | 'swarm' | 'v' | 'soar' | 'loose' | 'chase'), bounds ({ x, z, r } or
//   { min: [x, z], max: [x, z] }), path ([[x, height, z], …]), heightAt(x, z), perches ([{ x, y, z }]),
//   obstacles (spheres { x, y, z, r } / boxes { min, max }), wind ({ x, z }), seed, quality ('high' | 'medium' | 'low':
//   the model's detail, how many neighbours each bird watches, how often the rules run), look (plumage index),
//   fleeCamera (metres; 0 = ignore the camera), threats, prey (a flock, for 'chase'), cycle (land and take off by
//   itself), onHonk(e), band ([low, high] metres above the ground), autoUpdate (default true: moved by the kit's update)
import * as THREE from 'three';
import { BIRDS, birdSpec } from './birds.js';
import { birdGeometry, birdMaterial, Instances, flightDetail, track, untrack } from './draw.js';
import { createFlockingSim, PRESETS, PRESET_OF } from './flocking-sim.js';

export { PRESETS as FLOCK_PRESETS, PRESET_OF as FLOCK_PRESET_OF };

export function createFlock(opts = {}) {
  const { kind = 'songbird', count = 40, quality = 'medium', seed = 1, look = null, autoUpdate = true } = opts;
  const K = BIRDS[kind]; if (!K) throw new Error('faunakit: unknown bird ' + kind);
  const base = birdSpec(kind, { seed, look });
  const geo = birdGeometry(base, quality);
  const sim = createFlockingSim({ ...opts, kind, count, fly: K.fly, wingSpan: geo.userData.wingSpan, prey: opts.prey?.sim || opts.prey });
  const inst = new Instances(geo, birdMaterial(kind), Math.max(1, count));
  const group = new THREE.Group(); group.name = 'flocking:' + kind; group.add(inst.mesh);
  sim.birds.forEach((b, i) => {
    const s = birdSpec(kind, { seed: seed * 977 + i, look: base.look });
    b.size = s.size / base.size;
    inst.colors(i, s.colors);
  });
  const tilt = geo.userData.tilt || 0;
  const obj = {
    kind, group, sim, birds: sim.birds, spec: base,
    update(dt, camera) {
      sim.step(dt, camera ? camera.position : null);
      sim.birds.forEach((b, i) => {
        const f = flightDetail(b, dt, tilt, geo.userData.flyNeck);
        inst.set(i, f.at, b.yaw, f.pitch, b.bank, b.scale * b.size, [b.phase, b.amp, b.fold, 0], [b.peck + f.headPitch, b.look + f.headYaw, b.glow, f.tailLift], f.c);
      });
      inst.commit(sim.birds.length);
    },
    scatter: (point, o) => sim.scatter(point?.isVector3 ? [point.x, point.y, point.z] : point, o),
    land: () => sim.land(), takeOff: () => sim.takeOff(), setPreset: name => sim.setPreset(name), setThreats: list => sim.setThreats(list),
    debug: o => sim.debug(o),
    get preset() { return sim.preset; },
    stats: () => ({ kind, birds: sim.birds.length, draws: 1, triangles: geo.userData.triangles * sim.birds.length, preset: sim.preset }),
    dispose() { untrack(obj); inst.dispose(); group.removeFromParent(); },
  };
  if (autoUpdate) track(obj);
  obj.update(0, null);
  return obj;
}
