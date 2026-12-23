// The build tools: what a drag or tap does, the ghost and price before you let go, and the command sent to the host.
// The ghost runs the sim's own checks on the page's mirror (planRoad, planZone, placeCheck, planClear), so what it
// shows is what the host will accept. On touch a finished drag waits for Build / Cancel; with a mouse it builds on
// release.
import { planRoad, planZone, placeCheck, planClear, parcelPrice, footprint } from '../sim/build.js';
import { parcelOf, N } from '../sim/worldgen.js';
import { joinsGrid, SERVICE_REACH } from '../sim/utilities.js';
import { STRUCT, ROAD_KINDS, ZONE } from '../sim/consts.js';
import { GHOST } from '../render/ghost.js';
import { FLOOR } from '../render/blocks.js';

const DIR8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
/** A straight road from a to b, snapped to the nearest of the 8 directions. */
export function line8(a, b) {
  const dx = b.tx - a.tx, dz = b.tz - a.tz;
  if (!dx && !dz) return [[a.tx, a.tz]];
  const ang = Math.atan2(dz, dx), k = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8, [ux, uz] = DIR8[k];
  const len = Math.max(Math.abs(dx), Math.abs(dz)) * (ux && uz ? 1 : 1);
  const n = ux && uz ? Math.round((Math.abs(dx) + Math.abs(dz)) / 2) : Math.round(Math.abs(ux ? dx : dz));
  const out = [];
  for (let s = 0; s <= Math.min(n, 300); s++) { const x = a.tx + ux * s, z = a.tz + uz * s; if (x < 0 || z < 0 || x >= N || z >= N) break; out.push([x, z]); }
  return out;
}

export function createTools({ mirror, ghost, host, ui, pid: pidOf, sound }) {
  const me = typeof pidOf === 'function' ? pidOf : () => pidOf;     // the player id can change (playing together)
  let tool = { kind: 'look' }, a = null, plan = null, pending = null, hoverPt = null, rot = 0;

  const money = () => mirror.money(me());
  const fmtC = n => '₡' + Math.round(n).toLocaleString('en-US');

  function preview(p) {
    if (!p || !p.inside) { ghost.clear(); plan = null; ui.status(null); return; }
    const k = tool.kind;
    if (k === 'road') {
      const path = line8(a || p, p);
      plan = { cmd: { type: 'road', kind: tool.road, path }, r: planRoad(mirror, me(), { kind: tool.road, path }) };
      const r = plan.r;
      if (r.ok) {
        ghost.setTiles(r.tiles.map(t => ({ x: t.x, z: t.z, color: t.struct === STRUCT.BRIDGE ? GHOST.bridge : t.struct === STRUCT.TUNNEL ? GHOST.tunnel : GHOST.ok })));
        const parts = [`${ROAD_KINDS[tool.road].name} ${path.length} tiles`];
        if (r.lengths.bridge >= 1) parts.push(`bridge ${Math.round(r.lengths.bridge * 16)} m`);
        if (r.lengths.tunnel >= 1) parts.push(`tunnel ${Math.round(r.lengths.tunnel * 16)} m`);
        ui.status(`${parts.join(' · ')} · ${fmtC(r.cost)}`, r.cost > money() ? 'bad' : 'ok');
        if (r.cost > money()) plan.r = { ok: false, why: `Costs ${fmtC(r.cost)}` };
      } else {
        ghost.setTiles(path.map(([x, z]) => ({ x, z, color: r.at && r.at[0] === x && r.at[1] === z ? GHOST.bad : '#ff9a8a' })));
        ui.status(r.why, 'bad');
      }
    } else if (k === 'zone' || k === 'clear') {
      const s = a || p, rect = [s.tx, s.tz, p.tx, p.tz];
      if (k === 'zone') {
        const r = planZone(mirror, me(), { zone: tool.zone, den: tool.den, rect });
        plan = { cmd: { type: 'zone', zone: tool.zone, den: tool.den, rect }, r };
        const col = tool.zone === ZONE.RES ? GHOST.zoneR : tool.zone === ZONE.COM ? GHOST.zoneC : tool.zone === ZONE.IND ? GHOST.zoneI : GHOST.clear;
        ghost.setTiles(r.tiles.map(i => ({ x: i % N, z: Math.floor(i / N), color: col })));
        ui.status(r.ok ? `${r.tiles.length} tiles${r.cost ? ' · ' + fmtC(r.cost) : ''}` : r.why, r.ok ? 'ok' : 'bad');
      } else {
        const r = planClear(mirror, me(), { rect });
        plan = { cmd: { type: 'clear', rect }, r };
        const list = [];
        for (const i of r.roads || []) list.push({ x: i % N, z: Math.floor(i / N), color: GHOST.clear });
        for (const id of r.blds || []) { const b = mirror.buildings[id]; for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) list.push({ x, z, color: GHOST.clear }); }
        if (!list.length) { const [x0, z0, x1, z1] = [Math.min(rect[0], rect[2]), Math.min(rect[1], rect[3]), Math.max(rect[0], rect[2]), Math.max(rect[1], rect[3])]; for (let z = z0; z <= z1 && list.length < 400; z++) for (let x = x0; x <= x1; x++) list.push({ x, z, color: '#ffffff' }); }
        ghost.setTiles(list);
        ui.status(r.ok ? `Clear ${r.roads.length} road tiles, ${r.blds.length} buildings · ${fmtC(r.cost)}` : r.why, r.ok ? 'ok' : 'bad');
      }
    } else if (k === 'place') {
      const D = mirror._D.byId[tool.id], [w, d] = footprint(D, rot);
      const x = p.tx - Math.floor((w - 1) / 2), z = p.tz - Math.floor((d - 1) / 2);
      const r = placeCheck(mirror, me(), { id: tool.id, x, z, rot });
      plan = { cmd: { type: 'place', id: tool.id, x, z, rot }, r };
      ghost.setTiles([]);
      ghost.setBox({ x, z, w, d, h: Math.max(0.3, (D.h || 3) * FLOOR), color: r.ok ? GHOST.ok : GHOST.bad });
      // a building too far from everything would stand there dark and dry: say so before it is built (R7)
      const lone = r.ok && tool.id !== 'townhall' && !joinsGrid(mirror, x, z, w, d);
      ui.status(r.ok ? `${D.name} · ${fmtC(D.cost)}${lone ? ` · too far from a street — within ${SERVICE_REACH} tiles joins it up` : ''}` : r.why, !r.ok ? 'bad' : lone ? 'warn' : 'ok');
    } else if (k === 'buy') {
      const pi = parcelOf(p.tx, p.tz), P = mirror.parcels[pi];
      const x0 = (pi % 8) * 32, z0 = Math.floor(pi / 8) * 32, list = [];
      for (let s = 0; s < 32; s++) list.push({ x: x0 + s, z: z0, color: GHOST.land }, { x: x0 + s, z: z0 + 31, color: GHOST.land }, { x: x0, z: z0 + s, color: GHOST.land }, { x: x0 + 31, z: z0 + s, color: GHOST.land });
      ghost.setTiles(list);
      plan = { parcel: pi, owned: P.owner };
    }
  }

  async function commit() {
    if (tool.handler) return tool.handler.commit();
    if (!plan) return;
    if (plan.parcel !== undefined) { ui.openParcel(plan.parcel); return; }
    if (!plan.r?.ok) { ui.toast(plan.r?.why || 'Can\'t build here', 'bad'); sound?.('bad'); return; }
    const cmd = plan.cmd;
    pending = null; ui.offer(null);
    const r = await host.command(cmd);
    if (!r.ok) { ui.toast(r.why || 'Can\'t build here', 'bad'); sound?.('bad'); }
    else sound?.(cmd.type === 'clear' ? 'clear' : cmd.type === 'zone' ? 'zone' : 'build');
    a = null; plan = null; ghost.clear(); ui.status(null);
    if (hoverPt && tool.kind === 'place') preview(hoverPt);
  }

  return {
    active: () => tool.kind !== 'look',
    get tool() { return tool; },
    set(t) { if (tool.handler && tool.handler !== t?.handler) tool.handler.cancel(); tool = t || { kind: 'look' }; a = null; plan = null; pending = null; ghost.clear(); ui.status(null); ui.offer(null); },
    rotate() { rot = (rot + 1) & 3; if (hoverPt) preview(hoverPt); else if (pending) preview(pending); },
    down(p) {
      if (tool.handler) return tool.handler.down(p); if (tool.kind === 'place' || tool.kind === 'buy') { a = null; preview(p); return; } a = p; preview(p); },
    move(p) { hoverPt = p; if (tool.handler) return tool.handler.move(p); preview(p); },
    hover(p) { hoverPt = p; if (tool.handler) return tool.handler.hover(p); if (!a) preview(p); },
    up(p, tap) {
      if (tool.handler) return tool.handler.up(p, tap);
      if (tool.kind !== 'road' && tool.kind !== 'zone' && tool.kind !== 'clear') preview(p);
      else preview(p);
      if (p.touch && tool.kind !== 'buy') { pending = p; ui.offer(plan); return; }
      commit();
    },
    cancel() { if (tool.handler) tool.handler.cancel(); a = null; plan = null; pending = null; ghost.clear(); ui.status(null); ui.offer(null); },
    back() { if (plan) this.cancel(); else this.set(null); ui.toolChanged?.(); },
    commit,
    get plan() { return plan; },
    refresh() { if (pending) preview(pending); else if (hoverPt && tool.kind === 'place') preview(hoverPt); },
  };
}
