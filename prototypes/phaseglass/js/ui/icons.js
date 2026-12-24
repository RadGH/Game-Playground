// Phaseglass icons: one thin-line set drawn for this game (24 × 24, round caps, currentColor).
const P = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  restart: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4 4.5v4.2h4.2"/>',
  back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  next: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  hint: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M5.6 18.4l1.7-1.7M16.7 7.3l1.7-1.7"/>',
  levels: '<circle cx="6" cy="6" r="1.9"/><circle cx="12" cy="6" r="1.9"/><circle cx="18" cy="6" r="1.9"/><circle cx="6" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="18" cy="12" r="1.9"/><circle cx="6" cy="18" r="1.9"/><circle cx="12" cy="18" r="1.9"/>',
  settings: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>',
  news: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  credits: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.2"/>',
  bug: '<path d="M8.5 9.5a3.5 3.5 0 0 1 7 0v5a3.5 3.5 0 0 1-7 0z"/><path d="M8.5 11.5H4.5M19.5 11.5h-4M8.5 15l-3.2 2.2M15.5 15l3.2 2.2M9.2 7.2 7.5 5M14.8 7.2 16.5 5"/>',
  gauge: '<path d="M4.5 16.5a8 8 0 1 1 15 0"/><path d="M12 14.5l3.8-5"/><circle cx="12" cy="14.8" r="1.2"/>',
  home: '<path d="M4.5 11.5 12 5l7.5 6.5"/><path d="M6.5 10.5v8.5h11v-8.5"/>',
  check: '<path d="M5.5 12.5l4.2 4.2 8.8-9.4"/>',
  lock: '<rect x="6.5" y="11" width="11" height="8.5" rx="2"/><path d="M9 11V8.5a3 3 0 0 1 6 0V11"/>',
  picture: '<rect x="4" y="5" width="16" height="14" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M12 7.6v1.1M12 15.3v1.1M7.6 12h1.1M15.3 12h1.1"/>',
  share: '<path d="M12 14.5V4M8 7.5l4-4 4 4"/><path d="M6.5 11.5h-1v8h13v-8h-1"/>',
  download: '<path d="M12 4v10.5M8 11l4 4 4-4"/><path d="M5 19.5h14"/>',
  wave: '<path d="M3.5 9c2.2-2.4 4.3-2.4 6.5 0s4.3 2.4 6.5 0 3-2 4-1.4"/><path d="M3.5 15c2.2-2.4 4.3-2.4 6.5 0s4.3 2.4 6.5 0 3-2 4-1.4"/>',
  resume: '<path d="M8 5.5v13l10.5-6.5z"/>',
};
export const icon = (name, size = 22) => `<svg class="pg-ico" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
