// Farhaul — the item and tool pictures for the bag, the belt and the prompts: one flat two-tone SVG style for the whole
// game (lessons 17: one icon style; no emoji). Placeholders until Icon Kit paints a picture per item (design §15).
//   itemIcon(id, kind) → '<svg …>'      beltIcon(slot) → '<svg …>' (an empty belt slot's outline)
const svg = (body, tone = '#e9c46a') => `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="--tone:${tone}">${body}</svg>`;
const fill = 'fill="var(--tone)"';

const BY_ID = {
  log: svg(`<rect x="5" y="11" width="22" height="10" rx="5" ${fill}/><ellipse cx="24" cy="16" rx="3" ry="5" fill="#f3d9a4"/><path d="M23 14.5c1 .6 1 2.4 0 3"/>`, '#a8784a'),
  stone: svg(`<path d="M6 22l3-9 7-4 8 3 3 9-6 4H11z" ${fill}/><path d="M12 14l3 4 6-2"/>`, '#b9b3aa'),
  iron_ore: svg(`<path d="M6 22l3-9 7-4 8 3 3 9-6 4H11z" ${fill}/><circle cx="13" cy="17" r="1.6" fill="#7a3d22"/><circle cx="19" cy="20" r="1.4" fill="#7a3d22"/><circle cx="20" cy="14" r="1.2" fill="#7a3d22"/>`, '#b4704c'),
  hand_axe: svg(`<path d="M10 27L22 9"/><path d="M18 7c4-1 7 1 8 5l-6 2-4-4z" ${fill}/>`, '#c9d2d8'),
  steel_axe: svg(`<path d="M10 27L22 9"/><path d="M17 6c5-1 9 2 9 7l-7 2-4-5z" ${fill}/>`, '#9fc3dd'),
  chainsaw: svg(`<rect x="4" y="13" width="10" height="9" rx="2" ${fill}/><path d="M14 15h13a2 2 0 010 4H14"/><path d="M16 15v4M20 15v4M24 15v4"/>`, '#e07a3a'),
  hand_pick: svg(`<path d="M16 28V10"/><path d="M5 12c6-5 16-5 22 0" ${fill}/>`, '#c9d2d8'),
  steel_pick: svg(`<path d="M16 28V10"/><path d="M4 12c7-6 17-6 24 0" ${fill}/>`, '#9fc3dd'),
  scanner: svg(`<rect x="8" y="5" width="16" height="22" rx="3" ${fill}/><circle cx="16" cy="14" r="5" fill="#123"/><path d="M16 14l3-2"/><path d="M12 22h8"/>`, '#6fd3c8'),
  builder: svg(`<path d="M6 26h20M9 26V14l7-6 7 6v12" ${fill}/><path d="M13 26v-6h6v6"/>`, '#e9c46a'),
  repair_kit: svg(`<rect x="5" y="10" width="22" height="16" rx="3" ${fill}/><path d="M12 10V7h8v3M16 14v8M12 18h8"/>`, '#e76f51'),
};
const BY_KIND = {
  raw: svg(`<path d="M7 21l4-10 10-2 4 9-6 6H10z" ${fill}/>`, '#b9a07a'),
  refined: svg(`<rect x="7" y="9" width="18" height="14" rx="2" ${fill}/><path d="M7 16h18"/>`, '#c8c0b0'),
  part: svg(`<circle cx="16" cy="16" r="8" ${fill}/><circle cx="16" cy="16" r="3"/>`, '#a9b8c6'),
  rare: svg(`<path d="M16 4l8 10-8 14-8-14z" ${fill}/><path d="M8 14h16"/>`, '#8fe3ff'),
  ammo: svg(`<path d="M10 26V12l3-5 3 5v14zM17 26V12l3-5 3 5v14z" ${fill}/>`, '#d8b45a'),
  tool: svg(`<path d="M8 26L22 10"/><circle cx="23" cy="9" r="4" ${fill}/>`, '#c9d2d8'),
  weapon: svg(`<path d="M8 26L24 8l1 4-14 15z" ${fill}/>`, '#c9d2d8'),
  outfit: svg(`<path d="M11 6l5 3 5-3 6 5-3 4-2-1v12H10V14l-2 1-3-4z" ${fill}/>`, '#7fa37a'),
  chip: svg(`<rect x="9" y="9" width="14" height="14" rx="2" ${fill}/><path d="M12 5v4M16 5v4M20 5v4M12 23v4M16 23v4M20 23v4"/>`, '#7fd1a0'),
};
const BELT_EMPTY = {
  axe: svg(`<path d="M10 27L22 9" opacity=".45"/><path d="M18 7c4-1 7 1 8 5l-6 2-4-4z" opacity=".45"/>`),
  pick: svg(`<path d="M16 28V10" opacity=".45"/><path d="M5 12c6-5 16-5 22 0" opacity=".45"/>`),
  scanner: svg(`<rect x="8" y="5" width="16" height="22" rx="3" opacity=".45"/>`),
  builder: svg(`<path d="M6 26h20M9 26V14l7-6 7 6v12" opacity=".45"/>`),
  repair: svg(`<rect x="5" y="10" width="22" height="16" rx="3" opacity=".45"/><path d="M16 14v8M12 18h8" opacity=".45"/>`),
};

export const itemIcon = (id, kind) => BY_ID[id] || BY_KIND[kind] || BY_KIND.raw;
export const beltIcon = slot => BELT_EMPTY[slot] || BY_KIND.tool;
