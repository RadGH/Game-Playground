# Online leaderboards (`shared/rgs-board.js`)

Added 2026-12-25 with Girderfall R4 (owner: "an online leaderboard with public names and a verified symbol if you were
logged in with an account, and an option to show only verified ... include replays so you can see how it was done").
Changed 2026-12-25 with Girderfall R5 (owner: "Let's just remove the replay system from the leaderboards ... Add a scoring
system and show time taken ... rank by score, budget, or time"): no replays; a best run per **measure**; sum boards.
The server is rgs-api `/api/boards/*` (rads-game-server `api/src/boards.js`, migrations `007_boards.sql` + `008_board_measures.sql`; contract in its
`docs/API.md` "Leaderboards"). Any game can use it once the API has a rule for it.

## What it does

- **One board per thing the game ranks** (Girderfall: a job). One best entry per player **per measure** (the game's rule
  turns a run into `[score_a, score_b]` for each: Girderfall `score`, `money`, `time`); each ranked by `score_a` (higher
  is better), then `score_b` (lower is better), then whoever got there first. `list(board, { by })` picks the measure.
- **Sum boards** (Girderfall `total-act1`, `total-act2`, `total-all`): each player's best scores added up over a set of
  boards; read only.
- **Names**: a signed-in player (`shared/rgs-account.js`) is shown with their **account username and a verified mark**,
  both set by the server from the session. Anyone else types a name once on the device (`rgs.board.name`, shared by
  every game); the server refuses rude words, names that look like the site or its team, the owner's banned list and
  signed-in players' names. The browser's player id is `rgs.board.device` (`d:` + random).
- **No replays** (since migration 008): a game may still send the hash of the level a run was played on.
- **Never blocks**: a run that can't be sent (offline, server down, no name yet) is kept in
  `rgs.board.<game>.pending` (one per board, the better one, at most 8) and sent by `flush()` — at start, when the
  browser comes back online, and after a name is picked or the player signs in.

## Joining by choice: use the Leaderboard Kit (2026-12-28)

New games use `leaderboardkit/` (README there) on top of this file: nothing is sent until the player **joins** (a
corner prompt asks once; Join is also on the board and in Settings), runs wait on the device until then, a Settings part
(join / leave, name, **Remove my scores**) and Privacy & data. For it this file gained options, all optional:
`hold()` (while true a run is kept: `{ held: true }`), `api` (a stand-in server), `better(a, b)` (which waiting run to
keep), `maxPending`, `autoFlush`, `keyPrefix`; and `forget({ everywhere })` → `POST /api/boards/forget` (this
device's entries and, signed in, the account's; one game or all), `clearPending()`.

## Use

```js
import { createBoard } from '../../shared/rgs-board.js';
const board = createBoard({ game: 'girderfall' });

const r = await board.submit('tower', { score: { stars: 3, spent: 2600, points: 6120, time: 41.3 }, hash, version: 'r5' });
//  { ok, improved: { score, money, time }, ranks, of, above, rank, entry, sent: true }   on the board
//  { queued: true }                                     kept on the device, sent later
//  { needName: true, reason, message }                  kept; ask for a name (board.checkName / setName), then submit again
//  { refused: true, code, message }                     the server said no (an impossible score): dropped

const list = await board.list('tower', { verified: true, by: 'time' });
//  { measure, total, totalVerified, entries: [{ id, rank, name, verified, score: { a, b }, detail, at, hash, mine }], me, above }

await board.checkName('Crane Queen');   // { ok, name, reason, message } — the server's check (quick rules offline)
board.setName('Crane Queen'); board.name; board.pending(); await board.flush(); await board.user();
```

Errors from `list` are the account client's (`.code` `network` when offline, `.message` ready for players).

## A new game

1. A rule in the API's `RULES` (`api/src/boards.js`): `board` (a regex of board ids) and `score(board, s)` → `{ measures:
   { <name>: [a, b] }, detail }` (or `{ a, b, detail }` for one measure), refusing impossible scores (read the game's published data from the playground checkout like Girderfall
   does). A test in `api/tests/boards.test.js`. Deploy the API.
2. In the game: `createBoard({ game })`, submit on a finished run, a designed board screen (Girderfall's
   `prototypes/girderfall/js/ui/board.js` is the reference: job switcher and totals, Global / This device, rank by
   Score / Money / Time, Everyone / Verified only, your row highlighted, "beat X by N", sign in).

## Testing against a real API on this PC

The API needs Postgres; `rads-game-server/api` tests and the Girderfall look (`prototypes/girderfall/tests/r4-look.mjs`)
ran against an `embedded-postgres` copy started from a scratch folder (role `rgs_test` / `rgs_test`), the API on port
8609 (`RGS_PLAYGROUND_DIR=D:/playground/playground`), and `localStorage['rgs.api'] = 'http://localhost:8609/api'`.
