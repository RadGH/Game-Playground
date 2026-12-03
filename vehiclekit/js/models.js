// Vehicle Kit â€” the vehicles as part lists (PURE: no three.js). Each builder writes its body into a js/geo.js builder and
// returns its sockets (seats with hand / foot points for the Tabard driving poses, hitch, implement mount, pet seat, bed
// slots, lamps, wheels) and its moving parts. js/kit.js turns the result into three.js meshes.
//
//   VEHICLES / IMPLEMENTS            the ids this file builds
//   buildBody(id, g) â†’ { sockets, wheels: [{ name, at, r, width, kind, steer, side }], movers: [{ name, at, kind, â€¦ }],
//                        dims: { length, width, height } }
//   buildWheel(kind, r, width, g)    one wheel at the origin, axle along x (car Â· truck Â· tractor_rear Â· tractor_front Â·
//                                    bike Â· trailer Â· spare); a 'truck_dual' is two tyres side by side
//   buildMover(id, name, g)          a moving part at its own origin (tiller rotor, harvester reel, steering wheel, crank)
//
// Model space: metres, y up, the ground at y = 0, +z = the front, +x = the vehicle's LEFT side (the driver sits on the
// left: an inland valley that drives on the right). The origin is the middle of the footprint (trailers: the middle of
// the bed; implements: the point that sits on the tractor's mount). Sized against a 1.8 m person (lessons rules 21 / 84).

export const VEHICLES = Object.freeze(['bicycle', 'hatchback', 'pickup', 'jeep', 'boxtruck', 'tractor_red', 'tractor_cab', 'trailer', 'livestock_trailer']);
export const IMPLEMENTS = Object.freeze(['tiller', 'wide_tiller', 'seeder', 'waterer', 'harvester', 'mower', 'log_grapple', 'snow_plough']);

const P = { paint: 'paint', trim: 'trim' };
const DARK = [0.62, 0.6, 0.58];          // tint: shadowed undersides
const r3 = v => v.map(x => Math.round(x * 1000) / 1000);

// ------------------------------------------------------------------ small shared pieces
function roundLamp(g, at, r, { back = false, cell = 'headlamp', ring = true } = {}) {
  const rot = back ? [0, Math.PI, 0] : null, s = back ? -1 : 1;
  if (ring) g.part('lamp ring').cyl({ r: r + 0.025, len: 0.07, axis: 'z', at: [at[0], at[1], at[2] - s * 0.02], cell: 'chrome', caps: false, segs: 10 });
  g.part('lamp').disc({ r, axis: 'z', at: [at[0], at[1], at[2] + s * 0.016], rot, cell, segs: 10 });
}
function sideArch(g, x, zc, yc, ra, side) {
  // the dark wheel-well shadow on the body side above a wheel (a half disc)
  const pts = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; pts.push([x, yc + Math.sin(a) * ra, zc + Math.cos(a) * ra]); }
  g.part('wheel arch').flat(pts, { cell: 'rubber', facing: [side, 0, 0] });
}
function plate(g, at, back) { g.part('number plate').flat(back ? [[at[0] + 0.2, at[1] - 0.06, at[2]], [at[0] - 0.2, at[1] - 0.06, at[2]], [at[0] - 0.2, at[1] + 0.06, at[2]], [at[0] + 0.2, at[1] + 0.06, at[2]]] : [[at[0] - 0.2, at[1] - 0.06, at[2]], [at[0] + 0.2, at[1] - 0.06, at[2]], [at[0] + 0.2, at[1] + 0.06, at[2]], [at[0] - 0.2, at[1] + 0.06, at[2]]], { cell: 'plate', facing: [0, 0, back ? -1 : 1] }); }
function mirror(g, x, y, z) { g.part('mirror').tube([x * 0.97, y - 0.05, z], [x * 1.08, y + 0.05, z + 0.02], 0.012, { cell: 'chrome', segs: 4 }); g.part('mirror').box({ size: [0.04, 0.1, 0.14], at: [x * 1.1, y + 0.08, z + 0.02], cell: 'chrome' }); }
function bench(g, x0, x1, y, z, { back = 0.5, cell = 'seat', depth = 0.48 } = {}) {
  const w = x1 - x0, cx = (x0 + x1) / 2;
  g.part('seat').box({ size: [w, 0.14, depth], at: [cx, y + 0.07, z], cell });
  g.part('seat back').box({ size: [w, back, 0.12], at: [cx, y + 0.14 + back / 2, z - depth / 2 + 0.04], rot: [-0.18, 0, 0], cell });
}
function wheelAt(list, name, at, r, width, kind, steer = false) { list.push({ name, at: r3(at), r, width, kind, steer, side: at[0] >= 0 ? 1 : -1 }); }
function seat(at, pose, extra = {}) { return { at: r3(at), yaw: 0, pose, ...extra }; }
function gridSlots(cx, y, z0, z1, xs, rows, layers = 1, h = 0.36) {
  const out = []; for (let l = 0; l < layers; l++) for (let r = 0; r < rows; r++) for (const x of xs) out.push(r3([cx + x, y + l * h, z0 + (z1 - z0) * (rows === 1 ? 0.5 : r / (rows - 1))]));
  return out;
}
/** the lower body + glasshouse of a closed car, side profile extruded across with a rounded bevel */
function carShell(g, o) {
  const { L, W, sill, belt, nose = belt - 0.05, tail = belt, front = L / 2, back = -L / 2 } = o;
  g.part('body').prism({ plane: 'zy', depth: W, bevel: 0.07, role: P.paint, cell: 'paint_worn', capCell: 'paint',
    profile: [[back, sill + 0.12], [back + 0.08, sill], [front - 0.12, sill], [front, sill + 0.14], [front, nose - 0.05], [front - 0.14, nose], [back + 0.1, tail], [back, tail - 0.08]] });
}
function glasshouse(g, o) {
  const { W, belt, roof, zb, zf, run, rrun, roofRole = P.trim } = o;
  // a trapezoid cab: windscreen on edge 1, rear window on edge 3 (glass), roof on edge 2
  g.part('cab').prism({ plane: 'zy', depth: W - 0.14, bevel: 0.1, role: roofRole, cell: 'paint', capCell: 'paint', sideCells: { 1: 'glass', 3: 'glass' },
    profile: [[zb, belt], [zf, belt], [zf - run, roof], [zb + rrun, roof]] });
  // side windows (both sides), split by a pillar
  const hx = (W - 0.14) / 2 + 0.004, y0 = belt + 0.08, y1 = roof - 0.12;
  const zf0 = zf - 0.18, zf1 = zf - run * ((y1 - belt) / (roof - belt)) - 0.1, zb0 = zb + 0.18, zb1 = zb + rrun * ((y1 - belt) / (roof - belt)) + 0.1;
  for (const s of [1, -1]) {
    const pts = [[s * hx, y0, zb0], [s * hx, y0, zf0], [s * hx, y1, zf1], [s * hx, y1, zb1]];
    g.part('side window').flat(pts, { cell: 'glass', facing: [s, 0, 0] });
    if (o.pillar != null) g.part('pillar').flat([[s * (hx + 0.002), y0, o.pillar - 0.05], [s * (hx + 0.002), y0, o.pillar + 0.05], [s * (hx + 0.002), y1, o.pillar + 0.05], [s * (hx + 0.002), y1, o.pillar - 0.05]], { cell: 'paint', role: P.paint, facing: [s, 0, 0] });
  }
}
function carWheels(list, zf, zr, track, r, width, kind = 'car', dualRear = false) {
  for (const s of [1, -1]) { wheelAt(list, s > 0 ? 'wheel_fl' : 'wheel_fr', [s * track / 2, r, zf], r, width, kind, true); wheelAt(list, s > 0 ? 'wheel_rl' : 'wheel_rr', [s * track / 2, r, zr], r, width, dualRear ? 'truck_dual' : kind); }
}
function steeringWheel(movers, at, tilt, R = 0.19) { movers.push({ name: 'steering', kind: 'steering_wheel', at: r3(at), tilt, R }); }

// ------------------------------------------------------------------ the vehicles
const BUILD = {
  bicycle(g) {
    const R = [0, 0.34, -0.525], BB = [0, 0.3, -0.06], S = [0, 0.86, -0.2], H1 = [0, 0.93, 0.31], H2 = [0, 0.72, 0.35], F = [0, 0.34, 0.525];
    const tube = (a, b, r = 0.018, cell = 'paint') => g.part('frame').tube(a, b, r, { cell, role: cell === 'paint' ? P.paint : null, segs: 6 });
    tube(BB, S); tube(S, H1); tube(H2, BB, 0.021); tube(H2, H1, 0.024);
    for (const x of [0.055, -0.055]) { tube([x, R[1], R[2]], [x * 0.4, BB[1], BB[2]], 0.012); tube([x, R[1], R[2]], [x * 0.4, S[1] - 0.03, S[2]], 0.011); tube([x * 0.5, H2[1], H2[2]], [x, F[1], F[2]], 0.014); }
    g.part('stem').tube(H1, [0, 1.02, 0.27], 0.016, { cell: 'chrome' });
    g.part('handlebar').tube([-0.28, 1.02, 0.25], [0.28, 1.02, 0.25], 0.013, { cell: 'chrome' });
    for (const s of [1, -1]) g.part('grip').cyl({ r: 0.02, len: 0.11, axis: 'x', at: [s * 0.25, 1.02, 0.25], cell: 'rubber', segs: 6 });
    g.part('seat post').tube(S, [0, 0.96, -0.235], 0.013, { cell: 'chrome' });
    g.part('saddle').prism({ plane: 'xz', depth: 0.06, bevel: 0.015, at: [0, 0.99, 0], cell: 'seat', profile: [[-0.09, -0.33], [0.09, -0.33], [0.1, -0.24], [0.025, -0.12], [-0.025, -0.12], [-0.1, -0.24]] });
    for (const s of [1, -1]) g.part('saddle spring').cyl({ r: 0.015, len: 0.06, axis: 'y', at: [s * 0.05, 0.94, -0.3], cell: 'chrome', segs: 5 });
    g.part('chain guard').flat([[0.07, 0.25, -0.5], [0.07, 0.25, 0.04], [0.07, 0.4, 0.04], [0.07, 0.36, -0.5]], { cell: 'paint', role: P.trim, facing: [1, 0, 0], both: true });
    g.part('chain ring').disc({ r: 0.1, axis: 'x', at: [0.065, BB[1], BB[2]], cell: 'rim', both: true, segs: 10 });
    for (const s of [1, -1]) {
      const p = [s * 0.12, BB[1] - s * 0.13 * 0.6, BB[2] + s * 0.13 * 0.8];
      g.part('crank').tube([s * 0.07, BB[1], BB[2]], p, 0.012, { cell: 'chrome', segs: 4 });
      g.part('pedal').box({ size: [0.09, 0.025, 0.06], at: [s * 0.16, p[1], p[2]], cell: 'rubber' });
    }
    // mudguards: thin bands over each wheel
    for (const zc of [R[2], F[2]]) for (let i = 0; i < 5; i++) {
      const a0 = 0.25 + i * 0.5, a1 = a0 + 0.5, rr = 0.39;
      g.part('mudguard').flat([[-0.045, R[1] + Math.sin(a0) * rr, zc + Math.cos(a0) * rr * (zc > 0 ? 1 : -1)], [0.045, R[1] + Math.sin(a0) * rr, zc + Math.cos(a0) * rr * (zc > 0 ? 1 : -1)], [0.045, R[1] + Math.sin(a1) * rr, zc + Math.cos(a1) * rr * (zc > 0 ? 1 : -1)], [-0.045, R[1] + Math.sin(a1) * rr, zc + Math.cos(a1) * rr * (zc > 0 ? 1 : -1)]], { cell: 'paint', role: P.trim, both: true });
    }
    g.part('basket').box({ size: [0.38, 0.26, 0.3], at: [0, 1.04, 0.5], cell: 'wicker', cells: { top: 'canvas' } });
    g.part('basket strut').tube([0, 0.95, 0.38], [0, 0.95, 0.5], 0.01, { cell: 'chrome', segs: 4 });
    g.part('bell').cyl({ r: 0.028, r2: 0.012, len: 0.03, axis: 'y', at: [0.17, 1.05, 0.25], cell: 'chrome', segs: 8 });
    roundLamp(g, [0, 0.98, 0.66], 0.035);
    g.part('rear reflector').disc({ r: 0.03, axis: 'z', rot: [0, Math.PI, 0], at: [0, 0.62, -0.83], cell: 'taillamp', segs: 8 });
    const wheels = []; wheelAt(wheels, 'wheel_f', F, 0.34, 0.045, 'bike', true); wheelAt(wheels, 'wheel_r', R, 0.34, 0.045, 'bike');
    return {
      dims: { length: 1.78, width: 0.6, height: 1.17 },
      sockets: {
        seats: [seat([0, 0.99, -0.24], 'pedal', { hands: [[0.25, 1.02, 0.25], [-0.25, 1.02, 0.25]], feet: [[0.16, 0.22, 0.04], [-0.16, 0.38, -0.16]] })],
        hitch: null, mount: null, pet: null, step: null,
        bed: { kind: 'basket', at: [0, 1.0, 0.5], size: [0.38, 0.3], slots: [[0, 1.0, 0.5]] },
        lamps: { head: [[0, 0.98, 0.69]], tail: [[0, 0.62, -0.84]], reverse: [] },
      },
      wheels, movers: [{ name: 'handlebars', kind: 'handlebars', at: [0, 0.93, 0.31], steerAxis: [0, 0.93, 0.31] }, { name: 'cranks', kind: 'crank', at: r3(BB) }],
    };
  },

  hatchback(g) {
    const L = 3.8, W = 1.62, r = 0.29, sill = 0.3, belt = 0.86;
    carShell(g, { L, W, sill, belt, nose: 0.82 });
    glasshouse(g, { W, belt, roof: 1.38, zb: -1.82, zf: 0.52, run: 0.52, rrun: 0.42, pillar: -0.35 });
    g.part('grille').flat([[-0.36, 0.48, 1.903], [0.36, 0.48, 1.903], [0.36, 0.72, 1.903], [-0.36, 0.72, 1.903]], { cell: 'grille', facing: [0, 0, 1] });
    for (const s of [1, -1]) { roundLamp(g, [s * 0.58, 0.62, 1.9], 0.1); roundLamp(g, [s * 0.66, 0.42, 1.9], 0.035, { cell: 'amber', ring: false }); roundLamp(g, [s * 0.6, 0.66, -1.9], 0.07, { back: true, cell: 'taillamp' }); roundLamp(g, [s * 0.42, 0.66, -1.9], 0.04, { back: true, cell: 'reverse', ring: false }); }
    g.part('front bumper').box({ size: [W + 0.04, 0.1, 0.12], at: [0, 0.36, 1.92], cell: 'chrome' });
    g.part('rear bumper').box({ size: [W + 0.04, 0.1, 0.12], at: [0, 0.36, -1.92], cell: 'chrome' });
    plate(g, [0, 0.47, 1.985], false); plate(g, [0, 0.5, -1.985], true);
    for (const s of [1, -1]) { sideArch(g, s * (W / 2 + 0.003), 1.22, r, r + 0.07, s); sideArch(g, s * (W / 2 + 0.003), -1.18, r, r + 0.07, s); mirror(g, s * 0.8, 0.95, 0.4); }
    for (const s of [1, -1]) g.part('door').flat([[s * (W / 2 + 0.002), 0.38, -0.9], [s * (W / 2 + 0.002), 0.38, 0.4], [s * (W / 2 + 0.002), 0.84, 0.4], [s * (W / 2 + 0.002), 0.84, -0.9]], { cell: 'panel', role: P.paint, facing: [s, 0, 0] });
    g.part('trim stripe').box({ size: [W + 0.006, 0.04, 2.6], at: [0, 0.74, 0], cell: 'chrome', skip: ['top', 'bottom', 'front', 'back'] });
    const wheels = []; carWheels(wheels, 1.22, -1.18, 1.36, r, 0.18);
    const movers = []; steeringWheel(movers, [0.36, 1.05, 0.2], -1.1);
    return {
      dims: { length: 3.84, width: W, height: 1.38 },
      sockets: {
        seats: [seat([0.36, 0.62, -0.25], 'drive', { hands: [[0.52, 1.07, 0.22], [0.2, 1.07, 0.22]], feet: [[0.4, 0.35, 0.55], [0.3, 0.35, 0.55]] }),
          seat([-0.36, 0.62, -0.25], 'sit'), seat([0.36, 0.62, -1.1], 'sit'), seat([-0.36, 0.62, -1.1], 'sit')],
        hitch: [0, 0.45, -2.0], mount: null, pet: { at: [-0.36, 0.66, -0.25], yaw: Math.PI / 2, kind: 'seat' }, step: null,
        bed: { kind: 'boot', at: [0, 0.55, -1.5], size: [1.2, 0.6], slots: gridSlots(0, 0.55, -1.45, -1.45, [-0.45, -0.15, 0.15, 0.45], 1) },
        lamps: { head: [[0.58, 0.62, 1.93], [-0.58, 0.62, 1.93]], tail: [[0.6, 0.66, -1.93], [-0.6, 0.66, -1.93]], reverse: [[0.42, 0.66, -1.93], [-0.42, 0.66, -1.93]] },
      },
      wheels, movers,
    };
  },

  pickup(g) {
    const W = 1.95, r = 0.38, sill = 0.45, belt = 1.1;
    // cab + hood: one shell from the cab's back wall to the nose
    g.part('body').prism({ plane: 'zy', depth: W, bevel: 0.08, role: P.paint, cell: 'paint_worn', capCell: 'paint',
      profile: [[-0.42, sill], [2.48, sill], [2.6, sill + 0.14], [2.6, belt - 0.12], [2.46, belt - 0.04], [-0.42, belt]] });
    glasshouse(g, { W, belt, roof: 1.84, zb: -0.4, zf: 0.78, run: 0.42, rrun: 0.04 });
    // the bed: floor (wood), sides and tailgate (paint), wheel humps
    g.part('bed floor').box({ size: [1.66, 0.1, 2.06], at: [0, 0.66, -1.5], cell: 'paint', cells: { top: 'wood' }, role: P.paint, tint: DARK });
    for (const s of [1, -1]) {
      g.part('bed side').prism({ plane: 'zy', depth: 0.12, bevel: 0.03, at: [s * (W / 2 - 0.06), 0, 0], role: P.paint, cell: 'paint_worn', capCell: 'paint_worn', profile: [[-2.56, sill + 0.08], [-0.46, sill], [-0.46, belt], [-2.56, belt]] });
      g.part('bed cap').box({ size: [0.16, 0.04, 2.12], at: [s * (W / 2 - 0.06), belt + 0.02, -1.51], cell: 'chrome' });
      g.part('wheel hump').box({ size: [0.3, 0.26, 0.9], at: [s * 0.68, 0.82, -1.6], cell: 'paint', role: P.paint, tint: DARK });
      sideArch(g, s * (W / 2 + 0.004), 1.6, r, r + 0.08, s); sideArch(g, s * (W / 2 + 0.004), -1.6, r, r + 0.08, s);
      mirror(g, s * 0.98, 1.2, 0.6);
      g.part('door').flat([[s * (W / 2 + 0.002), 0.52, -0.36], [s * (W / 2 + 0.002), 0.52, 0.72], [s * (W / 2 + 0.002), 1.08, 0.72], [s * (W / 2 + 0.002), 1.08, -0.36]], { cell: 'panel', role: P.paint, facing: [s, 0, 0] });
    }
    g.part('tailgate').box({ size: [1.72, 0.52, 0.08], at: [0, 0.83, -2.52], cell: 'panel', cells: { back: 'paint_worn', top: 'chrome' }, role: P.paint });
    g.part('grille').flat([[-0.62, 0.6, 2.603], [0.62, 0.6, 2.603], [0.62, 0.92, 2.603], [-0.62, 0.92, 2.603]], { cell: 'grille', facing: [0, 0, 1] });
    for (const s of [1, -1]) { roundLamp(g, [s * 0.76, 0.78, 2.6], 0.12); roundLamp(g, [s * 0.76, 0.55, 2.6], 0.04, { cell: 'amber', ring: false }); roundLamp(g, [s * 0.86, 0.85, -2.56], 0.07, { back: true, cell: 'taillamp' }); roundLamp(g, [s * 0.86, 0.68, -2.56], 0.045, { back: true, cell: 'reverse', ring: false }); }
    g.part('front bumper').box({ size: [W + 0.1, 0.16, 0.14], at: [0, 0.45, 2.66], cell: 'chrome' });
    g.part('rear bumper').box({ size: [W + 0.04, 0.14, 0.14], at: [0, 0.48, -2.62], cell: 'chrome' });
    g.part('hitch ball').cyl({ r: 0.05, len: 0.12, axis: 'y', at: [0, 0.48, -2.78], cell: 'chrome', segs: 8 });
    g.part('hitch bar').box({ size: [0.08, 0.08, 0.2], at: [0, 0.42, -2.7], cell: 'steel' });
    plate(g, [0, 0.45, 2.735], false); plate(g, [0, 0.66, -2.565], true);
    g.part('hood ornament').box({ size: [0.04, 0.05, 0.16], at: [0, 1.11, 2.3], cell: 'chrome' });
    const wheels = []; carWheels(wheels, 1.6, -1.6, 1.6, r, 0.24);
    const movers = []; steeringWheel(movers, [0.42, 1.3, 0.38], -1.1, 0.21);
    return {
      dims: { length: 5.4, width: W, height: 1.84 },
      sockets: {
        seats: [seat([0.42, 0.95, -0.05], 'drive', { hands: [[0.6, 1.32, 0.4], [0.24, 1.32, 0.4]], feet: [[0.46, 0.55, 0.62], [0.34, 0.55, 0.62]] }), seat([-0.42, 0.95, -0.05], 'sit')],
        hitch: [0, 0.5, -2.78], mount: null, pet: { at: [0.5, 0.72, -0.9], yaw: Math.PI / 2, kind: 'bed' }, step: null,
        bed: { kind: 'bed', at: [0, 0.71, -1.5], size: [1.66, 2.06], slots: gridSlots(0, 0.71, -0.78, -2.22, [0.38, -0.38], 4) },
        lamps: { head: [[0.76, 0.78, 2.63], [-0.76, 0.78, 2.63]], tail: [[0.86, 0.85, -2.6], [-0.86, 0.85, -2.6]], reverse: [[0.86, 0.68, -2.6], [-0.86, 0.68, -2.6]] },
      },
      wheels, movers,
    };
  },

  jeep(g) {
    const W = 1.7, r = 0.38, sill = 0.55;
    // the tub (open) and a flat hood
    g.part('tub').prism({ plane: 'zy', depth: W - 0.2, bevel: 0.05, role: P.paint, cell: 'paint_worn', capCell: 'paint', profile: [[-1.78, sill + 0.06], [-1.7, sill], [0.6, sill], [0.6, 1.05], [-1.78, 1.05]] });
    g.part('tub floor').box({ size: [W - 0.36, 0.06, 2.2], at: [0, 0.68, -0.6], cell: 'steel' });
    g.part('hood').prism({ plane: 'zy', depth: 1.1, bevel: 0.06, role: P.paint, cell: 'paint', profile: [[0.55, 0.62], [1.74, 0.62], [1.8, 0.7], [1.8, 1.0], [1.72, 1.06], [0.55, 1.08]] });
    for (const s of [1, -1]) {
      g.part('front fender').box({ size: [0.32, 0.06, 1.0], at: [s * 0.7, 1.0, 1.3], cell: 'paint_worn', role: P.paint });
      g.part('fender skirt').box({ size: [0.04, 0.3, 0.5], at: [s * 0.57, 0.86, 0.75], cell: 'paint', role: P.paint, tint: DARK });
      g.part('running board').box({ size: [0.12, 0.05, 1.3], at: [s * 0.82, 0.55, -0.15], cell: 'steel' });
      sideArch(g, s * (W / 2 - 0.1 + 0.004), -1.15, r, r + 0.06, s);
      mirror(g, s * 0.78, 1.25, 0.55);
    }
    g.part('grille').flat([[-0.5, 0.66, 1.803], [0.5, 0.66, 1.803], [0.5, 0.98, 1.803], [-0.5, 0.98, 1.803]], { cell: 'grille', facing: [0, 0, 1] });
    for (const s of [1, -1]) { roundLamp(g, [s * 0.38, 0.86, 1.81], 0.1); roundLamp(g, [s * 0.7, 0.78, -1.79], 0.06, { back: true, cell: 'taillamp' }); }
    g.part('front bumper').box({ size: [W + 0.06, 0.16, 0.16], at: [0, 0.5, 1.88], cell: 'steel' });
    g.part('rear bumper').box({ size: [W - 0.1, 0.12, 0.1], at: [0, 0.52, -1.84], cell: 'steel' });
    // windscreen frame + glass, roll bar, the canvas top over the whole tub
    g.part('windscreen').flat([[-0.72, 1.06, 0.6], [0.72, 1.06, 0.6], [0.72, 1.5, 0.52], [-0.72, 1.5, 0.52]], { cell: 'glass', facing: [0, 0.2, 1], both: true });
    g.part('windscreen frame').tube([-0.75, 1.05, 0.6], [-0.75, 1.54, 0.51], 0.025, { cell: 'paint', role: P.paint }); g.part('windscreen frame').tube([0.75, 1.05, 0.6], [0.75, 1.54, 0.51], 0.025, { cell: 'paint', role: P.paint });
    g.part('windscreen frame').tube([-0.75, 1.54, 0.51], [0.75, 1.54, 0.51], 0.025, { cell: 'paint', role: P.paint });
    for (const s of [1, -1]) { g.part('roll bar').tube([s * 0.72, 1.05, -0.62], [s * 0.72, 1.78, -0.62], 0.03); g.part('roll bar').tube([s * 0.72, 1.05, -1.72], [s * 0.72, 1.78, -1.72], 0.03); }
    g.part('canvas top').prism({ plane: 'zy', depth: 1.56, bevel: 0.12, cell: 'canvas', capCell: 'canvas', tint: [0.78, 0.8, 0.66], profile: [[-1.78, 1.7], [0.5, 1.6], [0.5, 1.66], [0.4, 1.82], [-1.65, 1.86], [-1.78, 1.8]] });
    g.part('canvas back').flat([[0.74, 1.05, -1.79], [-0.74, 1.05, -1.79], [-0.74, 1.74, -1.79], [0.74, 1.74, -1.79]], { cell: 'canvas', tint: [0.78, 0.8, 0.66], facing: [0, 0, -1] });
    for (const s of [1, -1]) g.part('rolled curtain').cyl({ r: 0.07, len: 2.1, axis: 'z', at: [s * 0.78, 1.66, -0.62], cell: 'canvas', tint: [0.7, 0.72, 0.58], segs: 6 });
    // what shows inside: two front seats, the rear bench, a dash
    for (const s of [1, -1]) bench(g, s * 0.62 - 0.22, s * 0.62 + 0.22, 0.7, -0.15, { back: 0.48, cell: 'canvas' });
    bench(g, -0.6, 0.6, 0.7, -0.95, { back: 0.42, cell: 'canvas' });
    g.part('dash').box({ size: [1.3, 0.18, 0.12], at: [0, 0.98, 0.5], cell: 'dash' });
    g.part('jerry rack').box({ size: [0.3, 0.42, 0.08], at: [-0.5, 0.82, -1.84], cell: 'steel' });
    plate(g, [0, 0.62, 1.965], false);
    const wheels = []; carWheels(wheels, 1.15, -1.15, 1.42, r, 0.26);
    wheels.push({ name: 'spare', at: [0.35, 0.86, -1.95], r: 0.36, width: 0.24, kind: 'spare', steer: false, side: 0, fixed: true });
    const movers = []; steeringWheel(movers, [0.4, 1.2, 0.3], -1.15, 0.2);
    return {
      dims: { length: 3.95, width: W, height: 1.86 },
      sockets: {
        seats: [seat([0.4, 0.86, -0.18], 'drive', { hands: [[0.58, 1.22, 0.32], [0.22, 1.22, 0.32]], feet: [[0.44, 0.7, 0.4], [0.32, 0.7, 0.4]] }), seat([-0.4, 0.86, -0.18], 'sit'), seat([0.3, 0.86, -0.98], 'sit'), seat([-0.3, 0.86, -0.98], 'sit')],
        hitch: [0, 0.52, -1.98], mount: null, pet: { at: [-0.3, 0.9, -0.98], yaw: Math.PI / 2, kind: 'seat' }, step: null,
        bed: { kind: 'tub', at: [0, 0.72, -1.48], size: [1.3, 0.5], slots: gridSlots(0, 0.72, -1.48, -1.48, [-0.45, 0, 0.45], 1) },
        lamps: { head: [[0.38, 0.86, 1.84], [-0.38, 0.86, 1.84]], tail: [[0.7, 0.78, -1.82], [-0.7, 0.78, -1.82]], reverse: [] },
      },
      wheels, movers,
    };
  },

  boxtruck(g) {
    const W = 2.35, r = 0.48, sill = 0.62;
    g.part('cab').prism({ plane: 'zy', depth: W - 0.1, bevel: 0.09, role: P.paint, cell: 'paint_worn', capCell: 'paint', profile: [[1.62, sill], [3.48, sill], [3.62, sill + 0.16], [3.62, 1.3], [3.5, 1.38], [2.62, 1.42], [1.62, 1.42]] });
    glasshouse(g, { W: W - 0.1, belt: 1.42, roof: 2.5, zb: 1.64, zf: 2.62, run: 0.28, rrun: 0, roofRole: P.paint });
    g.part('box').prism({ plane: 'zy', depth: W, bevel: 0.05, role: P.trim, cell: 'paint', capCell: 'paint_worn', profile: [[-3.6, 0.98], [1.56, 0.98], [1.56, 3.22], [-3.6, 3.22]] });
    g.part('box stripe').box({ size: [W + 0.01, 0.22, 5.1], at: [0, 1.5, -1.02], cell: 'paint', role: P.paint, skip: ['top', 'bottom', 'front', 'back'] });
    g.part('roll-up door').flat([[1.05, 1.06, -3.605], [-1.05, 1.06, -3.605], [-1.05, 3.1, -3.605], [1.05, 3.1, -3.605]], { cell: 'tarp', facing: [0, 0, -1] });
    g.part('chassis').box({ size: [1.0, 0.24, 6.9], at: [0, 0.74, -0.1], cell: 'steel' });
    for (const s of [1, -1]) {
      sideArch(g, s * (W / 2 - 0.05 + 0.004), 2.25, r, r + 0.08, s);
      g.part('rear wheel box').box({ size: [0.08, 0.5, 1.2], at: [s * (W / 2 - 0.04), 0.74, -2.2], cell: 'steel', skip: ['bottom'] });
      g.part('mirror arm').tube([s * 1.1, 1.9, 2.5], [s * 1.32, 1.95, 2.55], 0.018, { cell: 'chrome', segs: 4 });
      g.part('mirror').box({ size: [0.06, 0.34, 0.16], at: [s * 1.34, 1.85, 2.55], cell: 'chrome' });
      g.part('step').box({ size: [0.2, 0.05, 0.36], at: [s * 1.12, 0.46, 2.1], cell: 'steel' });
      g.part('door').flat([[s * (W / 2 - 0.05 + 0.002), 0.7, 1.7], [s * (W / 2 - 0.05 + 0.002), 0.7, 2.6], [s * (W / 2 - 0.05 + 0.002), 1.4, 2.6], [s * (W / 2 - 0.05 + 0.002), 1.4, 1.7]], { cell: 'panel', role: P.paint, facing: [s, 0, 0] });
    }
    g.part('grille').flat([[-0.7, 0.72, 3.623], [0.7, 0.72, 3.623], [0.7, 1.22, 3.623], [-0.7, 1.22, 3.623]], { cell: 'grille', facing: [0, 0, 1] });
    for (const s of [1, -1]) { roundLamp(g, [s * 0.92, 1.0, 3.62], 0.13); roundLamp(g, [s * 1.0, 1.2, -3.6], 0.08, { back: true, cell: 'taillamp' }); roundLamp(g, [s * 0.8, 1.2, -3.6], 0.05, { back: true, cell: 'reverse', ring: false }); roundLamp(g, [s * 1.1, 3.12, 1.6], 0.04, { cell: 'amber', ring: false }); }
    g.part('front bumper').box({ size: [W + 0.06, 0.2, 0.16], at: [0, 0.55, 3.68], cell: 'chrome' });
    g.part('rear step bumper').box({ size: [W - 0.2, 0.12, 0.3], at: [0, 0.55, -3.62], cell: 'steel' });
    plate(g, [0, 0.66, 3.765], false); plate(g, [0, 0.8, -3.775], true);
    const wheels = []; carWheels(wheels, 2.25, -2.2, 1.86, r, 0.28, 'truck', true);
    const movers = []; steeringWheel(movers, [0.55, 1.75, 2.85], -0.7, 0.24);
    return {
      dims: { length: 7.42, width: W, height: 3.22 },
      sockets: {
        seats: [seat([0.55, 1.35, 2.3], 'drive', { hands: [[0.75, 1.78, 2.88], [0.35, 1.78, 2.88]], feet: [[0.6, 0.95, 3.0], [0.48, 0.95, 3.0]] }), seat([-0.55, 1.35, 2.3], 'sit')],
        hitch: null, mount: null, pet: { at: [-0.55, 1.4, 2.3], yaw: Math.PI / 2, kind: 'seat' }, step: null,
        bed: { kind: 'box', at: [0, 1.0, -1.0], size: [2.2, 5.0], slots: gridSlots(0, 1.0, 1.2, -3.2, [-0.74, 0, 0.74], 5, 2) },
        lamps: { head: [[0.92, 1.0, 3.66], [-0.92, 1.0, 3.66]], tail: [[1.0, 1.2, -3.63], [-1.0, 1.2, -3.63]], reverse: [[0.8, 1.2, -3.63], [-0.8, 1.2, -3.63]] },
      },
      wheels, movers,
    };
  },

  tractor_red(g) { return tractor(g, false); },
  tractor_cab(g) { return tractor(g, true); },

  trailer(g) { return trailerBody(g, false); },
  livestock_trailer(g) { return trailerBody(g, true); },
};

function tractor(g, cab) {
  const RZ = -0.6, RR = 0.72, FZ = 1.45, FR = 0.36;
  // hood with a rounded top (front-view outline extruded along z), radiator, engine block, grille bars
  g.part('hood').prism({ plane: 'xy', depth: 1.7, bevel: 0.05, at: [0, 0, 0.95], role: P.paint, cell: 'paint_worn', capCell: 'paint', profile: [[-0.32, 0.78], [0.32, 0.78], [0.34, 1.18], [0.24, 1.32], [-0.24, 1.32], [-0.34, 1.18]] });
  g.part('radiator').flat([[-0.27, 0.82, 1.803], [0.27, 0.82, 1.803], [0.27, 1.24, 1.803], [-0.27, 1.24, 1.803]], { cell: 'radiator', facing: [0, 0, 1] });
  g.part('radiator frame').box({ size: [0.66, 0.08, 0.06], at: [0, 1.28, 1.79], cell: 'paint', role: P.trim });
  g.part('engine').box({ size: [0.5, 0.4, 1.5], at: [0, 0.6, 0.9], cell: 'engine', role: P.paint, tint: DARK });
  g.part('cowl').prism({ plane: 'xy', depth: 0.42, bevel: 0.05, at: [0, 0, -0.05], role: P.paint, cell: 'paint', profile: [[-0.36, 0.7], [0.36, 0.7], [0.38, 1.3], [0.28, 1.46], [-0.28, 1.46], [-0.38, 1.3]] });
  g.part('transmission').box({ size: [0.6, 0.5, 1.0], at: [0, 0.68, -0.65], cell: 'engine', role: P.paint, tint: DARK });
  g.part('rear axle').cyl({ r: 0.1, len: 1.36, axis: 'x', at: [0, RR, RZ], cell: 'steel', segs: 8 });
  g.part('front axle').box({ size: [1.0, 0.12, 0.14], at: [0, FR, FZ], cell: 'steel' });
  g.part('front weight').box({ size: [0.62, 0.3, 0.2], at: [0, 0.6, 1.92], cell: 'steel', cells: { front: 'grille' } });
  g.part('exhaust').tube([0.2, 1.3, 1.25], [0.2, 2.05, 1.25], 0.04, { cell: 'steel' });
  g.part('exhaust cap').cyl({ r: 0.055, len: 0.06, axis: 'y', at: [0.2, 2.08, 1.25], cell: 'rust', segs: 8 });
  g.part('air intake').cyl({ r: 0.05, len: 0.3, axis: 'y', at: [-0.18, 1.45, 1.35], cell: 'paint', role: P.paint, segs: 8 });
  g.part('steering column').tube([0, 1.32, 0.12], [0, 1.6, -0.12], 0.03, { cell: 'steel' });
  // seat, platform, fenders (the left one is the buddy step), the linkage and drawbar
  g.part('seat stalk').tube([0, 0.95, -0.7], [0, 1.18, -0.85], 0.04, { cell: 'steel' });
  g.part('seat').box({ size: [0.46, 0.08, 0.4], at: [0, 1.22, -0.85], cell: 'seat' });
  g.part('seat back').box({ size: [0.46, 0.3, 0.07], at: [0, 1.4, -1.06], rot: [-0.25, 0, 0], cell: 'seat' });
  g.part('platform').box({ size: [1.0, 0.05, 0.7], at: [0, 0.82, -0.25], cell: 'steel', cells: { top: 'tread' } });
  for (const s of [1, -1]) {
    g.part('fender').box({ size: [0.44, 0.05, 0.92], at: [s * 0.78, 1.5, RZ], cell: 'paint_worn', role: P.paint });
    g.part('fender front').box({ size: [0.44, 0.05, 0.47], at: [s * 0.78, 1.325, RZ + 0.6], rot: [0.86, 0, 0], cell: 'paint', role: P.paint });
    g.part('fender back').box({ size: [0.44, 0.05, 0.47], at: [s * 0.78, 1.325, RZ - 0.6], rot: [-0.86, 0, 0], cell: 'paint', role: P.paint });
    g.part('fender side').box({ size: [0.04, 0.5, 1.2], at: [s * 0.55, 1.15, RZ], cell: 'paint', role: P.paint, tint: DARK });
    g.part('lower link').box({ size: [0.06, 0.06, 0.8], at: [s * 0.3, 0.5, -1.05], rot: [0.1, 0, 0], cell: 'steel' });
    roundLamp(g, [s * 0.36, 1.22, 1.55], 0.07);
  }
  roundLamp(g, [0.78, 1.42, RZ - 0.66], 0.05, { back: true, cell: 'taillamp' });
  g.part('top link').box({ size: [0.06, 0.06, 0.5], at: [0, 0.95, -1.12], rot: [-0.3, 0, 0], cell: 'steel' });
  g.part('drawbar').box({ size: [0.14, 0.06, 0.55], at: [0, 0.48, -1.1], cell: 'steel' });
  g.part('pto shield').box({ size: [0.24, 0.16, 0.14], at: [0, 0.62, -1.2], cell: 'paint', role: P.trim });
  g.part('step').box({ size: [0.24, 0.04, 0.24], at: [0.62, 0.5, 0.02], cell: 'steel', cells: { top: 'tread' } });
  if (cab) {
    for (const [x, z] of [[0.56, 0.18], [-0.56, 0.18], [0.56, -1.28], [-0.56, -1.28]]) g.part('cab post').tube([x, 1.3, z], [x, 2.42, z], 0.035, { cell: 'paint', role: P.trim });
    g.part('cab roof').prism({ plane: 'zy', depth: 1.4, bevel: 0.06, role: P.trim, cell: 'paint', profile: [[-1.38, 2.4], [0.28, 2.4], [0.3, 2.47], [0.22, 2.53], [-1.3, 2.53], [-1.38, 2.47]] });
    g.part('cab glass').flat([[-0.54, 1.45, 0.181], [0.54, 1.45, 0.181], [0.54, 2.38, 0.181], [-0.54, 2.38, 0.181]], { cell: 'glass', facing: [0, 0, 1], both: true });
    g.part('cab glass').flat([[0.54, 1.55, -1.281], [-0.54, 1.55, -1.281], [-0.54, 2.38, -1.281], [0.54, 2.38, -1.281]], { cell: 'glass', facing: [0, 0, -1], both: true });
    for (const s of [1, -1]) g.part('cab door glass').flat([[s * 0.561, 1.56, -1.25], [s * 0.561, 1.56, 0.15], [s * 0.561, 2.38, 0.15], [s * 0.561, 2.38, -1.25]], { cell: 'glass', facing: [s, 0, 0], both: true });
    g.part('roof beacon').cyl({ r: 0.06, len: 0.1, axis: 'y', at: [0.4, 2.6, -0.2], cell: 'amber', segs: 8 });
  }
  const wheels = [];
  for (const s of [1, -1]) { wheelAt(wheels, s > 0 ? 'wheel_rl' : 'wheel_rr', [s * 0.78, RR, RZ], RR, 0.38, 'tractor_rear'); wheelAt(wheels, s > 0 ? 'wheel_fl' : 'wheel_fr', [s * 0.55, FR, FZ], FR, 0.18, 'tractor_front', true); }
  const movers = []; steeringWheel(movers, [0, 1.62, -0.15], -0.75, 0.2);
  return {
    dims: { length: 3.45, width: 1.94, height: cab ? 2.66 : 2.1 },
    sockets: {
      seats: [seat([0, 1.27, -0.82], 'drive', { hands: [[0.18, 1.64, -0.1], [-0.18, 1.64, -0.1]], feet: [[0.2, 0.86, -0.1], [-0.2, 0.86, -0.1]] }),
        seat([0.78, 1.53, -0.6], 'stand', { yaw: 0, note: 'the buddy rides standing on the left fender step, a hand on the cab post / seat back' })],
      hitch: [0, 0.48, -1.38], mount: [0, 0.5, -1.38], front: [0, 0.5, 2.05], pet: { at: [0.78, 1.55, -0.6], yaw: Math.PI / 2, kind: 'fender' }, step: [0.62, 0.52, 0.02],
      bed: null,
      lamps: { head: [[0.36, 1.22, 1.58], [-0.36, 1.22, 1.58]], tail: [[0.78, 1.42, -1.29]], reverse: [] },
    },
    wheels, movers,
  };
}

function trailerBody(g, livestock) {
  const r = 0.34, AZ = -0.15, BL = livestock ? 3.0 : 2.8, BW = 1.62, floor = 0.62;
  g.part('bed floor').box({ size: [BW, 0.1, BL], at: [0, floor - 0.05, 0], cell: 'steel', cells: { top: 'wood' } });
  g.part('chassis').box({ size: [0.9, 0.14, BL + 0.2], at: [0, floor - 0.17, 0], cell: 'steel' });
  if (!livestock) {
    for (const s of [1, -1]) g.part('side board').box({ size: [0.06, 0.36, BL], at: [s * (BW / 2 - 0.03), floor + 0.18, 0], cell: 'wood', cells: { top: 'paint' }, role: null, tint: [1, 1, 1] });
    g.part('front board').box({ size: [BW, 0.36, 0.06], at: [0, floor + 0.18, BL / 2 - 0.03], cell: 'wood' });
    g.part('tail board').box({ size: [BW, 0.36, 0.06], at: [0, floor + 0.18, -BL / 2 + 0.03], cell: 'wood' });
    for (const s of [1, -1]) for (const z of [-BL / 2 + 0.03, BL / 2 - 0.03]) g.part('corner post').box({ size: [0.07, 0.4, 0.07], at: [s * (BW / 2 - 0.03), floor + 0.2, z], cell: 'paint', role: P.paint });
  } else {
    const H = 1.55;
    for (const s of [1, -1]) {
      g.part('slatted side').flat([[s * (BW / 2), floor, -BL / 2], [s * (BW / 2), floor, BL / 2], [s * (BW / 2), floor + H, BL / 2], [s * (BW / 2), floor + H, -BL / 2]], { cell: 'slats', facing: [s, 0, 0], both: true });
      g.part('top rail').box({ size: [0.08, 0.08, BL + 0.04], at: [s * (BW / 2), floor + H, 0], cell: 'paint', role: P.paint });
      for (const z of [-BL / 2, -BL / 6, BL / 6, BL / 2]) g.part('upright').box({ size: [0.07, H, 0.07], at: [s * (BW / 2), floor + H / 2, z], cell: 'paint', role: P.paint });
    }
    g.part('front wall').box({ size: [BW, H, 0.06], at: [0, floor + H / 2, BL / 2 - 0.03], cell: 'paint_worn', role: P.paint });
    g.part('ramp').box({ size: [BW - 0.06, H - 0.1, 0.07], at: [0, floor + H / 2 - 0.02, -BL / 2 - 0.04], cell: 'wood', cells: { back: 'wood', front: 'wood' } });
    g.part('ramp hinge').cyl({ r: 0.04, len: BW - 0.1, axis: 'x', at: [0, floor, -BL / 2 - 0.04], cell: 'steel', segs: 6 });
    g.part('straw').box({ size: [BW - 0.12, 0.04, BL - 0.12], at: [0, floor + 0.02, 0], cell: 'canvas', tint: [1.05, 0.95, 0.6] });
  }
  for (const s of [1, -1]) {
    g.part('mudguard').prism({ plane: 'zy', depth: 0.32, bevel: 0.03, at: [s * (BW / 2 + 0.16), 0, 0], role: P.paint, cell: 'paint_worn', profile: [[AZ - 0.42, floor + 0.05], [AZ - 0.3, floor + 0.2], [AZ + 0.3, floor + 0.2], [AZ + 0.42, floor + 0.05]] });
    roundLamp(g, [s * (BW / 2 - 0.12), floor + 0.02, -BL / 2 - 0.08], 0.05, { back: true, cell: 'taillamp' });
  }
  const TZ = BL / 2 + 1.25;
  for (const s of [1, -1]) g.part('a-frame').tube([s * 0.42, floor - 0.17, BL / 2 - 0.1], [0, 0.5, TZ - 0.1], 0.04, { cell: 'paint', role: P.paint });
  g.part('hitch eye').cyl({ r: 0.07, len: 0.06, axis: 'y', at: [0, 0.5, TZ], cell: 'steel', segs: 8 });
  g.part('jack stand').tube([0.12, 0.52, TZ - 0.5], [0.12, 0.05, TZ - 0.5], 0.025, { cell: 'steel' });
  plate(g, [0, floor - 0.12, -BL / 2 - 0.11], true);
  const wheels = []; for (const s of [1, -1]) wheelAt(wheels, s > 0 ? 'wheel_l' : 'wheel_r', [s * (BW / 2 + 0.16), r, AZ], r, 0.2, 'trailer');
  return {
    dims: { length: BL + 1.35, width: BW + 0.5, height: livestock ? floor + 1.6 : floor + 0.4 },
    sockets: {
      seats: [], hitch: null, mount: null, pet: null, step: null,
      tongue: [0, 0.5, r3([TZ])[0]], axle: [0, r, AZ],
      bed: livestock ? { kind: 'pen', at: [0, floor, 0], size: [BW - 0.1, BL - 0.1], slots: [], animals: 4 }
        : { kind: 'bed', at: [0, floor, 0], size: [BW - 0.12, BL - 0.12], slots: gridSlots(0, floor, BL / 2 - 0.35, -BL / 2 + 0.35, [0.38, -0.38], 6),
          logs: Array.from({ length: 8 }, (_, i) => r3([(i % 4 - 1.5) * 0.36, floor + 0.17 + Math.floor(i / 4) * 0.32, 0])) },
      lamps: { head: [], tail: [[BW / 2 - 0.12, floor + 0.02, -BL / 2 - 0.1], [-BW / 2 + 0.12, floor + 0.02, -BL / 2 - 0.1]], reverse: [] },
    },
    wheels, movers: [],
  };
}

// ------------------------------------------------------------------ the implements (origin = the tractor's mount point)
function frameTo(g, w, z) {
  g.part('headstock').box({ size: [0.7, 0.5, 0.1], at: [0, 0.05, -0.05], cell: 'paint', role: P.paint });
  g.part('main beam').box({ size: [w, 0.12, 0.12], at: [0, 0.0, z], cell: 'paint', role: P.paint });
  for (const s of [1, -1]) g.part('arm').tube([s * 0.3, 0, -0.08], [s * w * 0.3, 0, z], 0.035, { cell: 'paint', role: P.paint });
}
const IMPL = {
  tiller(g) { return tillerOf(g, 3.0); },
  wide_tiller(g) { return tillerOf(g, 5.0); },
  seeder(g) {
    const w = 3.0; frameTo(g, w, -0.35);
    for (const x of [-1, 0, 1]) {
      g.part('hopper').prism({ plane: 'xy', depth: 0.5, bevel: 0.03, at: [x * 1.0, 0, -0.65], role: P.paint, cell: 'hopper', capCell: 'paint', profile: [[-0.42, 0.25], [0.42, 0.25], [0.45, 0.95], [-0.45, 0.95]] });
      g.part('hopper lid').box({ size: [0.92, 0.04, 0.54], at: [x * 1.0, 0.97, -0.65], cell: 'paint', role: P.trim });
      g.part('chute').tube([x * 1.0, 0.25, -0.65], [x * 1.0, -0.25, -0.75], 0.04, { cell: 'rubber' });
    }
    g.part('seed bar').box({ size: [w, 0.1, 0.1], at: [0, -0.25, -0.75], cell: 'steel' });
    for (let i = 0; i < 9; i++) g.part('disc opener').disc({ r: 0.16, axis: 'x', at: [-1.33 + i * 0.333, -0.32, -0.8], cell: 'blade', both: true, segs: 10 });
    g.part('press roller').cyl({ r: 0.14, len: w - 0.1, axis: 'x', at: [0, -0.36, -1.15], cell: 'steel', segs: 10 });
    return implOut({ length: 1.4, width: w, height: 1.0 }, w, -1.0, []);
  },
  waterer(g) {
    const w = 3.0; frameTo(g, 1.2, -0.3);
    g.part('tank').cyl({ r: 0.55, len: 1.5, axis: 'x', at: [0, 0.32, -0.95], cell: 'galv', capCell: 'galv', segs: 14 });
    g.part('tank band').cyl({ r: 0.565, len: 0.08, axis: 'x', at: [0.4, 0.32, -0.95], cell: 'paint', role: P.paint, segs: 14 });
    g.part('tank band').cyl({ r: 0.565, len: 0.08, axis: 'x', at: [-0.4, 0.32, -0.95], cell: 'paint', role: P.paint, segs: 14 });
    g.part('filler').cyl({ r: 0.12, len: 0.12, axis: 'y', at: [0, 0.92, -0.95], cell: 'paint', role: P.trim, segs: 8 });
    g.part('spray bar').tube([-w / 2, -0.25, -1.6], [w / 2, -0.25, -1.6], 0.04, { cell: 'galv' });
    g.part('feed pipe').tube([0, -0.2, -1.4], [0, -0.25, -1.6], 0.035, { cell: 'rubber' });
    for (let i = 0; i < 7; i++) g.part('nozzle').cyl({ r: 0.03, r2: 0.012, len: 0.08, axis: 'y', rot: [Math.PI, 0, 0], at: [-1.35 + i * 0.45, -0.32, -1.6], cell: 'chrome', segs: 6 });
    for (const s of [1, -1]) g.part('stand wheel').cyl({ r: 0.2, len: 0.12, axis: 'x', at: [s * 0.82, -0.3, -1.1], cell: 'tread', capCell: 'rim', segs: 10 });
    return implOut({ length: 1.75, width: w, height: 0.95 }, w, -1.6, []);
  },
  harvester(g) {
    const w = 3.0;
    g.part('drawbar').tube([0, 0, 0], [0.9, -0.05, -1.1], 0.06, { cell: 'paint', role: P.paint });
    g.part('body').prism({ plane: 'zy', depth: 1.5, bevel: 0.08, at: [0.75, 0, 0], role: P.paint, cell: 'paint_worn', capCell: 'paint', profile: [[-3.0, -0.2], [-1.1, -0.2], [-1.1, 1.3], [-1.6, 1.75], [-3.0, 1.75]] });
    g.part('header').prism({ plane: 'zy', depth: w, bevel: 0.03, at: [0, 0, 0], role: P.paint, cell: 'paint_worn', capCell: 'paint', profile: [[-1.5, -0.38], [-0.85, -0.38], [-0.95, -0.15], [-1.45, 0.35], [-1.6, 0.35], [-1.6, -0.3]] });
    g.part('cutter bar').box({ size: [w, 0.05, 0.12], at: [0, -0.38, -0.82], cell: 'tines' });
    g.part('reel arm').tube([1.45, 0.4, -1.4], [1.45, 0.25, -0.75], 0.03); g.part('reel arm').tube([-1.45, 0.4, -1.4], [-1.45, 0.25, -0.75], 0.03);
    g.part('chute').tube([1.5, 1.4, -2.0], [2.2, 1.75, -1.6], 0.12, { cell: 'paint', role: P.paint });
    g.part('chute').tube([2.2, 1.75, -1.6], [2.4, 1.6, -1.2], 0.11, { cell: 'paint', role: P.paint });
    g.part('hopper top').box({ size: [1.5, 0.06, 1.4], at: [0.75, 1.78, -2.3], cell: 'hopper', role: P.paint });
    for (const s of [1, -1]) g.part('axle').box({ size: [0.1, 0.1, 0.1], at: [0.75 + s * 0.85, 0.0, -2.2], cell: 'steel' });
    const out = implOut({ length: 3.1, width: w, height: 1.8 }, w, -0.82, [{ name: 'reel', kind: 'reel', at: [0, 0.25, -0.75], r: 0.38, len: w - 0.1 }]);
    out.wheels = [{ name: 'wheel_l', at: [1.62, -0.1, -2.2], r: 0.4, width: 0.22, kind: 'trailer', steer: false, side: 1, groundY: 0.4 }, { name: 'wheel_r', at: [-0.12, -0.1, -2.2], r: 0.4, width: 0.22, kind: 'trailer', steer: false, side: -1, groundY: 0.4 }];
    out.sockets.hopper = { at: [0.75, 1.0, -2.3], items: 200 };
    return out;
  },
  mower(g) {
    const w = 3.0; frameTo(g, 1.4, -0.3);
    g.part('deck').prism({ plane: 'xy', depth: 1.1, bevel: 0.06, at: [0, 0, -0.95], role: P.paint, cell: 'paint_worn', capCell: 'paint', profile: [[-w / 2, -0.38], [w / 2, -0.38], [w / 2, -0.12], [w / 2 - 0.15, 0.02], [-w / 2 + 0.15, 0.02], [-w / 2, -0.12]] });
    g.part('skirt').box({ size: [w, 0.1, 0.04], at: [0, -0.42, -0.4], cell: 'rubber' });
    g.part('guard').box({ size: [0.5, 0.1, 0.3], at: [0, 0.07, -0.6], cell: 'paint', role: P.trim });
    g.part('roller').cyl({ r: 0.1, len: w - 0.2, axis: 'x', at: [0, -0.4, -1.55], cell: 'steel', segs: 8 });
    for (let i = 0; i < 3; i++) g.part('spindle cover').cyl({ r: 0.2, len: 0.06, axis: 'y', at: [-1 + i, 0.04, -0.95], cell: 'paint', role: P.trim, segs: 10 });
    return implOut({ length: 1.7, width: w, height: 0.5 }, w, -0.95, []);
  },
  log_grapple(g) {
    frameTo(g, 1.2, -0.25);
    g.part('mast').box({ size: [0.2, 1.5, 0.2], at: [0, 0.7, -0.4], cell: 'paint', role: P.paint });
    g.part('boom').box({ size: [0.16, 0.16, 1.6], at: [0, 1.45, -1.1], rot: [-0.2, 0, 0], cell: 'paint', role: P.paint });
    g.part('ram').tube([0, 0.6, -0.45], [0, 1.25, -1.0], 0.05, { cell: 'chrome' });
    g.part('rotator').cyl({ r: 0.08, len: 0.16, axis: 'y', at: [0, 1.2, -1.85], cell: 'steel', segs: 8 });
    for (const s of [1, -1]) { g.part('claw').tube([0, 1.1, -1.85], [s * 0.35, 0.7, -1.85], 0.04, { cell: 'steel' }); g.part('claw').tube([s * 0.35, 0.7, -1.85], [s * 0.2, 0.35, -1.85], 0.04, { cell: 'steel' }); }
    g.part('log cradle').box({ size: [1.3, 0.08, 0.5], at: [0, -0.05, -0.75], cell: 'steel' });
    for (const s of [1, -1]) g.part('cradle stake').box({ size: [0.06, 0.6, 0.06], at: [s * 0.62, 0.25, -0.75], cell: 'paint', role: P.paint });
    const out = implOut({ length: 2.0, width: 1.4, height: 1.8 }, 0, -0.75, []);
    out.sockets.logs = [[-0.3, 0.12, -0.75], [0.3, 0.12, -0.75], [0, 0.4, -0.75], [0, 0.12, -0.75]].map(r3);
    return out;
  },
  snow_plough(g) {
    const w = 2.6;
    g.part('push frame').box({ size: [0.6, 0.12, 0.5], at: [0, 0, 0.25], cell: 'steel' });
    for (const s of [1, -1]) g.part('push arm').tube([s * 0.25, 0, 0.0], [s * 0.6, -0.1, 0.55], 0.04, { cell: 'paint', role: P.paint });
    g.part('blade').prism({ plane: 'zy', depth: w, bevel: 0.02, at: [0, 0, 0], rot: [0, 0.35, 0], role: P.paint, cell: 'blade', capCell: 'paint', profile: [[0.7, -0.45], [0.95, -0.45], [0.82, -0.1], [0.72, 0.25], [0.6, 0.35], [0.56, 0.3], [0.68, 0.0]] });
    g.part('cutting edge').box({ size: [w, 0.06, 0.04], at: [0, -0.44, 0.92], rot: [0, 0.35, 0], cell: 'blade' });
    for (const s of [1, -1]) g.part('marker rod').tube([s * w * 0.47 * Math.cos(0.35), 0.2, 0.8 - s * w * 0.47 * Math.sin(0.35)], [s * w * 0.47 * Math.cos(0.35), 1.0, 0.8 - s * w * 0.47 * Math.sin(0.35)], 0.012, { cell: 'amber' });
    const out = implOut({ length: 1.1, width: w, height: 0.8 }, w, 0.8, []);
    out.sockets.front = true;
    return out;
  },
};
function tillerOf(g, w) {
  frameTo(g, w, -0.35);
  g.part('hood').prism({ plane: 'zy', depth: w, bevel: 0.04, at: [0, 0, 0], role: P.paint, cell: 'paint_worn', capCell: 'paint', profile: [[-1.15, -0.25], [-1.02, 0.12], [-0.78, 0.25], [-0.5, 0.25], [-0.36, 0.05], [-0.36, -0.15]] });
  g.part('trailing board').box({ size: [w - 0.05, 0.3, 0.04], at: [0, -0.3, -1.12], rot: [0.3, 0, 0], cell: 'blade' });
  for (const s of [1, -1]) g.part('side skid').box({ size: [0.04, 0.4, 0.8], at: [s * (w / 2 - 0.02), -0.25, -0.75], cell: 'blade', role: null });
  g.part('gearbox').box({ size: [0.3, 0.3, 0.3], at: [0, 0.36, -0.55], cell: 'paint', role: P.trim });
  return implOut({ length: 1.25, width: w, height: 0.65 }, w, -0.75, [{ name: 'rotor', kind: 'rotor', at: [0, -0.28, -0.75], r: 0.27, len: w - 0.12 }]);
}
function implOut(dims, workWidth, workZ, movers) {
  return {
    dims, wheels: [], movers,
    sockets: { seats: [], hitch: null, mount: null, pet: null, step: null, bed: null, tongue: [0, 0, 0], bar: { z: workZ, width: workWidth }, lamps: { head: [], tail: [], reverse: [] } },
  };
}

/** Build one vehicle's or implement's body into `g`. */
export function buildBody(id, g) {
  const fn = BUILD[id] || IMPL[id];
  if (!fn) throw new Error(`Vehicle Kit: no model "${id}"`);
  const out = fn(g);
  out.implement = !!IMPL[id];
  return out;
}

/** One wheel at the origin, axle along x (the outer face is +x; the kit mirrors it for right-hand wheels). */
export function buildWheel(kind, r, width, g) {
  if (kind === 'bike') {
    g.part('tyre').torus({ R: r - 0.02, r: 0.022, axis: 'x', segs: 18, tube: 4, cell: 'rubber' });
    g.part('spokes').disc({ r: r - 0.015, axis: 'x', cell: 'spokes', both: true, segs: 16 });
    g.part('hub').cyl({ r: 0.025, len: 0.09, axis: 'x', cell: 'chrome', segs: 6 });
    return;
  }
  const tractor = kind === 'tractor_rear', dual = kind === 'truck_dual';
  const segs = tractor ? 18 : 14, tw = dual ? width * 0.48 : width;
  const one = (dx) => {
    g.part('tyre').cyl({ r, len: tw, axis: 'x', at: [dx, 0, 0], segs, cell: tractor ? 'lug' : 'tread', capCell: 'sidewall' });
    if (tractor) for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; g.part('lug').box({ size: [tw * 0.42, 0.06, 0.1], at: [dx + (i % 2 ? 0.1 : -0.1) * tw, Math.sin(a) * (r + 0.02), Math.cos(a) * (r + 0.02)], rot: [-a, 0, 0], cell: 'rubber' }); }
  };
  if (dual) { one(width * 0.26); one(-width * 0.26); } else one(0);
  const rimR = tractor ? r * 0.62 : kind === 'tractor_front' ? r * 0.55 : r * 0.62;
  const rimCell = tractor ? 'spoke_rim' : 'rim';
  for (const s of [1, -1]) g.part('rim').disc({ r: rimR, axis: 'x', rot: s < 0 ? [0, Math.PI, 0] : null, at: [s * ((dual ? width * 0.5 : tw / 2) + 0.004), 0, 0], cell: rimCell, segs: segs, role: tractor || kind === 'tractor_front' ? 'trim' : null });
  if (!tractor && kind !== 'trailer') g.part('hub cap').cyl({ r: rimR * 0.3, r2: rimR * 0.2, len: 0.04, axis: 'x', at: [(dual ? width * 0.5 : tw / 2) + 0.02, 0, 0], cell: 'chrome', segs: 8 });
}

/** A moving part at its own origin. */
export function buildMover(m, g) {
  if (m.kind === 'steering_wheel') { g.part('steering wheel').torus({ R: m.R, r: 0.018, axis: 'y', segs: 14, tube: 4, cell: 'rubber' }); g.part('spoke').box({ size: [m.R * 2, 0.02, 0.03], cell: 'chrome' }); g.part('hub').cyl({ r: 0.04, len: 0.05, axis: 'y', cell: 'chrome', segs: 8 }); return; }
  if (m.kind === 'rotor') {
    g.part('rotor shaft').cyl({ r: 0.06, len: m.len, axis: 'x', cell: 'steel', segs: 8 });
    const n = Math.round(m.len / 0.25);
    for (let i = 0; i < n; i++) { const x = -m.len / 2 + (i + 0.5) * (m.len / n), a = i * 1.3; for (const k of [0, Math.PI]) g.part('tine').box({ size: [0.03, 0.06, m.r * 2 - 0.06], at: [x, Math.sin(a + k) * 0.01, 0], rot: [a + k, 0, 0], cell: 'blade' }); }
    return;
  }
  if (m.kind === 'reel') {
    g.part('reel shaft').cyl({ r: 0.05, len: m.len, axis: 'x', cell: 'steel', segs: 8 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.part('reel bat').box({ size: [m.len, 0.04, 0.1], at: [0, Math.sin(a) * m.r, Math.cos(a) * m.r], rot: [-a, 0, 0], cell: 'tines' }); g.part('reel spoke').box({ size: [0.03, 0.03, m.r], at: [m.len * 0.48, Math.sin(a) * m.r / 2, Math.cos(a) * m.r / 2], rot: [-a, 0, 0], cell: 'steel' }); g.part('reel spoke').box({ size: [0.03, 0.03, m.r], at: [-m.len * 0.48, Math.sin(a) * m.r / 2, Math.cos(a) * m.r / 2], rot: [-a, 0, 0], cell: 'steel' }); }
    return;
  }
  // handlebars / cranks are drawn in the body (their pivots are sockets for the Tabard pose)
}
