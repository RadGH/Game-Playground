// Browser snippet (tests/peek.mjs --do "$(cat ...)" or page.evaluate): dig a hall at ground level into the mountain,
// paint rooms in it, and run the sim fast so there is a town to look at.
(async () => {
  const A = window.gameEye.app, M = A.mirror, W = 40, D = 40, G = 5;
  const idx = (x, y, z) => (y * D + z) * W + x;
  const w = M.g.spots.wagon, wx = w % W, wz = Math.floor(w / W) % D;
  let z = wz; while (z > 0 && !M.g.mat[idx(wx, G, z)]) z--;
  const cells = []; for (let dz = 0; dz < 7; dz++) for (let dx = -5; dx <= 5; dx++) { const c = idx(wx + dx, G, z - dz); if (M.g.mat[c]) cells.push(c); }
  await A.host.command({ type: 'dig', cells });
  // fell a few trees for wood
  const trees = M.trees.slice(0, 8).map(t => t.cell); await A.host.command({ type: 'cut', cells: trees });
  for (let i = 0; i < 30; i++) await A.host.step(150);
  const open = cells.filter(c => !M.g.mat[c]);
  const deep = open.filter(c => M.g.top[(Math.floor(c / W) % D) * W + c % W] > G);
  const take = (list, n) => list.splice(0, n);
  const plan = [['dormitory', 12], ['farm', 9], ['brewery', 4], ['dining', 8], ['tavern', 10], ['inn', 3]];
  const pool = deep.slice().sort((a, b) => (a % W) - (b % W) || Math.floor(a / W) % D - Math.floor(b / W) % D);
  for (const [kind, n] of plan) { const r = await A.host.command({ type: 'room', kind, cells: take(pool, n) }); if (r.ok) await A.host.command({ type: 'furnish', room: r.room }); }
  for (let i = 0; i < 20; i++) await A.host.step(150);
  A.setLevel(G); const r = A.view.rig; r.tx = wx * 2 + 1; r.tz = (z - 3) * 2; r.dist = 34;
})();
