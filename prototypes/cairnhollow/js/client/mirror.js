// The page's copy of the sim: grids, people, rooms, items, orders, stock, cards. The renderer reads its dirty marks;
// the UI listens for 'frame', 'log', 'talk', 'fx', 'sound', 'cards'.
import { W, D, H, N, yOf, setMapSize } from '../sim/consts.js';

export function createMirror() {
  const M = {
    ready: false, g: null, people: [], byId: new Map(), rooms: [], items: [], orders: [], trees: [], stock: {}, cap: {}, cards: [], log: [], talks: [],
    tick: 0, day: 0, fame: 0, weather: 'clear', threat: false, gateShut: false, mode: 'calm', name: '', race: 'dwarf', goal: null, income: {}, squads: [], season: 'Spring',
    dirtyLevels: new Set(), fluidDirty: false, itemsDirty: false, roomsDirty: false, ordersDirty: false, treesDirty: false, lastFrameAt: 0,
  };
  const subs = {};
  M.on = (k, f) => { (subs[k] ||= []).push(f); };
  const emit = (k, v) => { for (const f of subs[k] || []) try { f(v); } catch (e) { console.error(e); } };
  M.applyFull = (m) => {
    const S = m.S;
    setMapSize(S.size || 40);
    M.g = { ...S.g, top: Int8Array.from(S.g.top) };
    Object.assign(M, { seed: S.seed, race: S.race, mode: S.mode, name: S.name, kind: S.kind, size: S.size });
    for (let y = 0; y < H; y++) M.dirtyLevels.add(y);
    M.fluidDirty = M.itemsDirty = M.roomsDirty = M.ordersDirty = M.treesDirty = M.structDirty = true;
    M.log = []; M.talks = [];
    M.applyFrame(m, true);
    M.ready = true;
    emit('full', M);
  };
  M.applyFrame = (m, full = false) => {
    if (!M.g) return;
    Object.assign(M, { tick: m.tick, day: m.day, stock: m.stock, cap: m.cap, fame: m.fame, weather: m.weather, storm: m.storm, flood: m.flood, threat: m.threat, gateShut: m.gateShut, mode: m.mode, name: m.name, goal: m.goal, income: m.income, caravan: m.caravan, squads: m.squads, pendingRaid: m.pendingRaid, season: m.season, stats: m.stats });
    if (M.g.gateShut !== m.gateShut || M.g.floodShut !== m.floodShut) M.structDirty = true; M.g.gateShut = m.gateShut; M.g.floodShut = m.floodShut; M.floodShut = m.floodShut;
    if (M.vaultOpen !== !!m.vaultOpen) { M.vaultOpen = !!m.vaultOpen; M.g.vaultOpen = M.vaultOpen; M.structDirty = true; }
    M.people = m.people; M.byId = new Map(m.people.map(p => [p.id, p]));
    if (m.items) { M.items = m.items; M.itemAt = new Map(m.items.map(it => [it.cell, it])); M.itemsDirty = true; }
    if (m.rooms) { M.rooms = m.rooms; M.roomsDirty = true; M.roomsVersion = (M.roomsVersion || 0) + 1; }
    if (m.orders) { M.orders = m.orders; M.orderAt = new Map(m.orders.map(o => [o.cell, o])); M.ordersDirty = true; }
    if (m.mons) M.mons = m.mons;
    if (m.rank) { M.rank = m.rank; M.charter = m.charter; }
    M.region = m.region || null; M.sisters = m.sisters || 0; M.canFound = m.canFound ?? '';
    M.power = m.power || 0; M.market = !!m.market; M.siegeCamp = m.siegeCamp ?? -1; M.wallHp = m.wallHp || null;
    if (m.arts) { M.arts = m.arts; M.artsDirty = true; }
    if (m.trees) { M.trees = m.trees; M.treeAt = new Map(m.trees.map(t => [t.cell, t])); M.treesDirty = true; }
    if (m.cells) M.cellsVersion = (M.cellsVersion || 0) + 1;
    if (m.cells) for (const [c, mat, fl, st, rm] of m.cells) {
      if (M.g.struct[c] !== st) M.structDirty = true; M.g.mat[c] = mat; M.g.flags[c] = fl; M.g.struct[c] = st; M.g.room[c] = rm;
      const y = yOf(c); M.dirtyLevels.add(y); if (y > 0) M.dirtyLevels.add(y - 1); if (y < H - 1) M.dirtyLevels.add(y + 1);
    }
    if (m.top) M.g.top = Int8Array.from(m.top);
    if (m.fluid) { M.g.fluid = m.fluid; M.g.fkind = m.fkind; M.g.fire = m.fire; M.fluidDirty = true; }
    const cardsBefore = JSON.stringify(M.cards.map(c => c.id));
    M.cards = m.cards || [];
    if (m.log?.length) { M.log.push(...m.log); if (M.log.length > 200) M.log.splice(0, M.log.length - 200); if (!full) for (const l of m.log) emit('log', l); }
    if (m.talks?.length) { M.talks.push(...m.talks); if (M.talks.length > 80) M.talks.splice(0, M.talks.length - 80); if (!full) for (const t of m.talks) emit('talk', t); }
    if (m.fx?.length) for (const f of m.fx) emit('fx', f);
    if (m.sound?.length) for (const s of m.sound) emit('sound', s);
    if (JSON.stringify(M.cards.map(c => c.id)) !== cardsBefore) emit('cards', M.cards);
    M.lastFrameAt = performance.now();
    emit('frame', M);
  };
  M.citizens = () => M.people.filter(p => p.kind === 'citizen' && !p.gone);
  M.visitors = () => M.people.filter(p => p.kind === 'visitor' && !p.gone && !p.held);
  Object.defineProperties(M, { N: { get: () => N }, W: { get: () => W }, D: { get: () => D } });
  return M;
}
