// Leaderboard Kit icons: one line set (24 x 24, round caps, currentColor). A game may pass its own `icon(name, size)`
// instead; it needs these names (or falls back to these drawings for the ones it lacks).
const P = {
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17"/>',
  device: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 17.5h2"/>',
  verified: '<path d="M12 3.2 14.2 5l2.8-.3.9 2.7 2.4 1.5-.9 2.7.9 2.7-2.4 1.5-.9 2.7-2.8-.3L12 20.8 9.8 19l-2.8.3-.9-2.7-2.4-1.5.9-2.7-.9-2.7 2.4-1.5.9-2.7 2.8.3z"/><path d="m8.8 12.2 2.2 2.2 4.2-4.6"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.8 20c.8-3.8 3.6-5.8 7.2-5.8s6.4 2 7.2 5.8"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3.5 3.5 0 0 0 3.8 4.2M16 6h3.5a3.5 3.5 0 0 1-3.8 4.2M12 13v4M8.5 20h7M9.5 17h5v3h-5z"/>',
  back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  next: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  restart: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4 4.5v4.2h4.2"/>',
  wait: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  shield: '<path d="M12 3.5 19 6v5.5c0 4.4-3 7.7-7 9-4-1.3-7-4.6-7-9V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 10.5v6M14 10.5v6"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.4"/>',
  board: '<path d="M4 20V11h4.5v9M9.75 20V5h4.5v15M15.5 20v-6H20v6M3 20h18"/>',
  pencil: '<path d="M4.5 19.5 5.3 15.6 15.8 5.1a2 2 0 0 1 2.9 0l.2.2a2 2 0 0 1 0 2.9L8.4 18.7z"/><path d="m14 7 3 3"/>',
  out: '<path d="M10 4.5H5.5v15H10M14.5 8 18.5 12l-4 4M18.5 12H9"/>',
};
export const ICON_NAMES = Object.keys(P);
export function kitIcon(name, size = 20) {
  const p = P[name] || P.info;
  return `<svg class="lb-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}
/** The game's icon when it has one by that name, else the kit's (a game's icon() that returns '' or an empty <svg> counts
 *  as missing). `has`: the game's list of names (an array) or test (name => bool), for an icon() that draws a stand-in
 *  for unknown names. */
export function iconWith(gameIcon, has = null) {
  if (!gameIcon) return kitIcon;
  const known = Array.isArray(has) ? n => has.includes(n) : typeof has === 'function' ? has : null;
  return (name, size) => {
    if (known && !known(name)) return kitIcon(name, size); let s = ''; try { s = gameIcon(name, size) || ''; } catch { s = ''; } return s && !/<svg[^>]*>\s*<\/svg>\s*$/.test(s) ? s : kitIcon(name, size); };
}
