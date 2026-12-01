// Spell Kit round 2026-11-30 (owner: "We are missing a section for area effect spells … and particle emitters …"):
// writes the AREA visuals (kind 'area', a `storm` block → kit.area) and the EMITTER visuals (kind 'emitter', an `emit`
// block → kit.emitter) plus their child bolts into prototypes/oathwild/data/spell-visuals.json, and applies the
// fixes from the same feedback (breath cone only in front, chain lightning without the spheres along the line,
// whirlwind as a spin round the caster, arcane missiles each on its own curve). Safe to run more than once: it
// edits the parsed file and writes it back in the kit's one-layer-per-line format.
//   node avatar-3d/spellkit/tools/area-emitter-visuals.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const FILE = join(HERE, '..', '..', '..', 'prototypes', 'oathwild', 'data', 'spell-visuals.json');
const data = JSON.parse(readFileSync(FILE, 'utf8'));
const V = data.visuals;
const clone = x => structuredClone(x);
/** a school's wind-up and release, borrowed from the bolt of that school (hands light up the same way) */
const handsOf = id => ({ windup: clone(V[id].windup), release: clone(V[id].release) });
const notAtCaster = list => (list || []).filter(L => L.at !== 'caster');

// ------------------------------------------------------------------------------------------------ fixes
// 3. breath / spray cone: nothing drawn round the caster (it showed BEHIND him) — the cone and its ground marks only in front
{
  const b = V.breath_cone;
  b.windup = notAtCaster(b.windup);
  b.release = notAtCaster(b.release);
  b.impact = b.impact.filter(L => !(L.type === 'decal'));
  b.impact.push(
    { type: 'decal', tex: 'ring_shock', rad: 1.05, cone: 1.3, grow: [0.1, 1, 0.45], life: 0.6, fadeIn: 0, fadeOut: 0.35, color: 'white', edge: 'accent', layer: 3 },
    { type: 'decal', tex: 'scorch', blend: 'normal', rad: 1, cone: 1.25, life: 8, fadeIn: 0.1, fadeOut: 3, opacity: 0.85, color: '#100806', edge: '#2a1a10', layer: 1 },
    { type: 'decal', tex: 'scorch', rad: 1, cone: 1.2, life: 2.4, fadeOut: 1.8, opacity: 0.9, color: 'hot', edge: 'deep', layer: 2 },
  );
  b.area = [
    { type: 'decal', tex: 'ring_shock', rad: 1.05, cone: 1.3, grow: [0.1, 1, 0.45], life: 0.6, fadeIn: 0, fadeOut: 0.35, color: 'white', edge: 'accent', layer: 3 },
    { type: 'decal', tex: 'scorch', blend: 'normal', rad: 1, cone: 1.25, life: 8, fadeIn: 0.1, fadeOut: 3, opacity: 0.85, color: '#100806', edge: '#2a1a10', layer: 1 },
    { type: 'decal', tex: 'scorch', rad: 1, cone: 1.2, life: 2.4, fadeOut: 1.8, opacity: 0.9, color: 'hot', edge: 'deep', layer: 2 },
    { type: 'emitter', texs: ['flame_1', 'flame_2', 'flame_3', 'flame_5'], rate: 120, duration: 0.7, max: 110, shape: 'cone', cone: 1.1, rad: 0.95, onGround: true, dir: 'up', speed: [0.6, 1.6], life: [0.5, 0.9], size: [0.5, 0.9], sizeCurve: [0.6, 1, 0.3], spin: [1, 3], color: ['hot', 'mid', 'deep'] },
    { type: 'emitter', blend: 'normal', texs: ['smoke_1', 'smoke_3'], rate: 20, duration: 0.8, max: 30, shape: 'cone', cone: 1.1, rad: 0.9, onGround: true, offset: [0, 0.6, 0], dir: 'up', speed: [0.6, 1.2], life: [1.2, 1.8], size: [1, 1.6], alpha: [0, 0.4, 0], color: ['#3a2a22', '#2a201c', '#1a1412'], edge: '#120c0a' },
    { type: 'shake', strength: 0.3 },
  ];
}
// 5. chain lightning: the arcs, the flash at the hand and a hit on each target — no spheres or rings along the line
{
  const c = V.chain_lightning;
  c.point = [];                // spread() along the line draws nothing
  c.area = [];
  c.release = notAtCaster(c.release);
}
// 6. whirlwind: a spin round the caster at waist height, dust pulled IN, few pieces, all inside the radius
{
  const w = V.whirlwind;
  w.spin = { turns: 1.75, seconds: 0.6, height: 1.0, reach: 0.5, tail: 4.4, inner: 0.3 };   // Oathwild repeats a spin every 0.3 s: short enough to chain
  w.sweep = [
    { type: 'sweep', color: 'white', edge: 'mid', opacity: 0.95, tex: 'band_mist', inner: 0.3 },
    { type: 'sweep', color: 'hot', edge: 'accent', opacity: 0.9, tex: 'band_light', inner: 0.62, phase: 3.1416, y: 0.18 },
    { type: 'sweep', color: 'white', edge: 'accent', opacity: 1, tex: 'band_light', inner: 0.86, lean: 0.12 },
  ];
  w.impact = [
    { type: 'shell', shape: 'cylinder', tex: 'band_mist', rad: 0.42, height: 1.5, y: 0.1, spin: 14, life: 0.85, fadeIn: 0.05, fadeOut: 0.35, opacity: 0.3, fade: 0.9, scroll: [2, 0], repeat: [3, 1], color: 'white', edge: 'mid' },
    { type: 'shell', shape: 'funnel', tex: 'band_light', rad: 0.3, height: 1.8, y: 0, spin: -11, life: 0.8, fadeIn: 0.05, fadeOut: 0.35, opacity: 0.25, fade: 1.1, scroll: [1.4, 0], repeat: [4, 1], color: 'hot', edge: 'accent' },
    { type: 'emitter', blend: 'normal', texs: ['dust_1', 'smoke_1'], rate: 46, duration: 0.7, max: 36, shape: 'ring', rad: 0.95, onGround: true, offset: [0, 0.25, 0], converge: true, swirl: 3.5, life: [0.6, 0.9], size: [0.6, 1.1], sizeCurve: [1.2, 1, 0.5], alpha: [0, 0.5, 0], color: ['#8a7a60', '#6a5a48', '#4a4030'], edge: '#2a2418' },
    { type: 'emitter', tex: 'leaf', rate: 30, duration: 0.7, max: 20, shape: 'ring', rad: 0.85, onGround: true, offset: [0, 0.4, 0], converge: true, swirl: 5, life: [0.5, 0.8], size: [0.1, 0.16], spin: [4, 9], color: ['#c8b080', '#8a7a50', '#5a4a30'] },
    { type: 'emitter', tex: 'spark_streak', rate: 40, duration: 0.6, max: 24, shape: 'ring', rad: 0.42, offset: [0, 1, 0], dir: 'in', speed: [0.5, 1.2], swirl: 9, drag: 1, life: [0.2, 0.35], size: [0.06, 0.1], stretch: 0.12, color: ['white', 'accent', 'hot'] },
    { type: 'decal', at: 'ground', tex: 'ring_shock', rad: 0.95, grow: [1, 0.25, 0.7], life: 0.75, fadeIn: 0.05, fadeOut: 0.3, opacity: 0.7, color: 'white', edge: 'accent', spin: -6 },
    { type: 'decal', tex: 'crack_ground', blend: 'normal', rad: 0.3, life: 4, fadeIn: 0.05, fadeOut: 2, opacity: 0.6, color: '#1a140e', edge: '#3a3024', layer: 1 },
    { type: 'light', intensity: 10, range: 6, life: 0.7, y: 1, color: 'accent' },
    { type: 'shake', strength: 0.22 },
  ];
  w.point = [];                // no bursts round the rim flying outward
  w.area = [
    { type: 'decal', at: 'ground', tex: 'ring_shock', rad: 0.6, grow: [1, 0.2, 0.6], life: 0.6, fadeIn: 0, fadeOut: 0.25, opacity: 0.5, color: 'hot', edge: 'accent', spin: 5 },
  ];
}
// 8. the missile volley: each missile on its own curve, converging on the target
{
  const m = V.arcane_missile;
  m.travel.count = 5; m.travel.every = 0.13; m.travel.arc = 0.08;
  m.travel.bend = { side: [0.12, 0.3], up: [-0.04, 0.26], speed: [0.86, 1.12] };
}

// ------------------------------------------------------------------------------------------------ area spells
const AREA = {};
const frostHands = handsOf('frost_bolt'), fireHands = handsOf('fire_bolt'), arcHands = handsOf('arcane_missile');
const shockHands = handsOf('chain_lightning'), natHands = handsOf(V.poison_cloud?.windup ? 'poison_cloud' : 'nature_bolt');
const holyHands = handsOf('ring_of_dawn'), earthHands = handsOf('earthquake');
const SMOKE_DARK = ['#3a2a22', '#2a201c', '#1a1412'];

AREA.hailstorm = {
  label: 'Hailstorm', kind: 'area', school: 'frost', windupTime: 0.7, aim: { shape: 'circle', kind: 'valid' }, ...frostHands,
  impact: [
    { type: 'decal', tex: 'ring_shock', rad: 1.1, grow: [0.2, 1, 0.4], life: 0.7, fadeIn: 0, fadeOut: 0.4, color: 'white', edge: 'accent', layer: 3 },
    { type: 'emitter', blend: 'normal', texs: ['smoke_1', 'smoke_2'], burst: 16, shape: 'ring', rad: 0.3, onGround: true, offset: [0, 0.4, 0], dir: 'out', speed: [2, 4], drag: 1.5, life: [1, 1.6], size: [1.2, 2], alpha: [0, 0.4, 0], color: ['#e8f4ff', '#a8c8e8', '#7090b0'], edge: '#405070' },
    { type: 'light', intensity: 14, range: 12, life: 0.6, y: 3 },
    { type: 'shake', strength: 0.2 },
  ],
  storm: {
    radius: 5, seconds: 6,
    layers: [
      { type: 'decal', tex: 'frost_patch', rad: 1.05, fadeIn: 1.2, fadeOut: 1.5, opacity: 0.45, color: 'hot', edge: 'deep', layer: 1 },
      { type: 'decal', tex: 'rune_{school}', rad: 1, spin: 0.12, fadeIn: 0.4, fadeOut: 1, opacity: 0.4, color: 'hot', edge: 'deep', layer: 2 },
      { type: 'decal', tex: 'ring_shock', rad: 1.04, spin: 0.08, pulse: [0.3, 0.5], fadeIn: 0.3, fadeOut: 1, opacity: 0.35, color: 'white', edge: 'accent', layer: 3 },
      { type: 'emitter', blend: 'normal', texs: ['smoke_1', 'smoke_2', 'smoke_4'], rate: 14, max: 40, shape: 'disc', rad: 1, onGround: true, offset: [0, 0.45, 0], dir: 'up', speed: [0.1, 0.3], swirl: 0.15, life: [2, 3], size: [2, 3.2], alpha: [0, 0.32, 0], color: ['#e8f4ff', '#b0d0ee', '#7090b0'], edge: '#405070' },
      { type: 'emitter', tex: 'mote_star', rate: 60, max: 150, shape: 'disc', rad: 1, offset: [0, 6, 0], dir: 'down', speed: [2, 3.2], spread: 0.25, life: [1.6, 2.3], size: [0.06, 0.1], color: ['white', 'hot', 'mid'] },
      { type: 'light', intensity: 5, range: 11, y: 3, flicker: 0.1 },
    ],
    drop: {
      every: 0.055, everyLow: 0.08, height: 12, fall: 0.55, slant: [1.2, 0.6], scale: [0.7, 1.25],
      layers: [
        { type: 'emitter', at: 'missile', follow: true, tex: 'shard_ice', burst: 1, max: 1, life: [0.55, 0.55], size: [0.5, 0.5], color: ['white', 'hot', 'mid'] },
        { type: 'emitter', at: 'missile', follow: true, tex: 'dot_soft', burst: 1, max: 1, life: [0.55, 0.55], size: [0.55, 0.55], alpha: [0.5, 0.5, 0.3], color: ['hot', 'mid', 'deep'] },
        { type: 'emitter', at: 'missile', tex: 'spark_streak', rate: 90, max: 20, dir: 'forward', speed: [9, 12], spread: 0.05, life: [0.08, 0.14], size: [0.06, 0.1], stretch: 0.06, color: ['white', 'hot', 'mid'] },
      ],
      impact: [
        { type: 'decal', tex: 'ring_shock', size: 1.1, grow: [0.2, 1, 0.2], life: 0.35, fadeIn: 0, fadeOut: 0.2, opacity: 0.8, color: 'white', edge: 'mid', layer: 4 },
        { type: 'emitter', tex: 'shard_ice', burst: 5, dir: 'outUp', speed: [1.5, 3.5], gravity: 9, life: [0.35, 0.6], size: [0.06, 0.12], spin: [3, 8], color: ['white', 'hot', 'mid'] },
        { type: 'emitter', blend: 'normal', tex: 'smoke_2', burst: 2, dir: 'up', speed: [0.2, 0.5], life: [0.5, 0.8], size: [0.5, 0.8], alpha: [0, 0.4, 0], color: ['#e8f4ff', '#b0d0ee', '#7090b0'], edge: '#405070' },
        { type: 'emitter', tex: 'mote_star', burst: 4, dir: 'outUp', speed: [1, 2], life: [0.25, 0.4], size: [0.07, 0.1], color: ['white', 'accent', 'mid'] },
      ],
    },
  },
};

AREA.fire_pillar = {
  label: 'Fire Pillar', kind: 'area', school: 'fire', windupTime: 0.6, aim: { shape: 'circle', kind: 'hostile' }, ...fireHands,
  impact: [
    { type: 'shell', shape: 'cylinder', tex: 'band_light', rad: 0.2, height: 10, life: 0.9, fadeIn: 0.03, fadeOut: 0.5, opacity: 1, fade: 0.6, scroll: [0, 2.2], repeat: [3, 1], color: 'white', edge: 'hot' },
    { type: 'shell', shape: 'cylinder', tex: 'band_flame', rad: 0.42, height: 8, life: 1.3, fadeIn: 0.04, fadeOut: 0.7, opacity: 0.9, fade: 0.8, scroll: [0.2, 1.6], repeat: [4, 1], color: 'hot', edge: 'deep' },
    { type: 'emitter', tex: 'fx_flame', rate: 220, duration: 0.5, max: 200, shape: 'disc', rad: 0.3, offset: [0, 9, 0], dir: 'down', speed: [16, 22], spread: 0.08, life: [0.4, 0.6], size: [0.9, 1.5], sizeCurve: [0.6, 1.2, 1.6], color: ['hot', 'mid', 'deep'] },
    { type: 'flipbook', at: 'ground', tex: 'fx_burst', size: 4.6, life: 0.5, delay: 0.12, color: ['white', 'hot', 'mid'], edge: 'deep' },
    { type: 'emitter', at: 'ground', delay: 0.12, texs: ['flame_1', 'flame_2', 'flame_3', 'flame_5'], burst: 40, shape: 'ring', rad: 0.3, onGround: true, offset: [0, 0.3, 0], dir: 'out', speed: [4, 7], drag: 2, life: [0.5, 0.8], size: [0.6, 1.1], sizeCurve: [0.6, 1, 0.3], spin: [1, 3], color: ['hot', 'mid', 'deep'] },
    { type: 'decal', at: 'ground', delay: 0.12, tex: 'ring_shock', rad: 1.3, grow: [0.1, 1, 0.35], life: 0.6, fadeIn: 0, fadeOut: 0.35, color: 'white', edge: 'accent', layer: 3 },
    { type: 'decal', at: 'ground', delay: 0.12, tex: 'scorch', blend: 'normal', rad: 1.05, life: 8, fadeIn: 0.1, fadeOut: 3, opacity: 0.9, color: '#100806', edge: '#2a1a10', layer: 1 },
    { type: 'emitter', at: 'ground', delay: 0.12, tex: 'spark_streak', burst: 50, offset: [0, 0.4, 0], dir: 'outUp', speed: [6, 12], spread: 0.5, gravity: 10, drag: 0.4, life: [0.5, 1], size: [0.08, 0.14], stretch: 0.06, color: ['white', 'accent', 'hot'] },
    { type: 'emitter', at: 'ground', delay: 0.2, blend: 'normal', texs: ['smoke_1', 'smoke_2', 'smoke_3'], burst: 16, shape: 'ring', rad: 0.5, onGround: true, offset: [0, 0.6, 0], dir: 'outUp', speed: [1, 2.5], life: [1.2, 2], size: [1.2, 2], sizeCurve: [0.5, 1, 1.6], alpha: [0, 0.5, 0], color: SMOKE_DARK, edge: '#120c0a' },
    { type: 'light', intensity: 40, range: 14, life: 1, y: 2 },
    { type: 'shake', strength: 0.55, delay: 0.12 },
  ],
  storm: {
    radius: 2.6, seconds: 4, warn: { seconds: 0.9, kind: 'danger' },
    layers: [
      { type: 'decal', tex: 'scorch', rad: 0.95, pulse: [0.25, 1.2], fadeIn: 0.2, fadeOut: 1.2, opacity: 0.8, color: 'hot', edge: 'deep', layer: 2 },
      { type: 'decal', tex: 'rune_{school}', rad: 0.9, spin: 0.3, fadeIn: 0.3, fadeOut: 1, opacity: 0.5, color: 'hot', edge: 'deep', layer: 3 },
      { type: 'emitter', texs: ['flame_1', 'flame_2', 'flame_3', 'flame_4', 'flame_6'], rate: 70, max: 90, shape: 'disc', rad: 0.9, onGround: true, dir: 'up', speed: [0.6, 1.6], life: [0.5, 0.9], size: [0.5, 0.9], sizeCurve: [0.6, 1, 0.3], rot: 0, color: ['hot', 'mid', 'deep'] },
      { type: 'emitter', tex: 'fx_flame', rate: 12, max: 20, shape: 'disc', rad: 0.6, onGround: true, dir: 'up', speed: [0.5, 1], life: [0.6, 0.9], size: [1, 1.6], rot: 0, color: ['hot', 'mid', 'deep'] },
      { type: 'emitter', blend: 'normal', texs: ['smoke_1', 'smoke_3'], rate: 8, max: 24, shape: 'disc', rad: 0.8, offset: [0, 1, 0], dir: 'up', speed: [0.8, 1.4], life: [1.5, 2.2], size: [1.2, 2], alpha: [0, 0.4, 0], color: SMOKE_DARK, edge: '#120c0a' },
      { type: 'emitter', tex: 'spark_streak', rate: 30, max: 40, shape: 'disc', rad: 0.8, onGround: true, dir: 'up', speed: [1.5, 3], life: [0.6, 1], size: [0.05, 0.08], stretch: 0.08, color: ['white', 'accent', 'hot'] },
      { type: 'light', intensity: 9, range: 7, flicker: 0.35, y: 0.8 },
    ],
  },
};

AREA.meteor_shower = {
  label: 'Meteor Shower', kind: 'area', school: 'fire', windupTime: 0.8, aim: { shape: 'circle', kind: 'hostile' }, ...fireHands,
  impact: [
    { type: 'decal', tex: 'rune_{school}', rad: 1, grow: [0.3, 1, 0.4], spin: 0.3, life: 1.2, fadeOut: 0.6, opacity: 0.8, color: 'hot', edge: 'deep' },
    { type: 'decal', tex: 'ring_shock', rad: 1.1, grow: [0.1, 1, 0.4], life: 0.6, fadeIn: 0, fadeOut: 0.35, color: 'white', edge: 'accent', layer: 3 },
    { type: 'light', intensity: 10, range: 14, life: 0.8, y: 5 },
    { type: 'shake', strength: 0.15 },
  ],
  storm: {
    radius: 6, seconds: 4.5,
    layers: [
      { type: 'decal', tex: 'rune_{school}', rad: 1, spin: 0.1, fadeIn: 0.3, fadeOut: 1, opacity: 0.35, color: 'hot', edge: 'deep', layer: 2 },
      { type: 'emitter', tex: 'spark_streak', rate: 24, max: 50, shape: 'disc', rad: 1, offset: [0, 7, 0], dir: 'down', speed: [1, 2], spread: 0.4, life: [2, 3], size: [0.04, 0.07], stretch: 0.05, color: ['white', 'hot', 'mid'] },
      { type: 'light', intensity: 5, range: 16, y: 7, flicker: 0.15 },
    ],
    drop: {
      every: 0.32, everyLow: 0.45, height: 20, fall: 0.7, slant: [3, 2], scale: [0.8, 1.3],
      layers: [
        { type: 'mesh', kind: 'core', at: 'missile', size: 0.55, color: 'hot', edge: 'deep', spin: [3, 2, 0], align: false },
        { type: 'emitter', at: 'missile', follow: true, tex: 'dot_soft', rate: 30, max: 8, life: [0.12, 0.2], size: [1.4, 1.8], alpha: [0, 0.7, 0], color: ['hot', 'mid', 'deep'] },
        { type: 'emitter', at: 'missile', texs: ['flame_1', 'flame_2', 'flame_5'], rate: 90, max: 40, dir: 'back', speed: [1, 2], life: [0.25, 0.4], size: [0.5, 0.8], sizeCurve: [1, 0.8, 0.3], spin: [1, 3], color: ['hot', 'mid', 'deep'] },
        { type: 'emitter', at: 'missile', blend: 'normal', texs: ['smoke_1', 'smoke_3'], rate: 30, max: 24, life: [0.6, 1], size: [0.5, 0.9], sizeCurve: [0.6, 1, 1.4], alpha: [0, 0.5, 0], color: SMOKE_DARK, edge: '#120c0a' },
      ],
      impact: [
        { type: 'flipbook', tex: 'fx_burst', size: 2.6, life: 0.4, color: ['white', 'hot', 'mid'], edge: 'deep' },
        { type: 'emitter', tex: 'spark_streak', burst: 24, dir: 'outUp', speed: [4, 9], spread: 0.5, gravity: 10, drag: 0.4, life: [0.4, 0.8], size: [0.07, 0.12], stretch: 0.06, color: ['white', 'accent', 'hot'] },
        { type: 'emitter', texs: ['flame_1', 'flame_3'], burst: 10, shape: 'sphere', radius: 0.4, dir: 'outUp', speed: [1.5, 3.5], gravity: -1, drag: 1.5, life: [0.4, 0.7], size: [0.5, 0.9], sizeCurve: [0.6, 1, 0.3], color: ['hot', 'mid', 'deep'] },
        { type: 'emitter', blend: 'normal', texs: ['smoke_1', 'smoke_2'], burst: 6, dir: 'up', speed: [0.6, 1.4], life: [1, 1.6], size: [1, 1.6], alpha: [0, 0.5, 0], color: SMOKE_DARK, edge: '#120c0a' },
        { type: 'decal', tex: 'scorch', blend: 'normal', size: 2.2, life: 5, fadeIn: 0.05, fadeOut: 2, opacity: 0.85, color: '#100806', edge: '#2a1a10', layer: 1 },
        { type: 'decal', tex: 'ring_shock', size: 3, grow: [0.1, 1, 0.3], life: 0.45, fadeIn: 0, fadeOut: 0.25, color: 'white', edge: 'accent', layer: 3 },
        { type: 'light', intensity: 18, range: 7, life: 0.4, y: 0.8 },
        { type: 'shake', strength: 0.16 },
      ],
    },
  },
};

AREA.toxic_fog = {
  label: 'Toxic Fog', kind: 'area', school: 'poison', windupTime: 0.6, aim: { shape: 'circle', kind: 'hostile' }, ...natHands,
  impact: [
    { type: 'emitter', blend: 'normal', tex: 'cloud_poison', burst: 14, shape: 'ring', rad: 0.2, onGround: true, offset: [0, 0.5, 0], dir: 'out', speed: [2.5, 4.5], drag: 1.4, life: [1.2, 1.8], size: [1.6, 2.6], alpha: [0, 0.55, 0], color: ['#a8e050', '#6aa030', '#3a6018'], edge: '#1a3008' },
    { type: 'decal', tex: 'ring_shock', rad: 1.05, grow: [0.1, 1, 0.5], life: 0.7, fadeIn: 0, fadeOut: 0.4, color: 'hot', edge: 'accent', layer: 3 },
    { type: 'light', intensity: 10, range: 10, life: 0.6, y: 1 },
    { type: 'shake', strength: 0.12 },
  ],
  storm: {
    radius: 5, seconds: 7,
    layers: [
      { type: 'decal', tex: 'splat_poison', rad: 1.05, fadeIn: 0.8, fadeOut: 1.5, opacity: 0.7, color: 'mid', edge: 'deep', layer: 1 },
      { type: 'decal', tex: 'rune_{school}', rad: 0.9, spin: -0.1, fadeIn: 0.5, fadeOut: 1, opacity: 0.4, color: 'hot', edge: 'deep', layer: 2 },
      { type: 'emitter', blend: 'normal', tex: 'cloud_poison', rate: 18, max: 60, shape: 'disc', rad: 1, onGround: true, offset: [0, 0.6, 0], dir: 'random', speed: [0.1, 0.3], swirl: 0.25, life: [2.5, 3.5], size: [2.2, 3.4], alpha: [0, 0.5, 0], color: ['#a8e050', '#6aa030', '#3a6018'], edge: '#1a3008' },
      { type: 'emitter', tex: 'cloud_poison', rate: 6, max: 18, shape: 'disc', rad: 0.8, onGround: true, offset: [0, 0.4, 0], dir: 'random', speed: [0.1, 0.2], life: [2, 3], size: [1.8, 2.6], alpha: [0, 0.25, 0], color: ['hot', 'mid', 'deep'] },
      { type: 'emitter', tex: 'dot_soft', rate: 30, max: 60, shape: 'disc', rad: 0.95, onGround: true, dir: 'up', speed: [0.3, 0.8], life: [0.6, 1.2], size: [0.1, 0.2], alpha: [0, 0.9, 0], color: ['accent', 'hot', 'mid'] },
      { type: 'light', intensity: 4, range: 9, y: 1.2, flicker: 0.1 },
    ],
  },
};

AREA.sacred_circle = {
  label: 'Sacred Circle', kind: 'area', school: 'holy', windupTime: 0.6, aim: { shape: 'circle', kind: 'friendly' }, ...holyHands,
  impact: [
    { type: 'shell', shape: 'cylinder', tex: 'band_light', rad: 0.08, height: 9, life: 0.5, fadeIn: 0.02, fadeOut: 0.35, opacity: 1, fade: 0.5, scroll: [0, -2], repeat: [2, 1], color: 'white', edge: 'hot' },
    { type: 'decal', tex: 'ring_shock', rad: 1.1, grow: [0.1, 1, 0.45], life: 0.7, fadeIn: 0, fadeOut: 0.4, color: 'white', edge: 'accent', layer: 3 },
    { type: 'emitter', tex: 'mote_star', burst: 40, shape: 'ring', rad: 0.2, onGround: true, offset: [0, 0.2, 0], dir: 'out', speed: [3, 6], drag: 1.8, life: [0.6, 1], size: [0.1, 0.16], color: ['white', 'accent', 'hot'] },
    { type: 'light', intensity: 20, range: 12, life: 0.6, y: 2 },
    { type: 'shake', strength: 0.15 },
  ],
  storm: {
    radius: 4.5, seconds: 6,
    layers: [
      { type: 'decal', tex: 'glow_holy', rad: 1, fadeIn: 0.4, fadeOut: 1, opacity: 0.45, color: 'mid', edge: 'deep', layer: 1 },
      { type: 'decal', tex: 'rune_{school}', rad: 1, spin: 0.2, pulse: [0.2, 0.6], fadeIn: 0.3, fadeOut: 1, opacity: 0.85, color: 'hot', edge: 'deep', layer: 2 },
      { type: 'shell', shape: 'cylinder', tex: 'band_runes', rad: 1, height: 0.7, y: -0.1, fadeIn: 0.4, fadeOut: 0.8, opacity: 0.45, fade: 1.5, scroll: [0.12, 0], repeat: [10, 1], color: 'white', edge: 'mid' },
      { type: 'emitter', tex: 'mote_star', rate: 60, max: 120, shape: 'disc', rad: 1, onGround: true, dir: 'up', speed: [0.6, 1.4], life: [1, 1.8], size: [0.08, 0.14], color: ['white', 'hot', 'accent'] },
      { type: 'emitter', tex: 'dot_soft', rate: 8, max: 16, shape: 'disc', rad: 0.8, onGround: true, offset: [0, 0.3, 0], dir: 'up', speed: [0.2, 0.5], life: [1.4, 2], size: [1, 1.6], alpha: [0, 0.25, 0], color: ['hot', 'mid', 'mid'] },
      { type: 'light', intensity: 7, range: 9, y: 1.5 },
    ],
  },
};

AREA.thunderstorm = {
  label: 'Thunderstorm', kind: 'area', school: 'lightning', windupTime: 0.7, aim: { shape: 'circle', kind: 'hostile' }, ...shockHands,
  impact: [
    { type: 'decal', tex: 'rune_{school}', rad: 1, grow: [0.3, 1, 0.4], spin: 0.4, life: 1, fadeOut: 0.6, opacity: 0.7, color: 'hot', edge: 'deep' },
    { type: 'light', intensity: 12, range: 14, life: 0.4, y: 8, flicker: 0.6 },
    { type: 'shake', strength: 0.15 },
  ],
  storm: {
    radius: 5.5, seconds: 5,
    layers: [
      { type: 'decal', tex: 'rune_{school}', rad: 1, spin: 0.15, fadeIn: 0.3, fadeOut: 1, opacity: 0.35, color: 'hot', edge: 'deep', layer: 2 },
      { type: 'emitter', blend: 'normal', texs: ['smoke_1', 'smoke_2', 'smoke_4'], rate: 12, max: 40, shape: 'disc', rad: 1.1, offset: [0, 6.5, 0], dir: 'random', speed: [0.1, 0.3], swirl: 0.2, life: [2.5, 3.5], size: [3, 4.5], alpha: [0, 0.6, 0], color: ['#4a5060', '#30343e', '#1a1c24'], edge: '#0c0e14' },
      { type: 'emitter', tex: 'spark_streak', rate: 80, max: 60, shape: 'disc', rad: 1, offset: [0, 8, 0], dir: 'down', speed: [14, 18], spread: 0.04, life: [0.4, 0.55], size: [0.03, 0.05], stretch: 0.05, alpha: [0, 0.7, 0], color: ['white', 'mid', 'deep'] },
      { type: 'light', intensity: 6, range: 14, y: 8, flicker: 0.9 },
    ],
    drop: {
      every: 0.28, everyLow: 0.4, height: 13, beam: true, beamSeconds: 0.22, scale: [0.8, 1.2],
      layers: [
        { type: 'arc', width: 0.35, jitter: 0.5, every: 0.04, fork: 1, color: 'white', edge: 'mid' },
        { type: 'arc', width: 1.1, jitter: 0.2, every: 0.08, color: 'mid', edge: 'deep' },
      ],
      impact: [
        { type: 'flipbook', tex: 'fx_burst', size: 1.6, life: 0.3, color: ['white', 'hot', 'mid'], edge: 'deep' },
        { type: 'emitter', tex: 'bolt_fork', burst: 4, life: [0.08, 0.16], size: [0.9, 1.4], color: ['white', 'hot', 'mid'], alpha: [1, 1, 0] },
        { type: 'emitter', tex: 'spark_streak', burst: 30, dir: 'outUp', speed: [3, 7], drag: 2, gravity: 4, life: [0.3, 0.55], size: [0.06, 0.1], stretch: 0.1, color: ['white', 'hot', 'mid'] },
        { type: 'decal', tex: 'scorch', blend: 'normal', size: 1.5, life: 3, fadeOut: 1.2, opacity: 0.7, color: '#0a0a10', edge: '#202030', layer: 1 },
        { type: 'decal', tex: 'ring_shock', size: 2.4, grow: [0.1, 1, 0.25], life: 0.4, fadeIn: 0, fadeOut: 0.2, color: 'white', edge: 'accent', layer: 3 },
        { type: 'light', intensity: 26, range: 8, life: 0.2, y: 1 },
        { type: 'shake', strength: 0.15 },
      ],
    },
  },
};

AREA.ground_fissures = {
  label: 'Ground Fissures', kind: 'area', school: 'physical', windupTime: 0.6, aim: { shape: 'circle', kind: 'hostile' }, ...earthHands,
  impact: [
    { type: 'decal', tex: 'crack_ground', blend: 'normal', rad: 1.05, grow: [0.3, 1, 0.5], fadeIn: 0.05, life: 5, fadeOut: 2, opacity: 0.85, color: '#1a140e', edge: '#3a3024', layer: 1 },
    { type: 'emitter', blend: 'normal', texs: ['dust_1', 'smoke_1'], burst: 24, shape: 'ring', rad: 0.3, onGround: true, offset: [0, 0.3, 0], dir: 'out', speed: [3, 6], drag: 2, life: [1, 1.6], size: [1.2, 2], alpha: [0, 0.5, 0], color: ['#8a7a60', '#6a5a48', '#4a4030'], edge: '#2a2418' },
    { type: 'light', intensity: 10, range: 10, life: 0.6, y: 1, color: '#ff7a30' },
    { type: 'shake', strength: 0.55 },
  ],
  storm: {
    radius: 5, seconds: 4,
    layers: [
      { type: 'decal', tex: 'crack_ground', rad: 1, pulse: [0.35, 0.9], fadeIn: 0.3, fadeOut: 1.2, opacity: 0.55, color: '#ffb050', edge: '#a02a08', layer: 2 },
      { type: 'emitter', blend: 'normal', tex: 'dust_1', rate: 20, max: 40, shape: 'disc', rad: 1, onGround: true, offset: [0, 0.3, 0], dir: 'up', speed: [0.2, 0.6], life: [1.2, 1.8], size: [0.8, 1.4], alpha: [0, 0.4, 0], color: ['#8a7a60', '#6a5a48', '#4a4030'], edge: '#2a2418' },
      { type: 'light', intensity: 4, range: 9, y: 0.6, flicker: 0.3, color: '#ff7a30' },
    ],
    drop: {
      every: 0.16, everyLow: 0.24, height: 0.3, fall: 0.06, scale: [0.8, 1.3],
      layers: [{ type: 'emitter', at: 'missile', blend: 'normal', tex: 'dust_1', burst: 1, life: [0.3, 0.3], size: [0.6, 0.6], alpha: [0, 0.4, 0], color: ['#8a7a60', '#6a5a48', '#4a4030'], edge: '#2a2418' }],
      impact: [
        { type: 'decal', tex: 'crack_ground', blend: 'normal', size: 2.2, life: 2.5, fadeIn: 0.05, fadeOut: 1.2, opacity: 0.85, color: '#1a140e', edge: '#3a3024', layer: 2 },
        { type: 'decal', tex: 'crack_ground', size: 2, life: 1.2, fadeIn: 0.05, fadeOut: 0.8, opacity: 0.7, color: '#ffb050', edge: '#a02a08', layer: 3 },
        { type: 'emitter', blend: 'normal', tex: 'shard_ice', burst: 8, dir: 'outUp', speed: [3, 7], spread: 0.5, gravity: 14, drag: 0.3, spin: [3, 9], life: [0.6, 1], size: [0.14, 0.28], color: ['#7a6a58', '#5a4c3e', '#3a3028'], edge: '#201810', alpha: [1, 1, 0.8] },
        { type: 'emitter', blend: 'normal', texs: ['dust_1', 'smoke_1'], burst: 5, dir: 'up', speed: [0.8, 1.8], life: [0.8, 1.3], size: [0.9, 1.5], alpha: [0, 0.45, 0], color: ['#8a7a60', '#6a5a48', '#4a4030'], edge: '#2a2418' },
        { type: 'emitter', tex: 'spark_streak', burst: 6, dir: 'up', speed: [2, 4], life: [0.3, 0.5], size: [0.05, 0.08], stretch: 0.08, color: ['#ffe0a0', '#ff9a40', '#a03a10'] },
        { type: 'shake', strength: 0.08 },
      ],
    },
  },
};

// ------------------------------------------------------------------------------------------------ emitter spells
const plain = (label, school, kind, extra) => ({ label, kind, school, plain: true, child: true, ...extra });
const CHILD = {
  orb_shard: plain('Frost Orb shard', 'frost', 'missile', {
    travel: { speed: 13, layers: [
      { type: 'emitter', at: 'missile', follow: true, tex: 'shard_ice', burst: 1, max: 1, life: [0.42, 0.42], size: [0.38, 0.38], color: ['white', 'hot', 'mid'] },
      { type: 'emitter', at: 'missile', tex: 'spark_streak', rate: 60, max: 10, dir: 'back', speed: [1, 2], life: [0.08, 0.16], size: [0.05, 0.08], stretch: 0.1, color: ['white', 'hot', 'mid'] },
      { type: 'emitter', at: 'missile', follow: true, tex: 'dot_soft', rate: 20, max: 4, life: [0.1, 0.15], size: [0.55, 0.65], alpha: [0, 0.6, 0], color: ['hot', 'mid', 'deep'] },
    ] },
    impact: [
      { type: 'emitter', tex: 'shard_ice', burst: 4, dir: 'outUp', speed: [1, 2.5], gravity: 8, life: [0.3, 0.5], size: [0.05, 0.1], spin: [3, 8], color: ['white', 'hot', 'mid'] },
      { type: 'emitter', tex: 'mote_star', burst: 3, dir: 'random', speed: [0.5, 1.5], life: [0.2, 0.35], size: [0.06, 0.1], color: ['white', 'accent', 'mid'] },
    ],
  }),
  wheel_flame: plain('Fire Wheel flame', 'fire', 'missile', {
    travel: { speed: 10, layers: [
      { type: 'emitter', at: 'missile', follow: true, tex: 'fx_flame', burst: 1, max: 1, life: [0.42, 0.42], size: [0.6, 0.6], color: ['hot', 'mid', 'deep'] },
      { type: 'emitter', at: 'missile', texs: ['flame_1', 'flame_2', 'flame_5'], rate: 60, max: 14, dir: 'back', speed: [0.5, 1], life: [0.15, 0.3], size: [0.25, 0.4], sizeCurve: [1, 0.8, 0.3], color: ['hot', 'mid', 'deep'] },
    ] },
    impact: [
      { type: 'emitter', texs: ['flame_1', 'flame_3'], burst: 5, dir: 'outUp', speed: [1, 2.5], drag: 1.5, life: [0.3, 0.5], size: [0.35, 0.6], sizeCurve: [0.6, 1, 0.3], color: ['hot', 'mid', 'deep'] },
      { type: 'emitter', tex: 'spark_streak', burst: 6, dir: 'outUp', speed: [2, 4], gravity: 8, life: [0.3, 0.5], size: [0.05, 0.08], stretch: 0.08, color: ['white', 'accent', 'hot'] },
    ],
  }),
  totem_zap: plain('Storm Totem zap', 'lightning', 'beam', {
    beam: { seconds: 0.25, layers: [
      { type: 'arc', width: 0.28, jitter: 0.45, every: 0.04, fork: 1, color: 'white', edge: 'mid' },
      { type: 'arc', width: 0.9, jitter: 0.18, every: 0.08, color: 'mid', edge: 'deep' },
    ] },
    impact: [
      { type: 'emitter', tex: 'bolt_fork', burst: 2, life: [0.08, 0.14], size: [0.8, 1.1], color: ['white', 'hot', 'mid'], alpha: [1, 1, 0] },
      { type: 'emitter', tex: 'spark_streak', burst: 20, dir: 'random', speed: [2, 5], drag: 2, gravity: 3, life: [0.25, 0.45], size: [0.05, 0.09], stretch: 0.1, color: ['white', 'hot', 'mid'] },
      { type: 'emitter', tex: 'ring_shock', burst: 1, life: [0.25, 0.25], size: [0.9, 0.9], sizeCurve: [0.3, 1, 1.4], rot: 0, color: ['white', 'accent', 'mid'] },
      { type: 'light', intensity: 14, range: 5, life: 0.15, y: 0.4 },
    ],
  }),
  pulse_bolt: plain('Arcane Pulse bolt', 'arcane', 'missile', {
    travel: { speed: 9, layers: [
      { type: 'emitter', at: 'missile', follow: true, tex: 'mote_star', burst: 1, max: 1, life: [0.4, 0.4], size: [0.32, 0.32], color: ['white', 'hot', 'mid'] },
      { type: 'emitter', at: 'missile', follow: true, tex: 'dot_soft', rate: 20, max: 4, life: [0.1, 0.15], size: [0.4, 0.5], alpha: [0, 0.55, 0], color: ['hot', 'mid', 'deep'] },
      { type: 'emitter', at: 'missile', tex: 'spark_streak', rate: 40, max: 8, dir: 'back', speed: [0.5, 1.2], life: [0.1, 0.2], size: [0.05, 0.08], stretch: 0.1, color: ['white', 'accent', 'hot'] },
    ] },
    impact: [
      { type: 'emitter', tex: 'mote_star', burst: 5, dir: 'random', speed: [0.8, 2], drag: 2, life: [0.25, 0.45], size: [0.07, 0.11], color: ['white', 'hot', 'mid'] },
    ],
  }),
};

const EMIT = {};
EMIT.frost_orb = {
  label: 'Frost Orb', kind: 'emitter', school: 'frost', windupTime: 0.6, aim: { shape: 'line', kind: 'hostile', length: 9, width: 1.2 }, ...frostHands,
  emit: {
    carrier: { move: 'forward', speed: 3.2, seconds: 2.8, height: 1.3, layers: [
      { type: 'mesh', kind: 'core', at: 'missile', size: 0.7, color: 'hot', edge: 'mid', spin: [1, 2, 0], align: false, pulse: [0.08, 3] },
      { type: 'emitter', at: 'missile', follow: true, tex: 'rune_frost', rate: 2.5, max: 3, life: [1, 1.2], size: [1.5, 1.5], spin: [1.5, 2.5], alpha: [0, 0.5, 0], color: ['hot', 'mid', 'deep'] },
      { type: 'emitter', at: 'missile', follow: true, tex: 'dot_soft', rate: 30, max: 10, life: [0.15, 0.25], size: [1.4, 1.7], alpha: [0, 0.6, 0], color: ['hot', 'mid', 'deep'] },
      { type: 'emitter', at: 'missile', follow: true, tex: 'shard_ice', rate: 30, max: 24, shape: 'sphere', radius: 0.4, swirl: 6, dir: 'random', speed: [0.1, 0.3], life: [0.4, 0.7], size: [0.12, 0.2], spin: [2, 5], color: ['white', 'hot', 'mid'] },
      { type: 'emitter', at: 'missile', tex: 'mote_star', rate: 40, max: 40, dir: 'random', speed: [0.2, 0.5], life: [0.4, 0.7], size: [0.07, 0.12], color: ['white', 'accent', 'mid'] },
      { type: 'ribbon', at: 'missile', width: 0.5, seconds: 0.5, color: 'mid', edge: 'deep' },
      { type: 'light', at: 'missile', intensity: 6, range: 5, y: 0 },
    ] },
    child: 'orb_shard', pattern: 'spiral', count: 4, every: 0.08, everyLow: 0.12, spin: 0.38, range: 5.5, speed: 13, impacts: 0.35,
    end: { pattern: 'radial', count: 16, range: 6.5 },
  },
  impact: [
    { type: 'flipbook', tex: 'fx_burst', size: 2.2, life: 0.35, color: ['white', 'hot', 'mid'], edge: 'deep' },
    { type: 'emitter', tex: 'shard_ice', burst: 30, dir: 'random', speed: [3, 7], drag: 1.5, life: [0.4, 0.7], size: [0.1, 0.2], spin: [3, 8], color: ['white', 'hot', 'mid'] },
    { type: 'emitter', tex: 'ring_shock', burst: 1, life: [0.35, 0.35], size: [2, 2], sizeCurve: [0.3, 1, 1.4], rot: 0, color: ['white', 'accent', 'mid'] },
    { type: 'emitter', blend: 'normal', texs: ['smoke_1', 'smoke_2'], burst: 8, dir: 'random', speed: [0.6, 1.4], life: [0.8, 1.2], size: [1, 1.6], alpha: [0, 0.35, 0], color: ['#e8f4ff', '#b0d0ee', '#7090b0'], edge: '#405070' },
    { type: 'light', intensity: 18, range: 8, life: 0.4, y: 0 },
    { type: 'shake', strength: 0.2 },
  ],
};
EMIT.fire_wheel = {
  label: 'Fire Wheel', kind: 'emitter', school: 'fire', windupTime: 0.6, aim: { shape: 'line', kind: 'hostile', length: 10, width: 1.6 }, ...fireHands,
  emit: {
    carrier: { move: 'forward', speed: 4, seconds: 2.6, height: 1, layers: [
      { type: 'mesh', kind: 'ring', at: 'missile', size: 1.7, color: 'hot', edge: 'deep', spin: [0, 9, 0], align: false },
      { type: 'mesh', kind: 'ring', at: 'missile', size: 1.1, color: 'white', edge: 'hot', spin: [0, -12, 0], align: false },
      { type: 'emitter', at: 'missile', follow: true, texs: ['flame_1', 'flame_2', 'flame_3', 'flame_5'], rate: 120, max: 100, shape: 'ring', radius: 0.8, swirl: 9, dir: 'up', speed: [0.2, 0.5], life: [0.25, 0.45], size: [0.35, 0.6], sizeCurve: [0.6, 1, 0.3], color: ['hot', 'mid', 'deep'] },
      { type: 'emitter', at: 'missile', follow: true, tex: 'fx_flame', rate: 16, max: 8, life: [0.3, 0.45], size: [0.9, 1.2], color: ['hot', 'mid', 'deep'] },
      { type: 'emitter', at: 'missile', tex: 'spark_streak', rate: 50, max: 40, shape: 'ring', radius: 0.8, dir: 'out', speed: [2, 4], gravity: 6, life: [0.3, 0.6], size: [0.05, 0.09], stretch: 0.08, color: ['white', 'accent', 'hot'] },
      { type: 'light', at: 'missile', intensity: 8, range: 6, flicker: 0.3, y: 0 },
    ] },
    child: 'wheel_flame', pattern: 'spiral', count: 2, every: 0.07, everyLow: 0.1, spin: 0.9, range: 4, speed: 10, drop: 0.8, impacts: 0.5,
    end: { pattern: 'radial', count: 10, range: 4.5 },
  },
  impact: [
    { type: 'flipbook', tex: 'fx_burst', size: 2.6, life: 0.4, color: ['white', 'hot', 'mid'], edge: 'deep' },
    { type: 'emitter', texs: ['flame_1', 'flame_2', 'flame_3'], burst: 24, shape: 'sphere', radius: 0.5, dir: 'outUp', speed: [2, 4], drag: 1.5, life: [0.4, 0.7], size: [0.6, 1], sizeCurve: [0.6, 1, 0.3], color: ['hot', 'mid', 'deep'] },
    { type: 'emitter', tex: 'spark_streak', burst: 30, dir: 'outUp', speed: [4, 9], gravity: 10, drag: 0.4, life: [0.4, 0.8], size: [0.07, 0.12], stretch: 0.06, color: ['white', 'accent', 'hot'] },
    { type: 'light', intensity: 20, range: 8, life: 0.4, y: 0 },
    { type: 'shake', strength: 0.22 },
  ],
};
EMIT.storm_totem = {
  label: 'Storm Totem', kind: 'emitter', school: 'lightning', windupTime: 0.6, aim: { shape: 'circle', kind: 'hostile', radius: 9 }, ...shockHands,
  emit: {
    carrier: { move: 'still', seconds: 5, height: 0, layers: [
      { type: 'shell', shape: 'cylinder', at: 'ground', tex: 'band_runes', radius: 0.22, height: 1.7, y: 0, heightGrow: [0, 1, 0.25], fadeIn: 0.1, fadeOut: 0.4, opacity: 0.95, fade: 0.3, scroll: [0.3, 0], repeat: [2, 1], color: 'hot', edge: 'mid' },
      { type: 'shell', shape: 'cylinder', at: 'ground', tex: 'band_light', radius: 0.32, height: 1.9, y: 0, heightGrow: [0, 1, 0.25], fadeIn: 0.1, fadeOut: 0.4, opacity: 0.5, fade: 1, scroll: [0, -0.8], repeat: [3, 1], color: 'mid', edge: 'deep' },
      { type: 'mesh', kind: 'core', at: 'missile', offset: [0, 1.95, 0], size: 0.42, color: 'white', edge: 'mid', pulse: [0.15, 3], spin: [0, 2, 0], align: false },
      { type: 'emitter', at: 'missile', offset: [0, 1.95, 0], follow: true, tex: 'bolt_fork', rate: 12, max: 6, life: [0.08, 0.14], size: [0.5, 0.75], color: ['white', 'hot', 'mid'], alpha: [1, 1, 0] },
      { type: 'emitter', at: 'missile', offset: [0, 1.95, 0], tex: 'spark_streak', rate: 30, max: 24, dir: 'random', speed: [1, 2.5], drag: 2, life: [0.2, 0.4], size: [0.05, 0.08], stretch: 0.1, color: ['white', 'hot', 'mid'] },
      { type: 'decal', at: 'ground', tex: 'rune_{school}', size: 3, spin: 0.5, fadeIn: 0.2, fadeOut: 0.6, opacity: 0.75, color: 'hot', edge: 'deep' },
      { type: 'light', at: 'missile', intensity: 6, range: 6, y: 1.95, flicker: 0.6 },
    ] },
    from: [0, 1.95, 0],
    child: 'totem_zap', pattern: 'targets', count: 2, every: 0.55, everyLow: 0.7, range: 9,
  },
  impact: [
    { type: 'flipbook', tex: 'fx_burst', size: 2.4, life: 0.35, offset: [0, 1.6, 0], color: ['white', 'hot', 'mid'], edge: 'deep' },
    { type: 'emitter', tex: 'bolt_fork', burst: 6, shape: 'sphere', radius: 0.8, offset: [0, 1.4, 0], life: [0.1, 0.18], size: [1, 1.5], color: ['white', 'hot', 'mid'], alpha: [1, 1, 0] },
    { type: 'emitter', tex: 'spark_streak', burst: 40, offset: [0, 1.4, 0], dir: 'random', speed: [3, 7], drag: 1.5, gravity: 4, life: [0.3, 0.6], size: [0.06, 0.1], stretch: 0.1, color: ['white', 'hot', 'mid'] },
    { type: 'light', intensity: 22, range: 9, life: 0.3, y: 1.6 },
    { type: 'shake', strength: 0.2 },
  ],
};
EMIT.arcane_pulse = {
  label: 'Arcane Pulse', kind: 'emitter', school: 'arcane', windupTime: 0.6, aim: { shape: 'line', kind: 'hostile', length: 5, width: 3 }, ...arcHands,
  emit: {
    carrier: { move: 'forward', speed: 1.5, seconds: 3.2, height: 1.4, layers: [
      { type: 'mesh', kind: 'core', at: 'missile', size: 0.5, color: 'white', edge: 'mid', pulse: [0.2, 1.6], spin: [1, 1, 0], align: false },
      { type: 'emitter', at: 'missile', follow: true, tex: 'rune_arcane', rate: 3, max: 3, life: [0.9, 1.1], size: [1.1, 1.1], spin: [1.5, 2.5], alpha: [0, 0.6, 0], color: ['hot', 'mid', 'deep'] },
      { type: 'emitter', at: 'missile', follow: true, tex: 'dot_soft', rate: 24, max: 8, life: [0.15, 0.25], size: [1.3, 1.6], alpha: [0, 0.55, 0], color: ['hot', 'mid', 'deep'] },
      { type: 'emitter', at: 'missile', tex: 'mote_star', rate: 40, max: 40, shape: 'sphere', radius: 0.6, converge: true, life: [0.4, 0.6], size: [0.07, 0.12], color: ['white', 'accent', 'mid'] },
      { type: 'light', at: 'missile', intensity: 6, range: 5, y: 0, flicker: 0.1 },
    ] },
    child: 'pulse_bolt', pattern: 'radial', count: 12, every: 0.6, everyLow: 0.75, spin: 0.26, range: 3.5, speed: 9, drop: 0.6, impacts: 0.5,
    pulse: [
      { type: 'emitter', tex: 'ring_shock', burst: 1, life: [0.4, 0.4], size: [2.4, 2.4], sizeCurve: [0.2, 1, 1.6], rot: 0, color: ['white', 'accent', 'mid'], alpha: [0.9, 0.7, 0] },
      { type: 'emitter', tex: 'mote_star', burst: 16, dir: 'out', speed: [2, 4], drag: 1.5, life: [0.3, 0.5], size: [0.08, 0.12], color: ['white', 'hot', 'mid'] },
      { type: 'decal', at: 'ground', tex: 'ring_shock', size: 4, grow: [0.15, 1, 0.4], life: 0.5, fadeIn: 0, fadeOut: 0.3, opacity: 0.8, color: 'hot', edge: 'accent', layer: 3 },
    ],
    end: { pattern: 'radial', count: 20, range: 5 },
  },
  impact: [
    { type: 'flipbook', tex: 'fx_burst', size: 2.4, life: 0.4, color: ['white', 'hot', 'mid'], edge: 'deep' },
    { type: 'emitter', tex: 'mote_star', burst: 40, dir: 'random', speed: [2, 5], drag: 2, life: [0.4, 0.8], size: [0.1, 0.16], color: ['white', 'hot', 'mid'] },
    { type: 'emitter', tex: 'rune_arcane', burst: 1, life: [0.6, 0.6], size: [2, 2], sizeCurve: [0.5, 1, 1.3], spin: [2, 2], alpha: [0.8, 0.6, 0], color: ['hot', 'mid', 'deep'] },
    { type: 'light', intensity: 18, range: 8, life: 0.4, y: 0 },
    { type: 'shake', strength: 0.2 },
  ],
};

Object.assign(V, CHILD, AREA, EMIT);

// readable: a layer (has "type"), a short array or a short object stays on one line (same as tools/map-spells.mjs)
function pretty(v, ind = '') {
  const one = JSON.stringify(v);
  if (v === null || typeof v !== 'object') return one;
  const small = one.length < 110 || (!Array.isArray(v) && 'type' in v) || (Array.isArray(v) && v.every(x => typeof x !== 'object'));
  if (small) return one.replace(/":/g, '": ').replace(/,(?=["\[{\d-])/g, ', ');
  const next = ind + '  ';
  if (Array.isArray(v)) return '[\n' + v.map(x => next + pretty(x, next)).join(',\n') + '\n' + ind + ']';
  return '{\n' + Object.entries(v).map(([k, x]) => next + JSON.stringify(k) + ': ' + pretty(x, next)).join(',\n') + '\n' + ind + '}';
}
writeFileSync(FILE, pretty(data) + '\n');
console.log(`wrote ${Object.keys(AREA).length} area, ${Object.keys(EMIT).length} emitter and ${Object.keys(CHILD).length} child visuals; fixed breath_cone, chain_lightning, whirlwind, arcane_missile`);
export { AREA, EMIT, CHILD };
