// The numbers of the game that are not unit stats. Times in seconds, distances in map units (128 = one ground tile).
export const TICK = 0.1;
export const AGES = ['Paleolithic', 'Neolithic', 'Stone', 'Copper', 'Bronze', 'Iron', 'Dark', 'Middle', 'Renaissance', 'Absolutism', 'Enlightenment', 'Imperial', 'Industrial', 'World War 1', 'World War 2', 'Atomic', 'Cold War', 'Digital', 'Space', 'Future'];
// Cost of moving on from age n (index 0 = Paleolithic to Neolithic)
export const AGE_COST = [[50, 100], [100, 260], [190, 500], [310, 850], [500, 1300], [750, 1900], [1050, 2600], [1500, 3500], [2000, 4500], [2750, 5750], [3700, 7100], [4800, 8750], [6300, 10500], [8120, 12500], [10500, 15000], [13500, 17500], [17000, 21000], [22000, 25000], [30000, 30000]];
export const AGE_TIME = 10;
export const DIFFICULTY = ['None', 'Weak', 'Average', 'Strong', 'Very Strong', 'Insane', 'Undefeatable', 'Gods Play'].map((name, i) => ({ name, army: [0, 10, 10, 20, 20, 30, 30, 40][i], faster: [0, 3, 6, 10, 16, 25, 35, 50][i], xp: [125, 75, 70, 65, 60, 55, 50, 45][i], might: [0, 0, 1, 2, 3, 5, 7, 10][i] }));
export const START = { gold: 700, wood: 6000, food: 20000, happiness: 450, tax: 1, rations: 6, workers: 5, units: { 'improved-club-fighter': 5, 'spear-thrower': 5 }, grace: 600, popCap: 75, bandCap: 15 };
export const PROFILES = { airplanes: 'Airplanes', tanks: 'Tanks', infantry: 'Infantry', defense: 'Defense', collector: 'Resource Collector' };
export const MOODS = ['Hate', 'Angry', 'Unhappy', 'Bad', 'Normal', 'Good', 'Cheerful', 'Happy', 'Proud', 'Love'];
export const mood = h => MOODS[Math.max(0, Math.min(9, Math.ceil(h / 100) - 1))];
// attack type -> armour type (small, medium, large, fort, normal, hero, divine, none)
const AT = ['small', 'medium', 'large', 'fort', 'normal', 'hero', 'divine', 'none'], row = s => Object.fromEntries(s.map((v, i) => [AT[i], v]));
export const DAMAGE = { magic: row([1.25, 1, 1, .75, 1, .75, 0, .5]), spells: row([1, 1, 1, 1, 1, .75, 1, 1]), hero: row([.75, .5, 1, .75, .5, 1, 0, 1]), chaos: row([.5, 1, .5, 1.25, 1, 1, 0, .75]), normal: row([.75, 1, 1, .5, 1, 1, 0, .75]), pierce: row([1.5, .5, 1, .5, .5, 2, 0, .5]), siege: row([.25, 1, .75, 1.25, 1, .75, 0, 1.5]) };
export const armorCut = a => a >= 0 ? 1 / (1 + a * 0.01) : 2 - Math.pow(0.99, -a);
// Dark for the first half minute, then two minutes of day and two of night
export const nightAt = t => (t + 210) % 240 >= 120;
// Machines earn no ranks, and killing with them cheers nobody
export const MACHINES = new Set('demolisher catapult heavy-catapult steel-war-catapult small-tank small-cannon tank scout helicopter cannon aa-tank bombing-helicopter assault-tank assault-helicopter colossus-i colossus-ii colossus-iii light-fighter storm-fighter apex-fighter paladin-cannon atomic-bomber-helicopter advanced-atomic-bomber wraith artillery laser-tank nuclear-bomber satellite long-range-artillery low-tech-laser-tank improved-small-tank stealth-wraith bombard-fighter low-tech-helicopter robotic-destroyer rebel-catapult rebel-cannon rebel-infernal-cannon repair-vehicle airship battering-ram trebuchet'.split(' '));
// Who finds the unseen, and how far off
export const DETECT = { campfire: 1500, 'camp-campfire': 1500, scout: 1500, 'emperors-royal-guards': 1500, 'emperors-guard': 1500, 'emperors-royal-wizard': 1500, 'emperors-royal-advisor': 1500, 'emperor-morvane': 1500, 'fire-pit': 2000, lantern: 2500, 'light-generator': 2500, satellite: 2500 }, GEM = 1100;
export const MAX_SPEED = 522;
// Homes grow a step when full, at these ages; under 40% full they shrink a step
export const HOMES = ['hut', 'small-house', 'house', 'large-house', 'apartment', 'villa', 'mansion'], HOME_AGE = [1, 2, 4, 6, 9, 13, 18];
export const POWER = { 'small-power-plant': 2, 'coal-power-plant': 10, 'solar-power-plant': 15, 'nuclear-power-plant': 25, 'fusion-reactor': 50 };
// People move into homes faster near these (share of the home's room per second); different kinds add up
export const CHEER = { campfire: ['fire', 500, .16], 'fire-pit': ['fire', 500, .16], lantern: ['fire', 500, .32], 'light-generator': ['fire', 500, .48], marketplace: ['market', 500, .16], theatre: ['theatre', 1000, .32], church: ['church', 750, .32], tavern: ['tavern', 500, .32], 'shopping-mall': ['mall', 750, .32], 'swimming-pool': ['pool', 500, .48], 'coal-power-plant': ['smoke', 500, -.8], 'nuclear-power-plant': ['smoke', 500, -.8], 'fusion-reactor': ['smoke', 500, -.8] };
// Science: points = base + level x step; the six in `pool` are offered four at a time, the least developed first
export const RESEARCH = {
  weapons: { name: 'Weapons', base: 300, step: 600, max: 30, pool: true }, armor: { name: 'Armor', base: 300, step: 600, max: 30, pool: true }, defense: { name: 'Defense', base: 300, step: 600, max: 30, pool: true },
  healing: { name: 'Regeneration', base: 250, step: 500, max: 30, pool: true }, health: { name: 'Health', base: 500, step: 1000, max: 30, pool: true }, precision: { name: 'Precision', base: 750, step: 1500, max: 5, pool: true },
  farming: { name: 'Grain Farming', base: 250, step: 500, max: 999 }, homes: { name: 'Houses', base: 500, step: 1000, max: 30 }, woodcutting: { name: 'Wood Cutting', base: 500, step: 1000, max: 9 }, masonry: { name: 'Building', base: 200, step: 400, max: 30 }, movement: { name: 'Movement', base: 300, step: 750, max: 30 },
  infantry: { name: 'Infantry', base: 1000, step: 2000, max: 10, tech: true }, tanks: { name: 'Tanks', base: 1000, step: 2000, max: 10, tech: true }, aircraft: { name: 'Aircraft', base: 1000, step: 2000, max: 10, tech: true }, towers: { name: 'Towers', base: 1000, step: 2000, max: 10, tech: true }, destruction: { name: 'Destruction', base: 1000, step: 2000, max: 10, tech: true },
};
// Gold every 5 seconds, as the top bar shows it: taxes in, the hired hero's share and the scientists' pay out (they are paid every 2 seconds while they research)
export const heroCut = p => p.income - Math.floor(p.income * (100 - (p.pay ?? 0)) / 100), sciencePay = p => p.project ? Math.floor(Math.floor(p.citizens * p.work.science / 100) / 25) * 2.5 : 0, goldNet = p => p.income - heroCut(p) - sciencePay(p);
export const techStep = level => level >= 10 ? 3 : level >= 5 ? 2 : level >= 2 ? 1 : 0;   // levels 2, 5 and 10 unlock the three special units
export const RANKS = [[200, 'God', 1], [100, 'Demigod', .75], [50, 'Hero', .5], [25, 'Grandmaster', .3], [10, 'Master', .2], [5, 'Veteran', .1]];
export const rankOf = kills => RANKS.find(r => kills >= r[0]) ?? null;
// Which monsters come at each strength (index = strength 1-30; five mixes). A gap means the next one up.
const L = o => { const a = []; for (let i = 30, v; i > 0; i--) { v = o[i] ?? v; a[i] = v; } return a; };
export const MONSTERS = [
  L({ 1: 'troll', 2: 'troll-berserker', 3: 'troll-warlord', 6: 'stalker', 8: 'elder-stalker', 10: 'guardian-of-death', 13: 'dragon', 16: 'guardian-of-the-general', 20: 'huge-dragon', 25: 'beetle-warrior', 30: 'ancient-dragon' }),
  L({ 1: 'troll', 2: 'troll-berserker', 3: 'troll-warlord', 4: 'young-spider', 6: 'spider', 8: 'lesser-water-guardian', 10: 'keeper-of-nature', 13: 'guardian-of-the-emperor', 16: 'skeleton-guardian', 20: 'beetle', 25: 'evil-filled-sludge-minion', 30: 'ancient-dragon' }),
  L({ 1: 'troll', 2: 'sludge-minion', 3: 'troll-warlord', 4: 'young-stalker', 6: 'huge-sludge-minion', 8: 'guardian-of-nature', 10: 'water-guardian', 13: 'devils-sludge-minion', 16: 'dark-sludge-minion', 20: 'elemental-guardian', 25: 'beetle-warrior', 30: 'minion-of-darkness' }),
  L({ 1: 'troll', 2: 'troll-berserker', 3: 'troll-warlord', 4: 'greater-sludge-minion', 6: 'stalker', 8: 'dragon-whelp', 10: 'skeleton', 13: 'dragon', 16: 'guardian-of-the-general', 20: 'minion-of-the-emperor', 25: 'evil-filled-sludge-minion', 30: 'minion-of-darkness' }),
  L({ 1: 'troll', 2: 'sludge-minion', 3: 'troll-warlord', 4: 'greater-sludge-minion', 6: 'spider', 8: 'hells-sludge-minion', 10: 'demonic-sludge-minion', 13: 'guardian-of-the-emperor', 16: 'skeleton-guardian', 20: 'eternal-sludge-minion', 25: 'beetle-warrior', 30: 'ancient-dragon' }),
];
export const REBELS = L({ 1: 'rebel-slave', 2: 'rebel-brute', 3: 'rebel-poacher', 4: 'rebel-duelist', 5: 'rebel-wizard', 6: 'rebel-fighter', 7: 'rebel-catapult', 8: 'rebel-hunter', 9: 'rebel-necromancer', 10: 'rebel-warlock', 11: 'rebel-raider', 13: 'rebel-shaman', 14: 'rebel-cannon', 16: 'rebel-arch-wizard', 18: 'rebel-lich', 20: 'rebel-crusher', 23: 'rebel-seeker', 25: 'rebel-infernal-cannon', 27: 'rebel-fel-raider', 30: 'rebel-mage' });
export const strength = (now, ahead) => Math.min(30, now + Math.floor(ahead * now / 6));
// Simple always-on fighting traits: crit [chance %, multiplier], dodge, bash [chance %, stun seconds, extra], taken (damage multiplier when shot), leech
export const TRAITS = { A0B7: { twice: true }, A028: { shell: 8 }, A04K: { guard: .25 }, A0AN: { more: [1, 600] }, A02N: { heal: [1000, 500, .25, 3] }, A04Q: { heal: [.05, 750, .25, 3] }, A0AS: { crit: [5, 5] }, A0AP: { crit: [10, 2] }, A0AR: { bash: [25, 1, 2] }, A084: { crit: [25, 3] }, A0AT: { dodge: .3 }, A0AQ: { dodge: .25 }, A09E: { bash: [25, 1, 0] }, A03T: { dodge: .6 }, A095: { dodge: .3 }, A0B6: { ward: .5 }, A094: { lead: true }, A042: { more: [3, 1000] }, A0C0: { more: [1, 1500] }, A0BZ: { more: [1, 200] }, A0AU: { more: [1, 2000] }, A0C1: { rage: true }, A0BO: { fervor: true }, A03A: { bond: true }, A00S: { ward1: true }, A00L: { snare: [.75, 10] }, A00P: { snare: [.6, 10] }, A00Q: { snare: [.45, 10] }, A043: { hard: 5 }, A08W: { dodge: .2 }, A02A: { crit: [20, 2.5] }, A02F: { crit: [20, 4] }, A02B: { crit: [20, 3] }, A02G: { dodge: .1 }, A02J: { dodge: .2 }, A02L: { dodge: .3 }, A045: { leech: .25 }, Aspo: { poison: [.5, 5, 1, 4] }, Apiv: { unseen: true }, A03H: { heal: [25, 500, .25, 3] }, A07C: { heal: [60, 500, .25, 3] }, A04J: { heal: [250, 500, .25, 3] } };
// Elbow room: only for how units stand beside each other. Range and reach keep the original's radius.
const BIG = /catapult|demolisher|cannon|tank|wagon|ballista|mortar|artillery|launcher|siege|vehicle|truck/, RIDER = /horse|rider|knight|cavalry|mounted/;
// Flyers keep clear of each other by the size of what is drawn; bombers that must be right above their target stay close. On the ground 44 is the most that still lets a sword reach.
const ROOM = { 'ancient-dragon': 80, 'huge-dragon': 62, dragon: 46, 'dragon-whelp': 30, airship: 64, helicopter: 40, 'low-tech-helicopter': 38, 'assault-helicopter': 44, 'light-fighter': 36, 'storm-fighter': 40, 'apex-fighter': 44, 'bombard-fighter': 44, satellite: 40, 'bombing-helicopter': 32, 'atomic-bomber-helicopter': 32, 'advanced-atomic-bomber': 34, 'nuclear-bomber': 36, 'beetle-overlord': 44, 'beetle-warrior': 34, 'spider-queen': 42, 'stalker-alpha': 38, devil: 44, 'emperor-morvane': 44, 'guardian-of-hell': 36, 'colossus-ii': 36, 'colossus-iii': 42, 'robotic-destroyer': 38, 'minion-of-darkness': 36 };
export const roomOf = type => ROOM[type] ? ROOM[type] : BIG.test(type) ? 44 : RIDER.test(type) ? 32 : type === 'worker' ? 18 : 25;
// Guns that can be aimed at a place instead of at somebody
export const canShell = d => !!d?.weapon?.splash && ['artillery', 'aline', 'msplash'].includes(d.weapon.kind);
