# Fonts served from this site

Added 2026-12-28 (Leaderboard Kit privacy audit): 39 game pages loaded their lettering from Google Fonts
(`fonts.googleapis.com` / `fonts.gstatic.com`), which hands every visitor's internet address to Google. The same fonts
served from our own site do the same job with no third-party request.

- One stylesheet per family, `<family>.css` (e.g. `cinzel.css`), with every weight and style any page asked for, Latin
  and Latin extended; the woff2 files are in `<family>/`. A browser downloads only the weights a page uses.
- Families: Alegreya, Alegreya Sans, Alegreya SC, Barlow, Barlow Condensed, Barlow Semi Condensed, Chakra Petch, Cinzel,
  Exo 2, Jersey 15, JetBrains Mono, Manrope, Orbitron, Outfit, Oxanium, Rajdhani, Silkscreen (Tiny RTS, 2026-12-30), Spectral.
- Licence: every one is under the SIL Open Font License 1.1; each family's `OFL.txt` (with its authors' copyright) is
  in its folder. Credits for the games that use them: `shared/credits.json`.

**A page:** `<link rel="stylesheet" href="../../shared/fonts/<family>.css">` per family (a stylesheet: `@import url(…)`).

**New fonts / more weights:** link the Google address in the page, then `node tools/self-host-fonts.mjs [file…]`: it
fetches that stylesheet, downloads the Latin files here, merges them into `<family>.css` and rewrites the page's links.
Safe to run more than once. Add the family's `OFL.txt` (github.com/google/fonts, `ofl/<name>/OFL.txt`).

Not moved (on purpose): Larkfield (on hold, owner: do not change it; Fraunces + Nunito Sans) — run the tool on it when
the hold lifts. Check for any left: `grep -rl fonts.googleapis --include=*.html --include=*.css .`
