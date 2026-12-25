// Browser snippet: a human (or elf) village on the valley floor — rooms painted on the grass, walls and roofs raised.
(async () => {
  const A = window.gameEye.app, M = A.mirror, W = 40, D = 40, G = 5, idx = (x, y, z) => (y * D + z) * W + x;
  A.settings.autopause = false;
  const w = M.g.spots.wagon, wx = w % W, wz = Math.floor(w / W) % D;
  await A.host.command({ type: 'give', stock: { wood: 300, stone: 60, goods: 12, ore: 8 } });
  const ok = c => !M.g.mat[c] && M.g.mat[c - W * D] && !(M.g.flags[c] & 64) && !M.treeAt?.has(c) && !M.g.room[c];
  const box = (x0, z0, w, d) => { const out = []; for (let z = z0; z < z0 + d; z++) for (let x = x0; x < x0 + w; x++) { const c = idx(x, G, z); if (ok(c)) out.push(c); } return out; };
  const plan = [['dormitory', wx - 7, wz + 2, 4, 3], ['dining', wx - 2, wz + 3, 4, 3], ['tavern', wx + 3, wz + 2, 5, 3], ['inn', wx + 3, wz - 2, 2, 2], ['farm', wx - 7, wz - 3, 4, 3]];
  for (const [kind, x, z, w2, d] of plan) { const r = await A.host.command({ type: 'room', kind, cells: box(x, z, w2, d) }); if (r.ok) { await A.host.command({ type: 'furnish', room: r.room }); if (kind !== 'farm') await A.host.command({ type: 'raise', room: r.room }); } }
  for (let i = 0; i < 70; i++) await A.host.step(150);
  for (const c of M.cards.slice()) await A.host.command({ type: 'choose', card: c.id, choice: c.choices.find(x => x.ok).id });
  await A.host.command({ type: 'hour', h: 10 });
  A.windows.closeAll(); A.setSpeed(1); A.setLevel(9);
  const r = A.view.rig; r.tx = wx * 2; r.tz = wz * 2 + 4; r.dist = 40; r.yaw = 0.3; r.pitch = 0.85; A.view.place();
  window.__villageReady = true;
})();
