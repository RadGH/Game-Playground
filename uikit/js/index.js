// UI Kit — one import for the shared UI and input pieces every game was copying (README.md).
export { createPadNav, pickNext, createRepeater, padMenuState, nudgeRange, FOCUSABLE, SHARED_LAYERS } from './nav.js';
export { createStick, bindButtons, freshTouchReset, createTouchControls, stickVector } from './touch.js';
export { createBindings, findConflicts, normalizeAction, keyName, padName, PAD_NAMES } from './bindings.js';
export { bindingTableHtml, wireBindingTable, listenForInput } from './rebind.js';
export { createReporter, openReport, screenshot, looksBlank, blankPixels, blankPicture, deviceContext, REPORT_TEXT, MAX_SHOT, MAX_TEXT } from './report.js';
export { openLagReport, diagnostics, lagPayload, lagTiles, gpuInfo, hiddenSeconds, drawLagGraph, LAG_TEXT } from './lagreport.js';
export { createWindows, CLASSES, SHARED_DIALOGS, keepView, restoreView, redrawKeeping, viewKey, fillsScreen, esc } from './windows.js';
export { tapGuard, swallowClick } from './tapguard.js';
export { createToasts, planToast } from './toast.js';
export { applyTheme, themeVars, loadThemes, THEME_KEYS } from './theme.js';
export { ask, askCheck, tell, askText, showCode } from './dialog.js';
