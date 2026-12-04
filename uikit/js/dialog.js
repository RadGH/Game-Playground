// The confirm dialog and friends live in shared/dialog.js (every game already imports them from there, and
// tests/shared-no-popups.test.js scans shared/). The kit hands them on unchanged so a game can take everything from
// one place: ask (yes / no) · askCheck (yes / no with a "don't ask again" tick box) · tell · askText · showCode.
// Style: shared/dialog.css (its own CSS variables), loaded by css/uikit.css.
export { ask, askCheck, tell, askText, showCode } from '../../shared/dialog.js';
