// Where the Spell Kit's visuals live (K10, 2026-12-04: the owner's "move the spell visuals data into the kit"): the
// kit owns every visual in ../data/visuals.json; a GAME keeps only its own file with the mapping — `spells` (its
// spell id → a visual id or { visual, school, scale }), `fallback`, and `"kitVisuals": true` — plus, optionally, a
// few `visuals` of its own that only it uses (they win over the kit's of the same id). Pure: Node tests use it too.
//
//   mergeVisuals(kitDoc, gameDoc)          → one { visuals, spells, fallback, … } the kit reads (setVisuals)
//   loadVisualsDoc(doc | url, { fetch })   → the same, fetching the kit's file when the game's says kitVisuals
//   KIT_VISUALS_URL                        the kit's own file

export const KIT_VISUALS_URL = new URL('../data/visuals.json', import.meta.url);

/** The kit's visuals under the game's own (the game's win by id); the game's mapping, fallback and the rest kept. */
export function mergeVisuals(kitDoc, gameDoc = {}) {
  const { kitVisuals, visuals: own, ...rest } = gameDoc || {};
  return { ...rest, visuals: { ...(kitDoc?.visuals || {}), ...(own || {}) } };
}

/** A game's visuals file (an object or a URL), with the kit's visuals merged in when it asks for them. */
export async function loadVisualsDoc(doc, { fetch: get = globalThis.fetch } = {}) {
  const json = u => get(u).then(r => { if (!r.ok) throw new Error(`${u} ${r.status}`); return r.json(); });
  const game = typeof doc === 'string' || doc instanceof URL ? await json(doc) : doc;
  if (!game) return null;
  if (!game.kitVisuals) return game;
  return mergeVisuals(await json(KIT_VISUALS_URL), game);
}
