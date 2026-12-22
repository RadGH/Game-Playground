// Future soldiers (2026-12-18, Crownmarch R9 — owner D1: "new models made for the futuristic ages — future soldiers and
// guns as Tabard armour sets + weapon props"): four armour sets for Crownmarch's late ages, written by the same writer as
// the armour sets (tools/armour-sets-lib.mjs, WORKFLOW §2l / §2v / §2y), all our own designs (no real army's insignia,
// no flags, no letters or numbers, no emblems of any real organisation):
//   fieldgrey   early industrial field soldier (Steam / Foundry / Rail ages): round wide-brimmed steel helmet, blanket roll
//               over the shoulder, webbing belt with cartridge pouches + a canteen, wrapped puttees; bare hands
//   strikeline  modern special trooper (Spark / Lightning ages): rounded helmet with goggles + headset, a chunky plate
//               carrier (new shape `vest`), battle belt, elbow + knee pads, tactical gloves
//   vanguard    future power armour (Star / Bright ages): closed helm with a glowing visor band, big shoulder plates,
//               armoured waist, vambraces, gauntlet and greave tops; pale cyan light strips that glow
//   shadeweave  future stealth suit: a close hood with a face mask and two glowing lens eyes, small segmented shoulder
//               plates, slim belt, guards and cuffs; violet seam lines that glow
// Plus the field medic's pieces (worn over fieldgrey through a game's look: Fellhost's `look.wear`): a belt with a
// satchel (`belt_fieldgrey_medic`) and a tunic with a plain white armband (`chest_fieldgrey_medic`).
// Side colour in games: pieces listed in `livery` carry props.json `livery: true` — Fellhost's baked tiers lay the side's
// colour on them like on a cape (prototypes/fellhost/js/render/vat-bake.js); data/factions.json soldierSets drops the
// medieval cape / tabard for these sets (js/heraldry.js factionSoldier).
// Steps: node tools/guns-round-2.mjs → node tools/future-sets.mjs → CLAY=1 tools/build-props.sh $(… --list) →
// paint.mjs (props + bodies) → tools/bake-props.sh → OUTFITS="…" tools/rebuild-body.sh male female → --done=all.
//   node avatar-3d/tabard/tools/future-sets.mjs [--dry] [--list] [--done=<set,…|all>]
import { writeSets, SEAT_LAMES, props, items, outfits } from './armour-sets-lib.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROUND = 'future-sets-2026-12-18';
const OWN = 'Our own design: no badges, no insignia, no flags, no patches, no emblems, no crosses, no letters, no numbers.';
const setItems = id => items.sets[id]?.items || [];
const ids = id => [`${id}_head`, `shoulders_${id}`, `chest_${id}`, `belt_${id}`, `bracers_${id}`, `hands_${id}`, `legs_${id}`, `feet_${id}`].filter(x => items.items[x]);
const BAND_NOTE = 'This piece is a plain band round the lower leg seen from four sides (its top toward the knee is at the BOTTOM of each view).';
const KNEE_NOTE = 'This piece is a KNEE PAD: a band round the leg just below the knee with a big domed hard pad on its FRONT (the dome is seen face-on in the front view and in profile in the side views). Each view shows it upside down: the dome\'s top edge (toward the thigh) is at the BOTTOM of each view.';
const ELBOW_NOTE = 'This piece is an ELBOW PAD: a band round the top of the forearm with a domed hard pad over the point of the elbow (on the BACK of the arm).';

const SETS = [
  // ------------------------------------------------------------------------------------------------- fieldgrey
  { id: 'fieldgrey', type: 'leather', name: 'Fieldgrey', noPilot: true, noCrest: true, colours: 'olive khaki wool, khaki canvas, brown leather, olive steel', motif: 'trench-era field kit',
    weapon: 'wpn_gun_service', livery: ['head', 'shoulders'], before: setItems('copperwick'),
    names: { chest: 'Field Tunic', hands: 'Sleeves', legs: 'Field Trousers', feet: 'Puttees and Boots' },
    skip: { bracers: 'a field soldier of the early industrial ages wears no arm guards (wool sleeves to the wrist)', gloves: 'bare hands' },
    outfit: `an early industrial-age field soldier's uniform in muted olive-khaki wool. ${OWN} A fitted olive-khaki wool field tunic buttoned down the front with five plain dark buttons, two square patch pockets with button-down flaps on the chest, a low stand collar, plain cloth shoulder straps, darker olive stitched seams; sleeves to the wrist with a slightly darker turned-back cuff; bare hands with no gloves (skin); olive-khaki wool trousers, loose over the thighs; from the ankle up to just under the knee each lower leg is wrapped in khaki cloth puttees — narrow strips wound round and round in overlapping diagonal bands; brown leather ankle boots with thick dark soles`,
    head: ['Field Helmet', { shape: 'cap', parts: ['brim'], brim: 1.35, droop: 0.3 }, 'a round steel soldier\'s helmet: a shallow rounded steel bowl with a wide flat brim all round, painted a matte olive-green with a slightly rough sandy texture, a darker rolled steel edge on the brim, a single small round rivet on the very top, no badge and no emblem', { item: { hair: 'under' }, kind: 'steel helmet', place: { lift: 0.016, turn: 9 } }],
    shoulders: ['Blanket Roll', { shape: 'bedroll', r: 0.042, ties: 3 }, 'a thick rolled army blanket of grey-brown wool worn over the left shoulder and across the body to the right hip, wrapped in a pale khaki canvas groundsheet, tied with three dark brown leather straps with small brass buckles, the two ends tied together at the hip with a cord', { itemName: 'Blanket Roll', kind: 'rolled blanket', place: { anchor: 'upper_back', both: undefined }, fitWidth: true }],
    belt: ['Webbing Belt', { shape: 'belt', parts: ['buckle', 'ammo', 'canteen'], height: 0.055 }, 'a soldier\'s khaki canvas webbing belt with a plain rectangular brass buckle plate at the front, four khaki canvas cartridge pouches with button-down flaps and small brass studs, two each side of the buckle, and a round flat metal water canteen in a khaki felt cover with a dark screw cap hanging at the right back hip from a short canvas strap'],
    boots: ['Puttees', { shape: 'boot_cuff', profile: false, t: [0.42, 0.86], pad: 0.005, thick: 0.007, flare: 0 }, 'a wrapped cloth puttee round the lower leg: narrow khaki wool strips wound round and round in overlapping diagonal bands, a thin khaki tape tied round the top, no buckle', { kind: 'puttee wrap', viewNote: BAND_NOTE }] },
  // ------------------------------------------------------------------------------------------------- strikeline
  { id: 'strikeline', type: 'leather', name: 'Strikeline', noPilot: true, noCrest: true, colours: 'woodland camouflage, coyote tan, olive grey, charcoal', motif: 'modern special trooper',
    weapon: 'wpn_gun_carbine', livery: ['shoulders'],
    names: { chest: 'Combat Shirt', hands: 'Tactical Gloves', legs: 'Combat Trousers', feet: 'Combat Boots' },
    outfit: `a modern special trooper's combat uniform. ${OWN} A long-sleeved combat shirt in a mottled woodland camouflage of olive green, khaki tan, mid brown and dark charcoal blotches with soft painted edges; the chest, belly and back of the shirt a plain olive-grey stretch fabric (a vest covers it); small zipped pockets on the upper sleeves, sleeves to the wrist with olive-grey cuffs; dark olive-grey tactical gloves with tan padding on the knuckles; camouflage combat trousers with big flapped cargo pockets on the thighs and olive-grey knee panels; dark brown-grey combat boots laced to above the ankle with thick black rubber soles`,
    head: ['Strike Helmet', { shape: 'cap', parts: ['goggles', 'headset', 'mount', 'rails'], tall: 0.012 }, 'a modern rounded combat helmet in matte olive-grey with a slightly rough texture: a raised dark rail along each side, a small dark grey mount plate on the front, a pair of goggles with dark smoked lenses and an olive strap pushed up on the front of the helmet, a dark charcoal headset with a round padded ear cup over each ear and a thin black microphone boom on the left, no badge', { item: { hair: 'under' }, kind: 'combat helmet' }],
    shoulders: ['Plate Carrier', { shape: 'vest', parts: ['pouches', 'pack', 'straps'], plate: 0.028, sides: 0.012 }, 'a chunky modern plate carrier vest in coyote tan nylon: a thick padded front plate and back plate, a wide cummerbund round the sides, three tall magazine pouches with flaps low on the front, a flat pouch high on the back, wide padded shoulder straps, rows of grey webbing loops, dark grey plastic buckles, no patches and no letters', { itemName: 'Plate Carrier', kind: 'plate carrier vest', place: { anchor: 'chest', both: undefined }, fitWidth: true }],
    belt: ['Battle Belt', { shape: 'belt', parts: ['buckle', 'pouches', 'plates'], height: 0.06 }, 'a padded coyote tan battle belt with rows of webbing loops, a black metal quick-release buckle at the front, two small coyote tan pouches with flaps either side, a bigger tan pouch at the right front hip and one at the left back'],
    // R9b (2026-12-22, lead: elbow pads, glove cuffs and knee pads 'float as big loose hoops'): the straps sit snug (fit_spread 0,
    // 2 mm room, a thinner wall), the bands moved off the joints (the skin there folds in when the limb bends: the rigid band
    // stood off it — the gun arm's elbow end, t <= 0.1 of the forearm, folds 13-25 mm in at idle / shoot; from t 0.2 on < 3 mm), the hard domes reach up over the elbow / knee from the band's top edge; the glove cuff a short fitted cuff
    // (its wrist keeps the usual fit: a snug one let the bent wrist through in the lunge, 11 %)
    bracers: ['Elbow Pads', { shape: 'bracer', parts: ['elbowpad'], t: [0.2, 0.32], pad: 0.002, thick: 0.005, fit_spread: 0, pad_t: 0.14, pad_h: 0.1 }, 'a tactical elbow pad: a black elastic band round the top of the forearm with a big domed hard black plastic cap over the point of the elbow, a coyote tan padded rim round the cap', { kind: 'elbow pad', viewNote: ELBOW_NOTE }],
    gloves: ['Tactical Glove Cuff', { shape: 'gauntlet_cuff', flare: 0.008, cuff: 0.01, t3: [0.72, 0.84, 0.94] }, 'the short cuff of a tactical glove: dark olive-grey fabric fitted round the wrist with a black hook-and-loop strap and a tan pull tab'],
    boots: ['Knee Pads', { shape: 'boot_cuff', profile: false, t: [0.05, 0.16], pad: 0.002, thick: 0.005, flare: 0, parts: ['kneepad'], pad_t: 0.02, pad_h: 0.11, pad_w: 0.095, fit_spread: 0 }, 'a tactical knee pad: a black elastic band round the leg at the knee with a big domed hard black plastic cap over the front of the knee, a coyote tan padded rim round the cap and a dark buckle strap at the side', { kind: 'knee pad', viewNote: KNEE_NOTE }] },
  // ------------------------------------------------------------------------------------------------- vanguard
  { id: 'vanguard', type: 'plate', name: 'Vanguard', noPilot: true, noCrest: true, colours: 'off-white, slate grey, black undersuit, glowing pale cyan', motif: 'sculpted power armour with light strips',
    weapon: 'wpn_gun_ray', livery: ['shoulders'],
    names: { chest: 'Power Armour', hands: 'Power Gauntlets', legs: 'Leg Armour', feet: 'Power Boots' },
    outfit: `a future power armour suit. ${OWN} Sculpted heavy armour plates in off-white and slate grey over a black ribbed flexible undersuit: a big rounded chest plate with a raised centre ridge and angled panel lines, thin glowing pale cyan light strips along the chest plate's edges and down its middle, segmented slate-grey plates over the belly, off-white plates on the upper arms with black ribbed joints at the elbows, armoured off-white forearm plates each with a short cyan light strip; heavy armoured gauntlets of slate-grey plates with black fingers; off-white thigh plates over the black ribbed undersuit, big rounded slate-grey knee plates, armoured off-white shins each with a cyan light strip down the front, heavy squared slate-grey armoured boots`,
    head: ['Vanguard Helm', { shape: 'helm_bulwark', parts: ['visor', 'comb'], pad: 0.018 }, 'a sculpted future power-armour helmet in off-white and slate grey, closed over the whole face, a wide glowing pale cyan visor band across the eyes, angled slate-grey cheek plates with small dark vents, a low rounded slate-grey ridge over the crown, thin glowing cyan light lines along the side seams, no emblem', { place: { coversFace: true }, item: { hair: 'hide' }, kind: 'power armour helmet' }],
    shoulders: ['Vanguard Pauldron', { shape: 'pauldron_bulwark', parts: ['tiers', 'guard', 'ridge'], scale: 1.14 }, 'a huge sculpted power-armour shoulder plate: a smooth domed off-white top plate with a thick slate-grey collar plate along its neck side and a raised slate-grey ridge over its top, a thin glowing pale cyan light strip round its rim, three overlapping slate-grey lames below with off-white edges, black ribbed lining at the inner edge, no emblem', { seat: SEAT_LAMES }],
    belt: ['Vanguard Waist Ring', { shape: 'belt', parts: ['buckle', 'plates'], height: 0.07, thick: 0.014 }, 'an armoured waist ring of slate-grey plates with off-white edges, a big squared off-white front plate with a glowing pale cyan light in the middle, two angled off-white hip plates either side'],
    bracers: ['Vanguard Vambraces', { shape: 'bracer', parts: ['plate', 'ridge'], thick: 0.012 }, 'a sculpted power-armour forearm guard: an off-white shell plate down the back of the forearm over a slate-grey band, a raised slate-grey ridge, a thin glowing pale cyan light strip along it, black ribbed edges'],
    gloves: ['Vanguard Gauntlet Cuff', { shape: 'gauntlet_cuff', flare: 0.036 }, 'the cuff of a power-armour gauntlet: slate-grey plates fitted round the wrist, flaring into a wide angular cuff toward the elbow, widest at its top edge, a thick off-white rim on the wide end with a thin glowing pale cyan light line'],
    boots: ['Vanguard Greave Top', { shape: 'boot_cuff', parts: ['fold', 'plate'], flare: 0.034, cuff: 0.014 }, 'the top of a power-armour greave: an off-white shell fitted close round the leg with a raised slate-grey plate down its front, flaring out at the top into a wide angular rim widest at its top edge, a thick slate-grey rim with a thin glowing pale cyan light line'],
    glow: { hue: 186, range: 18, sat: 0.32, val: 0.62, colour: '#8ff6ff', strength: 0.9 } },
  // ------------------------------------------------------------------------------------------------- shadeweave
  { id: 'shadeweave', type: 'leather', name: 'Shadeweave', noPilot: true, noCrest: true, colours: 'matte blue-black, dark gunmetal, glowing violet', motif: 'stealth suit with lens eyes',
    weapon: 'wpn_blade_energy', livery: ['head', 'shoulders'], before: setItems('duskhound'),
    names: { chest: 'Stealth Suit', hands: 'Stealth Gloves', legs: 'Stealth Leggings', feet: 'Stealth Boots' },
    outfit: `a future stealth suit. ${OWN} A close-fitting matte blue-black bodysuit with a fine woven pattern, thin dark gunmetal armour plates in overlapping segments over the chest, ribs and upper arms like scales, thin glowing violet seam lines along the sides of the torso and down the arms, the forearms in segmented dark gunmetal guards; black gloves with small gunmetal knuckle plates; blue-black legs with segmented gunmetal plates on the thighs and knees, a thin glowing violet seam line down the outside of each leg; soft black boots with dark grey soles`,
    head: ['Shadeweave Hood', { shape: 'hood', parts: ['faceplate', 'lenses'] }, 'a close-fitting hood of matte blue-black woven fabric over a smooth dark gunmetal face mask that covers the whole face, two round glowing violet lens eyes in dark rims, thin glowing violet seam lines down the sides of the mask; the lower edge of the hood round the neck is plain blue-black fabric (no strap, no collar, no buckle, no leather, no brass), no emblem', { place: { coversFace: true }, item: { hair: 'hide' }, kind: 'stealth hood and mask' }],
    shoulders: ['Shadeweave Shoulder Plates', { shape: 'pauldron_bulwark', parts: ['tiers'], scale: 0.84 }, 'a small segmented stealth shoulder guard: a smooth dark gunmetal domed plate with a thin glowing violet line round its rim, three overlapping thin dark gunmetal lames below edged in blue-black, no emblem', { seat: SEAT_LAMES }],
    belt: ['Shadeweave Belt', { shape: 'belt', parts: ['buckle', 'plates', 'pouches'], height: 0.045, thick: 0.01 }, 'a slim blue-black belt with a small angular dark gunmetal clasp with a glowing violet light at the front, two small gunmetal plates either side, a small flat blue-black pouch at the right front hip and one at the left back'],
    bracers: ['Shadeweave Guards', { shape: 'bracer', parts: ['ridge'], thick: 0.008 }, 'a slim segmented stealth forearm guard: overlapping thin dark gunmetal plates over blue-black woven fabric, a low ridge down the back, a thin glowing violet seam line along it'],
    gloves: ['Shadeweave Glove Cuff', { shape: 'gauntlet_cuff', flare: 0.014 }, 'the cuff of a stealth glove: black woven fabric fitted round the wrist, a little wider toward the elbow, a thin dark gunmetal rim with a glowing violet line at the wide end'],
    boots: ['Shadeweave Boot Cuff', { shape: 'boot_cuff', parts: ['fold'], flare: 0.014 }, 'the top of a soft stealth boot: black woven fabric fitted close round the leg, a little wider at the top, a thin dark gunmetal rim with a glowing violet line at the top edge'],
    glow: { hue: 282, range: 22, sat: 0.3, val: 0.5, colour: '#d48cff', strength: 1.0 } },
];
// later sets compare with the earlier age's look in the Armour sets tab (before = the set before them in Crownmarch)
SETS[1].before = ids('fieldgrey').length ? ids('fieldgrey') : setItems('copperwick');
SETS[2].before = ids('strikeline').length ? ids('strikeline') : setItems('crownwall');

const out = writeSets(SETS, ROUND);
if (process.argv.includes('--list') || process.argv.includes('--dry')) {
  if (process.argv.includes('--list')) console.log([...out, 'belt_fieldgrey_medic'].join(' '));
  process.exit(0);
}
// glow + the medic's pieces (written after writeSets, which rewrites props / items / outfits whole)
const F = fileURLToPath(new URL('../data/', import.meta.url));
const P = JSON.parse(readFileSync(F + 'props.json', 'utf8')), I = JSON.parse(readFileSync(F + 'items.json', 'utf8')), O = JSON.parse(readFileSync(F + 'outfits.json', 'utf8'));
for (const S of SETS) if (S.glow) for (const pid of out.filter(i => P.props[i]?.set === S.id)) P.props[pid].glow = { ...S.glow, ...(P.props[pid].glowOwn || {}) };
const fg = P.props.belt_fieldgrey;
// R9b (2026-12-22): the satchel on the side of the hip, a little behind (was 4 cm off it, a little to the front); a 1024 px
// texture (the 19 cm bag got ~95 px at 512: its straps blocky up close)
P.props.belt_fieldgrey_medic = { ...fg, name: 'Medic\'s Webbing Belt', texture: 1024, build: { ...fg.build, parts: ['buckle', 'canteen', 'satchel'], satchel_out: 0.004, satchel_a: 1.75 },
  look: 'a soldier\'s khaki canvas webbing belt with a plain rectangular brass buckle plate at the front, a big square off-white canvas medical satchel with a flap and two brown leather straps hanging at the left hip (plain, no cross, no emblem), and a round flat metal water canteen in a khaki felt cover with a dark screw cap hanging at the right back hip from a short canvas strap',
  set: 'fieldgrey', round: ROUND };
delete P.props.belt_fieldgrey_medic.livery;
const wip = I.items.belt_fieldgrey?.wip;
I.items.belt_fieldgrey_medic = { slot: 'belt', name: 'Medic\'s Webbing Belt', attach: 'belt_fieldgrey_medic', round: ROUND, variantOf: 'belt_fieldgrey', ...(wip ? { wip } : {}) };
O.outfits.fieldgrey_medic = { name: 'Fieldgrey field medic (leather)', all: O.outfits.fieldgrey.all.replace('a low stand collar', 'a low stand collar, a plain pure white cloth armband round the left upper arm (nothing printed or drawn on it)'), round: ROUND };
I.items.chest_fieldgrey_medic = { slot: 'chest', name: 'Medic\'s Field Tunic', paint: 'fieldgrey_medic', round: ROUND, variantOf: 'chest_fieldgrey', ...(I.items.chest_fieldgrey?.wip ? { wip: true } : {}) };
writeFileSync(F + 'props.json', JSON.stringify(P, null, 1) + '\n');
writeFileSync(F + 'items.json', JSON.stringify(I, null, 1) + '\n');
writeFileSync(F + 'outfits.json', JSON.stringify(O, null, 1) + '\n');
console.log('glow + medic pieces written');
