// Tabard: swap single files for others (the art review page shows an artist's returned paintings and models this way).
// createTabard({ assetOverrides: { 'models/props/sallet_highmoor.glb': blobUrl, 'models/male/highmoor.webp': blobUrl } })
// Keys are paths inside avatar-3d/tabard/ (as the runtime asks for them); values are any URL (blob:, data:, https:).
// No DOM or three.js here, so Node tests import it.

/** Clean a user map: only string → string entries, keys without a leading './' or '/'. Empty → null. */
export function normalizeOverrides(map) {
  if (!map || typeof map !== 'object') return null;
  const out = {};
  for (const [k, v] of Object.entries(map)) if (typeof k === 'string' && typeof v === 'string' && v) out[k.replace(/^\.?\//, '')] = v;
  return Object.keys(out).length ? out : null;
}

/** path → the URL to load (the override, or the path unchanged). */
export function overrideResolver(map) {
  const m = normalizeOverrides(map);
  return m ? (p => m[p] || p) : (p => p);
}

/** A short tag that differs whenever the overrides that matter to a cache differ ('' when none). `filter(path)` picks
 *  which keys matter (e.g. only body paintings for the shared body paint). */
export function overrideTag(map, filter = () => true) {
  const m = normalizeOverrides(map); if (!m) return '';
  const keys = Object.keys(m).filter(filter).sort();
  return keys.length ? '|ov:' + keys.map(k => k + '=' + m[k]).join(';') : '';
}
