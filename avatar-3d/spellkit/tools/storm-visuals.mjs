// (K10: writes the kit's data/visuals.json and Oathwild's mapping.) Spell Kit round 2026-12-04 (owner: "I want some spells like blizzard to create a cloud above that rains down instead
// of a ground effect, and a similar meteor storm ability for another class in Oathwild"): writes the two SKY STORM
// visuals into prototypes/oathwild/data/spell-visuals.json and points Oathwild's Blizzard and Meteor Storm at them.
//   blizzard_storm — a dark swirling snow cloud ~5.8 m up, snow and ice shards falling out of it all over the circle,
//                    frost chips and puffs where they land, a faint frost rim on the ground (the fair edge, not a decal show)
//   meteor_storm   — a burning rift torn in a smoke cloud ~7.5 m up (a ring of fire, a hot core, sparks raining), burning
//                    stones falling at a slant with flame + smoke trails, each landing in a blast, a scorch, rock chips
//                    and a small shake; each stone's spot gets a short mark first (drop.marked / the server's drops)
// Heights: Oathwild's over-the-shoulder camera (62° view, 0.18 rad pitch) shows ~6-7.5 m over a spot 10-20 m ahead in
// the upper part of the frame; 9 m was at its edge. Both use the new `cloud` layer (js/spellkit.js Cloud). Safe to run more than once (edits the parsed file, writes the
// kit's one-layer-per-line format).   node avatar-3d/spellkit/tools/storm-visuals.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { pretty } from './_pretty.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const FILE = join(HERE, '..', 'data', 'visuals.json');   // the kit's own visuals (K10, 2026-12-04; was Oathwild's data/spell-visuals.json)
const data = JSON.parse(readFileSync(FILE, 'utf8'));
const V = data.visuals;
const clone = x => structuredClone(x);

const FROST_SMOKE = ['#e8f4ff', '#b0d0ee', '#7090b0'];
const SOOT = ['#3a2a22', '#2a201c', '#1a1412'];

const blizzard_storm = {
  label: 'Blizzard', kind: 'area', school: 'ice', windupTime: 0.6,
  aim: { shape: 'circle', kind: 'hostile' },
  windup: clone(V.blizzard.windup),
  release: clone(V.blizzard.release),
  // the moment it starts: a cold gust out of the middle and the light dropping — no flat burst on the ground
  impact: [
    { type: 'decal', tex: 'ring_shock', rad: 1.05, grow: [0.15, 1, 0.6], life: 0.8, fadeIn: 0, fadeOut: 0.5, opacity: 0.45, color: 'white', edge: 'mid', layer: 3 },
    { type: 'emitter', blend: 'normal', texs: ['smoke_1', 'smoke_2'], burst: 14, shape: 'ring', rad: 0.25, onGround: true, offset: [0, 0.4, 0], dir: 'out', speed: [3, 5], drag: 1.6, life: [0.9, 1.4], size: [1.2, 2], alpha: [0, 0.35, 0], color: FROST_SMOKE, edge: '#405070' },
    { type: 'light', intensity: 10, range: 14, life: 0.6, y: 5 },
    { type: 'shake', strength: 0.12 },
  ],
  storm: {
    radius: 7, seconds: 4,
    layers: [
      { type: 'cloud', y: 5.8, thick: 1.6, rad: 1.1, puffs: 56, size: [3.4, 5.6], swirl: 0.45, form: 0.7, color: ['#5a6472', '#353c48', '#171b22'], edge: '#06080c', alpha: 0.92, wisps: 16, glow: { color: ['mid', 'deep', 'deep'], alpha: 0.07, count: 8, size: [3, 4.5] } },
      { type: 'emitter', tex: 'mote_star', rate: 150, max: 380, shape: 'disc', rad: 1, offset: [0, 5, 0], dir: 'down', speed: [2, 3.4], spread: 0.25, swirl: 0.6, life: [1.4, 2], size: [0.07, 0.12], color: ['white', 'hot', 'mid'], delay: 0.25 },
      { type: 'emitter', tex: 'shard_ice', rate: 70, max: 120, shape: 'disc', rad: 0.95, offset: [0, 5.1, 0], dir: 'down', speed: [9, 12], spread: 0.08, stretch: 0.05, life: [0.45, 0.6], size: [0.16, 0.26], color: ['white', 'hot', 'mid'], delay: 0.3 },
      { type: 'decal', tex: 'ring_shock', rad: 1.02, spin: 0.1, fadeIn: 0.4, fadeOut: 1, opacity: 0.28, color: 'white', edge: 'mid', layer: 3 },
      { type: 'decal', tex: 'frost_patch', rad: 1, grow: [0.3, 1, 3], fadeIn: 1.2, fadeOut: 1.5, opacity: 0.3, color: 'hot', edge: 'deep', layer: 1 },
      { type: 'emitter', blend: 'normal', texs: ['smoke_2', 'smoke_4'], rate: 10, max: 30, shape: 'disc', rad: 0.95, onGround: true, offset: [0, 0.45, 0], dir: 'random', speed: [0.3, 0.8], swirl: 0.5, life: [1.6, 2.4], size: [1.6, 2.6], alpha: [0, 0.25, 0], color: FROST_SMOKE, edge: '#405070' },
      { type: 'light', intensity: 6, range: 12, y: 4, flicker: 0.1 },
    ],
    drop: {
      every: 0.09, everyLow: 0.12, height: 5.2, fall: 0.42, slant: [0.8, 0.4], scale: [0.8, 1.2],
      layers: clone(V.hailstorm.storm.drop.layers),
      impact: clone(V.hailstorm.storm.drop.impact),
    },
    end: [
      { type: 'emitter', tex: 'mote_star', burst: 40, shape: 'disc', rad: 0.8, offset: [0, 4.6, 0], dir: 'down', speed: [1, 2], life: [1, 1.6], size: [0.07, 0.11], color: ['white', 'hot', 'mid'] },
    ],
  },
};

const meteorDrop = clone(V.meteor_shower.storm.drop);
const meteor_storm = {
  label: 'Meteor Storm', kind: 'area', school: 'fire', windupTime: 0.8,
  aim: { shape: 'circle', kind: 'hostile' },
  windup: clone(V.meteor_shower.windup),
  release: clone(V.meteor_shower.release),
  // the rift tears open: a flash high up and a glow on the ground under it
  impact: [
    { type: 'emitter', tex: 'burst_star', burst: 1, offset: [0, 6.8, 0], life: [0.35, 0.35], size: [5, 5], rot: 0, alpha: [1, 0.7, 0], color: ['white', 'hot', 'mid'] },
    { type: 'decal', tex: 'ring_shock', rad: 1.05, grow: [0.2, 1, 0.5], life: 0.7, fadeIn: 0, fadeOut: 0.4, opacity: 0.5, color: 'hot', edge: 'deep', layer: 3 },
    { type: 'light', intensity: 16, range: 18, life: 0.6, y: 6.5 },
    { type: 'shake', strength: 0.12 },
  ],
  storm: {
    radius: 7, seconds: 4.5,
    layers: [
      { type: 'cloud', y: 7.5, thick: 1.8, rad: 1, puffs: 50, size: [3.6, 5.8], swirl: 0.3, form: 0.6, color: ['#4a3a36', '#2a201e', '#110b0a'], edge: '#050302', alpha: 0.93, wisps: 10, glow: { color: ['mid', 'deep', 'deep'], alpha: 0.12, count: 10, rad: 0.7, size: [3, 4.5] }, rift: { rad: 0.35, count: 44, size: [0.9, 1.5], sparks: 26, core: ['hot', 'mid', 'deep'], coreSize: [2.2, 3], coreAlpha: 0.35 } },
      { type: 'emitter', tex: 'spark_streak', rate: 30, max: 50, shape: 'disc', rad: 0.8, offset: [0, 6.6, 0], dir: 'down', speed: [1.5, 3], spread: 0.4, life: [1.8, 2.6], size: [0.04, 0.07], stretch: 0.05, color: ['white', 'hot', 'mid'], delay: 0.3 },
      { type: 'decal', tex: 'rune_{school}', rad: 1, spin: 0.08, fadeIn: 0.4, fadeOut: 1, opacity: 0.22, color: 'hot', edge: 'deep', layer: 2 },
      { type: 'decal', tex: 'ring_shock', rad: 1.02, spin: -0.1, fadeIn: 0.4, fadeOut: 1, opacity: 0.25, color: 'hot', edge: 'deep', layer: 3 },
      { type: 'light', intensity: 9, range: 18, y: 6.5, flicker: 0.35 },
    ],
    drop: {
      every: 0.3, everyLow: 0.4, height: 7.5, fall: 0.55, warn: 0.7, mark: 3, marked: true, slant: [1.6, 1], scale: [0.9, 1.3],
      layers: [
        ...meteorDrop.layers,
        { type: 'ribbon', at: 'missile', width: 0.9, seconds: 0.35, color: 'hot', edge: 'deep', tex: 'band_flame', texMix: 0.6 },
      ],
      impact: [
        ...meteorDrop.impact,
        { type: 'emitter', blend: 'normal', tex: 'shard_ice', burst: 9, dir: 'outUp', speed: [3, 6], gravity: 12, life: [0.5, 0.9], size: [0.16, 0.3], spin: [3, 8], color: ['#5a4234', '#3a2a22', '#1a1412'], edge: '#100806' },
        { type: 'emitter', blend: 'normal', texs: ['dust_1', 'smoke_3'], burst: 6, shape: 'ring', radius: 0.4, onGround: true, dir: 'out', speed: [1.5, 3], drag: 1.6, life: [0.9, 1.4], size: [1, 1.6], alpha: [0, 0.45, 0], color: ['#6a5a48', '#4a3a2a', '#2a2018'], edge: '#140c08' },
      ],
    },
    end: [
      { type: 'emitter', blend: 'normal', texs: ['smoke_1', 'smoke_3'], burst: 10, shape: 'disc', rad: 0.6, offset: [0, 7.2, 0], dir: 'random', speed: [0.4, 1], life: [1.4, 2], size: [3, 4.5], alpha: [0, 0.5, 0], color: SOOT, edge: '#120c0a' },
    ],
  },
};

V.blizzard_storm = blizzard_storm;
V.meteor_storm = meteor_storm;

// K10 (2026-12-04): the older sky visuals rain out of a real cloud too — their thin smoke layer was invisible from
// Oathwild's game camera (Thunderstorm, Lightning Storm, Great Storm, Fire Storm, Ice Storm use them now). Their pieces
// start at the cloud's belly. Safe to run again (the cloud replaces any earlier one).
const withCloud = (id, cloud, height) => {
  const S = V[id].storm;
  S.layers = S.layers.filter(L => L.type !== 'cloud' && !(L.blend === 'normal' && L.offset?.[1] >= 5));   // the old high smoke goes
  S.layers.unshift(cloud);
  if (S.drop) S.drop.height = height;
};
withCloud('thunderstorm', { type: 'cloud', y: 6.2, thick: 1.6, rad: 1.05, puffs: 50, size: [3.4, 5.6], swirl: 0.35, form: 0.6, color: ['#4a5262', '#2c313c', '#14171e'], edge: '#05060a', alpha: 0.92, wisps: 12, glow: { color: ['white', 'hot', 'mid'], alpha: 0.08, count: 8, size: [3, 4.5] } }, 6.4);
withCloud('hailstorm', { type: 'cloud', y: 5.8, thick: 1.5, rad: 1.05, puffs: 46, size: [3.2, 5.2], swirl: 0.4, form: 0.7, color: ['#6a7684', '#434c5a', '#20262f'], edge: '#0a0e14', alpha: 0.88, wisps: 12, glow: { color: ['mid', 'deep', 'deep'], alpha: 0.06, count: 6, size: [3, 4] } }, 5.4);
withCloud('meteor_shower', { type: 'cloud', y: 7.2, thick: 1.7, rad: 1, puffs: 44, size: [3.4, 5.4], swirl: 0.3, form: 0.6, color: ['#4a3a36', '#2a201e', '#110b0a'], edge: '#050302', alpha: 0.9, wisps: 8, glow: { color: ['mid', 'deep', 'deep'], alpha: 0.12, count: 8, rad: 0.7, size: [3, 4.5] }, rift: { rad: 0.3, count: 30, size: [0.8, 1.3], sparks: 16, core: ['hot', 'mid', 'deep'], coreSize: [1.8, 2.4], coreAlpha: 0.3 } }, 7.4);

writeFileSync(FILE, pretty(data) + '\n');
console.log('wrote blizzard_storm + meteor_storm; Oathwild blizzard -> blizzard_storm, meteor_storm -> meteor_storm');
export { blizzard_storm, meteor_storm };
