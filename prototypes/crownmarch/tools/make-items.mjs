// writes crownmarch data/items.json (R6) from compact tables (the reference's numbers, our names)
import { writeFileSync } from 'node:fs';
const OUT = process.argv[2];
const items = {};
const add = (id, o) => { items[id] = o; };
// materials (the Resource Trader)
const MAT = [['rock', 'Rock', 10, { throwRock: 100 }, 'Carried: throw it at a foe within 40 m for 100 damage (it comes back to your hand).'],
  ['wood', 'Wood', 10, { dmg: 5 }, 'Carried: +5 damage.'], ['iron', 'Iron', 15, { armour: 5 }, 'Carried: +5 armour.'],
  ['herb', 'Herb', 20, { mana: 2 }, 'Carried: +2 mana. Brewed into potions at a library.'], ['firestone', 'Firestone', 20, {}, 'Forged into armour, weapons and helms.'],
  ['gem', 'Gem', 30, { seeHidden: 50 }, 'Carried: shows the unseen within 50 m.']];
for (const [id, name, price, stats, about] of MAT) add(id, { name, group: 'material', price, stats, icon: 'item-' + (id === 'wood' ? 'wood-log' : id === 'iron' ? 'iron-ore' : id), about });
// gear chains (the reference's forging tables): 16 steps each (Basic + 1..15)
const ARM = [[20, 100], [50, 250], [70, 500], [100, 1000], [125, 2000], [150, 3500], [175, 5000], [200, 7000], [225, 10000], [250, 13500], [275, 17500], [300, 22500], [350, 27500], [400, 35000], [450, 45000], [500, 60000]];
const WPN = [20, 50, 100, 175, 250, 350, 500, 700, 1000, 1400, 1900, 2500, 3150, 4000, 5000, 6500];
const HELM = [5, 10, 20, 35, 50, 70, 90, 115, 130, 150, 175, 200, 240, 280, 335, 400];
const HELMP = [100, 160, 220, 280, 340, 400, 460, 520, 580, 640, 710, 780, 840, 900, 960, 1020];
const WAND = [[10, 0.1], [25, 0.2], [50, 0.3], [100, 0.4], [200, 0.5], [350, 0.6], [500, 0.7], [750, 0.8], [1000, 0.9], [1500, 1], [2000, 1.1], [3000, 1.2], [4000, 1.3], [5000, 1.4], [7000, 1.5], [10000, 1.6]];
const WANDP = [90, 160, 230, 300, 370, 440, 510, 580, 650, 720, 790, 860, 930, 1000, 1070, 1140];
const CLAY = [[8000, 1570], [11000, 1720], [15000, 1870], [20000, 2020], [26000, 2170], [33000, 2320]];
const lvName = (base, n) => (n === 0 ? `Basic ${base}` : `${base} ${n}`);
const armIcon = n => n < 4 ? 'item-light-chest' : n < 8 ? 'item-medium-chest' : n < 12 ? 'item-heavy-chest' : 'item-goldmane-chest';
const wpnIcon = n => n < 4 ? 'item-sword' : n < 8 ? 'item-longsword' : n < 12 ? 'item-sword2h' : 'item-goldmane-gauntlets';
const helmIcon = n => n < 4 ? 'item-light-helm' : n < 8 ? 'item-medium-helm' : n < 12 ? 'item-heavy-helm' : 'item-goldmane-helm';
const wandIcon = n => n < 4 ? 'item-wand' : n < 8 ? 'item-scepter' : n < 12 ? 'item-staff' : 'item-orb';
for (let n = 0; n < 16; n++) {
  add(`armour${n}`, { name: lvName('Armour', n), group: 'armour', slot: 'armour', chain: 'armour', step: n, price: 90 * (n + 1), stats: { armour: ARM[n][0], life: ARM[n][1] }, icon: armIcon(n), ...(n === 13 ? { ours: 'the data (400 armour, 35,000 life, 1,260); the map\'s text says 350 / 27,500 / 1,170' } : {}) });
  add(`weapon${n}`, { name: lvName('Sword', n), group: 'weapon', slot: 'weapon', chain: 'weapon', step: n, price: 90 * (n + 1), stats: { dmg: WPN[n] }, icon: n >= 12 ? 'item-sword2h' : wpnIcon(n), ...(n === 0 ? { ours: '+20 damage (the map\'s text; its data keeps a default)' } : {}) });
  add(`helm${n}`, { name: lvName('Helm', n), group: 'helm', slot: 'helm', chain: 'helm', step: n, price: HELMP[n], stats: { all: HELM[n] }, icon: helmIcon(n), ...(n === 0 ? { ours: '+5 to each (the text; the data keeps a default)' } : {}) });
  add(`wand${n}`, { name: lvName('Wand', n), group: 'wand', slot: 'weapon', chain: 'wand', step: n, price: WANDP[n], stats: { mana: WAND[n][0], manaRegen: WAND[n][1] }, icon: wandIcon(n), ...(n === 4 ? { ours: '+200 mana (the text; the data keeps a default)' } : {}) });
}
CLAY.forEach(([dmg, price], n) => add(`claymore${n}`, { name: lvName('Claymore', n), group: 'claymore', slot: 'weapon', chain: 'claymore', step: n, price, stats: { dmg }, icon: 'item-sword2h' }));
// potions (the Priestess; brewed at a library)
const POT = [['heal1', 'Healing Potion', 20, 1, { heal: 0.5 }, 1, 'item-potion-heal'], ['heal2', 'Greater Healing Potion', 60, 3, { heal: 0.5 }, 3, 'item-potion-heal'], ['heal3', 'Major Healing Potion', 100, 5, { heal: 0.5 }, 5, 'item-potion-heal'],
  ['mana1', 'Mana Potion', 20, 1, { mana: 0.5 }, 1, 'item-potion-mana'], ['mana2', 'Greater Mana Potion', 60, 3, { mana: 0.5 }, 3, 'item-potion-mana'], ['mana3', 'Major Mana Potion', 100, 5, { mana: 0.5 }, 5, 'item-potion-mana'],
  ['unseen1', 'Unseen Potion', 20, 3, { unseen: 30 }, 1, 'item-potion-shadow'], ['unseen2', 'Greater Unseen Potion', 60, 9, { unseen: 30 }, 3, 'item-potion-shadow'], ['unseen3', 'Major Unseen Potion', 100, 15, { unseen: 30 }, 5, 'item-potion-shadow'],
  ['speed1', 'Speed Potion', 40, 5, { speed: 0.5, secs: 30 }, 2, 'item-potion-speed'], ['speed2', 'Major Speed Potion', 80, 10, { speed: 0.5, secs: 30 }, null, 'item-potion-speed'],
  ['life', 'Life Potion', 60, 1, { life: 1 }, 3, 'item-potion-life']];
for (const [id, name, price, charges, use, herbs, icon] of POT) add(id, { name, group: 'potion', price, charges, use, herbs, icon, ...(id === 'speed1' ? { ours: '40 trade points (the map\'s text; its data asks 1 — a slip)' } : {}), ...(id === 'heal1' || id === 'mana1' || id === 'life' ? { ours2: 'one use (the text; the data keeps a default)' } : {}) });
// the Merchant
add('horn1', { name: "Captain's Horn", group: 'horn', price: 450, stats: {}, aura: { dmg: 0.25, reach: 50 }, icon: 'item-war-horn', about: 'Carried: your soldiers within 50 m (not heroes, not machines) deal 25% more damage.' });
add('horn2', { name: "General's Horn", group: 'horn', price: 900, stats: {}, aura: { dmg: 0.5, reach: 50 }, icon: 'item-war-horn', about: 'Carried: your soldiers within 50 m (not heroes, not machines) deal 50% more damage.' });
add('horn3', { name: 'Great Horn', group: 'horn', price: 1800, stats: {}, aura: { dmg: 0.75, reach: 50 }, icon: 'item-war-horn', about: 'Carried: your soldiers within 50 m (not heroes, not machines) deal 75% more damage.' });
add('ward1', { name: 'Healing Ward', group: 'ward', price: 5, charges: 1, use: { ward: { heal: 0.02, reach: 33.3, secs: 40 } }, icon: 'item-healing-ward', ours: 'the ward: 2% life a second to friends within 33 m for 40 s (the engine default the map keeps)' });
add('ward2', { name: 'Healing Wards', group: 'ward', price: 15, charges: 3, use: { ward: { heal: 0.02, reach: 33.3, secs: 40 } }, icon: 'item-healing-ward', ours: '3 uses (unset)' });
add('ward3', { name: 'Many Healing Wards', group: 'ward', price: 25, charges: 5, use: { ward: { heal: 0.02, reach: 33.3, secs: 40 } }, icon: 'item-healing-ward' });
add('scroll1', { name: 'Scroll of Renewing', group: 'scroll', price: 10, charges: 1, use: { renew: { heal: 0.25, reach: 40 } }, icon: 'item-scroll', ours: 'heals 25% of their life to friends within 40 m (the engine default the map keeps)' });
add('scroll2', { name: 'Greater Scroll of Renewing', group: 'scroll', price: 30, charges: 3, use: { renew: { heal: 0.25, reach: 40 } }, icon: 'item-scroll' });
// the temple's gifts
add('gift_str', { name: 'Gift of Strength', group: 'gift', price: 0, charges: 1, use: { attr: 'str', n: 10 }, icon: 'item-gift-strength', ours: 'used up for +10 strength for good (the map keeps the bonus while carried)' });
add('gift_agi', { name: 'Gift of Agility', group: 'gift', price: 0, charges: 1, use: { attr: 'agi', n: 10 }, icon: 'item-gift-agility' });
add('gift_int', { name: 'Gift of Intellect', group: 'gift', price: 0, charges: 1, use: { attr: 'int', n: 10 }, icon: 'item-gift-intellect' });
add('gift_power', { name: 'Gift of Power', group: 'gift', price: 0, charges: 3, use: { levels: 1 }, icon: 'item-gift-power', ours: 'one level a use (the item\'s text; its ability text says three)' });
// hero type items
add('manual', { name: "Builder's Book", group: 'type', price: 0, noSell: true, icon: 'item-tome', about: 'Puts camp kits together from the materials in your bag.' });
add('calltoarms', { name: 'Call to Arms', group: 'type', price: 0, noSell: true, icon: 'rally-banner', use: { call: true }, charges: null, about: 'Every mercenary of yours steps out beside you.' });
// the Builder's kits (worth = the map's value; never sold)
const KITS = [['hideout', 'Hideout', 5000, { rock: 2, wood: 2, iron: 1 }, null, null], ['fire', 'Campfire', 2500, { rock: 2, firestone: 1 }, 'camp_hideout', null], ['forge', 'Forge', 4000, { rock: 1, wood: 1, iron: 2 }, 'camp_hideout', null],
  ['library', 'Library', 5000, { rock: 2, wood: 2 }, 'camp_hideout', null], ['crate', 'Storage Crate', 3000, { wood: 2 }, 'camp_hideout', null], ['spiketrap', 'Spike Trap', 500, { wood: 1 }, 'camp_hideout', null],
  ['landmine', 'Land Mine', 1500, { iron: 2 }, 'camp_forge', null], ['temple', 'Temple', 4000, { rock: 2, iron: 2 }, 'camp_hideout', 'camp_library'], ['tower1', 'Tower', 1000, { rock: 4, wood: 1 }, null, null]];
for (const [b, name, worth, need, req, place] of KITS) add('kit_' + b, { name: `${name} Kit`, group: 'kit', price: worth, noSell: true, kit: 'camp_' + b, need, req, place, icon: null, about: `Pitch it beside you to raise a ${name}.` });

const doc = {
  _doc: "Crownmarch's hero items (R6): the reference map's 122 items as we use them, its numbers under our names. price = trade points to buy (sell for half; the map's item value). slot: armour / helm / weapon — one of each in the bag (the map's rule; a wand or a claymore is a weapon too). stats: armour, life, dmg, all (strength, agility and intellect each), mana, manaRegen (a share of his mana regeneration more). Charged items: charges = uses. Materials do not stack (one item = one material, as the map). `ours` = a number the map does not set or one we changed (why beside it).",
  bag: 6,
  items,
  shops: {
    resource: { name: 'Resource Trader', keeper: 'trade_merchant', sells: ['rock', 'wood', 'iron', 'herb', 'firestone', 'gem'], about: 'Materials for forging, brewing and the Builder\'s camp.' },
    weapons: { name: 'Weapon Smith', keeper: 'trade_smith', sells: ['weapon1', 'weapon3', 'weapon5', 'weapon7', 'weapon9', 'weapon11', 'wand1', 'wand3', 'wand5', 'wand7', 'wand9', 'wand11'], about: 'Swords and wands.' },
    armour: { name: 'Armour Smith', keeper: 'trade_smith_charcoal', sells: ['helm1', 'helm3', 'helm5', 'helm7', 'helm9', 'helm11', 'armour1', 'armour3', 'armour5', 'armour7', 'armour9', 'armour11'], about: 'Helms and armour.' },
    priestess: { name: 'Priestess', keeper: 'trade_priest', sells: ['heal1', 'heal2', 'heal3', 'mana1', 'mana2', 'mana3', 'unseen1', 'unseen2', 'unseen3', 'speed1', 'speed2', 'life'], about: 'Potions: healing, mana, unseen, speed and an extra life.' },
    merchant: { name: 'Merchant', keeper: 'trade_merchant_plum', sells: ['horn1', 'horn2', 'horn3', 'ward1', 'ward2', 'ward3', 'scroll1', 'scroll2', 'weapon13', 'weapon15', 'claymore1', 'claymore3'], about: 'Horns, wards, scrolls and the best blades.' },
    captain: { name: 'The Captain', keeper: 'trade_guard', mercs: ['merc_warrior', 'merc_archer', 'merc_breaker', 'merc_cleric', 'merc_defender', 'merc_berserker', 'merc_nightrider', 'merc_ranger', 'merc_rogue', 'merc_enchanter', 'merc_warlord'], about: 'Sells mercenaries to Generals.' },
  },
  shopOrder: ['resource', 'weapons', 'armour', 'priestess', 'merchant', 'captain'],
  shopStock: 'ours: every shop always has stock (the map\'s stock settings are mostly the engine\'s defaults)',
  forging: {
    _doc: 'At a forge: the pieces and materials must be in the forge (one item = one). Improving tests the chain from its lowest piece up and improves the first it finds (the map). No chance, no level asked; nothing is used up when something is missing.',
    chains: {
      armour: { basic: { iron: 2, firestone: 1, gem: 1 }, step: { iron: 2, firestone: 1, gem: 1 }, steps: 15 },
      weapon: { basic: { iron: 2, firestone: 1, gem: 1 }, step: { iron: 2, firestone: 1, gem: 1 }, steps: 15 },
      helm: { basic: { iron: 1, firestone: 1, gem: 2 }, step: { iron: 2, firestone: 1 }, steps: 15 },
      wand: { basic: { wood: 1, herb: 1, gem: 2 }, step: { wood: 2, herb: 1, gem: 1 }, steps: 15 },
      claymore: { basic: { gem: 3, firestone: 2, weapon15: 1 }, step: { gem: 5 }, steps: 5 },
    },
    order: ['armour', 'weapon', 'helm', 'wand', 'claymore'],
  },
  brewing: { _doc: 'At a library: herbs in its slots (5) become a potion there.', recipes: { heal1: 1, heal2: 3, heal3: 5, mana1: 1, mana2: 3, mana3: 5, unseen1: 1, unseen2: 3, unseen3: 5, speed1: 2, life: 3 } },
};
writeFileSync(OUT, JSON.stringify(doc, null, 1) + '\n');
console.log(Object.keys(items).length, 'items');
