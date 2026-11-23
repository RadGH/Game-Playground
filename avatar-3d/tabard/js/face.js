// Tabard face layer (round 4) — STUB until the face track lands: eyes, lids, brows, beard, marks drawn on the face
// mesh's own texture. Contract (tabard.js): createFace(ctx) → { set(look), update(dt), dispose() }; defaultLook(body).
export function defaultLook(body) {
  return body === 'female'
    ? { skin: { color: '#e7b48f' }, hair: { id: 'ponytail', color: '#5a3a22' }, eyes: { id: 'almond', color: '#5a3a22' }, brows: { id: 'soft' }, extras: { id: 'none' }, facialHair: { id: 'none' } }
    : { skin: { color: '#e7b48f' }, hair: { id: 'short', color: '#3b2618' }, eyes: { id: 'round', color: '#5a3a22' }, brows: { id: 'straight' }, extras: { id: 'none' }, facialHair: { id: 'short_beard' } };
}
export async function createFace() { return { async set() {}, update() {}, dispose() {} }; }
