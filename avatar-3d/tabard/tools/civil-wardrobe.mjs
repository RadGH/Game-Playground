// Civilian clothing tiers (2026-12-08, Tabard checklist O20; owner: "more civilian clothing, casual style of various levels
// — basic clothes through extravagant … tiers of better and more decorative styles. They can be used as clothes or for
// npcs"). Five tiers, each clearly richer than the last (our own names and look):
//   1 Plain     homespun, undyed, patched, rope belts, foot-wraps
//   2 Common    dyed wool and linen, a simple woven trim, leather belts and turn-shoes
//   3 Fine      better cloth, embroidered hems, rows of buttons, a silk sash, a feathered hat
//   4 Rich      velvet and brocade, gold trim, slashed sleeves, a gold chain, a courtly short cape, a jewelled beret
//   5 Splendid  silk, heavy gold embroidery, fur trim, gems, a chain with a jewel, a fur collar, a tall jewelled hat
// Every town / trade outfit already made (O6) gets a tier too, so each tier has 3-4 outfits per body from day one; the new
// ones (category 'civil') add the tier's look. Decorations climb by tier as separate 3D pieces (hats, neck pieces, belts,
// capes) that dressFor adds by the person's wealth (data/trades.json `tiers.extras`).
// This file writes (only entries of round civil-2026-12-08, plus the tier / value stamps on town + trade pieces):
//   data/outfits.json  civ_<id>             what is painted over each body (style 'town'), reskins + colours
//   data/props.json    hat_civ_* neck_civ_* belt_civ_* (new), cape_civ_* (recoloured capes)
//   data/items.json    the pieces (round civil-2026-12-08, `tier` 1-5, `value`), sets.civ_* (category 'civil', `tier`)
//   data/guides/civ_<id>.json   the paint-sheet v2 design guide of every new painting (WORKFLOW "Every new outfit")
//   data/trades.json   civil outfits added; `tier` + `value` on EVERY outfit; `tiers` (names, wealth words, Schedule Kit
//                      job / role -> tier, the extras per tier, vendor stock) — js/trades.js dressFor({ wealth })
// Run AFTER tools/trades-wardrobe.mjs (that one keeps these entries; this one adds the tiers).
//   node avatar-3d/tabard/tools/civil-wardrobe.mjs [--dry] [--list-paint] [--list-fal] [--list-props]
//   CIVIL_BASE=<dir>: read / write the data files there instead (stage only this round's entries for a commit)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const T = fileURLToPath(new URL('../', import.meta.url));
const BASE = process.env.CIVIL_BASE ? process.env.CIVIL_BASE.replace(/\/?$/, '/') : T;
const ROUND = 'civil-2026-12-08';

// ---------------------------------------------------------------- tiers
export const TIERS = [
  { tier: 1, id: 'plain', name: 'Plain', value: 6, look: 'Homespun and undyed: patched tunics, rope belts, foot-wraps.' },
  { tier: 2, id: 'common', name: 'Common', value: 24, look: 'Dyed wool and linen with a simple woven trim; leather belts and shoes.' },
  { tier: 3, id: 'fine', name: 'Fine', value: 90, look: 'Better cloth, embroidered hems, rows of buttons, a silk sash, a feathered hat.' },
  { tier: 4, id: 'rich', name: 'Rich', value: 360, look: 'Velvet and brocade, gold trim, slashed sleeves, a gold chain, a short courtly cape.' },
  { tier: 5, id: 'splendid', name: 'Splendid', value: 1500, look: 'Silk and heavy gold embroidery, fur trim, gems, chains and tall jewelled hats.' },
];
// a whole outfit's value is the tier's; a piece gets its slot's share (hats, neck pieces, belts and capes have their own)
const SHARE = { chest: 0.45, legs: 0.22, feet: 0.15, hands: 0.06, head: 0.12, belt: 0.06 };
const tierValue = (t, slot) => Math.max(1, Math.round(TIERS[t - 1].value * (SHARE[slot] ?? 0.1)));

// the outfits made before (O6 town & trades, O3 farm-based reskins) and their tier — chosen by how rich the cloth looks
const OLD_TIERS = {
  trade_beggar: 1, trade_sailor: 1, trade_miner: 1, trade_monk: 1, trade_fisher: 1, trade_woodcutter: 1, trade_groom: 1, trade_shepherd: 1,
  trade_smith: 2, trade_baker: 2, trade_cook: 2, trade_hunter: 2, trade_guard: 2, trade_courier: 2, trade_innkeeper: 2, trade_healer: 2, trade_bard: 2,
  trade_merchant: 3, trade_scholar: 3, trade_priest: 3, trade_tailor: 3,
  trade_noble: 4, trade_noblegown: 4,
  town_linen: 1, town_jerkin: 1, town_smock: 1, town_workdress: 1,
  town_tunic: 2, town_kirtle: 2, town_bodice: 2, town_smockdress: 2, town_laced: 2, town_robe: 2,
  town_doublet: 3, town_longcoat: 3, town_furcoat: 3, town_feastdress: 3,
};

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
const NOJEWEL = 'No necklace, chain, collar piece, hat or cape is painted (those are separate 3D pieces).';

// ---------------------------------------------------------------- guides (paint-sheet v2, tools/paint2.py)
// t 0..1 along the part (torso: crotch -> neck; limbs: the joint nearer the body -> the far one; foot: heel -> toe), phi
// degrees round it (0 front, +90 the outer side / the torso's left, 180 back). Zones in order; later on top.
const ARMS = ['arm_upper', 'arm_lower'], LEGS = ['leg_upper', 'leg_lower'];
const fill = (c, parts) => ({ fill: c, parts });
const band = (c, part, t, o = {}) => ({ band: c, part, t, ...o });
const line = (c, part, points, width, o = {}) => ({ line: c, part, points, width, ...o });
const rivets = (c, part, points, spacing, r) => ({ rivets: c, part, points, spacing, r });
const trim = (colour, width = 0.008, edges = 'ends') => ({ trim: { colour, width, edges } });

// ---------------------------------------------------------------- outfits
// paint: a NEW painting (both bodies; fal: true = painted now by the cheap image model, else queued for Codex Dec 10).
// from: a RESKIN (an existing painting recoloured, tools/trades_dye.py). pieces: slot -> [item id, name, extra].
// hat / belt / neck / back: worn items (the tier's own pieces); roles: Schedule Kit jobs / roles / lot words it dresses
// (without a wealth asked for); colours: dye ids made ahead (3+ each).
const O = [];
const add = (id, tier, name, o) => O.push({ id: `civ_${id}`, tier, name, ...o });
const job = (...a) => a.map(x => 'job:' + x), role = (...a) => a.map(x => 'role:' + x), word = (...a) => a.map(x => 'word:' + x);

// ---- 1 Plain
add('homespun', 1, 'Homespun tunic', { fal: 1,
  paint: `a poor villager's plain homespun clothes: a loose undyed oatmeal homespun wool tunic to mid-thigh with long sleeves to the wrist, coarse and slightly uneven weave, a darned brown square patch on the left elbow and another on the right hip, a frayed round neckline; rough mud-brown hemp trousers; cloth foot-wraps in faded grey-beige bound criss-cross with dark twine from the ankle to mid-shin over thin leather soles. ${NOBELT} ${TIGHT}`,
  guide: { colours: { tunic: '#cdbb92', patch: '#7a5634', hemp: '#7d6648', wrap: '#b4a789', twine: '#4e4130', waist: '#5a4a34' },
    legend: { tunic: 'undyed oatmeal homespun wool tunic (coarse weave, soft folds)', patch: 'a darned brown wool patch with big stitches', hemp: 'rough mud-brown hemp trousers', wrap: 'faded grey-beige cloth foot-wraps', twine: 'dark twine binding the wraps', waist: 'a plain narrow waistband' },
    zones: [fill('hemp', ['leg_upper', 'leg_lower']), fill('tunic', ['torso', ...ARMS]), band('tunic', 'leg_upper', [-0.1, 0.42]),
      band('waist', 'torso', [0.28, 0.31]), band('patch', 'arm_lower', [0.0, 0.22], { phi: [40, 150] }), band('patch', 'torso', [0.1, 0.24], { phi: [-140, -80] }),
      band('wrap', 'leg_lower', [0.55, 1.1]), fill('wrap', ['foot']), line('twine', 'leg_lower', [[0.58, -60], [0.95, 60]], 0.006, { mirror: true }), line('twine', 'leg_lower', [[0.58, 60], [0.95, -60]], 0.006, { mirror: true })] },
  pieces: { chest: ['civ_homespun_tunic', 'Homespun tunic', { boxes: sleeves }], legs: ['civ_homespun_trousers', 'Hemp trousers'], feet: ['civ_homespun_wraps', 'Foot-wraps', { toes: true }] },
  belt: 'belt_civ_rope', hat: 'hood_town_russet', roles: [...role('labourer'), ...job('vagabond')], colours: ['brown', 'slate', 'moss'] });
add('shift', 1, 'Undyed linen shift', { dress: true,
  paint: `a poor village woman's plain dress: a loose undyed greyish-cream linen shift dress with a round drawstring neckline and long sleeves to the wrist, a coarse sacking apron in brown burlap tied at the waist and painted down the front of the legs, two square darned patches on the skirt; the dress's ${SKIRT}; worn plain brown leather shoes.`,
  guide: { colours: { linen: '#d6ccb4', sack: '#8a6a44', patch: '#7a6a52', shoe: '#5a3d26', cord: '#6a5a44' },
    legend: { linen: 'undyed greyish-cream linen shift (soft folds)', sack: 'a brown burlap sacking apron', patch: 'darned patches of another faded cloth', shoe: 'plain worn brown leather shoes', cord: 'a drawstring cord at the neck' },
    zones: [fill('linen', ['torso', ...ARMS, ...LEGS]), band('cord', 'torso', [0.95, 0.98]), band('sack', 'torso', [-0.1, 0.32], { phi: [-60, 60] }), band('sack', 'leg_upper', [-0.1, 1.1], { phi: [-70, 30] }),
      band('patch', 'leg_lower', [0.2, 0.36], { phi: [100, 160] }), fill('shoe', ['foot'])] },
  pieces: { chest: ['civ_shift_dress', 'Linen shift and apron', { ...ROBE, boxes: robeSleeves }], feet: ['civ_shift_shoes', 'Worn shoes', { boxes: B.feet }] },
  robe: true, belt: 'belt_civ_rope', hat: 'hat_town_headscarf', roles: [...role('labourer', 'villager')], colours: ['oat', 'brown', 'slate'] });
add('sackcloth', 1, 'Sackcloth tunic', { from: 'trade_beggar', recolour: [{ to: 'oat', level: true, cap: 0.9 }],
  pieces: { chest: ['civ_sackcloth_tunic', 'Sackcloth tunic', { boxes: sleeves }], legs: ['civ_sackcloth_trousers', 'Patched trousers'], feet: ['civ_sackcloth_wraps', 'Rag wraps', { toes: true }] },
  belt: 'belt_civ_rope', hat: 'hat_farm_straw', roles: [...role('labourer'), ...job('vagabond')], colours: ['brown', 'slate', 'moss'] });
add('plainsmock', 1, 'Undyed smock', { from: 'farm_smock', recolour: [{ to: 'oat', level: true, cap: 0.9 }],
  pieces: { chest: ['civ_plainsmock', 'Undyed smock', { boxes: sleeves }], legs: ['civ_plainsmock_trousers', 'Patched trousers'], feet: ['civ_plainsmock_boots', 'Worn boots'] },
  belt: 'belt_civ_rope', hat: 'hood_trade_beggar', roles: [...role('labourer', 'villager')], colours: ['brown', 'slate', 'charcoal'] });

// ---- 2 Common
add('trimtunic', 2, 'Dyed tunic with a woven trim', { fal: 2,
  paint: `a villager's good everyday clothes: a knee-length woad-blue dyed wool tunic with long sleeves to the wrist and a round neck, a simple woven trim band of red and cream zig-zag at the neck, the cuffs and the hem; the tunic's skirt from the hips to the knees painted tight to the thighs; undyed cream linen trousers below the knee; plain brown leather turn-shoes. ${NOBELT}`,
  guide: { colours: { wool: '#3d5f8c', trim: '#a8322a', cream: '#e4d8b8', linen: '#cbb894', shoe: '#6e4428', waist: '#4a3424' },
    legend: { wool: 'woad-blue dyed wool (soft folds)', trim: 'a woven trim band: red with a cream zig-zag', cream: 'the cream of the trim edges', linen: 'undyed cream linen trousers', shoe: 'plain brown leather turn-shoes', waist: 'a plain narrow waistband' },
    zones: [fill('linen', LEGS), fill('wool', ['torso', ...ARMS]), band('wool', 'leg_upper', [-0.1, 0.96]),
      band('trim', 'torso', [0.94, 0.985], trim('cream', 0.004)), band('trim', 'arm_lower', [0.86, 0.95], trim('cream', 0.004)), band('trim', 'leg_upper', [0.86, 0.96], trim('cream', 0.004)),
      band('waist', 'torso', [0.28, 0.31]), fill('shoe', ['foot']), band('shoe', 'leg_lower', [0.9, 1.1])] },
  pieces: { chest: ['civ_trimtunic', 'Dyed wool tunic', { boxes: sleeves }], legs: ['civ_trimtunic_trousers', 'Linen trousers', { boxes: trousers }], feet: ['civ_turnshoes', 'Turn-shoes', { boxes: B.feet }] },
  belt: 'belt_farm_leather', hat: 'hat_town_chaperon', roles: [...role('villager', 'child'), ...job('farmer')], colours: ['moss', 'rust', 'mustard', 'plum'] });
add('wooldress', 2, 'Dyed wool dress', { dress: true,
  paint: `a village woman's good everyday dress: a madder-red dyed wool dress with a fitted bodice and a square neckline over a cream linen chemise showing at the neck, long sleeves to the wrist with a simple woven green-and-cream trim at the cuffs and neckline, a matching trim band round the hem at the ankles; the dress's ${SKIRT}; plain brown leather shoes.`,
  guide: { colours: { wool: '#a8322a', chemise: '#e8dfc8', trim: '#4f7a3a', cream: '#e4d8b8', shoe: '#6e4428' },
    legend: { wool: 'madder-red dyed wool dress', chemise: 'cream linen chemise at the neckline', trim: 'a woven trim band: green with a cream zig-zag', cream: 'the trim edges', shoe: 'plain brown leather shoes' },
    zones: [fill('wool', ['torso', ...ARMS, ...LEGS]), band('chemise', 'torso', [0.93, 1.2], { phi: [-60, 60] }), band('trim', 'torso', [0.9, 0.93], { phi: [-65, 65] }),
      band('trim', 'arm_lower', [0.86, 0.95], trim('cream', 0.004)), band('trim', 'leg_lower', [0.84, 0.92], trim('cream', 0.004)), fill('shoe', ['foot'])] },
  pieces: { chest: ['civ_wooldress', 'Dyed wool dress', { ...ROBE, boxes: robeSleeves }], feet: ['civ_wooldress_shoes', 'Brown shoes', { boxes: B.feet }] },
  robe: true, belt: 'belt_farm_leather', hat: 'hat_town_headscarf', roles: [...role('villager', 'elder', 'child')], colours: ['navy', 'forest', 'mustard'] });

// ---- 3 Fine
add('finecoat', 3, 'Buttoned frock coat', { fal: 3,
  paint: `a well-off townsman's fine clothes: a fitted knee-length frock coat of fine wine-red wool, a long row of round brass buttons down the front from the neck to the waist, a narrow stand-up collar, embroidered borders of gold-thread vines round the collar, the cuffs and the coat's hem, long sleeves to the wrist; a white linen ruffle at the throat; the coat's skirt from the hips to the knees painted tight to the thighs; dark brown fine wool breeches below the knee; cream stockings; polished black leather shoes with square brass buckles. ${NOBELT}`,
  guide: { colours: { coat: '#7a2a36', gold: '#c9962f', ruffle: '#f0ebe0', breeches: '#4a3020', stocking: '#e6dcc4', shoe: '#1f1c1c' },
    legend: { coat: 'fine wine-red wool coat (smooth, soft sheen)', gold: 'gold-thread embroidered vine borders and round brass buttons', ruffle: 'a white linen ruffle at the throat', breeches: 'dark brown fine wool breeches', stocking: 'cream knitted stockings', shoe: 'polished black leather shoes with brass buckles' },
    zones: [fill('stocking', LEGS), fill('coat', ['torso', ...ARMS]), band('coat', 'leg_upper', [-0.1, 0.96]), band('breeches', 'leg_lower', [-0.1, 0.18]),
      band('ruffle', 'torso', [0.9, 1.2], { phi: [-35, 35] }), band('gold', 'torso', [0.94, 0.97]), band('gold', 'arm_lower', [0.82, 0.92]), band('gold', 'leg_upper', [0.86, 0.95]),
      rivets('gold', 'torso', [[0.3, 0], [0.88, 0]], 0.045, 0.009), line('gold', 'torso', [[0.3, -14], [0.9, -14]], 0.006), line('gold', 'torso', [[0.3, 14], [0.9, 14]], 0.006),
      fill('shoe', ['foot']), rivets('gold', 'foot', [[0.55, 0], [0.55, 0]], 1, 0.014)] },
  pieces: { chest: ['civ_finecoat', 'Wine frock coat', { boxes: sleeves }], legs: ['civ_finecoat_breeches', 'Breeches and stockings', { boxes: trousers }], feet: ['civ_buckle_shoes', 'Polished buckled shoes', { boxes: B.feet }] },
  belt: 'belt_civ_sash', hat: 'hat_civ_fine', roles: [...job('shopkeeper', 'trader', 'clerk'), ...role('elder')], colours: ['navy', 'forest', 'charcoal'] });
add('embroidered', 3, 'Embroidered shirt and waistcoat', { fal: 6,
  paint: `a prosperous villager's best clothes: a fine white linen shirt with full long sleeves gathered at the wrist into cuffs embroidered with small blue flowers; over it a fitted forest-green waistcoat to the hips with a row of small pewter buttons and a band of cream-and-red flower embroidery along its front edges and round its hem; fawn wool breeches; tall soft brown leather riding boots to under the knee. ${NOBELT} ${TIGHT}`,
  guide: { colours: { shirt: '#f1ece0', vest: '#2f5a3a', embro: '#d8c9a0', red: '#a8322a', blue: '#3d5f8c', breeches: '#b49a72', boot: '#5a3d26', button: '#8d9196' },
    legend: { shirt: 'fine white linen shirt (full sleeves, soft folds)', vest: 'forest-green wool waistcoat', embro: 'cream flower embroidery along the waistcoat edges', red: 'small red embroidered flowers in the border', blue: 'blue embroidered flowers on the shirt cuffs', breeches: 'fawn wool breeches', boot: 'tall soft brown leather riding boots', button: 'small pewter buttons' },
    zones: [fill('breeches', LEGS), fill('shirt', ['torso', ...ARMS]), band('vest', 'torso', [0.2, 0.93], { phi: [-160, 160] }), band('vest', 'torso', [0.2, 0.93], { phi: [160, 200] }),
      line('embro', 'torso', [[0.22, -10], [0.92, -10]], 0.014), line('embro', 'torso', [[0.22, 10], [0.92, 10]], 0.014), band('embro', 'torso', [0.2, 0.235]),
      rivets('red', 'torso', [[0.25, -10], [0.9, -10]], 0.07, 0.006), rivets('button', 'torso', [[0.3, 0], [0.88, 0]], 0.05, 0.007),
      band('blue', 'arm_lower', [0.84, 0.95]), band('boot', 'leg_lower', [0.05, 1.1]), fill('boot', ['foot'])] },
  pieces: { chest: ['civ_embroidered', 'Shirt and embroidered waistcoat', { boxes: sleeves }], legs: ['civ_embroidered_breeches', 'Fawn breeches'], feet: ['civ_riding_boots', 'Soft riding boots', { tall: true }] },
  belt: 'belt_farm_leather', hat: 'hat_town_felt', roles: [...role('villager', 'elder'), ...job('shopkeeper', 'innkeeper')], colours: ['navy', 'plum', 'rust'] });
add('finegown', 3, 'Embroidered gown', { dress: true,
  paint: `a well-off townswoman's fine gown: a long teal fine wool gown with a fitted bodice laced with a gold cord and a row of small gilt buttons down the front, a square neckline over a white linen chemise, long fitted sleeves to the wrist with embroidered cream-and-gold flower bands at the cuffs, a wide embroidered flower border round the hem at the ankles; the gown's ${SKIRT}; cream leather shoes.`,
  guide: { colours: { wool: '#2f7a76', chemise: '#f1ece0', gold: '#c9962f', embro: '#e2d2a6', shoe: '#d8c8a8' },
    legend: { wool: 'teal fine wool gown (smooth, soft sheen)', chemise: 'a white linen chemise at the neckline', gold: 'gold cord lacing and small gilt buttons', embro: 'cream-and-gold embroidered flower bands', shoe: 'cream leather shoes' },
    zones: [fill('wool', ['torso', ...ARMS, ...LEGS]), band('chemise', 'torso', [0.93, 1.2], { phi: [-60, 60] }), band('gold', 'torso', [0.905, 0.93], { phi: [-62, 62] }),
      rivets('gold', 'torso', [[0.45, 0], [0.88, 0]], 0.045, 0.007), band('embro', 'arm_lower', [0.8, 0.95], trim('gold', 0.004)), band('embro', 'leg_lower', [0.72, 0.92], trim('gold', 0.005)), fill('shoe', ['foot'])] },
  pieces: { chest: ['civ_finegown', 'Embroidered gown', { ...ROBE, boxes: robeSleeves }], feet: ['civ_finegown_shoes', 'Cream shoes', { boxes: B.feet }] },
  robe: true, belt: 'belt_civ_sash', hat: 'hat_civ_fine', roles: [...job('shopkeeper'), ...role('elder')], colours: ['plum', 'navy', 'rust'] });

// ---- 4 Rich
add('brocade', 4, 'Brocade doublet', { fal: 4,
  paint: `a rich courtier's clothes (not armour): a fitted deep teal brocade doublet to the hips, woven all over with a small gold flower pattern, gold braid trim down the front, round the stand-up collar and the hem; puffed upper sleeves slashed to show cream silk through the slashes; fitted lower sleeves with wide gold-braid cuffs; fine charcoal silk hose; tall soft burgundy leather boots to under the knee with gold buckles at the top. ${NOBELT} ${TIGHT}`,
  guide: { colours: { brocade: '#2f7a76', gold: '#d4a640', silk: '#efe3c6', hose: '#2e2f33', boot: '#6b2430' },
    legend: { brocade: 'deep teal brocade woven with a small gold flower pattern', gold: 'gold braid trim and buckles', silk: 'cream silk showing through the slashed sleeves', hose: 'fine charcoal silk hose', boot: 'tall soft burgundy leather boots' },
    zones: [fill('hose', LEGS), fill('brocade', ['torso', ...ARMS]), band('gold', 'torso', [0.94, 1.0]), band('gold', 'torso', [0.28, 0.32]), line('gold', 'torso', [[0.3, 0], [0.95, 0]], 0.018),
      line('silk', 'arm_upper', [[0.12, 90], [0.8, 90]], 0.014), line('silk', 'arm_upper', [[0.12, 0], [0.8, 0]], 0.014), line('silk', 'arm_upper', [[0.12, 180], [0.8, 180]], 0.014),
      band('gold', 'arm_upper', [0.82, 0.88]), band('gold', 'arm_lower', [0.8, 0.95]), band('boot', 'leg_lower', [0.05, 1.1]), band('gold', 'leg_lower', [0.05, 0.1]), fill('boot', ['foot'])] },
  pieces: { chest: ['civ_brocade', 'Brocade doublet', { boxes: sleeves }], legs: ['civ_brocade_hose', 'Silk hose'], feet: ['civ_brocade_boots', 'Burgundy court boots', { tall: true }] },
  belt: 'belt_civ_gilt', neck: 'neck_civ_chain', hat: 'hat_civ_rich', back: 'cape_civ_court', roles: [...job('noble'), ...word('manor', 'hall', 'court')], colours: ['red', 'navy', 'plum'] });
add('velvetcoat', 4, 'Velvet long coat', { fal: 7,
  paint: `a rich merchant-lord's long coat (not armour): a sapphire-blue velvet coat to the knees, wide facings of gold-and-cream brocade down both front edges and round the collar, a row of big gilt buttons down the front, long sleeves to the wrist with turned-back brocade cuffs; a cream silk shirt collar at the throat; the coat's skirt from the hips to the knees painted tight to the thighs; dark grey silk hose below the knee; soft black leather shoes with gilt buckles. ${NOBELT}`,
  guide: { colours: { velvet: '#26448a', brocade: '#d4b060', cream: '#efe3c6', hose: '#45474c', shoe: '#1f1c1c', gilt: '#c9962f' },
    legend: { velvet: 'sapphire-blue velvet (deep soft sheen)', brocade: 'gold-and-cream brocade facings and cuffs', cream: 'a cream silk shirt collar', hose: 'dark grey silk hose', shoe: 'soft black leather shoes', gilt: 'big gilt buttons and buckles' },
    zones: [fill('hose', LEGS), fill('velvet', ['torso', ...ARMS]), band('velvet', 'leg_upper', [-0.1, 1.0]), band('brocade', 'torso', [-0.1, 0.95], { phi: [-26, -8] }), band('brocade', 'torso', [-0.1, 0.95], { phi: [8, 26] }), band('brocade', 'torso', [0.92, 1.0]),
      band('cream', 'torso', [0.96, 1.2], { phi: [-40, 40] }), band('brocade', 'leg_upper', [-0.1, 1.1], { phi: [-40, -15] }),
      rivets('gilt', 'torso', [[0.3, 0], [0.88, 0]], 0.06, 0.011), band('brocade', 'arm_lower', [0.74, 0.95]), fill('shoe', ['foot'])] },
  // (first written as a robe to the ankles; the painting that passed has the coat to the knee, so it is painted on the legs)
  pieces: { chest: ['civ_velvetcoat', 'Velvet long coat', { boxes: sleeves }], legs: ['civ_velvetcoat_hose', 'Grey silk hose', { boxes: trousers }], feet: ['civ_velvetcoat_shoes', 'Gilt-buckled shoes', { boxes: B.feet }] },
  belt: 'belt_civ_gilt', neck: 'neck_civ_chain', hat: 'hat_civ_rich', roles: [...job('noble'), ...word('manor', 'guildhall')], colours: ['red', 'forest', 'charcoal'] });
add('velvetgown', 4, 'Velvet gown', { dress: true,
  paint: `a rich lady's gown (not armour): a long wine-red velvet gown with a fitted bodice, a gold brocade panel down the front of the bodice edged in gold braid, a wide square neckline edged with small white pearls, long fitted sleeves to the wrist with gold-braid cuffs; a gold brocade hem band at the ankles; the gown's ${SKIRT}; soft gold silk slippers.`,
  guide: { colours: { velvet: '#6b2430', brocade: '#c9962f', pearl: '#f3efe6', slipper: '#d4b060' },
    legend: { velvet: 'wine-red velvet (deep soft sheen)', brocade: 'gold brocade panel and braid', pearl: 'small white pearls edging the neckline', slipper: 'soft gold silk slippers' },
    zones: [fill('velvet', ['torso', ...ARMS, ...LEGS]), band('brocade', 'torso', [0.35, 0.92], { phi: [-22, 22] }), band('pearl', 'torso', [0.92, 0.95], { phi: [-65, 65] }),
      band('brocade', 'arm_lower', [0.82, 0.95]), band('brocade', 'leg_lower', [0.8, 0.94]), fill('slipper', ['foot'])] },
  pieces: { chest: ['civ_velvetgown', 'Velvet gown', { ...ROBE, boxes: robeSleeves }], feet: ['civ_velvet_slippers', 'Gold silk slippers', { boxes: B.feet }] },
  robe: true, belt: 'belt_civ_gilt', neck: 'neck_civ_chain', hat: 'hat_civ_rich', back: 'cape_civ_court', roles: [...job('noble'), ...word('manor', 'hall', 'court')], colours: ['navy', 'forest', 'plum'] });

// ---- 5 Splendid
add('silkdoublet', 5, 'Gold-embroidered silk doublet', { fal: 5,
  paint: `a lord's splendid clothes (not armour): a fitted ivory-white silk doublet to the hips covered in heavy raised gold-thread embroidery of scrolling leaves, a row of small round ruby-red gem buttons down the front, padded rolls at the shoulders, puffed upper sleeves slashed to show royal purple silk, fitted lower sleeves with deep gold-embroidered cuffs; royal purple silk hose; white soft leather knee boots with gold embroidered tops and gold buckles. ${NOBELT} ${TIGHT}`,
  guide: { colours: { silk: '#efe6d2', gold: '#d4a640', purple: '#5a2d6e', gem: '#b02a3a', boot: '#e8e0cc' },
    legend: { silk: 'ivory-white silk', gold: 'heavy raised gold-thread embroidery of scrolling leaves', purple: 'royal purple silk', gem: 'small round ruby-red gem buttons', boot: 'white soft leather boots' },
    zones: [fill('purple', LEGS), fill('silk', ['torso', ...ARMS]), band('gold', 'torso', [0.28, 0.36]), band('gold', 'torso', [0.9, 1.0]),
      line('gold', 'torso', [[0.36, -40], [0.9, -40]], 0.03, { mirror: true }), line('gold', 'torso', [[0.36, 140], [0.9, 140]], 0.03, { mirror: true }), rivets('gem', 'torso', [[0.34, 0], [0.9, 0]], 0.045, 0.009),
      line('purple', 'arm_upper', [[0.12, 90], [0.8, 90]], 0.016), line('purple', 'arm_upper', [[0.12, 0], [0.8, 0]], 0.016), line('purple', 'arm_upper', [[0.12, 180], [0.8, 180]], 0.016),
      band('gold', 'arm_upper', [-0.1, 0.1]), band('gold', 'arm_lower', [0.7, 0.95]), band('boot', 'leg_lower', [0.05, 1.1]), band('gold', 'leg_lower', [0.05, 0.16]), fill('boot', ['foot'])] },
  pieces: { chest: ['civ_silkdoublet', 'Embroidered silk doublet', { boxes: sleeves }], legs: ['civ_silk_hose', 'Purple silk hose'], feet: ['civ_silk_boots', 'White embroidered boots', { tall: true }] },
  belt: 'belt_civ_jewelled', neck: 'neck_civ_jewel', hat: 'hat_civ_splendid', back: 'cape_civ_ermine', roles: [...job('noble', 'lord'), ...word('castle', 'palace', 'throne')], colours: ['navy', 'red', 'forest'] });
add('goldcloth', 5, 'Cloth-of-gold doublet', { fal: 8,
  paint: `a prince's splendid clothes (not armour): a fitted doublet of shimmering cloth-of-gold woven with a pattern of small dark red pomegranates, a wide collar and front edges of white fur with small black tail-tips, rows of pearls stitched along the seams, puffed upper sleeves slashed to show deep crimson silk, fitted lower sleeves with fur cuffs; deep crimson silk hose; tall soft crimson leather boots with gold embroidered tops. ${NOBELT} ${TIGHT}`,
  guide: { colours: { gold: '#d9b44a', motif: '#8a1f2a', fur: '#f2efe8', tip: '#1c1a1a', pearl: '#f3efe6', crimson: '#7e1d2a' },
    legend: { gold: 'shimmering cloth-of-gold', motif: 'a woven pattern of small dark red pomegranates', fur: 'white fur trim', tip: 'small black tail-tips in the fur', pearl: 'rows of small pearls along the seams', crimson: 'deep crimson silk and leather' },
    zones: [fill('crimson', LEGS), fill('gold', ['torso', ...ARMS]), band('fur', 'torso', [0.9, 1.05]), band('fur', 'torso', [0.28, 0.92], { phi: [-12, 12] }), rivets('tip', 'torso', [[0.32, 0], [0.88, 0]], 0.08, 0.006),
      rivets('motif', 'torso', [[0.4, -60], [0.8, -60]], 0.08, 0.012), rivets('motif', 'torso', [[0.4, 60], [0.8, 60]], 0.08, 0.012), rivets('motif', 'torso', [[0.4, 180], [0.8, 180]], 0.08, 0.012),
      rivets('pearl', 'torso', [[0.3, -90], [0.9, -90]], 0.04, 0.005), rivets('pearl', 'torso', [[0.3, 90], [0.9, 90]], 0.04, 0.005),
      line('crimson', 'arm_upper', [[0.12, 90], [0.8, 90]], 0.016), line('crimson', 'arm_upper', [[0.12, 0], [0.8, 0]], 0.016), band('fur', 'arm_lower', [0.84, 0.96]), band('gold', 'leg_lower', [0.05, 0.16])] },
  pieces: { chest: ['civ_goldcloth', 'Cloth-of-gold doublet', { boxes: sleeves }], legs: ['civ_goldcloth_hose', 'Crimson silk hose'], feet: ['civ_goldcloth_boots', 'Crimson embroidered boots', { tall: true }] },
  belt: 'belt_civ_jewelled', neck: 'neck_civ_fur', hat: 'hat_civ_turban', back: 'cape_civ_ermine', roles: [...job('noble', 'lord'), ...word('castle', 'palace', 'throne')], colours: ['navy', 'forest', 'plum'] });
add('silkgown', 5, 'Embroidered silk gown', { dress: true,
  paint: `a great lady's splendid gown (not armour): a long royal blue silk gown covered in heavy raised gold-thread embroidery of scrolling leaves and small flowers, the bodice set with rows of small pearls and red gem stones, a wide square neckline edged in gold, long fitted sleeves with deep gold-embroidered cuffs edged in white fur; a wide gold-embroidered hem with a white fur band at the ankles; the gown's ${SKIRT}; gold silk slippers.`,
  guide: { colours: { silk: '#26448a', gold: '#d4a640', pearl: '#f3efe6', gem: '#b02a3a', fur: '#f2efe8', slipper: '#d4b060' },
    legend: { silk: 'royal blue silk', gold: 'heavy raised gold-thread embroidery', pearl: 'small white pearls', gem: 'small red gem stones', fur: 'soft white fur trim', slipper: 'gold silk slippers' },
    zones: [fill('silk', ['torso', ...ARMS, ...LEGS]), band('gold', 'torso', [0.4, 0.93], { phi: [-30, 30] }), rivets('pearl', 'torso', [[0.45, -30], [0.9, -30]], 0.035, 0.006), rivets('pearl', 'torso', [[0.45, 30], [0.9, 30]], 0.035, 0.006),
      rivets('gem', 'torso', [[0.45, 0], [0.9, 0]], 0.05, 0.009), band('gold', 'torso', [0.92, 0.95], { phi: [-65, 65] }),
      band('gold', 'arm_lower', [0.7, 0.88]), band('fur', 'arm_lower', [0.88, 0.97]), band('gold', 'leg_lower', [0.6, 0.85]), band('fur', 'leg_lower', [0.85, 0.95]), fill('slipper', ['foot'])] },
  pieces: { chest: ['civ_silkgown', 'Embroidered silk gown', { ...ROBE, boxes: robeSleeves }], feet: ['civ_silk_slippers', 'Gold silk slippers', { boxes: B.feet }] },
  robe: true, belt: 'belt_civ_jewelled', neck: 'neck_civ_jewel', hat: 'hat_civ_splendid', back: 'cape_civ_ermine', roles: [...job('noble', 'lord'), ...word('castle', 'palace', 'throne')], colours: ['red', 'plum', 'forest'] });
add('staterobe', 5, 'Fur-trimmed state robe', {
  paint: `a lord's splendid state robe (not armour): a long full-length robe of deep crimson silk brocade woven with a gold pattern of small crowns and leaves, a wide band of white fur with small black tail-tips down the front opening, round the neck and at the hem, long sleeves to the wrist with deep white fur cuffs, a gold-embroidered border inside the fur; the robe's ${SKIRT}; gold-embroidered red slippers.`,
  guide: { colours: { brocade: '#8a1f2a', gold: '#d4a640', fur: '#f2efe8', tip: '#1c1a1a', slipper: '#a8322a' },
    legend: { brocade: 'deep crimson silk brocade woven with a small gold pattern', gold: 'a gold-embroidered border', fur: 'white fur trim', tip: 'small black tail-tips dotted in the white fur', slipper: 'red slippers with gold embroidery' },
    zones: [fill('brocade', ['torso', ...ARMS, ...LEGS]), band('fur', 'torso', [-0.1, 1.2], { phi: [-14, 14] }), band('fur', 'torso', [0.93, 1.2]), band('fur', 'leg_upper', [-0.1, 1.1], { phi: [-25, -5] }),
      band('fur', 'leg_lower', [-0.1, 1.1], { phi: [-25, -5] }), band('fur', 'leg_lower', [0.8, 0.95]), band('gold', 'leg_lower', [0.74, 0.8]), band('fur', 'arm_lower', [0.75, 0.96]), band('gold', 'arm_lower', [0.7, 0.75]),
      rivets('tip', 'torso', [[0.1, 0], [0.9, 0]], 0.08, 0.006), rivets('tip', 'leg_lower', [[0.86, -120], [0.86, 120]], 0.06, 0.006), fill('slipper', ['foot'])] },
  pieces: { chest: ['civ_staterobe', 'State robe', { ...ROBE, boxes: robeSleeves }], feet: ['civ_state_slippers', 'Embroidered slippers', { boxes: B.feet }] },
  // O21: Codex twice drew the woman's robe as a belted suit with a thin trim; her words name what must be there and what must not
  paintFemale: `a lady's splendid state robe (not armour), worn OPEN like a long coat: deep crimson silk brocade woven with a gold pattern of small crowns and leaves; a WIDE band of thick white fur (a hand's width) with small black tail-tips runs from the back of the neck down BOTH front edges of the opening all the way to the ankles, the two fur bands side by side down the middle of the body and legs, the same thick white fur band all round the hem at the ankles; long sleeves to the wrist with deep white fur cuffs; a gold-embroidered border inside the fur. NO BELT, NO SASH, NO BUCKLE, nothing at the waist: the brocade runs unbroken from the shoulders to the hem. The robe's ${SKIRT}; gold-embroidered red slippers.`,
  robe: true, neck: 'neck_civ_jewel', hat: 'hat_civ_splendid', roles: [...job('noble', 'lord'), ...word('castle', 'palace', 'throne')], colours: ['navy', 'plum', 'forest'] });

// ---------------------------------------------------------------- props: the tier pieces (decorations climb by tier)
const PSTYLE = 'chunky stylized hand-painted prop, bold readable shapes, painted light and shade, everyday medieval-fantasy town life; paint ONLY on the clay shape, the same size, nothing added past its outline';
const P = {}, I = {};
const prop = (id, name, kind, build, place, look, extra = {}) => { P[id] = { name, kind, texture: 512, build, place, look: look + ' — ' + PSTYLE, ...extra }; };
const item = (id, slot, name, tier, extra = {}) => { I[id] = { slot, name, tier, value: extra.value ?? tierValue(tier, slot), civil: true, ...extra }; };
const HEAD = (turn = 0, lift = 0) => ({ anchor: 'head', ...(turn ? { turn } : {}), ...(lift ? { lift } : {}) });
const hat = (id, name, tier, kind, build, place, look, hair = 'under') => { prop(id, name, kind, build, place, look); item(id, 'head', name, tier, { attach: id, hair, material: 'cloth' }); };
hat('hat_civ_fine', 'Feathered felt hat', 3, 'felt hat with a feather', { shape: 'cap', parts: ['brim', 'feather'], tall: 0.026, brim: 0.95 }, { ...HEAD(20, 0.03), back: 0.012 },
  "a well-off townsman's hat of smooth dark charcoal felt with a rounded crown, a neat narrow brim turned up at the back, a band of embroidered dark red silk round the crown and a short cream feather lying flat along the side of the crown (only where the clay's thin feather is)");
hat('hat_civ_rich', 'Jewelled velvet beret', 4, 'velvet beret with a jewel and a feather', { shape: 'cap', parts: ['feather', 'gem'], flat: 0.92, pull: 0.012, gem_z: 0.03, gem_r: 0.015 }, HEAD(8, 0.014),
  "a rich courtier's soft black velvet beret worn tilted, its band edged with gold braid, a gold brooch set with a round blue sapphire on the front (on the clay's round stone) and a white feather lying flat along the side (only where the clay's thin feather is)");
hat('hat_civ_splendid', 'Tall jewelled hat', 5, 'tall fur-banded hat with jewels', { shape: 'cap', parts: ['fold', 'gem', 'feather'], tall: 0.07, gem_z: 0.05, gem_r: 0.018 }, HEAD(6, 0.008),
  "a lord's tall splendid hat: a high crown of deep crimson silk embroidered with gold leaves, a thick turned-up band of white fur with small black tail-tips round the bottom, a gold brooch with a red ruby on the front of the crown (on the clay's round stone) and a white feather lying flat along the side (only where the clay's thin feather is)");
hat('hat_civ_turban', 'Silk turban with a jewel', 5, 'wrapped silk turban with a jewel', { shape: 'cap', parts: ['turban', 'gem', 'feather'], gem_z: 0.04, gem_r: 0.016 }, HEAD(6, 0.006),
  "a splendid wrapped turban of ivory silk with thin gold stripes, a gold brooch with a green emerald at the front (on the clay's round stone) and a short white feather lying flat along the side (only where the clay's thin feather is)");
// neck pieces: the farm scarf's band round the neck (shape 'scarf'), thin for a chain, thick for a fur collar
const NECK = { anchor: 'chest' };
const neck = (id, name, tier, kind, build, look, extra = {}) => { prop(id, name, kind, build, NECK, look); item(id, 'neck', name, tier, { attach: id, material: extra.material || 'cloth', ...extra }); };
neck('neck_civ_kerchief', 'Neck kerchief', 2, 'knotted neck kerchief', { shape: 'scarf', thick: 0.01, pad: 0.008, rings: [0.035, 0.055, 0.075], grow: 0.012, tails: [[0.0, 0.1, 0.07]] },
  'a small knotted cotton neckerchief: a dyed mustard-yellow square scarf with a little red check pattern, knotted at the front of the throat with one short triangular end hanging down', { value: 6 });
neck('neck_civ_chain', 'Gold chain', 4, 'gold chain of office with a medallion', { shape: 'scarf', thick: 0.007, pad: 0.007, rings: [0.03, 0.042], grow: 0.006, tails: [[0.0, 0.11, 0.03]] },
  'a heavy gold chain of big flat oval links lying round the neck and over the collarbones, a round gold medallion with an embossed oak tree hanging at the front of the chest', { material: 'mail', value: 220 });
neck('neck_civ_jewel', 'Jewelled chain', 5, 'jewelled gold chain with a pendant', { shape: 'scarf', thick: 0.008, pad: 0.007, rings: [0.03, 0.045], grow: 0.006, tails: [[0.0, 0.12, 0.036]] },
  'a splendid heavy gold chain of square links each set with a small red ruby, lying round the neck and over the collarbones, a big gold pendant with a large green emerald and three hanging pearls at the front of the chest', { material: 'mail', value: 900 });
neck('neck_civ_fur', 'Fur collar', 5, 'thick fur collar', { shape: 'scarf', thick: 0.03, pad: 0.012, tails: [] },
  'a thick soft collar of white fur with small black tail-tips dotted through it, wrapped round the neck and lying on the shoulders, a gold clasp at the front', { value: 420 });
// belts: recoloured copies of painted belts with the right parts (tools/trades_dye.py props; same mesh). Built + painted as
// new shapes first (rope, sash, gilt, jewelled — their v2 guides are kept in PG below, not written), but the cheap image model redrew a belt’s
// shape on the v2 sheet (a double coil and thin tails for the rope: 32 % of the clay left unpainted), so these come first.
const BELTS = [
  ['belt_civ_rope', 'belt_pilgrim', 'Rope belt', 1, 'oat', { material: 'cloth', value: 1, cap: 0.6 }],
  ['belt_civ_sash', 'sash_bellflower', 'Silk sash', 3, 'mustard', { material: 'cloth', value: 18 }],
  ['belt_civ_gilt', 'belt_crownwall', 'Gilt belt', 4, 'red', { material: 'leather', value: 60 }],
  ['belt_civ_jewelled', 'belt_goldmane', 'Jewelled belt', 5, 'plum', { material: 'leather', value: 300 }],
];
// the belts' paint-sheet v2 guides (data/guides/prop_<id>.json; WORKFLOW "Every new outfit … and every new band prop")
const PDOC = 'Paint-sheet v2 design guide for a prop (O20 civilian clothing tiers, 2026-12-08; tools/civil-wardrobe.mjs writes it) — our own layout. Zones pick the prop’s loose pieces (main = the biggest, the band; large = the other big pieces; small = studs; {phi: [a, b]} = big pieces whose middle sits in that angle, 0 = front, + = the wearer’s left). band: z [0..1] of the main piece’s height. edge: a rim of `width` metres round each picked piece.';
const PG = {
  belt_civ_rope: { colours: { rope: '#c8b088', dark: '#8a744e' }, legend: { rope: 'twisted pale hemp rope (the belt, the knot and its two frayed ends)', dark: 'the shadowed grooves between the rope’s twists' },
    zones: [{ fill: 'rope', pieces: 'main' }, { band: 'dark', pieces: 'main', z: [0, 0.12] }, { band: 'dark', pieces: 'main', z: [0.88, 1] }, { fill: 'rope', pieces: 'large' }] },
  belt_civ_sash: { colours: { silk: '#d4a640', fold: '#a87a26', fringe: '#efe3c6' }, legend: { silk: 'shiny mustard-gold silk (the sash, its knot and two hanging ends)', fold: 'soft folds across the silk band', fringe: 'a pale silk fringe at the tips of the hanging ends' },
    zones: [{ fill: 'silk', pieces: 'main' }, { band: 'fold', pieces: 'main', z: [0.45, 0.55] }, { fill: 'silk', pieces: 'large' }] },
  belt_civ_gilt: { colours: { leather: '#6b2430', edge: '#3e1218', gold: '#d4a640' }, legend: { leather: 'dark red leather (the belt itself) with stitching along its edges', edge: 'the belt’s dark burnished edges', gold: 'polished gold: the big buckle shaped like two leaves and the round studs' },
    zones: [{ fill: 'leather', pieces: 'main' }, { band: 'edge', pieces: 'main', z: [0, 0.12] }, { band: 'edge', pieces: 'main', z: [0.88, 1] }, { fill: 'gold', pieces: { phi: [-10, 10] } }, { fill: 'gold', pieces: 'small' }] },
  // neck pieces: main = the band round the neck, large = the hanging end (kerchief tail, pendant strip)
  neck_civ_kerchief: { colours: { cotton: '#c9a032', check: '#a8322a' }, legend: { cotton: 'mustard-yellow cotton (the band and its knotted end)', check: 'a small red check pattern woven in the cotton' },
    zones: [{ fill: 'cotton', pieces: 'main' }, { band: 'check', pieces: 'main', z: [0.45, 0.55] }, { fill: 'cotton', pieces: 'large' }] },
  neck_civ_chain: { colours: { gold: '#d4a640', dark: '#8a6420' }, legend: { gold: 'polished gold: big flat oval chain links all round, and a round medallion with an embossed oak tree at the bottom of the hanging end', dark: 'the dark gaps between the links' },
    zones: [{ fill: 'gold', pieces: 'main' }, { band: 'dark', pieces: 'main', z: [0, 0.15] }, { band: 'dark', pieces: 'main', z: [0.85, 1] }, { fill: 'gold', pieces: 'large' }] },
  neck_civ_jewel: { colours: { gold: '#d9b44a', ruby: '#b02a3a', emerald: '#2f8a52' }, legend: { gold: 'polished gold: square chain links all round and the pendant on the hanging end', ruby: 'a small red ruby set in every link', emerald: 'a large green emerald in the pendant with three pearls under it' },
    zones: [{ fill: 'gold', pieces: 'main' }, { band: 'ruby', pieces: 'main', z: [0.4, 0.6] }, { fill: 'gold', pieces: 'large' }] },
  neck_civ_fur: { colours: { fur: '#f2efe8', tip: '#1c1a1a', gold: '#d4a640' }, legend: { fur: 'thick soft white fur', tip: 'small black tail-tips dotted through the fur', gold: 'a gold clasp at the front' },
    zones: [{ fill: 'fur', pieces: 'main' }, { band: 'tip', pieces: 'main', z: [0.48, 0.52] }] },
  belt_civ_jewelled: { colours: { velvet: '#4a2060', gold: '#d9b44a', ruby: '#b02a3a', emerald: '#2f8a52' }, legend: { velvet: 'purple velvet (the belt itself)', gold: 'polished gold: square plates, the studs and the big buckle', ruby: 'a small red ruby set in each plate', emerald: 'a large green emerald in the middle of the buckle' },
    zones: [{ fill: 'velvet', pieces: 'main' }, { fill: 'gold', pieces: 'large' }, { fill: 'gold', pieces: 'small' }, { fill: 'emerald', pieces: { phi: [-4, 4] } }, { edge: 'gold', pieces: { phi: [-10, 10] }, width: 0.01 }, { fill: 'ruby', pieces: { phi: [15, 60] } }, { fill: 'ruby', pieces: { phi: [-60, -15] } }, { edge: 'gold', pieces: { phi: [15, 60] }, width: 0.007 }, { edge: 'gold', pieces: { phi: [-60, -15] }, width: 0.007 }] },
};
// capes: recoloured copies of the existing mantles (tools/trades_dye.py props: same mesh, the main cloth recoloured)
const reskin = (id, from, name, slot, tint, tier, extra = {}) => { P[id] = { reskinOf: from, name, tint, ...(extra.cap ? { cap: extra.cap } : {}), ...(extra.pick ? { pick: extra.pick } : {}), ...(extra.floor ? { floor: extra.floor } : {}) }; item(id, slot, name, tier, { attach: id, material: 'cloth', ...extra, cap: undefined, pick: undefined, floor: undefined }); };   // extra.material wins
for (const [id, from, name, tier, tint, ex] of BELTS) reskin(id, from, name, 'belt', tint, tier, ex);
reskin('cape_civ_court', 'cape_mantle_marigold', 'Courtly short cape', 'back', 'navy', 4, { value: 140, pick: [214, 130, 30], floor: 0.6 });
reskin('cape_civ_ermine', 'cape_mantle_marigold', 'Fur-trimmed mantle', 'back', 'red', 5, { value: 600, pick: [214, 130, 30], floor: 0.6 });   // cream fur with dark tips (Frostpine's grey cloth took no dye: its fur turned salmon)
reskin('cape_civ_homespun', 'cape_hooded_greywatch', 'Homespun hooded cloak', 'back', 'oat', 1, { value: 3, cap: 0.7 });

// the extras dressFor may add by tier (each with a chance; tools of a trade are never touched)
const EXTRAS = {
  1: { head: ['hat_town_coif', 'hat_farm_straw', 'hood_trade_beggar'], belt: ['belt_civ_rope'], back: ['cape_civ_homespun'], chance: { head: 0.5, belt: 0.7, back: 0.15 } },
  2: { head: ['hat_town_headscarf', 'hat_town_chaperon', 'hat_town_felt_grey', 'hood_town_green', 'hood_town_russet'], neck: ['neck_civ_kerchief'], belt: ['belt_farm_leather'], back: ['cloak_town_brown', 'cloak_town_blue'], chance: { head: 0.5, neck: 0.25, belt: 0.6, back: 0.15 } },
  3: { head: ['hat_civ_fine', 'hat_town_felt', 'hat_trade_merchant'], neck: ['neck_civ_kerchief'], belt: ['belt_civ_sash'], back: ['cloak_town_blue'], chance: { head: 0.6, neck: 0.15, belt: 0.7, back: 0.15 } },
  4: { head: ['hat_civ_rich', 'hat_trade_noble'], neck: ['neck_civ_chain'], belt: ['belt_civ_gilt'], back: ['cape_civ_court'], chance: { head: 0.75, neck: 0.7, belt: 0.8, back: 0.45 } },
  5: { head: ['hat_civ_splendid', 'hat_civ_turban'], neck: ['neck_civ_jewel', 'neck_civ_fur'], belt: ['belt_civ_jewelled'], back: ['cape_civ_ermine'], chance: { head: 0.85, neck: 0.95, belt: 0.9, back: 0.6 } },
};
// wealth words a game may pass, and the Schedule Kit jobs / resident roles -> the tier they usually dress at
const WEALTH = { beggar: 1, poor: 1, labourer: 1, plain: 1, common: 2, villager: 2, worker: 2, artisan: 3, craftsman: 3, merchant: 3, fine: 3, wealthy: 4, rich: 4, noble: 4, lord: 5, royal: 5, splendid: 5 };
const ROLE_TIERS = {
  'job:vagabond': 1, 'job:groom': 1, 'job:farmer': 1, 'job:fisher': 1, 'job:miner': 1, 'job:sailor': 1, 'job:woodcutter': 1, 'job:shepherd': 1,
  'job:smith': 2, 'job:mechanic': 2, 'job:carpenter': 2, 'job:innkeeper': 2, 'job:healer': 2, 'job:watch': 2, 'job:guard': 2, 'job:cook': 2, 'job:baker': 2, 'job:hunter': 2, 'job:courier': 2, 'job:bard': 2,
  'job:clerk': 3, 'job:priest': 3, 'job:shopkeeper': 3, 'job:trader': 3, 'job:merchant': 3, 'job:scholar': 3, 'job:tailor': 3,
  'job:noble': 4, 'job:lord': 5,
  'role:labourer': 1, 'role:villager': 2, 'role:child': 2, 'role:elder': 2, 'role:worker': 2,
};
// a resident's tier wobbles a little round their role's (so a street is not one tier): -1 / 0 / +1 by these shares
const SPREAD = { down: 0.15, up: 0.2 };
// shops that could sell clothes (a game's vendor stock, priced by `value`)
const VENDORS = {
  ragpicker: { name: 'Rag-and-bone stall', tiers: [1], markup: 1.0 },
  clothier: { name: 'Clothier', tiers: [1, 2, 3], markup: 1.2 },
  tailor: { name: 'Tailor', tiers: [2, 3, 4], markup: 1.35 },
  courtier: { name: 'Court outfitter', tiers: [4, 5], markup: 1.5 },
};

// ---------------------------------------------------------------- write
const J = f => JSON.parse(readFileSync(BASE + f, 'utf8'));
const outfits = J('data/outfits.json'), items = J('data/items.json'), props = J('data/props.json'), trades = J('data/trades.json');
for (const tbl of [outfits.outfits, items.items, items.sets, props.props]) for (const [k, v] of Object.entries(tbl)) if (v?.round === ROUND) delete tbl[k];
for (const [k, v] of Object.entries(trades.outfits)) if (v?.round === ROUND) delete trades.outfits[k];
const DYE = JSON.parse(readFileSync(T + 'data/dye.json', 'utf8')).palette;
const MAT = { chest: 'cloth', legs: 'cloth', hands: 'cloth', feet: 'leather' };
const wearOf = id => items.items[id] || I[id];
const guides = {};
for (const o of O) {
  if (o.paint) outfits.outfits[o.id] = { name: o.name + ' (' + TIERS[o.tier - 1].name.toLowerCase() + ')', all: o.paint, ...(o.paintFemale ? { female: o.paintFemale } : {}), style: 'town', round: ROUND, tier: o.tier };   // paintFemale (O21): the woman's own words when Codex kept drawing her differently
  else outfits.outfits[o.id] = { name: o.name + ' (' + TIERS[o.tier - 1].name.toLowerCase() + ')', reskinOf: o.from, recolour: o.recolour, round: ROUND, tier: o.tier };
  if (o.guide) guides[o.id] = { _doc: `Paint-sheet v2 design guide (O20 civilian clothing tiers, 2026-12-08; tools/civil-wardrobe.mjs writes it — edit there). ${TIERS[o.tier - 1].name} tier: ${o.name}. Our own design. Coordinates per part (tools/paint2.py): t = 0..1 along the part (torso: crotch to neck; limbs: the joint nearer the body to the far one; foot: heel to toe), phi in degrees round it (0 front, +90 outer side / the torso's left, 180 back). Zones in order; later ones on top. Bare skin = the body's own painting.`, name: o.name, ...o.guide };
  const list = [];
  for (const [slot, [id, name, ex = {}]] of Object.entries(o.pieces)) {
    items.items[id] = { slot, name, paint: o.id, material: MAT[slot], civil: true, tier: o.tier, value: tierValue(o.tier, slot), ...ex, round: ROUND };
    list.push(id);
  }
  for (const k of ['belt', 'hat', 'neck', 'back']) if (o[k]) list.push(o[k]);
  items.sets[o.id] = { name: o.name, category: 'civil', type: 'cloth', tier: o.tier, round: ROUND, roles: o.roles, ...(o.from ? { reskinOf: o.from } : {}), items: list };
  for (const c of o.colours || []) {
    const col = DYE.find(d => d.id === c); if (!col) throw new Error(`${o.id}: no dye ${c}`);
    for (const pid of list.filter(x => items.items[x]?.round === ROUND && items.items[x].paint)) {
      const base = items.items[pid];
      items.items[pid + '_' + c] = { ...base, name: `${base.name} (${col.name.toLowerCase()})`, paint: `${base.paint}_${c}`, reskinOf: pid, colour: c };
    }
    outfits.outfits[`${o.id}_${c}`] = { name: `${o.name} — ${col.name.toLowerCase()}`, reskinOf: o.id, dye: c, round: ROUND };
  }
  trades.outfits[o.id] = { name: o.name, category: 'civil', set: o.id, roles: o.roles, colours: o.colours || [], made: o.paint ? 'painted' : 'reskin', tier: o.tier, value: TIERS[o.tier - 1].value, round: ROUND, ...(o.dress ? { dress: true } : {}), ...(o.from ? { from: o.from } : {}) };
}
for (const [id, p] of Object.entries(P)) {
  if (p.reskinOf) {
    const src = props.props[p.reskinOf] || P[p.reskinOf];
    props.props[id] = { ...JSON.parse(JSON.stringify(src || {})), name: p.name, reskinOf: p.reskinOf, tint: p.tint, ...(p.cap ? { cap: p.cap } : {}), ...(p.pick ? { pick: p.pick } : {}), ...(p.floor ? { floor: p.floor } : {}), round: ROUND };
    for (const k of ['round', 'wip']) if (src?.[k] && k !== 'round') delete props.props[id][k];
  } else props.props[id] = { ...(props.props[id] || {}), ...p, round: ROUND };
}
for (const [id, it] of Object.entries(I)) { const x = { ...it, round: ROUND }; delete x.cap; delete x.pick; delete x.floor; items.items[id] = x; }
// unfinished pieces (painting or model not made yet) are wip: the page and the games skip them until they exist
const have = f => existsSync(T + f);
const ready = it => (!it.paint || (have(`models/male/${it.paint}.webp`) && have(`models/female/${it.paint}.webp`))) && [].concat(it.attach || []).every(a => have(`models/props/${a}.glb`));
for (const [, it] of Object.entries(items.items)) if (it.round === ROUND) { if (ready(it)) delete it.wip; else it.wip = true; }
for (const [, st] of Object.entries(items.sets)) if (st.round === ROUND) {
  // a set is finished when its clothes are; a tier piece (hat / neck / belt / cape) not made yet is left off, not waited for
  const clothes = st.items.filter(x => wearOf(x)?.paint);
  if (clothes.every(x => !wearOf(x)?.wip)) delete st.wip; else st.wip = true;
}
for (const [id, o] of Object.entries(trades.outfits)) if (o.round === ROUND) {
  o.wip = !!items.sets[id].wip || undefined;
  o.colours = o.colours.filter(c => items.sets[id].items.every(x => items.items[x]?.round !== ROUND || !items.items[x].paint || items.items[x + '_' + c] && !items.items[x + '_' + c].wip));
}
// tiers on the outfits made before + their pieces (tier / value stamps; trades-wardrobe.mjs keeps them on a re-run)
for (const [id, t] of Object.entries(OLD_TIERS)) {
  const o = trades.outfits[id]; if (!o) { console.warn('no outfit', id); continue; }
  o.tier = t; o.value = TIERS[t - 1].value;
  for (const pid of items.sets[id]?.items || []) {
    const it = items.items[pid]; if (!it || !it.paint) continue;       // the clothes of this outfit (shared hats / belts / tools keep none)
    it.tier = t; it.value = tierValue(t, it.slot);
    for (const [cid, c] of Object.entries(items.items)) if (c.reskinOf === pid && c.colour) { c.tier = t; c.value = it.value; }
  }
}
for (const [id, o] of Object.entries(trades.outfits)) if (o.tier == null) console.warn('outfit without a tier:', id);
// the dress lists (job / word / role -> outfits) rebuilt from every outfit so civil ones join them
trades.dress = { jobs: {}, words: {}, roles: {} };
for (const [id, o] of Object.entries(trades.outfits)) for (const r of o.roles || []) {
  const [k, v] = r.split(':'), key = { job: 'jobs', role: 'roles', word: 'words' }[k];
  (trades.dress[key][v] ||= []).push(id);
}
trades.tiers = {
  _doc: 'Civilian clothing tiers (Tabard O20, 2026-12-08; tools/civil-wardrobe.mjs writes this key + `tier` / `value` on every outfit). levels: the five tiers (value = a whole outfit, in coins; a piece is its slot\'s share, items.json `value`). wealth: words a game may pass to js/trades.js dressFor({ wealth }). roles: the tier a Schedule Kit job / resident role usually dresses at (dressFor({ wealth: \'auto\' })), wobbling by spread. extras: the pieces dressFor adds by tier (hat, neck, belt, cape; each slot by its chance). vendors: shops that could sell clothes by tier (price = value x markup).',
  levels: TIERS, wealth: WEALTH, roles: ROLE_TIERS, spread: SPREAD,
  extras: Object.fromEntries(Object.entries(EXTRAS).map(([t, e]) => [t, e])), vendors: VENDORS,
};
// the guides
if (process.argv.includes('--list-paint')) { console.log(O.filter(o => o.paint).map(o => o.id).join(' ')); process.exit(0); }
if (process.argv.includes('--list-fal')) { console.log(O.filter(o => o.fal).sort((a, b) => a.fal - b.fal).map(o => o.id).join(' ')); process.exit(0); }
if (process.argv.includes('--list-props')) { console.log(Object.keys(P).filter(k => !P[k].reskinOf).join(' ')); process.exit(0); }
if (process.argv.includes('--list-reskin-props')) { console.log(Object.keys(P).filter(k => P[k].reskinOf).join(' ')); process.exit(0); }
if (!process.argv.includes('--dry')) {
  mkdirSync(BASE + 'data/guides', { recursive: true });
  for (const [id, g] of Object.entries(guides)) writeFileSync(BASE + `data/guides/${id}.json`, JSON.stringify(g, null, 1) + '\n');
  for (const [id, g] of Object.entries(PG)) if (P[id] && !P[id].reskinOf) writeFileSync(BASE + `data/guides/prop_${id}.json`, JSON.stringify({ _doc: PDOC, name: P[id].name, ...g }, null, 1) + '\n');
  writeFileSync(BASE + 'data/outfits.json', JSON.stringify(outfits, null, 1) + '\n');
  writeFileSync(BASE + 'data/items.json', JSON.stringify(items, null, 1) + '\n');
  writeFileSync(BASE + 'data/props.json', JSON.stringify(props, null, 1) + '\n');
  writeFileSync(BASE + 'data/trades.json', JSON.stringify(trades, null, 1) + '\n');
  // a recoloured cape carries a banner where its source cape does (data/brand-areas.json; its one-line-per-entry layout kept)
  const brands = J('data/brand-areas.json');
  for (const [id, p] of Object.entries(P)) if (p.reskinOf && brands.props[p.reskinOf]) brands.props[id] = JSON.parse(JSON.stringify(brands.props[p.reskinOf]));
  const block = o => '{\n' + Object.entries(o).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n }';
  writeFileSync(BASE + 'data/brand-areas.json', '{\n' + Object.entries(brands).map(([k, v]) => ` ${JSON.stringify(k)}: ${v && typeof v === 'object' ? block(v) : JSON.stringify(v)}`).join(',\n') + '\n}\n');
}
const per = TIERS.map(t => `${t.name} ${Object.values(trades.outfits).filter(o => o.tier === t.tier).length}`).join(', ');
console.log(`${O.length} civil outfits (${O.filter(o => o.paint).length} new paintings, ${O.filter(o => o.fal).length} painted now, ${O.filter(o => !o.paint).length} reskins), ${Object.keys(P).length} props; outfits per tier (all): ${per}`);
export { O, P, I };
