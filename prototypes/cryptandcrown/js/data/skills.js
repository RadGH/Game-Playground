// Every skill of the heroes: its numbers, its tags, four upgrades. mult = share of weapon power. Mods: docs/PLAN.md "The stat language".
// ranks: 5, each rank after the first adds `per` (share of the first rank's damage, or of what the skill gives).
// up: { id, name, max, what, mods(rank) }: what = the sentence on the upgrade, {v} = the value now.
import { STEEL } from './skills-steel.js'; import { HUNT } from './skills-hunt.js'; import { SHADE } from './skills-shade.js'; import { BREATH } from './skills-breath.js'; import { WILD } from './skills-wild.js'; import { GEAR } from './skills-gear.js'; import { HELL } from './skills-hell.js';
const P = (v, d = 0) => (v * 100).toFixed(d) + '%';
const up = (id, name, max, what, mods) => ({ id, name, max, what, mods });
export const RANKS = 5;
export const SKILLS = {
  // ---------------------------------------------------------------- Sorcerer
  spark: { cls: 'sorcerer', name: 'Spark', pic: 'spark', lvl: 1, kind: 'bolt', tags: ['lightning', 'spell', 'bolt', 'basic'], dmg: 'lightning', cost: 0, gain: 5, cast: .42, mult: 1, per: .25, speed: 26, range: 17, r: .35, what: 'A quick bolt. Every hit gives mana back.', ups: [
    up('twin', 'Two at Once', 1, () => 'Throws a second Spark', () => [{ s: 'proj', op: 'add', v: 1 }, { s: 'dmg', op: 'more', v: -.25 }]),
    up('sip', 'Deep Breath', 3, r => `${r * 3} more mana from every hit`, r => [{ s: 'gain', op: 'add', v: r * 3 }]),
    up('pass', 'Straight Through', 2, r => `Passes through ${r} ${r > 1 ? 'enemies' : 'enemy'}`, r => [{ s: 'pierce', op: 'add', v: r }]),
    up('jolt', 'Jolt', 3, r => `${P(r * .2)} chance to shock`, r => [{ s: 'ail.shock', op: 'add', v: r * .2 }])] },
  fireball: { cls: 'sorcerer', name: 'Fireball', pic: 'fireball', lvl: 1, kind: 'bolt', tags: ['fire', 'spell', 'bolt', 'area'], dmg: 'fire', cost: 12, cast: .55, mult: 1.9, per: .28, speed: 19, range: 18, r: .45, blast: 2.4, ail: { burn: .35 }, what: 'Bursts where it lands and sets enemies on fire.', ups: [
    up('wide', 'Bigger Blast', 3, r => `${P(r * .25)} wider blast`, r => [{ s: 'area', op: 'inc', v: r * .25 }]),
    up('three', 'Fan of Fire', 2, r => `${r} more ${r > 1 ? 'Fireballs' : 'Fireball'}, each ${P(.2)} weaker`, r => [{ s: 'proj', op: 'add', v: r }, { s: 'dmg', op: 'more', v: -.2 }]),
    up('ground', 'Scorched Ground', 3, r => `The ground burns for 3 s: ${P(r * .25)} of the damage every second`, r => [{ f: 'scorch', v: r * .25 }]),
    up('push', 'Shockwave', 1, () => 'Throws enemies back', () => [{ s: 'knock', op: 'add', v: 3 }])] },
  chain: { cls: 'sorcerer', name: 'Chain Lightning', pic: 'chain', lvl: 2, kind: 'chain', tags: ['lightning', 'spell', 'chain'], dmg: 'lightning', cost: 16, cast: .5, mult: 1.45, per: .25, range: 15, hop: 6.5, chains: 3, fade: .06, ail: { shock: .15 }, what: 'Strikes an enemy and leaps to the next, 3 times.', ups: [
    up('fork', 'Forked', 3, r => `Every leap has ${P(r * .34)} chance to split in two`, r => [{ s: 'forks', op: 'add', v: r * .34 }]),
    up('long', 'Longer Chain', 3, r => `${r * 2} more leaps`, r => [{ s: 'chains', op: 'add', v: r * 2 }]),
    up('back', 'Nothing Lost', 2, r => `Leaps lose ${r > 1 ? 'no damage' : 'half as little damage'}`, r => [{ s: 'fade', op: 'inc', v: -r * .5 }]),
    up('ruin', 'Overload', 2, r => `Shocked enemies burst when they die: ${P(r * .6)} weapon power around them`, r => [{ f: 'overload', v: r * .6 }])] },
  frostnova: { cls: 'sorcerer', name: 'Frost Ring', pic: 'nova', lvl: 3, kind: 'nova', tags: ['cold', 'spell', 'area'], dmg: 'cold', cost: 20, cast: .4, mult: 1.1, per: .25, blast: 4.6, ail: { chill: 1, freeze: .6 }, what: 'A ring of frost bursts from you and freezes what it touches.', ups: [
    up('wide', 'Wide Winter', 3, r => `${P(r * .2)} wider`, r => [{ s: 'area', op: 'inc', v: r * .2 }]),
    up('hold', 'Deep Frost', 3, r => `Frozen ${P(r * .3)} longer`, r => [{ s: 'ailtime', op: 'inc', v: r * .3 }]),
    up('ward', 'Ice Skin', 2, r => `A barrier worth ${P(r * .08)} of your life for every enemy hit, 5 at most`, r => [{ f: 'novaWard', v: r * .08 }]),
    up('again', 'Second Wave', 1, () => 'Comes again after 1 s', () => [{ f: 'echo', v: 1 }])] },
  lance: { cls: 'sorcerer', name: 'Ice Lance', pic: 'lance', lvl: 5, kind: 'bolt', tags: ['cold', 'spell', 'bolt'], dmg: 'cold', cost: 14, cast: .5, mult: 2.5, per: .28, speed: 30, range: 20, r: .4, pierce: 3, ail: { chill: 1 }, what: 'A spear of ice through up to 4 enemies. Frozen enemies take a critical hit for certain.', flags: { shatter: 1 }, ups: [
    up('far', 'No End', 2, r => `Passes through ${r * 3} more enemies`, r => [{ s: 'pierce', op: 'add', v: r * 3 }]),
    up('split', 'Splinters', 3, r => `Splits into ${r + 1} on the first hit`, r => [{ f: 'splinter', v: r + 1 }]),
    up('keen', 'Keen Edge', 3, r => `${P(r * .1)} more critical chance`, r => [{ s: 'crit', op: 'add', v: r * .1 }]),
    up('cheap', 'Cold Blood', 1, () => 'Costs nothing if it kills', () => [{ f: 'refund', v: 1 }])] },
  blink: { cls: 'sorcerer', name: 'Blink', pic: 'blink', lvl: 4, kind: 'blink', tags: ['spell', 'move'], cost: 22, cast: .12, range: 9, mult: 0, per: .12, what: 'You are somewhere else at once, up to 9 m away.', perWhat: 'Costs less', ups: [
    up('bang', 'Loud Exit', 3, r => `Lightning strikes where you stood: ${P(r * .8)} weapon power`, r => [{ f: 'exit', v: r * .8 }]),
    up('haste', 'Running Start', 2, r => `${P(r * .2)} faster for 3 s`, r => [{ f: 'rush', v: r * .2 }]),
    up('calm', 'Out of Reach', 2, r => `A barrier worth ${P(r * .12)} of your life`, r => [{ f: 'blinkWard', v: r * .12 }]),
    up('far', 'Long Step', 1, () => '5 m further', () => [{ s: 'range', op: 'add', v: 5 }])] },
  firewall: { cls: 'sorcerer', name: 'Wall of Fire', pic: 'firewall', lvl: 7, kind: 'wall', tags: ['fire', 'spell', 'area', 'lasting'], dmg: 'fire', cost: 26, cast: .6, mult: .75, per: .28, range: 14, blast: 1.1, length: 7, dur: 6, every: .5, ail: { burn: .2 }, what: 'A burning line across the way for 6 s. Hurts twice a second.', ups: [
    up('long', 'Longer Wall', 2, r => `${r * 3} m longer`, r => [{ s: 'length', op: 'add', v: r * 3 }]),
    up('last', 'Good Wood', 3, r => `Burns ${r * 2} s longer`, r => [{ s: 'dur', op: 'add', v: r * 2 }]),
    up('ring', 'Ring of Fire', 1, () => 'Closes around you as a ring instead', () => [{ f: 'ring', v: 1 }]),
    up('fuel', 'Fuel', 2, r => `Your bolts that pass through it deal ${P(r * .25)} more`, r => [{ f: 'fuel', v: r * .25 }])] },
  orb: { cls: 'sorcerer', name: 'Storm Orb', pic: 'orbs', lvl: 8, kind: 'orb', tags: ['lightning', 'spell', 'lasting'], dmg: 'lightning', cost: 30, cast: .6, mult: .7, per: .25, speed: 4.5, range: 22, reach: 5, every: .35, strikes: 2, ail: { shock: .12 }, what: 'Drifts ahead and strikes 2 enemies near it three times a second.', ups: [
    up('more', 'Busy Orb', 3, r => `Strikes ${r} more at a time`, r => [{ s: 'strikes', op: 'add', v: r }]),
    up('stay', 'Anchor', 1, () => 'Stops where you aim and stays 5 s', () => [{ f: 'anchor', v: 5 }]),
    up('pull', 'Undertow', 2, r => `Draws enemies in, ${r > 1 ? 'strongly' : 'slowly'}`, r => [{ f: 'pull', v: r * 1.4 }]),
    up('two', 'Pair', 1, () => 'Two orbs, each 30% weaker', () => [{ s: 'proj', op: 'add', v: 1 }, { s: 'dmg', op: 'more', v: -.3 }])] },
  iceskin: { cls: 'sorcerer', name: 'Winter Ward', pic: 'shield', lvl: 6, kind: 'aura', tags: ['cold', 'aura'], hold: .3, cast: .5, mult: 0, per: .25, aura: r => [{ s: 'barrier', op: 'add', v: .18 * r }, { f: 'chillTouch', v: 1 }], what: 'Aura: a barrier of ice that grows back out of battle. Who strikes you is chilled.', auraWhat: r => `Barrier worth ${P(.18 * r)} of your life`, ups: [
    up('thorn', 'Brittle', 3, r => `When the barrier breaks it bursts: ${P(r * 1.2)} weapon power`, r => [{ f: 'brittle', v: r * 1.2 }]),
    up('light', 'Light as Frost', 2, r => `Holds back ${P(r * .05)} less mana`, r => [{ s: 'hold', op: 'add', v: -r * .05 }]),
    up('all', 'For Everyone', 1, () => 'Your friends get half of it', () => [{ f: 'share', v: .5 }]),
    up('fast', 'Quick Ice', 2, r => `Grows back ${r * 1} s sooner`, r => [{ f: 'quickWard', v: r }])] },
  meteors: { cls: 'sorcerer', name: 'Falling Stars', pic: 'meteors', lvl: 10, kind: 'rain', ult: true, tags: ['fire', 'spell', 'area'], dmg: 'fire', cost: 0, wait: 45, cast: .8, mult: 4, per: .3, range: 16, field: 6, blast: 3, count: 10, dur: 3.5, ail: { burn: .5 }, knock: 2, what: 'Ten burning stars come down on everything in front of you.', ups: [
    up('more', 'Heavy Sky', 3, r => `${r * 3} more stars`, r => [{ s: 'count', op: 'add', v: r * 3 }]),
    up('hole', 'Craters', 2, r => `Each leaves burning ground: ${P(r * .3)} of the damage every second`, r => [{ f: 'scorch', v: r * .3 }]),
    up('soon', 'Restless Sky', 3, r => `Ready ${r * 5} s sooner`, r => [{ s: 'wait', op: 'add', v: -r * 5 }]),
    up('seek', 'Aimed Stars', 1, () => 'Every star falls on an enemy', () => [{ f: 'seek', v: 1 }])] },

  // ---------------------------------------------------------------- Necromancer
  bonedart: { cls: 'necromancer', name: 'Bone Dart', pic: 'bonedart', lvl: 1, kind: 'bolt', tags: ['physical', 'spell', 'bolt', 'bone', 'basic'], dmg: 'physical', cost: 0, gain: 5, cast: .45, mult: 1.25, per: .25, speed: 24, range: 16, r: .35, what: 'A sharp bone. Every hit gives mana back.', ups: [
    up('mark', 'Marked', 3, r => `Your minions deal ${P(r * .15)} more to whoever it hit last`, r => [{ f: 'mark', v: r * .15 }]),
    up('sip', 'Marrow', 3, r => `${r * 3} more mana from every hit`, r => [{ s: 'gain', op: 'add', v: r * 3 }]),
    up('three', 'Handful', 2, r => `${r} more ${r > 1 ? 'darts' : 'dart'}, each 20% weaker`, r => [{ s: 'proj', op: 'add', v: r }, { s: 'dmg', op: 'more', v: -.2 }]),
    up('cut', 'Jagged', 2, r => `${P(r * .25)} chance to make it bleed`, r => [{ s: 'ail.bleed', op: 'add', v: r * .25 }])] },
  raise: { cls: 'necromancer', name: 'Raise Skeletons', pic: 'servants', lvl: 1, kind: 'raise', tags: ['minion', 'spell'], minion: 'skeleton', max: 3, give: 1, cost: 12, cast: .45, mult: 1.4, per: .25, range: 12, what: 'A skeleton rises and fights in front of you, 3 at most. Near a corpse two rise at once.', ups: [
    up('more', 'Deeper Graves', 3, r => `${r} more at most`, r => [{ s: 'minion.max', op: 'add', v: r }]),
    up('shield', 'Shield Wall', 2, r => `${P(r * .35)} more life, and they draw the enemy`, r => [{ s: 'minion.life', op: 'inc', v: r * .35 }, { f: 'taunt', v: r }]),
    up('bow', 'Old Archers', 1, () => 'Every third one carries a bow', () => [{ f: 'archers', v: 1 }]),
    up('cold', 'Grave Cold', 2, r => `${P(r * .2)} chance to chill, and ${P(r * .15)} cold damage on top`, r => [{ f: 'graveCold', v: r }])] },
  bonespear: { cls: 'necromancer', name: 'Bone Spear', pic: 'bonespear', lvl: 2, kind: 'bolt', tags: ['physical', 'spell', 'bolt', 'bone'], dmg: 'physical', cost: 14, cast: .55, mult: 2.5, per: .28, speed: 24, range: 19, r: .5, pierce: 99, what: 'Goes through everything in its way.', ups: [
    up('wide', 'Broad Spear', 2, r => `${P(r * .35)} wider`, r => [{ s: 'width', op: 'inc', v: r * .35 }]),
    up('ramp', 'Gathering Force', 3, r => `${P(r * .12)} more damage for every enemy it went through`, r => [{ f: 'ramp', v: r * .12 }]),
    up('splint', 'Splinters', 3, r => `${r + 1} splinters fly off at the end`, r => [{ f: 'splinter', v: r + 1 }]),
    up('stick', 'Pinned', 1, () => 'Roots enemies for 1 s', () => [{ f: 'root', v: 1 }])] },
  burst: { cls: 'necromancer', name: 'Corpse Burst', pic: 'burst', lvl: 3, kind: 'burst', tags: ['physical', 'spell', 'area', 'corpse'], dmg: 'physical', cost: 13, cast: .4, mult: 1.3, per: .22, range: 16, blast: 3, share: .12, what: 'A corpse bursts: weapon power and 12% of the life it had.', ups: [
    up('chain', 'One After Another', 3, r => `${r} more ${r > 1 ? 'corpses' : 'corpse'} nearby ${r > 1 ? 'burst' : 'bursts'} too`, r => [{ f: 'moreCorpses', v: r }]),
    up('wide', 'Bigger Mess', 2, r => `${P(r * .22)} wider`, r => [{ s: 'area', op: 'inc', v: r * .22 }]),
    up('fire', 'Grave Gas', 2, r => `${P(r * .3)} of the damage again as poison over 4 s`, r => [{ s: 'ail.poison', op: 'add', v: 1 }, { f: 'gas', v: r * .3 }]),
    up('feed', 'Waste Nothing', 2, r => `Every enemy hit gives back ${P(r * .01, 0)} of your life`, r => [{ f: 'feed', v: r * .01 }])] },
  drain: { cls: 'necromancer', name: 'Life Drain', pic: 'drain', lvl: 5, kind: 'drain', tags: ['shadow', 'spell', 'chain'], dmg: 'shadow', cost: 9, cast: .45, mult: 1.35, per: .25, range: 12, chains: 0, hop: 6, leech: .1, what: 'Pulls the life out of an enemy and gives you a tenth of the damage.', ups: [
    up('two', 'Hungry Hands', 2, r => `${r} more ${r > 1 ? 'enemies' : 'enemy'} at once`, r => [{ s: 'chains', op: 'add', v: r }]),
    up('pack', 'Share the Meal', 2, r => `Minions near you are healed for ${P(r * .5)} of it`, r => [{ f: 'feedPack', v: r * .5 }]),
    up('slow', 'Cold Hands', 1, () => 'Slows by 40%', () => [{ s: 'ail.chill', op: 'add', v: 1 }]),
    up('deep', 'Deep Draught', 3, r => `${P(r * .05)} more of the damage heals you`, r => [{ s: 'leech', op: 'add', v: r * .05 }])] },
  plague: { cls: 'necromancer', name: 'Plague Cloud', pic: 'plague', lvl: 6, kind: 'ground', tags: ['poison', 'spell', 'area', 'lasting'], dmg: 'poison', cost: 22, cast: .55, mult: .5, per: .25, range: 14, blast: 3.4, dur: 6, every: .5, ail: { poison: .5 }, what: 'A sick green cloud for 6 s. It poisons everything inside.', ups: [
    up('creep', 'It Spreads', 2, r => `An enemy that dies poisoned leaves a cloud of its own ${P(r * .3)} of the time`, r => [{ f: 'spread', v: r * .3 }]),
    up('wide', 'Thick Air', 3, r => `${P(r * .2)} wider`, r => [{ s: 'area', op: 'inc', v: r * .2 }]),
    up('weak', 'Sick and Slow', 1, () => 'Slows by 30%', () => [{ f: 'slowGround', v: .3 }]),
    up('walk', 'Follow Me', 1, () => 'The cloud walks with you', () => [{ f: 'follow', v: 1 }])] },
  curse: { cls: 'necromancer', name: 'Curse of Weakness', pic: 'mark', lvl: 4, kind: 'curse', tags: ['shadow', 'curse', 'spell', 'area'], cost: 15, cast: .4, mult: 0, per: .2, range: 16, blast: 5, dur: 8, take: .25, give: .2, what: 'For 8 s enemies take 25% more damage and deal 20% less.', perWhat: 'Stronger curse', ups: [
    up('wide', 'Loud Voice', 2, r => `${P(r * .25)} wider`, r => [{ s: 'area', op: 'inc', v: r * .25 }]),
    up('leech', 'Blood Debt', 2, r => `Whoever hits them heals ${P(r * .02)} of the damage`, r => [{ f: 'debt', v: r * .02 }]),
    up('last', 'Long Memory', 2, r => `${r * 4} s longer`, r => [{ s: 'dur', op: 'add', v: r * 4 }]),
    up('doom', 'Last Words', 2, r => `When one dies, the curse jumps to the nearest enemy and deals ${P(r * .9)} weapon power`, r => [{ f: 'doom', v: r * .9 }])] },
  bonearmor: { cls: 'necromancer', name: 'Bone Armour', pic: 'armor', lvl: 7, kind: 'ward', tags: ['physical', 'bone', 'spell'], dmg: 'physical', cost: 28, cast: .35, mult: 1, per: .25, ward: .25, dur: 12, blast: 2.4, what: 'Bones circle you: a barrier worth 25% of your life. They cut what comes near.', ups: [
    up('thick', 'Thick Bones', 3, r => `${P(r * .3)} stronger barrier`, r => [{ s: 'ward', op: 'inc', v: r * .3 }]),
    up('burst', 'Parting Gift', 2, r => `When it ends it bursts: ${P(r * 1.5)} weapon power`, r => [{ f: 'partBurst', v: r * 1.5 }]),
    up('pack', 'Bones for All', 1, () => 'Your minions get one too', () => [{ f: 'packWard', v: 1 }]),
    up('spin', 'Fast Circle', 2, r => `Cuts ${P(r * .35)} more often`, r => [{ f: 'spin', v: r * .35 }])] },
  golem: { cls: 'necromancer', name: 'Bone Golem', pic: 'golem', lvl: 8, kind: 'raise', tags: ['minion', 'spell', 'bone'], minion: 'golem', max: 1, give: 1, cost: 40, cast: .8, mult: 2.2, per: .28, range: 8, what: 'One great thing made of bones. It stands where it hurts.', ups: [
    up('slam', 'Heavy Fist', 2, r => `Its blows hit everything within ${1.5 + r * .7} m`, r => [{ f: 'golemSlam', v: 1.5 + r * .7 }]),
    up('big', 'More Bones', 3, r => `${P(r * .35)} more life`, r => [{ s: 'minion.life', op: 'inc', v: r * .35 }]),
    up('taunt', 'Ugly', 1, () => 'Enemies near it cannot look away', () => [{ f: 'taunt', v: 3 }]),
    up('fall', 'Falls Apart', 2, r => `When it dies, ${r * 2} skeletons climb out`, r => [{ f: 'hatch', v: r * 2 }])] },
  march: { cls: 'necromancer', name: 'March of the Dead', pic: 'march', lvl: 10, kind: 'march', ult: true, tags: ['minion', 'spell', 'shadow', 'area'], dmg: 'shadow', cost: 0, wait: 50, cast: .9, mult: 1.6, per: .3, range: 14, field: 7, blast: 1.6, count: 26, dur: 7, what: 'For 7 s hands and skulls break out of the ground and tear at everything in front of you.', ups: [
    up('more', 'Mass Grave', 3, r => `${r * 8} more`, r => [{ s: 'count', op: 'add', v: r * 8 }]),
    up('stay', 'Some Stay', 2, r => `${r * 2} skeletons stay for 20 s, above your limit`, r => [{ f: 'stay', v: r * 2 }]),
    up('soon', 'Light Sleepers', 3, r => `Ready ${r * 6} s sooner`, r => [{ s: 'wait', op: 'add', v: -r * 6 }]),
    up('hold', 'Grip', 1, () => 'They hold enemies in place', () => [{ f: 'root', v: 1 }])] },
  ...STEEL, ...HUNT, ...SHADE, ...BREATH, ...WILD, ...GEAR, ...HELL,
};
for (const k in SKILLS) SKILLS[k].id = k;
export const skillsOf = cls => Object.values(SKILLS).filter(s => s.cls === cls).sort((a, b) => a.lvl - b.lvl);
