// Weapons round (2026-12-03, checklist items 4 + 7; WORKFLOW §2j): the 53 new weapons / held items as data — each one's
// pieces (tb_prop.py held_piece), place, Codex look and Chibi 2.6 source. Writes their entries into data/props.json and
// data/items.json (same ids; re-running overwrites only these). Then build / paint / bake as in §2g.
//   node avatar-3d/tabard/tools/weapons-round.mjs [--dry]
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const T = fileURLToPath(new URL('../', import.meta.url));
const R = (o) => o;
const rod = (z, r, o = {}) => ({ k: 'rod', z, r, n: 8, ...o });
const ball = (c, r, o = {}) => ({ k: 'ball', c, r, ...o });
const box = (c, s, o = {}) => ({ k: 'box', c, s, ...o });
const blade = (z, prof, th, o = {}) => ({ k: 'blade', z, prof, th, ...o });
const plate = (x, lo, hi, th, o = {}) => ({ k: 'plate', x, lo, hi, th, steps: 10, ...o });
const sweep = (pts, r, o = {}) => ({ k: 'sweep', pts, r, n: 6, ...o });
const arc = (c, Rr, a, r, o = {}) => ({ k: 'arc', c, R: Rr, a, r, n: 6, ...o });
const ring = (z, Rr, h, o = {}) => ({ k: 'ring', z, R: Rr, h, ...o });
const gem = (c, r, s, o = {}) => ({ k: 'gem', c, r, s, ...o });
const grip1 = (z0 = -0.12, z1 = 0.07, r = 0.022) => rod([z0, z1], r, { bumps: [[z0 + 0.05, 0.003, 0.01], [z0 + 0.11, 0.003, 0.01], [z0 + 0.17, 0.003, 0.01]] });
const STYLE = 'chunky stylized hand-painted fantasy MMO prop, bold readable shapes, painted light and shade with crisp edge highlights';

// [id, name, type, kind (Codex), chibi source id or null, slot, grip/anchor, pieces | shield build, look, item extras]
const W = [];
const add = (id, name, type, kind, chibi, place, build, look, item = {}) => W.push({ id, name, type, kind, chibi, place, build, look, item });
const PR = { anchor: 'grip', grip: 'palm_r' }, PL = { anchor: 'grip', grip: 'palm_l' }, PO = { anchor: 'grip', grip: 'pole_r' };
const held = pieces => ({ shape: 'held', pieces });

// ---------------------------------------------------------------- swords
add('wpn_sword_dunewind', 'Dunewind Scimitar', 'sword', 'curved one-handed sword', 'tv_scimitar', PR, held([
  grip1(-0.11, 0.07), ball([0, 0, -0.135], 0.036, { s: [1, 0.8, 1.25] }),
  box([0, 0, 0.085], [0.2, 0.065, 0.05]), sweep([[0.09, 0, 0.085], [0.13, 0, 0.065], [0.15, 0, 0.035]], [0.03, 0.022, 0.008], { mirror: 'x' }),
  blade([0.1, 0.76], [[0, 0.05], [0.4, 0.062], [0.75, 0.088], [0.92, 0.062], [1, 0.004]], 0.017, { curve: 0.13, single: true, rings: 16 })]),
  'a broad curved desert scimitar: a steel blade that widens toward the tip with a bright cutting edge and a darker back, a brass crossguard whose ends turn down, a sand-coloured cloth-wrapped grip with brass rings, a teardrop brass pommel with a small turquoise stone');
add('wpn_sword_crossroads', 'Crossroads Broadsword', 'sword', 'one-handed sword', 'fh_longsword', PR, held([
  grip1(-0.14, 0.07, 0.022), ball([0, 0, -0.17], 0.046, { s: [1, 0.55, 1] }),
  box([0, 0, 0.085], [0.3, 0.07, 0.055], { taper: [1.1, 1] }), ball([0.15, 0, 0.088], 0.03, { mirror: 'x' }),
  blade([0.1, 0.86], [[0, 0.07], [0.7, 0.062], [0.9, 0.045], [1, 0.004]], 0.019)]),
  'a knightly broadsword: a wide straight steel blade with a dark central fuller groove and bright edges, a straight iron crossguard with round knobbed ends, a dark blue leather grip, a big flat wheel-shaped iron pommel with a brass ring inlay');
add('wpn_sword_copperleaf', 'Copperleaf Falchion', 'sword', 'single-edged chopping sword', null, PR, held([
  grip1(-0.12, 0.07), ball([0, 0, -0.15], 0.04, { s: [1, 0.75, 1] }),
  box([0, 0, 0.085], [0.17, 0.07, 0.05]), ball([0.085, 0, 0.085], 0.028, { mirror: 'x' }),
  blade([0.1, 0.72], [[0, 0.05], [0.5, 0.07], [0.85, 0.095], [1, 0.035]], 0.018, { single: true, curve: 0.04, tip: 'flat', rings: 14 })]),
  'a heavy falchion with a single-edged blade that grows wider toward its clipped tip, warm copper-bronze steel etched with a vine of leaves along the back, a bright polished edge, a short bronze guard with round ends, a green leather grip, a round bronze pommel');

// ---------------------------------------------------------------- axes
add('wpn_axe_bearded', 'Bearded Woodaxe', 'axe', 'one-handed axe', 'fh_axe', PR, held([
  rod([-0.15, 0.6], 0.024, { bumps: [[-0.08, 0.003, 0.012], [0, 0.003, 0.012], [0.25, 0.004, 0.02]] }), ball([0, 0, -0.17], 0.032),
  box([0, 0, 0.49], [0.065, 0.078, 0.16]), box([0.045, 0, 0.49], [0.05, 0.07, 0.08]),
  plate([-0.25, -0.03], [[-0.25, 0.16], [-0.2, 0.19], [-0.13, 0.27], [-0.08, 0.38], [-0.03, 0.42]], [[-0.25, 0.62], [-0.13, 0.58], [-0.03, 0.55]], [[-0.24, 0.004], [-0.1, 0.012], [-0.03, 0.022]], { belly: 0.03, steps: 12 })]),
  'a woodsman\'s bearded axe: a dark iron head whose long lower "beard" sweeps down along the haft, a bright sharpened edge, a squared hammer poll at the back, an ash-wood haft with a red leather wrap at the grip and a knob at the end');
add('wpn_axe_twinbit', 'Twinbit Hand Axe', 'axe', 'one-handed double-bladed axe', null, PR, held([
  rod([-0.15, 0.6], 0.024, { bumps: [[-0.08, 0.003, 0.012], [0, 0.003, 0.012]] }), ball([0, 0, -0.17], 0.032),
  box([0, 0, 0.49], [0.07, 0.08, 0.12]),
  plate([-0.21, -0.03], [[-0.21, 0.35], [-0.1, 0.42], [-0.03, 0.44]], [[-0.21, 0.63], [-0.1, 0.56], [-0.03, 0.54]], [[-0.21, 0.004], [-0.1, 0.012], [-0.03, 0.022]], { belly: 0.035, mirror: 'x' }),
  blade([0.55, 0.66], [[0, 0.025], [1, 0.003]], 0.016)]),
  'a double-bitted hand axe: two matching crescent blades of blued steel either side of a brass-banded socket with a short spike on top, bright edges, a dark walnut haft wrapped in brown leather at the grip, an iron knob on the end');
add('wpn_axe_hookbeak', 'Hookbeak Axe', 'axe', 'one-handed axe with a back hook', null, PR, held([
  rod([-0.15, 0.6], 0.024, { bumps: [[-0.08, 0.003, 0.012], [0, 0.003, 0.012]] }), ball([0, 0, -0.17], 0.032),
  box([0, 0, 0.49], [0.065, 0.078, 0.13]),
  plate([-0.22, -0.03], [[-0.22, 0.34], [-0.12, 0.41], [-0.03, 0.44]], [[-0.22, 0.66], [-0.12, 0.6], [-0.03, 0.55]], [[-0.22, 0.004], [-0.1, 0.012], [-0.03, 0.022]], { belly: 0.05, steps: 12 }),
  sweep([[0.03, 0, 0.5], [0.12, 0, 0.53], [0.2, 0, 0.47], [0.23, 0, 0.4]], [0.032, 0.024, 0.014, 0.003], { flat: 0.55 })]),
  'a raider\'s axe: a wide crescent blade of dark steel with a bright edge, a curved hooked spike like a bird\'s beak on the back, a socket bound with copper wire, a dark wooden haft with a grey leather grip and an iron end cap');

// ---------------------------------------------------------------- maces
add('wpn_mace_sixfold', 'Sixfold Flanged Mace', 'mace', 'one-handed flanged mace', 'fh_mace', PR, held([
  rod([-0.14, 0.52], 0.022, { bumps: [[-0.07, 0.003, 0.01], [0, 0.003, 0.01], [0.42, 0.006, 0.02]] }), ball([0, 0, -0.16], 0.032),
  ball([0, 0, 0.53], 0.05, { s: [1, 1, 1.4] }), { k: 'spikes', zs: [0.53], count: 6, rad: 0.035, len: 0.07, flange: true, h: 0.17, r: 0.013 },
  ball([0, 0, 0.64], 0.03, { s: [1, 1, 1.3] })]),
  'a knight\'s flanged mace: six tall pointed steel flanges round a steel core, a small knob on top, a brass collar below the head, a steel haft with a dark red leather grip and a round steel pommel');
add('wpn_mace_crownhead', 'Crownhead Sceptre', 'mace', 'royal sceptre-mace', 'g5_crownsceptre', PR, held([
  rod([-0.12, 0.44], 0.021, { bumps: [[-0.06, 0.003, 0.01], [0.2, 0.005, 0.015], [0.4, 0.008, 0.015]] }), ball([0, 0, -0.14], 0.032),
  ring(0.47, 0.065, 0.06), { k: 'spikes', zs: [0.5], count: 7, rad: 0.055, len: 0.075, up: 1.4, r: 0.014 },
  gem([0, 0, 0.53], 0.045, [1, 1, 1.4]), ball([0, 0, 0.6], 0.022)]),
  'a royal sceptre used as a mace: a heavy gold crown of seven points round a large faceted ruby, a gold collar, a white-and-gold banded shaft, a round gold pommel');
add('wpn_mace_studball', 'Studded Ball Mace', 'mace', 'one-handed spiked mace', 'mace', PR, held([
  rod([-0.14, 0.46], 0.023, { bumps: [[-0.07, 0.003, 0.01], [0, 0.003, 0.01]] }), ball([0, 0, -0.16], 0.032),
  ring(0.44, 0.04, 0.04), ball([0, 0, 0.53], 0.075),
  { k: 'spikes', zs: [0.48, 0.53, 0.58], rads: [0.06, 0.075, 0.06], count: 6, len: 0.055, r: 0.016 }]),
  'a brutal spiked ball mace: a round black-iron head studded with short thick conical spikes, a riveted iron collar, a dark wooden haft with a brown leather grip and an iron end knob');

// ---------------------------------------------------------------- daggers
add('wpn_dagger_rondel', 'Rondel Dagger', 'dagger', 'dagger', 'fh_dagger', PR, held([
  rod([-0.075, 0.055], 0.019), ball([0, 0, 0.062], 0.044, { s: [1, 1, 0.28] }), ball([0, 0, -0.088], 0.044, { s: [1, 1, 0.32] }),
  blade([0.07, 0.37], [[0, 0.032], [0.7, 0.024], [1, 0.003]], 0.016)]),
  'a rondel dagger: a stout tapering steel blade with a bright edge, a round steel disc for a guard and another round disc for a pommel, a grip wrapped in red cord between them');
add('wpn_dagger_fang', 'Fang Knife', 'dagger', 'curved knife', null, PR, held([
  rod([-0.08, 0.05], 0.019, { bumps: [[-0.04, 0.003, 0.008], [0, 0.003, 0.008]] }), ball([0, 0, -0.1], 0.03, { s: [1, 0.8, 1.2] }),
  box([0, 0, 0.055], [0.09, 0.05, 0.03]),
  blade([0.06, 0.33], [[0, 0.036], [0.5, 0.044], [1, 0.004]], 0.012, { single: true, curve: -0.06, rings: 14 })]),
  'a hunter\'s curved fang knife: a single-edged blade that sweeps up like a tooth with a bright edge and a dark back, a short bone-white guard, a grip of carved antler with leather bindings, a bone pommel');
add('wpn_dagger_thornguard', 'Thornguard Dirk', 'dagger', 'dagger', null, PR, held([
  rod([-0.08, 0.05], 0.019), gem([0, 0, -0.1], 0.024, [1, 1, 1.4]),
  box([0, 0, 0.055], [0.13, 0.045, 0.035]), sweep([[0.06, 0, 0.055], [0.1, 0, 0.09], [0.09, 0, 0.125]], [0.016, 0.012, 0.003], { mirror: 'x' }),
  blade([0.07, 0.39], [[0, 0.033], [0.3, 0.029], [1, 0.003]], 0.017)]),
  'a duelist\'s dirk: a strong tapering steel blade, a dark iron guard whose two quillons curl up toward the blade like thorns, a black leather grip bound with silver wire, a faceted emerald pommel stone');

// ---------------------------------------------------------------- spears (pole grip)
add('wpn_spear_partisan', 'Winged Partisan', 'spear', 'spear', 'g5_partisan', PO, held([
  rod([-0.84, 1.0], 0.024, { bumps: [[-0.82, 0.008, 0.015], [-0.1, 0.004, 0.05], [0.2, 0.004, 0.05]] }),
  ring(0.97, 0.048, 0.08), blade([1.0, 1.46], [[0, 0.07], [0.3, 0.085], [1, 0.004]], 0.02),
  plate([0.02, 0.21], [[0.02, 0.95], [0.21, 0.9]], [[0.02, 1.07], [0.21, 1.0]], [[0.02, 0.014], [0.21, 0.004]], { mirror: 'x', steps: 6 }),
  blade([-0.98, -0.85], [[0, 0.004], [1, 0.022]], 0.014)]),
  'a guard\'s winged partisan: a broad leaf-shaped steel spearhead with two short pointed wings at its base, a brass socket, a long ash shaft with leather grip bands, a steel butt spike', { hold: 'pole' });
add('wpn_spear_harpoon', 'Barbed Harpoon', 'spear', 'harpoon spear', 'g5_harpoon', PO, held([
  rod([-0.7, 0.95], 0.024, { bumps: [[-0.68, 0.008, 0.015]] }), ring(0.25, 0.03, 0.09), ring(0.93, 0.036, 0.05),
  blade([0.95, 1.28], [[0, 0.055], [1, 0.003]], 0.02),
  sweep([[0.025, 0, 1.06], [0.085, 0, 0.99], [0.11, 0, 0.91]], [0.022, 0.015, 0.002], { flat: 0.5, mirror: 'x' })]),
  'a fisher\'s barbed harpoon: a dark iron point with two hooked barbs, an iron collar, a weathered grey driftwood shaft with a coil of tarred rope tied round the middle and a rope loop at the end', { hold: 'pole' });
add('wpn_spear_ashleaf', 'Ashwood Leaf Spear', 'spear', 'spear', 'fh_spear', PO, held([
  rod([-0.84, 1.0], 0.023, { bumps: [[-0.82, 0.008, 0.015]] }), ring(0.97, 0.04, 0.07),
  blade([1.0, 1.46], [[0, 0.04], [0.4, 0.09], [0.8, 0.055], [1, 0.003]], 0.022),
  sweep([[0, -0.03, 0.97], [0.01, -0.05, 0.9], [0.015, -0.06, 0.82]], [0.03, 0.035, 0.012], { mirror: 'x' })]),
  'a hunting spear: a big leaf-shaped steel head with a raised middle rib, a bronze socket with a bushy red horsehair tassel hanging below it, a pale ash shaft with dark leather bands', { hold: 'pole' });

// ---------------------------------------------------------------- staffs (pole grip)
const staffRod = (top = 0.86) => rod([-0.86, top], [0.027, 0.03], { wob: 0.005, bumps: [[-0.84, 0.008, 0.015], [-0.1, 0.004, 0.04], [0.1, 0.004, 0.04], [top - 0.02, 0.012, 0.02]] });
add('wpn_staff_halo', 'Halo Staff', 'staff', 'mage staff', 'g5_staff_halo', PO, held([
  staffRod(0.88), arc([0, 0, 1.1], 0.21, [-90, 270], [0.032, 0.032], { steps: 32 }), gem([0, 0, 1.1], 0.075, [1, 1, 1.3]),
  sweep([[0, 0, 0.88], [0.08, 0, 0.93], [0.15, 0, 1.0]], [0.03, 0.024, 0.016], { mirror: 'x' }),
  // F3 (owner 2026-12-03): the Chibi 2.6 ring's studs back — gold bumps at the top and both sides (N / E / W), white
  // crystals pointing out on the four diagonals (the lower two where the arms meet the ring, as on the original)
  ...[0, 90, -90].map(a => ball([0.245 * Math.sin(a * Math.PI / 180), 0, 1.1 + 0.245 * Math.cos(a * Math.PI / 180)], 0.034, { s: [1, 0.8, 1] })),
  ...[45, -45, 135, -135].map(a => gem([0, 0, 0], 0.03, [0.75, 0.6, 1.55], { tilt: a, at: [0.258 * Math.sin(a * Math.PI / 180), 0, 1.1 + 0.258 * Math.cos(a * Math.PI / 180)] }))]),
  'a mage\'s halo staff: a polished dark wood staff whose top holds a big golden ring standing upright like a halo, with a big glowing bright white crystal floating in its middle, two golden arms holding the ring, three small round polished gold studs on the outside of the ring (at the top and at both sides), four small pointed crystals sticking out of the ring on its diagonals, painted BRIGHT clear white like polished ice or quartz: pure white with pale icy-blue highlights and crisp white glints, clearly lighter than anything else on the staff (not grey, not milky, not dull), white cloth wrapped at the grip', { hold: 'pole' });
add('wpn_staff_horncall', 'Horncall Staff', 'staff', 'mage staff', 'g5_staff_horn', PO, held([
  staffRod(0.86), sweep([[0, 0, 0.84], [0.03, 0, 0.98], [0.1, 0, 1.11], [0.21, 0, 1.18], [0.31, 0, 1.19]], [0.035, 0.055, 0.08, 0.12, 0.15], { n: 10 }),
  ring(0.8, 0.04, 0.05), ring(0.6, 0.035, 0.04)]),
  'a druid\'s horn staff: a gnarled brown wooden staff topped by a great curling ivory horn whose wide mouth opens forward, gold bands on the horn, glowing pale-green light inside the mouth, green cord wrapped below', { hold: 'pole' });
add('wpn_staff_vinecrook', 'Vinecrook Staff', 'staff', 'shepherd\'s crook staff', 'staff_crook', PO, held([
  rod([-0.86, 0.98], [0.027, 0.03], { wob: 0.006, bumps: [[-0.84, 0.008, 0.015]] }),
  arc([0.14, 0, 0.98], 0.14, [180, -40], [0.036, 0.026], { steps: 16 }),
  sweep([[0.02, 0.02, 0.2], [-0.03, 0.01, 0.4], [0.03, -0.02, 0.6], [-0.03, 0.01, 0.8], [0.02, 0.02, 0.98]], [0.009, 0.009, 0.009, 0.009, 0.006]),
  ball([0.03, -0.035, 0.5], 0.042, { s: [1.6, 0.5, 1] }), ball([-0.035, 0.03, 0.72], 0.042, { s: [1.6, 0.5, 1] }), ball([0.04, -0.03, 0.9], 0.042, { s: [1.6, 0.5, 1] }),
  gem([0.24, 0, 0.87], 0.05, [1, 1, 1.4])]),
  'a nature mage\'s crook staff: pale twisted wood curling over at the top into a shepherd\'s hook, a green vine with bright leaves winding up the shaft, a glowing green crystal hanging inside the curl', { hold: 'pole' });
add('wpn_staff_spire', 'Spire Staff', 'staff', 'mage staff', 'g5_staff_spire', PO, held([
  staffRod(0.86), gem([0, 0, 1.1], 0.085, [1, 1, 2.9]),
  ...[0, 90, 180, 270].map(rt => sweep([[0.035, 0, 0.85], [0.12, 0, 0.96], [0.1, 0, 1.1], [0.05, 0, 1.2]], [0.024, 0.02, 0.014, 0.004], { rot: rt + 45 }))]),
  'an arcane spire staff: a dark blue-black wooden staff with silver bands, topped by a tall pointed glowing violet crystal held by four curved silver claws', { hold: 'pole' });

// ---------------------------------------------------------------- wands
const wandRod = () => rod([-0.075, 0.29], [0.02, 0.013], { bumps: [[-0.06, 0.004, 0.01], [0.04, 0.003, 0.012]] });
add('wpn_wand_bellmouth', 'Bellmouth Wand', 'wand', 'magic wand', 'g5_wand_bell', PR, held([
  wandRod(), ball([0, 0, -0.085], 0.022), sweep([[0, 0, 0.27], [0, 0, 0.32], [0, 0, 0.37], [0, 0, 0.4]], [0.016, 0.03, 0.05, 0.058], { n: 10 }), ring(0.4, 0.06, 0.016)]),
  'a magic wand of dark red wood ending in a flared golden bell mouth like a small trumpet, glowing orange light inside the bell, gold bands at the grip');
add('wpn_wand_hoop', 'Hoop Wand', 'wand', 'magic wand', 'g5_wand_hoop', PR, held([
  wandRod(), ball([0, 0, -0.085], 0.022), arc([0, 0, 0.37], 0.07, [-90, 270], [0.012, 0.012], { steps: 20 }), gem([0, 0, 0.37], 0.026, [1, 1, 1.3])]),
  'a magic wand of pale birch wood topped by a silver hoop with a small glowing sky-blue gem floating in its middle, silver bands at the grip');
add('wpn_wand_forked', 'Forked Wand', 'wand', 'magic wand', 'g5_wand_fork', PR, held([
  wandRod(), ball([0, 0, -0.085], 0.022), sweep([[0, 0, 0.27], [0.04, 0, 0.35], [0.055, 0, 0.44]], [0.014, 0.01, 0.005], { mirror: 'x' }),
  ball([0.055, 0, 0.45], 0.017, { mirror: 'x' })]),
  'a storm wand of dark grey wood splitting at the top into two forked tines, each tipped with a small glowing pale-yellow bead crackling with light, copper wire wound round the grip');
add('wpn_wand_warding', 'Warding Wand', 'wand', 'magic wand', 'g5_wand_ward', PR, held([
  wandRod(), ball([0, 0, -0.085], 0.022),
  plate([-0.055, 0.055], [[-0.055, 0.34], [0, 0.305], [0.055, 0.34]], [[-0.055, 0.43], [0, 0.44], [0.055, 0.43]], [[-0.055, 0.012], [0.055, 0.012]], { steps: 8 }),
  gem([0, -0.014, 0.385], 0.018, [1, 0.6, 1.2])]),
  'a warding wand of white wood topped by a small silver shield-shaped plate with a glowing blue gem in its middle and an engraved border, silver bands at the grip');

// ---------------------------------------------------------------- bows (left hand, turned so the string faces the archer)
add('wpn_bow_yew', 'Yew Longbow', 'bow', 'decorative archery longbow for target shooting', 'bow', PL, held([
  rod([-0.09, 0.09], 0.025, { sq: [1.1, 1] }),
  sweep([[0, 0, 0.08], [0.03, 0, 0.3], [0.08, 0, 0.55], [0.12, 0, 0.74]], [0.027, 0.023, 0.017, 0.01], { flat: 1.5, mirror: 'z' }),
  ball([0.12, 0, 0.75], 0.017, { mirror: 'z' }), sweep([[0.12, 0, 0.74], [0.12, 0, 0], [0.12, 0, -0.74]], [0.003, 0.003, 0.003], { n: 4 })]),
  'a tall archery longbow of golden-brown yew with darker heartwood on the inside of the limbs, a green leather grip wrap, small pale horn tips, a thin pale string', { turn: 180 });
add('wpn_bow_ivyflat', 'Ivywood Flatbow', 'bow', 'decorative archery flatbow for target shooting', null, PL, held([
  rod([-0.09, 0.09], 0.026, { sq: [1.2, 1] }),
  sweep([[0, 0, 0.08], [0.025, 0, 0.25], [0.06, 0, 0.45], [0.1, 0, 0.6], [0.085, 0, 0.66]], [0.028, 0.03, 0.026, 0.016, 0.008], { flat: 2.4, mirror: 'z' }),
  sweep([[0.09, 0, 0.62], [0.09, 0, 0], [0.09, 0, -0.62]], [0.003, 0.003, 0.003], { n: 4 }),
  ball([0.02, -0.03, 0.2], 0.025, { s: [1.5, 0.5, 1], mirror: 'z' })]),
  'a woodland flatbow with wide flat limbs of pale green-grey wood carved with a winding ivy pattern, little painted leaves near the grip, a brown leather grip, tips that flick back, a thin pale string', { turn: 180 });
add('wpn_bow_sunbow', 'Gilded Sunbow', 'bow', 'decorative parade ornament shaped like a curved bow, for a festival display', null, PL, held([
  rod([-0.09, 0.09], 0.025, { sq: [1.1, 1] }), ball([-0.03, 0, 0], 0.055, { s: [0.45, 1, 1] }),
  sweep([[0, 0, 0.08], [0.035, 0, 0.28], [0.085, 0, 0.47], [0.11, 0, 0.6], [0.075, 0, 0.66]], [0.026, 0.022, 0.017, 0.012, 0.006], { flat: 1.5, mirror: 'z' }),
  sweep([[0.1, 0, 0.6], [0.1, 0, 0], [0.1, 0, -0.6]], [0.003, 0.003, 0.003], { n: 4 })]),
  'a festival parade ornament shaped like an elegant curved bow (no arrows): white-lacquered wood with gold inlay, curling gold tips, a round golden sun disc set on the middle handle, a white leather handle wrap, a thin gold cord joining the two tips', { turn: 180 });

// ---------------------------------------------------------------- crossbows
// G10 (owner 2026-12-03: "way too thick and boxy, like Roblox items"): rebuilt as traditional crossbows — a slim wooden
// tiller (stock) the fist closes round at the origin with a deeper butt behind it, a thin curved prod (bow arms) with a
// string drawn back to a round nut, a long trigger lever (tickler) under the stock, a bridle binding the prod on, a
// bolt in the groove on top (-Y), a foot stirrup at the nose of the bigger ones. xbowParts(o) is shared.
const xbowParts = o => {
  let { t0, t1, w = 0.038, h = 0.048, bz, bw = 0.046, bh = 0.075, bl = 0.17, span, pz, pr, nut, bolt = true, stirrup = false, bands = [] } = o;
  w *= 1.15; h *= 1.15; bw *= 1.15; bh *= 1.15; pr *= 1.3;   // the first clay read as sticks at game zoom: a little chunkier (still slim)
  const p = [
    box([0, 0, (t0 + t1) / 2], [w, h, t1 - t0], { cuts: 3 }),                                   // the tiller
    box([0, 0.016, bz], [bw, bh, bl], { cuts: 2, taper: [0.85, 0.7] }),                         // the butt, deeper than the tiller
    sweep([[-span, 0, pz - 0.035], [-span * 0.62, 0, pz - 0.006], [0, 0, pz], [span * 0.62, 0, pz - 0.006], [span, 0, pz - 0.035]],
      [pr * 0.45, pr * 0.75, pr, pr * 0.75, pr * 0.45], { flat: 1.5 }),                        // the prod: thin, curved back at the tips
    sweep([[-span, 0, pz - 0.035], [0, -0.004, nut], [span, 0, pz - 0.035]], [0.0025, 0.0025, 0.0025], { n: 4 }),   // the string, drawn to the nut
    box([0, 0, pz], [w * 1.35, h * 1.15, 0.045]),                                               // the bridle binding the prod on
    ball([0, -h / 2 - 0.004, nut], 0.012),                                                      // the nut that holds the string
    sweep([[0, h / 2, nut - 0.02], [0, h / 2 + 0.022, nut - 0.08], [0, h / 2 + 0.035, Math.max(t0 + 0.08, nut - 0.15)]], [0.006, 0.006, 0.005]),  // the trigger lever
    ...bands.map(z => ring(z, Math.max(w, h) * 0.62, 0.014)),
  ];
  if (bolt) p.push(rod([nut, pz + 0.07], 0.0055, { n: 6, at: [0, -h / 2 - 0.006, 0] }),
    blade([pz + 0.065, pz + 0.115], [[0, 0.013], [1, 0.002]], 0.007, { at: [0, -h / 2 - 0.006, 0] }),
    sweep([[0.004, -h / 2 - 0.006, nut + 0.01], [0.016, -h / 2 - 0.012, nut + 0.05]], [0.007, 0.002], { flat: 0.4, mirror: 'x' }));
  if (stirrup) p.push(arc([0, 0, t1 + 0.005], 0.055, [0, 180], [0.0075, 0.0075], { steps: 10 }));
  return p;
};
add('wpn_xbow_stirrup', 'Stirrup Arbalest', 'crossbow', 'large decorative crossbow-shaped ornament for a castle hall display', 'g5_arbalest', PR, held(xbowParts({
  t0: -0.1, t1: 0.52, w: 0.042, h: 0.054, bz: -0.11, bw: 0.05, bh: 0.08, bl: 0.1, span: 0.36, pz: 0.5, pr: 0.019, nut: 0.25, stirrup: true, bands: [0.12, 0.38] })),
  'a large decorative crossbow-shaped ornament (a display piece): a slim dark oak stock with a deeper shoulder butt, iron bands and rivets, a thick curved steel bow-arm across the front bound on with cord, a round iron stirrup loop at the nose, a thin pale cord drawn back to a round brass catch, a long iron lever under the stock, a short wooden dowel with a dull grey tip lying in the groove');
add('wpn_xbow_wrenwing', 'Wrenwing Hand Crossbow', 'crossbow', 'small hand crossbow', 'crossbow', PR, held(xbowParts({
  t0: -0.03, t1: 0.3, w: 0.032, h: 0.04, bz: -0.07, bw: 0.036, bh: 0.056, bl: 0.09, span: 0.2, pz: 0.29, pr: 0.012, nut: 0.15 })),
  'a small one-handed crossbow: a slender red-brown wooden stock with a short curved grip behind, a short curved steel prod with brown leather wing-shaped guards near its middle, brass fittings, a pale string drawn to a brass nut, a short bolt');
add('wpn_xbow_repeater', 'Boxfed Repeater', 'crossbow', 'repeating crossbow', null, PR, held([
  ...xbowParts({ t0: -0.08, t1: 0.46, w: 0.04, h: 0.05, bz: -0.1, bw: 0.046, bh: 0.075, bl: 0.1, span: 0.3, pz: 0.44, pr: 0.015, nut: 0.3, bolt: false, bands: [0.4] }),
  box([0, -0.065, 0.27], [0.04, 0.075, 0.2], { cuts: 2 }),                                      // the bolt box on top
  sweep([[0.028, 0, 0.12], [0.05, -0.07, 0.2], [0.035, -0.13, 0.29]], [0.008, 0.008, 0.007])]),  // the cocking lever
  'a repeating crossbow: a slim dark walnut stock, a narrow wooden bolt box on top holding a stack of bolts, a brass cocking lever along the side, a thin curved steel prod, brass rivets and a pale string');

// ---------------------------------------------------------------- two-handed swords
add('wpn_gsword_rippled', 'Rippled Greatblade', 'sword2h', 'two-handed greatsword', 'g5_flamberge', PO, held([
  rod([-0.27, 0.08], 0.024, { bumps: [[-0.2, 0.003, 0.01], [-0.12, 0.003, 0.01], [-0.04, 0.003, 0.01]] }), ball([0, 0, -0.3], 0.048, { s: [1, 0.8, 1.2] }),
  box([0, 0, 0.1], [0.38, 0.075, 0.06]), arc([0.2, 0, 0.1], 0.03, [-90, 270], [0.01, 0.01], { steps: 10, mirror: 'x' }),
  rod([0.12, 0.27], [0.03, 0.03], { sq: [1.6, 0.6] }), sweep([[0.05, 0, 0.29], [0.1, 0, 0.27]], [0.02, 0.003], { mirror: 'x' }),
  blade([0.27, 1.22], [[0, 0.065], [0.85, 0.07], [1, 0.004]], 0.02, { wave: [0.013, 8], rings: 26 })]),
  'a great two-handed sword with a long rippling wavy blade of bright steel with a darker centre, a leather-wrapped base above the guard with two small side spikes, a long straight steel crossguard with a ring at each end, a long black grip, a teardrop pommel', { hold: 'pole' });
add('wpn_gsword_ridgeback', 'Ridgeback Greatsword', 'sword2h', 'two-handed greatsword', 'fh_greatsword', PO, held([
  rod([-0.27, 0.08], 0.025, { bumps: [[-0.2, 0.003, 0.01], [-0.12, 0.003, 0.01], [-0.04, 0.003, 0.01]] }), ball([0, 0, -0.31], 0.055, { s: [1, 0.7, 1] }),
  box([0, 0, 0.1], [0.44, 0.085, 0.075], { taper: [1.15, 1] }), ball([0.22, 0, 0.105], 0.035, { mirror: 'x' }),
  blade([0.13, 1.2], [[0, 0.1], [0.8, 0.085], [0.95, 0.04], [1, 0.004]], 0.023, { rings: 16 })]),
  'a massive two-handed greatsword: a very broad straight steel blade with a raised ridge down its middle and bright edges, a heavy black-iron crossguard with round ends, a long grip in red leather, a big round black-iron pommel', { hold: 'pole' });
add('wpn_gsword_highland', 'Highland Claymore', 'sword2h', 'two-handed claymore', null, PO, held([
  rod([-0.28, 0.08], 0.024, { bumps: [[-0.2, 0.003, 0.01], [-0.12, 0.003, 0.01], [-0.04, 0.003, 0.01]] }), ball([0, 0, -0.31], 0.045),
  box([0, 0, 0.1], [0.12, 0.08, 0.07]),
  sweep([[0.04, 0, 0.1], [0.15, 0, 0.15], [0.24, 0, 0.24]], [0.03, 0.025, 0.018], { mirror: 'x' }),
  ball([0.25, 0, 0.255], 0.035, { s: [1, 0.6, 1], mirror: 'x' }),
  blade([0.13, 1.25], [[0, 0.066], [0.85, 0.056], [1, 0.004]], 0.02, { rings: 14 })]),
  'a highland claymore: a long straight steel blade, a guard whose two long arms slope up toward the blade and end in four-leaf clover knobs, a grip of brown leather, a round iron pommel; tartan-green cloth tied at the guard', { hold: 'pole' });

// ---------------------------------------------------------------- two-handed axes
add('wpn_gaxe_headsman', "Headsman's Longaxe", 'axe2h', 'two-handed great axe', 'g5_headsman', PO, held([
  rod([-0.6, 0.98], 0.03, { bumps: [[-0.55, 0.005, 0.02], [-0.2, 0.004, 0.02], [0.4, 0.005, 0.02]] }), ball([0, 0, -0.63], 0.045),
  box([0, 0, 0.75], [0.1, 0.11, 0.26]),
  plate([-0.46, -0.04], [[-0.46, 0.44], [-0.3, 0.52], [-0.12, 0.62], [-0.04, 0.65]], [[-0.46, 1.02], [-0.3, 0.98], [-0.12, 0.9], [-0.04, 0.86]], [[-0.46, 0.005], [-0.2, 0.016], [-0.04, 0.026]], { belly: 0.04, steps: 14 }),
  blade([0.88, 1.06], [[0, 0.035], [1, 0.004]], 0.018)]),
  'an executioner\'s long axe: one huge wide blade of dark grey steel with a bright edge and a rounded bottom corner, riveted to a black-iron socket, a long dark wooden haft bound with iron strips and a black leather grip', { hold: 'pole' });
add('wpn_gaxe_twinmoon', 'Twinmoon Greataxe', 'axe2h', 'two-handed double-bladed great axe', 'fh_greataxe', PO, held([
  rod([-0.55, 0.98], 0.03, { bumps: [[-0.5, 0.005, 0.02], [0.3, 0.005, 0.02]] }), ball([0, 0, -0.58], 0.045),
  box([0, 0, 0.74], [0.1, 0.11, 0.22]),
  plate([-0.4, -0.04], [[-0.4, 0.5], [-0.25, 0.58], [-0.04, 0.66]], [[-0.4, 0.98], [-0.25, 0.92], [-0.04, 0.82]], [[-0.4, 0.005], [-0.2, 0.015], [-0.04, 0.026]], { belly: 0.08, steps: 14, mirror: 'x' }),
  blade([0.85, 1.05], [[0, 0.035], [1, 0.004]], 0.018)]),
  'a double-bladed great axe: two big crescent-moon blades of steel either side of the haft, bright curved edges, brass rivets and a brass-capped socket with a spike on top, a long oak haft with a blue leather grip', { hold: 'pole' });
add('wpn_gaxe_bardiche', "Reaper's Bardiche", 'axe2h', 'two-handed long-bladed pole axe', 'g5_bardiche', PO, held([
  rod([-0.84, 1.08], 0.026, { bumps: [[-0.82, 0.008, 0.015], [-0.1, 0.004, 0.05], [0.2, 0.004, 0.05]] }),
  ring(0.62, 0.038, 0.05), ring(1.02, 0.038, 0.05),
  plate([-0.3, -0.03], [[-0.3, 0.42], [-0.16, 0.52], [-0.03, 0.6]], [[-0.3, 1.36], [-0.14, 1.22], [-0.03, 1.05]], [[-0.22, 0.004], [-0.1, 0.012], [-0.03, 0.02]], { belly: 0.04, steps: 14 })]),
  'a long-bladed pole axe: a tall narrow crescent blade of dark steel as long as a forearm, fixed to the upper shaft at two iron collars, its top coming to a point above the shaft, a long black-stained wooden shaft with leather grip bands', { hold: 'pole' });

// ---------------------------------------------------------------- two-handed hammers
add('wpn_ghammer_quarry', 'Quarrybound Sledge', 'hammer2h', 'two-handed stone hammer', 'g5_stonemaul', PO, held([
  rod([-0.55, 0.92], 0.03, { bumps: [[-0.5, 0.005, 0.02], [0.3, 0.005, 0.02]] }), ball([0, 0, -0.58], 0.045),
  box([0, 0, 0.98], [0.38, 0.2, 0.2], { cuts: 2 }), box([0.13, 0, 0.98], [0.035, 0.215, 0.215]), box([-0.13, 0, 0.98], [0.035, 0.215, 0.215])]),
  'a quarryman\'s great sledge: a big block of rough grey granite for a head, bound with two black-iron bands, a thick oak haft with rope wrapping at the grip and an iron end cap', { hold: 'pole' });
add('wpn_ghammer_ironbound', 'Ironbound Maul', 'hammer2h', 'two-handed war maul', 'fh_maul', PO, held([
  rod([-0.55, 0.9], 0.029, { bumps: [[-0.5, 0.005, 0.02], [0.3, 0.005, 0.02], [0.8, 0.008, 0.03]] }), ball([0, 0, -0.58], 0.045),
  rod([-0.19, 0.19], 0.1, { n: 8, tilt: 90, at: [0, 0, 0.95] }), ring(0.0, 0.11, 0.04, { tilt: 90, at: [0.17, 0, 0.95] }), ring(0.0, 0.11, 0.04, { tilt: 90, at: [-0.17, 0, 0.95] })]),
  'a heavy war maul: a big eight-sided steel drum head with bright riveted bands round both striking faces, a black-iron haft with a brown leather grip and a spiked end cap', { hold: 'pole' });
add('wpn_ghammer_crowbeak', 'Crowbeak War Pick', 'hammer2h', 'two-handed war hammer with a pick', 'tv_warpick', PO, held([
  rod([-0.55, 0.98], 0.028, { bumps: [[-0.5, 0.005, 0.02], [0.3, 0.005, 0.02]] }), ball([0, 0, -0.58], 0.045),
  box([0, 0, 0.95], [0.1, 0.11, 0.15]), box([0.1, 0, 0.95], [0.14, 0.12, 0.12]),
  sweep([[-0.04, 0, 0.95], [-0.18, 0, 0.94], [-0.3, 0, 0.88], [-0.37, 0, 0.8]], [0.045, 0.034, 0.02, 0.003], { flat: 0.75 }),
  blade([1.02, 1.12], [[0, 0.03], [1, 0.004]], 0.018)]),
  'a war pick: a square steel hammer face on one side and a long curved black-steel spike like a crow\'s beak on the other, a short spike on top, a long dark haft with iron bands and a red leather grip', { hold: 'pole' });

// ---------------------------------------------------------------- shields (strapped to the left forearm)
const SH = { anchor: 'forearm_l' };
add('wpn_shield_targe', 'Studded Targe', 'shield', 'round shield', 'g5_targe', SH, { shape: 'shield', outline: 'round', R: 0.27, parts: ['boss', 'studs'] },
  'a round leather-covered wooden targe: tan-brown leather face studded with two rings of round brass studs, a dark leather rim with stitching, a round steel boss in the middle');
add('wpn_shield_scutcheon', 'Notched Scutcheon', 'shield', 'heater shield with a lance notch', 'g5_scutcheon', SH, { shape: 'shield', outline: 'notched', parts: [] },
  'a knight\'s heater shield with a small notch cut in its upper corner for a lance: a deep green painted face, a steel rim with rivets, a single golden diagonal stripe across the face, scuffs and dents');
add('wpn_shield_pavise', 'Ridged Pavise', 'shield', 'tall tower shield', 'g5_pavise', SH, { shape: 'shield', outline: 'tower', W: 0.25, Z0: -0.6, Z1: 0.48, parts: ['ridge'] },
  'a tall pavise shield: a long slightly curved wooden board painted dark blue-grey with a raised wooden ridge down its middle, a thick steel rim with rivets, a white painted chevron across the face');

// ---------------------------------------------------------------- orbs (left hand)
add('wpn_orb_armillary', 'Armillary Orb', 'orb', 'magic orb focus', 'g5_armillary', PL, held([
  rod([-0.05, 0.06], [0.026, 0.036], { bumps: [[0, 0.006, 0.012]] }), ball([0, 0, 0.17], 0.06, { sub: 2 }),
  arc([0, 0, 0.17], 0.1, [-90, 270], [0.009, 0.009], { steps: 22 }), arc([0, 0, 0.17], 0.1, [-90, 270], [0.009, 0.009], { steps: 22, rot: 60 }),
  arc([0, 0, 0.17], 0.1, [-90, 270], [0.009, 0.009], { steps: 22, rot: 120 })]),
  'an armillary orb: a glowing deep-blue glass sphere with tiny stars inside, circled by three crossing golden rings engraved with marks, on a short brass handle with a blue gem collar');
add('wpn_orb_starglass', 'Caged Starglass', 'orb', 'magic orb focus', 'g5_starglass', PL, held([
  rod([-0.05, 0.06], [0.026, 0.036], { bumps: [[0, 0.006, 0.012]] }), ball([0, 0, 0.17], 0.078, { sub: 2 }),
  ...[0, 60, 120].map(rt => arc([0, 0, 0.17], 0.09, [-80, 260], [0.008, 0.008], { steps: 20, rot: rt })), ball([0, 0, 0.275], 0.02)]),
  'a caged starglass: a big pale crystal ball glowing sky-blue with white sparkles, held inside a cage of thin dark-silver bars that meet in a small knob on top, on a short silver handle');
add('wpn_orb_tidepearl', 'Tidepearl Orb', 'orb', 'magic orb focus', null, PL, held([
  rod([-0.05, 0.05], [0.026, 0.034], { bumps: [[0, 0.006, 0.012]] }), ball([0, 0, 0.16], 0.07, { sub: 2 }),
  ...[0, 72, 144, 216, 288].map(rt => sweep([[0.03, 0, 0.05], [0.07, 0, 0.09], [0.095, 0, 0.15], [0.085, 0, 0.2]], [0.016, 0.022, 0.016, 0.004], { flat: 0.45, rot: rt }))]),
  'a tidepearl orb: a large shimmering white-and-pink pearl cradled in five curved coral-pink seashell ribs, on a short handle of polished driftwood with a sea-green wrap');

// ---------------------------------------------------------------- tomes (left hand)
add('wpn_tome_codex', 'Open Codex', 'tome', 'open spellbook', 'g5_codex', PL, held([
  { k: 'book', c: [0, 0, 0], s: [0.15, 0.03, 0.24], rot: -22, at: [0.07, -0.02, 0.15], mirror: 'x' }]),
  'an open spellbook held up to read: deep purple leather covers with gold corners, two fanned cream pages covered in glowing blue runes and diagrams, a ribbon bookmark hanging down');
add('wpn_tome_folio', 'Sealed Folio', 'tome', 'sealed book', 'g5_folio', PL, held([
  { k: 'book', c: [0, 0, 0.14], s: [0.22, 0.08, 0.3] }, box([0.02, 0, 0.14], [0.24, 0.095, 0.035]), ball([0.02, -0.05, 0.14], 0.026, { s: [1, 0.45, 1] })]),
  'a sealed folio: a thick book in deep blue leather bound shut by a brown leather strap with a big red wax seal on the front, silver corner caps, cream page edges');
add('wpn_tome_chained', 'Chained Grimoire', 'tome', 'chained spellbook', 'book', PL, held([
  { k: 'book', c: [0, 0, 0.15], s: [0.21, 0.1, 0.28] },
  ...[[0.1, 0.27], [-0.1, 0.27], [0.1, 0.03], [-0.1, 0.03]].map(([x, z]) => box([x, 0, z], [0.04, 0.11, 0.04])),
  ...[0, 1, 2, 3].map(i => arc([0.11 + i * 0.0, 0, 0.0], 0.018, [-90, 270], [0.006, 0.006], { steps: 8, roll: i % 2 ? 90 : 0, at: [0, 0, 0.12 - i * 0.03] })),
  gem([0, -0.055, 0.15], 0.03, [1, 0.5, 1.2])]),
  'a dark grimoire: a thick black leather book with iron corner plates, an iron chain hanging from its spine, a glowing green gem set in the middle of the front cover inside a ring of carved symbols');

// ---------------------------------------------------------------- quivers (on the back)
const QB = { anchor: 'upper_back' };
const arrows = (tilt, at, n = 5) => Array.from({ length: n }, (_, i) => {
  const x = (i - (n - 1) / 2) * 0.022;
  return [rod([0.18, 0.3], 0.006, { n: 5, at: [0, 0, 0], tilt, roll: 0 }), box([0, 0, 0.29], [0.004, 0.05, 0.09], { tilt })].map(p => ({ ...p, at: [at[0] + x * Math.cos(tilt * Math.PI / 180), at[1] + (i % 2 ? 0.012 : -0.01), at[2] - x * Math.sin(tilt * Math.PI / 180)] }));
}).flat();
add('wpn_quiver_fletcher', "Fletcher's Quiver", 'quiver', 'arrow quiver worn on the back', 'quiver', QB, held([
  rod([-0.3, 0.18], [0.045, 0.055], { n: 10, tilt: -28, at: [0.02, 0.1, -0.27] }), ring(0.16, 0.062, 0.04, { tilt: -28, at: [0.02, 0.1, -0.27] }),
  ring(-0.28, 0.05, 0.035, { tilt: -28, at: [0.02, 0.1, -0.27] }), ...arrows(-28, [0.02, 0.1, -0.27])]),
  'a leather arrow quiver: a brown tooled-leather tube with darker leather bands at the top and bottom, full of arrows with white and red feather fletchings sticking out of the top', {});
add('wpn_quiver_hunt', "Huntsman's Quiver", 'quiver', 'arrow quiver worn on the back', 'g5_hipquiver', QB, held([
  rod([-0.28, 0.17], [0.05, 0.062], { n: 10, sq: [1.15, 0.85], tilt: -28, at: [0.02, 0.11, -0.27] }), ring(0.15, 0.075, 0.07, { tilt: -28, at: [0.02, 0.11, -0.27] }),
  box([0, 0.06, -0.05], [0.07, 0.02, 0.14], { tilt: -28, at: [0.02, 0.11, -0.27] }), ...arrows(-28, [0.02, 0.11, -0.27], 6)]),
  'a huntsman\'s quiver: a wide dark-green leather quiver with a thick grey fur trim round the top, a buckled pocket on the side, brass buckles, arrows with brown and grey feather fletchings sticking out', {});
add('wpn_quiver_wicker', 'Wicker Quiver', 'quiver', 'woven arrow quiver worn on the back', null, QB, held([
  rod([-0.3, 0.17], [0.035, 0.06], { n: 10, tilt: -28, at: [0.02, 0.1, -0.27], bumps: [[-0.2, 0.004, 0.02], [0, 0.004, 0.02], [0.12, 0.004, 0.02]] }),
  ring(0.16, 0.066, 0.03, { tilt: -28, at: [0.02, 0.1, -0.27] }), ...arrows(-28, [0.02, 0.1, -0.27], 5)]),
  'a woven wicker quiver: a tapering basket of pale golden woven reeds with three red cord bands, full of arrows with green and white feather fletchings sticking out of the top', {});

// ---------------------------------------------------------------- lanterns (left hand)
add('wpn_lantern_storm', 'Hooded Storm Lantern', 'lantern', 'hand lantern', 'g5_hexlantern', PL, held([
  rod([-0.07, 0.08], 0.02), box([0, 0, 0.1], [0.11, 0.11, 0.03]), rod([0.115, 0.25], 0.05, { n: 6 }),
  ...[0, 60, 120, 180, 240, 300].map(a => rod([0.115, 0.25], 0.008, { n: 4, at: [0.052 * Math.cos(a * Math.PI / 180), 0.052 * Math.sin(a * Math.PI / 180), 0] })),
  rod([0.25, 0.34], [0.075, 0.012], { n: 6 }), arc([0, 0, 0.36], 0.035, [0, 180], [0.007, 0.007], { steps: 8 })]),
  'a hooded storm lantern: a six-sided dark iron frame around glowing warm-yellow glass with a bright flame inside, a wide pointed iron hood on top with a carry ring, a square iron base, a short wooden handle below');
add('wpn_lantern_cresset', 'Cresset Lantern', 'lantern', 'fire basket on a short pole', 'g5_cresset', PL, held([
  rod([-0.08, 0.24], 0.02, { bumps: [[-0.04, 0.003, 0.01], [0.02, 0.003, 0.01]] }), ring(0.24, 0.03, 0.03),
  ...[0, 60, 120, 180, 240, 300].map(rt => sweep([[0.02, 0, 0.24], [0.07, 0, 0.3], [0.09, 0, 0.37], [0.085, 0, 0.41]], [0.008, 0.008, 0.007, 0.004], { rot: rt })),
  arc([0, 0, 0], 0.075, [-90, 270], [0.007, 0.007], { steps: 18, roll: 90, at: [0, 0, 0.33] }), gem([0, 0, 0.36], 0.055, [1, 1, 1.6])]),
  'a cresset lantern: an open black-iron fire basket of curved bars on top of a short wooden pole, full of bright orange and yellow flames rising above the bars, a glowing coal bed');
add('wpn_lantern_tinwork', 'Tinwork Lantern', 'lantern', 'pierced tin hand lantern', null, PL, held([
  rod([-0.07, 0.08], 0.02), rod([0.1, 0.12], 0.07, { n: 10 }), rod([0.12, 0.28], 0.06, { n: 10 }), rod([0.28, 0.39], [0.075, 0.012], { n: 10 }),
  arc([0, 0, 0.41], 0.03, [0, 180], [0.007, 0.007], { steps: 8 })]),
  'a pierced tin lantern: a bright silver-tin cylinder punched all over with little star and moon shaped holes glowing warm orange from the candle inside, a pointed tin roof with a ring on top, a short wooden handle below');

// ---------------------------------------------------------------- Massive weapons + regular two-handers (owner G11, 2026-12-03)
// "The two-handers are mostly the right length but have too-big heads … I like them though": the big-headed two-handers
// become the group MASSIVE, unchanged (same ids and models; item name "Massive …"), and each gets a regular two-handed
// copy with a sensible head (`<id>_2h`): the baked model with its head shrunk (tools/blender/tb_trim.py, props.json
// trimOf — same painting, no repaint). Massive items animate exactly like two-handers (same weapon kind). Item flags the
// games read: massive: true; noDualWield: true (never in the off hand, even with a feat that allows two-handers in each
// hand); minBodySize: 'large' (only large races may wield one; today every body is a human, so in a game nobody can
// until a large race exists — the dressing room shows them for everyone).
const MASSIVE_FLAGS = { massive: true, noDualWield: true, minBodySize: 'large' };
// trim: above = metres up the weapon where the head starts; head = k (axes / hammers), blade = { kx, ky, guard } (swords)
const TRIMS = {
  wpn_gsword_rippled: { above: 0.115, blade: { kx: 0.7, ky: 0.85, guard: 0.8 } },
  wpn_gsword_ridgeback: { above: 0.125, blade: { kx: 0.62, ky: 0.85, guard: 0.8 } },
  wpn_gsword_highland: { above: 0.125, blade: { kx: 0.75, ky: 0.85 } },
  wpn_gaxe_headsman: { above: 0.43, head: 0.65 },
  wpn_gaxe_twinmoon: { above: 0.49, head: 0.62 },
  wpn_gaxe_bardiche: { above: 0.41, head: 0.72 },
  wpn_ghammer_quarry: { above: 0.87, head: 0.66 },
  wpn_ghammer_ironbound: { above: 0.84, head: 0.68 },
  wpn_ghammer_crowbeak: { above: 0.78, head: 0.72 },
  'held_bell-maul': { above: 0.63, head: 0.68, fal: 'bell-maul', name: 'Bell maul' },
  'held_wraith-greatsword': { above: 0.115, blade: { kx: 0.65, ky: 0.85, guard: 0.8 }, fal: 'wraith-greatsword', name: 'Wraith greatsword' },
  'held_minotaur-greataxe': { above: 0.47, head: 0.62, fal: 'minotaur-greataxe', name: 'Minotaur greataxe' },
};

// ---------------------------------------------------------------- write
const props = JSON.parse(readFileSync(T + 'data/props.json', 'utf8'));
const items = JSON.parse(readFileSync(T + 'data/items.json', 'utf8'));
const OFF = new Set(['shield', 'orb', 'tome', 'quiver', 'lantern']);
for (const w of W) {
  // keys added by hand after the round (place.scale on lanterns / tomes, 2026-12-03) are kept; the generated ones win
  const old = props.props[w.id] || {}, oldItem = items.items[w.id] || {};
  props.props[w.id] = { ...old, name: w.name, kind: w.kind, texture: 512, build: w.build, place: { ...(old.place || {}), ...w.place }, look: w.look + ' — ' + STYLE, round: 'weapons-2026-12-03', type: w.type, ...(w.chibi ? { chibi: w.chibi } : {}) };
  items.items[w.id] = { ...oldItem, slot: OFF.has(w.type) ? 'offhand' : 'mainhand', name: w.name, attach: w.id, ...w.item };
  if (TRIMS[w.id]) Object.assign(items.items[w.id], { name: 'Massive ' + w.name, ...MASSIVE_FLAGS });
}
for (const [src, t] of Object.entries(TRIMS)) {
  const sp = props.props[src], id = src + '_2h', { fal, name, above, ...how } = t;
  const label = name || W.find(w => w.id === src).name;
  props.props[id] = { name: label, kind: sp.kind, texture: sp.texture || 512, place: { anchor: 'grip', grip: 'pole_r' },
    trimOf: { from: src, above, ...how }, look: sp.look, round: 'g11-2026-12-03', ...(sp.type ? { type: sp.type } : {}) };
  items.items[id] = { slot: 'mainhand', name: label, attach: id, hold: 'pole' };
  if (fal) items.items['fal:' + fal] = { slot: 'mainhand', name: 'Massive ' + label.toLowerCase(), fal, ...MASSIVE_FLAGS };
}
// the fal-rebuilt Crossbow (held_crossbow, §2g) gets the same traditional build (G10)
props.props.held_crossbow.build = held(xbowParts({ t0: -0.09, t1: 0.46, bz: -0.1, bl: 0.1, span: 0.31, pz: 0.44, pr: 0.015, nut: 0.23, bands: [0.34] }));
props.props.held_crossbow.look = 'a hunting crossbow: a slim dark walnut stock with a deeper shoulder butt and brass fittings, a thin curved steel prod across the front bound on with dark leather, a thin taut pale string drawn back to a round brass nut, a long brass trigger lever under the stock, a bolt with a steel tip lying in the groove on top — ' + STYLE;
if (!process.argv.includes('--dry')) {
  writeFileSync(T + 'data/props.json', JSON.stringify(props, null, 1) + '\n');
  writeFileSync(T + 'data/items.json', JSON.stringify(items, null, 1) + '\n');
}
const by = {}; for (const w of W) (by[w.type] ||= []).push(w.name + (w.chibi ? ' [' + w.chibi + ']' : ''));
console.log(W.length, 'items;', W.filter(w => w.chibi).length, 'from Chibi'); for (const [t, l] of Object.entries(by)) console.log(t, l.length, l.join(', '));
