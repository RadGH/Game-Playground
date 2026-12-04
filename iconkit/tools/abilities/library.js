// Icon Kit — the ability icon library (round 4, 2026-12-04): one icon per ability CONCEPT, named generically so any
// game can map its own ability ids onto it (data/ability-maps/<game>.json). Families (element / school) set the colours:
// the frame and plate around an icon come from the game (Oathwild: class stone + element glow + hairline ring).
// tools/make-abilities.mjs writes layers/abilities/<id>.svg and data/abilities.json from this list.
import { at, S, P, C, E, MAT, arc } from './draw.js';
import * as M from './motifs.js';

export const FAMILIES = {
  physical: { name: 'Physical', bg: ['#6b6258', '#2e2924'], ring: '#c9b89a' },
  fire: { name: 'Fire', bg: ['#b8401c', '#3e1008'], ring: '#ffb040' },
  frost: { name: 'Frost', bg: ['#2f7cc0', '#0c2448'], ring: '#9ee6ff' },
  arcane: { name: 'Arcane', bg: ['#7a3cc8', '#240c48'], ring: '#d8a8ff' },
  holy: { name: 'Holy', bg: ['#c8962a', '#4a3008'], ring: '#fff0a0' },
  shadow: { name: 'Shadow', bg: ['#4a2a7a', '#12061e'], ring: '#b088ff' },
  nature: { name: 'Nature', bg: ['#3e8a2a', '#0e2a0a'], ring: '#b8f070' },
  lightning: { name: 'Lightning', bg: ['#2a5ab8', '#0a1438'], ring: '#fff064' },
  poison: { name: 'Poison', bg: ['#5a8a1a', '#16260a'], ring: '#d8ff6a' },
  bone: { name: 'Bone and death', bg: ['#4e5a46', '#141a12'], ring: '#e9ddb6' },
  blood: { name: 'Blood and rage', bg: ['#a0201a', '#300606'], ring: '#ff8a7a' },
  sound: { name: 'Song', bg: ['#1a8a80', '#062a28'], ring: '#7af0d8' },
  time: { name: 'Time', bg: ['#8a6a2a', '#2a1e08'], ring: '#ffe0a0' },
  star: { name: 'Star', bg: ['#3a4ab8', '#0a0e38'], ring: '#c0d6ff' },
  tech: { name: 'Clockwork', bg: ['#7a6248', '#241a10'], ring: '#e2b062' },
};

const L = [];
const I = (id, name, family, tags, parts) => L.push({ id, name, family, tags, parts: [].concat(parts) });
const diag = (parts, o = {}) => at(parts, { r: 45, s: 0.92, ...o });

// ============================================================ physical: blades, shields, bodies
I('cleave', 'Cleave', 'physical', ['melee', 'sweep', 'sword'], [M.swoosh({ m: 'white', bow: 26, w: 10 }), diag(M.greatsword(), { s: 0.82, x: 54, y: 52 })]);
I('shield-bash', 'Shield Bash', 'physical', ['melee', 'shield', 'stun'], [M.impact({ x: 80, y: 30, r: 18 }), at(M.shield(), { s: 0.82, x: 44, y: 54, r: 15 }), M.speed({ x: -2 })]);
I('charge', 'Charge', 'physical', ['dash', 'rush'], [M.dust(), at(M.chevrons({ m: 'white' }), { r: 90, s: 1.25, x: 58 })]);
I('whirlwind', 'Whirlwind', 'physical', ['spin', 'around'], [M.spin({ r: 42 }), diag(M.sword(), { s: 0.74, x: 40, y: 50, r: -40 }), diag(M.sword(), { s: 0.74, x: 60, y: 50, r: 40 })]);
I('ground-slam', 'Ground Slam', 'physical', ['slam', 'around', 'stun'], [M.crack({ m: 'dark' }).map(p => at(p, { y: 82, s: 0.9 })), at(M.hammer(), { s: 0.7, y: 40 }), M.impact({ x: 50, y: 84, r: 14 })]);
I('war-cry', 'War Cry', 'physical', ['shout', 'buff'], [M.soundArcs({ m: 'gold', x: 28 }), at(M.horn(), { s: 0.7, x: 40, y: 52 })]);
I('leap-strike', 'Leap Strike', 'physical', ['leap', 'strike'], [M.arcUp(), at(M.sword(), { s: 0.62, x: 66, y: 58, r: 180 }), M.impact({ x: 66, y: 88, r: 12 })]);
I('earthquake', 'Earthquake', 'physical', ['quake', 'ground'], [M.ground({ m: 'stone', y: 70, rx: 44, ry: 16 }), M.crack({ m: 'dark' }).map(p => at(p, { y: 70, s: 0.9 })), at(M.rock(), { s: 0.36, x: 26, y: 30 }), at(M.rock(), { s: 0.44, x: 68, y: 26, r: 30 }), at(M.rock(), { s: 0.26, x: 48, y: 40 })]);
I('berserk', 'Berserk', 'blood', ['rage', 'buff'], [M.burst({ m: 'blood', n: 10, ro: 46, ri: 30 }), diag(M.axe({ head: 'steel' }), { s: 0.62, x: 40, y: 50, r: -30 }), diag(M.axe(), { s: 0.62, x: 60, y: 50, r: 30, fx: true })]);

// ranged
I('multi-shot', 'Multi Shot', 'physical', ['arrow', 'spread'], [at(M.arrow(), { s: 0.7, r: -28, x: 38, y: 52 }), at(M.arrow(), { s: 0.7, r: 28, x: 62, y: 52 }), at(M.arrow(), { s: 0.74, y: 48 })]);
I('piercing-shot', 'Piercing Shot', 'physical', ['arrow', 'pierce', 'line'], [at(M.ringFx({ m: 'red', r1: 26, r2: 18 }), { x: 56, y: 44 }), at(M.arrow(), { s: 0.86, r: 45 })]);
I('explosive-arrow', 'Explosive Arrow', 'fire', ['arrow', 'explode'], [M.burst({ m: 'fire', n: 10, ro: 30, ri: 18, x: 68, y: 32 }), at(M.arrow({ tip: 'iron' }), { s: 0.78, r: 45, x: 44, y: 56 }), M.impact({ m: 'core', x: 68, y: 32, r: 12 })]);
I('hunter-leap', 'Hunter\'s Leap', 'nature', ['leap', 'bow'], [M.arcUp({ m: 'leaf' }), at(M.bow(), { s: 0.62, x: 62, y: 56, r: -20 }), at(M.leaf(), { s: 0.34, x: 24, y: 30 })]);
I('snare-trap', 'Snare Trap', 'physical', ['trap', 'root'], [M.trap()]);
I('volley', 'Volley', 'physical', ['arrows', 'rain', 'area'], [[-24, 0, 24].map((dx, i) => at(M.arrow(), { s: 0.64, r: 180, x: 50 + dx, y: 44 + (i === 1 ? -4 : 4) })), M.ground({ m: 'leather', y: 88, rx: 36, ry: 7 })]);
I('eagle-eye', 'Eagle Eye', 'physical', ['eye', 'aim', 'buff'], [M.eye({ iris: 'gold' }), M.ringFx({ m: 'red', r1: 44, r2: 39 }), S('M50 2V16M50 84V98M2 50H12M88 50H98', 'red', 5)]);
I('arrow-rain', 'Rain of Arrows', 'physical', ['arrows', 'rain', 'cloud'], [at(M.cloud({ m: 'darkcloud' }), { s: 0.82, y: 28 }), [30, 70].map(x => at(M.arrow(), { s: 0.52, r: 180, x, y: 72 })), at(M.arrow(), { s: 0.52, r: 180, x: 50, y: 78 })]);
I('siege-arrow', 'Siege Arrow', 'fire', ['bolt', 'heavy', 'fire'], [at(M.flame({ m: 'fire' }), { s: 0.62, r: -135, x: 30, y: 70 }), at(M.quarrel(), { s: 0.92, r: 45, x: 56, y: 44 })]);

// rogue
I('knife-fan', 'Fan of Knives', 'physical', ['knives', 'around'], [[-56, -28, 0, 28, 56].map(r => at(M.dagger(), { s: 0.62, r, x: 50 + Math.sin(r * Math.PI / 180) * 20, y: 58 - Math.cos(r * Math.PI / 180) * 20 }))]);
I('eviscerate', 'Eviscerate', 'blood', ['slash', 'bleed'], [[0, 1, 2].map(i => P(`M${24 + i * 16} 14Q${44 + i * 16} 50 ${30 + i * 16} 88Q${36 + i * 16} 50 ${24 + i * 16} 14Z`, 'blood')), diag(M.dagger(), { s: 0.6, x: 70, y: 66 })]);
I('shadow-step', 'Shadow Step', 'shadow', ['step', 'teleport'], [M.cloudPuffs({ m: 'shadow' }).map(p => at(p, { s: 0.56, x: 30, y: 70 })), at(M.footprint({ m: 'void' }), { s: 0.56, x: 34, y: 66, r: 20 }), at(M.footprint({ m: 'void' }), { s: 0.56, x: 68, y: 34, r: 20, fx: true })]);
I('poison-cloud', 'Poison Cloud', 'poison', ['cloud', 'poison', 'area'], [at(M.cloudPuffs({ m: 'poison' }), { s: 0.9, y: 44 }), M.drops({ m: 'poison', pts: [[32, 82], [52, 90], [70, 82]], s: 0.18 })]);
I('blade-rush', 'Blade Rush', 'physical', ['dash', 'dagger'], [M.speed(), at(M.dagger(), { s: 0.8, r: 90, x: 60 })]);
I('smoke-bomb', 'Smoke Bomb', 'physical', ['smoke', 'bomb', 'blind'], [at(M.cloudPuffs({ m: 'smoke' }), { s: 0.7, x: 54, y: 34 }), at(M.bomb({ shell: 'iron' }), { s: 0.62, x: 36, y: 64 })]);
I('knife-storm', 'Knife Storm', 'physical', ['knives', 'spin', 'around'], [M.spin({ r: 43 }), [0, 120, 240].map(r => at(M.dagger(), { s: 0.56, r: r + 90, x: 50 + Math.cos(r * Math.PI / 180) * 16, y: 50 + Math.sin(r * Math.PI / 180) * 16 }))]);
I('assassinate', 'Assassinate', 'shadow', ['kill', 'dagger', 'leap'], [at(M.moon({ m: 'shadow' }), { s: 0.6, x: 34, y: 34 }), at(M.dagger({ blade: 'silver' }), { s: 0.82, r: 200, x: 60, y: 54 }), at(M.drop({ m: 'blood' }), { s: 0.2, x: 74, y: 88 })]);

// ============================================================ fire
I('fire-bolt', 'Fire Bolt', 'fire', ['fireball', 'bolt'], [M.fireball()]);
I('meteor', 'Meteor', 'fire', ['meteor', 'rock', 'area'], [P('M40 40C28 50 18 66 8 92C30 78 46 70 64 62Z', 'fire'), P('M34 56C26 64 20 72 16 82C28 74 38 70 50 66Z', 'core'), at(M.rock({ m: 'lava' }), { s: 0.78, x: 60, y: 40, r: 20 })]);
I('meteor-storm', 'Meteor Storm', 'fire', ['meteors', 'rain', 'area'], [at(M.fireball(), { s: 0.5, x: 30, y: 30 }), at(M.fireball(), { s: 0.5, x: 72, y: 26 }), at(M.fireball(), { s: 0.62, x: 54, y: 62 })]);
I('flame-burst', 'Flame Burst', 'fire', ['flames', 'ground', 'area'], [M.ground({ m: 'lava', y: 82, rx: 40, ry: 10 }), at(M.flame(), { s: 0.5, x: 28, y: 58 }), at(M.flame(), { s: 0.5, x: 72, y: 58 }), at(M.flame(), { s: 0.7, x: 50, y: 46 })]);
I('flame-wave', 'Flame Wave', 'fire', ['wave', 'cone'], [M.wave({ m: 'fire', foam: 'core' })]);
I('fire-wall', 'Fire Wall', 'fire', ['wall', 'line'], [P('M8 78H92V90H8Z', 'stone'), [18, 38, 62, 82].map((x, i) => at(M.flame(), { s: i % 3 ? 0.56 : 0.46, x, y: i % 3 ? 48 : 54 }))]);
I('fire-nova', 'Fire Nova', 'fire', ['nova', 'ring', 'around'], [M.ringFx({ m: 'fire', r1: 46, r2: 34 }), M.burst({ m: 'fire', n: 12, ro: 34, ri: 24 }).map(p => ({ ...p, m: 'fire' })), C(50, 50, 16, 'core')]);
I('fire-bomb', 'Fire Bomb', 'fire', ['bomb', 'explode'], [at(M.flame(), { s: 0.48, x: 72, y: 26 }), at(M.bomb({ shell: 'red', spark: 'core' }), { s: 0.82, x: 46, y: 54 })]);
I('flame-dash', 'Flame Dash', 'fire', ['dash', 'trail'], [at(M.flame(), { s: 0.56, r: -90, x: 28, y: 50 }), at(M.boot({ m: 'leather' }), { s: 0.62, x: 64, y: 50 })]);
I('flame-pillar', 'Flame Pillar', 'fire', ['pillar', 'column'], [M.ground({ m: 'lava', y: 86, rx: 30, ry: 8 }), at(M.flame(), { sx: 0.6, sy: 0.98, y: 46 })]);
I('inferno', 'Inferno', 'fire', ['inferno', 'big', 'around'], [at(M.flame({ m: 'lava', core: 'fire' }), { s: 0.62, x: 28, y: 58, r: -16 }), at(M.flame({ m: 'lava', core: 'fire' }), { s: 0.62, x: 72, y: 58, r: 16 }), at(M.flame(), { s: 0.92, y: 48 })]);
I('fire-storm', 'Fire Storm', 'fire', ['tornado', 'storm'], [M.tornado({ m: 'fire' })]);
I('fire-slash', 'Fire Slash', 'fire', ['slash', 'crescent'], [P('M10 80Q30 10 90 16Q46 30 30 86Z', 'fire'), P('M22 74Q36 30 74 22Q46 36 34 80Z', 'core'), M.sparks({ m: 'core', pts: [[80, 40], [62, 70]], s: 0.26 })]);
I('fire-arrow', 'Flame Arrow', 'fire', ['arrow', 'burn'], [at(M.flame(), { s: 0.62, r: -135, x: 32, y: 68 }), at(M.arrow({ tip: 'steel', fletch: 'fire' }), { s: 0.84, r: 45 })]);
I('comet-arrow', 'Comet Arrow', 'fire', ['arrow', 'comet'], [at(M.comet({ m: 'fire', tail: 'fire' }), { s: 1 }), at(M.arrow({ tip: 'core' }), { s: 0.5, r: 45, x: 62, y: 34 })]);
I('flask-grenade', 'Flask Grenade', 'fire', ['flask', 'throw', 'bomb'], [at(M.flask({ liquid: 'fire' }), { s: 0.78, r: 20, x: 46, y: 54 }), at(M.flame(), { s: 0.36, x: 74, y: 22 })]);
I('lava-pool', 'Lava Pool', 'fire', ['lava', 'pool', 'ground'], [E(50, 66, 44, 22, 'stone'), E(50, 66, 36, 16, 'lava'), C(38, 62, 5, 'core'), C(60, 70, 4, 'core'), C(64, 58, 3, 'core'), at(M.flame(), { s: 0.36, x: 50, y: 34 })]);
I('volcano', 'Volcano', 'fire', ['volcano', 'erupt'], [M.mountain(), at(M.flame(), { s: 0.5, y: 22 }), at(M.rock({ m: 'lava' }), { s: 0.2, x: 22, y: 22 }), at(M.rock({ m: 'lava' }), { s: 0.2, x: 80, y: 18 })]);
I('dragon-breath', 'Dragon Breath', 'fire', ['breath', 'cone', 'dragon'], [P('M50 58Q80 30 96 44Q86 70 50 66Z', 'fire'), at(M.dragonHead(), { s: 0.66, x: 32, y: 50 })]);
I('dragon-claw', 'Dragon Claw', 'fire', ['claw', 'rend'], [at(M.roundShield({ face: 'dragon', rim: 'iron', boss: 'gold' }), { s: 0.9 }), [0, 1, 2].map(i => P(`M${26 + i * 16} 16Q${46 + i * 14} 50 ${34 + i * 14} 86Q${38 + i * 14} 50 ${26 + i * 16} 16Z`, 'core'))]);
I('dragonscale', 'Dragonscale', 'fire', ['scales', 'ward', 'armour'], [at(M.shield({ face: 'dragon', boss: 'gold' }), { s: 1 }), [[38, 40], [62, 40], [50, 58], [38, 74], [62, 74]].map(([x, y]) => P(`M${x - 8} ${y - 6}Q${x} ${y + 12} ${x + 8} ${y - 6}Z`, 'fire'))]);
I('wyrmfall', 'Wyrmfall', 'fire', ['dive', 'wing', 'dash'], [at(M.wing({ m: 'dragon' }), { s: 0.84, x: 46, y: 40 }), at(M.downArrow({ m: 'fire' }), { s: 0.8, x: 72, y: 56 }), M.impact({ m: 'core', x: 72, y: 90, r: 10 })]);
I('holy-fire', 'Holy Fire', 'holy', ['fire', 'holy'], [at(M.flame({ m: 'holy', core: 'white' }), { s: 0.96 }), at(M.cross({ m: 'gold' }), { s: 0.26, x: 50, y: 70 })]);

// ============================================================ frost
I('ice-spikes', 'Ice Spikes', 'frost', ['spikes', 'line'], [M.ground({ m: 'frostblue', y: 86, rx: 42, ry: 8 }), at(M.shard(), { s: 0.56, x: 26, y: 62, r: -18 }), at(M.shard(), { s: 0.56, x: 74, y: 62, r: 18 }), at(M.shard(), { s: 0.8, y: 46 })]);
I('frost-nova', 'Frost Nova', 'frost', ['nova', 'freeze', 'around'], [M.ringFx({ m: 'ice', r1: 47, r2: 39 }), at(M.snowflake(), { s: 0.82 })]);
I('blizzard', 'Blizzard', 'frost', ['blizzard', 'snow', 'storm', 'area'], [at(M.cloud({ m: 'cloud' }), { s: 0.86, y: 28 }), [[26, 72], [50, 84], [74, 70]].map(([x, y]) => at(M.snowflake(), { s: 0.26, x, y }))]);
I('deep-freeze', 'Deep Freeze', 'frost', ['freeze', 'block', 'stun'], [P('M50 8L88 28V72L50 92L12 72V28Z', 'ice'), S('M50 8V50L88 28M50 50L12 28M50 50V92', 'frostblue', 2.5, { noline: true }), at(M.snowflake({ m: 'white' }), { s: 0.4, x: 50, y: 50 })]);
I('frost-arrow', 'Frost Arrow', 'frost', ['arrow', 'slow'], [at(M.arrow({ tip: 'ice', fletch: 'frostblue' }), { s: 0.84, r: 45, x: 46, y: 54 }), at(M.snowflake(), { s: 0.36, x: 72, y: 28 })]);
I('ice-storm', 'Ice Storm', 'frost', ['shards', 'rain', 'area'], [[[30, 36, 0.5], [70, 30, 0.5], [50, 62, 0.58]].map(([x, y, s]) => at(M.shard(), { s, r: 160, x, y }))]);

// ============================================================ arcane
I('blink', 'Blink', 'arcane', ['teleport', 'portal'], [M.ringFx({ m: 'arcane', r1: 42, r2: 32 }), at(M.sparkle({ m: 'violet' }), { s: 0.7 }), M.sparks({ m: 'white', pts: [[14, 20], [86, 82]], s: 0.24 })]);
I('arcane-blast', 'Arcane Blast', 'arcane', ['blast', 'orb'], [M.burst({ m: 'violet', n: 8, ro: 46, ri: 22 }), M.orb({ m: 'arcane' })]);
I('arcane-slash', 'Arcane Slash', 'arcane', ['slash', 'sword'], [M.swoosh({ m: 'arcane', bow: 28, w: 10 }), diag(M.sword({ blade: 'silver' }), { s: 0.78, x: 54, y: 52 })]);
I('arcane-spin', 'Arcane Spin', 'arcane', ['spin', 'around'], [M.spin({ m: 'arcane', r: 40 }), at(M.star5({ m: 'violet' }), { s: 0.62 })]);
I('blade-wave', 'Blade Wave', 'arcane', ['wave', 'crescent', 'line'], [[0, 1, 2].map(i => P(`M${22 + i * 20} 14Q${48 + i * 20} 50 ${22 + i * 20} 86Q${36 + i * 20} 50 ${22 + i * 20} 14Z`, i === 2 ? 'arcane' : 'violet', { op: i === 2 ? 1 : 0.55 + i * 0.2 }))]);
I('rune-blast', 'Rune Blast', 'arcane', ['rune', 'area'], [M.burst({ m: 'violet', n: 10, ro: 48, ri: 40 }), M.runeRing()]);
I('phase-strike', 'Phase Strike', 'arcane', ['phase', 'leap', 'sword'], [diag(M.sword({ blade: 'violet', guard: 'violet', grip: 'violet' }), { s: 0.72, x: 36, y: 60 }), diag(M.sword({ blade: 'silver' }), { s: 0.76, x: 60, y: 44 })]);
I('magic-ward', 'Magic Ward', 'arcane', ['ward', 'shield', 'barrier'], [P('M50 8L86 28V72L50 92L14 72V28Z', 'arcane'), P('M50 22L74 36V64L50 78L26 64V36Z', 'violet'), at(M.sparkle({ m: 'white' }), { s: 0.42 })]);
I('sword-storm', 'Sword Storm', 'arcane', ['swords', 'around'], [[45, 135, 225, 315].map(r => at(M.sword({ blade: 'violet', guard: 'arcane' }), { s: 0.56, r: r + 90, x: 50 + Math.cos(r * Math.PI / 180) * 22, y: 50 + Math.sin(r * Math.PI / 180) * 22 })), C(50, 50, 10, 'arcane')]);
I('giant-blade', 'Giant Blade', 'arcane', ['sword', 'giant', 'line'], [M.burst({ m: 'violet', n: 8, ro: 30, ri: 18, y: 76 }), at(M.greatsword({ blade: 'arcane', guard: 'gold' }), { s: 1.02, r: 180, y: 46 })]);
I('force-shot', 'Force Shot', 'arcane', ['arrow', 'knockback'], [at(M.soundArcs({ m: 'violet', x: 6 }), { r: -45, x: 50, y: 50 }), at(M.arrow({ tip: 'arcane', fletch: 'violet' }), { s: 0.78, r: 45, x: 44, y: 56 })]);
I('sound-blast', 'Sound Blast', 'sound', ['sound', 'cone'], [M.soundArcs({ m: 'sound', x: 22 }), at(M.note(), { s: 0.5, x: 30, y: 50 })]);
I('sour-note', 'Sour Note', 'sound', ['note', 'curse'], [at(M.note({ m: 'poison' }), { s: 0.86, r: 12 }), P('M30 12L46 40L38 44L60 88L48 48L56 44Z', 'dark')]);
I('healing-song', 'Healing Song', 'sound', ['note', 'heal'], [at(M.heart({ m: 'pink' }), { s: 0.62, x: 66, y: 64 }), at(M.note(), { s: 0.72, x: 40, y: 44 })]);
I('power-chord', 'Power Chord', 'sound', ['lute', 'around'], [M.burst({ m: 'sound', n: 12, ro: 48, ri: 38 }), at(M.lute(), { s: 0.82, r: 30 })]);
I('dancing-blade', 'Dancing Blade', 'sound', ['sword', 'dance', 'dash'], [M.spin({ m: 'sound', r: 42 }), diag(M.rapier(), { s: 0.8 }), at(M.note({ m: 'white' }), { s: 0.26, x: 80, y: 74 })]);
I('lullaby', 'Lullaby', 'sound', ['sleep', 'note'], [at(M.moon({ m: 'star' }), { s: 0.8, x: 44, y: 50 }), at(M.note({ m: 'sound' }), { s: 0.46, x: 70, y: 36 })]);
I('battle-hymn', 'Battle Hymn', 'sound', ['drum', 'buff'], [M.drum()]);
I('crescendo', 'Crescendo', 'sound', ['rings', 'around'], [M.ringFx({ m: 'sound', r1: 47, r2: 41 }), M.ringFx({ m: 'sound', r1: 34, r2: 28 }), at(M.note({ m: 'white' }), { s: 0.42 })]);
I('grand-finale', 'Grand Finale', 'sound', ['firework', 'line'], [M.burst({ m: 'sound', n: 16, ro: 48, ri: 22 }), at(M.star5({ m: 'gold' }), { s: 0.46 }), M.sparks({ m: 'white', pts: [[16, 16], [84, 16], [84, 84], [16, 84]], s: 0.2 })]);
I('time-bolt', 'Time Bolt', 'time', ['clock', 'bolt'], [at(M.clock(), { s: 0.86, x: 54, y: 46 }), M.speed({ m: 'time', x: -4 }).map(p => at(p, { y: 66, s: 0.7, x: 30 }))]);
I('haste', 'Haste', 'time', ['speed', 'buff'], [at(M.hourglass({ sand: 'bolt' }), { s: 0.8, x: 56, y: 50 }), M.speed({ m: 'bolt', x: -6 })]);
I('stasis', 'Stasis', 'time', ['freeze', 'lock'], [at(M.padlock({ m: 'time' }), { s: 0.9 }), at(M.clock({ rim: 'gold' }), { s: 0.36, x: 50, y: 66 })]);
I('entropy-field', 'Entropy Field', 'time', ['decay', 'area'], [M.ground({ m: 'time', y: 74, rx: 44, ry: 16 }), at(M.hourglass({ sand: 'red' }), { s: 0.54, r: 30, y: 44 }), at(M.spiralGlyph({ m: 'dark' }), { s: 0.36, x: 50, y: 76, sy: 0.18 })]);
I('omen-bolt', 'Omen Bolt', 'arcane', ['eye', 'bolt'], [P('M50 34L6 86L22 60L2 62L42 30Z', 'violet'), at(M.eye({ iris: 'arcane' }), { s: 0.62, x: 62, y: 36 })]);
I('kind-omen', 'Kind Omen', 'holy', ['bird', 'heal', 'buff'], [M.burst({ m: 'holy', n: 12, ro: 44, ri: 34 }), at(M.bird({ m: 'cloud' }), { s: 0.84 })]);
I('prophecy', 'Prophecy', 'arcane', ['crystal', 'foresee'], [M.crystalBall(), at(M.eye({ iris: 'violet' }), { s: 0.36, x: 50, y: 48 })]);

// ============================================================ holy
I('sun-lance', 'Sun Lance', 'holy', ['spear', 'light', 'line'], [at(M.sun(), { s: 0.5, x: 70, y: 30 }), at(M.spear({ tip: 'holy' }), { s: 0.9, r: 45, x: 46, y: 54 })]);
I('heal', 'Heal', 'holy', ['heal', 'plus'], [M.burst({ m: 'holy', n: 16, ro: 46, ri: 36 }), at(M.cross({ m: 'nature' }), { s: 0.72 })]);
I('smite', 'Smite', 'holy', ['light', 'strike', 'ground'], [P('M38 4H62L58 74H42Z', 'holy'), M.burst({ m: 'gold', n: 10, ro: 22, ri: 10, y: 78 }), M.ground({ m: 'holy', y: 84, rx: 34, ry: 8 })]);
I('revive', 'Revive', 'holy', ['revive', 'life'], [at(M.wing({ m: 'cloud' }), { s: 0.62, x: 30, y: 46, fx: true }), at(M.wing({ m: 'cloud' }), { s: 0.62, x: 70, y: 46 }), at(M.heart({ m: 'blood' }), { s: 0.56, y: 54 })]);
I('holy-nova', 'Holy Nova', 'holy', ['nova', 'light', 'around'], [M.ringFx({ m: 'holy', r1: 47, r2: 39 }), at(M.cross({ m: 'holy' }), { s: 0.56 }), M.sparks({ m: 'white', pts: [[24, 24], [76, 24], [76, 76], [24, 76]], s: 0.18 })]);
I('consecrate', 'Consecrate', 'holy', ['ground', 'area', 'light'], [M.ground({ m: 'holy', y: 74, rx: 44, ry: 16 }), [30, 50, 70].map((x, i) => P(`M${x - 5} ${70 - i % 2 * 4}V${30 - (i % 2) * 14}H${x + 5}V${70 - i % 2 * 4}Z`, 'white')), at(M.cross({ m: 'gold' }), { s: 0.22, x: 50, y: 74, sy: 0.1 })]);
I('divine-hammer', 'Divine Hammer', 'holy', ['hammer', 'throw', 'line'], [M.speed({ m: 'holy', x: -2 }), at(M.hammer({ head: 'holy', band: 'white' }), { s: 0.76, r: 60, x: 60 })]);
I('judgement', 'Judgement', 'holy', ['scales', 'justice'], [M.scales()]);
I('wrath-of-light', 'Wrath of Light', 'holy', ['sun', 'wrath'], [M.sun({ m: 'white', rays: 'holy' }), E(42, 48, 4, 3, 'dark', 20), E(58, 48, 4, 3, 'dark', -20), S('M42 60Q50 54 58 60', 'dark', 3, { noline: true })]);
I('holy-strike', 'Holy Strike', 'holy', ['sword', 'light', 'strike'], [at(M.sparkle({ m: 'holy', r: 44 }), { x: 66, y: 32, s: 0.62 }), diag(M.sword({ blade: 'holy', guard: 'gold' }), { s: 0.86, x: 46, y: 54 })]);
I('holy-charge', 'Holy Charge', 'holy', ['dash', 'shield'], [M.speed({ m: 'holy' }), at(M.shield({ face: 'holy', boss: 'white' }), { s: 0.8, x: 62 })]);
I('healing-light', 'Healing Light', 'holy', ['heal', 'hand'], [at(M.palm({ m: 'skin' }), { s: 0.72, y: 62 }), at(M.cross({ m: 'holy' }), { s: 0.3, x: 50, y: 20 }), M.sparks({ m: 'holy', pts: [[22, 30], [78, 30]], s: 0.2 })]);
I('divine-storm', 'Divine Storm', 'holy', ['spin', 'around'], [M.spin({ m: 'holy', r: 42 }), at(M.hammer({ head: 'holy', band: 'white' }), { s: 0.56, r: -30 })]);
I('light-hammer', 'Light Hammer', 'holy', ['hammer', 'ground', 'area'], [M.burst({ m: 'holy', n: 10, ro: 30, ri: 14, y: 80 }), at(M.hammer({ head: 'holy', band: 'white' }), { s: 0.7, r: 180, y: 42 })]);
I('light-shield', 'Shield of Light', 'holy', ['ward', 'bubble', 'shield'], [P('M10 82Q10 14 50 12Q90 14 90 82Z', 'holy', { op: 0.85 }), at(M.cross({ m: 'white' }), { s: 0.42, y: 52 })]);
I('holy-leap', 'Holy Leap', 'holy', ['leap', 'wing'], [M.arcUp({ m: 'holy' }), at(M.wing({ m: 'white' }), { s: 0.6, x: 64, y: 58 })]);
I('holy-avatar', 'Holy Avatar', 'holy', ['wings', 'halo', 'form'], [at(M.wing({ m: 'white' }), { s: 0.66, x: 30, y: 54, fx: true }), at(M.wing({ m: 'white' }), { s: 0.66, x: 70, y: 54 }), P(`M30 22A20 8 0 1 0 70 22A20 8 0 1 0 30 22ZM36 22A14 4 0 1 1 64 22A14 4 0 1 1 36 22Z`, 'gold', { rule: 'evenodd' }), C(50, 56, 12, 'holy')]);
I('heaven-hammer', 'Heaven\'s Hammer', 'holy', ['hammer', 'sky', 'area'], [at(M.cloud({ m: 'cloud' }), { s: 0.7, y: 22 }), at(M.hammer({ head: 'gold', band: 'holy' }), { s: 0.66, r: 180, y: 60 })]);
I('holy-arrow', 'Holy Arrow', 'holy', ['arrow', 'light'], [at(M.sparkle({ m: 'holy', r: 44 }), { s: 0.72, x: 66, y: 34 }), at(M.arrow({ tip: 'holy', fletch: 'white' }), { s: 0.84, r: 45, x: 46, y: 54 })]);
I('silver-slash', 'Silver Slash', 'holy', ['slash', 'silver', 'moon'], [at(M.moon({ m: 'silver' }), { s: 0.92, r: 200 }), diag(M.sword({ blade: 'silver', guard: 'silver' }), { s: 0.6, x: 54, y: 50 })]);
I('holy-bomb', 'Holy Bomb', 'holy', ['bomb', 'light'], [at(M.bomb({ shell: 'holy', spark: 'white' }), { s: 0.84 }), at(M.cross({ m: 'white' }), { s: 0.22, x: 46, y: 58 })]);
I('silence-bomb', 'Silence Bomb', 'holy', ['silence', 'bell'], [at(M.bell(), { s: 0.84 }), S('M14 86L86 14', 'redflat', 8)]);
I('purge', 'Purge', 'holy', ['cleanse', 'chain', 'around'], [M.burst({ m: 'holy', n: 12, ro: 46, ri: 34 }), at([S('M24 50H40', 'iron', 7), S('M60 50H76', 'iron', 7)], {}), at([C(20, 50, 9, 'iron'), C(80, 50, 9, 'iron')], {}), M.impact({ m: 'white', r: 18 })]);

// ============================================================ nature
I('thorn-blast', 'Thorn Blast', 'nature', ['thorns', 'cone'], [M.thornBurst()]);
I('wolf-form', 'Wolf Form', 'nature', ['wolf', 'shapeshift', 'form'], [M.wolfHead()]);
I('bear-form', 'Bear Form', 'nature', ['bear', 'shapeshift', 'form'], [M.bearHead()]);
I('cat-form', 'Cat Form', 'nature', ['cat', 'shapeshift', 'form'], [M.catHead()]);
I('entangle', 'Entangling Roots', 'nature', ['roots', 'snare', 'area'], [M.roots(), at(M.leaf(), { s: 0.24, x: 40, y: 30 })]);
I('pounce', 'Pounce', 'nature', ['leap', 'claw'], [M.arcUp({ m: 'white' }), [0, 1, 2].map(i => P(`M${52 + i * 12} 44Q${64 + i * 12} 66 ${56 + i * 12} 92Q${58 + i * 12} 66 ${52 + i * 12} 44Z`, 'white'))]);
I('roar', 'Roar', 'nature', ['roar', 'fear', 'around'], [at(M.jaws({ m: 'bear' }), { s: 0.82, x: 40 }), M.soundArcs({ m: 'white', x: 40 }).map(p => at(p, { s: 0.7, x: 62 }))]);
I('call-wolves', 'Call Wolves', 'nature', ['wolf', 'summon', 'pack'], [at(M.moon({ m: 'star' }), { s: 0.5, x: 72, y: 26 }), at(M.wolfHowl(), { s: 0.86, x: 44, y: 52 })]);
I('tornado', 'Tornado', 'nature', ['tornado', 'wind'], [M.tornado({ m: 'cloud' }), at(M.leaf(), { s: 0.2, x: 80, y: 60 }), at(M.leaf(), { s: 0.18, x: 18, y: 44, r: 90 })]);
I('healing-bloom', 'Healing Bloom', 'nature', ['flower', 'heal'], [at(M.flower({ petal: 'pink', mid: 'gold' }), { s: 0.9 }), M.plusSmall({ m: 'nature', x: 78, y: 22, s: 0.32 })]);
I('summon-bear', 'Call Bear', 'nature', ['bear', 'summon'], [M.ringFx({ m: 'leaf', r1: 47, r2: 41 }), at(M.pawprint({ m: 'bear' }), { s: 0.86 })]);
I('stampede', 'Stampede', 'nature', ['hooves', 'dash', 'line'], [M.dust({ m: 'smoke' }), at(M.bullHead(), { s: 0.56, x: 34, y: 60 }), at(M.bullHead({ m: 'bear' }), { s: 0.66, x: 64, y: 40 })]);
I('nature-storm', 'Great Storm', 'nature', ['storm', 'leaves', 'area'], [at(M.cloud({ m: 'darkcloud' }), { s: 0.9, y: 34 }), at(M.bolt({ m: 'leaf' }), { s: 0.42, x: 50, y: 74 }), at(M.leaf(), { s: 0.22, x: 22, y: 76 }), at(M.leaf(), { s: 0.22, x: 78, y: 78, fx: true })]);
I('healing-totem', 'Healing Totem', 'nature', ['totem', 'heal', 'ground'], [M.totem(), M.plusSmall({ m: 'nature', x: 82, y: 76, s: 0.3 })]);
I('spirit-bear', 'Spirit Bear', 'nature', ['bear', 'spirit', 'summon'], [M.burst({ m: 'spirit', n: 14, ro: 47, ri: 40 }), at(M.bearHead({ m: 'spirit', snout: 'cyan' }), { s: 0.9 })]);
I('stone-skin', 'Stone Skin', 'nature', ['stone', 'ward', 'armour'], [at(M.roundShield({ face: 'stone', rim: 'stone', boss: 'stone' }), {}), S('M24 34L44 46L40 66M44 46L70 40M40 66L62 76', 'dark', 2.5, { noline: true })]);
I('venom-slash', 'Venom Slash', 'poison', ['slash', 'poison'], [diag(M.dagger({ blade: 'poison' }), { s: 0.9, x: 46, y: 46 }), M.drops({ m: 'poison', pts: [[72, 70], [60, 86]], s: 0.2 })]);
I('poison-bomb', 'Poison Bomb', 'poison', ['flask', 'poison', 'area'], [at(M.flask({ liquid: 'poison' }), { s: 0.84 }), at(M.skull({ m: 'bone' }), { s: 0.26, x: 50, y: 72 })]);
I('venom-storm', 'Venom Storm', 'poison', ['poison', 'spin', 'around'], [M.spin({ m: 'poison', r: 42 }), at(M.drop({ m: 'poison' }), { s: 0.56 })]);
I('plague-cloud', 'Plague Cloud', 'poison', ['plague', 'cloud', 'area'], [at(M.cloudPuffs({ m: 'poison' }), { s: 0.96 }), at(M.skull({ m: 'bone' }), { s: 0.42, y: 54 })]);

// ============================================================ lightning and storm
I('lightning-strike', 'Lightning Strike', 'lightning', ['bolt', 'strike', 'ground'], [M.ground({ m: 'storm', y: 88, rx: 30, ry: 7 }), at(M.bolt(), { s: 0.94, y: 46 }), M.impact({ m: 'white', y: 86, r: 12 })]);
I('lightning-storm', 'Lightning Storm', 'lightning', ['bolts', 'storm', 'area'], [M.ringFx({ m: 'storm', r1: 47, r2: 41 }), at(M.bolt(), { s: 0.5, x: 30, y: 52, r: -12 }), at(M.bolt(), { s: 0.5, x: 70, y: 52, r: 12 }), at(M.bolt(), { s: 0.6, y: 48 })]);
I('thunderstorm', 'Thunderstorm', 'lightning', ['cloud', 'rain', 'bolt'], [at(M.cloud({ m: 'darkcloud' }), { s: 0.9, y: 30 }), at(M.bolt(), { s: 0.44, x: 52, y: 74 }), S('M24 64L20 76M30 74L26 86M76 64L72 76M70 76L66 88', 'storm', 4)]);
I('shock-strike', 'Shock Strike', 'lightning', ['fist', 'shock'], [at(M.fist(), { s: 0.78, x: 44, y: 56 }), at(M.bolt(), { s: 0.42, x: 76, y: 28, r: 20 })]);
I('thunderclap', 'Thunder Clap', 'lightning', ['clap', 'around', 'stun'], [M.burst({ m: 'bolt', n: 10, ro: 46, ri: 30 }), at(M.palm(), { s: 0.56, x: 34, y: 54, r: 30 }), at(M.palm(), { s: 0.56, x: 66, y: 54, r: -30, fx: true })]);
I('rolling-thunder', 'Rolling Thunder', 'lightning', ['bolt', 'line', 'ground'], [M.ground({ m: 'storm', y: 80, rx: 44, ry: 9 }), at(M.bolt(), { s: 0.6, r: 90, x: 50, y: 52 }), M.sparks({ m: 'bolt', pts: [[16, 30], [86, 72]], s: 0.22 })]);
I('thunder-leap', 'Thunder Leap', 'lightning', ['leap', 'bolt'], [M.arcUp({ m: 'bolt' }), at(M.bolt(), { s: 0.56, x: 68, y: 60 })]);
I('lightning-dash', 'Lightning Dash', 'lightning', ['dash', 'bolt'], [M.speed({ m: 'bolt' }), at(M.bolt(), { s: 0.8, r: 70, x: 62 })]);
I('chain-lightning', 'Chain Lightning', 'lightning', ['chain', 'bounce'], [S('M18 74L40 52L34 46L62 34L56 26L84 18', 'bolt', 7), C(18, 76, 9, 'storm'), C(48, 46, 8, 'storm'), C(82, 20, 9, 'storm')]);
I('shock-nova', 'Shock Nova', 'lightning', ['nova', 'around'], [[0, 60, 120, 180, 240, 300].map(r => at(M.bolt(), { s: 0.34, r: r + 90, x: 50 + Math.cos(r * Math.PI / 180) * 30, y: 50 + Math.sin(r * Math.PI / 180) * 30 })), C(50, 50, 14, 'storm')]);
I('ball-lightning', 'Ball Lightning', 'lightning', ['orb', 'bolt'], [M.orb({ m: 'storm' }).map(p => at(p, { s: 1.3 })), S('M30 40L42 50L36 58L50 66M62 30L56 44L68 50', 'bolt', 4)]);
I('wind-blast', 'Wind Blast', 'lightning', ['wind', 'gust', 'cone'], [S('M8 34H56Q72 34 72 22Q72 12 62 12Q54 12 54 20M8 52H76Q90 52 90 64Q90 76 78 76Q70 76 70 68M14 70H48', 'cloud', 7)]);
I('static-field', 'Static Field', 'lightning', ['field', 'ground', 'area'], [M.ground({ m: 'storm', y: 66, rx: 44, ry: 20 }), S('M24 62L34 54L38 66L50 52L56 64L68 54L76 66', 'bolt', 4.5), M.sparks({ m: 'white', pts: [[30, 30], [70, 28], [50, 18]], s: 0.18 })]);
I('storm-leap', 'Storm Leap', 'lightning', ['leap', 'cloud'], [at(M.cloud({ m: 'darkcloud' }), { s: 0.56, x: 66, y: 28 }), M.chevrons({ m: 'bolt' }).map(p => at(p, { s: 0.8, x: 36, y: 62 }))]);
I('storm-beam', 'Storm Beam', 'lightning', ['beam', 'line'], [P('M4 40H96V60H4Z', 'storm'), S('M6 50L20 44L30 56L44 42L56 58L70 44L82 56L94 50', 'white', 3.5, { noline: true })]);
I('storm-eye', 'Eye of the Storm', 'lightning', ['eye', 'cyclone', 'around'], [S('M50 50m-40 0a40 40 0 1 1 30 38M50 50m30 0a30 30 0 1 1 -22 -28', 'storm', 7), at(M.eye({ iris: 'storm' }), { s: 0.5 })]);
I('wind-palm', 'Wind Palm', 'physical', ['palm', 'wind', 'line'], [S('M60 30H92M64 50H96M60 70H90', 'cloud', 5), at(M.palm(), { s: 0.72, x: 38, y: 54, r: -90 })]);

// ============================================================ shadow
I('shadow-burst', 'Shadow Burst', 'shadow', ['burst', 'area'], [M.burst({ m: 'shadow', n: 9, ro: 47, ri: 22 }), C(50, 50, 14, 'void')]);
I('drain-life', 'Drain Life', 'shadow', ['drain', 'heal', 'line'], [S('M10 82Q30 50 50 64Q70 78 86 40', 'shadow', 7), at(M.heart({ m: 'blood' }), { s: 0.5, x: 66, y: 30 })]);
I('summon-imp', 'Summon Imp', 'shadow', ['imp', 'demon', 'summon'], [M.imp()]);
I('curse-cloud', 'Curse Cloud', 'shadow', ['curse', 'cloud', 'area'], [at(M.cloudPuffs({ m: 'shadow' }), { s: 0.96 }), at(M.spiralGlyph({ m: 'violet' }), { s: 0.56 })]);
I('dark-wave', 'Dark Wave', 'shadow', ['wave', 'cone'], [M.wave({ m: 'shadow', foam: 'violet' })]);
I('shadow-nova', 'Shadow Nova', 'shadow', ['nova', 'around'], [M.ringFx({ m: 'shadow', r1: 47, r2: 36 }), C(50, 50, 22, 'void'), M.sparks({ m: 'violet', pts: [[50, 50]], s: 0.4 })]);
I('terror', 'Terror', 'shadow', ['fear', 'ghost'], [M.ghostFace({ m: 'smoke' })]);
I('blood-pact', 'Blood Pact', 'blood', ['blood', 'pact', 'buff'], [M.ringFx({ m: 'blood', r1: 46, r2: 39 }), at(M.drop({ m: 'blood' }), { s: 0.62, x: 44, y: 54 }), diag(M.dagger(), { s: 0.5, x: 70, y: 36 })]);
I('demon-gate', 'Demon Gate', 'shadow', ['portal', 'demon', 'summon'], [M.portal({ arch: 'stone', inside: 'fire' }), E(42, 56, 5, 3, 'yellow', 15), E(58, 56, 5, 3, 'yellow', -15)]);
I('dark-star', 'Dark Star', 'shadow', ['star', 'void', 'area'], [M.eclipse({ m: 'void', corona: 'shadow' }), at(M.star5({ m: 'violet' }), { s: 0.36 })]);
I('shadow-slash', 'Shadow Slash', 'shadow', ['slash', 'claw'], [[0, 1, 2].map(i => P(`M${18 + i * 18} 14Q${44 + i * 16} 48 ${32 + i * 16} 88Q${36 + i * 14} 48 ${18 + i * 18} 14Z`, 'shadow'))]);
I('shadow-leap', 'Shadow Leap', 'shadow', ['leap', 'shadow'], [M.arcUp({ m: 'shadow' }), at(M.hood(), { s: 0.5, x: 68, y: 60 })]);
I('darkness', 'Darkness', 'shadow', ['dark', 'blind', 'around'], [M.eclipse({ m: 'void', corona: 'violet' })]);
I('shadow-dash', 'Shadow Dash', 'shadow', ['dash', 'shadow'], [M.speed({ m: 'shadow' }), at(M.moon({ m: 'shadow' }), { s: 0.7, x: 62 })]);
I('shadow-clones', 'Shadow Clones', 'shadow', ['clones', 'copies', 'summon'], [at(M.hood({ m: 'shadow' }), { s: 0.62, x: 26, y: 58 }), at(M.hood({ m: 'shadow' }), { s: 0.62, x: 74, y: 58 }), at(M.hood({ m: 'arcane', eye: 'white' }), { s: 0.8, y: 50 })]);
I('shadow-army', 'Shadow Army', 'shadow', ['army', 'many', 'summon'], [[[24, 38], [50, 32], [76, 38]].map(([x, y]) => at(M.hood({ m: 'void' }), { s: 0.44, x, y })), [[34, 68], [66, 68]].map(([x, y]) => at(M.hood({ m: 'shadow', eye: 'white' }), { s: 0.6, x, y }))]);
I('night-strike', 'Night Strike', 'shadow', ['night', 'dagger', 'leap'], [at(M.moon({ m: 'star' }), { s: 0.9, x: 44 }), diag(M.dagger({ blade: 'shadow' }), { s: 0.86, x: 62, y: 50 })]);
I('death-mark', 'Death Mark', 'shadow', ['mark', 'target', 'curse'], [M.ringFx({ m: 'shadow', r1: 44, r2: 36 }), S('M50 2V20M50 80V98M2 50H20M80 50H98', 'shadow', 6), at(M.skull({ m: 'violet' }), { s: 0.52 })]);
I('death-sentence', 'Death Sentence', 'shadow', ['execute', 'grave'], [at(M.tombstone({ m: 'stone' }), { s: 0.9, y: 46 }), diag(M.dagger({ blade: 'shadow' }), { s: 0.66, x: 30, y: 72, r: -45 }), diag(M.dagger({ blade: 'shadow' }), { s: 0.66, x: 70, y: 72, r: 45 })]);

// ============================================================ bone and death
I('bone-spikes', 'Bone Spikes', 'bone', ['bone', 'spikes', 'ground'], [M.ground({ m: 'dark', y: 86, rx: 42, ry: 8 }), [[26, 66, -14, 0.5], [74, 66, 14, 0.5], [50, 52, 0, 0.78]].map(([x, y, r, s]) => at(P('M40 92Q44 40 60 6Q58 50 60 92Z', 'bone'), { x, y, r, s }))]);
I('raise-skeleton', 'Raise Skeleton', 'bone', ['skeleton', 'summon', 'raise'], [M.ground({ m: 'leather', y: 86, rx: 40, ry: 9 }), at(M.chevrons({ m: 'green' }), { s: 0.5, y: 76 }), at(M.skull(), { s: 0.7, y: 38 })]);
I('bone-spear', 'Bone Spear', 'bone', ['bone', 'spear', 'line'], [at(P('M44 94Q46 40 50 4Q54 40 56 94Z', 'bone'), { r: 45, s: 0.98 }), at(M.bone(), { s: 0.34, x: 28, y: 72, r: 45 })]);
I('corpse-explosion', 'Corpse Explosion', 'bone', ['explode', 'corpse', 'area'], [M.burst({ m: 'blood', n: 12, ro: 48, ri: 28 }), at(M.ribcage(), { s: 0.62 })]);
I('bone-nova', 'Bone Nova', 'bone', ['bones', 'nova', 'around'], [[0, 60, 120, 180, 240, 300].map(r => at(M.bone(), { s: 0.4, r, x: 50 + Math.cos(r * Math.PI / 180) * 32, y: 50 + Math.sin(r * Math.PI / 180) * 32 })), at(M.skull(), { s: 0.44 })]);
I('grasping-dead', 'Grasping Dead', 'bone', ['hands', 'grave', 'snare'], [M.ground({ m: 'leather', y: 88, rx: 44, ry: 9 }), at(M.skeletalHand(), { s: 0.62, x: 30, y: 58, r: -12 }), at(M.skeletalHand(), { s: 0.7, x: 66, y: 52, r: 10, fx: true })]);
I('bone-armour', 'Bone Armour', 'bone', ['bone', 'ward', 'armour'], [at(M.shield({ face: 'iron', boss: 'none' }), {}), at(M.ribcage(), { s: 0.66, y: 46 })]);
I('grave-army', 'Grave Army', 'bone', ['graves', 'summon', 'army'], [at(M.tombstone(), { s: 0.5, x: 24, y: 62 }), at(M.tombstone(), { s: 0.5, x: 76, y: 62 }), at(M.tombstone({ m: 'bone' }), { s: 0.66, y: 46 }), M.ground({ m: 'leather', y: 90, rx: 46, ry: 7 })]);
I('death-wave', 'Death Wave', 'bone', ['scythe', 'wave', 'around'], [M.swoosh({ m: 'green', bow: 30, w: 8 }), at(M.scythe(), { s: 0.84, r: 20 })]);

// ============================================================ blood and rage
I('wild-swing', 'Wild Swing', 'blood', ['axe', 'swing'], [P('M8 64Q20 14 84 12Q40 28 24 76Z', 'white'), P('M16 86Q60 90 92 46Q66 76 30 74Z', 'blood'), diag(M.axe(), { s: 0.7, x: 54, y: 50 })]);
I('savage-leap', 'Savage Leap', 'blood', ['leap', 'axe'], [M.arcUp({ m: 'blood' }), at(M.axe(), { s: 0.6, x: 66, y: 58, r: 30 })]);
I('rampage', 'Rampage', 'blood', ['rage', 'fists', 'around'], [M.burst({ m: 'blood', n: 8, ro: 47, ri: 30 }), at(M.fist(), { s: 0.56, x: 34, y: 50, r: -20 }), at(M.fist(), { s: 0.56, x: 66, y: 50, r: 20, fx: true })]);
I('bull-rush', 'Bull Rush', 'blood', ['bull', 'dash'], [M.speed({ m: 'white' }), at(M.bullHead(), { s: 0.76, x: 60 })]);
I('blood-frenzy', 'Blood Frenzy', 'blood', ['blood', 'frenzy', 'buff'], [at(M.drop({ m: 'blood' }), { s: 0.62, y: 50 }), at(M.drop({ m: 'blood' }), { s: 0.34, x: 22, y: 34, r: -20 }), at(M.drop({ m: 'blood' }), { s: 0.34, x: 78, y: 34, r: 20 }), E(42, 60, 4, 3, 'yellow', 20), E(58, 60, 4, 3, 'yellow', -20)]);
I('battle-roar', 'Battle Roar', 'blood', ['roar', 'helm', 'around'], [M.soundArcs({ m: 'blood', x: 30 }).map(p => at(p, { s: 1 })), at(M.helmetHorned(), { s: 0.7, x: 40 })]);
I('earth-splitter', 'Earth Splitter', 'physical', ['axe', 'crack', 'line'], [P('M50 60L40 98H60Z', 'dark'), at(M.crack({ m: 'lava' }), { s: 0.9, y: 74 }), at(M.axe(), { s: 0.64, r: 180, y: 34, fx: true })]);
I('blood-storm', 'Blood Storm', 'blood', ['blood', 'spin', 'around'], [M.spin({ m: 'blood', r: 42 }), [0, 120, 240].map(r => at(M.drop({ m: 'blood' }), { s: 0.24, x: 50 + Math.cos(r * Math.PI / 180) * 18, y: 50 + Math.sin(r * Math.PI / 180) * 18 }))]);

// ============================================================ physical: monk, duelist, bladesworn, tinkers
I('palm-strike', 'Palm Strike', 'physical', ['palm', 'strike'], [M.impact({ m: 'white', x: 50, y: 22, r: 22 }), at(M.palm(), { s: 0.84, y: 56 })]);
I('spinning-kick', 'Spinning Kick', 'physical', ['kick', 'spin', 'around'], [M.spin({ m: 'white', r: 43 }), at(M.boot(), { s: 0.72, r: -60 })]);
I('flying-kick', 'Flying Kick', 'physical', ['kick', 'leap'], [at(M.speed(), { r: -45, x: 40, y: 60 }), at(M.boot(), { s: 0.74, r: -45, x: 58, y: 44 })]);
I('rushing-fist', 'Rushing Fist', 'physical', ['fist', 'dash'], [M.speed(), at(M.fist(), { s: 0.74, r: 90, x: 62 })]);
I('staff-sweep', 'Staff Sweep', 'physical', ['staff', 'sweep'], [M.swoosh({ m: 'white', bow: -24, w: 9 }), at(P('M6 44H94V56H6Z', 'wood'), { r: -30 }), at([P('M6 44H20V56H6Z', 'gold'), P('M80 44H94V56H80Z', 'gold')], { r: -30 })]);
I('inner-speed', 'Inner Speed', 'physical', ['speed', 'buff', 'wing'], [at(M.boot({ m: 'leather' }), { s: 0.7, x: 56, y: 56 }), at(M.wing({ m: 'cloud' }), { s: 0.5, x: 34, y: 34, fx: true })]);
I('earth-stomp', 'Earth Stomp', 'physical', ['stomp', 'ground', 'around'], [M.ground({ m: 'stone', y: 80, rx: 46, ry: 12 }), M.crack({ m: 'dark' }).map(p => at(p, { y: 80, s: 0.9 })), at(M.boot(), { s: 0.62, y: 40 })]);
I('hundred-fists', 'Hundred Fists', 'physical', ['fists', 'flurry'], [at(M.fist(), { s: 0.46, x: 30, y: 30 }), at(M.fist(), { s: 0.46, x: 70, y: 30 }), at(M.fist(), { s: 0.46, x: 30, y: 72 }), at(M.fist(), { s: 0.46, x: 70, y: 72 }), at(M.fist(), { s: 0.56, x: 50, y: 50 })]);
I('thunder-kick', 'Thunder Kick', 'lightning', ['kick', 'bolt', 'leap'], [at(M.bolt(), { s: 0.56, x: 30, y: 40, r: -20 }), at(M.boot(), { s: 0.66, r: -45, x: 60, y: 56 })]);
I('flurry', 'Flurry', 'physical', ['thrusts', 'rapier'], [[-20, 0, 20].map(dx => at(M.rapier(), { s: 0.7, r: 45, x: 50 + dx, y: 50 - dx }))]);
I('lunge', 'Lunge', 'physical', ['lunge', 'dash', 'rapier'], [M.speed(), at(M.rapier(), { s: 0.84, r: 90, x: 58 })]);
I('blade-dance', 'Blade Dance', 'physical', ['dance', 'spin', 'around'], [M.spin({ m: 'white', r: 42 }), at(M.rapier(), { s: 0.66, r: 45 }), at(M.rapier(), { s: 0.66, r: -45 })]);
I('disarm', 'Disarming Strike', 'physical', ['disarm'], [S('M40 26Q54 8 72 14', 'white', 5), at(M.sword(), { s: 0.62, r: 60, x: 70, y: 32 }), diag(M.rapier(), { s: 0.74, x: 36, y: 62 })]);
I('grand-flourish', 'Grand Flourish', 'physical', ['flourish', 'around'], [S('M14 72Q14 30 50 30Q84 30 80 56Q76 74 58 70Q44 66 50 52', 'gold', 6), diag(M.rapier(), { s: 0.62, x: 60, y: 46 }), M.sparks({ m: 'gold', pts: [[20, 20], [84, 82]], s: 0.24 })]);
I('deadly-lunge', 'Deadly Lunge', 'blood', ['lunge', 'kill', 'dash'], [M.speed({ m: 'blood' }), at(M.rapier({ blade: 'silver' }), { s: 0.8, r: 90, x: 58 }), at(M.drop({ m: 'blood' }), { s: 0.2, x: 90, y: 62 })]);
I('perfect-cut', 'Perfect Cut', 'physical', ['cut', 'katana'], [P('M4 92L92 4L98 10L10 98Z', 'white'), at(M.katana(), { s: 0.86, r: -30, x: 36, y: 46 })]);
I('sweeping-blow', 'Sweeping Blow', 'physical', ['sweep', 'around'], [P('M6 60Q50 96 94 60Q50 80 6 60Z', 'white'), at(M.greatsword(), { s: 0.7, r: 90, y: 46 })]);
I('rising-slash', 'Rising Slash', 'physical', ['slash', 'up', 'line'], [P('M80 92Q16 72 28 6Q32 60 88 82Z', 'white'), at(M.katana(), { s: 0.9, x: 58, y: 48 })]);
I('hundred-cuts', 'Hundred Cuts', 'physical', ['cuts', 'flurry'], [S('M16 24L84 76M16 76L84 24M50 8V92', 'white', 7), at(M.katana(), { s: 0.5, r: 45, x: 74, y: 72 })]);
I('battle-stance', 'Battle Stance', 'physical', ['stance', 'buff'], [M.ground({ m: 'stone', y: 84, rx: 34, ry: 9 }), at(M.greatsword(), { s: 0.86, r: 180, y: 44 })]);
I('final-blow', 'Final Blow', 'physical', ['execute', 'strike'], [M.burst({ m: 'red', n: 8, ro: 34, ri: 14, y: 76 }), at(M.greatsword({ blade: 'steel' }), { s: 0.78, r: 180, y: 38 })]);
I('whirling-steel', 'Whirling Steel', 'physical', ['spin', 'blades', 'around'], [[0, 120, 240].map(r => at(P('M50 50Q30 30 46 6Q70 22 50 50Z', 'steel'), { r })), C(50, 50, 9, 'gold')]);
I('scatter-shot', 'Scatter Shot', 'physical', ['spread', 'crossbow'], [at(M.crossbow(), { s: 0.7, r: 45, x: 36, y: 64 }), [[66, 22], [80, 40], [56, 34], [84, 18]].map(([x, y]) => C(x, y, 5, 'iron'))]);
I('iron-net', 'Iron Net', 'physical', ['net', 'snare'], [M.net()]);
I('chain-hook', 'Chain Hook', 'physical', ['hook', 'pull', 'line'], [M.chainLinks({ n: 3 }).map(p => at(p, { s: 0.9, x: 38, y: 62 })), at(M.hook(), { s: 0.78, x: 68, y: 34, r: -30 })]);
I('combat-roll', 'Combat Roll', 'physical', ['roll', 'dodge'], [S(arc(50, 46, 28, 140, 400), 'white', 8), P('M36 72L22 74L28 60Z', 'white'), M.dust()]);
I('bolt-storm', 'Bolt Storm', 'physical', ['bolts', 'rain', 'area'], [[[30, 34, 0.5], [70, 28, 0.5], [50, 64, 0.58]].map(([x, y, s]) => at(M.quarrel(), { s, r: 160, x, y }))]);
I('clockwork-bolt', 'Clockwork Bolt', 'tech', ['gear', 'bolt'], [at(M.gear(), { s: 0.6, x: 36, y: 62 }), at(M.quarrel({ tip: 'steel' }), { s: 0.7, r: 45, x: 62, y: 38 })]);
I('sentry-turret', 'Deploy Sentry', 'tech', ['turret', 'summon'], [M.turret()]);
I('junk-toss', 'Junk Toss', 'tech', ['scrap', 'throw'], [at(M.gear({ m: 'iron' }), { s: 0.56, x: 32, y: 66 }), at(M.wrench(), { s: 0.86, x: 58, y: 42 })]);

I('storm-volley', 'Storm Volley', 'lightning', ['arrows', 'bolt', 'area'], [at(M.arrow({ tip: 'bolt', fletch: 'storm' }), { s: 0.56, r: 160, x: 32, y: 44 }), at(M.arrow({ tip: 'bolt', fletch: 'storm' }), { s: 0.56, r: 160, x: 62, y: 36 }), at(M.bolt(), { s: 0.36, x: 72, y: 76 })]);
I('finishing-cut', 'Finishing Cut', 'blood', ['execute', 'cross', 'slash'], [S('M16 16L84 84M84 16L16 84', 'blood', 10), diag(M.dagger(), { s: 0.56, x: 66, y: 66 })]);
I('silent-leap', 'Silent Leap', 'physical', ['leap', 'quiet'], [M.arcUp({ m: 'white' }), at(P('M20 86Q30 40 70 14Q74 44 50 66Q40 74 20 86Z', 'cloud'), { s: 0.8, x: 62, y: 60 })]);

// ============================================================ star
I('star-dart', 'Star Dart', 'star', ['star', 'bolt'], [P('M48 46L8 86L28 62L10 64L40 38Z', 'star'), at(M.sparkle({ m: 'star', r: 42 }), { s: 0.72, x: 62, y: 38, r: 20 })]);
I('falling-star', 'Called Star', 'star', ['star', 'fall', 'area'], [P('M40 50L6 6L54 34Z', 'star'), at(M.star5({ m: 'gold' }), { s: 0.7, x: 58, y: 56 })]);
I('star-slash', 'Starcut', 'star', ['slash', 'star'], [M.swoosh({ m: 'star', bow: 28, w: 9 }), at(M.star5({ m: 'white' }), { s: 0.36, x: 72, y: 30 }), at(M.star5({ m: 'gold' }), { s: 0.26, x: 30, y: 72 })]);
I('comet-rush', 'Comet Rush', 'star', ['comet', 'dash'], [M.speed({ m: 'star' }), at(M.comet(), { s: 0.9, r: 45, x: 58 })]);

export const LIBRARY = L;
export { MAT };
