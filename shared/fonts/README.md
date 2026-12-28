# Fonts served from this site

Added 2026-12-28 (Leaderboard Kit privacy audit): about 38 game pages loaded their lettering from Google Fonts
(`fonts.googleapis.com` / `fonts.gstatic.com`), which hands every visitor's internet address to Google. Fonts served from
our own site do the same job with no third-party request.

| File | Fonts |
|---|---|
| `barlow.css` | Barlow 400 / 500 / 600 / 700, Barlow Condensed 500 / 600 / 700 (Latin + Latin extended, woff2) |

Licence: SIL Open Font License 1.1 (`OFL.txt`), The Barlow Project Authors.

**Moving a game over:** replace its three Google Fonts lines (two `preconnect` + the `css2?family=` stylesheet) with
`<link rel="stylesheet" href="../../shared/fonts/barlow.css">`. A game on another family: download that family's woff2
files the same way (the css2 address with a desktop browser's user agent lists them), add `<family>.css` here.
Moved so far: Dig and Haul, Tower City, Girderfall. Still on Google Fonts: the rest (`grep -rl fonts.googleapis prototypes`).
