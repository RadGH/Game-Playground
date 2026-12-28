# Leaderboard Kit — boards, joining by choice, privacy

**Status:** 2026-12-28: built. The board screen (generalised from Girderfall's), joining by choice with a corner prompt,
the Settings part, Privacy & data, Remove my scores (new API route), a practice server for the review page. 12 unit
tests + a desktop / phone browser check (38 checks). Dig and Haul, Tower City, Girderfall and Far Wilds (C1, 2026-12-28: four boards of a hero's bests; server rule `farwilds` waiting to be deployed) use it (see their READMEs).
**Play:** http://localhost:8401/leaderboardkit/ on this PC (LAN http://192.168.1.111:8401/leaderboardkit/, controllers need https:
https://192.168.1.111:8441/leaderboardkit/). Everything on the page stays in the page.
**Next:** move other games with boards onto it as they get them; a per-game "join every game at once" was left out on
purpose (each game asks for itself).
**Parked:** friends-only boards, seasons on boards, a cookie banner (not needed: see "Privacy" below).

Owner, 2026-12-28: "Add a leaderboard like we did for other recent games. Create a new leaderboard kit with our standards,
including a new feature where an out of the way popup asks if you want to enroll in leaderboard with an accept button to
opt in. Otherwise you can still view the leaderboard or enable later in settings. We should also consider gdpr banners…"

## What a game gets

- **The board screen** — a window (UI Kit windows) with a board switcher (arrows, optional groups such as Jobs / Totals,
  the game's own buttons such as Play it), **Global / This device**, the measure (rank by Time, Score, …),
  **Everyone / Verified only** with counts, you (signed in with the verified mark, or your name on this device with
  Change name and Sign in), the top 50 with your row highlighted (and under the list when you are below), "beat X by N
  to move up", runs waiting to be sent. Columns, measures, the "beat" line and This device come from the game.
- **Joining (opt-in)** — nothing is sent and no name goes public until the player joins. Until then every finished run
  is kept on the device (the better one per board, up to 40 boards) and goes up the moment they join.
  - **The prompt**: after the first finished run, a small card slides into a corner (not a window, nothing behind it is
    blocked, never a browser popup): "Join the leaderboard? Show your best runs with a name you pick. Nothing is shared
    unless you join." — **Join**, **Not now**, "What's shared". Shown once per game on a device.
  - **Join** asks for a name when the player is not signed in and has none (the server's name check), then sends what
    was kept. Signed-in players need no name: their account name and the verified mark go up.
  - **Not now**: play and the boards work as before; Join stays on the board screen and in Settings.
  - Players from before the kit who had already put runs up count as joined (the game's `legacy` check) and are not
    asked.
- **The Settings part** — "On the leaderboard" switch (join / leave), the public name (Change, Sign in), **Remove my
  scores** (asks first; takes every run of yours off this game's boards, device and account, and leaves), Privacy & data.
- **Privacy & data** — a short window in plain words (what the board shows, what stays on the device, no tracking, bug
  reports, how to take it back) with the Settings part inside and a link to games.radgh.com/privacy/.
- Controller (UI Kit pad navigation: the d-pad reaches the prompt when it is inside the navigator's root — pass `host`),
  keys and touch all work; everything is a `<button>` 44 px or taller.

## Use

```js
import { createLeaderboard } from '../../../leaderboardkit/js/kit.js';
import { attachUi } from '../../../leaderboardkit/js/ui.js';

const lb = createLeaderboard({ game: 'dighaul', gameName: 'Dig and Haul', legacy: () => false, better: (a, b) => a.time < b.time });
const ui = attachUi(lb, { windows, icon, toast, host: document.getElementById('ui'), place: 'bottom-right', tick: () => audio.tick() });

// a finished run
const r = await lb.submit('crown', { score: { time, lost }, version: BUILD });
//  { held: true, ask }     not joined: kept on this device (the prompt asks by itself the first time)
//  { ok, improved, ranks, of, above, entry, sent }   on the board
//  { queued: true }        joined but offline: sent later    · { refused, message }   the server said no

ui.openBoard({ id: 'crown', nav, measures, columns, device, empty, note, actions, onAction });   // screen.js header
ui.mountSettings(el);       // in the game's Settings window
ui.openPrivacy();           // Privacy & data
lb.joined · lb.state ('unset' | 'joined' | 'declined' | 'left') · await lb.join() · lb.leave() · await lb.forget()
```

`createLeaderboard` options: `game`, `gameName`, `legacy` (a function → true / promise of true for a player who was on
the boards before the kit), `better(a, b)` (which kept run to keep per board while waiting), `maxPending` (40),
`api` (a stand-in server, the review page's `createFakeApi`), `keyPrefix` (keep the device's keys apart: the review page).
`attachUi` options: `windows` (UI Kit `createWindows`), `icon(name, size)` (the game's; the kit draws any it lacks),
`hasIcon` (the game's icon names, when its `icon()` draws a stand-in for unknown ones), `toast(text, kind)`, `signIn()`
(default `openSignIn`), `host` (where the prompt goes — the pad navigator's root; it needs `pointer-events`, the kit sets
it), `place` (`bottom-right` · `bottom-left` · `top-right` · `top-left` · `inline`: in the host's own flow, e.g. a corner column the game owns), `tick()` (a click sound), `promptDelay` (ms), and `ui.offer({ calm, delay })` (2026-12-28: offer the card on start at a calm moment — a title or menu),
`canShow()` (the prompt waits until true: no window or banner up; a game may set `--lb-prompt-top` there to sit under its
top bar), `hint()` (a small line on the prompt, e.g. for a controller in play: "join any time from ☰ → Settings").

Board columns: `{ label, cell(e), width, cls, narrow }` — `narrow` hides it on a phone; `sub: true` (or a word such as
`'people'`) moves it under the name on a phone, small, so a phone row stays one line wide.

Looks: `css/leaderboard.css` (loaded by `attachUi`) draws from the UI Kit variables (`--uk-*`), so the game's theme
carries over; `--lb-accent`, `--lb-accent-ink`, `--lb-head`, `--lb-verified` override.

### Stored on the device

| Key | What |
|---|---|
| `rgs.board.<game>.join` | the answer: `{ state, at, asked, from }` |
| `rgs.board.<game>.pending` | runs kept until they can go up (shared/rgs-board.js) |
| `rgs.board.name`, `rgs.board.device` | the typed name and the random player id, shared by every game (shared/rgs-board.js) |

## shared/rgs-board.js changes (old callers unchanged)

New options: `hold()` (nothing is sent while true: `{ held: true }`), `api` (`{ request, user }`), `better`,
`maxPending`, `autoFlush`, `keyPrefix`; new calls `forget({ everywhere })` and `clearPending()`. See `shared/BOARDS.md`.

## The server

`POST /api/boards/forget` (rads-game-server `api/src/boards.js` `forget`, test in `api/tests/boards.test.js`, contract
in `docs/API.md`): removes every entry of the device id sent and, signed in, of the account; one game or all. The
device id is the proof (it never leaves that browser except to the server, and is never sent out with a board).

## Privacy (2026-12-28 audit; plain language, not legal advice)

What the games store and send, checked in the code:
- **Cookies**: one, the sign-in session (HttpOnly, games.radgh.com), only after signing in. Strictly necessary for
  something the player asked for → no consent needed. No ad, analytics or tracking cookies anywhere.
- **On the device (localStorage)**: saves, settings, the board name / player id / kept runs / join answer, the sign-in
  token for LAN play, waiting bug reports, What's new read marks. All needed for what the player does; nothing is read
  by anyone else.
- **Server logs** (Caddy): address, browser, page, time; rolled at 20 MB × 5 files per site. `server/analytics.mjs`
  writes only counts (no addresses or browsers kept); visitors are counted in memory from address + browser per day.
  No cookie or script is involved.
- **Bug reports**: only when the player sends one — words, picture, the game's numbers, browser and screen size, the
  account name if signed in. No address is stored with it.
- **Leaderboards**: only after joining — the name, the run's numbers, the date; signed in, the account id.
- **Accounts**: username, optional email, password hash, sessions (hashed token + browser name).

**Finding: no cookie banner is needed.** Nothing sets a non-essential cookie or reads anything off the device for
tracking. What the rules do want — and what this kit adds — is consent before a name and score go public (joining),
a plain privacy page (games.radgh.com/privacy/), and a way to delete (Remove my scores; accounts by request).

**One real gap found:** 39 game pages loaded their lettering from **Google Fonts** (`fonts.googleapis.com`), which hands
each visitor's address to Google. That is not a cookie and needs no banner, but it is a third-party request a
privacy-minded visitor would object to (a German court fined a site for it in 2022). Fixed the same day: the fonts are
served from `shared/fonts/` (`tools/self-host-fonts.mjs`, 17 families, OFL); every game page was switched except
Larkfield (on hold), which the tool converts in one run when the hold lifts.

This is a plain-language summary, not legal advice.

## Files

| File | What |
|---|---|
| `js/kit.js` | `createLeaderboard`: joining, runs kept until joined, submit / join / decline / leave / forget / rename |
| `js/consent.js` | the answer per game (`createConsent`) |
| `js/ui.js` | `attachUi`: the prompt, the name window, the Settings part, Privacy & data |
| `js/screen.js` | the board screen (`openBoardScreen`, `gridColumns`) |
| `js/fake.js` | `createFakeApi`: the server in memory (review page, tests) |
| `js/icons.js` | the kit's line icons; `iconWith(gameIcon)` |
| `js/index.js` | everything from one import |
| `css/leaderboard.css` | the kit's look (UI Kit variables) |
| `index.html`, `js/review.js`, `css/review.css` | the review page |

## Tests

- `node --test leaderboardkit/tests/kit.test.mjs` — 12: the answer per game and asked once; a run before joining is kept,
  not sent, and the prompt is due once; viewing never needs joining; joining sends the kept runs under the checked name
  (a rude name refused); signed in needs no name and gets the mark; a joined player with no name is asked; Not now is
  never asked again and Settings can still join; leave + Remove my scores (only this game's, then every game's);
  players from before count as joined and are not prompted; offline runs wait (40 boards) and go up later;
  `rgs-board.js` without the kit sends at once as before; board columns on a phone.
- `node leaderboardkit/tests/look.mjs [--phone|--desktop]` — the review page in a browser (desktop 1366 × 860, phone
  390 × 844 touch), 19 checks each: the run kept, the prompt in a corner (not a window), the d-pad reaches it, What's
  shared, the name window (rude name refused), Join sends, the board (crowd, your row, verified marks, rank by, Verified
  only, arrows, This device), the d-pad inside the board and B closes it, the Settings switch, Remove my scores, no
  sideways scroll, 0 console errors. Pictures in `leaderboardkit/shots/`.
- `node leaderboardkit/tests/games-look.mjs [--only girderfall|towercity|dighaul]` — the kit inside each game, desktop +
  phone, the board API stubbed in the browser (9 checks each: fonts from this site, not joined at first, a run held, the
  prompt in its corner, Join sends it, the board with your row, no sideways scroll, Settings part on, 0 errors). Pictures
  in `leaderboardkit/shots/games/`.
- API: `cd rads-game-server/api && node --test tests/boards.test.js` (embedded Postgres: `shared/BOARDS.md`).

## History

- **2026-12-28 (owner: signed in to Girderfall in a new browser, never saw the join card, never joined — "be sure people see that prompt at least once, even if they previously had an account")** — three causes, all fixed in the kit: (a) `ui.ask()` marked the card asked before it was on screen, so a card taken away by `hidePrompt` (a run starting) or waiting on `canShow` counted forever; now it counts only after it has been on screen and uncovered for `SEEN_MS` (3 s in all; nothing drawn over its middle, no `.uk-shade` / `.uk-win`), or once answered — hidden sooner, it asks again next time. (b) the card (z 45) sat under any open window's shade (50): it now waits while a UI Kit window is open, on top of the game's `canShow`, and is not counted while one covers it. (c) it was offered only on a held best run (Girderfall sends nothing that is not a new best): `ui.offer({ calm, delay })` offers it at a calm moment on start (after `lb.ready`, the first time `calm()` is true, never over a window) — Girderfall (title / job list), Tower City (title / levels), Dig and Haul (title) call it. Tests: a card hidden early does not count, a covered card does not count, a signed-in fresh device is offered it on start.
- **2026-12-28 (Far Wilds C4)** — `place: 'inline'` for `attachUi`: the join card takes no corner of its own and stands in the host's flow (`host` = the game's corner column), so a game whose corner feed holds other cards (achievements, messages) stacks it with them instead of drawing it over them. The four corners are unchanged (Dig and Haul, Tower City and Girderfall keep `top-right`).

- **2026-12-28 (Far Wilds C3)** — on a phone (≤ 560 px) the join card stays a compact card in its own corner (at most 250 px / two thirds of the width, smaller words, "What's shared" on its own line under the two buttons) instead of spanning the screen over the play view.
- **2026-12-28 (Claude, helper B of Dig and Haul R1)** — built; `POST /api/boards/forget`; the privacy page; Dig and Haul
  boards; Tower City and Girderfall moved onto it.
