// Who walks the moor and the crypt. life, dmg, xp are shares of the level's normal. model ids live in assets/models/manifest.json.
// kind: how it thinks (js/sim/brain.js). wind = seconds from the start of a blow until it lands, rest = pause after it.
export const MONSTERS = {
  shambler: { name: 'Shambler', model: 'wretch', life: 1, dmg: 1, speed: 2.4, r: .4, kind: 'melee', reach: 1.5, wind: .55, rest: 1, xp: 1 },
  bonewalker: { name: 'Bone Walker', model: 'skeleton', life: .8, dmg: 1, speed: 3.3, r: .38, kind: 'melee', reach: 1.5, wind: .4, rest: .8, xp: 1, bones: 1 },
  boneshot: { name: 'Bone Archer', model: 'skeleton-archer', life: .6, dmg: .8, speed: 2.8, r: .38, kind: 'archer', range: 12, keep: 6, wind: .6, rest: 1.4, bolt: { speed: 13, r: .3, look: 'arrow' }, xp: 1.1, bones: 1 },
  graverat: { name: 'Grave Rat', model: 'rat', life: .35, dmg: .5, speed: 5, r: .3, kind: 'melee', reach: 1.1, wind: .28, rest: .7, xp: .45, pack: 6 },
  hound: { name: 'Moor Hound', model: 'hound', life: .7, dmg: .9, speed: 6, r: .45, kind: 'charger', reach: 1.5, dash: 7, wind: .45, rest: 1.3, xp: 1 },
  crow: { name: 'Carrion Crow', model: 'crow', life: .3, dmg: .5, speed: 5.5, r: .3, kind: 'melee', reach: 1.1, fly: 1, wind: .3, rest: 1, xp: .5 },
  candleman: { name: 'Candle Monk', model: 'dark-monk', life: .8, dmg: 1, speed: 2.6, r: .4, kind: 'caster', range: 11, keep: 6, wind: .8, rest: 2, spell: 'firepatch', dtype: 'fire', xp: 1.5 },
  bloater: { name: 'Bloated One', model: 'bloater', life: 1.6, dmg: 1.9, speed: 2, r: .6, kind: 'bomber', reach: 1.8, wind: .9, blast: 3, dtype: 'poison', xp: 1.4 },
  gravedigger: { name: 'Gravedigger', model: 'brute', life: 3.2, dmg: 1.8, speed: 2.5, r: .65, kind: 'slammer', reach: 2.6, wind: .9, rest: 1.5, blast: 2.4, xp: 3 },
  shade: { name: 'Cold Shade', model: 'wraith', life: .9, dmg: 1, speed: 3.6, r: .4, kind: 'melee', reach: 1.6, fly: 1, wind: .5, rest: 1, dtype: 'cold', ghost: 1, chill: 1, xp: 1.5 },
  bonepriest: { name: 'Bone Priest', model: 'bone-priest', life: 1.4, dmg: .9, speed: 2.4, r: .42, kind: 'raiser', range: 12, keep: 7, wind: 1, rest: 3, raises: 'bonewalker', xp: 2.5, bones: 1 },
  shield: { name: 'Crypt Guard', model: 'skeleton-guard', life: 2, dmg: 1.2, speed: 2.4, r: .48, kind: 'melee', reach: 1.7, wind: .6, rest: 1.1, front: .6, xp: 1.8, bones: 1 },
  bellwarden: { name: 'The Bell Warden', model: 'bell-warden', life: 46, dmg: 2.2, speed: 2.8, r: 1.3, kind: 'boss', boss: 1, reach: 3.6, wind: .9, rest: 1, xp: 60, bones: 1 },
  // minions and hired help use the same table
  hawk: { name: 'Hawk', model: 'hawk', life: 1, dmg: 1, speed: 9.5, r: .25, kind: 'minion', reach: 1.3, wind: .25, rest: .9, mine: 1, fly: 1, sky: 1 },
  twin: { name: 'Shadow Twin', hero: 1, life: 1, dmg: 1, speed: 7.5, r: .32, kind: 'minion', reach: 1.5, wind: .14, rest: .28, mine: 1, sky: 1 },
  packwolf: { name: 'Wolf', model: 'wolf', life: .9, dmg: 1, speed: 7.2, r: .4, kind: 'minion', reach: 1.5, wind: .28, rest: .55, mine: 1 },
  skeleton: { name: 'Skeleton', model: 'servant', life: 1, dmg: 1, speed: 5, r: .36, kind: 'minion', reach: 1.5, wind: .3, rest: .6, mine: 1 }, bowbones: { name: 'Skeleton Archer', model: 'servant-archer', life: .7, dmg: 1, speed: 4.8, r: .36, kind: 'minion', range: 11, keep: 5, wind: .45, rest: .8, bolt: { speed: 18, r: .3, look: 'arrow' }, mine: 1 }, golem: { name: 'Bone Golem', model: 'bone-golem', life: 7, dmg: 1, speed: 4.2, r: .85, kind: 'minion', reach: 2.4, wind: .5, rest: .9, mine: 1 },
  guard: { name: 'Guard', model: 'merc-guard', life: 1, dmg: 1, speed: 5, r: .42, kind: 'minion', reach: 1.7, wind: .35, rest: .7, mine: 1, merc: 1 }, bowman: { name: 'Archer', model: 'merc-archer', life: .7, dmg: 1, speed: 5, r: .4, kind: 'minion', range: 13, keep: 7, wind: .4, rest: .6, bolt: { speed: 22, r: .3, look: 'arrow' }, mine: 1, merc: 1 }, healer: { name: 'Healer', model: 'merc-healer', life: .7, dmg: .7, speed: 5, r: .4, kind: 'minion', range: 11, keep: 7, wind: .5, rest: 1, bolt: { speed: 16, r: .35, look: 'holy' }, heals: 1, mine: 1, merc: 1 },
};
for (const k in MONSTERS) MONSTERS[k].id = k;
// What makes a leader special. Each shows on the nameplate and can be seen on the body.
export const POWERS = {
  fast: { name: 'Swift', what: 'Moves and strikes 40% faster' }, tough: { name: 'Iron Hide', what: 'Takes 35% less damage' }, burning: { name: 'Burning', what: 'Leaves fire where it walks' }, deathblast: { name: 'Last Breath', what: 'Explodes a moment after it dies' }, cold: { name: 'Winter Blood', what: 'Rings of frost' }, storm: { name: 'Storm-touched', what: 'Lightning when it is hit' }, drain: { name: 'Blood-drinker', what: 'Heals from every blow' }, shadow: { name: 'Shadow-step', what: 'Appears beside you' }, split: { name: 'Splitting', what: 'Falls into two when it dies' }, ward: { name: 'Warded', what: 'Nobody near it can be hurt while its barrier stands' }, caller: { name: 'Caller', what: 'Calls others to the fight' }, thorns: { name: 'Thorned', what: 'Throws back a tenth of what you deal' },
};
export const NAMES = { first: ['Old', 'Pale', 'Crooked', 'Hollow', 'Grinning', 'Silent', 'Black', 'Broken', 'Drowned', 'Hungry', 'One-eyed', 'Weeping'], last: ['Aldwin', 'Maud', 'Corbin', 'Gytha', 'Osbert', 'Hesper', 'Tobias', 'Wenna', 'Alaric', 'Ditha', 'Morcant', 'Sabine'], of: ['of the Ditch', 'the Late', 'Six-Graves', 'the Toll-Keeper', 'Rope-Neck', 'the Unpaid', 'of the Low Gate', 'Candle-Eye', 'the Patient', 'Worm-Friend'] };
