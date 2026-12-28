// Far Wilds — the game's one icon set (lessons 17: one style per game): bold rounded line glyphs drawn in SVG, in the
// button's own colour. Spell pictures are Oathwild's own icons (its Icon Kit), shown inside their frames.
const P = {
  attack: '<path d="M5 19 19 5M14 5h5v5M5 14l5 5M3.5 20.5 6 18"/>',
  skill: '<path d="M12 2.5 14.2 9.8 21.5 12l-7.3 2.2L12 21.5l-2.2-7.3L2.5 12l7.3-2.2z"/>',
  dodge: '<path d="M4 15c3 4 10 5 14 0M18 15l1-5-5 1M4 9c2-4 7-5 10-3"/>',
  ult: '<path d="M12 2l2.6 6.2L21 9l-5 4.4 1.5 6.6L12 16.6 6.5 20 8 13.4 3 9l6.4-.8z"/><circle cx="12" cy="12" r="2.2"/>',
  bag: '<path d="M6 8h12l1 12H5zM9 8V6a3 3 0 0 1 6 0v2"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  play: '<path d="M8 5v14l11-7z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  news: '<path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"/>',
  credits: '<path d="M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z"/>',
  bug: '<path d="M8 9h8v6a4 4 0 0 1-8 0zM12 9V6M9 6l-2-2M15 6l2-2M4 13h4M16 13h4M5 18l3-2M19 18l-3-2"/>',
  gauge: '<path d="M4 17a8 8 0 1 1 16 0M12 17l4-6"/>',
  home: '<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>',
  keys: '<path d="M3 7h18v10H3zM6 10h1M10 10h1M14 10h1M18 10h0M7 14h10"/>',
  sound: '<path d="M4 10h4l5-4v12l-5-4H4zM16 9a4 4 0 0 1 0 6"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  dice: '<path d="M4 4h16v16H4z"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="15" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/>',
  talk: '<path d="M4 5h16v10H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  trophy: '<path d="M7 4h10v4a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M9 17h6"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  stone: '<path d="M9 21V8l3-5 3 5v13M6 21h12M10 12h4"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 5v16M8 7h7"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4"/>',
  bed: '<path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M7 11a1.5 1.5 0 1 0 0-.01"/>',
  board: '<path d="M4 4h16v12H4zM8 16v5M16 16v5M7 8h6M7 11h10"/>',
  skull: '<path d="M5 11a7 7 0 0 1 14 0v4h-2v4H7v-4H5z"/><circle cx="9.5" cy="11.5" r="1.5"/><circle cx="14.5" cy="11.5" r="1.5"/>',
};
export function icon(id, size = 22) {
  return `<svg class="fw-ico" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[id] || P.skill}</svg>`;
}
