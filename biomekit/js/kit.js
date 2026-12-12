// Biome Kit — the ONE door for any game or world generator (README "Use it"). A biome = the Tree Kit's planting +
// painted ground + rocks + props, as data (data/biomes.json, data/props.json). The planning half is pure (plan.js —
// node, servers, tests); the drawing half needs three.js (build.js).
//
//   import { biomeList, getBiome, planBiome, buildBiome, makeProp, pickBiome, planRegion } from '<playground>/biomekit/js/kit.js';
//   const plan = planBiome('temperate_deciduous', { size: 140, seed: 4, groundAt });   // plain data
//   const group = await buildBiome(plan, { quality: 'medium', wind, groundAt });        // THREE.Group
//   scene.add(group);
//
//   biomeList() / getBiome(id) / propKinds() / fromAlias(source, name)    the catalogue
//   planBiome(id, { size, seed, groundAt, avoid, density, center, season }) → { trees, shrubs, deadwood, piles, rocks, props, colliders, … }
//   pickBiome({ temperature, moisture, elevation, fantasy, magic, aura, coast, river, volcanic }) → id   (rankBiomes: every score)
//   planRegion({ biomeAt, bounds, seed, groundAt, avoid, density, blend })   many biomes, soft borders, roads/towns kept clear
//   groundBlend(biomeAt, x, z, blend)                                        the ground's colour + surface mix at a spot
//   buildBiome(plan, { quality, wind, groundAt, ground, biomeAt })           → THREE.Group (userData.stats, dispose())
//   makeProp(kind, { look, size, quality, tone }) / buildProps(items, …)    props alone
//   makeGround({ size, center, groundAt, biome | biomeAt })                 the painted ground alone
//   makeGrass({ size, center, groundAt, biome | biomeAt, avoid, quality })  a dense grass field (highdef-3d's), round the camera:
//                                                                           grass.update(cameraTarget); tickGrass(wind, seconds) every frame
//   QUALITY_LOD = { high: 0, medium: 1, low: 2 }
//   weather (README "Weather"): forecast / createWeatherState / sceneTargets (js/weather.js, pure — a server imports it
//   directly), createSceneWeather (js/weather-scene.js: ONE conditions object drives trees, ground, grass, rocks, light,
//   fog, rain and snow), setBiomeWeather (just the ground / rocks / grass)
export { biomeList, getBiome, propKinds, fromAlias, grassOf, grassAt, planBiome, pickBiome, rankBiomes, planRegion, groundBlend, ditherBiome, seat, propFootprint, trunkOf, trunkHit, SURFACES, LOOKS, rockSetOf, rockFor, rockLook, stoneOf, stoneable, stoneList, rockSets } from './plan.js';
export { riverStyles, riverStyleOf, riverStyle, riverWater, planRiverBank, carveRiver } from './rivers.js';
export { buildRiverPreview } from './river-draw.js';
export { WATER_SCENES, planWaterScene, WATER_LOOK_FOR_STYLE, SEA_SHORE, DIRT_TRACK } from './water-scenes.js';
export { buildWaterScene } from './water-draw.js';
export { buildBiome, buildProps, makeProp, makeGround, makeGrass, makeCover, tickGrass, GRASS_QUALITY, kitMaterials, stoneMaterial, loadKitTextures, paintedTexture, paintedInfo, QUALITY_LOD, BK_WEATHER, setBiomeWeather } from './build.js';
export { createGroundCover, siteFromGround, coverRows, coverAtlas, GC_GROUND_GLSL, GC_NOISE_GLSL } from './groundcover.js';
export { GC, coverOf, coverTiers, coverColor, speciesTable, coverageProfile, ringCheck, oldGrassProfile, SPECIES as COVER_SPECIES } from './groundcover-plan.js';
export { KINDS as WEATHER_KINDS, weatherKinds, conditionsOf, blendConditions, createWeatherState, sceneTargets, climateOf, seasonOfDay, normalTempC, forecast, forecastFor, outlook, weatherAt, farmDay, runFarm } from './weather.js';
export { createSceneWeather } from './weather-scene.js';
export { propGeometry, measureModel } from './props/index.js';
export { POOL_Y } from './props/nodes.js';
