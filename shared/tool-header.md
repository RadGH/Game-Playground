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
  menu: [{ label: 'Recipe Range', href: 'range/' }, { label: 'Report a bug', run: () => … , primary: true }],
  mode: 'bar',               // or 'overlay'
  sticky: true,              // long scrolling pages: the bar stays at the top
  titleId: 'realm-name', subId: 'realm-sub',   // ids the page already writes to
});
</script>
```

Put it in `index.html` before the page's own module script (module scripts run in order), so the header exists before
the page's code runs and before any 3D loads. A page script that loads later adds ☰ rows with
`currentHeader()?.addMenu({ label, run })` (Realm Kit, Drive Kit). The handle also has `setTitle`, `setSub`, `setTab`,
`addTools`, `setHelp`, `openHelp`, `openMenu`, `close`, `el`.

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
