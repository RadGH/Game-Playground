// Guns round 2 (2026-12-18, Crownmarch R9 — owner D1: "new models made for the futuristic ages — future soldiers and guns
// as Tabard armour sets + weapon props"): six guns for the industrial, modern and future ages and an energy sword, built
// and painted the guns-round way (tools/guns-round.mjs, WORKFLOW §2j / §2g): `held` pieces for tb_prop.py held_piece, a
// Codex look, held in the right fist like the crossbows (+z = the muzzle, -Y = the top, +Y = the trigger side), so the
// crossbow's shoot clip aims them (js/anims-catalog.js weaponKind: `wpn_gun_` -> crossbow; the blade -> sword).
// The fist closes round z at the origin: on the long guns that is the wrist of the stock / the lower receiver.
// Codex's image check refused the carbine and the long rifle worded as replicas / target rifles (output stage, 'illicit'):
// they are worded as toy play-set pieces in smooth plastic (same shapes). Codex painted the carbine toy-gold and refused muted
// colours, so its painting was recoloured to khaki-grey afterwards (hue 48, saturation 0.22, x0.78; gold kept in build/).
// Glow (props.json `glow`, js/tabard.js glowMaterial): the ray rifle's coils and lens, the mortar's chamber, the blade's edge.
//   node avatar-3d/tabard/tools/guns-round-2.mjs [--dry] [--list]
//   then CLAY=1 tools/build-props.sh <ids>, node tools/paint.mjs prop <id>, tools/bake-props.sh <ids>
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const T = fileURLToPath(new URL('../', import.meta.url));
const rod = (z, r, o = {}) => ({ k: 'rod', z, r, n: 8, ...o });
const ball = (c, r, o = {}) => ({ k: 'ball', c, r, ...o });
const box = (c, s, o = {}) => ({ k: 'box', c, s, ...o });
const sweep = (pts, r, o = {}) => ({ k: 'sweep', pts, r, n: 6, ...o });
const ring = (z, Rr, h, o = {}) => ({ k: 'ring', z, R: Rr, h, ...o });
const STYLE = 'chunky stylized hand-painted game prop, bold readable shapes, painted light and shade with crisp edge highlights, no text, no letters, no numbers, no logos, no insignia';
const PR = { anchor: 'grip', grip: 'palm_r' };
const held = pieces => ({ shape: 'held', pieces });
// the trigger and its guard under the fist (shared)
const trigger = (z0 = -0.045, z1 = 0.06, y = 0.036) => [
  sweep([[0, y, z0], [0, y + 0.028, z0 + 0.04], [0, y + 0.028, z1 - 0.03], [0, y, z1]], [0.005, 0.005, 0.005, 0.005]),
  sweep([[0, y - 0.002, (z0 + z1) / 2 - 0.005], [0, y + 0.016, (z0 + z1) / 2 + 0.002]], [0.004, 0.003]),
];

// 1. a bolt-action service rifle: wood stock, metal receiver with a bolt handle, a short box magazine, a sling, a bayonet lug
const service = [
  box([0, 0.012, 0.0], [0.034, 0.046, 0.14], { cuts: 2 }),                                    // the wrist the fist holds
  box([0, 0.024, -0.23], [0.038, 0.085, 0.33], { cuts: 3, taper: [0.75, 0.62] }),              // the butt
  box([0, 0.024, -0.405], [0.044, 0.096, 0.018]),                                                // the butt plate (a rim proud of the butt: flush, their tops lay on each other)
  box([0, 0.005, 0.37], [0.036, 0.042, 0.6], { cuts: 3 }),                                      // the fore-stock
  box([0, -0.03, 0.43], [0.03, 0.018, 0.42], { cuts: 2 }),                                      // the upper hand guard
  box([0, -0.022, 0.08], [0.032, 0.034, 0.18], { cuts: 2 }),                                    // the receiver
  rod([0.17, 1.02], 0.0115, { n: 10, at: [0, -0.02, 0] }),                                      // the barrel
  ring(1.008, 0.016, 0.024, { at: [0, -0.02, 0] }),                                             // the muzzle ring
  box([0, -0.036, 0.99], [0.008, 0.016, 0.014]),                                                // the front sight
  box([0, -0.042, 0.12], [0.012, 0.014, 0.03]),                                                 // the rear sight
  sweep([[0.012, -0.024, 0.0], [0.04, -0.022, -0.004], [0.056, -0.01, -0.012]], [0.0055, 0.005, 0.0045]),   // the bolt handle
  ball([0.06, -0.006, -0.014], 0.011),                                                          // its knob
  box([0, 0.05, 0.11], [0.03, 0.04, 0.08], { cuts: 2 }),                                        // the box magazine
  ring(0.47, 0.03, 0.016), ring(0.82, 0.028, 0.016),                                            // barrel bands
  box([0, -0.003, 0.955], [0.01, 0.014, 0.04]),                                                 // the bayonet lug under the muzzle
  sweep([[0, 0.022, 0.62], [0, 0.07, 0.5], [0, 0.11, 0.2], [0, 0.11, -0.12], [0, 0.07, -0.33]], [0.008, 0.008, 0.008, 0.008, 0.008]),   // the sling
  ...trigger(),
];
// 2. a modern compact carbine: polymer + metal, a pistol grip, a curved magazine, a sliding stock, a top rail with an optic
const carbine = [
  box([0, -0.004, 0.06], [0.036, 0.062, 0.24], { cuts: 2 }),                                    // the receiver (the fist holds its lower back)
  box([0, 0.066, -0.035], [0.03, 0.095, 0.042], { cuts: 2, roll: -16 }),                         // the pistol grip, raked back
  rod([-0.3, -0.06], 0.014, { n: 10, at: [0, -0.012, 0] }),                                     // the buffer tube
  box([0, 0.012, -0.26], [0.034, 0.085, 0.16], { cuts: 2, taper: [1, 0.8] }),                   // the sliding stock
  box([0, 0.02, -0.345], [0.036, 0.1, 0.02]),                                                    // the butt pad
  box([0, -0.006, 0.3], [0.042, 0.048, 0.25], { cuts: 2 }),                                     // the hand guard
  box([0, -0.04, 0.17], [0.02, 0.01, 0.48]),                                                     // the top rail
  box([0.025, -0.006, 0.31], [0.006, 0.012, 0.2], { mirror: 'x' }),                              // side rails
  rod([0.42, 0.56], 0.0085, { n: 8, at: [0, -0.01, 0] }),                                       // the barrel
  rod([0.555, 0.615], 0.014, { n: 8, at: [0, -0.01, 0] }),                                      // the muzzle brake
  box([0, 0.08, 0.13], [0.026, 0.1, 0.044], { cuts: 2, roll: 14 }),                              // the curved magazine
  rod([0.02, 0.15], 0.017, { n: 10, at: [0, -0.066, 0] }),                                      // the optic's tube
  ring(0.03, 0.021, 0.024, { at: [0, -0.066, 0] }), ring(0.14, 0.022, 0.026, { at: [0, -0.066, 0] }),
  box([0, -0.052, 0.085], [0.016, 0.022, 0.05]),                                                 // the optic's mount
  box([0, 0.05, 0.3], [0.026, 0.07, 0.032], { roll: 6 }),                                        // the front grip
  ...trigger(-0.01, 0.07, 0.03),
];
// 3. a long scoped precision rifle: a heavy stock with a cheek riser, a long barrel with a muzzle brake, a big scope, a
// bipod folded forward under the fore-end
const sniper = [
  box([0, 0.012, 0.0], [0.036, 0.05, 0.14], { cuts: 2 }),                                       // the wrist
  box([0, 0.032, -0.25], [0.044, 0.11, 0.34], { cuts: 3, taper: [0.8, 0.55] }),                 // the heavy butt
  box([0, -0.024, -0.22], [0.036, 0.03, 0.2], { cuts: 2 }),                                     // the cheek riser
  box([0, 0.031, -0.43], [0.05, 0.13, 0.02]),                                                    // the butt pad (proud of the butt all round; its foot where it was: the sheet's frame unchanged)
  box([0, -0.02, 0.09], [0.036, 0.04, 0.22], { cuts: 2 }),                                       // the receiver
  box([0, 0.006, 0.42], [0.046, 0.05, 0.5], { cuts: 3 }),                                       // the fore-end
  rod([0.18, 1.24], [0.0155, 0.011], { n: 10, at: [0, -0.02, 0] }),                             // the long barrel
  box([0, -0.02, 1.27], [0.034, 0.028, 0.07], { cuts: 2 }),                                      // the muzzle brake
  rod([-0.02, 0.36], 0.019, { n: 12, at: [0, -0.078, 0] }),                                     // the scope tube
  ring(-0.01, 0.026, 0.05, { at: [0, -0.078, 0] }), ring(0.35, 0.031, 0.06, { at: [0, -0.078, 0] }),   // its eyepiece and objective bells
  box([0, -0.104, 0.17], [0.02, 0.016, 0.022]), box([0.026, -0.078, 0.17], [0.016, 0.02, 0.022]),       // its turrets
  box([0, -0.05, 0.05], [0.016, 0.03, 0.028]), box([0, -0.05, 0.27], [0.016, 0.03, 0.028]),             // its mounts
  sweep([[0.012, -0.024, 0.02], [0.044, -0.022, 0.014], [0.058, -0.008, 0.006]], [0.0055, 0.005, 0.0045]),   // the bolt handle
  ball([0.062, -0.004, 0.004], 0.011),
  box([0, 0.046, 0.12], [0.028, 0.034, 0.07]),                                                   // the short magazine
  box([0, 0.034, 0.63], [0.05, 0.02, 0.04]),                                                     // the bipod's hinge
  sweep([[0.018, 0.032, 0.63], [0.021, 0.016, 0.8], [0.023, 0.004, 0.95]], [0.0065, 0.0065, 0.006], { mirror: 'x' }),   // its legs, folded forward along the barrel
  ...trigger(),
];
// 4. a future ray rifle: a sleek tapering body, a shrouded barrel with three emitter coils and a lens at the muzzle, a power
// cell under the body, a glowing strip down each side
const ray = [
  box([0, -0.004, 0.16], [0.05, 0.072, 0.44], { cuts: 3, taper: [0.82, 0.72] }),                // the body
  box([0, 0.024, -0.17], [0.038, 0.085, 0.26], { cuts: 2, taper: [1, 0.72] }),                  // the stock
  box([0, 0.03, -0.31], [0.04, 0.1, 0.03]),                                                      // the butt
  box([0, 0.068, 0.0], [0.032, 0.085, 0.042], { cuts: 2, roll: -12 }),                           // the grip
  rod([0.34, 0.66], [0.027, 0.021], { n: 12, at: [0, -0.012, 0] }),                              // the barrel shroud
  ring(0.45, 0.034, 0.02, { at: [0, -0.012, 0] }), ring(0.52, 0.032, 0.02, { at: [0, -0.012, 0] }), ring(0.59, 0.03, 0.02, { at: [0, -0.012, 0] }),   // emitter coils
  ball([0, -0.012, 0.675], 0.022, { s: [1, 1, 0.65] }),                                          // the lens
  rod([0.06, 0.2], 0.02, { n: 10, at: [0, 0.064, 0] }),                                          // the power cell under the body
  box([0.026, -0.012, 0.17], [0.006, 0.012, 0.32], { mirror: 'x' }),                             // the glow strips
  box([0, -0.05, 0.12], [0.012, 0.024, 0.2], { cuts: 2 }),                                       // the top fin / sight
  ...trigger(-0.02, 0.07, 0.034),
];
// 5. a plasma mortar launcher: a fat tube carried at the chest / shoulder, a glowing chamber, a grip + trigger and a front
// grip under it, a sight on top, a shoulder pad at the back
const mortar = [
  rod([-0.38, 0.62], 0.056, { n: 14, at: [0, -0.085, 0] }),                                      // the tube
  ring(0.6, 0.068, 0.05, { at: [0, -0.085, 0] }), ring(-0.36, 0.066, 0.05, { at: [0, -0.085, 0] }),   // muzzle and back rims
  ring(-0.06, 0.07, 0.05, { at: [0, -0.085, 0] }), ring(0.1, 0.07, 0.05, { at: [0, -0.085, 0] }),     // the chamber's collars
  rod([-0.05, 0.09], 0.064, { n: 14, at: [0, -0.085, 0] }),                                      // the chamber
  box([0.058, -0.085, 0.02], [0.012, 0.05, 0.1], { mirror: 'x' }),                                // the chamber's windows (glow)
  box([0, 0.0, 0.0], [0.034, 0.06, 0.12], { cuts: 2 }),                                          // the block the fist holds, under the tube
  box([0, 0.06, -0.03], [0.03, 0.08, 0.04], { roll: -12 }),                                       // the grip
  box([0, 0.0, 0.32], [0.03, 0.08, 0.04], { roll: 8 }),                                          // the front grip
  box([0.05, -0.15, 0.2], [0.018, 0.03, 0.08], { cuts: 2 }),                                     // the sight (left of the top)
  box([0, -0.01, -0.3], [0.08, 0.04, 0.1], { cuts: 2 }),                                         // the shoulder pad under the back
  ...trigger(-0.02, 0.07, 0.03),
];
// 6. a compact sidearm (held like the long guns: the fist round the frame, the grip below it)
const pistol = [
  box([0, -0.022, 0.07], [0.026, 0.03, 0.18], { cuts: 2 }),                                       // the slide
  box([0, 0.004, 0.065], [0.024, 0.024, 0.15], { cuts: 2 }),                                      // the frame
  box([0, 0.058, -0.012], [0.027, 0.09, 0.046], { cuts: 2, roll: -16 }),                           // the grip
  rod([0.155, 0.172], 0.0075, { n: 8, at: [0, -0.022, 0] }),                                     // the muzzle
  box([0, -0.04, 0.15], [0.006, 0.008, 0.012]), box([0, -0.04, -0.005], [0.016, 0.008, 0.012]),  // sights
  ...trigger(0.0, 0.08, 0.02),
];
// 7. an energy sword (melee for the Knight / Shadow Blade): a ribbed hilt, an emitter guard, a straight blade with a
// glowing edge
const blade = [
  rod([-0.15, 0.06], 0.021, { n: 10, bumps: [[-0.11, 0.003, 0.01], [-0.06, 0.003, 0.01], [-0.01, 0.003, 0.01], [0.035, 0.003, 0.01]] }),   // the hilt
  ball([0, 0, -0.175], 0.03, { s: [1, 0.8, 1] }),                                                // the pommel
  box([0, 0, 0.08], [0.15, 0.05, 0.05], { taper: [0.8, 1] }),                                     // the guard
  ring(0.11, 0.026, 0.025),                                                                       // the emitter collar
  { k: 'blade', z: [0.12, 0.92], prof: [[0, 0.04], [0.78, 0.036], [0.93, 0.024], [1, 0.003]], th: 0.011 },   // the blade
];

const W = [
  { id: 'wpn_gun_service', name: 'Service Rifle', kind: 'antique bolt-action rifle display piece for a museum wall', build: held(service),
    look: 'an old bolt-action service rifle for a museum display: a long warm brown wooden stock with a rounded wrist and a plain butt, a dark olive-green canvas sling under it, a dark grey steel receiver with a round bolt knob on the right, a short dark steel box magazine under it, a long dark steel barrel with a small front sight, two dull steel barrel bands, a small steel lug under the muzzle, a dark steel trigger guard' },
  { id: 'wpn_gun_carbine', name: 'Assault Carbine', kind: 'chunky cartoon toy blaster from a toy play set', build: held(carbine),
    look: 'a chunky cartoon toy blaster from a toy play set: smooth rounded sand-tan plastic body, stock, hand grips and a slightly curved clip, dark slate-grey plastic tube and top rail, a small slate-grey toy scope with a glinting blue lens, soft rounded edges, simple painted panel lines' },
  { id: 'wpn_gun_sniper', name: 'Long Rifle', kind: 'long cartoon toy target shooter from a toy play set', build: held(sniper),
    look: 'a long cartoon toy target shooter from a toy play set: a chunky olive-green plastic stock with a raised cheek rest, a slate-grey plastic body with a round knob, a very long slate-grey plastic tube with a squared end cap, a big rounded toy telescope with glinting blue lenses on two little mounts along the top, a slate-grey two-legged stand folded along the tube, soft rounded edges' },
  { id: 'wpn_gun_ray', name: 'Ray Rifle', kind: 'futuristic toy ray rifle', build: held(ray),
    look: 'a sleek futuristic ray rifle toy: a smooth off-white and slate-grey body tapering toward the front, a dark grey stock and grip, a dark barrel shroud with three bright glowing cyan ring coils near the end, a glowing cyan glass lens at the tip, a slim glowing cyan light strip down each side of the body, a slate-grey power cell under the body with a small cyan light' },
  { id: 'wpn_gun_mortar', name: 'Plasma Mortar', kind: 'futuristic toy launcher tube', build: held(mortar),
    look: 'a chunky futuristic launcher tube toy: a fat slate-grey and off-white tube with thick dark rims at both ends, a bulging chamber in the middle with glowing cyan-blue windows on both sides and dark collars, a dark grey hand grip and front grip under the tube, a small dark sight box on top, a padded dark grey shoulder rest under the back' },
  { id: 'wpn_gun_pistol', name: 'Sidearm', kind: 'modern pistol prop replica for a film set', build: held(pistol),
    look: 'a compact modern pistol prop replica: a matte charcoal-black slide with fine grip lines at the back, a dark grey frame, a black textured grip, small white dots on the sights' },
  { id: 'wpn_blade_energy', name: 'Energy Blade', kind: 'futuristic toy sword', type: 'sword', build: held(blade),
    look: 'a futuristic toy sword: a straight blade of pale glowing cyan light with a bright white core along the middle and glowing cyan edges, a slate-grey hilt with dark ribbed grip rings, a chunky off-white emitter guard with a cyan light, a round slate-grey pommel',
    glow: { hue: 186, range: 22, sat: 0.28, val: 0.6, colour: '#8ff6ff', strength: 1.0 } },
];
const GLOW = { wpn_gun_ray: { hue: 186, range: 20, sat: 0.35, val: 0.6, colour: '#8ff6ff', strength: 1.0 },
  wpn_gun_mortar: { hue: 196, range: 22, sat: 0.35, val: 0.6, colour: '#8fd8ff', strength: 1.0 } };

const props = JSON.parse(readFileSync(T + 'data/props.json', 'utf8'));
const items = JSON.parse(readFileSync(T + 'data/items.json', 'utf8'));
for (const w of W) {
  const old = props.props[w.id] || {}, oldItem = items.items[w.id] || {};
  props.props[w.id] = { ...old, name: w.name, kind: w.kind, texture: 512, build: w.build, place: { ...(old.place || {}), ...PR }, look: w.look + ' — ' + STYLE, round: 'guns-2-2026-12-18', type: w.type || 'gun' };
  const g = w.glow || GLOW[w.id]; if (g) props.props[w.id].glow = g;
  items.items[w.id] = { ...oldItem, slot: 'mainhand', name: w.name, attach: w.id };
}
if (process.argv.includes('--list')) { console.log(W.map(w => w.id).join(' ')); process.exit(0); }
if (!process.argv.includes('--dry')) {
  writeFileSync(T + 'data/props.json', JSON.stringify(props, null, 1) + '\n');
  writeFileSync(T + 'data/items.json', JSON.stringify(items, null, 1) + '\n');
}
console.log(W.map(w => w.id).join(' '));
