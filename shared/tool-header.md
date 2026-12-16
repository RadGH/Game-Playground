# Tool header (`tool-header.js` + `tool-header.css`)

One header and one back button for every page on the Tools page (games.radgh.com/tools). Tools overhaul T1, 2026-12-15
(owner: "make their header more consistent and have a consistent back button"). Plan and history:
`D:\playground\agent\tools-overhaul-checklist.md`.

## What every page gets

- **Back** — always first, always the same: a chevron and "Tools" (only the chevron on a phone), 44 × 44 px, to
  `https://games.radgh.com/tools/` (the full address: the pages are also served from GitHub Pages and this PC).
- **Title** (Georgia) and a one-line **subtitle** (on a phone the subtitle moves into Help).
- **Tabs** — the page's own tab row, moved into the header: ONE row that scrolls sideways with a fade where more tabs
  hide; the chosen tab is scrolled into view whenever it changes (however the page marks it: `aria-selected`, `.on`,
  `.is-on`, `aria-current`…). A wheel scrolls it sideways on a desktop.
- **Help** — a sheet with the page's about text, its controls by device (the one in hand first: controller, touch or
  keys) and, when the page has changed its old hint line since load, that line under "Right now". A dot shows on the
  Help button until it has been opened once on this device.
- **☰** — the page's own rows (Report a bug, Send a lag report, Recipe Range…), on a phone the page's small controls
  (look pickers, switches), Help, and Back to tools.
- Two looks: **bar** (a row on top of the page) and **overlay** (pills over a full-screen 3D view: Planet, Realm, Drive,
  the tuning demo). The header is made before the page's 3D loads, so a loading card always has its back button.
- Rules it carries: no `title=` tooltips, 44 px targets, Esc only closes a sheet (never leaves the page), sheets scroll on
  a 360 × 640 phone, focus stays in an open sheet, the controller's Select / View opens ☰ and the d-pad / A / B walk it.
  The sheet carries the class `modal`, so UI Kit's pad navigation treats it as a layer.

### Shared interactions (T2, 2026-12-15)

- **Share** — puts the page's view into the address (`state()`: merged into the query, `null` / `''` / `false` removes a
  key), copies it and says "Link copied" in a toast at the bottom (never a browser popup). When the browser refuses the
  copy, a small sheet shows the link, selected, to copy by hand. Pages that already keep their view in the address need
  nothing; Realm (seed, place, height, heading, view), Drive (vehicle, spot, on foot), Schedule (town, people, day, hour,
  weather, followed person), UI Kit (look), Spell Lab (spell), Sound Lab (method) and Name Forge (race, kind, gender,
  seed) gained it this round and read it back on load.
- **Picture** — a PNG of the biggest visible canvas (or the page's `shot()`: a canvas or a data URL), read straight after
  the page draws a frame (a 3D canvas keeps its picture only until the frame is shown; a blank read is tried again),
  downloaded as `<tool>-<view>-<date>.png`. The button shows once the page has a canvas (none on Name Forge, Sound Lab).
- **What's new** — `shared/whats-new.js` with the kit's `data/changelog.json` (`news: 'data/changelog.json'` or
  `{ url, key }`; key = the page id unless named; Spell Lab + Recipe Range share `spellkit`, Sounds + Music `sfx`).
  A yellow dot on the button (on ☰ when folded) while an entry is unread; the window wears the tools' dark look.
  Append an entry at every publish, in player language.
- **Report a bug** — first row in ☰: the words, a JPEG of the view (≤ 400 kB) and where you are go to UI Kit's reporter
  (saved on the device first, sent through the account API, retried later), API slug **`tools`** with the kit id in
  the detail (`tool`, also `toolTitle`, `url`, `view`, `state`). `report: false` for a page with its own reporter
  (Realm, Drive keep theirs and their lag reports).
- **Controller** — UI Kit's `createPadNav` over the whole page (header included) when a pad is in use: d-pad / stick walk
  the controls, A presses, B closes the top sheet or window, a highlighted slider takes left / right as its value,
  section heads (`summary`) open and close; LB / RB switch the header's tabs; Select / View opens ☰. Over a full-screen
  3D view (overlay) the pad belongs to the view unless a sheet or window is open (`padPage: true` to change that);
  a page whose play uses the pad says so with `head.padBusy(() => walking)` (Dungeon walk, Biome Styles ranger, World
  Build fly). `pad: false` when the page runs its own (the UI Kit review page). Tabard's own copy is gone.
- On a phone, and over a full-screen 3D view, Share / Picture / What's new are rows in ☰; on a narrow desktop
  (under 1180 px) they are icon buttons.

## Use

```html
<link rel="stylesheet" href="../shared/tool-header.css">
<script type="module">
import { toolHeader } from '../shared/tool-header.js';
toolHeader({
  id: 'housekit', title: 'House Kit', sub: 'Modular houses…', accent: '#e9c27a',
  tabs: '#modes',            // the page's tab row (moved in; its buttons and handlers stay) or [{ id, label } | { label, href, current }]
  tools: ['#look'],          // small controls: in the bar on a wide screen, in ☰ on a phone (phoneTools: 'row' keeps them in the bar)
  status: '#status',         // a live status line under the title
  hint: '#hint',             // the old hint line: hidden, its live text in Help (hintStays: true keeps it on screen too)
  help: { about, keys: [['Drag', 'turn the view']], touch: [...], pad: [...] },
  menu: [{ label: 'Recipe Range', href: 'range/' }],   // extra ☰ rows (Report a bug is added by the header)
  news: 'data/changelog.json',   // What's new
  state: () => ({ seed, view }),   // Share: what goes in the address (or later: currentHeader().setState(fn))
  shot: () => canvas,            // Picture: optional; the biggest visible canvas by default; false = none
  mode: 'bar',               // or 'overlay'
  sticky: true,              // long scrolling pages: the bar stays at the top
  titleId: 'realm-name', subId: 'realm-sub',   // ids the page already writes to
});
</script>
```

Put it in `index.html` before the page's own module script (module scripts run in order), so the header exists before
the page's code runs and before any 3D loads. A page script that loads later adds ☰ rows with
`currentHeader()?.addMenu({ label, run })` (Realm Kit, Drive Kit). The handle also has `setTitle`, `setSub`, `setTab`,
`addTools`, `setHelp`, `openHelp`, `openMenu`, `close`, `el`, and (T2) `setState`, `padBusy`, `toast`, `share`, `picture`,
`openReport`, `pad` (UI Kit's pad navigation, once a controller is used), `news`.

T3 (2026-12-15): `addAction({ id, label, icon, run })` adds a header button that folds into a ☰ row on a phone and over a
full-screen view (tool-stage's Reset view), and a menu row may be a choice row: `{ seg: true, label, options: [[id, text]],
value: () => id, pick: id => …, note }` (tool-stage's Picture quality). A row's `badge` may be a function (Full screen: On).

Layout hooks: bar pages size their main area with `height: calc(100vh - var(--th-height))`; overlay pages place
whatever sits under the pills with `top: calc(var(--th-bottom) + 8px)`. Both are kept up to date by the module.

Tokens for later rounds (side panels on one look): `--th-panel`, `--th-panel-2`, `--th-line`, `--th-ink`, `--th-dim`,
`--th-accent` (the kit's one colour), `--th-radius`.

## Checks

- `node --test tests/tool-header.test.js` — the helpers (Help order, tab scrolling, device in hand) and every tool page
  wired (loads the CSS, calls `toolHeader` with its id, no old back link or `.topbar`), no tooltips, 44 px targets.
- `node tools/tools-look.mjs [ids] --out shots/tools-overhaul/<round> [--help]` — every tool on desktop 1366×860 and
  phone 390×844 in one browser (the heavy-job lock applies), the API mocked: a picture, console errors, sideways scroll,
  the back button there / 44 px / not covered (also while the page is still loading) / going to the tools page, tabs on
  one row. `--help` also takes a picture with Help open. `report.json` beside the pictures; exit code 1 on a problem.
  T2: Share / Picture / What's new / Report there (buttons on a desktop bar, ☰ rows on a phone and overlay pages), Help
  opens, and on a desktop each is pressed: the copied link, the downloaded PNG (`<id>-picture.png`), the What's new dot
  (an old marker is planted) and the window, a report posted to the mocked API as `tools` with the kit id; a mocked
  controller on House Kit, Tabard and Dungeon Kit (d-pad highlight, RB tab, Select ☰, B). `--no-actions` skips presses.
