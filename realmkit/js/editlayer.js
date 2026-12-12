// Realm Kit — the player edits layer on a page (H4, 2026-12-12): keeps the workers' copy of realm.edits in step and
// rebuilds what an edit changes — the ground pieces, the tree tiles, the grass and rock tiles, the map pieces and any
// Drive Kit ground patch over it — and puts the trees and rocks an edit clears into the felled list (Tree Kit's
// world-edits list), so they stay gone when the edit is removed. Used by the review page (js/page.js) and
// createRealmView (js/view.js); the pure list is js/groundedits.js.
//
//   const layer = attachEditLayer({ realm, pool, ground, trees, detail, maps, treeEdits, drive: () => drive, lag })
//   await layer.ready                 the workers hold the list (after a saved list was loaded)
//   layer.busy                        pieces / tiles still being built again (0: every view shows the edited ground)
//   layer.last                        { type, id, ms (edit → everything rebuilt), mainMs (this thread's own work), nodes,
//                                       treeTiles, detailTiles, mapPieces, patches, cleared: { trees, rocks } }
//   layer.dispose()
//   await sendEditsFirst(realm, pool, savedGroundJSON, treeEdits)   before the ground is built (then initial: false)
import { treeId } from '../../treekit/js/edits.js';

export function attachEditLayer({ realm, pool, ground = null, trees = null, detail = null, maps = null, treeEdits = null, drive = () => null, lag = null, onRebuilt = () => {}, initial = true }) {
  const E = realm.edits;
  let chain = Promise.resolve(), last = null, watching = null, clearing = 0;
  /** Every worker gets the whole list (small: a few hundred bytes an edit). */
  const sendList = () => pool.all({ op: 'gedits', json: E.toJSON() });
  /** The felled list's rocks (species 'rock.*') to every worker: a cleared rock stays gone. */
  const rockIds = () => (treeEdits ? treeEdits.list().filter(r => r.sp.startsWith('rock.')).map(r => r.id) : []);
  let rocksSent = 0;
  const sendRocks = () => { const ids = rockIds(); if (!ids.length && !rocksSent) return Promise.resolve(); rocksSent = ids.length; return pool.all({ op: 'clearedRocks', ids }); };

  function rebuild(rects, info) {
    const t0 = performance.now(), out = { ...info, nodes: 0, treeTiles: 0, detailTiles: 0, mapPieces: 0, patches: 0 };
    for (const r of rects) {
      out.nodes += ground?.refresh(r) || 0;
      out.treeTiles += trees?.refresh(r) || 0;
      out.detailTiles += detail?.refresh(r) || 0;
      out.mapPieces += maps?.refreshArea(r) || 0;
    }
    out.mainMs = performance.now() - t0;
    return out;
  }
  /** Watch the rebuild until every view shows the edited ground: layer.last.ms. */
  function watch(out, t0) {
    watching = { out, t0 };
    const tick = () => {
      if (watching?.out !== out) return;
      if (clearing + (ground?.refreshing || 0) + (trees?.refreshing || 0) + (detail?.refreshing || 0) > 0) { setTimeout(tick, 16); return; }
      out.ms = Math.round(performance.now() - t0); last = out; watching = null;
      lag?.note?.(`edit ${out.type} ${out.id ?? ''} rebuilt in ${out.ms} ms (${out.nodes} pieces, ${out.treeTiles} tree tiles, ${out.detailTiles} grass tiles, ${out.mapPieces} map pieces; this thread ${out.mainMs.toFixed(1)} ms)`);
      onRebuilt(out);
    };
    tick();
  }

  const off = E.onChange(ev => {
    const t0 = performance.now(), rects = ev.rects || (ev.bounds ? [ev.bounds] : []);
    // a vehicle's ground patch at once (this thread's realm has the edit already: nothing to wait for)
    let patches = 0;
    for (const r of rects) patches += drive()?.drive?.refreshGround?.(...r) || drive()?.refreshGround?.(...r) || 0;
    const patchMs = performance.now() - t0;
    chain = chain.then(async () => {
      await sendList();
      const out = rebuild(rects, { type: ev.type, id: ev.rec?.id ?? null, cleared: { trees: 0, rocks: 0 } });
      out.patches = patches; out.mainMs += patchMs;
      if (ev.type === 'add' && treeEdits) clearing++;
      last = out; watch(out, t0);
      // what this edit took: into the felled list (state 'gone', nothing lying), so it stays gone without the edit
      if (ev.type === 'add' && treeEdits) {
        const c = await pool.call({ op: 'editCleared', edit: ev.rec.id, detail: detail?.opts || {} });
        const now = Date.now(), rows = [];
        for (const [x, z, key] of c.trees) { const sp = key.split('|')[0], id = treeId(x, z, sp); if (!treeEdits.get(id)) rows.push([id, 'gone', 0, 'none', 0, 'clear', now]); }
        for (const [x, z, kind] of c.rocks) { const id = treeId(x, z, 'rock.' + kind); if (!treeEdits.get(id)) rows.push([id, 'gone', 0, 'none', 0, 'clear', now]); }
        out.cleared = { trees: c.trees.length, rocks: c.rocks.length };
        // (one record at a time hides each tree where it is drawn; a whole merge re-filters every tile — only for a lot)
        if (rows.length > 300) treeEdits.merge({ trees: rows });
        else for (const [id, state, fall, lie, h, cause, t] of rows) treeEdits.set({ id, state, fall, lie, h, cause, t });
        if (c.rocks.length) await sendRocks();
        clearing--;
      }
    }).catch(e => { clearing = 0; console.warn('realmkit edits', e?.message || e); });
  });
  // initial = false: the workers were given the list (and the rocks) before anything was built (sendEditsFirst below)
  const ready = chain = chain.then(async () => { if (!initial) { rocksSent = rockIds().length; return; } if (E.count) await sendList(); await sendRocks(); if (E.count) { const all = E.list().map(r => E.bounds(r)); rebuild(all, { type: 'load' }); } });
  return {
    ready,
    get last() { return last; },
    get busy() { return clearing + (ground?.refreshing || 0) + (trees?.refreshing || 0) + (detail?.refreshing || 0) + (watching ? 1 : 0); },
    dispose() { off(); },
  };
}

/** Before anything is drawn: a saved list into the realm and every worker, and the felled list's rocks (then
 *  attachEditLayer({ …, initial: false }) — nothing has to be built twice). */
export async function sendEditsFirst(realm, pool, groundJSON, treeEdits = null) {
  if (groundJSON) realm.edits.load(groundJSON);
  if (realm.edits.count) await pool.all({ op: 'gedits', json: realm.edits.toJSON() });
  const ids = treeEdits ? treeEdits.list().filter(r => r.sp.startsWith('rock.')).map(r => r.id) : [];
  if (ids.length) await pool.all({ op: 'clearedRocks', ids });
}
