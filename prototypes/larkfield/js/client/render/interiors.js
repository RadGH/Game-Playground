// Larkfield — furniture inside the buildings you can walk into (R2, 2026-12-02; PLAN §4.8 interiors, G9 cutaway in place).
// data/interiors/<id>.json lists each room's furniture in the building's front frame (the same boxes js/world/interior.js
// gives the sim to walk round); every row names the House Kit piece that draws it (`piece`, housekit/js/trades.js
// FURNITURE: bed, tv-set, radio-set, armchair, shop-counter, shop-shelf, seed-rack…) and which way its front looks
// (`facing`, degrees: 0 toward the front door, 180 toward the back wall, 90 toward −x, −90 toward +x). The pieces are
// built through the kit's own door (hk.build props) on its ONE atlas material, standing on the house's floor, so a
// cutaway shows the room furnished and nothing new is modelled here.
//
//   const props = furnitureProps(list, houses, looks)   looks = { site → before | after } (state layer interiorLooks: the
//                                                  Crier press old / new, the library's east shelf sparse / full)
//   list = src.furnishings() rows { place, interior, house }; houses = R.houses
//   const built = hk.build({ props }, { chunk: 64 })   → one merged mesh per chunk (R.loadWorld does this)
export const PIECE = {   // an interior row's kind → its House Kit piece when the row names none
  bed: 'bed', dresser: 'dresser', stove: 'kitchen-stove', fridge: 'fridge', worktop: 'worktop', table: 'dining-table', armchair: 'armchair',
  tv: 'tv-set', radio: 'radio-set', counter: 'shop-counter', shelf: 'shop-shelf', rack: 'radio-rack', barrel: 'barrel', seed_rack: 'seed-rack',
  scale: 'feed-scale', sacks: 'feed-sacks', hay: 'hay-bales',
};

/** Interior rows → House Kit prop placements (world metres, on the house's floor). */
export function furnitureProps(list = [], houses = [], looks = {}) {
  const out = [];
  for (const { interior: I, house: h } of list) {
    // the floor: the drawn building's own floor height (its plinth), else its settlement's pad
    let floor = h.y ?? 0, bd = 1.5;
    for (const H of houses) { const d = Math.hypot(H.at[0] - h.at[0], H.at[1] - h.at[1]); if (d < bd && H.floorY != null) { bd = d; floor = H.floorY; } }
    const [, D] = I.size, c = Math.cos(h.facing), s = Math.sin(h.facing);
    const F = (x, z) => { const lz = -D / 2 + z; return [h.at[0] + x * c + lz * s, h.at[1] - x * s + lz * c]; };
    for (const f of I.furniture || []) {
      const kind = f.piece || PIECE[f.kind]; if (!kind) continue;
      const turn = (f.facing || 0) * Math.PI / 180, side = Math.abs(Math.sin(turn)) > 0.7;
      const stage = f.site ? (looks[f.site] || 'before') : null;
      const extra = !stage ? {} : f.looks ? { look: f.looks[stage] || f.looks.before } : kind === 'bookshelf' ? { fill: stage === 'after' ? 1 : 0.3 } : {};
      out.push({ kind, at: F(f.at[0], f.at[1]), facing: h.facing + turn, size: side ? [f.size[1], f.size[0]] : f.size.slice(), h: f.h, y: floor, place: I.id, id: f.id, ...extra, ...(f.site ? { site: f.site } : {}) });
    }
  }
  return out;
}
