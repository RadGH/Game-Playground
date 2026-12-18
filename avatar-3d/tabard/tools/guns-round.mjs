// Guns round (2026-12-17, Crownmarch R5 — owner D1: "new models for the futuristic ages", the gunpowder ages first): the
// first firearms as Tabard held items, built and painted the weapons-round way (WORKFLOW §2j, §2g): pieces for
// tb_prop.py held_piece, a Codex look, held in the right fist like the crossbows (+z = the muzzle, -Y = the top), so the
// crossbow's shoot clip aims them (js/anims-catalog.js weaponKind: musket / rifle / gun → crossbow).
//   node avatar-3d/tabard/tools/guns-round.mjs [--dry]      then tools/build-props.sh <ids>, paint.mjs prop <id>, tools/bake-props.sh <ids>
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const T = fileURLToPath(new URL('../', import.meta.url));
const rod = (z, r, o = {}) => ({ k: 'rod', z, r, n: 8, ...o });
const ball = (c, r, o = {}) => ({ k: 'ball', c, r, ...o });
const box = (c, s, o = {}) => ({ k: 'box', c, s, ...o });
const sweep = (pts, r, o = {}) => ({ k: 'sweep', pts, r, n: 6, ...o });
const ring = (z, Rr, h, o = {}) => ({ k: 'ring', z, R: Rr, h, ...o });
const STYLE = 'chunky stylized hand-painted fantasy MMO prop, bold readable shapes, painted light and shade with crisp edge highlights';
const PR = { anchor: 'grip', grip: 'palm_r' };
const held = pieces => ({ shape: 'held', pieces });

/**
 * A long gun along +z: the fist closes round the wrist of the stock at the origin; the butt reaches back to the shoulder
 * (z < 0, deeper below), the fore-stock carries the barrel forward on top (-Y), a lock on the right (+x), a trigger and
 * its guard under the wrist (+Y), a ramrod under the barrel, barrel bands.
 *   o: { butt (m behind the fist), fore (fore-stock's end), muzzle (barrel's end), br (barrel radius), bands, scope }
 */
const gunParts = o => {
  const { butt = 0.36, fore = 0.62, muzzle = 0.98, br = 0.014, bands = [0.36, 0.72], scope = null, bayonet = false } = o;
  const top = -0.018;                                                                       // the barrel's axis (sunk into the wood's top)
  const p = [
    box([0, 0.012, 0.0], [0.034, 0.046, 0.14], { cuts: 2 }),                                 // the wrist the fist holds
    box([0, 0.022, -butt / 2 - 0.05], [0.038, 0.082, butt], { cuts: 3, taper: [0.7, 1.0] }), // the butt, deeper toward the shoulder
    box([0, 0.006, (0.06 + fore) / 2], [0.034, 0.04, fore - 0.06], { cuts: 3 }),            // the fore-stock under the barrel
    rod([0.04, muzzle], br, { n: 10, at: [0, top, 0] }),                                     // the barrel
    ring(muzzle - 0.012, br * 1.35, 0.024, { at: [0, top, 0] }),                             // the muzzle's ring
    box([0.024, -0.008, 0.07], [0.012, 0.034, 0.1]),                                         // the lock plate (right side)
    sweep([[0.03, -0.02, 0.04], [0.034, -0.048, 0.055], [0.031, -0.056, 0.08]], [0.007, 0.006, 0.005]),   // the hammer
    sweep([[0, 0.036, -0.045], [0, 0.064, -0.005], [0, 0.064, 0.03], [0, 0.036, 0.06]], [0.005, 0.005, 0.005, 0.005]),   // the trigger guard
    sweep([[0, 0.034, 0.005], [0, 0.05, 0.012]], [0.004, 0.003]),                            // the trigger
    rod([0.12, fore - 0.02], 0.0045, { n: 6, at: [0, 0.024, 0] }),                         // the ramrod, in the fore-stock's foot
    box([0, 0.022, -butt - 0.045], [0.042, 0.086, 0.016]),                                   // the butt plate
    ...bands.map(z => ring(z, 0.03, 0.016)),
  ];
  if (scope) p.push(rod([scope[0], scope[1]], 0.012, { n: 10, at: [0, top - 0.032, 0] }), ring(scope[0] + 0.01, 0.016, 0.02, { at: [0, top - 0.032, 0] }), ring(scope[1] - 0.01, 0.017, 0.022, { at: [0, top - 0.032, 0] }),
    box([0, top - 0.017, scope[0] + 0.08], [0.012, 0.03, 0.024]), box([0, top - 0.017, scope[1] - 0.08], [0.012, 0.03, 0.024]));
  if (bayonet) p.push({ k: 'blade', z: [muzzle - 0.03, muzzle + 0.3], prof: [[0, 0.012], [0.85, 0.01], [1, 0.002]], th: 0.008, at: [0.018, top, 0] }, ring(muzzle - 0.02, br * 1.6, 0.03, { at: [0, top, 0] }));
  return p;
};

const W = [
  { id: 'wpn_gun_musket', name: 'Lockfire Musket', type: 'gun', kind: 'antique flintlock display piece for a museum wall', build: held(gunParts({ butt: 0.36, fore: 0.66, muzzle: 1.02, bands: [0.3, 0.6], bayonet: false })),
    look: 'an antique flintlock display piece for a museum wall: a long warm walnut-brown wooden stock with a curved end and a rounded wrist, a long dark iron tube with a bright polished end ring, two brass barrel bands, a brass butt plate, a dark iron lock plate on the right with a curved hammer, a brass trigger guard, a thin wooden ramrod under the barrel' },
  { id: 'wpn_gun_rifle', name: 'Longsight Rifle', type: 'gun', kind: 'decorative long rifle with a brass telescope for a museum display', build: held(gunParts({ butt: 0.38, fore: 0.7, muzzle: 1.14, br: 0.012, bands: [0.4, 0.78], scope: [0.02, 0.48] })),
    look: 'a long target rifle for display: a dark red-brown polished stock with a cheek rest, a long slim blued-steel barrel, a long brass telescope sight on two small brass mounts along the top, steel barrel bands, a steel lock plate on the right with a hammer, a steel trigger guard, a brass butt plate' },
];

const props = JSON.parse(readFileSync(T + 'data/props.json', 'utf8'));
const items = JSON.parse(readFileSync(T + 'data/items.json', 'utf8'));
for (const w of W) {
  const old = props.props[w.id] || {}, oldItem = items.items[w.id] || {};
  props.props[w.id] = { ...old, name: w.name, kind: w.kind, texture: 512, build: w.build, place: { ...(old.place || {}), ...PR }, look: w.look + ' — ' + STYLE, round: 'guns-2026-12-17', type: w.type };
  items.items[w.id] = { ...oldItem, slot: 'mainhand', name: w.name, attach: w.id };
}
if (!process.argv.includes('--dry')) {
  writeFileSync(T + 'data/props.json', JSON.stringify(props, null, 1) + '\n');
  writeFileSync(T + 'data/items.json', JSON.stringify(items, null, 1) + '\n');
}
console.log(W.map(w => w.id).join(' '));
