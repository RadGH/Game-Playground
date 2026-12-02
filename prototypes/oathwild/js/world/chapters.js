// Oathwild — chapters: the Vale opens one stretch at a time (owner 2026-11-30: "Oathwild starting out is confusing …
// one clear way forward, and everything else off limits basically. Like nwn2"). Pure: no DOM, no three.js. The server
// turns a player back at the edge of a closed chapter (server/world.js), the browser predicts the same stop (no rubber
// band), draws a misty veil along the edge (render/chapter-veil.js) and fogs closed land on the maps (ui/win-map.js).
//
//   const L = chapterLocks(chapters, map)        chapters = data/chapters.json (null/undefined = nothing is ever closed)
//   L.list(ws)            → [{ id, n, title, levels, areas, line, closed, opensAfter, open }]
//   L.openSet(ws)         → Set of open chapter ids (cheap; call per step)
//   L.lockedAt(open, x, z) → the closed chapter at a spot, or null (open land)
//   L.chapterAt(x, z)     → the chapter a spot belongs to (open or not), or null
//   L.current(ws)         → the newest open chapter (what the HUD names), L.next(ws) → the next closed one, or null
//   L.pointClosed(ws, id) → why a travel point is still closed (plain words), or null
//   L.alwaysOpen          → [{ at, radius }] land open from the start whatever the story (data/chapters.json alwaysOpen:
//                           the Grand Arena and its forecourt, #224)
//
// Which chapter a spot is in: the land is cut into map.json `areas` (circles). A spot inside any OPEN chapter's circle
// is open (generous where circles overlap, so a road between two open areas never pinches shut); a spot inside only
// closed circles belongs to the one it is deepest in; a spot outside every circle belongs to the nearest one (distance
// measured in radii). So every metre of the map has a chapter and the edges follow the areas' shapes.
export function chapterLocks(chapters, map) {
  const C = chapters?.chapters || [];
  const areas = (map?.areas || []).filter(a => Array.isArray(a.at) && a.radius > 0);
  const chapOfArea = new Map();
  for (const ch of C) for (const id of ch.areas || []) chapOfArea.set(id, ch);
  const known = areas.filter(a => chapOfArea.has(a.id));
  const alwaysOpen = (chapters?.alwaysOpen || []).map(a => ({ at: a.at || map?.places?.[a.place]?.at || null, radius: a.radius || 0 })).filter(a => a.at && a.radius > 0);
  const inAlways = (x, z) => alwaysOpen.some(a => Math.hypot(x - a.at[0], z - a.at[1]) < a.radius);
  const isOpen = (ws, ch) => !ch.opensAfter || !!ws?.quests?.[ch.opensAfter]?.done;
  const openSet = ws => new Set(C.filter(ch => isOpen(ws, ch)).map(ch => ch.id));
  function chapterAt(x, z) {
    let best = null, bd = Infinity;
    for (const a of known) { const d = Math.hypot(x - a.at[0], z - a.at[1]) / a.radius; if (d < bd) { bd = d; best = a; } }
    return best ? chapOfArea.get(best.id) : null;
  }
  function lockedAt(open, x, z) {
    if (!C.length) return null;
    if (inAlways(x, z)) return null;
    let deep = null, dd = Infinity, near = null, nd = Infinity;
    for (const a of known) {
      const d = Math.hypot(x - a.at[0], z - a.at[1]) / a.radius, ch = chapOfArea.get(a.id);
      if (d < 1) { if (open.has(ch.id)) return null; if (d < dd) { dd = d; deep = ch; } }
      if (d < nd) { nd = d; near = ch; }
    }
    const ch = deep || near;
    return ch && !open.has(ch.id) ? ch : null;
  }
  return {
    has: C.length > 0, chapters: C, alwaysOpen,
    list: ws => C.map(ch => ({ ...ch, open: isOpen(ws, ch) })),
    openSet, lockedAt, chapterAt,
    current: ws => [...C].reverse().find(ch => isOpen(ws, ch)) || null,
    next: ws => C.find(ch => !isOpen(ws, ch)) || null,
    pointClosed(ws, id) {
      const p = chapters?.points?.[id];
      if (!p || !p.after || ws?.quests?.[p.after]?.done) return null;
      return p.closed || 'That way is not open yet.';
    },
  };
}
