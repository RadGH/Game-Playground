// Deepmark — a dungeon's gates, levers, bars and hidden doors (round D16). Pure (Node + browser): the page runs it for a
// hero alone, the room server for a party, on the same Oathwild kit dungeon (kit.js: state.open, pullLever, openSecret).
//
// Found by a real act-1 run on a phone: the Dungeon Kit shuts the boss's room of every dungeon of two floors or more behind
// a portcullis whose lever stands in a side room (js/rules/briefs.js boss.gate), the view drew gate and lever, and nothing
// in Deepmark could pull it — no boss could be reached on foot. Here a mechanism is worked by walking up to it (a top-down
// game has no "use" on a wall): the lever within LEVER metres, a barred door's bar the same from its own side, a hidden
// door within SECRET metres of its cracked wall.
//
//   stepGates(Dg, heroes)        → [{ k: 'lever' | 'bar' | 'secret', id, gate }]   what the heroes just opened (state + walk change)
//   applyGate(Dg, ev)            the same opening on another page (the room's word); safe to run more than once
//   openList(Dg)                 → [{ k, id, gate }] everything open now (a page that joins late)
//   barred(Dg)                   → { gate: { x, z }, lever: { x, z } } while the boss's gate is shut, else null
export const LEVER = 2.6, SECRET = 3.2;

const near = (heroes, at, r) => heroes.some(h => h && !h.downed && h.alive !== false && Math.hypot(h.x - at[0], h.z - at[1]) <= r);
const kindOf = f => (f.kind === 'secret' ? 'secret' : f.mechanism === 'bar' ? 'bar' : 'lever');

export function stepGates(Dg, heroes) {
  const out = [], open = Dg?.state?.open; if (!open) return out;
  for (const f of Dg.plan.features || []) {
    if (f.kind === 'lever' && f.gate && !open[f.gate] && near(heroes, f.at, LEVER)) { Dg.pullLever(f.id); if (open[f.gate]) out.push({ k: kindOf(f), id: f.id, gate: f.gate }); }
    else if (f.kind === 'secret' && !open[f.id] && near(heroes, f.searchAt || f.at, SECRET)) { Dg.openSecret(f.id); if (open[f.id]) out.push({ k: 'secret', id: f.id, gate: f.id }); }
  }
  return out;
}

export function applyGate(Dg, ev) {
  const open = Dg?.state?.open; if (!open || !ev || open[ev.gate]) return false;
  if (ev.k === 'secret') Dg.openSecret(ev.gate); else Dg.pullLever(ev.id);
  return !!open[ev.gate];
}

export function openList(Dg) {
  const open = Dg?.state?.open || {}, out = [];
  for (const f of Dg?.plan?.features || []) {
    if (f.kind === 'lever' && f.gate && open[f.gate]) out.push({ k: kindOf(f), id: f.id, gate: f.gate });
    else if (f.kind === 'secret' && open[f.id]) out.push({ k: 'secret', id: f.id, gate: f.id });
  }
  return out;
}

export function barred(Dg) {
  const open = Dg?.state?.open; if (!open) return null;
  const g = (Dg.plan.features || []).find(f => f.kind === 'gate' && f.opens === 'lever' && !open[f.id] && (f.room === 'boss-room' || /boss/.test(f.id)));
  if (!g) return null;
  const lv = Dg.plan.features.find(f => f.kind === 'lever' && f.gate === g.id);
  return lv ? { gate: { x: g.at[0], z: g.at[1] }, lever: { x: lv.at[0], z: lv.at[1] } } : null;
}

/** What a page says when something opens. */
export const GATE_WORDS = {
  lever: 'You pull the lever. Somewhere a gate grinds open.',
  bar: 'You lift the bar. The door is open: a shorter way back.',
  secret: 'The cracked wall gives way: a hidden room.',
};
