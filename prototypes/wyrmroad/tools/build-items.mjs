#!/usr/bin/env node
// Builds data/items.json from the design tables below (the one place gear is designed). Run after changing a set:
//   node prototypes/wyrmroad/tools/build-items.mjs
// Four slots (R3, owner 2026-12-16: "Simplify the gear to just (complete set of) armor, weapon, off hand,
// equipment/trinket"): each drives one thing — Weapon → Light and Heavy, Off hand → Defend (block or dodge: offKind),
// Trinket → the spell (stats, or `spell` = the spell becomes another, or `mod` = the spell changes), Armour (one whole
// set: head, body, legs, feet) → health, defence and the look.
// Every base item carries: id, name, slot, cls (who can use it), hand (weapons/off hand: how it is held — game-standards
// §5b), chapter, set, look ({ <part>: { id, color, color2, emblem } } — js/render/hd-map.js wornOf → Tabard; `bracers`
// = a Tabard bracers piece, `hip` = a Tabard prop worn at the hip), stats (the Common numbers; rarity scales them in
// js/sim/items.js — the ONE stat function). Legendary pieces and censers add `effect`.
import { writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../data/items.json');

// Stat budget by chapter tier (0..11): weapons give power, armour gives defence + health, the off hand splits.
// Act I tiers 0..5 are played at levels 1, 3 … 11; Acts II/III tiers 6..11 at levels 12 … 17 (data/acts.json).
const L = ch => (ch <= 5 ? ch * 2 + 1 : ch + 6);  // the level a tier is played at
const PW = ch => Math.round(3 + 2.4 * L(ch));     // weapon power
const DEF = (ch, k) => Math.max(1, Math.round((1 + 1.15 * L(ch)) * k));
const HP = (ch, k) => Math.round((4 + 3 * L(ch)) * k);
const PIECE = { head: 0.8, chest: 1.4, legs: 1.0, feet: 0.6 };

// One row per chapter set: a name, a palette and, per class, the parts it is cut from.
//   [name, Chibi part id, color, color2?]
const SETS = [
  { ch: 0, set: 'Homespun', pal: ['#8a6a4a', '#d8c8a0'], cls: {
    vanguard: { weapon: ["Millwright's Greatsword", 'fh_greatsword', '#b9c2cc'], head: ['Padded Cap', 'leather_cap'], chest: ['Quilted Jack', 'gambeson'], legs: ['Work Breeches', 'breeches'], feet: ['Hobnail Boots', 'boots'] },
    duelist: { weapon: ['Kitchen Knife', 'fh_dagger', '#c9ccd2'], offhand: ['Paring Knife', 'fh_dagger', '#aab0b8'], head: ['Red Bandana', 'bandana', '#a83a2a'], chest: ['Patched Tunic', 'tunic'], legs: ['Field Leggings', 'leggings'], feet: ['Soft Boots', 'soft_boots'] },
    arcanist: { weapon: ['Willow Crook', 'staff_crook', '#8a6a44'], head: ['Wide Straw Hat', 'straw', '#d8c070'], chest: ['Hedge Robe', 'robe'], legs: ['Wool Trousers', 'pants'], feet: ['Rope Sandals', 'sandals'] },
    warden: { weapon: ["Smith's Mace", 'fh_mace', '#9aa0a8'], offhand: ['Barrel-lid Shield', 'round_shield', '#7a5a3a'], head: ['Chain Coif', 'chain_coif', '#8a8f98'], chest: ['Padded Hauberk', 'gambeson'], legs: ['Thick Breeches', 'breeches'], feet: ['Field Boots', 'boots'] },
  } },
  { ch: 1, set: 'Briarwood', pal: ['#3e5a2e', '#8a5a2a'], cls: {
    vanguard: { weapon: ["Woodcutter's Greataxe", 'fh_greataxe', '#a8b0a0'], head: ['Wolfskin Helm', 'wolf_helm', '#6a6258'], chest: ['Furred Tunic', 'fur_tunic', '#6a5a44'], legs: ['Bark Greaves', 'greaves', '#5a4a32'], feet: ['Root Boots', 'heavy', '#4a3a28'] },
    duelist: { weapon: ['Thornleaf', 'g5_leafblade', '#7aa04a'], offhand: ['Thornleaf Twin', 'g5_leafblade', '#6a9040'], head: ['Leaf Slouch Hat', 'g5_leather_slouch'], chest: ['Briar Brigandine', 'g5_leather_brigandine'], legs: ['Briar Chaps', 'g5_leather_chaps'], feet: ['Moss-soft Boots', 'g5_leather_cuffboots'] },
    arcanist: { weapon: ['Briarheart Staff', 'g5_staff_branch', '#6b4a2a'], head: ['Witchwood Hood', 'hood'], chest: ['Thorn-trim Robe', 'trim_robe'], legs: ['Moss Pleats', 'g5_cloth_pleats'], feet: ['Curled Slippers', 'g5_cloth_curltoes'] },
    warden: { weapon: ['Thornstar', 'g5_morningstar', '#8a9a6a'], offhand: ['Oak Buckler', 'buckler', '#6b4a2a'], head: ['Mossy Mail Cap', 'g5_mail_cap'], chest: ['Ivy Hauberk', 'g5_mail_hauberk'], legs: ['Ivy Chausses', 'g5_mail_chausses'], feet: ['Splinted Boots', 'g5_mail_splints'] },
  } },
  { ch: 2, set: 'Tidewrack', pal: ['#2e5a78', '#e8e0cc'], cls: {
    vanguard: { weapon: ["Dockmaster's Headsman", 'g5_headsman', '#c8d0d8'], head: ['Barnacle Helm', 'war_helm'], chest: ['Saltplate Cuirass', 'scale_plate'], legs: ['Salt Greaves', 'greaves'], feet: ['Wading Boots', 'heavy'] },
    duelist: { weapon: ['Gull Sabre', 'fh_sabre', '#d8e0e8'], offhand: ['Hook Knife', 'g5_kris', '#b0b8c0'], head: ['Sailor Tricorn', 'tricorn'], chest: ["Smuggler's Coat", 'open_coat'], legs: ['Deck Breeches', 'breeches'], feet: ['Knee Boots', 'knee_boots'] },
    arcanist: { weapon: ['Tidewater Lens', 'g5_staff_lens', '#7ac0e0'], head: ['Spray Hood', 'hood'], chest: ['Saltmere Sash Robe', 'sash_robe'], legs: ['Sailcloth Skirt', 'long_skirt'], feet: ['Reef Sandals', 'sandals'] },
    warden: { weapon: ['Anchor-head Hammer', 'fh_hammer', '#8a96a2'], offhand: ['Harbour Targe', 'g5_targe', '#2e5a78'], head: ['Pier Helm', 'helmet'], chest: ['Netted Hauberk', 'hauberk'], legs: ['Salt Chausses', 'g5_mail_chausses'], feet: ['Tarred Boots', 'work_boots'] },
  } },
  { ch: 3, set: 'Lantern-iron', pal: ['#2c3122', '#c6e05a'], cls: {
    vanguard: { weapon: ['Penitent Flamberge', 'g5_flamberge', '#d0d8b0'], head: ['Order Armet', 'g5_plate_armet'], chest: ['Lantern Cuirass', 'g5_plate_cuirass'], legs: ['Lantern Cuisses', 'g5_plate_cuisses'], feet: ['Lantern Sabatons', 'g5_plate_sabatons'] },
    duelist: { weapon: ['Vigil Rapier', 'fh_rapier', '#d8e0b0'], offhand: ['Wick Dagger', 'fh_dagger', '#c6e05a'], head: ['Vigil Hood', 'hood_down'], chest: ['Penitent Harness', 'strapped_leather'], legs: ['Vigil Leggings', 'leggings'], feet: ['Cloister Boots', 'ankle_boots'] },
    arcanist: { weapon: ['Halo Staff', 'g5_staff_halo', '#d8ff6a'], head: ['Rune Helm', 'rune_helm'], chest: ['High-collar Robe', 'high_collar_robe'], legs: ['Cloister Pleats', 'g5_cloth_pleats'], feet: ['Cloister Slippers', 'g5_cloth_curltoes'] },
    warden: { weapon: ['Crown Sceptre', 'g5_crownsceptre', '#c6e05a'], offhand: ['Sun Scutcheon', 'g5_scutcheon', '#3e4a22', 'sun'], head: ['Plate Helm', 'plate_helm'], chest: ['Order Surcoat', 'surcoat'], legs: ['Order Chausses', 'g5_mail_chausses'], feet: ['Order Splints', 'g5_mail_splints'] },
  } },
  { ch: 4, set: 'Wyrmscale', pal: ['#4a5a68', '#e0b040'], cls: {
    vanguard: { weapon: ['Spinebreaker Hammer', 'g5_stonemaul', '#7a8a96'], head: ['Wyrm Helm', 'dragon_helm'], chest: ['Scale Plate', 'scale_plate'], legs: ['Scale Greaves', 'greaves'], feet: ['Clawed Sabatons', 'g5_plate_sabatons'] },
    duelist: { weapon: ['Fang Kris', 'g5_kris', '#e0e8f0'], offhand: ['Fang Kris Twin', 'g5_kris', '#d0d8e0'], head: ['Scale Mask', 'war_helm'], chest: ['Scaled Doublet', 'doublet'], legs: ['Scaled Chaps', 'g5_leather_chaps'], feet: ['Ridge Boots', 'g5_leather_cuffboots'] },
    arcanist: { weapon: ['Horn Staff', 'g5_staff_horn', '#e0d0a0'], head: ['Horned Circlet', 'circlet'], chest: ['Smoke Vestment', 'g5_cloth_vestment'], legs: ['Ash Pleats', 'g5_cloth_pleats'], feet: ['Ash Curltoes', 'g5_cloth_curltoes'] },
    warden: { weapon: ['Spine Mallet', 'g5_mallet', '#8a96a2'], offhand: ['Scale Pavise', 'g5_pavise', '#4a5a68'], head: ['Crested Helm', 'horned_helm'], chest: ['Scale Hauberk', 'g5_mail_hauberk'], legs: ['Scale Chausses', 'g5_mail_chausses'], feet: ['Scale Splints', 'g5_mail_splints'] },
  } },
  { ch: 5, set: 'Crownfire', pal: ['#e8dcc0', '#d8a020'], cls: {
    vanguard: { weapon: ['Crownfire Greatsword', 'greatsword', '#ffe080'], head: ['Crowned Helm', 'great_helm'], chest: ['Crownfire Plate', 'plate'], legs: ['Crownfire Greaves', 'g5_plate_cuisses'], feet: ['Gilded Sabatons', 'g5_plate_sabatons'] },
    duelist: { weapon: ['Sunsplit Sabre', 'saber', '#ffe080'], offhand: ['Moonsplit Sabre', 'tv_scimitar', '#d0d8ff'], head: ['Gold Circlet', 'circlet'], chest: ['Silk Duster', 'silks'], legs: ['Gilded Leggings', 'leggings'], feet: ['Gilded Boots', 'knee_boots'] },
    arcanist: { weapon: ['Spire of Crownhollow', 'g5_staff_spire', '#ffe080'], head: ['Starlit Hat', 'wizard'], chest: ['Crownfire Robe', 'trim_robe'], legs: ['Gilded Pleats', 'g5_cloth_pleats'], feet: ['Gilded Curltoes', 'g5_cloth_curltoes'] },
    warden: { weapon: ['Dawnstar', 'g5_morningstar', '#ffe080'], offhand: ['Aegis of the Bells', 'tower_shield', '#e8dcc0', 'sun'], head: ['Bell Helm', 'plate_helm'], chest: ['Crownfire Surcoat', 'surcoat'], legs: ['Gilded Chausses', 'g5_mail_chausses'], feet: ['Gilded Splints', 'g5_mail_splints'] },
  } },
  // ---- Acts II and III (tiers 6..11; the two Act II roads share tiers 6..8, the four Act III roads 9..11)
  { ch: 6, set: 'Hollow-hunter', pal: ['#3a4a5a', '#a8c8e0'], cls: {
    vanguard: { weapon: ['Gravecutter', 'fh_greataxe', '#c8d8e8'], head: ['Lamp-hood Helm', 'great_helm'], chest: ['Rootproof Coat', 'scale_plate'], legs: ['Trench Greaves', 'greaves'], feet: ['Mire Boots', 'heavy'] },
    duelist: { weapon: ['Rootsnip', 'fh_sabre', '#d8e8f0'], offhand: ['Rootsnip Twin', 'g5_kris', '#b8c8d8'], head: ['Watch Hood', 'hood_down'], chest: ["Hunter's Jerkin", 'g5_leather_brigandine'], legs: ['Trench Chaps', 'g5_leather_chaps'], feet: ['Quiet Boots', 'g5_leather_cuffboots'] },
    arcanist: { weapon: ['Bluelamp Staff', 'g5_staff_lens', '#9ad8ff'], head: ['Mist Hood', 'hood'], chest: ['Gravewarden Robe', 'high_collar_robe'], legs: ['Mist Pleats', 'g5_cloth_pleats'], feet: ['Damp Slippers', 'g5_cloth_curltoes'] },
    warden: { weapon: ['Lantern Flail', 'g5_morningstar', '#a8c8e0'], offhand: ['Grave-door Shield', 'g5_pavise', '#3a4a5a'], head: ['Vigil Coif', 'g5_mail_cap'], chest: ['Watchman Hauberk', 'g5_mail_hauberk'], legs: ['Watch Chausses', 'g5_mail_chausses'], feet: ['Watch Splints', 'g5_mail_splints'] },
  } },
  { ch: 7, set: 'Silver Outlaw', pal: ['#b8c0cc', '#2a3a6a'], cls: {
    vanguard: { weapon: ['Outlaw Headsman', 'g5_headsman', '#e0e8f0'], head: ['Stripped Armet', 'g5_plate_armet'], chest: ['Defaced Cuirass', 'g5_plate_cuirass'], legs: ['Silver Cuisses', 'g5_plate_cuisses'], feet: ['Silver Sabatons', 'g5_plate_sabatons'] },
    duelist: { weapon: ['Highway Rapier', 'fh_rapier', '#e8f0f8'], offhand: ['Purse-cutter', 'fh_dagger', '#c0c8d8'], head: ['Outlaw Tricorn', 'tricorn'], chest: ['Stolen Silks', 'silks'], legs: ['Road Leggings', 'leggings'], feet: ['Highway Boots', 'knee_boots'] },
    arcanist: { weapon: ['Moonsilver Rod', 'g5_staff_halo', '#e0e8ff'], head: ['Silver Circlet', 'circlet'], chest: ['Exile Vestment', 'g5_cloth_vestment'], legs: ['Exile Pleats', 'g5_cloth_pleats'], feet: ['Exile Curltoes', 'g5_cloth_curltoes'] },
    warden: { weapon: ['Kingsway Hammer', 'fh_hammer', '#d0d8e0'], offhand: ['Torn-crest Shield', 'kite_shield', '#2a3a6a', 'sun'], head: ['Silver Plate Helm', 'plate_helm'], chest: ['Outlaw Surcoat', 'surcoat'], legs: ['Silver Chausses', 'g5_mail_chausses'], feet: ['Silver Splints', 'g5_mail_splints'] },
  } },
  { ch: 8, set: 'Kiln-glass', pal: ['#2e4a32', '#7affa0'], cls: {
    vanguard: { weapon: ['Glassfire Flamberge', 'g5_flamberge', '#9affb8'], head: ['Kiln Helm', 'war_helm'], chest: ['Slag Plate', 'plate'], legs: ['Slag Greaves', 'greaves'], feet: ['Ashwalk Sabatons', 'g5_plate_sabatons'] },
    duelist: { weapon: ['Green Shard', 'g5_leafblade', '#9affb8'], offhand: ['Green Splinter', 'g5_kris', '#7ae098'], head: ['Glassblower Hood', 'hood_down'], chest: ['Furnace Harness', 'strapped_leather'], legs: ['Furnace Leggings', 'leggings'], feet: ['Ash Boots', 'ankle_boots'] },
    arcanist: { weapon: ['Kilnheart Staff', 'staff_orb', '#7affa0'], head: ['Glass Crown', 'rune_helm'], chest: ['Kilnkeeper Robe', 'trim_robe'], legs: ['Glass Pleats', 'g5_cloth_pleats'], feet: ['Cinder Slippers', 'g5_cloth_curltoes'] },
    warden: { weapon: ['Glass Sceptre', 'g5_crownsceptre', '#9affb8'], offhand: ['Furnace Door', 'tower_shield', '#2e4a32'], head: ['Kiln Plate Helm', 'plate_helm'], chest: ['Kiln Hauberk', 'hauberk'], legs: ['Kiln Chausses', 'g5_mail_chausses'], feet: ['Kiln Splints', 'g5_mail_splints'] },
  } },
  { ch: 9, set: 'Wyrmfriend', pal: ['#6a4a2a', '#ffc860'], cls: {
    vanguard: { weapon: ['Spine-bone Greatsword', 'greatsword', '#fff0c8'], head: ['Wyrmfriend Helm', 'dragon_helm'], chest: ['Gold-scale Plate', 'scale_plate'], legs: ['Gold-scale Greaves', 'greaves'], feet: ['Talon Sabatons', 'g5_plate_sabatons'] },
    duelist: { weapon: ['Ember-tooth', 'g5_kris', '#ffd080'], offhand: ['Ember-tooth Twin', 'g5_kris', '#ffc060'], head: ['Wind Mask', 'war_helm'], chest: ['Scale Duster', 'open_coat'], legs: ['Scale Leggings', 'leggings'], feet: ['Rider Boots', 'knee_boots'] },
    arcanist: { weapon: ['Horn of the Old Wyrm', 'g5_staff_horn', '#ffe0a0'], head: ['Sunhorn Circlet', 'circlet'], chest: ['Flight Robe', 'sash_robe'], legs: ['Flight Pleats', 'g5_cloth_pleats'], feet: ['Flight Curltoes', 'g5_cloth_curltoes'] },
    warden: { weapon: ['Sunscale Mallet', 'g5_mallet', '#ffd080'], offhand: ['Spine-plate Shield', 'g5_scutcheon', '#6a4a2a', 'sun'], head: ['Crested Wyrm Helm', 'horned_helm'], chest: ['Wyrmfriend Hauberk', 'g5_mail_hauberk'], legs: ['Wyrmfriend Chausses', 'g5_mail_chausses'], feet: ['Wyrmfriend Splints', 'g5_mail_splints'] },
  } },
  { ch: 10, set: 'Bellwright', pal: ['#8a5a2a', '#f0d090'], cls: {
    vanguard: { weapon: ['Clapper Hammer', 'g5_stonemaul', '#d0a060'], head: ['Bell Helm', 'great_helm'], chest: ['Bronze Plate', 'g5_plate_cuirass'], legs: ['Bronze Cuisses', 'g5_plate_cuisses'], feet: ['Bronze Sabatons', 'g5_plate_sabatons'] },
    duelist: { weapon: ['Tuning Blade', 'saber', '#f0d090'], offhand: ['Tuning Fork', 'fh_dagger', '#d0b070'], head: ['Founder Cap', 'leather_cap'], chest: ['Foundry Apron', 'g5_leather_brigandine'], legs: ['Founder Chaps', 'g5_leather_chaps'], feet: ['Founder Boots', 'g5_leather_cuffboots'] },
    arcanist: { weapon: ['Chime Staff', 'g5_staff_spire', '#f0d090'], head: ['Chime Hood', 'hood'], chest: ['Ringer Robe', 'trim_robe'], legs: ['Ringer Skirt', 'long_skirt'], feet: ['Ringer Sandals', 'sandals'] },
    warden: { weapon: ['Bell Mace', 'fh_mace', '#d0a060'], offhand: ['Bellmouth Shield', 'round_shield', '#8a5a2a'], head: ['Founder Helm', 'helmet'], chest: ['Bronze Hauberk', 'hauberk'], legs: ['Bronze Chausses', 'g5_mail_chausses'], feet: ['Bronze Splints', 'g5_mail_splints'] },
  } },
  { ch: 11, set: 'Unbound', pal: ['#2a1a3a', '#ff8a3a'], cls: {
    vanguard: { weapon: ['Chainbreaker', 'fh_greatsword', '#ffb070'], head: ['Unbound Helm', 'dragon_helm'], chest: ['Unbound Plate', 'plate'], legs: ['Unbound Greaves', 'greaves'], feet: ['Unbound Sabatons', 'g5_plate_sabatons'] },
    duelist: { weapon: ['Last Light', 'fh_sabre', '#ffd0a0'], offhand: ['First Light', 'tv_scimitar', '#ffb070'], head: ['Unbound Circlet', 'circlet'], chest: ['Unbound Duster', 'silks'], legs: ['Unbound Leggings', 'leggings'], feet: ['Unbound Boots', 'knee_boots'] },
    arcanist: { weapon: ['Open Sky Staff', 'g5_staff_spire', '#ffb070'], head: ['Starlit Crown', 'wizard'], chest: ['Unbound Robe', 'high_collar_robe'], legs: ['Unbound Pleats', 'g5_cloth_pleats'], feet: ['Unbound Curltoes', 'g5_cloth_curltoes'] },
    warden: { weapon: ['Dawnbreaker', 'g5_morningstar', '#ffd0a0'], offhand: ['Unbound Aegis', 'tower_shield', '#2a1a3a', 'sun'], head: ['Unbound Plate Helm', 'plate_helm'], chest: ['Unbound Surcoat', 'surcoat'], legs: ['Unbound Chausses', 'g5_mail_chausses'], feet: ['Unbound Splints', 'g5_mail_splints'] },
  } },
];

// How each class holds its weapon (§5b: one field drives the card's first line).
const HAND = { vanguard: 'two', arcanist: 'two', duelist: 'one', warden: 'one' };
// Where each part of a set goes on the body (items.json `look`, drawn by hd-map.js wornOf → Tabard).
const AV = { weapon: 'held', offhand: 'offhand', head: 'hat', chest: 'top', legs: 'bottom', feet: 'shoes' };
// One word for a class's whole armour set (R3: "Homespun Leathers", "Crownfire Wargear").
const SUIT = { vanguard: 'Wargear', duelist: 'Leathers', arcanist: 'Robes', warden: 'Mail' };

const items = [];
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
// Off hands (R3): the off hand sets Defend. `offKind` — block: shield, buckler, ward (a ward focus: Mana Ward from level 7);
// dodge: blade, bracers, focus, censer. Every class has both kinds by tier 5.
const OFF = {
  shield: ch => ({ def: DEF(ch, 1.2), block: 4 + ch }),                                   // Warden: block
  blade: ch => ({ power: Math.round(PW(ch) * 0.45), crit: 2 + ch }),                       // Duelist: dodge
  censer: ch => ({ def: DEF(ch, 0.6), spell: Math.round(PW(ch) * 0.35) }),                 // Warden: dodge, +10% healing
  buckler: ch => ({ def: DEF(ch, 0.9), block: 3 + ch }),                                   // Duelist: block
  bracers: ch => ({ def: DEF(ch, 0.7), crit: 1 + Math.floor(ch / 2) }),                   // Vanguard: dodge
  strap: ch => ({ def: DEF(ch, 1.0), block: 3 + ch }),                                     // Vanguard: block (the two-hander still held)
  focus: ch => ({ spell: Math.round(PW(ch) * 0.2), hp: HP(ch, 0.3) }),                     // Arcanist: dodge (the blink)
  ward: ch => ({ spell: Math.round(PW(ch) * 0.15), def: DEF(ch, 0.5), block: 3 + ch }),    // Arcanist: block (Mana Ward)
};
// Vanguard bracers (Tabard `bracers_*`, worn on the forearms) and Arcanist foci (Tabard props worn at the hip: the
// staff keeps both hands), one per tier: [name, Tabard id]
const BRACERS = [['Rope-bound Bracers', 'bracers_pilgrim'], ['Thornbloom Bindings', 'bracers_thornbloom'], ['Saltwind Bracers', 'bracers_saltwind'],
  ['Penitent Vambraces', 'bracers_ironlink'], ['Scaleback Bracers', 'bracers_drakehide'], ['Goldmane Vambraces', 'bracers_goldmane'],
  ['Lamp-watch Bracers', 'bracers_northwatch'], ['Stripped Vambraces', 'bracers_stormvane'], ['Slagguard Vambraces', 'bracers_ironjaw'],
  ['Talon Bracers', 'bracers_gryphonmark'], ['Bronze Wristguards', 'bracers_copperwick'], ['Unbound Vambraces', 'bracers_bulwark']];
const FOCI = [['Hedge Almanac', 'wpn_tome_folio'], ['Briar Lamp', 'wpn_lantern_tinwork'], ['Tidewrack Codex', 'wpn_tome_codex'],
  ['Vigil Cresset', 'wpn_lantern_cresset'], ['Scale-bound Tome', 'held_ow-tome'], ['Crownfire Lantern', 'wpn_lantern_storm'],
  ['Grave-lamp Grimoire', 'wpn_tome_chained'], ['Exile Lamp', 'wpn_lantern_tinwork'], ['Glassblower’s Folio', 'wpn_tome_folio'],
  ['Sunhorn Cresset', 'wpn_lantern_cresset'], ['Ringer’s Codex', 'wpn_tome_codex'], ['Open Sky Lantern', 'wpn_lantern_storm']];
// The second kind of off hand, at tiers 2 / 5 / 8 / 11: [tier, class, kind, name, look]
const SECOND = [
  [2, 'warden', 'censer', 'Harbour Censer', { hip: { id: 'held_censer' } }], [5, 'warden', 'censer', 'Crownfire Censer', { hip: { id: 'held_censer' } }],
  [8, 'warden', 'censer', 'Kiln Censer', { hip: { id: 'held_censer' } }], [11, 'warden', 'censer', 'Dawn Censer', { hip: { id: 'held_censer' } }],
  [2, 'duelist', 'buckler', 'Parrying Buckler', { offhand: { id: 'small_targe', color: '#8a96a2' } }], [5, 'duelist', 'buckler', 'Gilded Buckler', { offhand: { id: 'small_targe', color: '#d8a020' } }],
  [8, 'duelist', 'buckler', 'Kiln-glass Buckler', { offhand: { id: 'oak_buckler', color: '#2e4a32' } }], [11, 'duelist', 'buckler', 'Unbound Buckler', { offhand: { id: 'small_targe', color: '#2a1a3a' } }],
  [2, 'vanguard', 'strap', 'Strapped Targe', { offhand: { id: 'small_targe', color: '#2e5a78' } }], [5, 'vanguard', 'strap', 'Crownfire Arm-shield', { offhand: { id: 'oak_buckler', color: '#d8a020' } }],
  [8, 'vanguard', 'strap', 'Slag Arm-shield', { offhand: { id: 'strap_scutcheon', color: '#2e4a32' } }], [11, 'vanguard', 'strap', 'Unbound Arm-shield', { offhand: { id: 'strap_scutcheon', color: '#2a1a3a' } }],
  [2, 'arcanist', 'ward', 'Tidepearl Ward', { hip: { id: 'wpn_orb_tidepearl' } }], [5, 'arcanist', 'ward', 'Armillary Ward', { hip: { id: 'wpn_orb_armillary' } }],
  [8, 'arcanist', 'ward', 'Starglass Ward', { hip: { id: 'wpn_orb_starglass' } }], [11, 'arcanist', 'ward', 'Seer’s Ward', { hip: { id: 'held_ow-orb' } }],
];
const SECOND_ID = { censer: 'censer', buckler: 'buckler', strap: 'shield', ward: 'ward' };

for (const S of SETS) {
  for (const [cls, parts] of Object.entries(S.cls)) {
    const colorOf = (slot, color) => color || (slot === 'chest' || slot === 'head' ? S.pal[0] : shade(S.pal[0], slot === 'feet' ? -0.25 : -0.1));
    // the weapon
    { const [name, part, color] = parts.weapon;
      const stats = { power: PW(S.ch) }; if (cls === 'arcanist') stats.spell = Math.round(PW(S.ch) * 0.5);
      items.push({ id: `${slug(S.set)}_${cls}_weapon`, name, slot: 'weapon', cls: [cls], chapter: S.ch, set: S.set,
        hand: HAND[cls] === 'two' ? 'two' : (cls === 'duelist' ? 'one' : 'main'), look: { held: { id: part, color: colorOf('weapon', color), color2: S.pal[1] } }, stats }); }
    // the armour: one whole set — head, body, legs and feet together; its numbers are the four old pieces added up
    { const look = {}, stats = { def: 0, hp: 0 };
      for (const slot of ['head', 'chest', 'legs', 'feet']) {
        const [, part, color] = parts[slot];
        look[AV[slot]] = { id: part, color: colorOf(slot, color), color2: S.pal[1] };
        stats.def += DEF(S.ch, PIECE[slot]); stats.hp += HP(S.ch, PIECE[slot]);
      }
      items.push({ id: `${slug(S.set)}_${cls}_armour`, name: `${S.set} ${SUIT[cls]}`, slot: 'armour', cls: [cls], chapter: S.ch, set: S.set,
        parts: ['head', 'chest', 'legs', 'feet'].map(s => parts[s][0]), look, stats }); }
    // the off hand of the first kind, every tier
    const kind = { warden: 'shield', duelist: 'blade', vanguard: 'bracers', arcanist: 'focus' }[cls];
    let name, look;
    if (kind === 'bracers') { [name] = BRACERS[S.ch]; look = { bracers: { id: BRACERS[S.ch][1] } }; }
    else if (kind === 'focus') { [name] = FOCI[S.ch]; look = { hip: { id: FOCI[S.ch][1] } }; }
    else { const [nm, part, color, extra] = parts.offhand; name = nm; look = { offhand: { id: part, color: colorOf('offhand', color), color2: S.pal[1], ...(extra ? { emblem: extra } : {}) } }; }
    items.push({ id: `${slug(S.set)}_${cls}_offhand`, name, slot: 'offhand', cls: [cls], chapter: S.ch, set: S.set, hand: 'off', offKind: kind, look, stats: OFF[kind](S.ch),
      ...(kind === 'censer' ? { effect: { id: 'healbonus', amount: 0.1 } } : {}) });
  }
  for (const [ch, cls, kind, name, look] of SECOND) if (ch === S.ch) {
    items.push({ id: `${slug(S.set)}_${cls}_${SECOND_ID[kind]}`, name, slot: 'offhand', cls: [cls], chapter: ch, set: S.set, hand: 'off', offKind: kind, look, stats: OFF[kind](ch),
      ...(kind === 'censer' ? { effect: { id: 'healbonus', amount: 0.1 } } : {}) });
  }
}

// Trinkets (any hero): stat charms (mana lines became spell power in R3), the spell trinkets — `spell` = the spell
// becomes this one (class trinkets), `mod` = the hero's spell changes (any class; js/sim/spells.js applyMod) — and the
// legendaries below. Spell trinkets drop from their tier on (`anyTier`); their bonus lines grow with the place found.
const TRINKETS = [
  [0, 'Bell-copper Pendant', 'pendant', '#c87a3a', { hp: 12, regen: 1 }],
  [1, 'Briar Torc', 'g5_torc', '#6a9040', { crit: 4, power: 2 }],
  [2, 'Pearl Crescent', 'crescent', '#e8e0cc', { spell: 4, hp: 14 }],
  [3, 'Penitent Beads', 'prayer_beads', '#c6e05a', { def: 6, hp: 30 }],
  [4, 'Wyrm-tooth Charm', 'pendant', '#e0d0a0', { power: 6, crit: 5 }],
  [5, 'Crownfire Torc', 'g5_torc', '#ffe080', { power: 8, hp: 50, spell: 4 }],
  [6, 'Grave-lamp Charm', 'pendant', '#9ad8ff', { def: 10, hp: 70 }],
  [7, 'Outlaw Signet', 'g5_torc', '#d0d8e0', { crit: 8, power: 10 }],
  [8, 'Kiln Bead', 'prayer_beads', '#7affa0', { spell: 10, regen: 2 }],
  [9, 'Scale of the Old Wyrm', 'pendant', '#ffc860', { power: 13, hp: 90 }],
  [10, 'Little Bell', 'crescent', '#f0d090', { def: 16, hp: 120 }],
  [11, 'Open Sky Torc', 'g5_torc', '#ff8a3a', { power: 16, crit: 8, hp: 110 }],
];
const ALL = ['vanguard', 'duelist', 'arcanist', 'warden'];
for (const [ch, name, part, color, stats] of TRINKETS) items.push({ id: `trinket_${slug(name)}`, name, slot: 'trinket', cls: ALL, chapter: ch, set: 'Trinket', look: { accessory: { id: part, color } }, stats });
// Spell trinkets (R3, owner 2026-12-16: "Items could replace the spell or modify it")
const SPELL_TRINKETS = [
  // replace: the class's spell becomes another one (the spells of the old three-a-class system)
  [1, 'Whirlwind Charm', ['vanguard'], { spell: 'iron_gale', about: 'Hold Spell to spin with your blade, hitting everyone around you again and again. You can walk slowly while you spin.' }, 'g5_torc', '#b9c2cc'],
  [3, 'Ironbark Charm', ['vanguard'], { spell: 'iron_skin', about: 'Your skin turns to bark for 9 s: you take much less damage, nothing makes you flinch, and anyone who hits you up close is hurt back.' }, 'pendant', '#6b4a2a'],
  [1, 'Fan of Knives', ['duelist'], { spell: 'blade_fan', about: 'Throw seven knives in a fan ahead of you. Each one flies through everyone in its way.' }, 'crescent', '#c9ccd2'],
  [3, 'Hundredfold Sash', ['duelist'], { spell: 'hundred_cuts', about: 'A storm of quick cuts on everyone in front of you, ending in a burst that throws them off their feet.' }, 'g5_torc', '#a83a2a'],
  [1, 'Frost Lens', ['arcanist'], { spell: 'frost_ring', about: 'A ring of frost bursts out around you and freezes everyone it touches. Frozen enemies take more damage from you.' }, 'pendant', '#9ad8ff'],
  [3, 'Star Lens', ['arcanist'], { spell: 'meteor', about: 'Call a falling star down a few steps ahead of you. It lands a moment later with a huge blast and leaves enemies burning.' }, 'pendant', '#ffb040'],
  [1, 'Judgement Censer', ['warden'], { spell: 'smite', about: 'Light strikes the nearest enemy and throws them in the air; a wider ring follows and stuns everyone near them, and the light mends you a little.' }, 'prayer_beads', '#ffe080'],
  [3, 'Sanctuary Bell', ['warden'], { spell: 'sanctuary', about: 'Ring a circle of light for 8 s: partners inside heal, enemies inside are slowed and burned.' }, 'crescent', '#f0d090'],
  // change: any hero's spell, whatever it is
  [1, 'Cinder Bead', ALL, { mod: { id: 'ember', burn: 3, burnK: 0.2 } }, 'prayer_beads', '#ff7a2a'],
  [2, 'Frostbite Charm', ALL, { mod: { id: 'frostbite', slow: 0.4, slowTime: 2 } }, 'pendant', '#a8d8ff'],
  [2, 'Quickwick', ALL, { mod: { id: 'quick', charge: 1 / 1.3, power: 0.8, heal: 0.8 } }, 'g5_torc', '#ffd060'],
  [3, 'Wide Bell', ALL, { mod: { id: 'wide', size: 1.35, power: 0.85 } }, 'crescent', '#c87a3a'],
  [4, 'Echo Stone', ALL, { mod: { id: 'echo', echo: 0.5, delay: 0.5 } }, 'pendant', '#c07af0'],
  [4, 'Mender’s Ring', ALL, { mod: { id: 'mend', mend: 0.06, most: 3 } }, 'g5_torc', '#7ad070'],
];
const SPELLS = JSON.parse(readFileSync(resolve(dirname(OUT), 'classes.json'), 'utf8')).spells;
for (const [ch, name, cls, what, part, color] of SPELL_TRINKETS) {
  if (what.spell && !SPELLS[what.spell]) throw new Error(`${name}: no spell ${what.spell} in classes.json`);
  items.push({ id: `trinket_${slug(name)}`, name, slot: 'trinket', cls, chapter: ch, set: 'Spell charm', anyTier: true, look: { accessory: { id: part, color } }, stats: {},
    ...what, ...(what.spell ? { spellName: SPELLS[what.spell].name } : {}) });
}

// Legendaries: one per class + two trinkets; always drop as Legendary and carry a rule (js/sim/brawl.js `effect`).
const LEGEND = [
  { id: 'leg_bellbreaker', name: 'Bellbreaker', slot: 'weapon', cls: ['vanguard'], hand: 'two', chapter: 3, look: { held: { id: 'g5_stonemaul', color: '#d8a020', color2: '#fff0c0' } }, stats: { power: PW(3) + 6 }, effect: { id: 'shockwave', r: 2.4, dmg: 0.8 } },
  { id: 'leg_twin_fang', name: 'Twin Fang', slot: 'weapon', cls: ['duelist'], hand: 'one', chapter: 2, look: { held: { id: 'g5_kris', color: '#e04a4a' } }, stats: { power: PW(2) + 4, crit: 6 }, effect: { id: 'echo', chance: 0.25 } },
  { id: 'leg_three_flames', name: 'Staff of Three Flames', slot: 'weapon', cls: ['arcanist'], hand: 'two', chapter: 4, look: { held: { id: 'staff_orb', color: '#ff7a2a', color2: '#ffd060' } }, stats: { power: PW(4) + 4, spell: PW(4) }, effect: { id: 'splitbolt', n: 3 } },
  { id: 'leg_mercy', name: 'Mercy of Millbrook', slot: 'offhand', cls: ['warden'], hand: 'off', offKind: 'shield', chapter: 1, look: { offhand: { id: 'kite_shield', color: '#e8dcc0', emblem: 'sun' } }, stats: { def: DEF(1, 1.6), block: 10 }, effect: { id: 'blockheal', amount: 0.04 } },
  { id: 'leg_rook_ring', name: "Grell's Lucky Hook", slot: 'trinket', cls: ['vanguard', 'duelist', 'arcanist', 'warden'], chapter: 2, look: { accessory: { id: 'g5_torc', color: '#2a2a30' } }, stats: { crit: 6 }, effect: { id: 'leech', amount: 0.05 } },
  { id: 'leg_rootsong', name: 'Rootsong', slot: 'weapon', cls: ['duelist'], hand: 'one', chapter: 8, look: { held: { id: 'g5_leafblade', color: '#9ad8ff' } }, stats: { power: PW(8) + 8, crit: 8 }, effect: { id: 'echo', chance: 0.3 } },
  { id: 'leg_wyrmheart', name: 'Wyrmheart Staff', slot: 'weapon', cls: ['arcanist'], hand: 'two', chapter: 10, look: { held: { id: 'g5_staff_horn', color: '#ffb040', color2: '#ffe8a0' } }, stats: { power: PW(10) + 6, spell: PW(10) }, effect: { id: 'splitbolt', n: 3 } },
  { id: 'leg_great_bell', name: 'Clapper of the Great Bell', slot: 'weapon', cls: ['vanguard'], hand: 'two', chapter: 10, look: { held: { id: 'g5_stonemaul', color: '#f0d090', color2: '#fff8e0' } }, stats: { power: PW(10) + 10 }, effect: { id: 'shockwave', r: 3, dmg: 1 } },
  { id: 'leg_queens_wall', name: "The Queen's Wall", slot: 'offhand', cls: ['warden'], hand: 'off', offKind: 'shield', chapter: 9, look: { offhand: { id: 'tower_shield', color: '#b8c0cc', emblem: 'sun' } }, stats: { def: DEF(9, 1.6), block: 16 }, effect: { id: 'blockheal', amount: 0.05 } },
  { id: 'leg_last_bell', name: 'The Last Bell', slot: 'trinket', cls: ['vanguard', 'duelist', 'arcanist', 'warden'], chapter: 5, look: { accessory: { id: 'pendant', color: '#ffe080' } }, stats: { hp: 60 }, effect: { id: 'extralife' } },
];
for (const it of LEGEND) items.push({ ...it, set: 'Legendary', legendary: true });

const doc = {
  _doc: 'Generated by tools/build-items.mjs — edit the tables there, not this file. Common numbers; rarity scales them (js/sim/items.js).',
  rarity: [
    { id: 'common', name: 'Common', mul: 1, lines: 0, color: '#c8c4bc' },
    { id: 'fine', name: 'Fine', mul: 1.15, lines: 1, color: '#7ad070' },
    { id: 'rare', name: 'Rare', mul: 1.35, lines: 2, color: '#5aa8f0' },
    { id: 'storied', name: 'Storied', mul: 1.6, lines: 3, color: '#c07af0' },
    { id: 'legendary', name: 'Legendary', mul: 1.9, lines: 3, color: '#f0a030' },
  ],
  // Bonus lines a Fine+ item rolls (per tier scale = 1 + tier * 0.6).
  bonus: [
    { stat: 'power', min: 1, max: 3 }, { stat: 'def', min: 1, max: 3 }, { stat: 'hp', min: 6, max: 14 },
    { stat: 'crit', min: 1, max: 3 }, { stat: 'regen', min: 0.5, max: 1.2 }, { stat: 'spell', min: 1, max: 4 },
  ],
  // an armour set is four pieces in one: its bonus lines are this many times bigger (R3)
  armourBonus: 2,
  // Rarity odds by chapter (weights for common..legendary-sized storied; true legendaries are their own drops).
  odds: [[70, 25, 5, 0], [55, 32, 11, 2], [45, 35, 16, 4], [35, 38, 20, 7], [28, 38, 24, 10], [20, 38, 28, 14],
    [18, 37, 30, 15], [16, 36, 31, 17], [14, 35, 32, 19], [12, 34, 33, 21], [10, 33, 34, 23], [8, 32, 35, 25]],
  items,
};
writeFileSync(OUT, JSON.stringify(doc, null, 1) + '\n');
console.log(`${items.length} items → ${OUT}`);

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v + (k < 0 ? v * k : (255 - v) * k))));
  return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join('');
}
