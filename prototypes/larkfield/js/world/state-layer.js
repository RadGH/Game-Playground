// Larkfield — the state layer (PLAN §2.16, §5.1): what town projects change in the world, never the bake. PURE.
//
//   const L = createStateLayer(layer, save)     layer = data/world/state-layer.json; save = { open: [site ids], looks: { site: look } }
//   L.isOpen(site)              the site's project is done (barrier cleared, bridge mended, look 'after')
//   L.openProject(project)      → [site ids opened]  (a project's opening: every site and locked area it names)
//   L.setLook(site, look)       'before' | 'scaffold' | 'after' (scaffold = the 3 build days; still blocks)
//   L.lookOf(site)              the look to draw
//   L.blockers()                collider boxes that block walking / driving now ({ kind, at, w, d, yaw, y0, y1, site })
//   L.lockedAt(x, z)            the locked area { id, name, project } the point is in, or null (nobody enters it)
//   L.deckOpen(crossing)        the bridge's deck can be walked (its project is done)
//   L.save()                    { open, looks } — what a save keeps (§2.23)
// Every change bumps L.version (walk.js re-reads blockers when it changes).

function inPoly(P, x, z) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }

export function createStateLayer(layer, save = {}) {
  const sites = layer.sites, open = new Set(save.open || []), looks = { ...(save.looks || {}) };
  const L = {
    version: 0,
    sites,
    isOpen: id => open.has(id),
    lookOf: id => looks[id] || (open.has(id) ? 'after' : 'before'),
    setLook(id, look) { if (!sites[id]) return; looks[id] = look; if (look === 'after') open.add(id); L.version++; },
    openProject(project) {
      const done = [];
      for (const [id, s] of Object.entries(sites)) if (s.project === project && !open.has(id)) { open.add(id); looks[id] = 'after'; done.push(id); }
      for (const a of layer.locked) if (a.project === project && !open.has('area:' + a.id)) { open.add('area:' + a.id); done.push('area:' + a.id); }
      if (done.length) L.version++;
      return done;
    },
    blockers() {
      const out = [];
      for (const [id, s] of Object.entries(sites)) {
        if (!s.boxes?.length) continue;
        const closed = !open.has(id) && s.blocks?.walk;
        // a barrier blocks until opened; a look's own piece (mast, clock, ruin) is solid in every look
        if (closed || (!s.blocks?.walk && s.kind === 'look')) for (const b of s.boxes) out.push({ ...b, site: id });
      }
      return out;
    },
    lockedAt(x, z) {
      for (const a of layer.locked) if (!open.has('area:' + a.id) && inPoly(a.poly, x, z)) return { id: a.id, name: a.name, project: a.project };
      return null;
    },
    deckOpen(crossing) { const s = Object.entries(sites).find(([, q]) => q.crossing === crossing); return !s || open.has(s[0]); },
    save: () => ({ open: [...open].filter(id => !id.startsWith('area:')).sort(), looks: { ...looks } }),
  };
  // a save that lists a site as open also opens its project's areas
  for (const id of [...open]) { const p = sites[id]?.project; if (p) for (const a of layer.locked) if (a.project === p) open.add('area:' + a.id); }
  return L;
}
