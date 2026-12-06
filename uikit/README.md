# UI Kit — menus, controller, touch, key bindings, bug reports

**Status:** 2026-12-04 (K3): built. Seven modules (menu navigation, touch controls, key bindings + Controls screen, Report a bug, windows, toasts, the in-game questions) plus data themes. **Oathwild** runs fully on it (its windows, toasts, controller menus, touch stick and buttons, key bindings and Controls screen, bug report); **Wyrmroad** runs on it too (sheets, controller menus, touch stick and buttons, bug report sending, key names). 22 unit tests + a desktop / phone browser test of the review page.
**Play:** http://localhost:8401/uikit/ on this PC (LAN http://192.168.1.111:8401/uikit/, controllers need https: https://192.168.1.111:8441/uikit/).
**Next:** move the other games over one at a time when each is next worked on (steps under "Adoption" below). Larkfield is on hold: do not change it.
**Parked:** an on-screen keyboard for controllers (Thousandvale has one, `js/client/input/osk.js`), the radial menu (Thousandvale `radial.js`), several controllers in one menu (couch games read pads themselves), a kit-wide "hide the mouse while keys are used" (Wyrmroad `cursor.js` is still per game).

Every game was carrying its own copy of the same pieces: controller menu navigation 12 times, the bug-report window 9 times, touch controls 9 times, key binding tables 6 times, and Larkfield copied Oathwild's whole window code. This folder is the one copy. Each piece is a plain ES module with no build step; a game imports what it needs.

## The modules

| File | What it does | Rules it carries |
|---|---|---|
| `js/nav.js` | **Menu navigation.** `createPadNav({ layers, root, busy, back, keys })`: the d-pad / left stick moves a highlight (`.pad-focus`) to the nearest button in that direction, held = repeats (380 ms, then every 130 ms); A presses (a select steps, a text box takes the typing); B calls the game's `back`. Only the top layer (last open window / dialog, else the screen) is reachable. The highlight scrolls into view, follows the game's own focus moves, and finds the same button again after a redraw. `keys: true` adds the arrow keys + Enter while a window is open. `pickNext(items, cur, dx, dy)` is the pure choice (tested). | game-standards §1 "controller everywhere, including menus"; lessons 27 (focus the first useful item), 10 (tooltips reachable by controller) |
| `js/touch.js` | **Touch controls.** `createStick(el, { radius, dead, onMove })`, `bindButtons(root, { onDown, onUp, slideOff })`, `freshTouchReset(root, reset)` and `createTouchControls({ host, layout, onMove, onDown, onUp })` that builds a stick + named buttons from data (`layout.buttons: [{ id, label, icon, big }]`, `layout.side`, `layout.stick.size`) inside the safe areas. | lessons 30 (iOS stuck fingers cleared on `pointerdown` in the capture phase, BEFORE the stick takes the finger), §1 (named buttons, 44 px+) |
| (page-wide) | **No selection / callout / page zoom** is not a control, so it lives in `shared/touch-guard.js` (one script tag per game page; see `shared/README.md`). The kit's stick and buttons rely on it: an iPhone long press that became a text selection took the finger off the stick (Deepmark 2026-12-06). | lessons 30 |
| `js/bindings.js` | **Key bindings.** `createBindings({ game, actions })` → `load` (defaults + this device's changes), `save` (only what differs, under `<game>.bindings`), `rebind` (a key moves from its old owner; two per action), `reset`, `wouldTake`, `conflicts`, `hint(b, id, 'keys' / 'pad' / 'touch')`. `keyName`, `padName`, `findConflicts`. Rows are objects or Oathwild-style tuples. | lessons 34 (one owner per key), 18 (hints follow the device; nothing on touch) |
| `js/rebind.js` | **The Controls screen.** `bindingTableHtml({ B, bindings, prefix, icons, padText })` + `wireBindingTable(body, { B, bindings, onChange })`, and `listenForInput({ title, pad, onDone })` (the "press a key" box: Esc / Cancel keeps the old key; it carries `data-pad-capture` so menu navigation leaves the pad alone). | |
| `js/report.js` | **Report a bug.** `createReporter({ game, context })` → `payload(text, { kind, shot })` (words ≤ 4000 characters, picture ≤ 400 kB, page, time, device, screen size, `gameEye` state, the game's context), `send(rep)` (saved on the device first, each route tried with an 8 s limit, the last 10 waiting reports sent next time), `screenshot()`. `openReport({ reporter, open, prefix })` is the window. Posts to `/api/report/<game>` then `/api/inbox/<game>-report`. | §4/§5 (☰ menu, never a floating "!"), lessons 66 (never hangs, never lost) |
| `js/windows.js` | **Windows and panels.** `createWindows({ classes, closeIcon, backdrop })` → `open({ id, title, sub, size, cls, tabs, render, body, foot, onClose, clear })`, `top`, `find`, `count`, `back`, `closeAll`, `onChange`. Stack, Esc / × / backdrop / any `[data-close]` close the top one, one window per id (opening again redraws in place), focus on the first useful control. | lessons 12 (a redraw keeps every scroller, sideways too, and the focused control), 27, 85 (≥ 90 % of the screen → full screen, once), 86 (the 350 ms tap guard), 52 (game-prefixed classes) |
| `js/tapguard.js` | **The 350 ms tap guard.** A click inside a window younger than 350 ms is dropped when its press started before the window opened (the tap that opened it). Presses made after opening, keys and the controller always work. | lessons 86 |
| `js/toast.js` | **Toasts.** `createToasts({ box, item })` → `toast(text, kind, ms)`: two on screen at most; the same text never twice at once (a repeat keeps it up longer). | lessons 42 |
| `js/dialog.js` | **The confirm dialog**: `ask`, `askCheck`, `tell`, `askText`, `showCode` from `shared/dialog.js` (kept there: every game imports it and `tests/shared-no-popups.test.js` scans `shared/`). | lessons 8 (no browser popups) |
| `js/theme.js`, `data/themes.json` | **Looks from data.** `applyTheme(theme)` sets `--uk-*` variables (bg, shade, panel, panel2, line, ink, dim, accent, accentInk, good, bad, focus, radius, font, head, tap); `css/uikit.css` draws every kit window, button, table, toast, stick and focus ring from them. Four themes: dusk (default), parchment, neon, meadow. | |
| `js/index.js` | Everything above from one import. | |

**Each game keeps its look** one of two ways: use `css/uikit.css` with a theme object (new games), or keep the game's own window CSS and hand its class names to `createWindows({ classes })` (Oathwild: `CLASSES.oathwild` = its `.ow-*` names; Wyrmroad: its `.wr-sheet*` names, `clsOn: 'shade'`). Rebind and report markup take the same prefix (`ow-set-table`, `uk-rep-text`, …).

## The review page

`uikit/index.html`: a card per module — windows (tabs, a stack, a big one that goes full screen on a phone), questions, toasts, Controls (rebind, conflicts, hints that follow the device), Report a bug (a practice run: nothing leaves the device), touch controls on a small field (stick + Attack / Jump / Block). A look picker switches the four data themes. A connected controller walks the whole page.

## How the games use it

**Oathwild** (fully):
- `js/client/ui/kit.js` is now an adapter: `createWindows({ classes: CLASSES.oathwild, closeIcon })` + `createToasts({ box: 'ow-toasts', item: 'ow-toast' })`; every window module still imports `openWin`, `toast`, `closeAll`… from it, unchanged.
- `js/client/input/padnav.js` is gone: `main.js` calls the kit's `createPadNav({ layers: SHARED_LAYERS + '.ow-win', busy, back })`.
- `js/client/input/bindings.js` keeps the game's action table and pad chords; load / save / rebind / reset / names / hints are `createBindings`.
- Settings → Controls is `bindingTableHtml` / `wireBindingTable` in Oathwild's look.
- `js/client/ui/win-report.js` is `createReporter` + `openReport`; the lag report and tuning notes post through the same reporter.
- `js/client/play/touch.js`: the stick, the Attack / Dodge / flask buttons (slide-off releases, as before) and the iPhone reset are the kit's; the look area and spell placing stay the game's.
- Visible changes: none, apart from bug fixes — the opening tap can no longer land on a window's backdrop (rule 86), a `Cancel` with `data-close` in any window closes it, comma / period / quote keys show as `,` `.` `'` on the Controls screen.

**Wyrmroad** (proof of a second game):
- `js/ui/kit.js` `openSheet` = kit windows with Wyrmroad's `.wr-sheet` classes (backdrop closes on click, Esc stops other listeners as before, first useful control focused 30 ms after the caller fills the sheet). New: a sheet that fills the phone goes full screen (`.wr-sheet-full`, `css/wyrmroad.css`), and the 350 ms tap guard.
- `js/ui/padnav.js` = the kit's navigator + Wyrmroad's `back` and sheet layers (was a full copy).
- `js/ui/report.js` = the kit's reporter (same form and words).
- `js/input/touch.js` = kit stick (36 % radius, dead zone 0.18 / 0.22) + kit buttons (Block and the spells held) + the iPhone reset.
- `js/input/bindings.js` keeps its schemes; key and button names are the kit's (`ShiftRight` now reads "Right Shift", d-pad buttons read "D-pad up" instead of "Button 12").

## Adoption: the steps for the rest

Do these when a game is next worked on (no sweep). Each step deletes the game's copy; run that game's controller / phone browser checks after.

1. **Menu navigation** — Arcline `js/ui/padnav.js`, Grimring `js/ui/padnav.js`, Hullforge `js/ui/padnav.js`, Spirehold `js/ui/padnav.js`, Voidwright `js/ui/padnav.js`, Overdrive Frame `js/ui/padnav.js`, Rogueloot `js/client/padnav.js`, Lodestar `js/console/padnav.js`, Tumblefair `js/client/padnav.js`: delete the file; where `createPadNav({ busy, back })` is called, import it from `uikit/js/nav.js` and pass `layers: \`${SHARED_LAYERS}, <the game's window class>\``. Tumblefair: add `top: '.qr-big'` and `excludeLayersFromRoot: true` (its version skipped modal buttons on the page). Oddhaven `shell.js` has an inline copy — same call.
2. **Report a bug** — Overdrive Frame `js/ui/report.js`, Arcline `js/ui/screens.js`, Grimring `js/main.js`, Hullforge `js/ui/menu.js`, Spirehold `js/main.js`, Voidwright `js/main.js`, Kindlewild `js/main.js`, Stoneward `js/features/extras.js`, Oddhaven `js/client/shell.js`: replace the send / screenshot / waiting-list code with `createReporter({ game: '<slug>', context })` and keep the game's own form (as Wyrmroad does), or use `openReport` when the game has kit windows. The slug must stay on the RGS API's `REPORT_GAMES` list (`tools/go-live.sh` checks).
3. **Touch controls** — Overdrive Frame `js/input/touch.js`, Rogueloot `js/client/touch.js`, Roverlands `js/client/ui/touch.js`, Knockabout `js/client/touch.js`, Oddhaven `js/client/touch.js`, Thousandvale `js/client/input/touch.js`: swap the stick's pointer code for `createStick` (keep the game's radius and dead zone), the button wiring for `bindButtons` (`slideOff: true` where a finger sliding off used to let go), and the iPhone clearing for `freshTouchReset`. New games: `createTouchControls` with a layout row.
4. **Key bindings** — Overdrive Frame `js/input/bindings.js`, Thousandvale `js/client/input/bindings.js` (+ `bindings-ui.js` → `bindingTableHtml`): keep the action table, take `load / save / rebind / reset / hint / keyName / padName` from `createBindings`. A unit test can then assert `B.conflicts(B.load())` is empty (see `tests/kit.test.mjs` for Oathwild and Wyrmroad).
5. **Windows and toasts** — a game with its own window kit keeps its CSS and passes its class names to `createWindows`; Thousandvale `ui-panel.js` (draggable windows that remember their place) is the one kit with more features — leave it until its next round. New games start from `css/uikit.css` + a theme.
6. **Larkfield** (on hold — do not change now): its `js/client/ui/kit.js` is a copy of Oathwild's window kit; when the hold lifts, swap it for the adapter Oathwild now uses (kit.js above, with Larkfield's classes), and its `padnav.js`, `report.js`, `input/touch.js` and `input/bindings.js` per steps 1-4.

## Tests

- `node --test uikit/tests/*.test.mjs` — 22: the navigation graph (a row in order, a grid like a grid, in-line beats nearer-but-aside, nothing past the end), held-button repeat timing, pad reading; bindings (defaults, saved per game and only the changes, a broken or blocked store, one owner per key, two per action, conflicts with allowed pairs, names inside `list.map`, hints per device, **Oathwild's real table has no key owned twice, Wyrmroad's layouts have none even with two players on one keyboard**); the report payload (words, picture, size limits, context, a broken context), saving before sending, the route order, the 8 s give-up, at most ten waiting; the stick vector; the tap guard rule; the toast queue; every theme row; the full-screen rule.
- `npx playwright test uikit/tests/review.spec.js` — the review page on a desktop (1366 × 860) and a phone (390 × 844, real CDP touches): windows (first useful control focused, scroll kept through a redraw, stack + Esc, full screen on the phone), a mocked controller (d-pad highlight, A opens, highlight only in the top window, B closes), a rebind that moves Q from Dodge to Jump and is saved, Reset, the report payload with a picture, toasts capped at two, the stick moving the hero and Block held, a data theme applied, no sideways scroll, no page errors. Screenshots: `test-results/uikit/`.
- Games: Oathwild `tests/ui/uikit-check.mjs [--phone]`, `tests/ui/controls.mjs`, `window-scroll.mjs`, `smoke.mjs [--phone]`, `phone-slots.mjs`, `tap-interact.mjs`; Wyrmroad `tests/controls-browser.mjs`, `tests/story-pad.mjs`, `tests/ui/smoke.mjs`, `tests/ui/layout-browser.mjs`.

## History

- **2026-12-04 (K3, Claude)** — built from the copies in Oathwild, Wyrmroad, Tumblefair, Overdrive Frame and the rest; Oathwild and Wyrmroad moved onto it.
