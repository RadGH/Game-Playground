// Cairnhollow — the tools: what a tap or a drag does. With no tool a tap inspects; a box tool is drawn by dragging or by
// tapping two corners, then confirmed on the bar (with what it will cost); a spot tool acts on one tap.
//   tools.set({ id, ... }) · tools.current() · tap / boxStart / boxMove / boxEnd · tools.escape()
import { W, D, H, FL, idx, xOf, yOf, zOf } from '../sim/consts.js';
import { pickCell } from './controls.js';
import { icon } from '../ui/icons.js';

export const TOOLS = {
  dig: { id: 'dig', name: 'Dig', icon: 'pickaxe', box: true, hint: 'Rock and soil on one level', colour: 0xffc04a },
  stairs: { id: 'stairs', name: 'Stairs down', icon: 'arrow-down-to-line', hint: 'Cut a stair to the level below', colour: 0x6ac8ff },
  cut: { id: 'cut', name: 'Fell trees', icon: 'axe', box: true, hint: 'Wood for beds and tables', colour: 0xff7a3a },
  wall: { id: 'wall', name: 'Wall', icon: 'brick-wall', box: true, hint: '1 stone a tile', colour: 0xd8d0c0 },
  door: { id: 'door', name: 'Door', icon: 'door-closed', hint: '1 wood', colour: 0xd8b070 },
  gate: { id: 'gate', name: 'Gate', icon: 'castle', hint: '2 stone; shut it in a raid', colour: 0xd8b070 },
  remove: { id: 'remove', name: 'Remove', icon: 'eraser', box: true, hint: 'Furniture, walls, doors, plans', colour: 0xff5a4a },
  floodgate: { id: 'floodgate', name: 'Floodgate', icon: 'waves', hint: '2 stone, 1 ore; holds water and lava when shut', colour: 0x6ac8ff },
  station: { id: 'station', name: 'Station the squad', icon: 'flag', hint: 'Where soldiers wait in a raid', colour: 0xff8a8a },
};

export function createTools(app) {
  const M = app.mirror, canvas = document.getElementById('view');
  let tool = null, anchor = null, pending = null, hoverCells = null, dragA = null;
  // a tap with a box tool: the first tap sets one corner, the next the other (phones: no need to drag)
  function corner(a) { if (!a) return; if (!anchor) { anchor = a; pending = { cells: cellsFor(a, a), y: a.y }; } else { pending = { cells: cellsFor(anchor, { ...a, y: anchor.y }), y: anchor.y }; anchor = null; } show(); }
  const pick = (x, y) => pickCell(app.view, M, x, y, app.level, app.terrain.cutY(), canvas);
  const standable = c => c >= 0 && !M.g.mat[c] && yOf(c) > 0 && (M.g.mat[c - W * D] !== 0 || (M.g.flags[c] & FL.STAIRS));
  const ghost = () => app.pieces.setGhost(pending?.cells || hoverCells, tool?.colour || 0x9fe8ff, tool?.id === 'dig' || tool?.id === 'wall' ? Math.min(3, app.terrain.cutY() - (pending?.y ?? 0) * 3) || 1 : 0.18);

  /** The cells a box covers for the tool: rock for Dig, open floor for rooms and walls, trees for Fell. */
  function cellsFor(a, b) {
    const y = a.y, x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), z0 = Math.min(a.z, b.z), z1 = Math.max(a.z, b.z), out = [];
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      if (tool.id === 'cut') { for (let yy = H - 1; yy >= 0; yy--) { const c = idx(x, yy, z); if (M.treeAt?.has(c)) { out.push(c); break; } } continue; }
      const c = idx(x, y, z);
      if (tool.id === 'dig') { if (M.g.mat[c] && y > 0) out.push(c); }
      else if (tool.id === 'remove') { if (M.orderAt?.has(c) || M.itemAt?.has(c) || M.g.struct[c] || M.g.mat[c] === 11) out.push(c); }
      else if (standable(c) && !(M.g.flags[c] & FL.ROAD && tool.room)) out.push(c);
    }
    return out;
  }
  /** Where a pick lands for this tool: the rock itself for Dig, the floor in front of it for the rest. */
  function anchorOf(p) {
    if (!p) return null;
    let c = tool?.id === 'dig' ? p.solid : p.open;
    if (c < 0 && tool?.id !== 'dig') c = p.solid + W * D;
    if (c == null || c < 0) return null;
    return { x: xOf(c), y: yOf(c), z: zOf(c), c };
  }
  function show() {
    if (!pending) { app.hud.askBar(null); ghost(); return; }
    const n = pending.cells.length;
    const what = tool.room ? `${tool.name}: ${n} tiles` : tool.id === 'dig' ? `Dig ${n} tiles` : tool.id === 'cut' ? `Fell ${n} trees` : tool.id === 'wall' ? `Wall ${n} tiles` : `Remove ${n} things`;
    const sub = tool.room ? (n < tool.min ? `Needs at least ${tool.min} tiles` : 'Your people will build its furniture') : tool.id === 'wall' ? `${n} stone · you have ${M.stock.stone}` : tool.id === 'dig' ? 'Tap or drag again to change it' : '';
    app.hud.askBar({ text: what, sub, ok: n > 0 && !(tool.room && n < tool.min), okLabel: tool.room ? 'Paint and furnish' : 'Confirm', alt: tool.room ? 'Paint only' : null,
      onOk: () => commit(true), onAlt: () => commit(false), onCancel: () => { pending = null; anchor = null; show(); } });
    ghost();
  }
  async function commit(furnish) {
    const p = pending; pending = null; anchor = null; show();
    if (!p?.cells.length) return;
    let r;
    if (tool.room) {
      r = await app.host.command({ type: 'room', kind: tool.kind, cells: p.cells });
      if (r.ok && furnish) { const f = await app.host.command({ type: 'furnish', room: r.room }); if (!f.ok && f.why) app.toast(f.why); }
      if (r.ok) app.audio.play('build.place');
    } else r = await app.host.command({ type: tool.id, cells: p.cells });
    if (!r.ok) app.toast(r.why || 'That can’t be done there', 'bad'); else app.audio.play('ui.click');
  }
  async function spot(x, y) {
    const a = anchorOf(pick(x, y)); if (!a) return;
    let r;
    if (tool.id === 'stairs') r = await app.host.command({ type: 'stairs', cell: standable(a.c) ? a.c : a.c + W * D });
    else if (tool.id === 'door' || tool.id === 'gate' || tool.id === 'floodgate') r = await app.host.command({ type: tool.id, cell: a.c });
    else if (tool.id === 'station') { r = await app.host.command({ type: 'station', squad: 1, cell: a.c }); if (r.ok) { app.toast('The squad will wait there in a raid'); set(null); } }
    else if (tool.monument) { r = await app.host.command({ type: 'monument', kind: tool.kind, memory: tool.monument, cell: a.c }); if (r.ok) { app.toast(`The builders will raise the ${tool.name.toLowerCase()} when the stone is there`); set(null); } }
    else if (tool.place) r = await app.host.command({ type: 'place', kind: tool.kind, cell: a.c });
    if (r && !r.ok) app.toast(r.why || 'That can’t be done there', 'bad'); else if (r) app.audio.play('build.place');
  }

  function set(t) {
    tool = t; pending = null; anchor = null; hoverCells = null; show();
    app.hud?.toolChanged();
    if (t) { app.inspect.close(); app.hud.hint(t.box ? (document.body.dataset.device === 'touch' ? 'Drag with one finger (or tap two corners). Two fingers move the view.' : 'Drag to mark, or click two corners. Right-drag turns, Shift + drag moves.') : 'Tap a spot.'); }
    else app.hud.hint(null);
  }
  const api = {
    current: () => tool,
    set, TOOLS,
    room(kind) { const K = app.data.rooms.kinds[kind]; set({ id: 'room:' + kind, room: true, kind, name: K.name, min: K.min, box: true, colour: parseInt(K.colour.slice(1), 16) }); },
    monument(kind, memory, label) { const F = app.data.furniture.items[kind]; set({ id: 'place:' + kind, place: true, monument: memory, kind, name: F.name, colour: 0xf0c25a }); app.hud.hint(`Tap a floor tile for the ${F.name.toLowerCase()} to ${label}`); },
    place(kind) { const F = app.data.furniture.items[kind]; set({ id: 'place:' + kind, place: true, kind, name: F.name, colour: 0x7fd8ff }); },
    escape() { if (pending) { pending = null; anchor = null; show(); return true; } if (tool) { set(null); return true; } if (app.inspect.isOpen()) { app.inspect.close(); return true; } return false; },
    tap(x, y) { if (!tool) return inspectAt(x, y); if (!tool.box) return spot(x, y); corner(anchorOf(pick(x, y))); },
    boxStart(x, y) { dragA = anchorOf(pick(x, y)); },
    boxMove(x, y) { if (!dragA) return; const b = anchorOf(pick(x, y)); if (!b) return; anchor = null; pending = { cells: cellsFor(dragA, { ...b, y: dragA.y }), y: dragA.y }; show(); },
    boxEnd(x, y, wasTap) { if (wasTap) corner(dragA); dragA = null; },
    cancelBox() { pending = null; anchor = null; show(); },
  };
  // a tap with no tool: a person near the tap first, then whatever stands on the tile, then the tile itself
  function inspectAt(x, y) {
    const best = app.inspect.personAt(x, y);
    if (best) { app.inspect.open({ kind: best.kind === 'raider' || best.kind === 'lurker' ? 'foe' : 'person', id: best.id }); return; }
    const p = pick(x, y); if (!p) { app.inspect.close(); return; }
    const open = p.open >= 0 ? p.open : -1;
    if (open >= 0) {
      if (M.treeAt?.has(open)) return app.inspect.open({ kind: 'tree', cell: open });
      if (M.itemAt?.has(open)) return app.inspect.open({ kind: 'item', cell: open });
      if (M.g.room[open]) return app.inspect.open({ kind: 'room', id: M.g.room[open], cell: open });
      if (M.g.struct[open]) return app.inspect.open({ kind: 'tile', cell: open });
      if (M.g.fluid[open] || M.g.fire[open]) return app.inspect.open({ kind: 'tile', cell: open });
    }
    // the floor you tapped (open cell above the rock top), else the rock
    if (open >= 0 && standable(open) && yOf(open) === yOf(p.solid) + 1) return app.inspect.open({ kind: 'tile', cell: open });
    app.inspect.open({ kind: 'tile', cell: p.solid });
  }
  // hover ghost for spot tools on a mouse
  canvas.addEventListener('pointermove', e => {
    if (!tool || tool.box || e.buttons) { if (hoverCells) { hoverCells = null; ghost(); } return; }
    const r = canvas.getBoundingClientRect(); const a = anchorOf(pick(e.clientX - r.left, e.clientY - r.top));
    hoverCells = a ? [a.c] : null; ghost();
  });
  void icon;
  return api;
}
