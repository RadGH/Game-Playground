// Farm & town wardrobe (2026-12-03, Tabard checklist item 10 = Larkfield round-2 T3 / T4): everyday countryside clothes
// for the Larkfield farm game (owner: "somewhat modern but before cell phones … no armor or weapons"), hats, glasses, a
// scarf, belts and cuffs, and the farm tools with their tiers. All data: this file writes
//   data/outfits.json  farm_<id>          what Codex paints over each body (style 'farm')
//   data/props.json    hat_* glasses_* scarf_* belt_farm_* cuff_farm_* tool_* (+ tool tier recolours)
//   data/items.json    the wearable pieces (round 'farm-2026-12-03', `farm: <group>`) and sets.farm_* (the outfits)
// Re-running overwrites only these entries. Then: paint (tools/paint.mjs <body> farm_<id>), bake (tools/rebuild-body.sh
// or tb_bake.py per outfit), props (tools/build-props.sh, paint.mjs prop, bake-props.sh), tiers (tools/tool_tiers.py).
//   node avatar-3d/tabard/tools/farm-wardrobe.mjs [--dry]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const T = fileURLToPath(new URL('../', import.meta.url));
const ROUND = 'farm-2026-12-03';

// ---------------------------------------------------------------- painting boxes (data/regions.json regions)
// An item may paint more or fewer body areas than its slot normally does (`boxes`, js/tabard.js): a sweater paints its
// own sleeves down to the wrist, work gloves only the hands, low shoes only the feet (the trousers reach the ankle).
const B = {
  chest: ['torso_upper', 'arm_upper_l', 'arm_upper_r'],
  forearms: ['arm_lower_l', 'arm_lower_r'],
  hands: ['hand_l', 'hand_r'],
  legs: ['torso_lower', 'leg_upper_l', 'leg_upper_r'],
  shins: ['leg_lower_l', 'leg_lower_r'],
  feet: ['foot_l', 'foot_r'],
};
const sleeves = [...B.chest, ...B.forearms];          // long sleeves to the wrist
const trousers = [...B.legs, ...B.shins];             // trousers to the ankle (worn with low shoes)

// ---------------------------------------------------------------- outfits (one painting each, both bodies)
// pieces: slot -> [item id, player name, extra item fields]. A piece without `boxes` paints its slot's usual boxes.
const NOBELT = 'No belt is painted: at the waist only a plain narrow waistband (a separate 3D belt is added later).';
const PLAIN_HIPS = 'Nothing hangs below the waist that is not tight to the legs.';
const F = [];
const fit = (id, name, all, pieces, extra = {}) => F.push({ id, name, all, pieces, ...extra });

fit('linen', 'Linen work shirt', `an everyday farm outfit: an undyed cream linen work shirt with a small open collar, two chest pockets with brown buttons and the sleeves rolled up above the elbow (bare forearms and hands); sturdy brown canvas work trousers with double-stitched seams and patched knees; dark brown leather work boots to the ankle with laces and thick soles. ${NOBELT} ${PLAIN_HIPS}`, {
  chest: ['farm_linen_shirt', 'Linen work shirt'], legs: ['farm_canvas_trousers', 'Canvas work trousers'], feet: ['farm_work_boots', 'Leather work boots'],
}, { belt: 'belt_farm_leather' });
fit('jerkin', 'Canvas jerkin', `a farm hand's outfit: a sleeveless tan canvas jerkin buttoned up the front with big wooden buttons, worn over a faded blue chambray shirt with long sleeves to the wrist; brown leather work gloves on the hands; dark brown corduroy trousers with wide ribs; laced brown leather ankle boots. ${NOBELT} ${PLAIN_HIPS}`, {
  chest: ['farm_canvas_jerkin', 'Canvas jerkin', { boxes: sleeves }], hands: ['farm_work_gloves', 'Leather work gloves', { boxes: B.hands, attach: 'cuff_farm_work' }],
  legs: ['farm_cord_trousers', 'Corduroy trousers'], feet: ['farm_ankle_boots', 'Laced ankle boots'],
}, { belt: 'belt_farm_tool' });
fit('overalls', 'Bib overalls', `a farmer's outfit: blue denim bib overalls — a square bib on the chest with a stitched pocket, two shoulder straps with brass buckles over the shoulders, brass side buttons at the hips — worn over a red-and-cream check cotton shirt with the sleeves rolled to the elbow (bare forearms and hands); the overall legs are the same blue denim all the way down to the ankle with turned-up hems; brown leather work boots with laces. No belt.`, {
  chest: ['farm_overalls_bib', 'Bib overalls'], legs: ['farm_overalls_legs', 'Overall trousers', { boxes: trousers }], feet: ['farm_overall_boots', 'Brown work boots', { boxes: B.feet }],
});
fit('flannel', 'Plaid flannel shirt', `a farm outfit: a warm red-and-black buffalo-check flannel shirt with a collar, two buttoned chest pockets and long sleeves to the wrist with buttoned cuffs; mid-blue denim jeans with stitched pockets; tan leather work boots to the ankle with laces. ${NOBELT} ${PLAIN_HIPS}`, {
  chest: ['farm_flannel_shirt', 'Plaid flannel shirt', { boxes: sleeves, dye: true }], legs: ['farm_jeans', 'Denim jeans'], feet: ['farm_tan_boots', 'Tan work boots'],
}, { belt: 'belt_farm_leather', dyeTest: true });
fit('sweater', 'Cable-knit sweater', `a cosy farm outfit: a thick cream wool cable-knit sweater with a rolled crew neck, chunky cables down the front and back and ribbed cuffs at the wrists; olive-green canvas trousers; dark brown leather pull-on boots to the ankle. The sweater's ribbed hem sits at the hips. ${PLAIN_HIPS}`, {
  chest: ['farm_cable_sweater', 'Cable-knit sweater', { boxes: sleeves }], legs: ['farm_olive_trousers', 'Olive canvas trousers'], feet: ['farm_pull_boots', 'Pull-on boots'],
});
fit('cardigan', 'Wool cardigan', `a village outfit: a moss-green wool cardigan buttoned up the front with round wooden buttons, two patch pockets and long sleeves to the wrist, over a cream cotton blouse whose round collar shows at the neck; grey wool trousers with a crease; brown leather lace-up shoes. ${PLAIN_HIPS}`, {
  chest: ['farm_cardigan', 'Wool cardigan', { boxes: sleeves, dye: true }], legs: ['farm_wool_trousers', 'Grey wool trousers', { boxes: trousers }], feet: ['farm_lace_shoes', 'Lace-up shoes', { boxes: B.feet }],
}, { dyeTest: true });
fit('slicker', 'Rain slicker', `rain wear for farm work: a bright yellow oilskin rain slicker coat with a high collar, big snap fasteners down the front, two flap pockets and long sleeves to the wrist; the coat reaches down to mid-thigh, painted tight to the legs; yellow oilskin rain trousers below it; tall dark green rubber wellington boots to just under the knee with a thick ridged sole and a plain rim at the top. No belt.`, {
  chest: ['farm_slicker', 'Rain slicker', { boxes: sleeves, dye: true, effect: 'rain' }], legs: ['farm_oilskin_trousers', 'Oilskin trousers'], feet: ['farm_wellies', 'Green wellies', { attach: 'cuff_farm_welly', effect: 'mud', tall: true }],
}, { dyeTest: true });
fit('wintercoat', 'Winter coat', `winter wear: a thick navy-blue wool duffel coat with a wide collar, four big wooden toggle fastenings on rope loops down the front, two big patch pockets and long sleeves to the wrist; chunky red knitted wool mittens on the hands; heavy brown wool trousers; brown leather winter boots with laces and cream wool lining showing at the top. The coat reaches down to mid-thigh, painted tight to the legs. No belt.`, {
  chest: ['farm_duffel', 'Winter coat', { boxes: sleeves, effect: 'cold' }], hands: ['farm_mittens', 'Knitted mittens', { boxes: B.hands }],
  legs: ['farm_heavy_trousers', 'Heavy wool trousers'], feet: ['farm_winter_boots', 'Lined winter boots'],
});
fit('workdress', 'Work dress', `a countrywoman's work outfit: a long faded blue cotton work dress with a small white floral print, a round white collar, buttons down the front of the bodice and short sleeves to just above the elbow (bare forearms and hands); the dress's skirt painted down both legs to the ankles as if the cloth were skin-tight, PLAIN faded blue with the same small print all the way round, no centre panel or stripe; sturdy brown leather ankle boots with laces.`, {
  chest: ['farm_work_dress', 'Work dress', { geosets: ['robe'], hides: ['bootcuff_l', 'bootcuff_r'], boxes: [...B.chest, ...B.legs, ...B.shins] }], feet: ['farm_dress_boots', 'Brown ankle boots'],
}, { robe: true });
fit('apron', 'Striped shirt and apron', `a shop and kitchen outfit: a cream shirt with thin blue stripes, a collar and the sleeves rolled to the elbow (bare forearms and hands); over it a long brown canvas work apron from the chest to the knees, with a neck strap, ties at the waist and a wide front pocket, painted tight to the body and legs; grey work trousers below; dark brown leather boots with laces.`, {
  chest: ['farm_striped_apron', 'Striped shirt and apron'], legs: ['farm_apron_trousers', 'Apron and grey trousers'], feet: ['farm_apron_boots', 'Dark leather boots'],
});
fit('denim', 'Denim jacket', `a town outfit: a faded mid-blue denim jacket with a collar, two buttoned chest pockets, copper buttons and long sleeves to the wrist, over a plain white cotton tee shirt; khaki cotton trousers to the ankle; white canvas plimsolls with rubber soles and white laces. ${NOBELT} ${PLAIN_HIPS}`, {
  chest: ['farm_denim_jacket', 'Denim jacket', { boxes: sleeves }], legs: ['farm_khakis', 'Khaki trousers', { boxes: trousers }], feet: ['farm_plimsolls', 'Canvas plimsolls', { boxes: B.feet }],
}, { belt: 'belt_farm_leather' });
fit('fieldjacket', 'Waxed field jacket', `country wear: a dark olive waxed cotton field jacket with a brown corduroy collar, brass snap fasteners, two big bellows pockets and long sleeves to the wrist; fawn moleskin trousers; dark brown leather pull-on boots to the ankle. The jacket reaches down to the hips. ${PLAIN_HIPS}`, {
  chest: ['farm_field_jacket', 'Waxed field jacket', { boxes: sleeves, effect: 'rain' }], legs: ['farm_moleskins', 'Moleskin trousers'], feet: ['farm_field_boots', 'Field boots'],
});
fit('gilet', 'Quilted gilet', `an everyday farm outfit: a navy quilted gilet (sleeveless padded vest) with diamond quilting, a zip and a corduroy collar, worn over a grey cotton henley shirt with a three-button neck and long sleeves to the wrist; dark blue denim jeans; brown leather work boots with laces. ${NOBELT} ${PLAIN_HIPS}`, {
  chest: ['farm_gilet', 'Quilted gilet', { boxes: sleeves }], legs: ['farm_dark_jeans', 'Dark jeans'], feet: ['farm_gilet_boots', 'Brown work boots'],
}, { belt: 'belt_farm_leather' });
fit('smock', 'Gardener\'s smock', `a gardener's outfit: a loose sage-green cotton smock with a round neck, a big front pocket and long sleeves to the wrist, reaching down to the hips; tan-and-green cotton gardening gloves; cream cotton trousers with soil-brown canvas knee pads; brown leather ankle boots. ${PLAIN_HIPS}`, {
  chest: ['farm_smock', 'Gardener\'s smock', { boxes: sleeves }], hands: ['farm_garden_gloves', 'Gardening gloves', { boxes: B.hands }],
  legs: ['farm_kneepad_trousers', 'Trousers with knee pads'], feet: ['farm_smock_boots', 'Ankle boots'],
});
fit('waistcoat', 'Tweed waistcoat', `a smart village outfit: a brown herringbone tweed waistcoat with five buttons and a little watch-pocket, over a crisp white cotton shirt with a collar and the sleeves rolled to the elbow (bare forearms and hands); matching brown tweed trousers to the ankle; polished dark brown leather brogue shoes. No belt.`, {
  chest: ['farm_tweed_waistcoat', 'Tweed waistcoat'], legs: ['farm_tweed_trousers', 'Tweed trousers', { boxes: trousers }], feet: ['farm_brogues', 'Brogue shoes', { boxes: B.feet }],
});
fit('sunday', 'Sunday dress', `a Sunday-best outfit: a long sky-blue cotton dress with a white lace collar, small pearl buttons down the bodice and short puffed sleeves (bare forearms and hands); the dress's skirt painted down both legs to the ankles as if the cloth were skin-tight, PLAIN sky blue all the way round with soft folds and a narrow white hem band at the ankles, no centre panel or stripe; neat cream leather low shoes.`, {
  chest: ['farm_sunday_dress', 'Sunday dress', { geosets: ['robe'], hides: ['bootcuff_l', 'bootcuff_r'], boxes: [...B.chest, ...B.legs, ...B.shins] }], feet: ['farm_low_shoes', 'Cream low shoes', { boxes: B.feet }],
}, { robe: true });
fit('braces', 'Shirt and braces', `an old-fashioned farm outfit: a blue-and-white striped collarless cotton shirt with the sleeves rolled to the elbow (bare forearms and hands), two brown leather braces (suspenders) over the shoulders down the front and back to the trousers; heavy brown wool trousers; black leather hobnail work boots with laces. No belt.`, {
  chest: ['farm_braces_shirt', 'Shirt and braces'], legs: ['farm_brown_trousers', 'Brown wool trousers'], feet: ['farm_hobnail_boots', 'Hobnail boots'],
});
fit('ranch', 'Ranch shirt', `a ranch hand's outfit: a tan cotton ranch shirt with a pointed yoke across the chest and back, pearl snap buttons, two flap pockets and long sleeves to the wrist; dark blue denim jeans; tall brown leather riding boots to just under the knee with stitched shafts and a low heel. ${NOBELT} ${PLAIN_HIPS}`, {
  chest: ['farm_ranch_shirt', 'Ranch shirt', { boxes: sleeves }], legs: ['farm_ranch_jeans', 'Ranch jeans'], feet: ['farm_riding_boots', 'Riding boots', { tall: true }],
}, { belt: 'belt_farm_ranch' });
fit('summer', 'Striped tee and shorts', `a summer outfit: a short-sleeved cotton tee shirt with wide navy and white horizontal stripes (bare forearms and hands); faded blue denim shorts to just above the knee with frayed hems (bare shins); white canvas plimsolls with short white socks. ${NOBELT} ${PLAIN_HIPS}`, {
  chest: ['farm_striped_tee', 'Striped tee'], legs: ['farm_denim_shorts', 'Denim shorts'], feet: ['farm_summer_plimsolls', 'Plimsolls and socks'],
}, { belt: 'belt_farm_leather' });
fit('coveralls', 'Work coveralls', `a mechanic's and farm hand's outfit: one-piece khaki-green cotton work coveralls from the neck to the ankles, with a collar, a zip down the front, chest pockets, knee patches and long sleeves to the wrist; brown leather work gloves on the hands; black rubber-soled work boots with laces. No belt.`, {
  chest: ['farm_coveralls', 'Work coveralls', { boxes: sleeves }], hands: ['farm_coverall_gloves', 'Work gloves', { boxes: B.hands, attach: 'cuff_farm_work' }],
  legs: ['farm_coverall_legs', 'Coverall trousers'], feet: ['farm_black_boots', 'Black work boots'],
});


// ---------------------------------------------------------------- props: hats, glasses, scarf, belts, cuffs, tools
const PSTYLE = 'chunky stylized hand-painted prop, bold readable shapes, painted light and shade, everyday 1970s countryside';
const P = {};   // id -> props.json entry (without round / look style)
const I = {};   // id -> items.json entry
const prop = (id, name, kind, build, place, look, extra = {}) => { P[id] = { name, kind, texture: 512, build, place, look: look + ' — ' + PSTYLE, ...extra }; };
const item = (id, slot, name, extra = {}) => { I[id] = { slot, name, ...extra }; };
const HEAD = (turn = 0, lift = 0) => ({ anchor: 'head', ...(turn ? { turn } : {}), ...(lift ? { lift } : {}) });
// hats (shape cap: flat, bill, fold, bobble, brim + droop — tools/blender/tb_prop.py)
prop('hat_farm_straw', 'Straw hat', 'hat', { shape: 'cap', parts: ['brim'], tall: 0.025, brim: 1.55 }, HEAD(17, 0.02),
  'a farmer\'s woven straw hat: pale golden straw woven in tight rows round a rounded crown, a wide flat brim with a stitched edge, a faded red cloth band round the crown');
item('hat_farm_straw', 'head', 'Straw hat', { attach: 'hat_farm_straw', hair: 'under', farm: 'hats' });
prop('hat_farm_flatcap', 'Flat cap', 'cap', { shape: 'cap', parts: ['bill'], flat: 0.95, pull: 0.006, bill: 0.075 }, HEAD(12, 0.006),
  'a tweed flat cap: brown-and-grey herringbone tweed, the soft crown pulled forward over a short stiff peak, a small cloth button on top, a stitched seam round the edge');
item('hat_farm_flatcap', 'head', 'Flat cap', { attach: 'hat_farm_flatcap', hair: 'under', farm: 'hats' });
prop('hat_farm_sun', 'Sun hat', 'hat', { shape: 'cap', parts: ['brim'], tall: 0.012, brim: 1.8, droop: 1.9 }, { ...HEAD(24, 0.03), back: 0.012 },
  'a soft cotton sun hat: pale cream cotton with a wide floppy brim that droops at the edges, a sky-blue ribbon band round the crown tied in a small bow at the side, stitched rings round the brim');
item('hat_farm_sun', 'head', 'Sun hat', { attach: 'hat_farm_sun', hair: 'under', farm: 'hats' });
prop('hat_farm_beanie', 'Wool beanie', 'knitted hat', { shape: 'cap', parts: ['fold', 'bobble'], tall: 0.02 }, HEAD(6, 0.006),
  'a knitted wool beanie hat: thick ribbed knit in warm mustard yellow with a wide turned-up band at the bottom and two thin cream stripes, a big fluffy cream wool bobble on top');
item('hat_farm_beanie', 'head', 'Wool beanie', { attach: 'hat_farm_beanie', hair: 'under', farm: 'hats' });
prop('hat_farm_widebrim', 'Wide-brim hat', 'hat', { shape: 'cap', parts: ['brim'], tall: 0.045, brim: 1.45 }, HEAD(16, 0.022),
  'a rancher\'s wide-brim felt hat: sturdy chocolate-brown felt with a tall creased crown, a broad stiff brim curling up a little at the sides, a plaited dark leather band round the crown with a small brass buckle');
item('hat_farm_widebrim', 'head', 'Wide-brim hat', { attach: 'hat_farm_widebrim', hair: 'under', farm: 'hats' });
// glasses (a slot of their own: worn with any hat)
prop('glasses_round', 'Round glasses', 'spectacles', { shape: 'glasses', style: 'round' }, HEAD(),
  'round wire spectacles: thin round frames of dark brown tortoiseshell with a small bridge over the nose and thin arms back over the ears', { fitWidth: true });
item('glasses_round', 'eyes', 'Round glasses', { attach: 'glasses_round', farm: 'glasses' });
prop('glasses_square', 'Square glasses', 'spectacles', { shape: 'glasses', style: 'square', r: 0.0038 }, HEAD(),
  'chunky square horn-rimmed spectacles: thick black frames with rounded corners, a solid bridge and thick black arms back over the ears', { fitWidth: true });
item('glasses_square', 'eyes', 'Square glasses', { attach: 'glasses_square', farm: 'glasses' });
prop('glasses_half', 'Reading glasses', 'half-moon reading spectacles', { shape: 'glasses', style: 'half' }, HEAD(),
  'half-moon reading spectacles: thin gold wire frames shaped like half moons sitting low on the nose, thin gold arms back over the ears', { fitWidth: true });
item('glasses_half', 'eyes', 'Reading glasses', { attach: 'glasses_half', farm: 'glasses' });
// scarf
prop('scarf_farm_knit', 'Knitted scarf', 'knitted scarf', { shape: 'scarf' }, { anchor: 'chest' },
  'a thick hand-knitted wool scarf in deep red with cream stripes near the ends, wrapped once round the neck with two ends hanging down the front, chunky ribbed knit texture, short cream tassels at the ends');
item('scarf_farm_knit', 'neck', 'Knitted scarf', { attach: 'scarf_farm_knit', farm: 'weather' });
// belts (3D bands on the hips, like the armour belts)
prop('belt_farm_leather', 'Leather work belt', 'belt', { shape: 'belt', parts: ['buckle'], height: 0.042 }, { anchor: 'waist' },
  'a plain brown leather work belt with worn edges and stitching along both sides, a simple square brass buckle at the front', { fitWidth: true });
item('belt_farm_leather', 'belt', 'Leather work belt', { attach: 'belt_farm_leather', farm: 'belts' });
prop('belt_farm_tool', 'Tool belt', 'tool belt', { shape: 'belt', parts: ['buckle', 'pouches'], height: 0.05 }, { anchor: 'waist' },
  'a canvas tool belt: a wide khaki canvas belt with brown leather edging and a brass buckle, two canvas tool pouches with leather flaps holding pencils and a folding rule', { fitWidth: true });
item('belt_farm_tool', 'belt', 'Tool belt', { attach: 'belt_farm_tool', farm: 'belts' });
prop('belt_farm_ranch', 'Rancher\'s belt', 'belt', { shape: 'belt', parts: ['buckle', 'studs'], height: 0.04 }, { anchor: 'waist' },
  'a tooled tan leather rancher\'s belt with a pattern of leaves pressed into it, small round silver studs, a big oval silver buckle at the front', { fitWidth: true });
item('belt_farm_ranch', 'belt', 'Rancher\'s belt', { attach: 'belt_farm_ranch', farm: 'belts' });
prop('seedbag_farm', 'Seed bag', 'canvas seed bag on a waist strap', { shape: 'belt', parts: ['buckle', 'seedbag'], height: 0.03, thick: 0.008 }, { anchor: 'waist' },
  'a sower\'s seed bag: a narrow brown webbing waist strap with a small brass buckle, and a big rough cream canvas bag hanging on the left front hip, its rolled mouth open showing seeds, patched and stained with soil', { fitWidth: true });
item('seedbag_farm', 'belt', 'Seed bag', { attach: 'seedbag_farm', farm: 'tools' });
// cuffs: the leather work gloves' flared cuff, the wellies' rim
const UPSIDE = 'IMPORTANT orientation: each view shows the piece UPSIDE DOWN. The NARROW end at the TOP of each view is the far end of the shaft; the WIDE end at the BOTTOM of each view is the top edge (the rim).';
prop('cuff_farm_work', 'Work glove cuff', 'glove cuff', { shape: 'gauntlet_cuff', parts: [], flare: 0.012 }, { anchor: 'forearm', both: true },
  'the cuff of a brown leather work glove: tan-brown leather fitted round the wrist, opening into a short flared gauntlet cuff with a stitched edge and a dark brown leather binding at the rim', { fitWidth: true, viewNote: UPSIDE });
prop('cuff_farm_welly', 'Welly rim', 'rubber boot top', { shape: 'boot_cuff', parts: [], flare: 0.008, cuff: 0.008 }, { anchor: 'shin', both: true },
  'the top of a dark green rubber wellington boot: smooth glossy dark green rubber fitted round the leg, the top edge opening out a little into a plain rounded rim', { fitWidth: true, viewNote: UPSIDE });
// tools (held; long tools on the pole grip: planted upright at the side when standing)
const rod = (z, r, o = {}) => ({ k: 'rod', z, r, n: 8, ...o });
const ball = (c, r, o = {}) => ({ k: 'ball', c, r, ...o });
const box = (c, s, o = {}) => ({ k: 'box', c, s, ...o });
const plate = (x, lo, hi, th, o = {}) => ({ k: 'plate', x, lo, hi, th, steps: 10, ...o });
const sweep = (pts, r, o = {}) => ({ k: 'sweep', pts, r, n: 6, ...o });
const ring = (z, Rr, h, o = {}) => ({ k: 'ring', z, R: Rr, h, ...o });
const PR = { anchor: 'grip', grip: 'palm_r' }, PO = { anchor: 'grip', grip: 'pole_r' };
const held = pieces => ({ shape: 'held', pieces });
const TOOLS = [];
const tool = (id, name, kind, place, build, look, it = {}) => { prop(id, name, kind, build, place, look, { type: 'tool', tool: id.replace('tool_', '') }); item(id, 'mainhand', name, { attach: id, farm: 'tools', tool: id.replace('tool_', ''), tier: 'basic', ...it }); TOOLS.push(id); };
tool('tool_hoe', 'Hoe', 'garden hoe', PO, held([
  rod([-0.3, 1.05], 0.018, { bumps: [[-0.27, 0.004, 0.015]] }), ring(1.035, 0.025, 0.036),
  sweep([[0, 0, 1.05], [-0.04, 0, 1.09], [-0.08, 0, 1.08]], [0.014, 0.012, 0.011]),
  box([0, 0, 0], [0.13, 0.17, 0.014], { tilt: -40, at: [-0.125, 0, 1.045], cuts: 2 })]),
  'a garden hoe: a long pale ash-wood handle worn smooth, a plain grey steel ferrule, a curved steel neck and a wide flat grey steel blade with a bright sharpened lower edge', { hold: 'pole' });
tool('tool_can', 'Watering can', 'garden watering can', PR, held([
  sweep([[0, -0.1, -0.09], [0, -0.02, -0.085], [0, 0.01, 0], [0, -0.02, 0.085], [0, -0.1, 0.09]], [0.012, 0.013, 0.013, 0.013, 0.012]),
  rod([0, 0.19], [0.088, 0.082], { roll: 90, at: [0, -0.1, 0], n: 12 }), ring(0, 0.09, 0.012, { roll: 90, at: [0, -0.29, 0] }),
  sweep([[0, -0.26, 0.07], [0, -0.19, 0.17], [0, -0.13, 0.27]], [0.02, 0.014, 0.011]),
  ball([0, 0, 0], 0.028, { s: [1, 1, 0.55], roll: -40, at: [0, -0.12, 0.29] })]),
  'a garden watering can: a round grey galvanised steel can with a riveted seam and a rolled rim, a looped carrying handle over the top, a long thin spout rising from the bottom of the front with a round brass sprinkler rose on its end');
tool('tool_axe', 'Wood axe', 'woodcutter\'s axe for chopping firewood', PO, held([
  rod([-0.14, 0.74], 0.019, { bumps: [[-0.1, 0.006, 0.02], [0.2, 0.003, 0.05]] }), ball([0, 0, -0.15], 0.026),
  box([0, 0, 0.67], [0.05, 0.06, 0.12]), box([0.035, 0, 0.67], [0.03, 0.055, 0.07]),
  plate([-0.17, -0.02], [[-0.17, 0.585], [-0.1, 0.61], [-0.02, 0.625]], [[-0.17, 0.765], [-0.1, 0.735], [-0.02, 0.715]], [[-0.17, 0.004], [-0.08, 0.014], [-0.02, 0.026]], { belly: 0.02 })]),
  'a woodcutter\'s axe for chopping firewood: a long curved hickory handle, a plain grey forged steel wedge head with a bright sharpened edge and a flat back, a dark leather wrap near the end of the handle', { hold: 'pole' });
tool('tool_maul', 'Splitting maul', 'log-splitting maul for firewood', PO, held([
  rod([-0.15, 0.8], 0.021, { bumps: [[-0.11, 0.006, 0.02]] }), ball([0, 0, -0.16], 0.028),
  box([0.03, 0, 0.79], [0.1, 0.08, 0.1], { cuts: 2 }),
  plate([-0.16, -0.035], [[-0.16, 0.755], [-0.035, 0.746]], [[-0.16, 0.825], [-0.035, 0.834]], [[-0.16, 0.004], [-0.06, 0.02], [-0.035, 0.036]])]),
  'a log-splitting maul for firewood: a long straight hickory handle, a heavy plain grey steel head with a thick wedge on one side and a flat sledge face on the other, a bright edge on the wedge', { hold: 'pole' });
tool('tool_scythe', 'Scythe', 'grass-mowing scythe', PO, held([
  rod([-0.85, 0.58], 0.018, { wob: 0.008 }), rod([-0.05, 0.05], 0.014, { roll: 90, at: [0, -0.06, 0] }), rod([-0.05, 0.05], 0.014, { roll: 90, at: [0, -0.06, -0.42] }),
  ring(0.57, 0.024, 0.04),
  plate([-0.62, -0.01], [[-0.62, -0.01], [-0.3, 0.0], [-0.01, 0.0]], [[-0.62, 0.0], [-0.4, 0.045], [-0.15, 0.065], [-0.01, 0.06]], [[-0.62, 0.002], [-0.3, 0.004], [-0.01, 0.008]], { roll: 58, at: [0, 0, 0.6], steps: 14 })]),
  'a grass-mowing scythe: a long gently curved pale wooden pole with two short wooden hand grips sticking out from it, a long thin curved grey steel blade fixed across its far end with a bright sharpened inner edge', { hold: 'pole' });
tool('tool_rod', 'Fishing rod', 'fishing rod', PO, held([
  rod([-0.34, 0.02], [0.019, 0.016], { bumps: [[-0.32, 0.006, 0.012]] }), rod([0.02, 1.5], [0.011, 0.004], { segs: 40, n: 6 }),
  ring(0.45, 0.014, 0.008), ring(0.85, 0.012, 0.008), ring(1.2, 0.01, 0.007), ring(1.45, 0.009, 0.006),
  rod([-0.018, 0.018], 0.032, { tilt: 90, at: [0, -0.05, -0.05], n: 12 }), sweep([[0, -0.01, -0.07], [0, -0.035, -0.05], [0, -0.01, -0.03]], [0.006, 0.006, 0.006])]),
  'a fishing rod: a cork handle with a dark wooden butt cap, a long thin bamboo rod with dark thread whippings and small wire line guides, a round brass and black fishing reel under the handle', { hold: 'pole' });
// tiers: looks only (Larkfield's tool upgrades) — the painted tool is "basic"; copper / iron / gold are recolours of its
// metal (data/prop-tints.json, tools/faction_tint.py tints): same model, same grip
const TIERS = [['copper', 'Copper', '#b86d3c'], ['iron', 'Iron', '#4e545c'], ['gold', 'Gold', '#d8ac38']];

// ---------------------------------------------------------------- write
const STYLE_FARM = 'hand-painted stylized character texture style, the same painterly look as a classic hand-painted 2000s MMO: every surface painted by hand with soft lighting baked in from above, gentle dark occlusion in creases and under overlaps, warm earthy countryside colours, bold readable shapes, clear soft cloth folds, chunky stitched seams, big simple buttons, pockets and patches; everyday 1970s countryside clothes (no armour, no fantasy gear); no photographic detail, no noise, no skin pores, no thin wrinkles, no muscle definition';
const outfits = JSON.parse(readFileSync(T + 'data/outfits.json', 'utf8'));
outfits.styleFarm = STYLE_FARM;
for (const f of F) outfits.outfits['farm_' + f.id] = { name: f.name + ' (farm)', all: f.all, style: 'farm', round: ROUND };
// T7 dye test, way (b) at its best: one colour variant PAINTED by Codex as its own outfit (not recoloured), to compare
// quality against the recolour (the plaid's dark squares and its light threads)
const fl = F.find(f => f.id === 'flannel');
outfits.outfits.farm_flannel_handgreen = { name: 'Plaid flannel shirt — forest green, painted (dye test)', all: fl.all.replace('a warm red-and-black buffalo-check flannel shirt', 'a warm forest-green-and-black buffalo-check flannel shirt'), style: 'farm', round: ROUND, dyeTest: 'painted' };

// items from the outfits (one per painted slot) and the outfit sets (category 'farm': the Farm & town tab, not the
// dressing room's armour Outfit list)
const WEATHER = new Set(['slicker', 'wintercoat']);
const HATS = { linen: 'hat_farm_straw', overalls: 'hat_farm_straw', jerkin: 'hat_farm_flatcap', braces: 'hat_farm_flatcap', waistcoat: 'hat_farm_flatcap',
  wintercoat: 'hat_farm_beanie', smock: 'hat_farm_sun', sunday: 'hat_farm_sun', ranch: 'hat_farm_widebrim', workdress: 'hat_farm_sun' };
const items = JSON.parse(readFileSync(T + 'data/items.json', 'utf8'));
const props = JSON.parse(readFileSync(T + 'data/props.json', 'utf8'));
items.slots.eyes ||= { name: 'Glasses' }; items.slots.neck ||= { name: 'Neck' };
const MAT = { chest: 'cloth', legs: 'cloth', hands: 'cloth', feet: 'leather' };
for (const f of F) {
  const list = [];
  for (const [slot, [id, name, ex = {}]] of Object.entries(f.pieces)) {
    items.items[id] = { slot, name, paint: 'farm_' + f.id, material: MAT[slot], farm: WEATHER.has(f.id) || ex.effect ? 'weather' : 'clothes', ...ex, round: ROUND };
    list.push(id);
  }
  if (f.belt) list.push(f.belt);
  if (HATS[f.id]) list.push(HATS[f.id]);
  if (f.id === 'wintercoat') list.push('scarf_farm_knit');
  items.sets['farm_' + f.id] = { name: f.name, category: 'farm', type: 'cloth', round: ROUND, ...(f.dyeTest ? { dyeTest: true } : {}), items: list };
}
for (const [id, p] of Object.entries(P)) props.props[id] = { ...(props.props[id] || {}), ...p, round: ROUND };
const MATS = { hat_farm_widebrim: 'leather', belt_farm_leather: 'leather', belt_farm_ranch: 'leather' };   // the rest cloth (straw, felt, knit, canvas)
for (const [id, it] of Object.entries(I)) items.items[id] = { ...it, ...(['head', 'belt'].includes(it.slot) ? { material: MATS[id] || 'cloth' } : {}), round: ROUND };
// tool tiers: copies of the painted tool (props.json reskinOf; the model comes from tools/faction_tint.py tints, anchors
// picked from the painting's palette)
const tints = JSON.parse(readFileSync(T + 'data/prop-tints.json', 'utf8'));
for (const id of TOOLS) for (const [tier, label, hex] of TIERS) {
  const nid = id + '_' + tier;
  props.props[nid] = { ...props.props[id], name: label + ' ' + props.props[id].name.toLowerCase(), reskinOf: id, tier };
  items.items[nid] = { ...items.items[id], name: label + ' ' + items.items[id].name.toLowerCase(), attach: nid, tier, reskinOf: id };
  tints[nid] = { from: id, tier, metal: hex, anchors: tints[nid]?.anchors || [] };
}
// T7 dye test (data/dye.json, tools/dye_test.py): the colours made ahead are items of their own, <piece>_<dye>, painting
// <outfit>_<dye> (models/<body>/<outfit>_<dye>.webp); the dye-at-load way needs no items (js/dye.js)
const DYEJ = JSON.parse(readFileSync(T + 'data/dye.json', 'utf8'));
// (every piece painted from that outfit gets one: a shirt's tail and a coat's skirt are painted in the legs' boxes)
for (const [outfit, sp] of Object.entries(DYEJ.outfits)) for (const cid of sp.variants) {
  const col = DYEJ.palette.find(p => p.id === cid);
  for (const pid of items.sets[outfit].items.filter(x => items.items[x].paint === outfit)) {
    const base = items.items[pid];
    items.items[pid + '_' + cid] = { ...base, name: `${base.name} (${col.name.toLowerCase()})`, paint: `${outfit}_${cid}`, reskinOf: pid, colour: cid };
  }
  outfits.outfits[`${outfit}_${cid}`] = { name: `${outfits.outfits[outfit].name} — ${col.name.toLowerCase()} (dye test)`, all: outfits.outfits[outfit].all, reskinOf: outfit, round: ROUND };
}
// the Codex-PAINTED green flannel (outfit farm_flannel_handgreen): the same pieces, to compare with the recolours
for (const pid of items.sets.farm_flannel.items.filter(x => items.items[x].paint === 'farm_flannel'))
  items.items[pid + '_handgreen'] = { ...items.items[pid], name: `${items.items[pid].name} (green, painted)`, paint: 'farm_flannel_handgreen', reskinOf: pid, colour: 'handgreen' };
// unfinished pieces (painting or model not made yet) are marked wip: the page hides them until they exist
const have = f => existsSync(T + f);
const ready = it => (!it.paint || (have(`models/male/${it.paint}.webp`) && have(`models/female/${it.paint}.webp`))) && [].concat(it.attach || []).every(a => have(`models/props/${a}.glb`));
for (const [id, it] of Object.entries(items.items)) if (it.round === ROUND) { if (ready(it)) delete it.wip; else it.wip = true; }
for (const [id, st] of Object.entries(items.sets)) if (st.round === ROUND) { if (st.items.every(x => !items.items[x].wip)) delete st.wip; else st.wip = true; }
if (process.argv.includes('--list')) { console.log(F.map(f => 'farm_' + f.id).join(' ')); process.exit(0); }
if (!process.argv.includes('--dry')) {
  writeFileSync(T + 'data/outfits.json', JSON.stringify(outfits, null, 1) + '\n');
  writeFileSync(T + 'data/items.json', JSON.stringify(items, null, 1) + '\n');
  writeFileSync(T + 'data/props.json', JSON.stringify(props, null, 1) + '\n');
  writeFileSync(T + 'data/prop-tints.json', JSON.stringify(tints, null, 1) + '\n');
}
console.log(F.length, 'outfits');
export { F, B };
