// Emotes (2026-12-03, Tabard's extra clips in the game): wave, bow, cheer, sit down, dance… — from the ☰ menu's Emotes
// row or G. Tap one: the window closes and your hero does it; everyone near sees it (the server relays act 'emote' as
// an 'emote' event). One-shot emotes play once; sit, kneel, pray, dance and lie down hold until you move. Phone: big
// tiles in a grid that scrolls (lessons rule 11), the controller lands on the first tile (rule 27).
import { openWin, esc } from './kit.js';
import { glyph } from './icons.js';
import { EMOTES } from '../../game/emotes.js';

export function open(app) {
  const w = openWin({
    id: 'emotes', title: 'Emotes', size: 'narrow', cls: 'ow-menu ow-emotes',
    render(body) {
      body.innerHTML = `<div class="ow-menu-grid">${EMOTES.map(e => `<button type="button" class="ow-menu-tile" data-emote="${esc(e.id)}">${glyph(e.hold ? 'people' : 'hand', 26)}<span>${esc(e.label)}</span></button>`).join('')}</div>`;
      body.querySelectorAll('[data-emote]').forEach(b => { b.onclick = () => { app.act('emote', { e: b.dataset.emote }); w.close(); }; });
    },
  });
  return w;
}
