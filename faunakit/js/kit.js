// Fauna Kit — the ONE door for any game or world generator (README "Use it"). Animals as data (data/fauna.json: every kind
// × every Biome Kit biome) plus the drawing: birds and small animals built in code, four-legged models walked by the gait.
//
//   import { faunaFor, planFauna, makeFlock, makeCritter, makeBird, update } from '<playground>/faunakit/js/kit.js';
//   const plan = planBiome('riparian', { size: 140, seed: 4, groundAt });           // the Biome Kit's plan
//   const fauna = planFauna(plan, { seed: 1, time: 'day', groundAt });              // → spawn list (plain data)
//   for (const s of fauna.spawns) if (s.drawn === 'bird') scene.add(makeFlock({ kind: s.kind, count: s.count, area: { x: s.x, z: s.z, r: s.radius }, perches: s.perches, groundAt }).group);
//   every frame: update(dt, camera)
//
// A server or a test that has no three.js imports the pure half directly: '<playground>/faunakit/js/plan.js'
// (faunaList, faunaFor, faunaKind, planFauna, perchesFromTrees) — this file needs an import map with "three".
//
//   faunaList()                       [{ id, label, class, status, source, fantasy, drawn }]  every animal in the matrix
//   faunaFor(biomeId, { time })        what lives in a biome, most common first (level, group size, day / night, temper, habitat…)
//   planFauna(plan, { seed, time, density, groundAt, avoid, water, roofs, classes }) → { spawns, counts }
//   perchesFromTrees(trees)            tree crowns → perch points for birds
//   makeBird(kind, { seed, look, quality })                     one bird posed by hand: .pose({ mode: perch|flap|glide|soar|takeoff, t })
//   makeFlock({ kind, count, area, perches, groundAt, water, wind, seed, quality, style, looks })   a living flock (one draw per look)
//   makeCritter(kind, { count, area, groundAt, water, seed, quality, looks })                     a living group of small animals
//   createFlock({ kind, count, preset, bounds|path, heightAt, perches, obstacles, wind, seed, quality })   birds in the sky by
//                                      the flocking rules (swarm / V / soar / loose / chase): .scatter(p) .land() .takeOff()
//   bodiesFor(type, kind, opts) / hasBody(key) / handBody(need, mesh)   bodies built in a worker and handed in (no 5–35 ms
//                                      build on the main thread when a new kind first shows up — Realm Kit S3c)
//   prepareKinds({ birds, critters })  bird true-size fits + painted materials made now (behind a loading screen)
//   update(dt, camera)                 moves every live flock / group (they also flee the camera if they are skittish)
//   createGait(group, rig, { hip, style, groundAt })   four-legged walking for any rigged model (js/gait.js); RIGS / loadAnimal in js/models.js
//   attachRider(mount, rider, { saddle, pelvis, follow })   a rider on the saddle bone (js/rider.js): .update() after the gait
//   planValleyBirds({ area, ponds, roofs, fences, trees, season, time, geeseV }) → makeValleyBirds(plan, { groundAt })   a farm
//                                      valley's birds: the idle (perch, peck, swim, one arc to a roof / fence / tree / pond), no swarm
//   createPoser(group, rig).play('lie' | 'sleep' | 'eat' | 'drink' | 'stand' | 'lean' | 'shake' | 'startle' | 'hop_up')   farm pose clips
//   loadYoung('calf' | 'lamb' | 'piglet' | 'kid' | 'foal', { groundAt })   young ones: calf / kid / foal own models, lamb / piglet by bone scale — import js/young.js itself (it
//                                      loads data/rigs.json like js/models.js); chicks / ducklings: makeBird('chick' | 'duckling')
//   createFarmAnimals({ buildings, pastures, ponds, obstacles, seed })   farm animals' days (js/farm.js, pure): out on fair days, in at
//                                      rain / dusk, herds through pasture gates, the young with their mother, the dog's dusk round
export { FAUNA, faunaList, faunaFor, faunaKind, faunaBiomes, planFauna, perchesFromTrees, drawnBy, activeShare, STATUS_LABEL, LEVELS, BIRD_KINDS, CRITTER_KINDS } from './plan.js';
export { BIRDS, birdSpec, birdMesh, birdCalibration, headDeform } from './birds.js';
export { CRITTERS, critterSpec, critterMesh } from './critters.js';
export { makeBird, makeFlock, makeCritter, makeCritterOne, update, liveGroups, birdPose, bodiesFor, hasBody, handBody, prepareKinds, birdMaterial, critterMaterial } from './draw.js';
export { createFlock, FLOCK_PRESETS, FLOCK_PRESET_OF } from './flocking.js';
export { createFlockingSim } from './flocking-sim.js';
export { createGait } from './gait.js';
export { attachRider, measureSeat } from './rider.js';
export { planValleyBirds, perchesFromFences } from './valley.js';
export { makeValleyBirds, perchesFromRoofs, valleyLookNames, VALLEY_LOOK } from './valley-draw.js';
export { createPoser, POSE_CLIPS } from './poses.js';
export { createFarmAnimals, FARM_KINDS, FARM_LOOK, FARM_DAY, YOUNG_SCALE, pastureFence, gatePoints } from './farm.js';
export { GAITS, gaitClock, pickGait, gaitSpeeds } from './gait-core.js';
export { faunaMaterial } from './material.js';
