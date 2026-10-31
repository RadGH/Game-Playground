// Placeholder people on pavements until the sim arrives (M1): each walks round one block's pavement loop, at their own
// pace, and now and then stops for a moment. Pure and seeded; the view draws them.
//
//   const w = createWalkers(world, { perTown: 70, seed });
//   w.step(dt);   w.list[i] = { id, town, x, y, z, yaw, walking, shirt, skin, hair, trousers }

const SHIRTS = ['#c2493d', '#3f78b5', '#e0b93c', '#4e9a6a', '#8d5aa8', '#e8e2d4', '#2f3d55', '#d97e36', '#5db7bd', '#b5476f'];
const TROUSERS = ['#2d3a55', '#3a3a40', '#6a5a44', '#50606e', '#7a7468'];
const SKINS = ['#f2cda8', '#e0b088', '#b98360', '#8a5a3c', '#5e3c28', '#a8c98a', '#cfc0dc'];
const HAIRS = ['#2c2018', '#4a3020', '#7a5230', '#c6a15a', '#8a2f22', '#9a9aa0', '#23232a'];

export function createWalkers(world, { perTown = 70, seed = 1 } = {}) {
  let rnd = (seed >>> 0) || 1;
  const rng = () => { rnd = (rnd + 0x6D2B79F5) | 0; let t = Math.imul(rnd ^ (rnd >>> 15), 1 | rnd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = a => a[Math.floor(rng() * a.length)];
  const loops = world.blocks.map(b => {
    const p = b.loop, cum = [0];
    for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; cum.push(cum[i] + Math.hypot(q[0] - p[i][0], q[1] - p[i][1])); }
    return { town: b.town, p, cum, len: cum[p.length], y: world.towns.find(t => t.id === b.town).y };
  });
  const list = [];
  for (const t of world.towns) {
    const mine = loops.filter(l => l.town === t.id);
    for (let i = 0; i < perTown; i++) {
      const loop = mine[i % mine.length];
      list.push({ id: `${t.id}-w${i}`, town: t.id, loop, s: rng() * loop.len, dir: rng() < 0.5 ? 1 : -1, pace: 1.05 + rng() * 0.5, side: (rng() - 0.5) * 1.3, pause: 0, nextPause: 8 + rng() * 40,
        shirt: pick(SHIRTS), trousers: pick(TROUSERS), skin: pick(SKINS), hair: pick(HAIRS), x: 0, y: loop.y, z: 0, yaw: 0, walking: true });
    }
  }
  function place(w) {
    const { loop } = w, n = loop.p.length;
    let i = 0; while (i < n - 1 && loop.cum[i + 1] <= w.s) i++;
    const a = loop.p[i], b = loop.p[(i + 1) % n], L = loop.cum[i + 1] - loop.cum[i], t = (w.s - loop.cum[i]) / L;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    w.x = a[0] + (b[0] - a[0]) * t - uz * w.side; w.z = a[1] + (b[1] - a[1]) * t + ux * w.side;
    w.yaw = Math.atan2(ux * w.dir, uz * w.dir);
  }
  for (const w of list) place(w);
  return {
    list,
    step(dt) {
      for (const w of list) {
        if (w.pause > 0) { w.pause -= dt; w.walking = w.pause <= 0; continue; }
        w.nextPause -= dt;
        if (w.nextPause <= 0) { w.pause = 2 + rng() * 5; w.nextPause = 15 + rng() * 45; w.walking = false; continue; }
        w.s += w.pace * w.dir * dt;
        const L = w.loop.len;
        if (w.s >= L) w.s -= L; else if (w.s < 0) w.s += L;
        place(w);
      }
    },
  };
}
