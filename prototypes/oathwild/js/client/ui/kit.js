// Oathwild's windows and toasts, on the playground UI Kit (uikit/: README there). Every in-game window and menu is one
// kit window in Oathwild's own look (the .ow-* classes in css/windows.css + css/world-windows.css): one framed panel, a
// header with the title and a close button, optional tabs, ONE scroller, an optional footer. Windows stack; Esc / the
// pad's B / the × close the top one; a redraw keeps every scroller and the focused control (lessons rule 12); a window
// that fills ~the whole screen goes full screen (rule 85); the tap that opened a window never answers it (rule 86).
//
//   const w = openWin({ id: 'bag', title: 'Bag', size: 'wide', tabs: [{ id: 'all', label: 'All' }] (or a function → worked out again at every render), render: (body, tab, w) => …, foot })
//   w.render()  redraw (keeps scroll) · w.close() · w.setTab(id) · w.el / w.body
//   toast(text, kind)  a short message near the top (two at most; the same text never twice at once — rule 42)
import { glyph } from './icons.js';
import { createWindows, CLASSES, esc } from '../../../../../uikit/js/windows.js';
import { createToasts } from '../../../../../uikit/js/toast.js';

const W = createWindows({ classes: CLASSES.oathwild, closeIcon: glyph('x', 22) });
export const windows = W;
export const windowsOpen = () => W.count();
export const topWin = () => W.top();
export const findWin = id => W.find(id);
export const onWindows = fn => W.onChange(fn);
export { esc };
export const openWin = opts => W.open(opts);
export const closeAll = () => W.closeAll();
export const toast = createToasts({ box: 'ow-toasts', item: 'ow-toast' });

/** Styled in-game questions (shared/dialog.js ask / tell / askText; promise based, never a browser popup). */
export { ask, tell, askText } from '../../../../../uikit/js/dialog.js';
