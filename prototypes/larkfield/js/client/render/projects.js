// Larkfield — the town projects' looks in the world (PLAN §2.16, §5.1; helper A's A10 note): the state layer
// (js/world/state-layer.js over data/world/state-layer.json) says which look each site shows — before (the fallen
// trees across the Mill Road, the beached ferry, the bare square), scaffold (the 3 build days) or after (the log pile,
// the moored ferry, the lamps lit). Every site's current piece is a House Kit prop, all of them built as ONE chunked
// mesh through hk.build({ props }); a change of look (the snapshot's stateLayer, a dev hook) rebuilds it. Round 1 drew
// none of these, not even the barriers that block the roads — now they stand where the walk says they are.
//
//   const P = createProjects(root, { layer, hk, heightAt, style })
//   P.set({ open, looks })    the save's / snapshot's state layer (cheap when nothing changed)
//   P.interiorLooks() → { site → before | after }      (the Crier press, the library shelf: render/interiors.js rows)
//   P.stats → { pieces, version, sites: { site: look } }
import { createStateLayer } from '../../world/state-layer.js';

export function createProjects(root, { layer = null, hk = null, heightAt = () => 0, style = null, onInteriors = null } = {}) {
  let L = null, key = '', built = null, count = 0, version = 0;
  function rebuild() {
    built?.dispose?.(); if (built?.group) root.remove(built.group); built = null; count = 0;
    if (!L || !hk) return;
    const props = L.pieces().filter(p => p.kind).map(p => ({ ...p, at: [p.at[0], p.at[1]] }));
    count = props.length;
    if (!props.length) return;
    try {
      built = hk.build({ seed: 31, props }, { groundAt: heightAt, chunk: 64 });
      built.group.name = 'town projects';
      style?.(built.group);
      root.add(built.group);
    } catch (e) { console.warn('[larkfield] project pieces', e?.message); }
    version++;
  }
  const api = {
    set(state = {}) {
      if (!layer) return false;
      const k = JSON.stringify([state.open || [], state.looks || {}]);
      if (k === key) return false;
      const before = L ? JSON.stringify(L.interiorLooks()) : null;
      key = k; L = createStateLayer(layer, { open: state.open || [], looks: state.looks || {} });
      rebuild();
      const now = JSON.stringify(L.interiorLooks());
      if (before !== now) onInteriors?.(L.interiorLooks());
      return true;
    },
    interiorLooks: () => (L ? L.interiorLooks() : {}),
    lookOf: site => (L ? L.lookOf(site) : 'before'),
    get stats() { return { pieces: count, version, sites: L ? Object.fromEntries(Object.keys(layer.sites).map(id => [id, L.lookOf(id)])) : {} }; },
  };
  return api;
}
