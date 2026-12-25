// Browser snippet for the card picture: a lively mountain hall in the morning — dug, roomed, furnished, people at work.
(async () => {
  const A = window.gameEye.app, M = A.mirror, W = 40, D = 40, G = 5, idx = (x, y, z) => (y * D + z) * W + x;
  A.settings.autopause = false;
  const w = M.g.spots.wagon, wx = w % W, wz = Math.floor(w / W) % D;
  let z = wz; while (z > 0 && !M.g.mat[idx(wx, G, z)]) z--;
  const cells = []; for (let dz = 0; dz < 6; dz++) for (let dx = -6; dx <= 6; dx++) { const c = idx(wx + dx, G, z - dz); if (M.g.mat[c]) cells.push(c); }
  await A.host.command({ type: 'dig', cells });
  await A.host.command({ type: 'give', stock: { wood: 160, goods: 12, ore: 8, stone: 40, drink: 30, meals: 30 } });
  for (let i = 0; i < 30; i++) await A.host.step(150);
  const open = cells.filter(c => !M.g.mat[c]).sort((a, b) => (a % W) - (b % W) || (Math.floor(a / W) % D) - (Math.floor(b / W) % D));
  const cols = new Map(); for (const c of open) { const x = c % W; if (!cols.has(x)) cols.set(x, []); cols.get(x).push(c); }
  const xs = [...cols.keys()].sort((a, b) => a - b), take = (from, to) => xs.slice(from, to).flatMap(x => cols.get(x));
  const plan = [['dormitory', 0, 3], ['dining', 3, 6], ['tavern', 6, 10], ['brewery', 10, 12], ['farm', 12, 13]];
  for (const [kind, a, b] of plan) { const r = await A.host.command({ type: 'room', kind, cells: take(a, b) }); if (r.ok) await A.host.command({ type: 'furnish', room: r.room }); }
  for (let i = 0; i < 30; i++) await A.host.step(150);
  for (const c of M.cards.slice()) await A.host.command({ type: 'choose', card: c.id, choice: c.choices.find(x => x.ok).id });
  await A.host.command({ type: 'hour', h: 10.5 });
  for (let i = 0; i < 6; i++) await A.host.step(100);
  for (const c of M.cards.slice()) await A.host.command({ type: 'choose', card: c.id, choice: c.choices.find(x => x.ok).id });
  A.windows.closeAll(); A.inspect.close(); A.setSpeed(1); A.setLevel(G);
  const r = A.view.rig; r.tx = wx * 2 + 2; r.tz = (z - 2) * 2 + 1; r.dist = 23; r.yaw = 0.3; r.pitch = 0.8; A.view.place();
  window.__cardReady = true;
})();
