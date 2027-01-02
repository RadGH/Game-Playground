// The two ways to play beside the story: jobs from a notice board (a place, something to do there, often a catch) and the pits (wave after wave, a boon between them).
import { goldOf, foeXp } from '../sim/scale.js';
// ---- places a job can be in: an area of the story, smaller, always a new one. k = how much of its size and its packs
export const PLACES = {
  oldroad: { name: 'The Back Road', k: .6, kh: .88, packs: .62, act: 1, say: 'Nobody has asked about this road for a while. That is usually when you should.' }, burialfield: { name: 'A Forgotten Graveyard', k: .74, act: 1, say: 'The names have worn off the stones. The people under them have not.' }, crypt1: { name: 'A Small Crypt', k: .78, act: 1, say: 'Somebody left the door open. From below.' },
  causeway: { name: 'The Eel Path', k: .6, kh: .84, packs: .58, act: 2, say: 'Two planks wide. Three in the good places.' }, netherwick: { name: 'A Sunken Hamlet', k: .74, act: 2, say: 'Six chimneys. One of them is smoking.' }, sluice1: { name: 'An Old Pump House', k: .78, act: 2, say: 'It pumps. Nobody knows where to.' },
  coldstair: { name: 'A Mountain Pass', k: 1, packs: .62, act: 3, say: 'The carriers stopped coming over. Their sledges did not.' }, glasslake: { name: 'A Frozen Bay', k: .76, act: 3, say: 'Keep to the white. The dark places are thin.' }, hall1: { name: 'A Guard House', k: .76, act: 3, say: 'The fire is out, the table is laid and the guard is changing.' },
};
// ---- what there is to do. todo = the line on the right of the screen, n = how many
export const TASKS = {
  cull: { name: 'Thin Them Out', pic: 'hack', what: 'Kill two thirds of everything that walks there', todo: 'Put them down' },
  hunt: { name: 'Three Names', pic: 'mark', what: 'Find three leaders and end them. Your map shows where they are', todo: 'End the three leaders', n: 3 },
  champion: { name: 'One Big One', pic: 'giant', what: 'Kill one champion with four powers and everybody who walks with it', todo: 'Kill the champion', n: 1, pay: .1 },
  boxes: { name: 'Lost Strongboxes', pic: 'gold', what: 'Open four strongboxes. What is in them is yours', todo: 'Open the strongboxes', n: 4, pay: -.1 },
  hold: { name: 'Hold This Spot', pic: 'hallow', what: 'Stand in the ring for 90 seconds while they come from all sides', todo: 'Stay in the ring', n: 90, pay: .15 },
};
// ---- the catch, and what it is worth
export const TWISTED = {
  none: { name: '', what: '', pay: 0, w: 3 }, quick: { name: 'Restless', what: 'Enemies move and strike a fifth faster', pay: .25, w: 1 }, tough: { name: 'Thick-skinned', what: 'Enemies have half again as much life', pay: .25, w: 1 }, cruel: { name: 'Cruel', what: 'Enemies strike a third harder', pay: .3, w: 1 }, many: { name: 'Crowded', what: 'Half again as many enemies', pay: .2, w: 1 }, lords: { name: 'Well-led', what: 'Twice as many leaders', pay: .35, w: 1 }, blast: { name: 'Short Fuse', what: 'Every enemy explodes a moment after it dies', pay: .35, w: .8 }, glass: { name: 'Glass and Knives', what: 'Enemies have a third less life and strike half again as hard', pay: .25, w: .8 },
};
const ID = /^job-([a-z0-9]+)-([a-z]+)-([a-z]+)-(\d{1,3})-([a-z0-9]{1,8})$/, made = new Map();
export const jobId = j => `job-${j.place}-${j.task}-${j.twist}-${j.lvl}-${j.n}`;
// An area from nothing but its name, the same in the page and on the server. all = the areas of the story
export function jobArea(id, all) {
  if (typeof id !== 'string' || !id.startsWith('job-')) return undefined; if (made.has(id)) return made.get(id); const m = ID.exec(id); if (!m) return undefined; const [, place, task, twist, l] = m, lvl = +l, p = Object.hasOwn(PLACES, place) && PLACES[place]; if (!p || !Object.hasOwn(TASKS, task) || !Object.hasOwn(TWISTED, twist) || lvl < 1 || lvl > 110) return undefined;
  const A = all[place], k = p.k, q = (p.packs ?? k * k * 1.15) * (twist === 'many' ? 1.45 : 1), lords = twist === 'lords' ? 2 : 1, tiled = A.kind === 'crypt';
  const a = { ...A, id, of: place, name: p.name, say: p.say, size: k === 1 ? A.size : A.size.map((v, i) => Math.round(v * (i ? p.kh ?? k : k) / 4) * 4), lvl: [lvl, lvl + (lvl > 3 ? 1 : 0)], packs: Math.round(A.packs * q), rares: Math.max(1, Math.round(A.rares * k * .7)) * lords, magics: Math.round(A.magics * k * lords), chests: Math.max(3, Math.round(A.chests * .5)), shrines: 1, boss: undefined, last: undefined, floor: undefined, exits: tiled ? ['out'] : ['out', 'end'], job: { place, task, twist, lvl } };
  if (made.size > 400) made.clear(); made.set(id, a); return a;
}
// what a job pays everybody who did it: on top of a choice of three things
export function payOf(j) { const k = 1 + TWISTED[j.twist].pay + (TASKS[j.task].pay ?? 0); return { gold: Math.round(goldOf(j.lvl) * 45 * k / 5) * 5, xp: Math.round(foeXp(j.lvl) * 42 * k), shards: k > 1.3 ? 3 : k > 1.15 ? 2 : 1 }; }

// ---- the pits
export const PITS = { pit1: { act: 1, what: 'Under the crypt, where the bell was poured. The dead come in through four doors.' }, pit2: { act: 2, what: 'The settling basin under the sluice. It is dry now. Mostly.' }, pit3: { act: 3, what: 'Where the King’s guard practised on each other.' } };
// what a wave can be. amount = against an ordinary wave
export const WAVES = { mixed: { say: 'A bit of everything', n: 1 }, swarm: { say: 'Small ones. A lot of them', n: 1.75 }, far: { say: 'These shoot back', n: .85 }, magic: { say: 'Somebody has been feeding them', n: .7 }, heavy: { say: 'The floor shakes', n: .45 }, lords: { say: 'Leaders', n: .55 }, boss: { say: 'The crowd goes quiet', n: .35 } };
// a boon lasts until you leave the pit. v = what it gives in its three strengths; text(v) says it; mods(v, power) go into the numbers of the hero
const P = v => Math.round(v * 1000) / 10 + '%', inc = (s, t, k) => v => [{ s, op: 'inc', v, t, k }], more = s => v => [{ s, op: 'more', v }], add = s => v => [{ s, op: 'add', v }], RAISE = ['necromancer', 'druid', 'warlock', 'engineer'];
export const STRENGTH = ['magic', 'rare', 'legendary'];
export const BOONS = {
  might: { name: 'Heavy Hand', pic: 'strength', v: [.12, .2, .32], text: v => `Everything you do deals ${P(v)} more damage`, mods: v => [...more('dmg')(v), ...more('minion.dmg')(v)], w: 1.5 }, haste: { name: 'Quick Hands', pic: 'haste', v: [.12, .2, .3], text: v => `You cast and strike ${P(v)} faster`, mods: inc('cast'), w: 1.2 }, life: { name: 'Second Breakfast', pic: 'heart', v: [.12, .2, .32], text: v => `${P(v)} more life`, mods: more('life'), w: 1.3 },
  armor: { name: 'Borrowed Plate', pic: 'guard', v: [.3, .5, .8], text: v => `${P(v)} more armour`, mods: more('armor') }, crit: { name: 'Soft Spots', pic: 'crit', v: [.05, .08, .13], text: v => `+${P(v)} chance to strike critically`, mods: add('crit') }, critx: { name: 'Where It Hurts', pic: 'vision', v: [.35, .6, .95], text: v => `Critical strikes deal ${P(v)} more`, mods: add('critx') },
  area: { name: 'Elbow Room', pic: 'nova', v: [.14, .22, .35], text: v => `Everything with a size is ${P(v)} bigger`, mods: inc('area') }, regen: { name: 'Clear Water', pic: 'regen', v: [.35, .6, 1], text: v => `Mana comes back ${P(v)} faster`, mods: inc('manaRegen') }, cost: { name: 'Short Words', pic: 'flow', v: [.12, .2, .3], text: v => `Skills cost ${P(v)} less mana`, mods: v => inc('cost')(-v) },
  leech: { name: 'Thirst', pic: 'drain', v: [.008, .013, .022], text: v => `${P(v)} of the damage you deal comes back as life`, mods: add('leech') }, feed: { name: 'Waste Not', pic: 'heal', v: [.015, .025, .04], text: v => `Every enemy you kill heals ${P(v)} of your life`, mods: add('killHeal') }, move: { name: 'Light Boots', pic: 'speed', v: [.08, .13, .2], text: v => `You walk ${P(v)} faster`, mods: inc('move') },
  dodge: { name: 'Not There', pic: 'dodge', v: [.18, .28, .42], text: v => `Your dodge is ready ${P(v)} sooner`, mods: v => inc('dodgeWait')(-v) }, res: { name: 'Thick Coat', pic: 'shield', v: [.1, .16, .26], text: v => `+${P(v)} to all resistances`, mods: add('res.all') }, ward: { name: 'Blessed on the Way In', pic: 'armor', v: [.08, .13, .22], text: v => `A barrier worth ${P(v)} of your life`, mods: add('barrier') },
  flask: { name: 'Deep Pockets', pic: 'potion', v: [1, 2, 3], text: v => `${v} more ${v > 1 ? 'potions' : 'potion'}, and each heals ${P(v * .12)} more`, mods: v => [...add('potions')(v), ...inc('potionPower')(v * .12)] }, rank: { name: 'The Long Version', pic: 'book', v: [0, 1, 2], text: v => `+${v} to all your skills`, mods: add('rank'), from: 1, w: .7 }, shots: { name: 'One for Luck', pic: 'volley', v: [0, 0, 1], text: () => 'Everything you throw or shoot is one more', mods: add('proj'), from: 2, w: .9 },
  ult: { name: 'Once More', pic: 'sky', v: [.15, .25, .38], text: v => `Your strongest skill is ready ${P(v)} sooner`, mods: v => inc('wait')(-v) }, rush: { name: 'On a Roll', pic: 'winds', v: [.03, .05, .08], text: v => `Every enemy you kill makes you ${P(v)} faster for 5 s, up to five times`, mods: v => [{ f: 'killHaste', v }], once: 1 }, thorns: { name: 'Hedge', pic: 'thorns', v: [.8, 1.4, 2.4], text: (v, p) => `Whoever hits you takes ${Math.round(v * p)} damage`, mods: (v, p) => add('thorns')(Math.round(v * p)) },
  spread: { name: 'Dry Grass', pic: 'burn', v: [0, 3, 4.5], text: v => `When a burning enemy dies, the fire jumps to everybody within ${v} m`, mods: v => [{ f: 'fireSpread', v }], from: 1, once: 1, cls: ['sorcerer', 'warlock', 'engineer'] }, crowd: { name: 'Bring Friends', pic: 'servants', v: [.25, .4, .65], text: v => `Whoever fights for you has ${P(v)} more life and deals ${P(v)} more damage`, mods: v => [...more('minion.life')(v), ...more('minion.dmg')(v)], cls: RAISE, w: 1.3 }, room: { name: 'One More Chair', pic: 'call', v: [0, 0, 1], text: () => 'One more of everybody who fights for you', mods: v => [{ s: 'minion.max', op: 'add', v, many: 1 }], from: 2, cls: RAISE },
};
export const boonMods = (l, power) => l.map(([k, s]) => ({ mods: BOONS[k].mods(BOONS[k].v[s], power) }));
