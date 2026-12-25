// Cairnhollow — one House Kit for the whole page, loaded the first time something needs it (water wheels, stalls,
// ballistas, siege engines, a warband's camp).   houseKit(quality) → Promise<hk | null> · hkNow() → hk | null
let kit = null, loading = null;
export function houseKit(quality = 'medium') {
  return loading ||= import('../../../../housekit/js/housekit.js').then(m => m.createHouseKit({ quality: quality === 'high' ? 'medium' : 'low' })).then(k => (kit = k)).catch(e => { console.warn('[cairnhollow] House Kit', e); return null; });
}
export const hkNow = () => kit;
