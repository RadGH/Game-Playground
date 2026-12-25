# Online leaderboards (`shared/rgs-board.js`)

Added 2026-12-25 with Girderfall R4 (owner: "an online leaderboard with public names and a verified symbol if you were
logged in with an account, and an option to show only verified ... include replays so you can see how it was done").
The server is rgs-api `/api/boards/*` (rads-game-server `api/src/boards.js`, migration `007_boards.sql`; contract in its
`docs/API.md` "Leaderboards"). Any game can use it once the API has a rule for it.

## What it does

- **One board per thing the game ranks** (Girderfall: a job). One best entry per player; ranked by `score_a` (higher is
  better), then `score_b` (lower is better), then whoever got there first.
- **Names**: a signed-in player (`shared/rgs-account.js`) is shown with their **account username and a verified mark**,
  both set by the server from the session. Anyone else types a name once on the device (`rgs.board.name`, shared by
  every game); the server refuses rude words, names that look like the site or its team, the owner's banned list and
  signed-in players' names. The browser's player id is `rgs.board.device` (`d:` + random).
- **Replays**: a run may carry the game's own packed bytes (≤ 320 KB) and the hash of the level it was played on.
- **Never blocks**: a run that can't be sent (offline, server down, no name yet) is kept in
  `rgs.board.<game>.pending` (one per board, the better one, at most 8) and sent by `flush()` — at start, when the
  browser comes back online, and after a name is picked or the player signs in.

## Use

```js
import { createBoard } from '../../shared/rgs-board.js';
const board = createBoard({ game: 'girderfall' });

const r = await board.submit('tower', { score: { stars: 3, spent: 2600 }, hash, version: 'r4', replay: bytes });
//  { ok, improved, rank, entry, sent: true, tooLong }   on the board (tooLong: the replay was refused, the score kept)
//  { queued: true }                                     kept on the device, sent later
//  { needName: true, reason, message }                  kept; ask for a name (board.checkName / setName), then submit again
//  { refused: true, code, message }                     the server said no (an impossible score): dropped

const list = await board.list('tower', { verified: true });
//  { total, totalVerified, entries: [{ id, rank, name, verified, score: { a, b }, detail, at, replay, hash, mine }], me }
const bytes = await board.replay('tower', entry.id);  // Uint8Array, as the game sent it

await board.checkName('Crane Queen');   // { ok, name, reason, message } — the server's check (quick rules offline)
board.setName('Crane Queen'); board.name; board.pending(); await board.flush(); await board.user();
```

Errors from `list` / `replay` are the account client's (`.code` `network` when offline, `.message` ready for players).

## A new game

1. A rule in the API's `RULES` (`api/src/boards.js`): `board` (a regex of board ids) and `score(board, s)` → `{ a, b,
   detail }`, refusing impossible scores (read the game's published data from the playground checkout like Girderfall
   does). A test in `api/tests/boards.test.js`. Deploy the API.
2. In the game: `createBoard({ game })`, submit on a finished run, a designed board screen (Girderfall's
   `prototypes/girderfall/js/ui/board.js` is the reference: job switcher, Everyone / Verified only, your row
   highlighted, sign in, Watch).

## Testing against a real API on this PC

The API needs Postgres; `rads-game-server/api` tests and the Girderfall look (`prototypes/girderfall/tests/r4-look.mjs`)
ran against an `embedded-postgres` copy started from a scratch folder (role `rgs_test` / `rgs_test`), the API on port
8609 (`RGS_PLAYGROUND_DIR=D:/playground/playground`), and `localStorage['rgs.api'] = 'http://localhost:8609/api'`.
