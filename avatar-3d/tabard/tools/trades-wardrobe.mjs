// Town & trades wardrobe (2026-12-04, Tabard checklist O6; owner: "Let's generate more regular clothing for NPCs or for
// the player and a variety of professions; some can just be reskins"). Everyday medieval-fantasy town clothes — no armour.
// All data: this file writes
//   data/outfits.json  trade_<id> / town_<id>     what Codex paints over each body (style 'town')
//   data/props.json    hat_trade_* hat_town_* tool_* (new hand tools) and the hat / hood / cloak recolours
//   data/items.json    the wearable pieces (round 'trades-2026-12-04', `trade: <group>`), sets.trade_* (category
//                      'trade', with the Schedule Kit `roles` they dress) and sets.town_* (category 'town')
//   data/trades.json   the table games read: every outfit (roles, colours made ahead), the Schedule Kit job / role → outfit
//                      mapping (js/trades.js dressFor)
// Reskins: a profession or a regular outfit can be an existing painting recoloured (`from` + `recolour`): tools/trades_dye.py
// makes models/<body>/<id>.webp from the source painting; colour variants (`colours`) the same way → <id>_<colour>.webp.
// Re-running overwrites only these entries (never another round's).
//   node avatar-3d/tabard/tools/trades-wardrobe.mjs [--dry] [--list-paint] [--list-props]
//   TRADES_BASE=<dir>: read / write the four data files there instead (used to stage only this round's entries for a commit)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const T = fileURLToPath(new URL('../', import.meta.url));
const BASE = process.env.TRADES_BASE ? process.env.TRADES_BASE.replace(/\/?$/, '/') : T;
const ROUND = 'trades-2026-12-04';

// ---------------------------------------------------------------- painting boxes (data/regions.json regions)
const B = {
  chest: ['torso_upper', 'arm_upper_l', 'arm_upper_r'], forearms: ['arm_lower_l', 'arm_lower_r'], hands: ['hand_l', 'hand_r'],
  legs: ['torso_lower', 'leg_upper_l', 'leg_upper_r'], shins: ['leg_lower_l', 'leg_lower_r'], feet: ['foot_l', 'foot_r'],
};
const sleeves = [...B.chest, ...B.forearms];
const trousers = [...B.legs, ...B.shins];
const robeBoxes = [...B.chest, ...B.legs, ...B.shins];
const robeSleeves = [...robeBoxes, ...B.forearms];
const ROBE = { geosets: ['robe'], hides: ['bootcuff_l', 'bootcuff_r'] };

const NOBELT = 'No belt is painted: at the waist only a plain narrow waistband (a separate 3D belt is added later).';
const TIGHT = 'Nothing hangs below the waist that is not tight to the legs.';
const SKIRT = 'the skirt painted down both legs to the ankles as if the cloth were skin-tight, the same colour all the way round, no centre panel or stripe';
const BARE = '(bare forearms and hands)';

// ---------------------------------------------------------------- outfits
// paint: a NEW Codex painting (both bodies). from: a RESKIN — an existing painting recoloured (recolour: [{ pick: rgb near
// the cloth, to: dye id }]) into models/<body>/<id>.webp. pieces: slot → [item id, name, extra]; hat / tool / off / belt:
// worn items; roles: Schedule Kit jobs (job:<id>) and resident roles (role:<id>) and lot words (word:<w>) it dresses;
// colours: dye ids made ahead (tools/trades_dye.py) so a crowd doesn't look cloned.
const O = [];
const add = (id, cat, name, o) => O.push({ id: `${cat}_${id}`, cat, name, ...o });
const job = (...a) => a.map(x => 'job:' + x), role = (...a) => a.map(x => 'role:' + x), word = (...a) => a.map(x => 'word:' + x);

// ---- professions: new paintings
add('smith', 'trade', 'Blacksmith', {
  paint: `a village blacksmith's work clothes: a coarse oatmeal linen shirt with the sleeves rolled up above the elbow ${BARE}; over it a heavy dark brown leather smith's apron from the chest to the knees, scorched and scuffed, with a neck strap, a riveted pocket and ties at the waist, painted tight to the body and legs; dark grey wool trousers below; heavy black leather work boots with laces and thick soles. ${TIGHT}`,
  pieces: { chest: ['trade_smith_apron', "Smith's leather apron"], legs: ['trade_smith_trousers', 'Grey work trousers'], feet: ['trade_smith_boots', 'Heavy work boots'] },
  hat: 'hat_trade_smith', tool: 'tool_hammer', roles: [...job('blacksmith'), ...job('smith', 'mechanic'), ...word('forge', 'smithy', 'anvil', 'armourer', 'armorer')], colours: ['brown', 'charcoal'],
});
add('baker', 'trade', 'Baker', {
  paint: `a village baker's clothes: a cream linen shirt with the sleeves rolled to the elbow ${BARE}, dusted with flour; a long white cotton apron from the chest to below the knees with a bib, a neck strap and ties at the waist, a few soft flour smudges, painted tight to the body and legs; soft brown wool trousers below; plain brown leather shoes. ${TIGHT}`,
  pieces: { chest: ['trade_baker_shirt', "Baker's apron"], legs: ['trade_baker_trousers', 'Brown wool trousers', { boxes: trousers }], feet: ['trade_baker_shoes', 'Brown leather shoes', { boxes: B.feet }] },
  hat: 'hat_trade_baker', tool: 'tool_pin', roles: [...job('baker', 'miller'), ...word('bake', 'baker', 'bakery', 'bread', 'mill')], colours: ['oat', 'sky'],
});
add('cook', 'trade', 'Cook', {
  paint: `an inn cook's clothes: a short-sleeved russet red wool kirtle-tunic to the hips with the sleeves to just above the elbow ${BARE}; a cream canvas half apron from the waist to the knees with a big front pocket and food stains, painted tight to the legs; dark olive wool trousers; plain dark brown leather shoes. A plain cloth band at the waist.`,
  pieces: { chest: ['trade_cook_tunic', "Cook's tunic"], legs: ['trade_cook_apron', 'Half apron and trousers', { boxes: trousers }], feet: ['trade_cook_shoes', 'Kitchen shoes', { boxes: B.feet }] },
  hat: 'hat_trade_cook', tool: 'tool_ladle', roles: [...job('cook'), ...job('innkeeper'), ...word('kitchen', 'cook', 'tavern')], colours: ['moss', 'teal'],
});
add('merchant', 'trade', 'Merchant', {
  paint: `a prosperous town merchant's clothes: a long-sleeved deep teal wool doublet to the hips, buttoned down the front with brass buttons, padded rolls at the shoulders and gold trim at the collar and cuffs, long sleeves to the wrist; a wide mustard-yellow silk sash round the waist with a leather coin purse painted at the hip; dark brown wool hose; soft tan leather ankle boots with turned-down tops. ${TIGHT}`,
  pieces: { chest: ['trade_merchant_doublet', "Merchant's doublet", { boxes: sleeves }], legs: ['trade_merchant_hose', 'Brown wool hose'], feet: ['trade_merchant_boots', 'Soft ankle boots'] },
  hat: 'hat_trade_merchant', off: 'wpn_tome_folio', roles: [...job('merchant'), ...job('trader', 'shopkeeper'), ...word('market', 'merchant')], colours: ['plum', 'red', 'forest'],
});
add('noble', 'trade', 'Noble (doublet)', {
  paint: `a wealthy noble's fine clothes (not armour): a rich crimson velvet doublet with gold embroidered vines down the front and round the collar, slashed puffed upper sleeves showing cream silk underneath, long fitted sleeves to the wrist with gold-trimmed cuffs; a narrow gold chain painted across the chest; fine black silk hose; polished black leather knee boots with gold buckles. ${TIGHT}`,
  pieces: { chest: ['trade_noble_doublet', "Noble's velvet doublet", { boxes: sleeves }], legs: ['trade_noble_hose', 'Fine silk hose'], feet: ['trade_noble_boots', 'Polished knee boots', { tall: true }] },
  hat: 'hat_trade_noble', roles: [...job('noble'), ...word('manor', 'hall', 'keep', 'castle', 'noble'), ...role('elder')], colours: ['navy', 'forest'],
});
add('noblegown', 'trade', 'Noble (gown)', { dress: true,
  paint: `a wealthy noble's gown (not armour): a long deep blue velvet gown with a fitted bodice, a square neckline edged in gold braid, gold embroidered flowers down the front, long fitted sleeves to the wrist with gold-trimmed cuffs; a thin gold girdle painted at the waist; the gown's ${SKIRT}, with a gold hem band at the ankles; soft cream silk slippers.`,
  pieces: { chest: ['trade_noble_gown', "Noble's velvet gown", { ...ROBE, boxes: robeSleeves }], feet: ['trade_noble_slippers', 'Silk slippers', { boxes: B.feet }] },
  hat: 'hat_trade_noble', robe: true, roles: [...job('noble'), ...word('manor', 'hall', 'keep', 'castle', 'noble'), ...role('elder')], colours: ['red', 'plum', 'forest'],
});
add('scholar', 'trade', 'Scholar', {
  paint: `a town scholar's or scribe's clothes: a long charcoal-black wool scholar's gown, open at the front over a dark red waistcoat, wide sleeves to the wrist with ink-stained cuffs, a narrow white collar band; the gown's ${SKIRT}; plain black leather shoes.`,
  pieces: { chest: ['trade_scholar_gown', "Scholar's gown", { ...ROBE, boxes: robeSleeves }], feet: ['trade_scholar_shoes', 'Black shoes', { boxes: B.feet }] },
  hat: 'hat_trade_scholar', tool: 'tool_quill', off: 'wpn_tome_codex', robe: true, roles: [...job('scholar', 'mage'), ...job('clerk'), ...word('library', 'school', 'archive', 'scribe', 'hall')], colours: ['navy', 'brown'],
});
add('bard', 'trade', 'Bard', {
  paint: `a travelling minstrel's bright clothes: a parti-coloured doublet, the left half golden yellow and the right half scarlet red, with puffed upper sleeves, long sleeves to the wrist and a row of small brass buttons; parti-coloured hose, the left leg scarlet red and the right leg golden yellow; soft green suede boots to the ankle with pointed toes. ${TIGHT}`,
  pieces: { chest: ['trade_bard_doublet', "Minstrel's doublet", { boxes: sleeves }], legs: ['trade_bard_hose', 'Parti-coloured hose'], feet: ['trade_bard_boots', 'Pointed suede boots'] },
  hat: 'hat_trade_bard', tool: 'tool_lute', roles: [...job('bard', 'minstrel'), ...word('theatre', 'stage', 'bard', 'inn', 'saloon')], colours: ['teal', 'plum'],
});
add('sailor', 'trade', 'Sailor', {
  paint: `a dockhand's or sailor's clothes: a loose cream canvas shirt with a laced V neck and the sleeves rolled to the elbow ${BARE}, worn over a navy and white striped undershirt showing at the neck; wide tarred dark blue canvas breeches to below the knee, then bare shins; worn black leather shoes with brass buckles. A rope tied as a belt. ${TIGHT}`,
  pieces: { chest: ['trade_sailor_shirt', "Sailor's canvas shirt"], legs: ['trade_sailor_breeches', 'Tarred breeches'], feet: ['trade_sailor_shoes', 'Buckled shoes'] },
  hat: 'hat_trade_sailor', roles: [...job('sailor'), ...word('dock', 'harbour', 'harbor', 'pier', 'quay', 'ship', 'warehouse')], colours: ['red', 'slate'],
});
add('miner', 'trade', 'Miner', {
  paint: `a miner's work clothes: a heavy rust-brown wool tunic to the hips with long sleeves to the wrist, smudged with coal dust and grey rock dust; thick leather knee pads painted on dark grey canvas trousers; sturdy dark leather work gloves; heavy hobnailed brown boots to mid-calf. ${NOBELT} ${TIGHT}`,
  pieces: { chest: ['trade_miner_tunic', "Miner's tunic", { boxes: sleeves }], hands: ['trade_miner_gloves', "Miner's gloves", { boxes: B.hands }], legs: ['trade_miner_trousers', 'Padded work trousers'], feet: ['trade_miner_boots', 'Hobnailed boots'] },
  hat: 'hat_trade_miner', tool: 'tool_pick', off: 'wpn_lantern_tinwork', belt: 'belt_farm_tool', roles: [...job('miner'), ...role('labourer'), ...word('mine', 'quarry', 'pit')], colours: ['slate', 'mustard'],
});
add('hunter', 'trade', 'Hunter', {
  paint: `a hunter's and trapper's clothes: a fitted forest-green wool tunic with long sleeves to the wrist, a brown leather jerkin laced over it, grey fur trim at the jerkin's collar and edges; brown leather bracers painted on the forearms; tan buckskin trousers; soft brown leather boots to just under the knee with fur at the tops. ${NOBELT} ${TIGHT}`,
  pieces: { chest: ['trade_hunter_jerkin', "Hunter's jerkin", { boxes: sleeves }], legs: ['trade_hunter_trousers', 'Buckskin trousers'], feet: ['trade_hunter_boots', 'Fur-topped boots', { tall: true }] },
  hat: 'hat_trade_hunter', tool: 'wpn_bow_yew', off: 'wpn_quiver_hunt', belt: 'belt_farm_leather', roles: [...job('hunter'), ...word('hunt', 'trap', 'lodge', 'tannery', 'furrier')], colours: ['brown', 'moss'],
});
add('guard', 'trade', 'Town guard', {
  paint: `a town watchman's light uniform (no metal armour): a padded cream quilted gambeson with long sleeves to the wrist, and over it a short sleeveless surcoat in the town's colours — the left half royal blue, the right half golden yellow — with a simple white tower badge on the chest; brown leather gloves; dark blue wool trousers; black leather boots to the knee. ${NOBELT} ${TIGHT}`,
  pieces: { chest: ['trade_guard_gambeson', "Watchman's surcoat", { boxes: sleeves }], hands: ['trade_guard_gloves', 'Leather gloves', { boxes: B.hands }], legs: ['trade_guard_trousers', 'Blue wool trousers'], feet: ['trade_guard_boots', 'Watch boots', { tall: true }] },
  hat: 'helm_kettle', tool: 'wpn_spear_ashleaf', belt: 'belt_farm_leather', roles: [...job('guard', 'watch'), ...word('barracks', 'tower', 'gate', 'watch')], colours: ['red', 'forest'],
});
add('courier', 'trade', 'Courier', {
  paint: `a town courier's travelling clothes: a short sky-blue wool riding tunic to the hips with long sleeves to the wrist and a white courier's badge (a white feather) on the chest; a brown leather satchel strap painted diagonally across the chest from the right shoulder to the left hip; fawn wool trousers; tall tan leather riding boots to under the knee. ${NOBELT} ${TIGHT}`,
  pieces: { chest: ['trade_courier_tunic', "Courier's tunic", { boxes: sleeves }], legs: ['trade_courier_trousers', 'Fawn trousers'], feet: ['trade_courier_boots', 'Riding boots', { tall: true }] },
  hat: 'hat_trade_courier', tool: 'tool_scroll', belt: 'belt_farm_leather', roles: [...job('courier'), ...word('post', 'mail', 'courier', 'notice')], colours: ['red', 'forest'],
});
add('beggar', 'trade', 'Vagabond', {
  paint: `a poor vagabond's worn clothes: a ragged, much-patched greyish-brown wool tunic to the hips with frayed long sleeves to the wrist and mismatched square patches in faded green and rust; torn grey-brown trousers patched at the knees; dirty cloth foot-wraps tied with string over worn sandals. A frayed rope tied at the waist. ${TIGHT}`,
  pieces: { chest: ['trade_beggar_tunic', 'Patched tunic', { boxes: sleeves }], legs: ['trade_beggar_trousers', 'Torn trousers'], feet: ['trade_beggar_wraps', 'Foot-wraps', { toes: true }] },
  hat: 'hood_trade_beggar', tool: 'tool_stick', roles: [...job('vagabond'), ...role('labourer'), ...word('alley', 'gate')], colours: ['slate'],
});

// ---- professions: reskins of existing paintings (recoloured; no new painting)
add('innkeeper', 'trade', 'Innkeeper', { from: 'farm_apron', recolour: [{ pick: [150, 100, 60], to: 'red', slots: ['chest', 'legs'], strict: true }], pieces: { chest: ['trade_innkeeper_apron', "Innkeeper's shirt and apron"], legs: ['trade_innkeeper_trousers', 'Apron and trousers'], feet: ['trade_innkeeper_boots', 'Dark leather boots'] },
  hat: 'hat_trade_cook', roles: [...job('innkeeper'), ...word('inn', 'saloon', 'tavern')], colours: ['forest', 'navy'] });
add('priest', 'trade', 'Priest', { from: 'sunmantle_robe', recolour: [{ pick: [220, 120, 40], to: 'oat' }], pieces: { chest: ['trade_priest_robe', 'Priestly robe', { ...ROBE }], hands: ['trade_priest_hands', 'Priestly gloves'], legs: ['trade_priest_legs', 'Priestly leggings'], feet: ['trade_priest_shoes', 'Priestly shoes'] },
  legsFrom: 'sunmantle', hat: 'hat_trade_priest', off: 'wpn_tome_codex', robe: true, roles: [...job('priest'), ...word('chapel', 'shrine', 'temple', 'church')], colours: ['plum', 'sky'] });
add('monk', 'trade', 'Monk', { from: 'pilgrim_robe_wool', recolour: [{ pick: [112, 100, 84], to: 'brown' }], pieces: { chest: ['trade_monk_robe', "Monk's habit", { ...ROBE }], hands: ['trade_monk_hands', 'Wool hand-wraps'], legs: ['trade_monk_legs', 'Wool leggings'], feet: ['trade_monk_shoes', 'Sandals', { toes: true }] },
  legsFrom: 'pilgrim_wool', hat: 'hood_pilgrim', off: 'wpn_tome_folio', robe: true, roles: [...job('monk'), ...job('priest'), ...word('abbey', 'chapel', 'monastery')], colours: ['charcoal', 'oat'] });
add('healer', 'trade', 'Herbalist', { from: 'farm_smock', recolour: [{ to: 'forest' }], pieces: { chest: ['trade_healer_smock', "Herbalist's smock", { boxes: sleeves }], hands: ['trade_healer_gloves', 'Gardening gloves', { boxes: B.hands }], legs: ['trade_healer_trousers', 'Trousers with knee pads'], feet: ['trade_healer_boots', 'Ankle boots'] },
  hat: 'hat_town_headscarf', tool: 'tool_basket', roles: [...job('herbalist'), ...job('healer'), ...word('clinic', 'healer', 'herb', 'apothecary', 'garden', 'alchemist')], colours: ['teal', 'plum'] });
add('fisher', 'trade', 'Fisher', { from: 'farm_sweater', recolour: [{ pick: [222, 212, 188], to: 'navy', strict: true }], pieces: { chest: ['trade_fisher_sweater', "Fisher's knit sweater", { boxes: sleeves }], legs: ['trade_fisher_trousers', 'Canvas trousers'], feet: ['trade_fisher_boots', 'Pull-on boots'] },
  hat: 'hat_trade_sailor_teal', tool: 'tool_net', roles: [...job('fisher'), ...role('labourer'), ...word('fish', 'pond', 'river', 'dock', 'harbour')], colours: ['oat', 'forest'] });
add('woodcutter', 'trade', 'Woodcutter', { from: 'farm_flannel', recolour: [{ pick: [170, 40, 35], to: 'rust' }], pieces: { chest: ['trade_woodcutter_shirt', "Woodcutter's check shirt", { boxes: sleeves }], legs: ['trade_woodcutter_trousers', 'Work trousers'], feet: ['trade_woodcutter_boots', 'Work boots'] },
  hat: 'hat_farm_beanie', tool: 'tool_axe', belt: 'belt_farm_leather', roles: [...job('woodcutter'), ...job('carpenter'), ...role('labourer'), ...word('lumber', 'saw', 'wood', 'mill', 'cooper', 'charcoal')], colours: ['red', 'mustard'] });
add('groom', 'trade', 'Stablehand', { from: 'farm_braces', recolour: [{ to: 'denim' }], pieces: { chest: ['trade_groom_shirt', 'Shirt and braces'], legs: ['trade_groom_trousers', 'Brown wool trousers'], feet: ['trade_groom_boots', 'Hobnail boots'] },
  hat: 'hat_farm_flatcap', tool: 'tool_fork', roles: [...job('stablemaster'), ...job('groom'), ...word('stable', 'barn', 'paddock')], colours: ['brown', 'slate'] });
add('tailor', 'trade', 'Tailor', { from: 'farm_waistcoat', recolour: [{ pick: [120, 80, 50], to: 'plum' }], pieces: { chest: ['trade_tailor_waistcoat', "Tailor's waistcoat"], legs: ['trade_tailor_trousers', "Tailor's trousers", { boxes: trousers }], feet: ['trade_tailor_shoes', 'Polished shoes', { boxes: B.feet }] },
  hat: 'glasses_half', tool: 'tool_shears', roles: [...job('tailor', 'weaver'), ...word('tailor', 'cloth', 'weaver', 'draper', 'loom')], colours: ['teal', 'navy'] });
add('shepherd', 'trade', 'Shepherd', { from: 'farm_jerkin', recolour: [{ pick: [190, 160, 110], to: 'oat' }], pieces: { chest: ['trade_shepherd_jerkin', "Shepherd's jerkin", { boxes: sleeves }], hands: ['trade_shepherd_gloves', 'Leather gloves', { boxes: B.hands }], legs: ['trade_shepherd_trousers', 'Corduroy trousers'], feet: ['trade_shepherd_boots', 'Laced ankle boots'] },
  hat: 'hat_farm_straw', tool: 'tool_crook', roles: [...job('shepherd'), ...job('farmer'), ...role('labourer'), ...word('farm', 'field', 'pasture', 'pen', 'fold')], colours: ['moss', 'rust'] });

// ---- regular town clothes: new paintings
add('tunic', 'town', 'Belted wool tunic', {
  paint: `an everyday villager's outfit: a knee-length moss-green wool tunic with a round neck, a little cream embroidery round the neck and long sleeves to the wrist; the tunic's skirt from the hips to the knees painted tight to the thighs; cream wool hose below the knee; soft brown leather turn-shoes. ${NOBELT}`,
  pieces: { chest: ['town_tunic', 'Wool tunic', { boxes: sleeves }], legs: ['town_tunic_hose', 'Wool hose', { boxes: trousers }], feet: ['town_turnshoes', 'Turn-shoes', { boxes: B.feet }] },
  belt: 'belt_farm_leather', hat: 'hat_town_coif', roles: [...role('villager', 'labourer', 'child')], colours: ['rust', 'denim', 'mustard'],
});
add('kirtle', 'town', 'Laced kirtle', { dress: true,
  paint: `a villager woman's everyday dress: a long russet wool kirtle with a front-laced fitted bodice laced with a cream cord, over a cream linen chemise whose round neckline and long sleeves to the wrist show; the kirtle's ${SKIRT}; soft brown leather shoes.`,
  pieces: { chest: ['town_kirtle', 'Laced kirtle', { ...ROBE, boxes: robeSleeves }], feet: ['town_kirtle_shoes', 'Brown shoes', { boxes: B.feet }] },
  robe: true, hat: 'hat_town_headscarf', roles: [...role('villager', 'elder'), ...job('shopkeeper')], colours: ['forest', 'navy', 'plum'],
});
add('bodice', 'town', 'Blouse, bodice and skirt', { dress: true,
  paint: `a market-day outfit: a white linen blouse with short puffed sleeves ${BARE}, a black laced bodice over it, a long cornflower-blue wool skirt (${SKIRT}) with a cream apron painted down the front of the legs; a woven red shawl painted round the shoulders and tied at the chest; low black shoes.`,
  pieces: { chest: ['town_bodice', 'Bodice, skirt and shawl', { ...ROBE, boxes: robeBoxes }], feet: ['town_bodice_shoes', 'Low black shoes', { boxes: B.feet }] },
  robe: true, roles: [...role('villager', 'child')], colours: ['moss', 'rose'],
});
add('doublet', 'town', 'Quilted doublet', {
  paint: `a townsman's outfit: a fitted quilted mustard-yellow doublet to the hips with a stand-up collar, a row of small round buttons and long sleeves to the wrist; brown wool breeches to below the knee; cream wool stockings; black leather shoes with square brass buckles. ${NOBELT} ${TIGHT}`,
  pieces: { chest: ['town_doublet', 'Quilted doublet', { boxes: sleeves }], legs: ['town_breeches', 'Breeches and stockings', { boxes: trousers }], feet: ['town_buckle_shoes', 'Buckled shoes', { boxes: B.feet }] },
  belt: 'belt_farm_leather', hat: 'hat_town_felt', roles: [...role('villager', 'elder'), ...job('shopkeeper', 'trader')], colours: ['teal', 'red', 'slate'],
});
add('longcoat', 'town', 'Travelling coat', {
  paint: `a traveller's outfit: a long dark brown wool travelling coat to below the knees, double-breasted with big horn buttons, a wide collar and long sleeves to the wrist with turned-back cuffs, painted tight to the legs; a cream shirt collar at the neck; grey trousers showing at the shins; tall black leather boots to just under the knee.`,
  pieces: { chest: ['town_longcoat', 'Travelling coat', { ...ROBE, boxes: robeSleeves }], feet: ['town_longcoat_boots', 'Tall black boots', { tall: true }] },
  robe: true, hat: 'hat_town_felt', roles: [...role('villager', 'elder'), ...job('shopkeeper')], colours: ['navy', 'forest', 'charcoal'],
});
add('smockdress', 'town', 'Linen smock dress', { dress: true,
  paint: `a summer villager's dress: a loose pale oatmeal linen smock dress with gathered smocking across the chest, short sleeves to just above the elbow ${BARE}; a pale green linen apron tied at the waist; the dress's ${SKIRT}; plain tan leather sandals.`,
  pieces: { chest: ['town_smockdress', 'Linen smock dress', { ...ROBE, boxes: robeBoxes }], feet: ['town_sandals', 'Leather sandals', { boxes: B.feet, toes: true }] },
  robe: true, hat: 'hat_town_headscarf', roles: [...role('villager', 'child')], colours: ['sky', 'rose', 'sunflower'],
});
add('laced', 'town', 'Laced shirt and vest', {
  paint: `an everyday villager's outfit: a loose white linen shirt with a laced V neck and long full sleeves to the wrist; a dark green wool vest over it with wooden toggles; dark brown wool trousers tucked into cream cloth leg-wraps criss-crossed with brown cord from the ankle to the knee; soft brown leather shoes. ${NOBELT} ${TIGHT}`,
  pieces: { chest: ['town_laced_shirt', 'Laced shirt and vest', { boxes: sleeves }], legs: ['town_legwraps', 'Trousers and leg-wraps'], feet: ['town_soft_shoes', 'Soft shoes'] },
  belt: 'belt_farm_leather', hat: 'hat_town_chaperon', roles: [...role('villager', 'labourer', 'child'), ...job('shopkeeper', 'trader')], colours: ['rust', 'navy', 'plum'],
});
add('furcoat', 'town', 'Fur-trimmed winter tunic', {
  paint: `winter town wear: a thick wine-red wool tunic to mid-thigh with wide grey fur trim at the collar, down the front opening and at the hem and cuffs, long sleeves to the wrist; grey knitted wool mittens; dark grey wool trousers; brown leather boots lined with grey fur showing at the tops. ${TIGHT}`,
  pieces: { chest: ['town_furcoat', 'Fur-trimmed tunic', { boxes: sleeves, effect: 'cold' }], hands: ['town_mittens', 'Wool mittens', { boxes: B.hands }], legs: ['town_winter_trousers', 'Grey wool trousers'], feet: ['town_fur_boots', 'Fur-lined boots'] },
  hat: 'hat_trade_hunter', roles: [...role('villager', 'elder')], colours: ['navy', 'forest'],
});
// ---- regular town clothes: reskins
add('linen', 'town', 'Linen shirt and trousers', { from: 'farm_linen', recolour: [{ pick: [130, 95, 60], to: 'slate', boxes: ['torso_lower', 'leg_upper_l', 'leg_upper_r', 'leg_lower_l', 'leg_lower_r'], level: true, cap: 1.1 }], pieces: { chest: ['town_linen_shirt', 'Linen shirt'], legs: ['town_linen_trousers', 'Grey work trousers'], feet: ['town_linen_boots', 'Work boots'] },
  belt: 'belt_farm_leather', hat: 'hat_farm_beanie', roles: [...role('labourer', 'villager', 'child')], colours: ['brown', 'moss'] });
add('workdress', 'town', 'Wool work dress', { dress: true, from: 'farm_workdress', recolour: [{ pick: [135, 155, 185], to: 'moss', loose: true, cap: 1.0, level: true, print: { skirt: ['torso_lower', 'leg_upper_l', 'leg_upper_r', 'leg_lower_l', 'leg_lower_r', 'geo:robe', 'geo:bootcuff_l', 'geo:bootcuff_r'], top: 0.45 } }], pieces: { chest: ['town_work_dress', 'Wool work dress', { ...ROBE, boxes: robeBoxes }], feet: ['town_dress_boots', 'Ankle boots'] },
  robe: true, hat: 'hat_town_headscarf', roles: [...role('villager', 'labourer', 'elder')], colours: ['sky', 'rose'] });
add('feastdress', 'town', 'Feast-day dress', { dress: true, from: 'farm_sunday', recolour: [{ to: 'rose' }], pieces: { chest: ['town_feast_dress', 'Feast-day dress', { ...ROBE, boxes: robeBoxes }], feet: ['town_feast_shoes', 'Cream shoes', { boxes: B.feet }] },
  robe: true, roles: [...role('villager', 'child')], colours: ['sunflower', 'teal'] });
add('jerkin', 'town', 'Canvas jerkin', { from: 'farm_jerkin', recolour: [{ pick: [190, 160, 110], to: 'brown' }], pieces: { chest: ['town_jerkin', 'Canvas jerkin', { boxes: sleeves }], hands: ['town_jerkin_gloves', 'Work gloves', { boxes: B.hands }], legs: ['town_jerkin_trousers', 'Corduroy trousers'], feet: ['town_jerkin_boots', 'Laced ankle boots'] },
  belt: 'belt_farm_tool', hat: 'hat_farm_flatcap', roles: [...role('labourer')], colours: ['slate', 'moss'] });
add('robe', 'town', 'Plain wool robe', { from: 'wayfarer_robe', recolour: [{ to: 'oat' }], pieces: { chest: ['town_plain_robe', 'Plain wool robe', { ...ROBE }], hands: ['town_robe_wraps', 'Cloth hand-wraps'], legs: ['town_robe_leggings', 'Leggings'], feet: ['town_robe_boots', 'Soft boots'] },
  legsFrom: 'wayfarer', roles: [...role('elder')], colours: ['slate', 'moss'] });
add('smock', 'town', "Gardener's smock", { from: 'farm_smock', recolour: [{ to: 'rust' }], pieces: { chest: ['town_smock', 'Wool smock', { boxes: sleeves }], legs: ['town_smock_trousers', 'Trousers with knee pads'], feet: ['town_smock_boots', 'Ankle boots'] },
  hat: 'hat_farm_straw', roles: [...role('labourer', 'villager', 'child')], colours: ['denim', 'mustard'] });

// ---------------------------------------------------------------- props: hats + hand tools (new), hat / hood / cloak recolours
const PSTYLE = 'chunky stylized hand-painted prop, bold readable shapes, painted light and shade, everyday medieval-fantasy town life';
const P = {}, I = {};
const prop = (id, name, kind, build, place, look, extra = {}) => { P[id] = { name, kind, texture: 512, build, place, look: look + ' — ' + PSTYLE, ...extra }; };
const item = (id, slot, name, extra = {}) => { I[id] = { slot, name, ...extra }; };
const HEAD = (turn = 0, lift = 0) => ({ anchor: 'head', ...(turn ? { turn } : {}), ...(lift ? { lift } : {}) });
const hat = (id, name, kind, build, place, look, hair = 'under') => { prop(id, name, kind, build, place, look); item(id, 'head', name, { attach: id, hair, trade: 'hats', material: 'cloth' }); };
hat('hat_trade_smith', "Smith's skullcap", 'leather skullcap', { shape: 'cap', parts: [] }, HEAD(4, 0.004),
  "a blacksmith's close-fitting skullcap of scorched dark brown leather, stitched in four panels meeting at the top, a darker rolled edge round the bottom");
hat('hat_trade_baker', "Baker's cap", 'tall soft baker\'s cap', { shape: 'cap', parts: ['fold'], tall: 0.075 }, HEAD(6, 0.006),
  "a baker's tall soft white cotton cap, puffed and gathered at the top, a wide folded white band round the bottom, a few flour smudges");
hat('hat_trade_cook', "Cook's kerchief", 'headscarf', { shape: 'cap', parts: ['fold'] }, HEAD(6, 0.006),
  "a cook's kerchief: a faded red cotton headscarf with small white dots, tied tight round the head with a rolled knotted band at the bottom");
hat('hat_trade_merchant', "Merchant's hat", 'brimmed hat with a feather', { shape: 'cap', parts: ['brim', 'feather'], tall: 0.02, brim: 1.05 }, { ...HEAD(20, 0.03), back: 0.012 },
  "a merchant's hat of deep teal felt with a rounded crown, a narrow brim turned up all round, a gold band and a long curling cream ostrich feather at the side");
hat('hat_trade_noble', 'Velvet beret', 'velvet beret with a feather', { shape: 'cap', parts: ['feather'], flat: 0.93, pull: 0.01 }, HEAD(8, 0.014),
  "a noble's soft velvet beret in deep crimson, worn tilted, a gold brooch with a red gem at the side and a long white feather");
hat('hat_trade_scholar', "Scholar's cap", 'soft scholar\'s cap', { shape: 'cap', parts: ['fold'] }, HEAD(6, 0.008),
  "a scholar's soft black wool cap, a flat round crown and a thick turned-up band round the bottom, a small black tassel on top");
hat('hat_trade_bard', "Minstrel's cap", 'feathered cap', { shape: 'cap', parts: ['bill', 'feather'], flat: 0.95, pull: 0.006, bill: 0.07 }, HEAD(12, 0.006),
  "a minstrel's jaunty cap of bright green felt with a pointed front peak turned up, a golden band and a long red pheasant feather sweeping back");
hat('hat_trade_courier', "Courier's cap", 'small brimmed cap with a feather', { shape: 'cap', parts: ['brim', 'feather'], tall: 0.012, brim: 0.85 }, { ...HEAD(18, 0.024), back: 0.01 },
  "a courier's small round felt cap in sky blue with a short brim all round, a white band and a white feather standing up at the side");
hat('hat_trade_sailor', 'Knitted cap', 'knitted watch cap', { shape: 'cap', parts: ['fold'], tall: 0.012 }, HEAD(6, 0.006),
  'a sailor\'s knitted wool watch cap in dark navy blue, thick ribbed knit, a wide turned-up cuff at the bottom, no bobble');
hat('hat_trade_miner', "Miner's cap", 'leather cap with a short peak', { shape: 'cap', parts: ['bill'], tall: 0.01, bill: 0.06 }, HEAD(10, 0.006),
  "a miner's hardened brown leather cap with a short stiff front peak, riveted bands over the crown, a small brass candle holder riveted on the front, dusty with grey rock dust");
hat('hat_trade_hunter', 'Fur cap', 'fur cap with ear flaps', { shape: 'cap', parts: ['fold', 'earflaps'] }, HEAD(6, 0.004),
  'a trapper\'s warm cap: a brown leather crown with a thick turned-up band of grey-brown fur all round and fur-lined ear flaps hanging at the sides');
hat('hat_trade_priest', 'Priestly skullcap', 'small round skullcap', { shape: 'cap', parts: [] }, HEAD(4, 0.004),
  'a priest\'s small round skullcap of cream white silk, a thin gold embroidered sun on the front, a gold rolled edge round the bottom');
hat('hat_town_coif', 'Linen coif', 'linen coif tied under the chin', { shape: 'cap', parts: ['earflaps'] }, HEAD(4, 0.004),
  'a plain undyed cream linen coif: a close-fitting cloth bonnet covering the top and sides of the head, two flaps over the ears, a stitched seam over the top');
hat('hat_town_headscarf', 'Headscarf', 'cloth headscarf', { shape: 'cap', parts: ['earflaps'] }, HEAD(6, 0.006),
  'a villager\'s headscarf of soft blue-green cotton with a small cream flower print, wrapped over the head and over the ears, the hem rolled');
hat('hat_town_felt', 'Felt hat', 'wide felt hat', { shape: 'cap', parts: ['brim'], tall: 0.03, brim: 1.25, droop: 1.3 }, { ...HEAD(22, 0.032), back: 0.012 },
  'a townsman\'s brown felt hat with a rounded crown and a wide soft brim, a plain dark leather band round the crown with a small brass buckle');
hat('hat_town_chaperon', 'Rolled chaperon', 'rolled cloth hat', { shape: 'cap', parts: ['turban'] }, HEAD(6, 0.006),
  'a chaperon: a soft wine-red wool hat with a thick padded roll of cloth round the head and a loose cloth crown gathered on top');
// recolours of existing hats, hoods and cloaks (tools/faction_tint.py recolours via data/set-recolours.json style anchors,
// or a straight copy where only the name changes): `reskinOf` + `tint` (tools/trades_dye.py props)
const reskin = (id, from, name, slot, tint, extra = {}) => { P[id] = { reskinOf: from, name, tint }; item(id, slot, name, { attach: id, trade: slot === 'back' ? 'cloaks' : 'hats', material: 'cloth', ...extra }); };
reskin('hat_trade_sailor_teal', 'hat_trade_sailor', 'Knitted cap (sea green)', 'head', 'teal', { hair: 'under' });
reskin('hood_trade_beggar', 'hood_wanderer', 'Ragged wool hood', 'head', 'slate', { hair: 'hide' });
reskin('hood_town_green', 'hood_wanderer', 'Green wool hood', 'head', 'moss', { hair: 'hide' });
reskin('hood_town_russet', 'hood_wanderer', 'Russet wool hood', 'head', 'rust', { hair: 'hide' });
reskin('cloak_town_brown', 'cape_hooded_greywatch', 'Brown travelling cloak', 'back', 'brown');
reskin('cloak_town_blue', 'cape_hooded_greywatch', 'Blue hooded cloak', 'back', 'denim');
reskin('hat_town_felt_grey', 'hat_town_felt', 'Felt hat (grey)', 'head', 'slate', { hair: 'under' });
reskin('hat_town_headscarf_red', 'hat_town_headscarf', 'Headscarf (red)', 'head', 'red', { hair: 'under' });
// P3b (2026-12-04): the wanderer hood's pale sky-blue cloth dyed green / russet came out neon (the dye keeps each pixel's own
// colourfulness): cap = no pixel more colourful than cap x the dye colour (tools/trades_dye.py tame)
P.hood_town_green.cap = 0.8; P.hood_town_russet.cap = 0.75;

// hand tools (held, like the farm tools: the fist is the origin, the head along +Z; long ones on the pole grip)
const rod = (z, r, o = {}) => ({ k: 'rod', z, r, n: 8, ...o });
const ball = (c, r, o = {}) => ({ k: 'ball', c, r, ...o });
const box = (c, s, o = {}) => ({ k: 'box', c, s, ...o });
const sweep = (pts, r, o = {}) => ({ k: 'sweep', pts, r, n: 6, ...o });
const ring = (z, Rr, h, o = {}) => ({ k: 'ring', z, R: Rr, h, ...o });
const PR = { anchor: 'grip', grip: 'palm_r' }, PO = { anchor: 'grip', grip: 'pole_r' };
const held = (pieces, o = {}) => ({ shape: 'held', pieces, ...o });   // o.scale: the whole tool bigger about the fist (P3a)
const TOOLS = [];
const tool = (id, name, kind, place, build, look, it = {}) => { prop(id, name, kind, build, place, look, { type: 'tool', tool: id.replace('tool_', '') }); item(id, 'mainhand', name, { attach: id, trade: 'tools', tool: id.replace('tool_', ''), ...it }); TOOLS.push(id); };
tool('tool_hammer', "Smith's hammer", "blacksmith's forging hammer", PR, held([
  rod([-0.1, 0.27], 0.019, { bumps: [[-0.08, 0.005, 0.02]] }), box([0.014, 0, 0.305], [0.155, 0.065, 0.07], { cuts: 2 }), ring(0.262, 0.024, 0.022)]),
  "a blacksmith's forging hammer: a short dark ash-wood handle worn smooth with a leather wrap at the end, a heavy dark grey forged steel head with a flat square striking face on one side and a rounded wedge on the other, bright worn edges");
tool('tool_pin', 'Rolling pin', "baker's rolling pin", PR, held([
  rod([-0.07, 0.05], 0.013), rod([0.05, 0.33], 0.03, { n: 12 }), rod([0.33, 0.43], 0.013), ball([0, 0, -0.075], 0.017), ball([0, 0, 0.44], 0.017)]),
  "a baker's wooden rolling pin: a long smooth pale beech-wood roller with two turned handles with round knobs, a little flour dusted on the roller");
tool('tool_ladle', "Cook's ladle", 'big kitchen ladle', PR, held([
  rod([-0.08, 0.3], 0.011, { bumps: [[-0.06, 0.003, 0.03]] }), sweep([[0, 0, 0.29], [0, -0.02, 0.34], [0, -0.045, 0.36]], [0.01, 0.009, 0.009]),
  ball([0, 0, 0], 0.048, { s: [1, 1, 0.62], at: [0, -0.07, 0.36] })]),
  "a cook's big ladle: a long pale wooden handle and a deep round hammered copper bowl on a curved copper neck, bright copper highlights");
tool('tool_quill', 'Quill pen', 'writing quill', PR, held([
  rod([-0.03, 0.06], [0.005, 0.004]), sweep([[0, 0, 0.045], [0.004, 0, 0.14], [0.012, 0, 0.22]], [0.0028, 0.0026, 0.0018]),
  box([0.012, 0, 0.15], [0.028, 0.004, 0.15], { tilt: 4 })], { scale: 1.7 }),   // P3a: 1.7x — a 22 cm quill was a speck at game distance
  "a scribe's quill pen: a long white goose feather with soft grey-tipped vanes, its quill end cut to a dark ink-stained point");
// P3a (2026-12-04, lead: "the lute is held by its neck like a club"): the fist now holds the lute at the bottom of its
// body (the fist on the soundboard by the lower rim), the neck runs on up along +Z; the soundboard faces the FRONT view
// (-Y). Its idle (js/anims-stance.js luteIdle) carries it across the chest with the left hand on the neck; lutePlay strums.
tool('tool_lute', 'Lute', 'lute', PR, held([
  ball([0, 0, 0], 0.13, { s: [1, 0.45, 1.3], at: [0, 0.045, 0.135], sub: 3 }),
  rod([0.27, 0.6], [0.017, 0.014], { at: [0, -0.004, 0] }),
  box([0, 0, 0.045], [0.036, 0.024, 0.09], { at: [0, -0.004, 0.595], roll: -22 })]),
  "a minstrel's lute: a big rounded pear-shaped body, its flat pale spruce soundboard with a carved round rose hole and a dark wooden bridge low on it facing the FRONT view, the rounded back of striped honey and dark walnut ribs seen from the BACK view; a long dark fingerboard with pale frets up the neck, a pegbox bent back at the top end with small dark pegs, six thin pale strings running from the bridge up the neck to the pegbox");
P.tool_lute.viewNote = 'The wide rounded body is at the BOTTOM of each view, the long neck goes UP from it to the small bent-back pegbox at the top. The FRONT view shows the flat soundboard (rose hole, bridge, strings); the BACK view shows the rounded ribbed back.';
tool('tool_pick', 'Pickaxe', "miner's pickaxe", PO, held([
  rod([-0.15, 0.56], 0.019, { bumps: [[-0.12, 0.005, 0.02]] }), box([0, 0, 0.57], [0.05, 0.045, 0.07]),
  sweep([[-0.22, 0, 0.52], [-0.1, 0, 0.575], [0, 0, 0.585], [0.1, 0, 0.575], [0.22, 0, 0.52]], [0.004, 0.016, 0.022, 0.016, 0.004])]),
  "a miner's pickaxe: a long ash-wood handle and a curved dark grey forged steel pick head with two long pointed ends, scratched and dusty", { hold: 'pole' });
tool('tool_net', 'Landing net', "fisher's landing net", PO, held([
  rod([-0.35, 0.85], 0.014), ring(0, 0.15, 0.014, { roll: 90, at: [0, 0, 1.0] }),
  ball([0, 0, 0], 0.13, { s: [1, 0.7, 1], at: [0, 0.07, 1.0] })]),
  "a fisher's landing net: a long pale wooden pole, a round bent-wood hoop at the end bound with twine, a deep bag of brown knotted fishing net hanging from the hoop", { hold: 'pole' });
tool('tool_crook', "Shepherd's crook", "shepherd's crook", PO, held([
  rod([-0.5, 0.98], 0.016, { wob: 0.006 }), sweep([[0, 0, 0.95], [0, 0, 1.06], [0.04, 0, 1.13], [0.1, 0, 1.14], [0.14, 0, 1.09], [0.13, 0, 1.03]], [0.0135, 0.0145, 0.0145, 0.0145, 0.0135, 0.012])]),
  "a shepherd's crook: a long knobbly pale hazel-wood staff ending in a big round curled hook, worn smooth where the hand holds it", { hold: 'pole' });
tool('tool_fork', 'Pitchfork', 'hay pitchfork', PO, held([
  rod([-0.45, 0.92], 0.017), box([0, 0, 0.935], [0.13, 0.025, 0.03]),
  rod([0, 0.24], [0.007, 0.003], { at: [-0.055, 0, 0.95] }), rod([0, 0.25], [0.007, 0.003], { at: [0, 0, 0.95] }), rod([0, 0.24], [0.007, 0.003], { at: [0.055, 0, 0.95] })]),
  'a hay pitchfork: a long pale ash-wood handle and three long thin curved dark iron tines on an iron crosspiece, rusty at the joins', { hold: 'pole' });
tool('tool_shears', "Tailor's shears", "tailor's shears", PR, held([
  ring(0, 0.026, 0.012, { roll: 90, at: [0.012, 0, -0.02] }), rod([0.0, 0.05], 0.009),
  box([0.006, 0, 0.13], [0.018, 0.006, 0.16], { tilt: -4 }), box([-0.006, 0.006, 0.13], [0.018, 0.006, 0.16], { tilt: 4 })], { scale: 1.5 }),   // P3a: 1.5x
  "a tailor's long iron shears: two long pointed bright steel blades crossed at a brass pivot, round black iron finger loops at the handle");
tool('tool_scroll', 'Sealed letter', 'rolled letter with a seal', PR, held([
  rod([-0.1, 0.14], 0.022, { n: 12 }), ball([0, 0, 0], 0.016, { s: [1, 0.5, 1], at: [0, -0.022, 0.02] }), ring(0.1, 0.026, 0.012)], { scale: 1.6 }),   // P3a: 1.6x (the ribbon 2 mm proud of the roll: at 0.024 its ends lay on the roll — stacked faces once scaled)
  'a rolled cream parchment letter tied with a red ribbon and closed with a round red wax seal');
tool('tool_stick', 'Walking stick', 'crooked walking stick', PO, held([
  rod([-0.62, 0.92], 0.016, { wob: 0.012 }), ball([0, 0, 0.93], 0.026)]),
  'a crooked wooden walking stick: a knobbly grey-brown branch, bark peeling in places, a round worn knob at the top', { hold: 'pole' });
tool('tool_basket', 'Herb basket', "herbalist's basket", PR, held([
  sweep([[0, -0.1, -0.11], [0, -0.02, -0.09], [0, 0.01, 0], [0, -0.02, 0.09], [0, -0.1, 0.11]], [0.011, 0.012, 0.012, 0.012, 0.011]),
  rod([0, 0.13], [0.125, 0.105], { roll: 90, at: [0, -0.1, 0], n: 12 }), ring(0, 0.128, 0.016, { roll: 90, at: [0, -0.1, 0] })]),
  "a herbalist's round wicker basket with a bent-willow handle, woven golden-brown willow, bunches of green herbs and small white flowers piled inside");

// ---------------------------------------------------------------- write
const STYLE_TOWN = 'hand-painted stylized character texture style, the same painterly look as a classic hand-painted 2000s MMO: every surface painted by hand with soft lighting baked in from above, gentle dark occlusion in creases and under overlaps, warm earthy colours, bold readable shapes, clear soft cloth folds, chunky stitched seams, big simple buttons, laces and patches; everyday medieval-fantasy town clothes (no armour, no weapons, nothing modern: no zips, no denim, no plastic, no printed text); no photographic detail, no noise, no skin pores, no thin wrinkles, no muscle definition';
const J = f => JSON.parse(readFileSync(BASE + f, 'utf8'));
const outfits = J('data/outfits.json'), items = J('data/items.json'), props = J('data/props.json');
// O20 (2026-12-08): the civil-tier round (tools/civil-wardrobe.mjs) stamps `tier` / `value` on this round's pieces and keeps
// its own outfits + `tiers` in trades.json — carried over here so a re-run of this file never drops them
const OLDT = existsSync(BASE + 'data/trades.json') ? J('data/trades.json') : null;
const KEEP = {}; for (const [k, v] of Object.entries(items.items)) if (v?.round === ROUND && (v.tier != null || v.value != null) && typeof v.tier !== 'string') KEEP[k] = { tier: v.tier, value: v.value };
// start clean: drop every entry of this round (a colour or piece taken out of the lists above must not linger)
for (const tbl of [outfits.outfits, items.items, items.sets, props.props]) for (const [k, v] of Object.entries(tbl)) if (v?.round === ROUND) delete tbl[k];
const DYE = JSON.parse(readFileSync(T + 'data/dye.json', 'utf8')).palette;
outfits.styleTown = STYLE_TOWN;
const MAT = { chest: 'cloth', legs: 'cloth', hands: 'cloth', feet: 'leather' };
const wearOf = id => items.items[id] || I[id];
const table = { _doc: 'Town & trades wardrobe (Tabard O6, 2026-12-04; tools/trades-wardrobe.mjs writes it — edit there). outfits: every profession (category trade) and regular town outfit (category town): its Tabard set, the Schedule Kit jobs / resident roles / lot words it dresses, the colours made ahead (items <piece>_<colour>, paintings <outfit>_<colour>.webp). dress: the Schedule Kit mapping js/trades.js dressFor uses — a job first, then a word in the person\'s work place, then the resident role. dressFor picks within a list evenly, except resident-role lists: an outfit listed for several roles is weighted down (1 / how many role lists it is in) so the shared everyday clothes do not crowd out the rest. palette: the colour names.', round: ROUND, outfits: {}, dress: { jobs: {}, words: {}, roles: {} }, palette: {} };
for (const d of DYE) table.palette[d.id] = { name: d.name, hex: d.hex };
for (const o of O) {
  const paint = o.id;                                    // every outfit has its OWN painting file (reskins are recoloured copies)
  if (o.paint) outfits.outfits[o.id] = { name: o.name + (o.cat === 'trade' ? ' (trade)' : ' (town)'), all: o.paint, style: 'town', round: ROUND };
  else outfits.outfits[o.id] = { name: o.name + (o.cat === 'trade' ? ' (trade)' : ' (town)'), reskinOf: o.from, recolour: o.recolour, round: ROUND, ...(o.legsFrom ? { legsFrom: o.legsFrom } : {}) };
  if (o.legsFrom) outfits.outfits[o.id + '_legs'] = { name: o.name + ' — legs, hands and feet', reskinOf: o.legsFrom, recolour: o.recolour, round: ROUND };
  const list = [];
  for (const [slot, [id, name, ex = {}]] of Object.entries(o.pieces)) {
    const p = o.legsFrom && slot !== 'chest' ? o.id + '_legs' : paint;
    items.items[id] = { slot, name, paint: p, material: MAT[slot], trade: 'clothes', ...ex, round: ROUND };
    list.push(id);
  }
  for (const k of ['belt', 'hat', 'tool', 'off']) if (o[k]) list.push(o[k]);
  items.sets[o.id] = { name: o.name, category: o.cat, type: 'cloth', round: ROUND, roles: o.roles, ...(o.from ? { reskinOf: o.from } : {}), items: list };
  // colour variants made ahead: every piece painted from this outfit gets <id>_<colour>
  for (const c of o.colours || []) {
    const col = DYE.find(d => d.id === c); if (!col) throw new Error(`${o.id}: no dye ${c}`);
    for (const pid of list.filter(x => items.items[x]?.round === ROUND && items.items[x].paint)) {
      const base = items.items[pid];
      items.items[pid + '_' + c] = { ...base, name: `${base.name} (${col.name.toLowerCase()})`, paint: `${base.paint}_${c}`, reskinOf: pid, colour: c };
    }
    outfits.outfits[`${o.id}_${c}`] = { name: `${o.name} — ${col.name.toLowerCase()}`, reskinOf: o.id, dye: c, round: ROUND };
    if (o.legsFrom) outfits.outfits[`${o.id}_legs_${c}`] = { name: `${o.name} legs — ${col.name.toLowerCase()}`, reskinOf: o.id + '_legs', dye: c, round: ROUND };
  }
  table.outfits[o.id] = { name: o.name, category: o.cat, set: o.id, roles: o.roles, colours: o.colours || [], made: o.paint ? 'painted' : 'reskin', ...(o.dress ? { dress: true } : {}), ...(o.from ? { from: o.from } : {}) };
  for (const r of o.roles) {
    const [k, v] = r.split(':'), key = { job: 'jobs', role: 'roles', word: 'words' }[k];
    (table.dress[key][v] ||= []).push(o.id);
  }
}
for (const [id, p] of Object.entries(P)) {
  if (p.reskinOf) {
    const src = props.props[p.reskinOf] || P[p.reskinOf];
    props.props[id] = { ...JSON.parse(JSON.stringify(src || {})), name: p.name, reskinOf: p.reskinOf, tint: p.tint, ...(p.cap ? { cap: p.cap } : {}), round: ROUND };
  } else props.props[id] = { ...(props.props[id] || {}), ...p, round: ROUND };
}
for (const [id, it] of Object.entries(I)) items.items[id] = { ...it, round: ROUND };
// unfinished pieces (painting or model not made yet) are marked wip: the page and the games skip them until they exist
const have = f => existsSync(T + f);
const ready = it => (!it.paint || (have(`models/male/${it.paint}.webp`) && have(`models/female/${it.paint}.webp`))) && [].concat(it.attach || []).every(a => have(`models/props/${a}.glb`));
for (const [, it] of Object.entries(items.items)) if (it.round === ROUND) { if (ready(it)) delete it.wip; else it.wip = true; }
for (const [, st] of Object.entries(items.sets)) if (st.round === ROUND) { if (st.items.every(x => !wearOf(x)?.wip)) delete st.wip; else st.wip = true; }
for (const [id, o] of Object.entries(table.outfits)) { o.wip = !!items.sets[id].wip || undefined; o.colours = o.colours.filter(c => items.sets[id].items.every(x => items.items[x]?.round !== ROUND || !items.items[x].paint || items.items[x + '_' + c] && !items.items[x + '_' + c].wip)); }
// O20: keep the other rounds' outfits (civil tiers), the tiers table and the tier stamps (dress lists rebuilt from all)
for (const [id, it] of Object.entries(KEEP)) if (items.items[id]) Object.assign(items.items[id], it);
if (OLDT) {
  for (const [id, o] of Object.entries(OLDT.outfits || {})) {
    if (o.round && o.round !== ROUND) table.outfits[id] = o;
    else if (table.outfits[id] && o.tier != null) { table.outfits[id].tier = o.tier; table.outfits[id].value = o.value; }
  }
  if (OLDT.tiers) table.tiers = OLDT.tiers;
  table.dress = { jobs: {}, words: {}, roles: {} };
  for (const [id, o] of Object.entries(table.outfits)) for (const r of o.roles || []) { const [k, v] = r.split(':'), key = { job: 'jobs', role: 'roles', word: 'words' }[k]; (table.dress[key][v] ||= []).push(id); }
}
if (process.argv.includes('--list-paint')) { console.log(O.filter(o => o.paint).map(o => o.id).join(' ')); process.exit(0); }
if (process.argv.includes('--list-props')) { console.log(Object.keys(P).filter(k => !P[k].reskinOf).join(' ')); process.exit(0); }
if (process.argv.includes('--list-reskin-props')) { console.log(Object.keys(P).filter(k => P[k].reskinOf).join(' ')); process.exit(0); }
if (!process.argv.includes('--dry')) {
  writeFileSync(BASE + 'data/outfits.json', JSON.stringify(outfits, null, 1) + '\n');
  writeFileSync(BASE + 'data/items.json', JSON.stringify(items, null, 1) + '\n');
  writeFileSync(BASE + 'data/props.json', JSON.stringify(props, null, 1) + '\n');
  writeFileSync(BASE + 'data/trades.json', JSON.stringify(table, null, 1) + '\n');
}
const n = c => O.filter(o => o.cat === c);
console.log(`${n('trade').length} professions (${n('trade').filter(o => o.paint).length} painted, ${n('trade').filter(o => !o.paint).length} reskins), ${n('town').length} town outfits (${n('town').filter(o => o.paint).length} painted, ${n('town').filter(o => !o.paint).length} reskins), ${Object.keys(P).length} props (${TOOLS.length} tools)`);
export { O, P, I, TOOLS };
