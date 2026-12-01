// House Kit — stone styles (owner 2026-11-30: "yes please more stone styles would be useful", after castles and town
// walls all read as warm pale sandstone). Pure (no three.js). A stone is data in data/styles.json `stones`: which atlas
// look takes the place of the cut-stone look (`stone`) and of the rubble look (`fieldstone`), with a tint each, and the
// `trim` look for quoins, lintels and a keep's pilasters / string courses (cap stones). Anything already described with
// those looks is repainted in one pass, so every wall, tower, keep, plinth, chimney and step of a house or castle
// changes together; tints keep their light / dark and their small warm / cool shifts (a tint is divided by the
// reference tint of its look and multiplied by the stone's).
//
//   houseStone(h, S)                 the stone a house record picks: h.stone → its culture's → its style's → null
//   stoneDef(S, id)                  the stone's data, or null for the plain sandstone (nothing to repaint)
//   restoneParts(parts, def, trimTags)  parts repainted (new objects; the input is untouched)
//   stoneStyles(S, def)              S with every house style's quoin / lintel moved to the stone's trim (cached)
//   stoneIds(S)                      [{ id, label }] for a page or a game's menu
const isArr = Array.isArray;
/** the tint each swapped look is usually painted with (a tint this colour comes out as the stone's own tint) */
const REF = { stone: '#e0d8cc', fieldstone: '#a9a196' };

/** The stone's data, or null for the sandstone (the kit's original look: nothing to repaint) / an unknown id. */
export function stoneDef(S, id) {
  if (!id || !S.stones) return null;
  const d = S.stones[id];
  if (!d || id.startsWith('_') || !d.swap || !Object.keys(d.swap).length) return null;
  return { ...d, id };
}

/** Stone names for a menu. */
export const stoneIds = S => Object.entries(S.stones || {}).filter(([k]) => !k.startsWith('_')).map(([id, s]) => ({ id, label: s.label }));

/** The stone a house record picks: its own `stone`, else its culture's, else its style's; 'sandstone' / none = null. */
export function houseStone(h, S) {
  const land = h.kind ? S.landmarks?.[h.kind] : null;
  const styleId = h.style || land?.style || 'timber';
  const cul = h.culture ? S.cultures?.[h.culture] : null;
  return h.stone || cul?.stone || S.styles?.[styleId]?.stone || null;
}

const hexRGB = h => { const n = parseInt(String(h || '#ffffff').slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbHex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
/** old tint ÷ the look's reference tint × the stone's tint, per channel */
function mapTint(old, ref, to) {
  const o = hexRGB(old), r = hexRGB(ref), t = hexRGB(to);
  return rgbHex(o.map((v, i) => t[i] * Math.min(1.25, v / Math.max(1, r[i]))));
}

/** Every [look, tint] in the parts whose look the stone swaps → the stone's look and a mapped tint. `trimTags`: part tags
 *  (a keep's pilasters, string courses, lintels) painted with the stone's trim instead. */
export function restoneParts(parts, def, trimTags = null) {
  if (!def) return parts;
  const ref = def.ref || {}, sw = def.swap;
  const one = (look, tint, trim) => {
    if (!sw[look]) return null;
    if (trim && def.trim) return [def.trim[0], mapTint(tint, ref[look] || REF[look] || '#e0d8cc', def.trim[1])];
    return [sw[look][0], mapTint(tint, ref[look] || REF[look] || '#e0d8cc', sw[look][1])];
  };
  return parts.map(p => {
    const trim = !!(trimTags && p.tag && trimTags.includes(p.tag));
    let q = null;
    const set = (k, v) => { if (!q) q = { ...p }; q[k] = v; };
    if (p.m && sw[p.m]) { const r = one(p.m, p.t, trim); set('m', r[0]); set('t', r[1]); }
    for (const k of ['top', 'edge']) if (isArr(p[k]) && sw[p[k][0]]) set(k, one(p[k][0], p[k][1], false));
    for (const k of ['under', 'down']) if (typeof p[k] === 'string' && sw[p[k]]) set(k, sw[p[k]][0]);
    if (p.cells) {
      let cells = null;
      for (const [key, v] of Object.entries(p.cells)) if (isArr(v) && sw[v[0]]) { cells = cells || { ...p.cells }; cells[key] = one(v[0], v[1], false); }
      if (cells) set('cells', cells);
    }
    return q || p;
  });
}

/** S with each house style's quoins and lintels in the stone's trim (cached per S and stone). */
const cache = new WeakMap();
export function stoneStyles(S, def) {
  if (!def?.trim) return S;
  let m = cache.get(S); if (!m) cache.set(S, m = new Map());
  if (m.has(def.id)) return m.get(def.id);
  const styles = {};
  for (const [id, st] of Object.entries(S.styles)) {
    const o = { ...st };
    if (def.swap[o.quoin]) { o.quoinTint = mapTint(o.quoinTint, REF[o.quoin] || '#e0d8cc', def.trim[1]); o.quoin = def.trim[0]; }
    if (isArr(o.lintel) && def.swap[o.lintel[0]]) o.lintel = [def.trim[0], mapTint(o.lintel[1], REF[o.lintel[0]] || '#e0d8cc', def.trim[1])];
    styles[id] = o;
  }
  const S2 = { ...S, styles };
  m.set(def.id, S2);
  return S2;
}
