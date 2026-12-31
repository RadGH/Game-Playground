// Girderfall's trailer: the edit. Film seconds are laid on the music: a bar is 2.165 s (7/8), and it hits on the 1st and the
// 9th sixteenth of a bar (`half`). Every cut below sits on one of those. A shot: its take, where in the take it starts
// (`from`, take seconds), how fast it runs (`speed`: a number or a ramp of [film second in the shot, speed]) and its camera.
export const BAR = 14 * 60 / 97 / 4, HALF = 8 * 60 / 97 / 4, S16 = 60 / 97 / 4;
const M0 = 6, a = n => M0 + 1.698 + BAR * n;                     // M0: the music comes in (the opening tower lands); a(n): its bars
const brk = a(5), b = n => brk + BAR * n, drop = b(5), d = n => drop + BAR * n, title = d(11);
export const T = { M0, a, brk, b, drop, d, title, end: title + 8.2, collapse: title + 5.6 };

const L = [];
/** at .. to (film seconds); everything else as the stage reads it. */
const shot = (id, at, to, take, from, speed, cam, more = {}) => L.push({ id, at, dur: to - at, take, from, speed, cam, ...more });

// ---- cold open: no logo, no words: a lit fuse, then glass
shot('o1', 0, 1.3, 'open', 1.35, 1, [{ t: 0, at: [6.3, 1.25, 7.6], look: [3.85, 1.5, 4.1], fov: 30 }, { t: 1.3, at: [5.7, 1.35, 6.9], look: [3.85, 1.5, 4.1], fov: 27 }], { aperture: 0.09, subs: 24 });
shot('o2', 1.3, 4.2, 'open', 2.72, [[0, 1], [0.32, 1], [0.6, 0.16], [2.2, 0.2], [2.9, 0.9]], [{ t: 0, at: [13.5, 1.5, 13], look: [1.5, 6.4, 0], fov: 56 }, { t: 2.9, at: [11.6, 1.7, 11.6], look: [1.5, 7.4, 0], fov: 54 }], { shake: 1 });
shot('o3', 4.2, a(0), 'open', 7.05, [[0, 1], [1.2, 1], [1.55, 0.36], [3.5, 0.42]], [{ t: 0, at: [25, 1.3, 9], look: [4, 8.5, 0], fov: 58 }, { t: 1.6, at: [24.4, 1.2, 8.8], look: [7, 5.5, 0], fov: 57 }, { t: 3.5, at: [23.4, 1.1, 8.4], look: [8, 2.8, 0], fov: 55 }], { shake: 1.1 });

// ---- what you do: one tool a bar
shot('ball', a(0), a(1) + HALF, 'glass-swing', 3.0, [[0, 1], [1.0, 1], [1.12, 0.28], [2.0, 0.35], [2.5, 1.1]], [{ t: 0, at: [11, 2.2, -15.5], look: [-2, 5.5, -3], fov: 55 }, { t: 3.4, at: [13.5, 2.6, -13.5], look: [0, 6.4, -1], fov: 55 }], { shake: 0.9 });
shot('cannon', a(1) + HALF, a(3), 'glass-needle', 1.52, [[0, 1], [0.55, 1], [0.8, 0.35], [1.7, 0.5], [2.2, 1.4]], [{ t: 0, at: [-12, 4.6, -43], look: [-1.4, 7.4, 0], fov: 38 }, { t: 0.6, at: [-11, 4.4, -40], look: [-1, 8, 0], fov: 42 }, { t: 3, at: [-10, 3, -27], look: [0, 12, 0], fov: 58 }], { shake: 0.9, light: { azim: 215, elev: 12 } });
shot('dozer', a(3), a(4), 'mach-gate', 8.55, [[0, 1], [0.6, 1], [0.9, 0.6], [2.2, 1]], [{ t: 0, at: [9.5, 0.9, 5.4], look: [0, 2, 0], fov: 50 }, { t: 2.2, at: [10.5, 1.1, 6], look: [2, 2, 0], fov: 50 }], { shake: 0.8 });
shot('shears', a(4), brk, 'stad-stand', 9.65, 1.25, [{ t: 0, at: [-14, 1.5, 26], look: [-22, 7.5, 6], fov: 60 }, { t: 2.2, at: [-13, 1.5, 25], look: [-21, 7, 4], fov: 60 }], { shake: 0.8, light: { azim: 25, sunPower: 3.4 }, glow: 0.15 });

// ---- the quiet part: think first (b(0) to b(1) + HALF is the phone: phone.mjs)
shot('dominoes', b(1) + HALF, b(3), 'stacks', 0.35, [[0, 1.3], [1.6, 2.4], [3.1, 2.4]], [{ t: 0, at: [-5, 1.8, 26], look: [-2, 8, 0], fov: 58 }, { t: 3.1, at: [6, 2, 25], look: [5, 6.5, 0], fov: 58 }], { shake: 0.5 });
shot('house', b(3), drop, 'neighbour', 1.0, [[0, 1.3], [2.4, 1], [3.4, 0.42], [4.33, 0.42]], [{ t: 0, at: [19, 2, 20], look: [2, 11, 0], fov: 54 }, { t: 4.33, at: [15, 2, 21], look: [-3, 7, 0], fov: 56 }], { shake: 0.4 });

// ---- the drop
shot('impact', drop, drop + HALF, 'neighbour', 4.62, [[0, 1], [0.3, 0.45], [1.3, 0.45]], [{ t: 0, at: [-10, 1.2, 13], look: [-19, 3.2, 0], fov: 60 }, { t: 1.3, at: [-9.5, 1.3, 13.6], look: [-19, 3, 0], fov: 60 }], { shake: 1.2 });
shot('church', drop + HALF, d(1), 'old-church', 0.0, [[0, 0.8], [0.93, 0.8]], [{ t: 0, at: [15, 1.8, 16], look: [-2, 9, 0], fov: 56 }, { t: 0.93, at: [15.5, 1.8, 16.4], look: [-2, 9, 0], fov: 56 }], { shake: 1 });
shot('cooling', d(1), d(2), 'power-cooling', 4.75, [[0, 1.15], [1.1, 0.9], [2.2, 0.9]], [{ t: 0, at: [33, 1.6, 17], look: [6, 14, 0], fov: 60 }, { t: 2.2, at: [34, 1.6, 18], look: [12, 9, 0], fov: 60 }], { shake: 1.1 });
shot('ship', d(2), d(3), 'ship-hull', 9.6, 1.05, [{ t: 0, at: [17, 1.5, 17], look: [0, 4.5, 0], fov: 52 }, { t: 2.2, at: [15, 1.5, 18], look: [-1, 3.8, 0], fov: 52 }], { shake: 0.9 });
shot('bridge', d(3), d(3) + HALF, 'fly-stays', 0.02, [[0, 1.4], [1.3, 2]], [{ t: 0, at: [21, 1.6, 21], look: [2, 14, 0], fov: 58 }, { t: 1.3, at: [20, 1.6, 20], look: [2, 12, 0], fov: 58 }], { shake: 1 });
shot('row', d(3) + HALF, d(4), 'glassrow', 2.3, 1.1, [{ t: 0, at: [4, 1.5, 21], look: [-9, 9, 0], fov: 60 }, { t: 1, at: [3, 1.5, 20.5], look: [-10, 7, 0], fov: 60 }], { shake: 1.2 });
shot('crown', d(4), d(5), 'glass-crown', 10.5, 1, [{ t: 0, at: [62, 2, 34], look: [8, 40, 4], fov: 62 }, { t: 2.2, at: [63, 2, 35], look: [24, 14, 8], fov: 62 }], { shake: 1.2 });
shot('needle', d(5), d(6), 'sky-needle', 21.9, 1.1, [{ t: 0, at: [-74, 3, 78], look: [-14, 50, 22], fov: 62 }, { t: 2.2, at: [-75, 3, 80], look: [-24, 16, 40], fov: 62 }], { shake: 1, light: { azim: 118 }, glow: 0.6 });
shot('sisters', d(6), d(7), 'sky-sisters', 18.9, 1.15, [{ t: 0, at: [26, 2.5, -74], look: [-6, 38, -14], fov: 60 }, { t: 2.2, at: [27, 2.5, -76], look: [-16, 18, -34], fov: 60 }], { shake: 1.1, light: { azim: 325 }, glow: 0.4 });
// a burst of blasts on the bar's own accents: 3 3 2 2 2 2 sixteenths
const acc = [0, 3, 6, 8, 10, 12, 14].map(k => d(7) + k * S16);
shot('r1', acc[0], acc[1], 'glassrow', 0, 0.9, [{ t: 0, at: [-24, 1.6, 15], look: [-12, 9, 0], fov: 58 }], { shake: 1, light: { azim: 150 } });
shot('r2', acc[1], acc[2], 'night-hotel', 0, 0.9, [{ t: 0, at: [22, 2, 26], look: [0, 14, 0], fov: 60 }], { shake: 1, light: { azim: 60 } });
shot('r3', acc[2], acc[3], 'fly-double', 0, 0.9, [{ t: 0, at: [-24, 1.6, 16], look: [-6, 8, 0], fov: 56 }], { shake: 1, light: { azim: 150 } });
shot('r4', acc[3], acc[4], 'stacks', 0.03, 0.9, [{ t: 0, at: [-20, 1.4, 14], look: [-9, 6, 0], fov: 60 }], { shake: 1, light: { azim: 130, elev: 10 } });
shot('r5', acc[4], acc[5], 'power-cooling', 0, 0.9, [{ t: 0, at: [17, 1.6, 17], look: [0, 12, 0], fov: 60 }], { shake: 1 });
shot('r6', acc[5], acc[6], 'open', 2.8, 0.9, [{ t: 0, at: [9, 1.3, 9], look: [2, 7, 0], fov: 62 }], { shake: 1 });
// fifty storeys
shot('fall1', d(8), d(9) + HALF, 'sky-fall', 6.9, 1.05, [{ t: 0, at: [96, 26, 118], look: [-12, 62, -4], fov: 50 }, { t: 3.4, at: [90, 22, 112], look: [-6, 52, -8], fov: 50 }], { shake: 0.5 });
shot('fall2', d(9) + HALF, title, 'sky-fall', 10.6, [[0, 1.15], [3.1, 1.15]], [{ t: 0, at: [44, 3, 34], look: [-24, 76, -10], fov: 66 }, { t: 1.8, at: [45, 3, 35], look: [-4, 52, -16], fov: 66 }, { t: 3.1, at: [46, 3, 36], look: [12, 12, -24], fov: 66 }], { shake: 1.2 });

// ---- the title, and what always happens to it
shot('title', title, T.end - 1.0, 'title', 7.12 - 5.6, 1, [{ t: 0, at: [9, 2.0, 57], look: [0, 6.2, 0], fov: 42 }, { t: 5.5, at: [4, 2.2, 52.5], look: [0, 6.2, 0], fov: 42 }, { t: 7.2, at: [3.6, 2.2, 52.3], look: [0, 5.8, 0], fov: 42 }], { shake: 0.8, con: 1.1, aperture: 0.5, subs: 32, look: 'night', light: { azim: 62, elev: 24, sun: 0xffdcb4, sunPower: 6 } });

// ---- the upright cut (1080 x 1920) uses the same shots; these stand further back (x how far) or wider (+ degrees), or look elsewhere
const up = (id, back, wide, look = [0, 0, 0]) => { const S = L.find(s => s.id === id); S.tall = { cam: S.cam.map(k => { const l = k.look.map((v, i) => v + look[i]); return { ...k, look: l, at: k.at.map((v, i) => (i === 1 ? v : k.look[i] + (v - k.look[i]) * back + look[i])), fov: k.fov + wide }; }) }; };
up('ball', 1.25, 16, [-2.5, 0, 0]); up('cannon', 1.1, 8); up('dozer', 1.12, 14, [1.5, 0, 0]); up('shears', 1.3, 18, [1, 0, 0]); up('dominoes', 1.25, 30, [2, 0, 0]); up('house', 1.25, 16, [2, 0, 0]);
up('impact', 1.5, 14); up('church', 1.25, 12); up('cooling', 1.15, 10); up('ship', 1.5, 14); up('row', 1.15, 8); up('needle', 1, 8, [-8, 0, 0]); up('sisters', 1.1, 10, [-8, 0, 0]); up('fall1', 1.2, 10, [8, 0, 0]); up('fall2', 1.15, 8);
for (const r of ['r1', 'r2', 'r3', 'r5', 'r6']) up(r, 1.15, 8); up('title', 1, 56); L.find(s => s.id === 'title').tall.aperture = 0.5; L.find(s => s.id === 'sisters').tall.glow = 0.12;
export const SHOTS = L;
