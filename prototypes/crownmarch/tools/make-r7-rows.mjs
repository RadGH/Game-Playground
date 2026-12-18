// R7: writes the quests' and events' people and things into the data (the reference's numbers under our names; safe to
// run again — it replaces its own rows):
//   data/foes.json     the Rebels from level 11 to 30 (the reference's RebelLevel table was cut at 10 in R3), the rebels'
//                      worker, a rebel camp and its four buildings, the Black Obelisk, the quest monsters that had no row
//                      (the Goblin Warchief, the Hill Ogre Chief, the Horned Overlord), the cargo wagon, the camp children
//   data/combat.json   the Rebels' level table to 30; the Warchief (the rebel camps' war-band captain)
//   data/items.json    the quest items (a map, medicine, a magical potion)
// Numbers: life, regeneration, armour, damage = base + 1 (G2), cooldown s, range m = reference / 15, speed = reference / 200.
import { readFileSync, writeFileSync } from 'node:fs';
const D = new URL('../data/', import.meta.url), NL = '\n';
const read = f => JSON.parse(readFileSync(new URL(f, D), 'utf8'));
const F = read('foes.json'), C = read('combat.json'), I = read('items.json');

const SH = 'stonehollow';
const reb = (name, plural, level, life, regen, armour, armourType, dmg, cd, range, atk, look, extra = {}) =>
  ({ name, plural, family: 'rebels', level, life, regen, armour, armourType, dmg, cd, range, atk, speed: 1.75, acquire: 67, look: { faction: SH, ...look }, ...extra, side: 'rebels' });
const rows = {
  // the Rebels 11–30 (o013 … o01C): the reference's RebelLevel table (ANALYSIS "Creep and rebellion tables")
  rebel_raider: reb('Rebel Raider', 'Rebel Raiders', 11, 1000, 10, 50, 'heavy', 35, 2, 2, 'blade', { body: 'male', set: 'mail', weapon: 'wpn_axe_bearded', shield: true }),
  rebel_shaman: reb('Rebel Shaman', 'Rebel Shamans', 13, 1500, 15, 100, 'light', 60, 2, 20, 'arrow', { body: 'male', set: 'leather', weapon: 'wpn_spear_harpoon' }, { evade: 0.1, crit: { chance: 0.2, mult: 2.5, name: 'Critical Strike' }, ours: 'crit chance (the engine default; the map text says 20%)' }),
  rebel_cannon: reb('Rebel Cannon Crew', 'Rebel Cannon Crews', 14, 2000, 0, 100, 'heavy', 150, 4, 33.3, 'siege', { body: 'male', set: 'leather', weapon: 'wpn_mace_studball' }, { scale: 0.8, ours: 'cd' }),
  rebel_highwizard: reb('Rebel High Wizard', 'Rebel High Wizards', 16, 750, 7.5, 125, 'light', 65, 2, 2, 'blade', { body: 'male', set: 'cloth', weapon: 'wpn_staff_horncall' }),
  rebel_deathpriest: reb('Rebel Death Priest', 'Rebel Death Priests', 18, 1000, 10, 150, 'light', 75, 2, 2, 'blade', { body: 'male', set: 'cloth', weapon: 'wpn_staff_spire' }),
  rebel_crusher: reb('Rebel Crusher', 'Rebel Crushers', 20, 3000, 30, 200, 'light', 400, 2, 2, 'siege', { body: 'male', set: 'plate', weapon: 'wpn_ghammer_quarry' }, { scale: 1.1 }),
  rebel_seeker: reb('Rebel Seeker', 'Rebel Seekers', 23, 4000, 40, 300, 'light', 600, 2, 20, 'arrow', { body: 'mixed', set: 'leather', weapon: 'wpn_xbow_stirrup' }),
  rebel_greatcannon: reb('Rebel Great Cannon Crew', 'Rebel Great Cannon Crews', 25, 10000, 0, 300, 'heavy', 2000, 4, 33.3, 'siege', { body: 'male', set: 'mail', weapon: 'wpn_mace_studball' }, { scale: 0.9, ours: 'cd' }),
  rebel_rider: reb('Rebel Rider', 'Rebel Riders', 27, 10000, 100, 500, 'heavy', 1000, 2, 2, 'blade', { body: 'male', set: 'plate', weapon: 'wpn_axe_twinbit', shield: true, mount: true }),
  rebel_mage: reb('Rebel Mage', 'Rebel Mages', 30, 15000, 150, 750, 'light', 2000, 1, 2, 'blade', { body: 'male', set: 'cloth', weapon: 'wpn_staff_horncall' }, { scale: 1.1, evade: 0.3, crit: { chance: 0.2, mult: 4, name: 'Critical Strike' }, ours: 'crit chance (engine default); its 25% life steal is not built' }),
  // the rebels' worker (o01H): builds the camp's towers and barracks
  rebel_worker: reb('Rebel Worker', 'Rebel Workers', 2, 20, 0.2, 0, 'light', 2, 2, 2, 'blade', { body: 'mixed', set: 'cloth', weapon: 'tool_hammer' }, { scale: 0.8, civil: true, ours: 'level' }),
  // a rebel camp (n012) and the four buildings its workers raise (o00S, o01E, o01D, o00R): structures that stand where
  // they are built (drawn as House Kit pieces). They shoot (the barracks too: the reference gives it an attack).
  rebel_camp: { name: 'Rebel Camp', plural: 'Rebel Camps', family: 'rebel camp', level: 10, life: 250, regen: 0, armour: 0, armourType: 'building', dmg: 0, cd: 2, range: 2, atk: 'blade', speed: 0, acquire: 0, top: 4.6, structure: true, draw: 'structure', piece: 'tent', pieceLook: 'pavilion', pieceScale: 1.15, r: 3.2, mana: { max: 25, regen: 1 }, side: 'rebels' },
  rebel_tower: { name: 'Rebel Guard Tower', plural: 'Rebel Guard Towers', family: 'rebel camp', level: 5, life: 100, regen: 0, armour: 0, armourType: 'building', dmg: 5, cd: 3, range: 50, atk: 'arrow', speed: 0, acquire: 50, top: 6.5, structure: true, draw: 'structure', piece: 'lookout-tower', pieceScale: 0.62, r: 1.8, build: 60, ours: 'level', side: 'rebels' },
  rebel_barracks: { name: 'Rebel Barracks', plural: 'Rebel Barracks', family: 'rebel camp', level: 5, life: 100, regen: 0, armour: 0, armourType: 'building', dmg: 5, cd: 0.5, range: 50, atk: 'arrow', speed: 0, acquire: 50, top: 4.2, structure: true, draw: 'structure', piece: 'tent', pieceLook: 'bell', pieceScale: 1, r: 2.6, build: 60, ours: 'level', side: 'rebels' },
  rebel_tower2: { name: 'Rebel Watch Tower', plural: 'Rebel Watch Towers', family: 'rebel camp', level: 5, life: 100, regen: 0, armour: 0, armourType: 'building', dmg: 5, cd: 2, range: 73.3, atk: 'arrow', speed: 0, acquire: 73.3, top: 7.5, structure: true, draw: 'structure', piece: 'lookout-tower', pieceScale: 0.72, r: 1.8, build: 60, ours: 'level', side: 'rebels' },
  rebel_tower3: { name: 'Rebel Long Tower', plural: 'Rebel Long Towers', family: 'rebel camp', level: 5, life: 100, regen: 0, armour: 0, armourType: 'building', dmg: 5, cd: 5, range: 100, atk: 'arrow', speed: 0, acquire: 100, top: 9, structure: true, draw: 'structure', piece: 'lookout-tower', pieceScale: 0.85, r: 1.8, build: 60, ours: 'level', side: 'rebels' },
  // the Black Obelisk (u001): stands 600 s, then the Regent's Strength grows by 2
  black_obelisk: { name: 'the Black Obelisk', plural: 'Black Obelisks', family: 'obelisk', level: 10, life: 500, regen: 0, armour: 0, armourType: 'building', dmg: 0, cd: 2, range: 2, atk: 'dread', speed: 0, acquire: 0, top: 9, structure: true, draw: 'structure', biome: 'standing_stone', pieceScale: 2.6, r: 2.2, side: 'keep' },
  // quest monsters the lairs' families did not have (Monster_Table: n00B, n009, n01J)
  goblin_warchief: { name: 'Goblin Warchief', plural: 'Goblin Warchiefs', family: 'goblins', level: 10, life: 1000, regen: 10, armour: 50, armourType: 'heavy', dmg: 30, cd: 2, range: 16.7, atk: 'arrow', speed: 1.5, acquire: 67, scale: 1.5, look: { fal: 'goblin-warchief', height: 1.9, fallback: { body: 'male', set: 'leather', weapon: 'wpn_axe_bearded', faction: SH } }, side: 'creeps' },
  ogre_chief: { name: 'Hill Ogre Chief', plural: 'Hill Ogre Chiefs', family: 'ogres', level: 13, life: 1500, regen: 15, armour: 100, armourType: 'heavy', dmg: 60, cd: 2, range: 2.4, atk: 'dread', speed: 1.5, acquire: 67, scale: 1.4, r: 0.6, look: { fal: 'hill-ogre', height: 2.7, fallback: { body: 'male', set: 'leather', weapon: 'wpn_ghammer_quarry', faction: SH } }, ours: 'speed', side: 'creeps' },
  horned_overlord: { name: 'the Horned Overlord', plural: 'Horned Overlords', family: 'minotaurs', level: 30, life: 7500, regen: 75, armour: 500, armourType: 'heavy', dmg: 2000, cd: 2, range: 2.6, atk: 'dread', speed: 1.5, acquire: 67, scale: 1.6, r: 0.7, evade: 0.3, look: { fal: 'minotaur', height: 3.1, fallback: { body: 'male', set: 'plate', weapon: 'wpn_gaxe_bardiche_2h', faction: SH } }, ours: 'its Howl (−25% damage, −10 armour round it) and 50% spell cut are not built', side: 'creeps' },
  // the camps' people: the cargo wagon (e00V: 75 life, the reference speed 150) and the children of a camp under attack
  // (n00Z, the reference speed 50; their life is the engine's default — ours 140). Friends of every player; the Keep's
  // and the Rebels' soldiers go for them.
  cargo_wagon: { name: 'Cargo Wagon', plural: 'Cargo Wagons', family: 'towns', level: 1, life: 75, regen: 0, armour: 0, armourType: 'heavy', dmg: 0, cd: 2, range: 2, atk: 'siege', speed: 0.75, acquire: 0, top: 3.2, draw: 'wagon', passive: true, r: 1.6, side: 'towns' },
  camp_child: { name: 'Child of the town', plural: 'Children of the town', family: 'towns', level: 1, life: 140, regen: 0, armour: 0, armourType: 'light', dmg: 0, cd: 2, range: 2, atk: 'blade', speed: 0.25, acquire: 0, passive: true, scale: 0.6, look: { body: 'mixed', set: 'cloth', weapon: 'tool_basket', faction: 'redmarch', scale: 0.62 }, ours: 'life (engine default)', side: 'towns' },
};
// (written after the R3 rows, in this order; a second run replaces them)
for (const k of Object.keys(rows)) delete F[k];
Object.assign(F, rows);
writeFileSync(new URL('foes.json', D), '{' + NL + Object.entries(F).map(([k, v]) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',' + NL) + NL + '}' + NL);

// the Rebels' level table: RebelLevel(a) picks the first row at or above Strength + ⌊a·Strength/6⌋ (capped at 30)
// and the rebel camps' war-band captain (U00E): the wave captains' formulas; the reference's agility line reads the camp's
// own hero level (0), so his agility is 0 (armour 100) — kept. (Text edits: combat.json is laid out by hand.)
let cs = readFileSync(new URL('combat.json', D), 'utf8');
const REB = '"rebels": { "1": "rebel_serf", "2": "rebel_brawler", "3": "rebel_poacher", "4": "rebel_spearman", "5": "rebel_hedge_wizard", "6": "rebel_fighter", "7": "rebel_catapult", "8": "rebel_hunter", "9": "rebel_bone_caller", "10": "rebel_hexer"';
const TO30 = ', "11": "rebel_raider", "13": "rebel_shaman", "14": "rebel_cannon", "16": "rebel_highwizard", "18": "rebel_deathpriest", "20": "rebel_crusher", "23": "rebel_seeker", "25": "rebel_greatcannon", "27": "rebel_rider", "30": "rebel_mage"';
if (!cs.includes(TO30)) cs = cs.replace(REB, REB + TO30);
const CAP = '      "rebel_captain": {';
const WC = `      "warchief": { "name": "Rebel Warchief", "big": false, "agiZero": true, "look": { "body": "male", "set": "plate", "weapon": "wpn_gaxe_bardiche_2h", "faction": "${SH}" } },\n`;
if (!cs.includes('"warchief"')) cs = cs.replace(CAP, WC + CAP);
JSON.parse(cs);
writeFileSync(new URL('combat.json', D), cs);
void C;

// the quest items (I030 map, I031 medicine, I042 magical potion): carried to a Captain; they take no gear slot and cannot be sold
const Q = {
  quest_map: { name: 'A Map for the Captain', group: 'quest', price: 0, noSell: true, quest: true, icon: 'item-quest-map', about: 'Bring it to the Captain in Westford or Eastmere: experience for every hero near him.' },
  quest_medicine: { name: 'Medicine for the Captain', group: 'quest', price: 0, noSell: true, quest: true, icon: 'item-quest-medicine', about: 'Bring it to the Captain in Westford or Eastmere: experience for every hero near him.' },
  quest_potion: { name: 'A Magical Potion', group: 'quest', price: 0, noSell: true, quest: true, icon: 'item-quest-potion', about: 'Taken from a quest monster. Bring it to the Captain in Westford or Eastmere: experience for every hero near him.' },
};
Object.assign(I.items, Q);
writeFileSync(new URL('items.json', D), JSON.stringify(I, null, 1) + NL);
console.log('foes', Object.keys(rows).length, 'rows; rebels to 30; warchief; quest items', Object.keys(Q).length);
