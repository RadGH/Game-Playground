// Menus with a controller, on the playground UI Kit's menu navigation (uikit/js/nav.js; report #14, 2026-10-23:
// "Controller doesn't work on the lobby menu"). The d-pad or left stick moves a highlight between the buttons of the TOP
// layer — the last open .wr-sheet (or a shared .modal), else the screen root #ui — A presses it, B goes back. While a
// chapter is being played the pad belongs to the hero (busy), except when a sheet is open; the join screen reads pads
// itself.
import { createPadNav, SHARED_LAYERS } from '../../../../uikit/js/nav.js';

/** The game's wrapper: a pad navigator plus layers (sheets) that take the pad from the hero while open. */
export function installPadNav({ busy = () => false } = {}) {
  const back = () => {
    const top = [...document.querySelectorAll('.modal, .wr-sheet')].pop();
    if (top) { const b = top.querySelector('[data-back], [data-close], .gdlg-cancel, .wn-x, .cr-x'); if (b) { b.click(); return true; } }
    document.querySelector('#ui [data-back]')?.click();
    return true;
  };
  const sheetOpen = () => !!document.querySelector('.modal, .wr-sheet');
  const nav = createPadNav({ layers: `${SHARED_LAYERS}, .wr-sheet`, busy: () => !sheetOpen() && busy(), back });
  return { nav };
}
