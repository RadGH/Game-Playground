// Cairnhollow — the region record, kept in this browser (R4c): which settlements belong together, where they stand, and
// wagons of supplies on the road between them. One record per region; each town's save remembers its region id.
//   const rg = createRegions(store) · rg.get(id) · rg.ensure(app) → region · rg.save(region) · rg.deliver(region, slot) → stock
import { regionSites } from '../sim/region.js';

const KEY = id => `cairnhollow.region.${id}`;
const safe = (f, d = null) => { try { return f(); } catch { return d; } };

export function createRegions(store = globalThis.localStorage, onSave = null) {
  return {
    get: id => safe(() => JSON.parse(store.getItem(KEY(id)) || 'null')),
    save: r => { const ok = safe(() => { store.setItem(KEY(r.id), JSON.stringify(r)); return true; }, false); if (ok) onSave?.(); return ok; },
    /** The current town's region, made the first time it is asked for (this town is its home). */
    async ensure(app) {
      const M = app.mirror;
      let id = M.region?.id, r = id ? this.get(id) : null;
      if (!r) {
        id ||= 'r' + Date.now().toString(36);
        const size = M.size || 40;
        r = { id, seed: (M.seed || 1) * 31 + 7, sites: regionSites((M.seed || 1) * 31 + 7, { kind: M.kind || 'valley', size, name: M.name }), towns: [{ site: 0, slot: app.slot, name: M.name, race: M.race }], shipments: [] };
        this.save(r);
      }
      const me = r.towns.find(t => t.slot === app.slot);
      await app.host.command({ type: 'setRegion', id: r.id, site: me?.site ?? 0, sisters: Math.max(0, r.towns.length - 1), towns: r.towns.length });
      return r;
    },
    /** Wagons that have reached this town: their goods, and the region without them. */
    deliver(r, slot) {
      const here = r.shipments.filter(s => s.toSlot === slot), stock = {};
      for (const s of here) for (const [k, v] of Object.entries(s.stock)) stock[k] = (stock[k] || 0) + v;
      r.shipments = r.shipments.filter(s => s.toSlot !== slot);
      if (here.length) this.save(r);
      return here.length ? stock : null;
    },
  };
}
