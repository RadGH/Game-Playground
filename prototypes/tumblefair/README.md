# Tumblefair

> **Status:** live on tumblefair.games.radgh.com · 2026-12-04 (not published yet): live reports #51 (Costume Catwalk results on phones) and #52 (joining a friend's solo practice) fixed — see "Live reports #51-#52" · 2026-11-21: two new minigames, Copycat Cha-Cha (copy the Dance Captain's routine on the beat) and Catapult Crossing (cross a staircase over a pit while a friend fires the catapult); plus the 2026-11-16 batch (live reports #47-#50 + the QA pass)
> **Play:** public https://tumblefair.games.radgh.com/ · LAN stable `http://<LAN IP>:8480/` · dev `:8483` (start it with `tools/game-servers.sh start tumblefair-dev`; local game servers are off by default)
> **Next:** owner play-test of the two new games (pacing of Catapult Crossing with real catapult players: rounds run ~6-8 s with CPUs); then the next live reports (`tools/feedback-report.mjs` on the droplet)
> **Parked:** the RPG one-shot mode and branching paths, more boards, tuning after real play (see "Not built yet" near the end)

A couch party game for 2–4 players, played on phones. Everyone opens one link (or scans the QR code on the host's
screen), picks a look for their character, and the match runs: roll dice round a fairground board, vote for a
minigame, play it, collect tickets, buy prize ribbons — most ribbons after the last round wins. A TV or laptop can
join as **the big screen** and just watch. Built 2026-10-13 from the owner's design document (saved in
`~/claude/agent/partygame/design-brainstorm-gdoc.txt`) and reference picture.

- **Play (public):** https://tumblefair.games.radgh.com/ — on the games.radgh.com droplet (2026-10-20; it replaced the
  Cloudflare quick tunnel). **LAN, stable:** `http://<LAN-IP>:8480/` · **dev (working tree):** `:8483`
- **Invite link:** the lobby's QR code and "Copy invite link" give `…/prototypes/tumblefair/?code=ABCD`. Opening it joins
  that room at once; a phone that has never made a character is first asked for a name and a look ("You're invited!",
  `js/client/main.js` showTitle), then one tap joins. Profiles are per browser (a token in localStorage), so the public
  server's players start fresh — nothing carries over from the old tunnel address.
- **Big QR code (2026-10-22):** a "QR" button in the top corner (and "Big QR" in the lobby) opens the join code full
  screen, big enough to scan from the sofa off a TV. It shows in the lobby on every device, and during a match on the big
  screen and on a computer (not on a phone mid-game, where it would sit on the controls); a mid-match joiner watches, then
  gets a seat at the next minigame. `js/client/main.js` showBigQr, `css/tumblefair.css` `.qr-btn` / `.qr-big`;
  `window.tumblefairQr` for specs.
  (a Cloudflare quick tunnel; recorded in the playground's `data/live-links.json` under `tumblefair`)
- **Publish:** commit, then `tools/publish-tumblefair.sh` (the LAN copy on :8480). **Public:** the playground's
  `tools/publish-stable.sh` + `tools/publish-pages.sh` (puts the commit in the gh-pages snapshot), then
  `cd ~/claude/rads-game-server && tools/deploy.sh update tumblefair` (production: only when the owner asks). A restart
  ends the rooms in progress (they live in memory). Bug reports from the public server: `ssh rgs` and
  `cd /srv/tumblefair/current/app/prototypes/tumblefair && /opt/rgs/node/bin/node tools/feedback-report.mjs --dir /var/lib/tumblefair`
- Minigame contract: **`docs/MINIGAMES.md`** — read it before adding a game.

## What it tests

1. **Phones as controllers AND screens.** No app: one web page. A phone in a room is a player — it draws the game
   and holds the controls — so a group with no TV can still play; a TV adds the big view.
2. **The playground's avatar system in a second kind of game.** Characters are Chibi 2 bodies from the same look
   data Thousandvale uses (`{ race, seed, custom }` + a costume), and flat screens (drawing, voting, results, the
   lobby list) use the same avatar as a 2D portrait (`svgPortrait`).
3. **Thousandvale's controls on a phone, simplified.** The same floating thumb stick and round buttons
   (`js/client/controls.js`), keyboard WASD/Space/E, a gamepad on secure pages.
4. **A server-authoritative minigame framework** where a game is two files and the room does seats, votes, clocks,
   scores, reconnects and late joiners.

## How a match runs

`js/sim/room.js` (pure; the server ticks it 20×/s):

```
lobby -> [ board -> vote -> intro -> game -> results ] x rounds -> final -> lobby
```

- **Lobby:** four seats in colour order (red, blue, green, pink — each with a shape, so colour is never the only cue).
  A fifth player waits; a "big screen" takes no seat. The host picks the mode and the number of rounds. One player
  can start a solo practice match.
- **The Fairground Loop** (`js/sim/board.js`, `data/boards/fairground.json` from `tools/build-board.mjs`): 24 spaces
  round the loop plus a 4-space shortcut with two puddles and the jackpot. Tap ROLL (or the 12 s timer rolls for you),
  walk, stop to choose at the crossroads, and pass a **Prize Booth** with 10 tickets to buy a ribbon. Spaces: +3
  tickets, mud puddle −3, Wheel of Whatever (`data/chance.json`: 10 weighted events — steal, give, swap, move,
  everyone +2, a free ribbon), Hall of Mirrors (swap places), the gate (+5 each lap). After everyone has moved, a
  minigame. Final order: ribbons, then tickets.
- **Round 5 board additions (2026-10-22):** two boards (the host picks): **The Fairground Loop** and the **Moonlit
  Pier** (`data/boards/pier.json`: 26 + 4 spaces, the Ghost Train shortcut straight up the middle, Friendly Ghost
  spaces that whisk you to a random loop space). Both boards are built by `tools/build-board.mjs` from one table each.
  New spaces: **Duck Pond** (pick one of three ducks hiding 1-10 tickets), **Dice Duel** (you and a random player
  each roll; the higher takes 4), **Bumper Cart/Boat** (zoom 3 ahead). The **Wheel of Whatever** has 27 results
  (golden die = two dice next roll, sticky candy floss = 1-3, piñata, tax collector, lost and found, pony ride to the
  next booth (buys a ribbon if you can), carousel moves everyone, coin flip, fog machine shuffles everyone, raffle
  ribbon for someone else, back to the gate, treat everyone, swap tickets…). A **Fair Bulletin** is read at the start
  of every round after the first (`data/chance.json` `bulletins`: Ticket Rain, Ribbon Sale, Mud Season, The Parade,
  Double Prize Day, Piñata Party, Underdog Hour, Golden Ducks, Duel Day, A Lovely Evening) and the last round is
  always **Last Call** (ticket stands, jackpots and puddles count double). At the end, a **Bonus Ribbons** screen
  (phase `bonus`) hands out two awards drawn from six (Minigame Star, Ticket Magnet, Long Walker, Bad Luck Charm, Dice
  Champion, Wheel Fan); ties share, and nobody gets one when everyone is tied. Rules tested in `tests/board.test.js`.
- **Lobby (round 5):** difficulty (Family / Normal / Tricky, sent to every minigame) and a **minigame picker** (cards
  grouped by kind, All / None / Only Action…; nothing ticked = every game; the host's list is remembered on their
  phone).
- **Minigame Marathon:** no board — vote, play, repeat; 4/3/2/1 points.
- **The Fair Never Closes** (endless): marathon scoring with no set length; difficulty steps easy → normal → hard every 3 games, and after every 3 the players vote to keep going or finish (a tie keeps it open; 30 games at most).
- **Teams** (any mode, 2 or 4 players): Red & Green against Blue & Pink (seat % 2); team totals on the bar, results and final; your team's place is your place.
- **Vote:** a shortlist of 3 (unplayed games first, never the one just played), tie broken by the room's seeded
  random numbers. Only games whose player range fits the seated count are offered.
- **Awards:** a game only returns an order (ties allowed) or a co-op success; the room converts it — board: 10/6/3/1
  tickets (co-op 6 each, or 2 on a loss); marathon: 4/3/2/1 points.
- **Coins** (kept between matches, `js/sim/profiles.js`): 10 per match + 5 a ribbon (or 1 a point) + 2 a minigame
  won + 10 for the winner. They buy **costumes** (`data/cosmetics.json`: the 24 class outfits worn without their
  weapons, renamed for the fair, plus 35 written out slot by slot in round 5 — Pirate Captain, Lifeguard, Juggler,
  Rodeo Rider, Moon Walker, Tiger Cub, eight 'Spooky' ones for Halloween…; 10 free; `tests/costumes.test.js` checks
  every part id). Costumes never change how you play.
- **Phones that drop** come back to the same seat and score (a token in localStorage; the room keeps a seat 2 minutes in
  a match, 5 in the lobby; meanwhile the player shows as **away** and the board plays their turns at once — report #40). Someone who joins mid-match watches until the next minigame and is seated then if a seat is free (the
  design doc's rule). The host leaving hands the room to the next player.

## Layout

| Path | What |
|---|---|
| `server/main.mjs` | HTTP + WebSocket (`/ws`) server; `/status`, `/healthz`; `--public <dir>` serves a published copy |
| `server/static.js` | allow-listed static files (the page imports from avatar-3d, avatar-2d, shared, vendor, sfx, thousandvale/js) |
| `js/shared/protocol.js` | message table + validator, rate limits, room codes (4 letters, no I/O), seat colours |
| `js/shared/arena.js` | `stepBody` — arena movement run by the server AND by each phone to predict itself |
| `js/shared/rng.js` | seeded random numbers |
| `js/sim/hub.js` | every socket: hello/token, create/join rooms, shop |
| `js/sim/room.js` | a room and a whole match (see above) |
| `js/sim/board.js` | board turns as rules + events |
| `js/sim/profiles.js` | names, looks, coins, costumes (JSON file on the server) |
| `js/games/<id>/` | one folder per minigame: `sim.js` (rules) + `view.js` (drawing); `js/games/index.js` lists them |
| `js/client/main.js` | the screens: title, lobby, board, vote, intro, results, final, look editor, costume shop |
| `js/client/stage.js` | renderer + a camera that frames a ground rectangle inside the free part of the screen (lens shift) |
| `js/client/play.js` | hosts a minigame view; stick → server 20×/s, own character predicted, others drawn from `interp.js` |
| `js/client/interp.js` | the server clock + per-player history that draws other players smoothly (see "Online play and lag") |
| `js/client/avatars.js` | look → Chibi 2 actor / SVG portrait; ONE clip list game-wide |
| `js/client/boardview.js`, `lineup.js` | the 3D board; the podium line-up behind the lobby and the final |
| `js/client/controls.js` | stick, buttons, keys, gamepad |
| `js/client/tunes.js` | little looping Web Audio tunes for game views (`start('jig' / 'sing' / 'boogie')`, `stop(scratch)`, `mute`) and made-up sounds (`fx('roar' / 'scratch' / 'tick' / 'boing' / 'honk' / 'pop' / 'ding')`); no files, silent if audio cannot run |
| `assets/art/` | Codex-made pictures (logo, cards, board backdrop) as webp; `tools/art.sh` converts from `assets/inbox/` (git-ignored PNGs) |
| `ops/` | user units: `tumblefair` (stable :8480), `tumblefair-dev` (:8483), `tumblefair-tunnel` (public link); `install.sh` |
| `tools/look.mjs` | opens N headless pages, runs a match to a phase, saves screenshots (`tests/shots/`) |

## Minigames

127 games (Round 11 added 13 and round 12 added 29 — see those sections; 22 are Halloween-only, see "Holidays"). Fishing (2026-10-23) added 4 — Reel Rumble, Pier Pressure, Net Gains and Glimmer Ice (see "Fishing" below). Golf (2026-10-23) added 4 — Putt Party, Long Drive, Chip-In Challenge and Halloween's Haunted Hole — with shared ball physics in `js/games/golf-kit.js` (a small same-input-same-output 2D rolling model: friction, wall/bumper/ball bounces, ramps, slope patches, windmill paddles, cup capture under a speed, aim help), the putting match flow in `js/games/golf-putt.js`, and the putting view + HUD in `js/games/golf-view.js` / `golf.css`. Round 8 (2026-10-22) added 20: six boss fights in the spirit of Dragon's Weak Spot (Golem Smash, Kraken Cove, Sky Serpent, Goblin King's Crown, and Halloween's Pumpkin Knight and Witch's Tower — shared helpers in `js/games/boss-kit*.js`), seven arena games (Hilltop Hold, Thin Ice, Pillow Fight, Firefly Catch, Spotlight Dance, and Halloween's Bat Swarm and Skeleton Stack) and seven tap games (Odd One Out, Crow Count, Higher or Lower, Shape Sorter, Number Climb, and Halloween's Potion Mixer and Mummy Wrap; `tools/build-fa-icons.mjs` copies in the Font Awesome Pro icons they use). Round 5 (2026-10-22) added 12 (Tiptoe Tiger, Hay Bale Scramble, Fizzpop Pass, Bumper Bash, Sheep Shuffle, Mole Mallet, Rope Rumble, Lantern Leap, Jellybean Jar, Quick Draw, Pin the Tail, Size Up — Size Up draws 153 Font Awesome Pro icons, copied in by `tools/build-size-up-icons.mjs`). Round 4 (2026-10-21) added 26: the owner's five (Wobblewheel Rally — racing, Boardwalk Brawl — side-scrolling
brawler, Fling Ring — toss-out, Ring-a-Ding Rumble — boxing, Costume Catwalk — dress-up runway) and every unbuilt game
of the design document's 30-game list. Several were tuned against perfect bots (Kitchen Catastrophe targets, Castle
Defense waves, Dragon's Weak Spot): ease them after a real play-test if they feel hard. Round 5 (2026-10-22) eased those three by about one step
before the first family evening, added a lobby difficulty choice, and added the new games marked "round 5" below.

**Halloween reskins (round 6, 2026-10-22).** While the season is Halloween (`js/shared/seasons.js`: October, or the
host's Holidays option), every ARENA game gets a shared dressing from `js/client/halloween.js` (dusk light — the
stage's lights dimmed and tinted, never switched off, and put back after the game — a purple sky, ground mist outside
the play area, glowing jack-o'-lanterns, circling bats and little ghosts; all instanced, no extra lights), the intro card
shows a "Halloween edition" ribbon, and eleven games dress up: Balloon Stampede (dusk playroom, jack-o'-lantern gold
balloons, ghost greys), Cannonball Catch (pumpkins for cannonballs, a lavender castle with lit windows), Jellybean Jar
("Candy Jar": candy corn, eyeball gumballs, pumpkins in a cauldron, ghost balloons), Lantern Leap (jack-o'-lanterns on
the pads, bats for fireflies), Mole Mallet (moles in witch hats, the bomb becomes a fizzing TRICK ball), Sheep Shuffle
(ghost sheep, pumpkins for hay, BOO!), Coinstorm (wrapped candy for coins, dusk sky), Snowball Showdown (glowing slime
balls, pumpkin-headed snowmen, a lavender rink on a purple sea), Paint Panic (purple flagstones, slime cauldrons),
Memory Heist ("Haunted Heist": twelve spooky treasures — the only sim change, names in `init`) and Trapdoor Treasury
(purple dusk over its art, candy bursting out). Looks only: `tests/halloween-reskins.test.js` plays each with and
without the season and checks the results are identical. Size Up was left plain (its pictures are icon data, not worth
a second set).

| id | kind | what |
|---|---|---|
| `paint-panic` | arena | walk to paint the floor your colour; paint buckets splat a circle; most tiles in 45 s |
| `trapdoor-treasury` | screen | 6 rounds: pick a chest (bigger = shakier floor) or BANK; a trapdoor empties your sack; banked gold counts. Round 5: painted vault, chests, trapdoor, sack and piggy-bank safe (Codex, `assets/art/tt-*.webp`); chests open one after another with a coin burst or drop through the trapdoor; pickers' faces over each chest |
| `meteor-dash` | arena | hex island over lava; meteors (1.2 s warning ring) knock you back and break tiles, the edge crumbles; A = hop; last one standing |
| `snowball-showdown` | arena | slippery ice ring; A = throw, B = shove-dash; 3 lives, KO credit within 3 s; solo = snowman targets |
| `stack-attack` | arena | carry blocks to your corner pad (gold = 2), grab on a rival's pad steals their top block, B = shove makes a carrier drop; tallest tower |
| `draw-the-disaster` | screen | a private prompt (`data/prompts.json`, 135), 45 s drawing on your phone, anonymous gallery vote (not your own), a rule-based judge's ribbon (+1) breaks 2-player ties; avatar portraits on every card |
| `memory-heist` | screen | study a vault of 9-16 treasures, then 5 quick questions; speed scores more |
| `circuit-scramble` | screen, co-op | everyone turns only their own tiles to connect the battery to the bulbs; 6 boards, clear the goal together |
| `laser-limbo` | arena | beams sweep a round stage: A hops the low ones, hold B to duck the high ones (slower); one touch and you're out; last one standing; **Round 12:** one DODGE button that hops or ducks for you |
| `cannonball-catch` | arena, co-op | stand in the landing ring to catch (A = dive); big balls need two catchers; misses cost the castle hearts; 4 waves |
| `balloon-stampede` | arena | pop your colour (+1) and gold (+3); someone else's colour gives them the point; A = dash/barge; solo adds grey decoys |
| `caption-clash` | screen | one silly picture for everyone (`data/scenes.json`, 42 scenes drawn from SVG props in `kit.js`); 40 s to write a caption (80 letters, cleaned; "Give me a starter" offers 3 openers), anonymous vote (not your own), points = votes + one judge's ribbon by a printed rule (shortest / most same-letter words / most words; tie = finished first) |
| `pattern-impostor` | screen | 6 rounds of 6-9 SVG tiles (shape x colour x size x pattern x count) that all follow a rule but one; first right tap 5/3/2/1, a wrong tap locks you out; rounds 5-6 are pairing rules; every puzzle checked for a second answer |
| `coinstorm` | screen | 5 rounds: split 10 coins between Piggy Bank (keep), Windmill (x2 unless yours is the biggest pile) and Storm Cloud (x3 or 0, forecast shown); everyone reveals together; solo plays against "the Gust" |
| `boardwalk-brawl` | arena, co-op with points | side-scrolling brawler down a long fairground street (levels are data: `levels.js`, 3 streets, one per seed); the screen only scrolls forward and stops at each wave (the window is two moving `arena.blocks`, so phones predict the screen edge); A = 3-punch combo, B = jump kick (no damage taken in the air); stand by a downed friend to lift them; boss at the end pays everyone +30; all down = over |
| `fling-ring` | arena | hold A by someone to lift them, let go to throw (longer hold = further); B = shove (makes a carrier drop); carried? mash to wriggle free; 3 decks as data (`levels.js`: shrinking raft, turning carousel with a sweeper bar, pier with gaps + rolling barrels); 3 lives, last one standing, ties by KOs; solo throws Bumbles |
| `wobblewheel-rally` | arena | top-down kart race, whole track on one screen; kart steering (`move.mode: 'car'`, stick = heading); 4 hand-made layouts x mirror x direction (16), sent as `arena.segs` from init(); 3-5 laps by length, progress counted only along the track (no cutting); ? boxes (Zoom Jar / Slick / Bonk Ball, odds by place), arrow pads (F.BOOST), mud (F.SLOW); A = item, B = hop (clears hazards, landing bumps a kart); placings = finish order then distance; 15 s window after the first finish; solo races two CPU karts |
| `ring-a-ding-rumble` | arena | boxing in a roped ring, 2-4 at once (free-for-all); A tap = jab, A hold = big swing (on release or by itself at full), B = block (front only; big swings drain puff and can break a guard), B + stick = dodge; puff (stamina) so mashing runs dry; health 0 = knockdown (2.2 s, back up with less), third = out; knocked into the ropes = bounce; points: jab 1, swing 2, knockdown +2; order = still standing (by points), then last out first; solo spars with "Bolster" (CPU) |
| `costume-catwalk` | screen | a theme card (`pieces.js`: 34 themes, each loving two of eight style tags) and a private tray of ~22 random Chibi 2 pieces in random colours (hat, top, legs, feet, cape, prop, extra, hair dye); 40 s to dress a runway model (live 2D paper doll), pick a pose; then each outfit walks a 3D catwalk on a random anonymous body and poses; vote (not your own; 2 players may vote both) + one judge's ribbon by a printed rule (most theme pieces / most in one colour / most colours; tie = ready first); solo: judge scores theme pieces +2 for three in one colour. The outfit is temporary: piece indexes on the wire, rebuilt on every browser, never touches the real look |
| `one-button-orchestra` | screen | one big button: notes fall to a line, tap on the beat; seeded chart in four sections (on the beat, eighths, off-beats, busy finale), WebAudio backing + a tick on every note; perfect 100 / good 50 x combo (x2/x3/x4 at 8/16/24); timing judged ON THE PHONE against its audio clock, the server only accepts possible verdicts (each note once, never before its time); a 3D bandstand of everyone's characters with drum / chimes / gong / bongos; solo = score attack with a grade |
| `going-going-gone` | screen | 5-lot auction paid with ONE pool of 20 energy, all lots shown up front: secret bids, revealed together; highest bid wins and pays (tie splits the points), the mystery lot's worth (0-10) shows when sold, the cursed lot (-4) goes to the LOWEST bid and everyone pays; RUMMAGE: mash for +1 energy per 4 taps (3 a round) but everyone sees you rattling; ties on points go to energy left; solo bids against Auntie Gavel (CPU) |
| `portal-routing` | screen, co-op | a marble rolls by itself along rails broken by chasms; same-letter portals carry it across; gates (junctions) belong to one player each, who taps to flip them (big "Gate 2 → right" buttons on the phone, the gate ringed on the board); a wrong arm leads to a pit (back to the start) or a shut arm bounces it back; 6 stages, at least one gate per player (fewer players = more gates each); each stage is built route-first and checked with `runBall` (solves with the right settings, not with the starting ones); clear the goal number together; **Round 12:** a "where it goes now" trail, 10 faster stages, goal 4/6/8 |
| `word-relay` | screen | everyone races on the same prompt: a word starting with the last letter of the chain's word AND obeying a rule (contains R, no E, 6+ letters, double letter… changes every 2 words); score = length, first good word +3 and becomes the next link, others get a few seconds to add theirs; no word twice; live ticks as you type, a refused word says why on your phone only; dictionary `words.js` = 17,000 common words (wordfreq rank x SCOWL-50 x CMUdict, minus a blocklist; rebuild with `tools/build-words.py`); a letter + rule pair is only asked when 20+ unused words fit; solo races Quill (CPU owl) |
| `safecracker` | screen | crack your own row of 5 safes (3-5 numbers, later ones may repeat): each guess answers RIGHT (right number, right place) and MOVED (in the code, wrong place) as dots + rings + words; out of tries = the safe jams (3 s) and gets a new code; LISTEN shows one number in place for -3 points and a 2.5 s lockout; pay = worth + 1 a try left, +5 to the first to open each safe; the TV shows everyone's answers, never their numbers; solo races Nimble Nell (CPU) |
| `wobble-tower` | arena | each player stacks their own candy-block tower: a block swings over the top, one big DROP button lets it fall; dead centre = PERFECT (steadies the tower, block grows back), a little off = it leans, further off = the overhang is sliced off; wobble builds with height and lean and topples the top third at 1 (then you keep building); characters ride a lift beside their tower; the press is judged at the swing phase the phone SAW (act `drop` [block, phase], accepted within 0.7 s); tallest at 45 s; solo = score attack; a phone with 3-4 towers centres on its own |
| `rope-bridge-panic` | arena, co-op | three plank-and-rope bridges over a gorge (seeded lengths, weak planks, pre-broken holes); planks wear when walked, fast when stood on or shared by two or more, A = hop (thumps the landing); each bridge tips toward the weight on it plus warned gusts — tip it fully and everyone not on the high side falls (back to the start of that bridge); everyone across = success; order = who made it first; score = bridges crossed; 50 s |
| `slippery-delivery` | arena | pie carts on a wet square (kart steering, low grip; A = brake): stop at the bakery counter to stack up to 5 pies, deliver at any of three doors (1 a pie, +2 for a full five, the moving RUSH door doubles); hard bumps on walls/crates cost pies, rolling barrels and spinning signs knock you back (-2), cart crashes cost both a pie; 60 s; solo = score attack with medal targets 10/20/30 |
| `tile-flip-race` | screen | 7x7 board (mirrored both ways: plain 1, star 2, gem 3, rocks), everyone starts on a home corner; every 2 s all picks flip together: one tile next to your land, free or a rival's (never a home corner); two picks on the same tile bounce; score = tile values + 1 a tile of your biggest joined-up patch; 20 flips; solo races Tumbleweed (CPU); **Round 12:** a pick is a TARGET anywhere; your land grows one tile toward it each flip |
| `monster-forecast` | screen | one goofy 3D monster per game (`monsters.js`: 4, built from plain shapes, 3 moves each with 2 tells and one answer); each round a tell plays (crouch, eyes glow, big breath…), everyone secretly picks DODGE / BLOCK / COUNTER, then the move and every pick show together; right = 3 (+1 from a third in a row); rounds 1-3 big tell + caption, 4-6 quicker, 7-8 fake-outs (the LAST tell is true); 8 rounds; players' characters act out their picks; solo = score attack |
| `treasure-map-bluff` | screen | 5 rounds, 4 routes on a parchment map: 1 treasure, 1-2 traps; each phone privately sees 2 routes; post up to 3 canned claims a round ("Route B is safe!", true or not) and secretly pick a route; the 12-gold pot is split between finders, traps -4 (never below 0); the reveal stamps every claim TRUE or FIB; solo shares the map with Captain Squawk (CPU parrot, honest about half the time) |
| `auction-of-chaos` | screen | 6 curios from `items.js` (57, each with a value on paper, tags, a clue and a hidden twist: eats your best item, melts next to hot things, goes to the poorest rival, +1 a chip kept…); 15 chips for the whole auction, secret bids revealed together (tie = fewer prizes, then more chips, else unsold); the finale reveals every twist and appraises each haul; solo bids against Baron Bidwell (CPU) |
| `alibi-assembly` | screen | co-op: a fair crime ("Who ate the prize pie?", 16 in `data.js`); BUILD (25 s): 4-6 alibi slots (Where / Eating / Who saw you / When / Wearing / Doing / Carrying, 10 options each, 4 shown), each owned by one player who taps a pick everyone sees (unfilled = the house picks); STUDY 6 s; then the Inspector questions each phone privately: one multiple-choice per slot (wrong answers = the options everyone saw) + 2 "So you were … and …?" yes/no with a detail sometimes swapped; 70% right as a team = story holds; score = your right answers; solo: the house builds it piece by piece, you answer |
| `secret-architect` | screen | co-op, the Architect rotates (one round each): they privately see a 6x6 blueprint (`shapes.js`, 32, easy/hard) and may only use 3 pins, 2 crosses and 6 canned messages (19 lines + "It's a …!" once), watching every build live; builders tap blocks; match = blocks in both / blocks in either; builders score their match, the Architect half the average; team win at a 50% builder average; tie = fewer messages as Architect; solo: 3 blueprints from memory (4 s look + one 1.5 s peek) |
| `two-truths-one-goblin` | screen | the Teller rotates (4 rounds, 3 for 3 players): dealt 2 TRUE claims and 2 possible GOBLINS (`cards.js`, 122 cards x 2 wordings, truth decided by the deal); privately plants one Goblin, picks wordings, reorders, Ready; others tap the Goblin (changeable): catch +2, fastest catch +1 (2+ guessers), Teller +2 a fooled guesser; tie = least time on catches; solo: 5 rounds against The House, whose Goblin is usually its longest claim |
| `kitchen-catastrophe` | arena, co-op | a fair food stall: orders (lemonade, corn dog, candy floss, combos) queue at the hatch with patience timers; eight ingredient stations round the kitchen, each OWNED by one player (colour mat + shape tag; dealt evenly, so fewer players = more each); A at your station grabs, A at the tray adds — the oldest order is built in recipe order and a wrong step spoils the tray (and costs patience); fill the target (solo 6 → four players 10) in 75 s; score = parts you added; solo owns all eight with more patient customers |
| `castle-defense` | arena, co-op | a cardboard castle courtyard; scripted waves (data in `RULES.waves`, scaled by headcount) of googly blobs, hoppers and horned stompers waddle up to bash three wall stretches; man a cannon (stick aims, A fires, B steps off), carry ammo crates (+3) and planks (repair) from the piles, bonk creatures at the wall with empty hands; a broken stretch lets creatures through to the keep (5 hearts); hold to the bell or clear all six waves; score = kills + loads + repairs |
| `defuse-together` | screen, co-op | a confetti cannon with 4 modules (wires / picture keys / switches / word buttons, `makeModule` + reference `solve`); the DEVICE passes round the team, the rule book for the module is dealt line by line across everyone else's phones so they must talk; mistakes burn 8 s of the 85 s fuse; solo holds the device plus a short book (3 modules, fewer rules); **Round 12: rebuilt** — every module is one lookup, "clue → cut the COLOUR wire" (5 wires; clue = light / picture / number / word), see "Polish and rework" |
| `dragons-weak-spot` | arena, co-op | a goofy fairground dragon behind the yard: ATTACK phases telegraph fire rings (get out) and a fire sweep (the arc glows, then B = hop as the flame reaches you; a burn costs a team heart, 3 + 1 a player); then it gets DIZZY and four scales open (Sun/Moon/Star/Leaf, colour + picture, each with a pad): hit them in a secret 2-4 step order, each phone privately shows only SOME steps (rotating holders), so call them out; stand on the pad + A = 10 damage, the whole order adds a bonus, the wrong scale makes it flinch (window -1.5 s); beat its health before the bell; scores = damage; solo sees the one step it is on |
| `ghost-photographer` | arena, co-op | invisible ghosts drift round a funhouse floor of nine named rooms; each ghost's clue is on ONE phone (room it is in / footprints on a mini map / a cold-spot thermometer from your own character); one player carries the LANTERN (passes every 12 s): ghosts near it show for everyone and slow, B = big flash; everyone else A = snap the frame in front of them; catch the goal (50-75% of the ghosts by team size); a catch = 2 to the photographer, +1 clue holder, +1 lantern if lit; solo carries a smaller lantern AND the camera with every clue |
| `storm-shelter` | screen, co-op | three meters (Heat, Roof, Food, 0-10, start 6); 13 beats of 5 s: an event card (`deck.js`, 45: hit + 2-3 trade-off choices, team vote, tie = first voted) plus wind that grows with team size and the storm; each player plays one card a beat from a private hand of 3 (10 kinds; a meter caps at 10, so talk); any meter at 0 = lost; the beat ends early once all are in; scores = meter points your cards really added; solo holds 4 and plays 2; **Round 12:** no vote any more — the event is the incoming hit; play one card; meters show "6 → 4" |
| `jellybean-jar` | screen | round 5. 3 rounds of "how many?": a jar of jellybeans, a gumball machine, a paddling pool of rubber ducks or a bunch of balloons (one each round, 18-45 / 50-110 / 110-220 of them), drawn from the seed by `jar-art.js` (hex packing clipped to the container, filled to a level); a big number pad (every digit is a draft, OK locks); the reveal dims everything and lights it up one by one while a counter climbs and every guess waits on a guess-o-meter; closeness 0-10 + exact +5 + closest +5 (ties share); solo = score out of 45 |
| `quick-draw` | screen | round 5. 7 rounds: wait for the BELL, first tap wins (3, 2nd 1 with 3+ players); fake-outs (hen, balloon pop, cow, the words BALL / BELT, never in the last 0.9 s) and any tap before the bell = out of the round, -1 (never below 0); no clock while waiting. Fair-ish timing: the server rings, each phone times its OWN reaction from the frame it showed the bell, the server keeps that number inside what it saw (no slower than its own count, no more than 0.7 s of lag forgiven, under 90 ms = a guess); solo = points for speed (5 under 0.25 s) |
| `pin-the-tail` | screen | round 5. 5 rounds in a 160 x 120 SVG paddock: a donkey / pony / goat / pig / cow / sheep shows its tail spot (a star) for 2.6 s, then a trick per round (blurry, hidden, trots across, the paddock spins 180, two animals swap places) and everyone taps where the tail goes (tap again to move, Done locks); 0-10 by distance + closest +3; reveal puts the tail back and every pin in seat colour with name and points; solo = score out of 50 |
| `size-up` | screen | round 5. 8 quick questions (rounds 4 and 8 have three things): BIGGER / SMALLER / HEAVIER / LIGHTER / FASTER / SLOWER over 153 things in `items.js` (rough real size m, weight kg, top speed km/h for things that move), only asked when values differ 2.5x+ ("bigger" needs size AND weight to agree), close calls preferred; first tap final; right = 5 + up to 5 for speed (phone-timed like Quick Draw); reveal shows real values and "about 7x heavier"; pictures are Font Awesome Pro duotone icons (`icons.js`, built by `tools/build-size-up-icons.mjs`) |
| `sheep-shuffle` | arena | a meadow with a straw pen in each player's corner (fenced on its two inner sides, gap at the inner corner, flag + painted seat shape + live count); sheep graze and run from anyone within ~3 m, so you herd by walking BEHIND them; A = BAA! scares every sheep in a 50° cone ahead into a sprint (the only thing that moves a penned sheep, so walk into a rival pen and BAA toward its gap to steal); golden sheep count 3; the field restocks; score = what is in your pen at the bell; solo: score attack |
| `mole-mallet` | arena | a garden lawn with 20 holes; moles pop up all over (4 solo → 10 with four players) and duck back after ~2 s; A swings your mallet at the spot in front of you (a ring there turns gold when a mole is under it): brown +1, gold +3 (quick), black bomb-mole = BOOM, dizzy 1.6 s, no points lost; bonking a player makes them dizzy 1.1 s, then they blink and cannot be bonked for 2.3 s; most points wins; solo: score attack; **Round 12:** aim help to the nearest mole within 1.9 m |
| `rope-rumble` | arena (no stick) | tug of war on a village green, best of three pulls: solo vs Big Barnaby (a CPU strongman), 1v1, a three-way rope star for three, 2v2 for four; tap PULL (or the drum on screen) once per drum beat — a tap is judged ON THE PHONE (perfect = full heave, a bit off = 0.6, extra taps in the same beat do nothing, so rhythm beats mashing) and sent as `pull {n, q}`; drag the ribbon over your chalk line; on time-out the side it leans toward wins; plain A presses without a view are judged on the server's beat |
| `lantern-leap` | arena | a lily pond between a dock and a reedy bank; lily pads with paper lanterns drift across in four lanes (each its own way), new ones float in and fresh ones bob up in big gaps; a pad you stand on wobbles (turns yellow) then sinks; you ride your pad; A = leap (further than a walk); coins +1 and fireflies +3 sit on pads; fall in = splash back to the dock and lose your streak (4+ in a row = +1 a pickup, 8+ = +2); most points wins; solo: score attack |
| `tiptoe-tiger` | arena | round 5. creep up a mown strip toward a cardboard tiger on a stage; while it SINGS (back turned, `tunes.js` lullaby) you may walk; the TELL (0.45 s: music scratches off, tail shoots up, red "!", FREEZE! banner) comes before it LOOKS — anyone still moving faster than 0.55 m/s after a 0.35 s grace is roared back to the start line in an arc (and safe until the next song); about one in four tells after the first is a fake-out half-turn; hold A = statue (stock-still); first to the bell wins and ends it, else furthest at the bell; solo = the same race on the clock |
| `hay-bale-scramble` | arena | round 5. musical bales: a fiddler on a barrel plays a jig (`tunes.js`) while a ring of one-fewer-than-players hay bales turns like a carousel; music stops = ring stops, free bales glow, A beside a free bale sits (first come); left standing = out to the cheer wagon; a fiddle hiccup (music cuts out but the ring keeps turning) catches early presses — A during music = stumble; B = barge (seated players are safe); nobody sat = round again; last one standing; solo: five bales VANISH one by one after the stop, one fewer each time you make it, three tries |
| `fizzpop-pass` | arena | round 5. hot potato with a cream pie on a picnic lawn (two tables + a party cake to dodge round): bump someone (or A within 1.9 m) to pass; a fresh holder must hold 0.45 s and cannot pass straight back to the giver for 1.6 s; the holder runs 17% faster; hidden fuse 6-11 s, the fizz (sparks, shake, ticks) climbs in 4 steps with a per-round random offset so it is never exact; SPLAT = lose a life (2, or 3 for two players), everyone still standing +1, last one standing +2; out players sit on the OUT blanket; solo plays pass with Dot and Pip (CPU; they juggle a fresh pie for 0.7 s), +1 a CPU splat, 3 lives; **Round 12:** "not back" tag, fizz meter, quicker passes |
| `bumper-bash` | arena | round 5. bumper cars (`move.mode: 'car'`, drifty grip) in a square rink with bouncy padded walls and a striped pole; ram a car: from behind 3, side 2, nose to nose 1 (the car that was driving into the other harder scores); the hit car spins out and cannot be scored on until it recovers; ★ stars +2, ⚡ bolts = 2.6 s turbo (+1 a hit while charged); fair-organ music; 70 s, most points; solo bashes three drifting target cars (two players get one to fight over) |
| `trick-or-treat-street` | arena | **Halloween, Oct only** (round 6, `meta.season: 'halloween'`). A moonlit street of candy-coloured houses (5 along the back, 2 down each side); a LIT door glows (warm door, yellow windows, light pool + ring, jack-o'-lantern, a floating sweet over it); A by a lit door = knock: you wait 0.5 s on the step, then a treat (+1/+2/+3, BIG BAR +5) or a harmless trick (a cartoon bedsheet ghost pops out: BOO, spooked 1.1 s and nudged off the step; or slime: slowed 3 s, green puddle); a knocked door goes dark 5-8 s, at most players+2 lit at once; CANDY RUSH in the last 12 s relights doors fast; B = bump: the bumped player spills one candy on the road for anyone to grab (then safe 1.4 s); pumpkin buckets in seat colours fill up; portrait phones follow their own character; solo = score attack, medals 20/35/50 |
| `ghost-tag` | arena | **Halloween, Oct only** (round 6). A moonlit pumpkin patch with lavender gravestones and jack-o'-lanterns (seeded layout, mirrored left-right, sent as `arena.blocks/posts`), lantern posts and a crooked tree; one round per player, each player starts as the ghost exactly once (2 s counting, eyes covered); ghosts float, glow pale blue, go see-through with sparkles and run 10% faster; a touch turns a human into a ghost (rises 0.8 s); one button A: human = quick dash, ghost = BOO! (nearby humans stumble 0.35 s); humans carry torch beams; points = 1 a second survived as a human + 3 a tag + 5 for the last human standing (still human at the bell, or the last one tagged); solo: bedsheet CPU ghosts drift in (one more every 9 s, each quicker), 3 lanterns (a catch shoos them to the corners), score = seconds survived; `spooky-kit.js` (night lighting that restores the stage, sheet ghost, jack-o'-lantern, glow sprite) is shared with Trick-or-Treat Street |
| `pumpkin-carve-off` | screen | **Halloween, Oct only** (round 6). Everyone gets a secret prompt (50 in `sim.js`: "a surprised pumpkin", "a pirate pumpkin", "a pumpkin who lost its sock"…) and carves a big orange pumpkin with a finger in 42 s: thin knife / big scoop, Undo, Clear, Done; every cut draws as a dark rind edge with a candle glow inside (cuts travel like Draw the Disaster's strokes, `[tool, "xxyy…"]`, chunked, `restore()` gives a returning phone its carving). The TV shows a row of blank pumpkins that wobble as their carver cuts. Then the lanterns light up in a row at night (anonymous, numbered, a CSS candle flicker): vote for the best, not your own (2 players may say "both"); the prompts and carvers only appear at the reveal. Points = votes + the Night Judge's ribbon (+1) by a printed rule: most carved / most separate cuts / most even face (a 32x32 grid mirrored left-right); solo: the judge scores 0-10 (carving up to 6 + evenness up to 4) |
| `apple-bobbing` | screen | **Halloween, Oct only** (round 6). A night-time wooden tub cut into one lane per player; your face hangs over the middle of yours and an apple bobs side to side (two sines, seeded; everyone gets the same 90 apples in the same order, getting quicker). Press BITE (or Space / tap the tub) when it is under your face: a glowing bite band turns green and says NOW. A bite dunks your face in: up with the apple (red 1, golden 3, quicker), or a SPLASH face (1.2 s pause, so mashing loses to timing), or a rubber spider on your nose (-1, never below 0; leave it and it bobs away in 2.6 s). The phone counts its own clock from the start and sends only WHEN it pressed (`bite {k, t}`); the server checks t (not in the future, at most 1 s old, never backwards) and judges the bite at that time itself, so lag never moves the apple. Phone: your lane big, the others small above, one huge button; TV: one long tub with every lane. Ties on apples go to fewer splashes; solo: medals at 8 / 15 / 22 |
| `monster-mash` | screen | **Halloween, Oct only** (round 6). A rhythm dance on a graveyard stage at night (the shared Halloween dressing: dim purple light, glowing pumpkins, bats, ghosts; plus tombstones, a bouncing backup ghost and a moon). Arrows slide down four lanes to a line in time with a synthesized "graveyard doo-wop" (Am F Dm E, kick/snare/hats, walking bass, organ stabs, a wobbly theremin, a pluck on every arrow); tap the matching big button — Wave / Hop / Zombie / Clap (each its own colour, arrow and word; arrow keys or D F J K too) — and your character dances it (Chibi clips wave / jump / cast / clap; `dance` pose from a 12 combo, a shrug on a miss, cheer or bow at the end). Seeded chart in four sections (warm-up, eighths, off-beats, finale), never four of one button in a row; perfect 100 / good 50 x combo (x2/x3/x4 at 8/16/24); a wrong button breaks the combo. Timing judged ON THE PHONE against its audio clock (like One Button Orchestra); everyone sees each player's last move. Solo: score attack with a grade |
| `odd-one-out` | screen | round 8. A race through picture grids (everyone gets the same seeded list of 150, each at their own speed): one picture of a grid of Font Awesome Pro icons (copied in by `tools/build-fa-icons.mjs`) is different — turned, mirrored, smaller, drawn in outline, or a look-alike (smile among frowns) — never by colour (the whole grid is one colour); tap it and the next, bigger grid shows at once (the phone holds the list; the server re-checks `tap {k, i}`); a wrong tap freezes you 1 s; a grid is worth side − 2 points (3×3 = 1, 4×4 = 2…); easy grows to 5×5 with big differences, hard starts at 4×4, grows to 7×7, subtle turns; TV: a lane per player with their current grid live; solo = score attack with bronze/silver/gold |
| `crow-count` | screen | round 8. Four rounds: crows sit in a cornfield round a smiling scarecrow, then for 4.5-7.5 s crows flap in and land, others leave, and (normal/hard) some just fly over; a seeded script `[t, i/o/p, spot, side]` plays the same on every screen; then the field is covered ("No peeking!") and you guess how many are left with big − / + and OK (drafts count); exact 5, one off 3, two off 1, closest (within two, ties share) +2; the reveal numbers the crows one by one; busier each round and each difficulty; solo = out of 20 with a grade |
| `higher-or-lower` | screen | round 8. Nine flips of a 26-card fair deck (1 Ticket … 13 Trophy, Font Awesome duotone pictures); everyone secretly picks HIGHER, LOWER or BANK; a right call grows your streak and adds it to your POT (1, 2, 3…), a wrong call loses the pot, the same card does nothing, BANK moves the pot to your score; a BRAVE CALL (right, and alone on your side, 2+ callers) = +3 to the score; pots are banked at the end; a 1-13 ladder shows where the card sits; easy shows the odds from the cards left and gives 6 s, hard 4 s; no pick = sit out; solo = medals 12/24/36 |
| `shape-sorter` | screen | round 8. Smiling toys drop down a wooden chute one at a time; tap the bin with the same SHAPE and COLOUR (each colour has its own pattern: red stripes, blue dots, green checks, plus the words on the bin); easy 3 bins (one cue is enough), normal 4 (2 shapes × 2 colours, you need both), hard 6; everyone sorts the same seeded toys at their own pace (the next drops when you sort), falls get faster; a sort scores 1 + combo/5 (max 5); wrong bin or a dropped toy breaks the combo; the phone runs the toy clock, the server re-judges `sort {k, b}`, drops toys nobody sorts and counts skipped ones; TV: a lane per player with the toy they are on; solo = medals |
| `number-climb` | screen | round 8. Three rounds of one scrambled grid for everyone (normal 3×3, 4×4, 5×5; easy 3,4,4; hard 4,5,5 with numbers drawn at different sizes and angles): tap 1, 2, 3… in order; a wrong (ahead) tap freezes 0.8 s; +1 a number, + the seconds left when you finish, + 5/3/2/1 by finishing place (2+ players); a round ends when everyone is done or on its clock; bars show everyone's climb; TV: the grid big with each player's face on the number they need next; solo = medals |
| `potion-mixer` | screen | **Halloween, Oct only** (round 8). A witch's kitchen: the recipe card shows 3-6 ingredients in order (Eye of Newt is a cute googly eye; Glow Mushroom, Bat Wing, Spider Silk, Candy Corn, Old Bone, Crow Feather, Moon Dust, Pixie Sparkle, Frog Burp, Acorn Cap, Wiggle Worm, Pumpkin Seed — Font Awesome duotone, each with its name); tap them off the shelf into your smiling cauldron (it takes each colour); a full recipe bottles a potion and the next appears; a wrong one = puff of smoke, start that potion again, 1 s wait; same recipes for all, own pace; easy 5-shelf short recipes, hard 8 and the shelf shuffles every potion; TV: everyone's cauldron with bottles; most potions wins; solo = medals |
| `mummy-wrap` | screen | **Halloween, Oct only** (round 8). A smiling mummy wobbles in a ring while the loose end of its bandage runs round it; tap WRAP (or the ring, or Space) when the end is in the glowing gap: centre = PERFECT 2 wraps, inside = GOOD 1; then the gap jumps ahead (110-300° from where you hit, seeded offsets); outside = a wrap slips off and you fumble 0.6 s, so mashing loses; the spin speeds up over 40 s; the phone sends WHEN it tapped (`tap {t}`) and the server judges that moment itself (not ahead, at most 1.2 s old, never backwards); a stripe per wrap, then a bow, then a crown; TV: everyone's mummy spinning side by side; easy wide/slow, hard narrow/fast; solo = medals |
| `golem-smash` | arena, co-op | round 8 boss. A big stone golem stomps after one player at a time (it takes turns), stops and raises both fists while a red ring fills where they will land (1.25 s; 1.5 easy, 1.0 hard), then SLAMS (caught = knocked back + dizzy, nothing lost); from the 2nd turn pebbles rain too (small rings). After each slam it is stuck and a CRACK glows gold on one limb (a fist, a leg or its back — always a reachable spot) with a gold ring + bobbing arrow beside it: stand in it and A to hit (2 + 1 a player hits a crack, 3 solo; hits stay if it closes). Break every crack (6/8/10 by difficulty) before the bell; it never blocks; scores = hits (cracks + rubblings). Round 9: each slam shakes loose RUBBLINGS (clay-orange rock critters; 1 + half the players on normal, capped at 2 + 2 per player) that waddle after the nearest player and bonk them (short stun); A in reach smashes one, landing on one does too; B jumps, and landing on a team-mate's head stuns them a second and bounces you; **Round 12:** a rubbling crumbles after one bonk |
| `kraken-cove` | arena, co-op | round 8 boss. A round dock in a cove, a googly purple kraken in a sailor hat behind it. Tentacles rise at the edge (2 at once, 3 with 3-4 players, one more after 30 s): a red zone shows the hit first — SLAM = a strip from the edge inward that fills, SWEEP = a curved band with arrows for its direction — then it lands/sweeps (caught = knocked back + dizzy); then it RESTS on the dock with a gold zone round it: A beside it = 1 whack, the 3rd whack counts double and sends it off early. Empty the courage bar (56 normal, x1.3 a player more) before the bell; scores = whacks |
| `sky-serpent` | arena, co-op | round 8 boss. A paper-lantern sky serpent loops round a floating stone lookout with four harpoon cannons on the rim (a green ring = loaded, grey = reloading 0.9 s). Stand at a cannon, face it (the cannon swivels with you) and A: aim help snaps to it within ~30 degrees and the harpoon curves after it. DIVE: a shadow chases one player for 1.2 s, locks and flashes red, then it swoops through — B = dash out; after a dive it skids across DAZED for 2.2 s (harpoons do double). Beat it before the bell; scores = damage |
| `goblin-kings-crown` | arena | round 8, everyone vs one boss but the score is yours. A Chibi goblin king in royal robes waddles round a treasure courtyard; A next to him = 1 point, the FINAL bonk +5 and ends the game; he never blocks. He lobs barrels (red landing ring, 1.2 s), does a royal hop after a flurry of bonks or every 6 s (landing ring), and whistles up two pickpocket sneaks (red rings) that run at whoever has the most points and steal 2 — bonk one first for +1. Most points wins; solo = score attack, every second left when he falls is a bonus point |
| `pumpkin-knight` | arena, co-op | **Halloween, Oct only** (round 8 boss). A headless tin-can knight (purple smoke for a neck) plods after its own jack-o'-lantern head, which bounces and hops round a pumpkin patch. While the head is loose the knight goes CLANG. Kick the head (A next to it; aim help toward the cauldron within ~30 degrees) into the bubbling cauldron: the knight kneels for 6 s (7 easy, 5 hard) with a gold BONK ring — A for damage. If it reaches its head it scoops it up and lobs it far (landing marker); its wooden sword swings at anyone in front (an orange wedge fills first). Scores = 1 a bonk + 3 for a goal |
| `witchs-tower` | arena, co-op | **Halloween, Oct only** (round 8 boss). The round top of a crooked tower at night; a witch on a broom loops a figure-eight overhead dropping potions: a shadow grows where one will land and its ring turns green and pulses in the last 0.9 s — stand in it and A to catch (early presses do nothing). A again throws it back up: it flies straight to her if she is within ~35 degrees of your facing or right above you (purple 1 damage, gold 2; she spins dizzy and stops dropping for 1 s). Missed potions burst into sticky puddles (7 s, slow you); one landing on you splashes you. Scores = 1 a catch + 2 a hit (3 gold) |
| `hilltop-hold` | arena | round 8. A round meadow with six soft hills (one shared `groundAt()` height function: the sim sets `body.y`, the view bends the mesh); one hill wears the glowing ZONE (disc + light column): alone in it = 2 pts/s, two or more = red "SHARED", nobody scores; a dashed turning ring + "Next hill in N" warns 2.5 s before it hops (~every 10 s, never the same hill); A = shove (nearest player in a wide cone, aim help turns you, 1 s cooldown); difficulty = zone size + hop rate; solo: hops every ~5 s to a hill away from you, medal scores |
| `thin-ice` | arena | round 8. A frozen pond of hexagon tiles (61 for 1-2 players, 91 for 3-4: `pond(rings)`, the arena is sent from `init`); slippery (accel 4.2); standing on a tile strains it, then it CRACKS (three crack overlays, it shivers) and drops into the water; skating across is safe, stopping is not (strain heals fast); 2.5 s "Ready…" grace; after ~16 s the pond cracks on its own, faster and faster; B (or A) = slide dash that bumps others; fall in = out; last one standing (falls on the same step tie); solo: survive for seconds + snowflakes (+3) |
| `pillow-fight` | arena | round 8. A giant bed (patchwork quilt) high over a bedroom floor, no edge; A = pillow swing (wide cone, aim help, pillow on the hand bone, feather bursts from one instanced pool); every bop raises the target's WOBBLE % (shown under their feet) and knock-back grows with it; off the bed = 2 s on the rug, −1 (not below 0), wobble back to 0, last bopper within 3 s gets +1; B = hop (a short straight slide); solo: sleepwalkers in nightcaps (`createActor`, Sleepyhead costume) climb on and shuffle at you, a bump wobbles you, bop them off for points; **Round 12:** only a bop knocks you off; falls cost nothing |
| `firefly-catch` | arena | round 8. A meadow at dusk (stage lights dimmed and restored; Halloween uses the shared dressing); fireflies are blinking glow points that wander and dart away from people (harder = jumpier); golden ones are quicker and worth 3; A = net swing (cone in front, aim help, a faint wedge on the grass shows your reach); B by a bush = shake out 3 more (sometimes a golden one), the bush refills in ~10 s; portrait phones follow their own character; solo: medal scores |
| `spotlight-dance` | arena | round 8. A light-up club floor, mirror ball, coloured spotlights gliding about; a beat ring shrinks onto each light's edge on the beat (66 steps a minute = every 2 beats of the fair-organ tune, started on a beat); stand in a light and press A on the beat: timing is judged on the PHONE's clock (`act('step', {t})`, like Apple Bobbing) — perfect +1 bonus, streak ×2/×3/×4 after 4/8/12; early/late/out of the light/twice in a beat/skipped beat = streak gone; two lights merge into one big one every ~12 s and split again; difficulty = timing window, light size and speed; solo: medal scores (a perfect dancer gets ~300) |
| `copycat-cha-cha` | screen | 2026-11-21. A dance-off on a light-up stage: the Dance Captain (gold star overhead) dances a routine on the beat — Clap, Jump, Wave, Spin, one a beat (66 a minute, the fair-organ tune) — while the routine cards light up one by one; then "Your turn!" and everyone dances it back from memory (the cards turn to ?). Right move on the beat = 3 (perfect) / 2 (good), right but off the beat = 1, wrong = 0; the whole routine right and on the beat = +3 Flawless. Routines grow each round (normal 3-7 moves over 5 rounds; Family 3-5 with the moves faintly shown while you copy; Tricky 4-7). Timing judged on the PHONE's clock (`act('move', {t, m})`, the Spotlight Dance way). Four big move buttons (not `<button>`s, so the menu highlight leaves them alone), arrows / WASD, gamepad d-pad or X / Y / B / A. Every player's own character dances each move on the floor. Solo: medal scores. CPU forgets more as routines grow |
| `catapult-crossing` | arena | 2026-11-21. A staircase of 7 x 12 stone blocks over a bottomless pit (each row a step lower), start ledge at the top, goal ledge at the bottom. Each round one player fires the CATAPULT (everyone gets a turn; order shuffled from the seed): the stick moves a target, A fires a boulder (lands after ~1 s; a filled red danger zone shows at once), B a big boulder that smashes a plus of five blocks (4.5 s reload). A smashed block shakes 0.55 s then drops; anyone near the landing is knocked flying. Runners cross from top to bottom; A hops one missing block; falling into the pit = out for the round. Home = 5, first home +2, still on the blocks at the bell 1, catapult 3 a faller. The catapult may fire during the Get set count. 12 / 16 / 20 of the 84 blocks (Family / Normal / Tricky) start missing, always with a way down. The catapult player's buttons say Fire / Big shot (`ctx.buttons`, new in play.js). Solo: three crossings with Old Bonkers, the fair's own catapult, aiming at you |
| `bat-swarm` | arena | **Halloween, Oct only** (round 8, `meta.season`). A moonlit cobbled courtyard with a jack-o'-lantern piñata on a striped party arch that bursts wrapped sweets (lollipops = 3); flocks of cute bats sweep across in FORMATIONS — lane, column, two lanes, criss-cross, a wall with one gap (hard: wall + column) — always shown first as glowing purple stripes with arrows sliding the way they will fly (2.0/1.6/1.25 s warning by difficulty); a bat bump = dizzy 1.2 s, drop up to 2 sweets for anyone, then safe 1.9 s; A = dash; bats cast shadows; most candy wins; solo: medal scores |
| `skeleton-stack` | arena | **Halloween, Oct only** (round 8). A friendly graveyard; each player has a mound plot with a headstone; bones of five SHAPES lie about (feet, leg bones, rib cage, arm bones, a smiling cartoon skull); A grabs/drops (carrying = slower, bone held over your head), walk into your plot with the NEXT piece in order (feet → legs → ribs → arms → skull) and it clicks onto the skeleton; a full one dances (+3) and joins the little dancers by your plot; wrong piece = "Needs Legs first!"; placed bones rise again elsewhere; B = bonk: the target drops their bone and sees stars; the kind you need glows on the grass; 1 pt a piece; solo: medal scores |
| `putt-party` | arena | golf (2026-10-23). Mini golf on a fairground lawn, everyone at once: each player putts their OWN ball on the same hole at the same time (balls knock each other about). Stick = aim (your character turns round the ball), hold A = charge (the power rises then falls back — holding forever is never full), let go = putt; a dotted aim line shows only the first few metres and turns gold when the gentle aim help (window 14°/9°/5° by difficulty, only when the straight line to the cup is clear) has you on it; a power meter fills by your ball, counted on your own phone. Three holes in 30 s each: Bumper Alley (springy mushroom bumpers, par 2), The Windmill (four paddles turning in the only gap, faster on hard, par 3), The Hump (a ramp you need pace to climb, then a green that breaks toward the cup, par 3); each hole may be mirrored by the seed. Par + 3 strokes = picked up; an unfinished hole counts par + 3. Fewest strokes wins; ties go to whoever putted on more holes, then to the ball left nearer the cup. Easy = bigger cup, slower power swing, wider aim help. Scorecard between holes; portrait phones follow their own ball and the cup; solo = medals against par (gold at par or better) |
| `long-drive` | screen | golf (2026-10-23). Everyone tees off side by side at once, 3 drives each. Two taps: stop the POWER bar (it swings up and back), then stop the ACCURACY needle in the middle (early hooks left, late slices right, a mishit loses distance); ◀ ▶ aim 2° a step to play the wind (a flag by the tees + an arrow and mph on screen; the SAME wind for everyone on drive 1/2/3, stronger later and on hard). Rough either side does not count, trees past it, a pond on the right at the long end; your best drive that finishes on the fairway is your score (yards). The meters run on the phone and only `swing { p, a, aim }` is sent, so lag never moves them; the server works out the flight. A wide screen looks across the fairway, an upright phone down it; balls fly in an arc with a trail and leave a pin with the yards. Easy = slower meters, light wind. Solo: target flags bronze 200 / silver 250 / gold 290 |
| `chip-in` | arena | golf (2026-10-23). A practice green with a painted target (bullseye 50, rings 25 / 10 / 5), the cup in the middle (roll it in = CHIP-IN 100) and two buckets at the back (land it straight in = BUCKET 75). Everyone chips from their own mat at once, 5 shots each: stick aims (aim help toward the flag or a bucket), hold A charges the carry while a landing ring + dotted arc show where it will come down; the ball flies in an arc with its shadow racing to a ring on the grass, then checks and rolls; where it stops scores. Resting balls are solid, so you can knock a rival's ball off the target (their points are already banked). Hard = smaller rings, a little landing scatter, firmer green; easy = bigger rings, none. Ties go to more shots taken; solo = medals 90 / 180 / 300 |
| `haunted-hole` | arena | **Halloween, Oct only** (golf, 2026-10-23, `meta.season`). Putt Party's rules on a moonlit graveyard course (iron fence, big moon, the shared dusk dressing): Tombstone Row (round-topped smiling lavender tombstones as bumpers, and a friendly sheet ghost drifting across the green that says "Boo!" and puffs any rolling ball it touches off its line, par 3), Pumpkin Tunnel (a hedge across the green; putt into the giant jack-o'-lantern's glowing grin and the ball pops out of a little pumpkin by the cup — or go the long way round, par 2), Coffin Cup (the cup sits in a coffin whose lid creaks, then swings shut for a moment, again and again: shut = no cup and the lid knocks you back; open 2.6/2.1/1.6 s by difficulty, par 3). Fewest strokes wins; same ties and solo medals as Putt Party |
| `reel-rumble` | arena | fishing (2026-10-23). Everyone fishes one lake from their own peg on a dock. Stick aims, hold A charges the cast (the golf power swing; a ring + dotted arc show where the bobber lands, 2.2-9.6 m out), let go to cast. Fish are shadows under the water — a bigger shadow is a bigger fish and the big ones keep to the far water (a long cast biases the species pick toward fighters; a Moonscale's shadow glints gold). A free fish near a resting bobber may swim over, nibble (the bobber twitches) and BITE (it plunges): press A inside the window (1.15/0.85/0.6 s by difficulty) to hook it; A before a bite reels the bobber back in. The fight is the kit's reel model: HOLD A to wind in (the line tightens), LET GO to ease it (the fish swims off a little); full tension = SNAP, too far out = it got away; the fish surges now and then (pulls ~2x — let go) and tires on a tight line. A tension meter with a red zone and a distance bar float by you. Points by species (Tiddler 1 … Old Gilbert 20; boots and weed 0, never snap); ties by catches then kilos. Halloween: a purple moonlit lake and the fish's Halloween names (looks only). Solo: medals 8 / 18 / 30 |
| `pier-pressure` | screen | fishing (2026-10-23). One lane of sea per player off a fairground pier and ONE big button. Tap to CAST, then read the silhouette that swims up: a FISH nibbles (twitches — tapping now scares it off) then BITES with a plunge and "!" — tap then (window 0.9/0.65/0.48 s); JUNK (boot, kettle, weed — drawn as their own shapes) must be dodged by tapping BEFORE it reaches the hook, or it snags and you tap tap tap to untangle (4/6/8 taps). Three fish in a row without a slip get +1 each. Timing is Apple Bobbing's: each lane's visitor is a script on the game clock sent in the state, the phone draws it on its own clock and sends `tap { t }`, the server judges at t (not in the future, not older than 0.7 s). Space / Enter / a controller's A work too. Halloween: a night pier, orange bunting, Halloween names. Solo: you race Skipper Pebble, a CPU fisher in the next lane (reaction, fooled-by-a-twitch and dodge odds by difficulty) |
| `net-gains` | arena | fishing (2026-10-23), teams. With the lobby's Teams on: red + green against blue + pink (seats 0 + 2 vs 1 + 3); with Teams off, partners are drawn from the seed each game (M2, 2026-11-07), wading in a lagoon with one net per team strung between its two holders; a team of one gets a CPU deckhand (Finn / Marlo) who keeps a net's width (3.4 m) to your side, stretching to 4.4 m while Old Gilbert swims (M2: it could never hold him). Fish touching the mesh are scooped — only while the net is stretched 1.4-5.6 m (bunched or pulled tight = red and slack, catches nothing). 8 fish fill a net, 5 make it heavy (you wade slower); nothing counts until either holder touches your own dock. A = splash: fish within ~3 m dart away (herd them in, or out of the other net). At 35 s left Old Gilbert (20) cruises in and only a net stretched 3.6 m+ holds him. Fish flee harder and swim faster on hard. Team mates share the score and the place. Solo: you + Finn, medals 45 / 90 / 140 |
| `glimmer-ice` | arena | fishing (2026-10-23). A frozen pond at night under the northern lights with 8-11 holes. Fish swim under the ice and are only visible when they GLIMMER — each on its own fixed schedule (0.65-1.25 s every 2.6-5.8 s by difficulty; Aurora Chars glow longer) and only glimmering fish are sent to phones at all. A at an open hole drops your line (you sit, frozen in place); a fish that swims near may come, nibble and bite: A again inside the window to pull it up; A with no bite pulls the line up. Every hole freezes over (sealed in 24/17/12 s from open); a sealed hole cannot be fished and one that seals with your line in freezes it in. B chips the ice of the hole you stand at (-0.36 a chip). Slippery ice (low accel). Your nearest hole gets a ring: green = fish here, blue = chip first. Halloween: purple night and Halloween names. Solo: medals 8 / 16 / 26 |

Known gap: a phone that reconnects mid-drawing sees a blank canvas (its strokes are kept on the server and appear in the gallery).

## Looks, costumes and button names (round 6, 2026-10-22)

- **Look editor and costume shop** are a side panel (a bottom sheet on a phone held upright); the menus behind hide and
  the camera frames your own character close up, turning slowly (`lineup.focus`). The editor has **Quick looks**
  (`js/client/look-tidy.js` PRESETS). The shop lets you tap ANY costume to try it on (`lineup.preview`, only on your
  screen), then Wear (owned) or Buy (enough coins); otherwise it says how many coins you still need.
- **Tidy random faces** (`look-tidy.js` tidyFace, from the look's seed): parts the editor does not offer (2.5's
  removed soot/dirt) become defaults, face marks and accessories are usually none, unusual eyes/mouths/hair mostly
  become everyday ones. Editor choices always win. `tests/look-tidy.test.js`.
- **Button names follow the device** (`js/client/buttons.js` btnText; views use `ctx.btn(text)`): instructions are
  written controller-first ("press A", "B = bump"); on a keyboard they read Space / E, on a phone the on-screen
  button's label, with a controller A / B. `tests/buttons.test.js`.
- **Wobble Tower**: a drop that sets off a topple no longer lands after the trim (the tower was drawn one block too
  tall, level with the next swinging block).

## Holidays (round 6, 2026-10-22)

`js/shared/seasons.js` is the one table of holidays (Halloween = October 1-31; Christmas and Valentine's are written in
as comments, not built). Everything seasonal checks it:
- **Holiday minigames** (`meta.season: 'halloween'`, tag `holiday`): Trick-or-Treat Street, Ghost Tag, Pumpkin
  Carve-Off, Apple Bobbing, Monster Mash, the round-8 ones in the table above, and Haunted Hole (golf). Only offered while the season is on. The host's **Holidays** option in the
  lobby is Auto (by the server's date, the default), a holiday by name (forces it on any day of the year), **Holiday
  games only** (round 8: `holiday: 'only'` — the date's holiday, else the first one, and every vote offers holiday
  games first; regular ones only fill a vote when there are too few), or Off. In the minigame picker they are their own
  "Holidays" group.
- **Reskins**: every game is created with `season`, and the browser has `ctx.season`. In season, every arena game gets
  the shared dusk dressing (`js/client/halloween.js`: dimmed lights, purple sky and mist, jack-o'-lanterns, bats and
  ghosts outside the play area), and 11 games reskin themselves (Balloon Stampede, Cannonball Catch, Jellybean Jar ->
  Candy Jar, Lantern Leap, Mole Mallet, Sheep Shuffle, Coinstorm, Snowball Showdown, Paint Panic, Memory Heist ->
  Haunted Heist, Trapdoor Treasury). The intro card says "Halloween edition". Out of season every game is unchanged
  (`tests/halloween-reskins.test.js`).
- **Costumes** with `season` (20 Halloween ones, 5 free) are in the shop and can be worn only while the season is on
  BY THE DATE (the host option does not unlock them); outside it the shop hides them and the server draws their
  wearer in their own clothes (`room.js` pub, `profiles.js` buy/equip, `avatars.js`).
- **Board**: seasonal Wheel of Whatever results and Fair Bulletins (`data/chance.json` `season`), and a board may name
  `seasonBackdrops` (the Fairground Loop has a Halloween-night repaint with the same paths).
- **Menus**: `body[data-season]` themes the colours; a few bats cross the title and lobby.

To add a holiday: a row in `SEASONS`, `season: '<id>'` on its content, `body[data-season=<id>]` styles, and (optional)
reskins reading `ctx.season`. `tests/seasons.test.js` checks every `season` names a real row.

## Online play and lag (round 4, 2026-10-21)

The owner reported that online play "lags pretty bad but only in some game modes" — the arena games, where you watch
and touch other players. Measured, not guessed (`tests/interp.test.js`, `tests/netcode.test.js`):

- **Other players were drawn wrong, not late.** `play.js` kept the last two updates and timed the slide between them
  from when each one ARRIVED; with an update every 50 ms each arrival restarted a "wait, then slide" timer, so everyone
  else stood frozen on ~90% of frames and was drawn 330-650 ms behind, then jumped. `js/client/interp.js` keeps a short
  history per player stamped with the server's tick and a clock that follows the line's real delay and measures its
  jitter; others are drawn one tick + the jitter behind (~95 ms on a clean line, ~145 ms with 0-60 ms of wifi jitter),
  never frozen, and carry on at their last speed for up to two ticks when an update is late.
- **A late phone was moved twice.** The server "coasted" a phone whose input was late on its last input, then applied
  the real inputs when they came as well — movement the phone never predicted, so its own character snapped forward.
  Every input is now applied exactly once, in order; a late phone waits and catches up 3 a tick.
- **Bandwidth is not the problem:** 5-10 KB/s per phone in every arena game.
- **Instant own actions:** a view's optional `input(inp)` hook runs the moment your phone sends a button press, so a
  punch or throw animates before the server answers.
- The round trip (± jitter) shows in the top corner during a match: green under 80 ms, amber under 160, red above.
- The droplet is in San Francisco; from the owner's home the round trip is ~25 ms.

**LAN / wifi play:** yes. The VM runs the stable server on the house network: phones on the same wifi open
`http://<LAN-IP>:8480/` (the lobby's QR code and invite link then use that address, so everyone stays on the LAN). It is
only as new as the last `tools/publish-tumblefair.sh`. Anyone with Node can also run their own:
`node prototypes/tumblefair/server/main.mjs --port 8480` from a checkout, and phones join at that machine's address.

## Ratings, public games and counts (round 7, 2026-10-22)

The owner: "a like/dislike system … players rate minigames after playing them … we can use that data later to weed out
the unfun ones or prioritise the good ones", "a public lobby system to help people find games", "basic analytics, replace
with GA later".

- **Rating a minigame.** The results card asks everyone who PLAYED it "Did you like this one?" 👍 / 👎, then offers reasons
  (👍 fun, funny, exciting, good teamwork, looks great, play it again, but buggy, but unfair — a fun game can still be buggy; 👎 confusing, awkward controls, too hard, too easy,
  too long, unfair, laggy, boring, buggy, unplayable — `RATE_REASONS` in `js/shared/protocol.js`) and "Tell us more", which opens the ! form
  as a suggestion already about that game (`fb.open({ kind, text, about })` in `js/client/feedback.js`). Skipped on the
  results card, it shows again, small, on the next vote screen. Message `rate {game, v: 1|-1, why}`; the room accepts it
  only from someone who played that game in this room, cleans the reasons, and answers `rated`. A change of mind
  replaces the earlier rating (same `voter` id).
- **What the rooms report** (`createRoom({ report })` -> hub -> `server/insights.mjs`): `rate`, `played` (game, players,
  difficulty, real seconds against its clock, ended early, drop-outs, all tied, co-op success), `vote` (every minigame
  offered with its votes, and the winner — a game nobody picks is as telling as a 👎), `match`, `final`. Never a name,
  token or address. Stored as `<data>/insights/YYYY-MM.jsonl`.
- **The report:** `node tools/insights-report.mjs [--env stable|dev] [--days 30] [--json]`, or on the droplet
  `--dir /var/lib/tumblefair`. One row per minigame: plays, 👍, 👎, a score (lower edge of a 90% Wilson interval, so 3/3
  does not beat 40/50), top reasons, how often it wins the vote when offered, average seconds against its clock, ended
  early, drop-outs; then the day-by-day page counts.
- **Find a game.** In the lobby the host picks "Who can join": Invite only (default) or Public. The title screen's
  "Find a game" lists every public room — lobbies with a free seat first, fullest first — and refreshes every 3 s; one
  tap joins (a game under way: you watch, then get a seat at the next minigame). Message `rooms` -> `rooms {list}`
  (`hub.publicList`, `room.listing()`: code, host name, players/seats, phase, mode — nothing else).
- **Counts, cookie-free.** `js/client/tally.js` `tally(name, props)` batches events (page_view with device kind,
  host_game, join_game by code/invite/public, find_game, make_public, start_match, minigame_done, rate, rate_more,
  open_editor, open_shop, buy_costume) to `POST /tally`. The server counts them per day in
  `<data>/insights/counts-YYYY-MM-DD.json`; a day's visitors are counted with a hash of (address, browser, a salt thrown
  away at midnight), so nobody can be followed across days and no address is written down. No cookies and nothing on
  the device for this, so no consent banner; the title says so in one line. **For Google Analytics later:** load gtag
  and set `window.tumblefairTally = (name, props) => gtag('event', name, props)` — every `tally()` call goes there too —
  and add a consent banner then (GA sets cookies). The file is not called analytics.js because ad-blocker lists block
  that name. Automated browsers are not counted unless the page has `?tally=1`.
- Tests: `tests/insights.test.js`, `tests/tumblefair.spec.js` (rate on a phone, Tell us more, Find a game, big QR).

## Bug reports and suggestions

The round **!** button (top right) opens a form: Suggestion (first, and picked) or Bug, a text box, and a
picture of the 3D view (on by default). It posts to `POST /feedback` (`server/feedback.mjs`: 1.5 MB, 12 an hour per
address) with debug details — screen, recent phases, room and players, the minigame's last state, network, screen size,
device and the page's last errors. Read them with `node tools/feedback-report.mjs --env stable` (markdown),
`--html <file>` (with pictures), `--mark 3,4 --state done --note "…"`. Stored in `~/.local/share/tumblefair/<env>/feedback/`.

## Round 8 (2026-10-22): the owner's live reports

Twelve reports from the live server, all fixed:
- **☰ Menu** next to the ! on every screen but the title (a player's report: "a reliable menu button to get back to the
  main menu, including this screen and the invite QR screen"): back to the game, invite (big QR), report, leave to the
  main menu (a second tap confirms mid-game). The invite ("You're invited!") screen has "Back to the main menu"; the big
  QR has a Close button. On a phone the corner QR button is gone from the lobby (the panel's Big QR does it).
- **Just watch** replaces the "This is the big screen" tick box: a popup says you won't play, then joins as a watcher
  (the old display join). In the lobby a watcher has **Play instead** and a non-host player **Just watch instead**
  (two taps); both leave and rejoin the same room the other way (`S.swapTo`).
- **Holiday games only** (Holidays option, above). **Bulletin pill** on the board is a button: tap it to read the
  bulletin again. **Feedback form**: Suggestion first.
- **Defuse Together**: the device holder could not tap ANYTHING. `#game-ui .game > * { pointer-events: auto }` carried
  an id, so it beat every game's own `pointer-events: none` — and the game's invisible full-screen confetti layer took
  every tap. The rule is `:where(#game-ui .game) > *` now (no weight), which fixes the same trap for every overlay.
- **Wobble Tower** "couldn't see any blocks, rejoin fixed it": three.js works out an InstancedMesh's bounding sphere
  ONCE, at its first cull. Blocks start at count 0, so the sphere was empty and pinned at the tower's base, and the whole
  tower vanished as soon as the camera rose past it (a rejoin built a sphere from blocks that were already there).
  `js/client/stage.js` stops culling InstancedMesh for every game (our scenes are small).
- **Rope Rumble** "I win and don't even press": a player who never pulled is ranked last now (teams too).
- **Laser Limbo** "short": three lives (a blink of safety after a zap); one zap used to end a 2-player game in 4 s.
- **Dragon's Weak Spot** "he kept blocking my attacks": a strike on a pad between dizzy windows chips 2 damage instead
  of clanging; a wrong scale knocks you back less; the window is 8 s.
- **Snowball Showdown** "very hard to aim": a throw turns toward the target nearest where you face (within ~29°, 11.5 m,
  leading a moving one).
- **Halloween costumes** got real models (avatar-3d/js/chibi2-hats.js, Chibi 2 and 2.5): Pumpkin Head is a carved
  jack-o'-lantern over the whole head, plus a witch's hat, a candy-corn hat, a toadstool cap, a bedsheet ghost and the
  monster's flat-top with neck bolts; the pumpkin and ghost have 2D portraits too.

## Fishing (2026-10-23)

Four fishing minigames that play differently: **Reel Rumble** (arena, aim + timed cast, hook on the bite, a reel
tension fight), **Pier Pressure** (screen, one button: read fish vs junk silhouettes, ignore nibbles, hook the bite,
dodge or untangle junk; solo vs CPU Skipper Pebble), **Net Gains** (arena, teams: a net between two holders, CPU
deckhand for a team of one, bank at your dock, Old Gilbert needs a wide net) and **Glimmer Ice** (arena: fish only
visible when they glimmer, holes freeze over, B chips ice). Shared pieces:
- `js/games/fish-species.js` — THE fish table (16 species incl. 3 junk), each with an original name, a Halloween name
  (`hw`), the waters it lives in (`lake` / `pier` / `lagoon` / `ice`), weight, points, fight, speed, size, colours, glow.
- `js/games/fish-kit.js` — pure rules: weighted species pick (with a "long cast finds fighters" bias), weights, cast
  landing + arc, the golf power swing (`charge`), the reel fight (`LINE` per difficulty, `startReel` / `stepReel` →
  snap / land / free, surges, tiring, junk that cannot snap), `botHolds`, `wander` / `steerTo` for fish shadows, `groupBy`.
- `js/games/fish-view.js` — browser-only 3D bits: a cartoon fish (or boot / kettle / weed) per species, bobber, a rod on
  the hand bone with a tip, a sagging line. `js/games/fish.css` (imports golf.css) — tension meter, catch card, medals.
- Halloween reskins (looks + names only) on Reel Rumble, Pier Pressure and Glimmer Ice; all three are in
  `tests/halloween-reskins.test.js`. Lobby difficulty changes bite windows, line strength, freeze speed, how shy fish are.
- Tests: `tests/{reel-rumble,pier-pressure,net-gains,glimmer-ice}.test.js` (full bot games 1-4 players, a good bot beats
  a sloppy one at every difficulty, determinism, small state); `tests/helpers.js` has a `pier-pressure` UI bot.
- Card art: Codex (`assets/art/card-{reel-rumble,pier-pressure,net-gains,glimmer-ice}.webp`).

## Round 9 (2026-10-23): live reports #13-#18 + Claude's play-test

- **The invite code survives a tab switch (#13):** a lobby keeps a phone that dropped for five minutes
  (`TIMES.GONE_LOBBY_MS`), and a room whose phones have all gone is kept five minutes too (`EMPTY_MS`). It used to drop
  a lobby player after 15 s and delete the room the moment it was empty, so switching apps on an iPhone killed the code.
  A match starts without anyone still away (`startMatch` removes them), so a sleeping phone never holds up the board.
- **Controllers work on every menu (#14):** `js/client/padnav.js`. The d-pad or left stick moves a gold highlight
  (`.pad-focus`) to the nearest button that way (buttons in the same column/row win over ones off to the side), A
  presses it, B closes the top sheet. Only the top layer can be reached (big QR, else the last `.modal`, else the
  page), it finds its button again after the lobby redraws, and it lets go of the pad whenever an arena minigame shows
  its controls (`controls.shown`).
- **Pick-lists in Change look (#15):** every ‹ › row (hair, eyes, accessory, body type…) has a drop-down between the
  arrows that jumps straight to any one (16 px text so an iPhone does not zoom).
- **Move cards (#16):** lobby option **Moving: Roll a die / Move cards** (`opts.moves`, board games only). Each player
  holds 4 cards (1-6); on your turn play one (you know what you get) or take a face-down **mystery card** from a random
  rival's hand (they draw a new one). Golden die adds a roll, sticky shoes cap the card at 3, and the timer plays your
  first card. `board.js` `playCard(pid, i)` (`i = -1` = mystery), message `card { i }`. Dice games are unchanged.
- **Golem Smash: rubblings and jumping (#17, #18):** see its row above. A bot that ignores the rubblings now wins
  about 5 s later on normal and gets bonked ~60 times a game instead of 2.
- **Claude's play-test:** the guest lobby's see-through "Waiting for the host" bar sat over the Teams button (the bar
  is solid now and only the host's Start button stays stuck to the bottom), and the board's top bar ran under the
  ☰ button (it stops 92 px from the edge now).

## Round 10 (2026-10-24)

Live reports #19-#29 (owner and a friend, phones at 402x684). These items were fixed in one batch:
- **Long Drive is less busy (#19):** a phone that plays keeps the wind and its last drive ("211 yards!", "Pond! —
  doesn't count") INSIDE its swing panel, so nothing floats over the fairway where the balls land. An upright phone
  shows three small yardage boards instead of five, pin labels are short ("211"), and someone else's fades to just the
  flag after 2.5 s. The floating wind badge is now only on a watching screen.
- **Secret Architect says what to do (#20):** a headline for who you are this round ("You are the ARCHITECT", "Copy
  Pip's secret picture") and a numbered "do this now" box for each role and phase. There is a caption on the Architect's
  picture ("Only you can see this… tap to drop your pin/cross"), a pin/cross key over the builder's grid, and the grid
  is greyed out while you wait. The how-text was rewritten. On short phones the Architect's picture is smaller, so the
  tools and the first hints fit without scrolling.
- **The results and final cards say what their numbers mean (#21):** the bot-played check
  (`tests/score-agree.test.js`: 73 games through a real room) found NO game whose top bar and results disagree. The
  report fits the cards instead: the minigame score was the small grey line and the bold gold number was the prize,
  and the final card showed bare 🎀/🎟 numbers. A player can win the fair on a bonus ribbon with the same tickets as
  you. Now (`js/client/scoretext.js`) the results card's minigame score reads first ("5 points"), a key line says
  "Score in this game · prize for the whole fair", the final rows read "1 ribbon · 18 tickets", and a line says how the
  fair is won. Stack Attack counts **points** now (a gold block is 2). It used to say "blocks", and its tower label
  said "5 high" over a tower three blocks tall.
- **Two Truths, One Goblin makes sense (#22):** the claims used to be a deck of silly stories, and which ones were
  "true" was picked at random, so there was nothing to go on. Now every claim is a real fact about the Teller
  (`cards.js` `factsAbout`). Some you can check on their chip ("My colour is Red.", "My name has 4 letters.", "I have 2
  points right now.") and some you have to remember ("Last round I caught the Goblin.", "This is my second turn as the
  Teller."). A Goblin is the same kind of fact with one thing changed, and each deal mixes one you can check with one
  you have to remember. The Teller's real choice is now the sneakier Goblin. There is about half as long again to read
  (guess 14-16 s, prep 10-12 s, reveal 5-6 s; `meta.seconds` 120), and a "do this now" line at the top.
- **Safecracker: Listen is a choice, not the way to play (#24):** it used to work up to len-1 times a safe from the
  first second, for 3 points each. Now it is once a safe, only after 2 guesses of your own, costs 6 points and 4 s.
  The button says when it unlocks. The bots and Nimble Nell never listened, so they are unchanged.
- **My games (#28, #29):** ☰ → **My games** (`js/client/mygames.js` + `css/mygames.css`) lists every minigame you have
  played: how many times, when, and your latest 👍/👎 with its reasons. You can filter it (all / liked / not for me /
  not rated) and sort it (recent / most played / A-Z), and the totals sit at the top. It is kept in your profile
  (`profiles.played / rated / history`, `p.games`, at most 300 ids), so a signed-in player's list follows the account.
  The room records it: `profiles?.played?.(m.token, game.id)` for each player when a minigame ends (`endGame`), and
  `profiles?.rated?.(m.token, game, v, why)` when a rating is accepted. Message `mygames {}` → `{ t: 'mygames',
  list: [{ id, n, last, v, why }] }`. A reason id that is no longer in `RATE_REASONS` is not shown. Tests:
  `tests/mygames.test.js`.

The owner's own asks and the rest of the reports (`js/sim/room.js`, `js/games/tags.js`, `tests/round10.test.js`):
- **Halloween mode (owner):** the old Holidays row (Auto / Halloween / Holiday games only / Off) is gone. During a
  holiday the lobby shows ONE box, "Halloween mode": ticked, the vote (or Custom's list) offers only Halloween
  minigames; unticked, Halloween games are mixed into normal play — but only while it is October. Out of season the
  box isn't shown and holiday games never come up. (`opts.holiday` still exists for tests and dev forcing a season.)
- **Custom mode (owner, #28):** no board and no vote. After each minigame the host gets the whole list (phase `pick`,
  filter chips by kind, games already played look faded) and taps the next one, or "Finish and see who won". Scores
  like the Marathon. At most `LIMITS.CUSTOM_MAX` (40) games. Others see "The host is picking…".
- **Golf mode (owner, #23):** a course of holes — the golf minigames (`kind` golf in tags.js: Putt Party, Chip-In,
  Long Drive, and Haunted Hole in October), every hole once before any repeat, never the same twice running. Holes:
  3 / 4 / 6 / 9.
- **First to X tickets (owner):** board mode's "Win by" row: Rounds, or First to 60 / 100 / 150 / 200. A player's
  total toward the goal is tickets in hand plus each ribbon at its price (10), so buying a ribbon never sets you back.
  Checked after each minigame; no bonus-ribbon ceremony (it would move the goal after the fact); final rows sorted by
  that total; never more than 30 rounds.
- **Vote: a top-rated slot (owner, mid-round):** lobby "Vote offers": *One top-rated pick* (default: one card is the
  best-rated unplayed game, drawn from the top four so it varies, ribboned "⭐ Top rated"), *Top rated only*, or
  *Anything*. "Favour" ranks the special slot by one 👍 reason instead (Funny / Competitive / Teamwork / Skill /
  Relaxing). Every card with 3+ ratings shows its 👍 share. Ratings are everyone's, last 90 days, recounted every
  10 minutes by `server/main.mjs` from the insights log (`summarizeRatings`, Wilson lower bound).
- **New 👍/👎 reasons (owner, mid-round):** of the first 211 live ratings, "Fun" was picked most and said nothing a 👍
  doesn't, and Too hard / Too long / Laggy / Boring / Unfair (👎) were never picked. 👍 now says what KIND of good:
  Made us laugh, Close match, Good teamwork, Rewards skill, Relaxing, Looks great, Play it again!, plus "But
  confusing" / "But buggy". 👎 says what went wrong: Didn't get it, Awkward controls, Too random, One-sided, Dragged
  on, Over too fast, Broken / buggy. Old ids in old ratings are simply ignored. (Knockabout keeps its own list.)
- **Minigame kinds + filter (#25):** `js/games/tags.js` gives every game one or two kinds (Memory, Quick reactions,
  Aim & timing, Racing, Brawling, Dodging, Grab & collect, Rhythm, Draw & dress up, Words & talking, Bluffing,
  Guessing, Logic, Boss fights, Golf, Fishing); a test fails if a game is missing. The host's minigame list has a
  "Show:" chip row plus "Tick only X" / "Tick all X too".
- **Kicking (#26):** the host's × now keeps that phone out of the room (its token is banned for the room's life). Any
  other seated player gets a × that starts a **vote-kick**: a bar on everyone else's screen, passes with more than half
  of the other players, runs out after 45 s.
- **Time to read the rules (#27):** the intro card waits up to 25 s (was 7) and starts as soon as everyone taps "I'm
  ready" ("Starts when everyone is ready (or in 24) · 1/2 ready").
- **My games** is also on the title screen.

## Round 11 (2026-10-24)

### Basketball

Owner: "Generate a few basketball themed minigames". Three games that play differently, all with one skill a new
player gets in five seconds — HOLD a button and let go while the meter is in the green band:
- **Hoop Frenzy** (`hoop-frenzy`, screen, 1-4, 45 s): a fairground hoops booth, one lane + hoop each, everyone at
  once. After every shot you step to the next mark (close / middle / far = 3 points / middle), so the green band moves.
  3 makes in a row = ON FIRE (double until you miss); halfway the hoops start to slide (the ball leads a moving hoop
  only partly, so let go as it slows at the end of its slide); the last 10 s are gold money balls (double again). The
  meter runs on the phone; it sends `shoot { p, ht }` (power + the hoop clock it saw) and the server flies the shot.
  Solo: medal scores 40 / 80 / 130.
- **Court Clash** (`court-clash`, arena, 1-4, 75 s): two-hoop basketball. Teams by seat like Net Gains (red + green
  shoot right, blue + pink left). With the ball: HOLD A + let go in the green (a meter floats by your head; outside
  the arc is 3), TAP A = pass, near the rim any press is a layup. B = jump (a jumping defender near a shooter can swat
  it) and steal (from behind nearly always works; from the front you may whiff and stumble). Just got the ball = 1 s
  nobody can steal it. A lone player against two gets a CPU teammate (Dunk / Swish) — so 3 players play 2v2, not the
  1v2 in the brief; solo is 1v1 against Hopper. A without the ball while your CPU teammate has it = "pass it here".
  The tip-off bounces toward a random side (the first version always gave red the first ball: a 13-7 edge over 24
  bot games).
- **Letter Shot** (`letter-shot`, screen, 1-4, 150 s — was 90 s until live report #49 "need more time", 2026-11-16): call-your-shot. The setter taps one of 7 marks on a little
  court map, then shoots; if it drops, EVERYONE ELSE shoots that mark at the same moment (no queue — this is what
  keeps the dead time short) and each miss earns the next letter of F-A-I-R; 4 letters = out, last one in wins.
  Setter misses = nothing, the next player sets. Timers: 7 s to pick, 8 s to shoot (then the clock throws a bad one
  for you). In the second half a missed copy costs TWO letters, so most games finish with one player left; at the bell
  the fewest letters wins. Solo: you against Rimsby (CPU). Scores are letters (`scoring: 'survival'`, fewer = better).
- **`js/games/hoops-kit.js`** (pure, sim + view): a real ball flight — gravity, a rim you can bounce off, a backboard
  you can bank off (both faces: a ball over the top lands behind it), the floor, walls; `flyShot` returns the path
  every 0.05 s, which the server sends so every phone draws exactly the flight that was judged (no `Math.sin`
  differences between browsers). The meter is forgiving on purpose: `q = (p - idealPower(d)) / tolFor(d, tol)` and
  the release speed is the ideal one nudged by q, so |q| <= ~0.8 drops from any distance and the green band is what
  the rules judge. A fairground hoop is roomy (r 0.3 m), the rim is soft (e 0.2) and a ball dropping onto it is drawn
  in a little. `hoops-view.js` (hoop / ball / flame meshes, the HOLD panel) and `hoops.css` are the browser side.
- Lobby difficulty: meter speed, band width, how far the Frenzy hoops slide, how good the CPUs are. Halloween:
  pumpkin balls, purple court / booth, a slime-green net, Letter Shot spells B-O-O-! (looks only; all three are in
  `tests/halloween-reskins.test.js`).
- Tests: `tests/{hoop-frenzy,court-clash,letter-shot}.test.js` (whole bot games for 1-4 players, a good shooter beats a
  sloppy one at every difficulty, determinism, small state); UI bots for Hoop Frenzy and Letter Shot in `tests/helpers.js`.
- Also fixed: the vote's "Favour: Funny" slot could pick a game nobody had called funny (it drew from the top four
  even when only one had that reason); it now draws only from games that have it (`room.js` `topRated`).
- Card art: Codex (`assets/art/card-{hoop-frenzy,court-clash,letter-shot}.webp`).

### Silly games

Owner: "Generate … 10 other minigames based on feedback." The live ratings say players love SHORT, physical, FUNNY
games with one timing or aim skill (Pin the Tail 9👍/0, Apple Bobbing 9/1, Pumpkin Carve-Off 7/1, Costume Catwalk,
Snowball Showdown, Size Up) and dislike long talk/co-op puzzles (Defuse Together 0/3, Two Truths 1/2). Five of the ten,
each one verb, 40-70 s, 2-3 lines of how-text, built for a 402x684 phone:
- **Balloon Darts** (`balloon-darts`, screen, 1-4, ~51 s): one tall cork board, balloons drifting up it, everyone
  throwing at the SAME balloons. Drag to aim (the crosshair sits above your finger on touch), let go to throw; a dart
  takes 0.25 s to land, so lead the balloon. Red 1 / blue 2 / green 3 / gold 5; the same colour again chains x2, x3,
  x4; the black BOOM balloon costs 5 and breaks the chain. Balloon paths are fixed functions of the clock (in init),
  the phone sends `throw { x, y, t }` and the server lands it at t + 0.25 where the balloons were then (Apple Bobbing's
  timing rule), first dart to land wins the balloon. Difficulty: rise speed, spawn rate, boom share, hit radius.
  Solo medals 25 / 50 / 80.
- **Photo Booth** (`photo-booth`, screen + 3D, 1-4, 37-46 s): everyone's Chibi character stands in a curtained booth.
  A pose card flashes ("Arms up!", "Royal bow!" = crouch + wave, "Party time!" = arms up + silly…) and you switch on
  its buttons (Arms up / Crouch / Wave / Silly face, tap = on/off) before the FLASH (2.2 / 1.6 / 1.25 s). Exactly the
  card = 3 points (2 if you got there in the second half), anything else 0 — and each character plays the pose its
  player actually held (every one of the 16 masks has a Chibi 2 emote clip in `POSES`), so wrong answers are the funny
  part. Ten photos, then the strip flips through them all with a ✓/✗ film strip per player. `set { m, t }`; the
  server judges LAG_S after the flash with the last change stamped at or before it. Solo medals 12 / 21 / 27.
- **Duck Derby** (`duck-derby`, screen, 1-4, ~35-52 s): rubber ducks down a 100 m stream, a lane each. LEFT / RIGHT
  alternately in a steady beat (strokes 0.26-0.5 s apart are full power; mashing under 0.16 s is 10%; the same side
  twice is a half stroke that steers). Rapids push you sideways toward rocks (a bonk stops you 0.6 s and bounces you
  to the middle). Both buttons within 0.1 s = SPLASH: the nearest duck just ahead paddles at half power for 1 s (4 s
  cooldown). A stroke carries the phone's own time, so the rhythm is measured as tapped. A bar across the top shows
  everyone's duck. First across wins (scores are metres). Solo: race Puddles, a CPU duck (steadier on hard).
- **Water Balloon Ambush** (`water-balloon-ambush`, arena, 1-4, 60 s): a fenced farmyard with eight mirrored hay
  bales. Walk into one of four buckets for balloons (carry 3; a bucket refills one every 2.4 s), HOLD A to wind up (a
  ring shows where it lands, 2.5-10 m), let go to throw. It bursts on landing or on the first bale in its way
  (`baleHit`), soaking anyone in the splash: a point to the thrower, half speed (F.SLOW) for 1.6 s, 1.4 s before you
  can be soaked again. Every burst leaves a puddle; stand in one to scoop a balloon. B = dodge. Difficulty = the aim
  help's cone. Solo: soak the scarecrows. Ties go to whoever was soaked less.
- **Sketchy Copy** (`sketchy-copy`, screen, 1-4, ~60-72 s): a doodle shows for 4 / 3 / 2.2 s, then you draw it from
  memory (10-12 s, one pencil, Clear, Done). No voting: `likeness()` fits both outlines into a 200 box (size and place
  don't matter), lays them on a 48x48 grid with a one-cell allowance and takes F1 of "your ink near the doodle" and
  "the doodle near your ink", with a penalty for ink far beyond the doodle's length; 30% raw is the zero (a wrong
  shape lands about there), so a careful copy reads ~80%, a sloppy one ~40%, a scribble 0. Up to 10 points a doodle,
  three doodles getting harder (24 in `shapes.js`, levels 1-3). The gallery shows each original beside everyone's
  copies. Strokes travel like Draw the Disaster's (hex points in chunks).
- Halloween (looks only, same rules; all five are in `tests/halloween-reskins.test.js`): night board + pumpkin-faced
  balloons, a purple booth with bats, a moonlit stream and ducks in witch hats, slime balloons + pumpkin buckets and
  scarecrows, and Sketchy Copy swaps to 12 spooky doodles (`SHAPES_HW`, same levels in the same order, so the same
  rng picks).
- Tests: `tests/{balloon-darts,photo-booth,duck-derby,water-balloon-ambush,sketchy-copy}.test.js` (whole bot games
  for 1-4 players, a good player beats a sloppy one at every difficulty, determinism, small state); UI bots for the
  four screen games in `tests/helpers.js`. Card art: Codex (`assets/art/card-<id>.webp`).

### Fair games

The other five of the owner's ten ("Generate … 10 other minigames based on feedback"), built from the same ratings:
one clear verb, short, physical or memory, close funny results. Five classic fair stalls, 45-70 s, 3 lines of how-text,
phone portrait first:
- **Bumper Boats** (`bumper-boats`, arena, 1-4, 64 s): round tub boats on a round pond (drifty water: `move.accel`
  2.4), the stick paddles and A squirts a water cannon the way you point — it shoves any boat in the jet away (a short
  stun so the push carries), nudges you back, and marks you as the last one to touch it. Points come from sending
  OTHER boats into trouble within 4 s of touching them: the whirlpool in the middle pulls boats in (down the drain =
  +3 to the pusher, -1 to the boat, which pops up at the rim 1.6 s later); three fountains glide round the rim,
  bubble, then spout and fling anyone on them (+2 to the pusher); rubber ducks are +1. Bumps also give the credit (the
  boat that was driving harder). Solo: three CPU duck boats (one with two players). Difficulty: whirlpool pull and
  fountain pace.
- **Downhill Derby** (`downhill-derby`, arena, 1-4, 64 s): soapbox carts down a 284 m hill (`move.mode: 'car'`; down
  the hill is up the screen). Hold A to TUCK (F.BOOST, x1.42) — but a tucked cart turning faster than 0.55 rad/s builds
  wobble and tips over at 1 (1.3 s on its side). Hay bales are `arena.blocks` (sent in init, so the phone predicts its
  own crash; a crash is a sudden loss of speed next to one); puddles are F.SLOW; a ramp at speed is 0.6-1 s of air
  over the puddle behind it and a landing boost. First down wins; once someone finishes the rest have 12 s; scores are
  metres down the hill (finish order first). The camera follows your own cart on an upright phone and the pack on a
  TV; a strip on the right shows everyone's place. Solo: race Pip Pedalwell and Granny Gearbox (faster on hard).
  `driver()` in the sim is the CPU and the tests' bot.
- **Carousel Recall** (`carousel-recall`, screen, 1-4, 84 s): a merry-go-round lights its animals in order, each with
  its own note, then everyone taps them back at once on a big 3x2 (or 4x2) grid of animal buttons. The SAME tune every
  round with one more animal on the end (start 2 / 3 / 3). A slip = out for that round only; 1 point a right tap, +2 for
  the whole tune, +1 to the first to finish. Rounds stop when the next one would not fit the clock. Easy 5 animals and
  a slower show, hard 8 and quicker. Solo medals 20 / 36 / 52.
- **Pie Toss** (`pie-toss`, screen, 1-4, 54 s): painted face cut-outs slide along three rails of a pie booth (back
  small and quick, front big and slow) or pop up from behind the counter; tap the booth to throw a pie there. It lands
  0.42-0.56 s later, so you lead the face. Plain 1, the gold face 3 (quicker), Granny's cut-out -3 (never below 0).
  Everyone throws at the same faces, so a splat can be stolen. One pie per 0.5-0.65 s. Timing like Apple Bobbing: the
  whole show is a fixed function of the clock (in init), the phone sends `throw { x, y, t }` and the server lands the
  pie at t + flight against where the faces were then. Solo medals 12 / 22 / 32.
- **Ring Toss** (`ring-toss`, screen, 1-4, 66 s): a table of 18 bottles in three rows slides side to side. Two taps
  (Long Drive's meters): the AIM needle sweeps, then the POWER bar runs while a marker slides up your dashed aim line;
  the ring flies 0.8 s while the table keeps moving, so lead it. Ringer = front 1 / middle 2 / back 3 / the gold bottle
  8; a near miss clinks off the rim and about one rim hit in ten bounces onto the next neck (a lucky ringer). Wind from
  ring 5, the same for everyone, shown as an arrow. Eight rings each; it ends when everyone has thrown. Rings stack on
  the necks in seat colours. Solo medals 8 / 16 / 24.
- **`js/games/toss-kit.js`** (pure, sim + view): `pingPong` / `sweep` meters, `arcY`, `phoneTime` (checks the time a
  phone says it threw at — not ahead, not too old, not before its last throw + a gap), `placeOrder` and the browser's
  `createPhoneClock` (counts from when it saw play start, catches up on the server's half-second clock).
- Halloween (looks only; all five are in `tests/halloween-reskins.test.js`): a night pond with a green-glowing swirl
  and orange/purple tubes, pumpkins down the hill, a spooky carousel (bat, black cat, pumpkin, Frankie, ghost, owl,
  spider, mummy), spooky pie faces (Granny keeps her glasses and gets an orange bow; the witch has the hat), potion
  bottles and a pumpkin for the gold one.
- Tests: `tests/{bumper-boats,downhill-derby,carousel-recall,pie-toss,ring-toss}.test.js` (whole bot games for 1-4
  players, a good player beats a sloppy one at every difficulty, determinism, small state, the rules one by one); UI
  bots for the three screen games in `tests/helpers.js`. Card art: Codex (`assets/art/card-<id>.webp`).

## Golf mode: Mini golf (2026-10-24)

Owner: "change golf mode so you pick mini golf or fairway. For mini golf create a 18 course mini game where some of the
levels are shaped like the outlines of numbers or letters, and other are distinct … the shape and path of the course
is more important than graphics or props." `js/games/mini-golf/` is that course; Fairway is `js/games/fairway-golf/`.

- **How the room plays it:** Golf mode → Course: Mini golf → Holes 3 / 6 / 9 / 18. ONE hole per room round: the room
  calls `create({ …, hole, holes, course, card })` (`hole` = 0-based place in the round, `course` = a number fixed for
  the whole round, `card` = strokes so far). `meta.mode: 'golf'` keeps it out of votes, Custom lists and the picker;
  no `season` and no Halloween dressing (`view.halloween = false`, and the room hands Golf mode `season: null`).
- **Which holes:** `pickHoles(holes, course)` (holes.js). 18 = holes 1-18 in order; 9 = the front or back nine
  (`course` odd/even); fewer = an even spread round the course from a start `course` picks (3 = e.g. holes 1, 8 and 13; 6 =
  every third hole), always mixing letter/number holes with designs, played in course order.
- **The eighteen** (odd course numbers are designs, even ones glyphs): 1 The Funnel (2), 2 Letter L (3), 3 Bumper Maze
  (3), 4 Number 2 (4), 5 The Windmill (3), 6 Letter U (3), 7 Switchbacks (4), 8 Letter S (4), 9 The Spiral (4),
  10 Number 7 (3), 11 Hump Jump (3), 12 Letter Z (3), 13 Island Green (3), 14 Number 3 (4), 15 Split Decision (3),
  16 The Big O (4, a ring with one side shut and the cup in a pocket), 17 Spinner Gauntlet (4), 18 Figure Eight (4,
  each ring has one side shut so the way round really is an 8). Par 61.
- **Holes are drawn as pieces, not walls** (`shape.js`): thick strokes along a glyph's centre-line, rectangles,
  circles, polygons, minus cut-outs. They are added into one signed distance field, its edge is traced with marching
  squares on a 5 cm grid and simplified to straight wall pieces (2.5 cm tolerance). The loops close by construction,
  so no gaps, every corner meets, and a counter (the hole in an O or 8) is its own inner loop. Hand-offsetting each
  stroke into two walls breaks wherever strokes cross (the 8's waist, the 3's middle). Gotcha: inside the course the
  field's VALUE is not the distance to the edge where two pieces overlap (a seam reads as "almost at the edge"); the
  tests measure depth against the traced walls instead.
- **A hole has up to ~130 wall pieces**, so `golf-kit.js` got an opt-in `course.near(x, z)` lookup (a 1 m grid,
  `shape.js nearGrid`) that stepBalls and clearLine use when it is there; every other golf game is unchanged.
- **Plays like Putt Party** (`golf-putt.js` with one hole): stick to aim, hold A, let go; everyone at once; par + 3 =
  picked up. Balls tee side by side ACROSS the way the hole starts (`teeYaw`), not across the line to the cup (which on
  a letter points at a wall). Time per hole: `holeSeconds(par, difficulty)` = 50 + 11 x par, +8 easy / -8 hard (72-97
  s; `meta.seconds` 100). Spinners turn 0.75x / 1x / 1.35x by difficulty; cup size and aim help are Putt Party's levels.
- **View:** the felt is the hole's own outline on a sandy plaza (Island Green sits in a pond); the camera always shows
  the whole hole, phones included (golf-view's portrait close-up is switched off by handing it a no-op camera); the
  pill reads "Hole 2/3 · name · Par"; the scorecard holds the whole round, nine holes a row, with totals, shown between
  holes (from the second hole, until the putting starts) and when the hole ends.
- **Tests:** `tests/mini-golf.test.js` — a look-ahead bot that knows the way round (a grid walk to the cup along the
  course) holes every hole within par + 2 at easy, normal and hard; 2,880 random putts of four balls at once (full
  power included) never leave the felt; tees; hole picking for every round length; init/state size; 1-4 player
  holes; standing still never beats trying; determinism; whole 3- and 18-hole rounds (1-4 players) and a 9-hole round
  at easy and hard through a real room with phone bots that read only the room's messages. `MG=1` prints the bot's
  strokes per hole.

## Golf mode: Fairway (2026-10-24)

Owner: "Fairway mode plays like Long Drive except had larger levels and you try to get a hole in 1 … more detailed
levels with more time allowed for each level … just make it somewhat realistic." `js/games/fairway-golf/` is that
course (`course.js` the holes + geometry, `sim.js` the rules, `view.js` + `style.css` the screen). No Halloween: no
`season`, and the room hands Golf mode `season: null`.

- **How the room plays it:** Golf mode → Course: Fairway → Holes 3 / 6 / 9 / 18; one hole per room round, same
  contract as Mini golf (`create({ …, hole, holes, course, card })`, `meta.mode: 'golf'`, kind `ui`). `pickHoles(course,
  holes)`: 18 = 1-18 in order, 9 = the front or back nine, 6 = two par 3s, two par 4s, two par 5s, 3 = one of each,
  always in course order. The course seed also mirrors a hole (30%), picks one of its three pin spots and the wind.
- **The eighteen** (par 70; yards to the pin at pin 1): 1 Opening Drive (4, 385 — fairway bunker left, greenside pair),
  2 Willow Pond (3, 155 — pond front-right), 3 Long Meadow (5, 526 — creek across the second landing zone, gentle dogleg
  right), 4 Hawk's Bend (4, 401 — dogleg left, a clump of trees on the corner stops anyone cutting it), 5 Short Shot
  (3, 135 — three bunkers round the green), 6 Ridge Run (4, 360 — the fairway pinches to 13 yd in the middle),
  7 Lakeside (5, 541 — a lake down the whole left side, a pond by the green), 8 The Island (3, 145 — an island green),
  9 Home Stretch (4, 420 — creek in front of the green), 10 Birch Corner (4, 397 — dogleg right, trees on the corner),
  11 Sandy Hollow (3, 185 — a long waste bunker short of the green), 12 Twin Ponds (4, 345 — two ponds squeeze the
  drive), 13 Big Sky (5, 560 — wide, windy, five bunkers), 14 Narrow Gate (4, 330 — tight woods both sides),
  15 Clifftop (3, 200 — long iron, windy, bunkers left), 16 S-Bend (5, 517 — double dogleg with a creek), 17 Lighthouse
  (3, 165 — water all down the right), 18 Grand Finish (4, 440 — pond left of the green).
- **Geometry** (`course.js`, yards, x across, y down the hole): a smoothed centre line; fairway spans measured along it
  (round ends), rough within `rw` (40), woods to `ow` (rw + 22) with trees every ~8 yd, out of bounds past that;
  ellipse greens (+2.5 yd fringe), bunkers and ponds, creeks as fat polylines, a tee box. `lieAt()` has one priority
  order — green > fringe > sand > water > tee > fairway > rough > woods > oob — and the browser draws flat ground
  layers in exactly that order (no depth writes, `renderOrder`), so what you see is what the lie is, at any zoom.
  init() sends the very layout object the server measures on.
- **The swing** is Long Drive's: the POWER bar swings up and back (tap to lock; a ⛳ tick marks the power for the
  distance), then the ACCURACY needle sweeps (tap in the green sweet spot = pure; early hooks, late slices; a miss also
  costs up to 22% carry). Aim with ◀ ▶ (hold to repeat, 0.25° a step; Shift+arrow 1°) or drag the view. Clubs: Driver
  255 (tee only), 3 Wood 230, 4 Iron 200, 6 Iron 178, 7 Iron 165, 8 Iron 150, 9 Iron 138, Pitching Wedge 122, Sand Wedge
  92, Putter (green and fringe only). The best club is picked for you (shortest that gets there; putter on the green,
  and on the fringe within 14 yd); ◀ ▶ on the club, the club button, B or ↑ ↓ change it. Lies: rough 85% carry, trees
  70%, sand 55% (the sand wedge 85%) and the needle hurts more there.
- **The ball** (`shotFrom`, pure — the server, the bots and the tests all call it): carry × power × lie, a curve of
  `club.curve × carry` at a full miss, wind 1.3 yd per mph per 200 yd of carry (tail, head and cross), an arc with the
  club's apex; a tree canopy it passes under the top of stops it; it lands and rolls with each surface's friction
  (green speed by difficulty, greens tilt, a slow ball near the cup is drawn in, a fast one lips out). Water = +1 and a
  drop on dry ground behind where it went in; out of bounds = +1 and play again from the same spot; landing in the cup
  on the fly is in. The browser replays the server's numbers: the flight from `flightPos(F, k)`, the roll from its
  0.1 s points. Par + 3 = picked up (scores par + 3); a hole you do not finish counts par + 3.
- **Putting:** the putter swings the same bar — one tap putts (no needle). The panel says the distance in feet and the
  slope ("downhill, breaks left"), chevrons on the green point downhill, the dotted line shows a flat roll's length.
- **Difficulty** (`LEVELS`): meter speeds, the needle's sweet spot (10% / 6% / 3.5%), the strongest wind (5 / 11 / 17
  mph, × a windy hole's own factor), green speed and tilt, cup size and how slow a ball must be to drop. Easy's
  suggested aim and power tick already allow for the wind.
- **Time:** 100 s for a par 3, 125 s par 4, 150 s par 5 (`HOLE_SECONDS`; `meta.seconds` 150). Everyone plays at once;
  a hole ends when every ball is in or picked up (2.5 s later, 6 s after a hole in one so everyone sees it) or on the
  clock.
- **View:** phones see the whole hole for ~3 s, then sit behind their ball looking where they aim (an arc of dots and a
  landing ring at the bar's live power), chase the ball in flight, look over the green to putt, and once in watch
  whoever is still playing. A TV (or anyone watching) frames everyone still playing and the cup — the whole hole runs
  left to right on a wide screen — with a wind badge and a list of where each player is. Other players' balls are
  see-through ghosts; characters (Chibi 2 at 0.55 scale, with a club) stand side-on at their balls and swing. Wind
  arrow turned to the camera. Scorecard (holes as rows, so 18 fit a phone without scrolling) on the Card button / C,
  and shown when you hole out. Hole in one: full-screen banner, confetti, a gold flash and a shake, for everyone.
- **Tests:** `tests/fairway-golf.test.js` — every hole in every mirror/pin: yardage by par, features lie where they are
  drawn, no tree on a fairway/green/bunker, out of bounds past the woods; hole picking; club rules; pure vs hook vs
  slice, lie costs; wind and `solveShot`; water drop, out of bounds, the trees on Hawk's Bend's corner; green break,
  lip-out, a sunk putt; **a hole in one is possible on all six par 3s** (and the game scores it); a tidy bot finishes
  all 18 under par + 3 at easy, normal and hard; tidy beats sloppy over 18; determinism; the hole clock; small state
  (< 220 bytes, only changes when something happens); 3-hole rounds for 1-4 players and 18-hole rounds for 1 and 4
  through a real room (UI bot `fairway-golf` in `tests/helpers.js` plans with `planShot`). Card picture: a render of
  Willow Pond (no Codex art yet).

## Host on a TV (2026-10-24)

Owner: "Allow spectate button to host local or host public. It should be a lobby that stays open, the first user to join
is granted sub admin access to change gamemodes etc while the room control stays the spectator host. It should open the
QR menu by default and assume the spectator has no controls, ignored from any ready checks… Add optional spectator
controls to change player view, and in some gamemodes an 'all' option." + "The first guest assuming control maybe
should be a checkbox."
- **Spectate** on the title offers *Host on this screen* (invite only / public) with a box "The first player to join runs
  the game" (ticked by default, remembered), or *watch a friend's game* by code.
- A TV-made room (`create {display, public, guestHost}`) has an **owner** (`room.owner`, the TV: no seat, never in ready,
  votes or standings, can't be kicked, keeps the room open, gets it back after a wifi blip). The **host** is the
  earliest-joined seated player (the next one when they leave), or nobody when the box is unticked (then the TV runs it).
  Owner and host may both change options, start, end and kick (`isAdmin` in `js/sim/room.js`).
- The TV's lobby (`showTvLobby` in `js/client/main.js`) is a giant QR code + code + who's in + who's setting up;
  *Game settings* opens the normal lobby for a TV with a controller.
- **Watching an arena game:** a *Watch: All · <players>* bar (`js/client/play.js`; `[` / `]` or PageUp/PageDown, or a
  controller) follows one player or gives the game's own view. A game opts out with `meta.spectate: false`; screen
  games don't show it. Tests: `tests/tv-host.test.js`.

## Round 12 (2026-10-24)

### Screen fixes and reports

From the owner's phone screenshots (portrait, about 402x780) and live reports #30-#32:
- **Odd One Out, every odd picture can be seen:** a 5x5 grid of bees all looked the same, because the Font Awesome bee
  is drawn from the front. A mirrored bee is the same bee, and its outline style is nearly as solid as the filled one.
  `js/shared/svg-raster.js` is a small pure-JS SVG path rasterizer. `tests/odd-one-out-looks.test.js` uses it to draw the
  normal and the odd picture of every generated grid (3 difficulties x 30 seeds), the way the view does at the size a
  402 px phone draws that grid. It fails any odd picture that differs by less than a quarter of its ink.
  `TOO_ALIKE` / `alike()` in `sim.js` is the list it found (mirror: + bee, apple; outline: bee, kite, anchor, spider;
  turned 180: lemon, spider; turned 25: lemon). The look-alike pairs that read as the same picture (smile/frown,
  heart/cracked heart, star/half-stroke star, full/half battery) are now sunglasses face, half star, half heart and empty
  battery (`tools/build-fa-icons.mjs`).
- **The ping badge no longer covers the score bar:** it is a green / amber / red dot on the corner of the ☰ button. The
  numbers ("Connection: 33 ms ±38 round trip") are inside the ☰ menu (`js/client/main.js` `netText`, `.netq` / `.menu-net`).
- **Name tags never sit on each other (every arena game):** `js/client/declutter.js` (pure, `tests/declutter.test.js`)
  runs from `stage.js` every frame. The tag nearest the bottom of the screen keeps its place, a tag that would cover
  another is lifted just above it (the lift eases in, so two players walking past each other do not flicker), and every
  tag is kept on screen sideways. `stage.tag(obj, { declutter: false })` opts a tag out. Long names are cut with an
  ellipsis (`.tag > span`, 8.5em). Your own tag was already the only one that says YOU, so there was nothing to merge.
- **Kitchen Catastrophe:** the orders are one block under the score bar: "Served 0/8", then the waiting orders as small
  pills ("Then Corn Dog 27s"), then the front order's card. The camera frames the stall below that block
  (`stage.setSafe`), so no card sits over a counter. Counter tags are just the ingredient, and yours are white with a ★.
  "Spoiled! It needed Ice", "served!" and "Too slow!" are a line above your job. They used to float up from the tray,
  BEHIND the order cards.
- **Report #30, see the whole course in Haunted Hole:** on an upright phone (which follows your own ball), the camera
  pulls back to the whole hole once your ball is in or picked up, between holes, and at the end (and stays that way under
  the results card). `golf-view.js` `view.overview()`. It applies to Putt Party too. In Haunted Hole a soft moonlight
  comes up at the same moments (a light that is always there, only its strength changes).
- **Report #31, Long Drive's Halloween edition is a night course:** a starry night sky band with a moon across the top of
  the screen, purple-dark grounds and trees, smiling tombstones down both edges, jack-o'-lantern yardage boards (orange
  tags), jack-o'-lanterns by the tees, pumpkin balls with a band and trail in the player's colour, bats and ghosts. Looks
  only: `tests/long-drive.test.js` plays the same seed and swings with and without the season and gets the same result.
- **Report #32, more Pin the Tail:** 14 pictures (donkey, pony, goat, pig, cow, sheep, cat, dog, bunny, and also a
  unicorn's HORN, a clown's and a snowman's NOSE, the CANDLE on a cake, a pumpkin's STEM). Each round is in its own
  scene (paddock, beach, circus ring, moonlit garden, snowy field) with its own things lying about, and the starred
  picture is a new one every round. The rounds, tricks, timings and points are exactly as before; a picture's `tail` is
  just "the spot" and `part` names what goes there (the words on screen follow it).
- **Results card:** the fair's own top bar (round + points) is drawn on the results card, and the finished minigame's
  score bar, clock and pills were still drawn under it, so there were two rows of chips on top of each other (Cannonball
  Catch, Laser Limbo and others). The game's screen bits are hidden while the results card is up, but its background and
  3D view stay (`css/tumblefair.css`).
- **Phone sweep (402x780, 3 phones, every minigame, 4 s and 9 s into play, an automatic check for tags covering tags
  and the ☰ / ! corner covering game text):** the corner was the common fault. Many screen games put their title and
  clock in a centred `.xx-top` row that ran under ☰ / ! (Pattern Impostor, Circuit Scramble, Going Going Gone, Draw the
  Disaster, Number Climb, Pin the Tail…). Some games had their own gap and some did not. One rule in
  `css/tumblefair.css` now keeps every screen game's `-top` row clear of the corner on a phone, and the row wraps rather
  than running under it. After the fixes, the only overlaps left were short-lived: a tag still easing up, or a game's
  own big banner ("SPLAT!", "New clue!", "It's after YOU") drawn over the arena on purpose. Games that other round-12
  work was changing at the same time (Laser Limbo, Golem Smash, Bat Swarm, Fizzpop Pass and others) were checked but not
  edited here.

### Polish and rework

Owner (2026-10-24): "For games that are highly upvoted, polish them without changing the games. If the games are
repetitive add more variations. For games that were downvoted, consider changing them or removing them." Decisions
from the live ratings. **Nothing was retired**: every downvoted game could be cut down to one clear verb, so no
`retired` flag was added. Pin the Tail and Long Drive's look were left to the screen-fix batch above, and Putt Party
was not polished because its view is the shared `golf-view.js`, which that batch was changing.

**Downvoted games: changed** (rules changed on purpose; each game's own tests were updated):
- **Defuse Together — CHANGED (0👍/3👎, "Didn't get it", "Awkward controls").** It was four different puzzles with
  four different controls and reading rules (wires decided by "the first TRUE numbered rule", picture columns, a
  switch table + SET, near-twin words with button labels). Now every module is the same lookup and the same tap: the
  device shows a CLUE (a glowing light, a picture, a number or a word) over 4 coloured wires, and one line somewhere in
  the torn-up book says "clue → cut the RED wire". Five wires, light first, the near-twin words last; light colours are
  never wire colours (purple / orange / pink / teal / brown / silver); every book line names a wire that is really
  there, so nothing can be ruled out without the book. A yellow "do this now" line per role ("You hold the device! Say
  the light's COLOUR out loud…" / "Ask Rex: 'What colour is the light?' If it is on your page, shout the wire!"), the
  swap card names the reader who had the right line, and the whole device fits a 402x780 phone. Fuse 70 s, -7 s a wrong
  wire (solo -5). Tests rewritten (`tests/defuse-together.test.js`).
- **Storm Shelter — CHANGED (1/1, "Didn't get it", "Awkward controls").** Every 5 s beat asked for TWO things: vote
  one of the event's 2-3 trade-off choices AND play a card. The vote is gone: the event is now just the incoming hit,
  shown before you choose ("Coming at the end of this beat: −1 Heat −3 Food"), and the one thing to do is play a card.
  Each meter shows where it is heading ("6 →4", the part about to go striped red, a pulsing row when it would hit 0-1),
  including the card you have picked. The wind for 1-2 players went from 2 to 1.67 (without the choices' +1 a talking
  team survived only half the time; now ~80-87% for the test bot, random play ~20%).
- **Portal Routing — CHANGED (2/2, "Didn't get it", "too easy").** (1) A glowing trail shows where the marble will go
  with the gates as they are now (`trace` in sim.js, the same rules as `runBall`, tested to agree for every setting),
  ending in a green ✓ at the flag or a red ✗ at a pit, so every flip shows its effect at once. (2) It is a race now:
  ten stages, the marble 3.4 → 6.1 cells a second, a 1 s "ready" pause, and the goal 4 / 6 / 8 stages (easy / normal
  / hard). A team that sorts each stage in 2 s clears ~9-10, one that takes 7 s misses the normal goal.
- **Tile Flip Race — CHANGED (2/1, "Awkward controls").** A pick had to be a tile touching your land and was wiped
  every flip, so you re-aimed a fresh tap every 2 s and one tile too far just buzzed. Now a pick is a TARGET: tap any
  open tile and each flip your land grows one tile toward it (`stepToward`, round rocks, never onto a home corner)
  until you own it. The target pulses (🎯), the next grab wears an arrow, and it stays until you get there or tap
  another. Bounces and steals are unchanged.
- **Pillow Fight, CHANGED (2/1, "buggy"):** in bot games most falls were people walking or hopping off on their
  own. Nobody got credit, the −1 floored at 0, and whole games ended 0-0-0. Now only a bop sends you over: walking,
  hopping or being crowded to the edge makes you teeter ("Whoa!"), and a fall no longer costs a point (the last
  bopper within 3 s still gets +1). Bot games end around 7-12 each.
- **Mole Mallet, CHANGED (0/1):** the mallet only landed 0.55 m ahead, so you had to stop on a hole facing it.
  `aimAt()` (sim and view) turns the swing to the nearest brown or gold mole within 1.9 m. Your ring sits gold on its
  hole, or red on a bomb straight ahead. The aim help never turns you onto a bomb. Gold bonks say "+3 GOLD!".
- **Laser Limbo, CHANGED (2/1, "controls"):** there were two buttons, one tapped and one held, and you had to pick
  one while a beam was a metre away. Now there is one DODGE button. `incoming()` (sim and view) finds the beam that
  reaches you first, and DODGE hops a low one or crouches under a high one (0.7 s, longer while held). A cue over your
  head says ▲ hop or ▼ duck and flashes NOW!. B still ducks for keyboards and controllers.
- **Fizzpop Pass, CHANGED (1/1, "confusing"):** the hidden rules are now on screen. A 🚫 "not back" tag sits over
  whoever just gave you the pie, a 4-step fizz meter is in the status pill, and +1 floats over everyone who scores
  from a splat. The hold before you can pass went from 0.45 to 0.25 s, bumps reach 1.25 m and PASS reaches 2.2 m. The
  status pill also used to cover the third chip and the clock when 3-4 players wrapped the score bar to two rows on a
  phone; it now sits under the bar.
- **Golem Smash, CHANGED (1/1):** the round-9 rubblings had become a stun-lock. A team that dodged every slam was
  still knocked dizzy about 60-110 times a game on normal. Now a rubbling crumbles after one bonk, so it is about 15-25
  hits a game counting slams and pebbles. The rubblings and the jump stay, as the owner asked for them in round 9. A
  banner says "It's after YOU" when the golem picks you.
- **Two Truths, One Goblin / Secret Architect / Safecracker: checked, LEFT AS THEY ARE.** All three were reworked in
  round 10 and most of their ratings are older than that. Each was played at 402x780: the step-by-step prompts, the
  fact claims and the Listen nerf all show, and there are no console errors.

**Top-rated games: polished.** The rules, scoring, how-text and controls did not change. New layouts and themes are
picked from the seed without moving the game's own random rolls, and every new layout is played to the end by bots
for 1-4 players in that game's tests. The edge flash, shake and banner card come from one new shared helper,
`js/client/juice.js` (its overlays never block taps).
- **Bumper Bash:** five rinks from the seed (`RINKS`: The Big Top, Twin Poles, Four Bumpers, Bandstand, Diamond
  Posts), sent in `init().arena.posts` so a phone predicts its own bumps; pickups keep clear of the posts. A hit
  flashes and shakes, the bashed car flashes white, the call-out names the zone ("SIDE SWIPE!"), and the winner gets
  a 👑 at the bell.
- **Snowball Showdown:** four rinks (Open Ice, Snow Forts, The Igloo, Ice Pillars). A snowball that hits a fort bursts
  on it, and respawn spots and snowmen keep out of the forts. There is a flash when you are hit, "Splash! N lives
  left" / "You knocked out X!" banners, and a shake on every fall.
- **Wobblewheel Rally:** three more tracks (Diamond Dash, Tee Time, Clover Cross), so 28 variants (were 16). There are
  flashes for a boost pad, a spin-out, a hit and the finish.
- **Bat Swarm:** three new formations, each with its own warning banner: comb (stand between the columns), gate (a
  wall with one gap) and frame (the middle is safe). There are flashes for a lollipop (+3) and a bat bump.
- **Ghost Tag:** three kinds of patch from the seed (Pumpkin Patch, Old Graveyard, Pumpkin Field), still mirrored.
  The role pill read "(DASH / BOO = BOO!)" and now says "GHOST: tag them! Your button = BOO!". There are flashes for a
  tag or a catch.
- **Fling Ring:** four more decks in `levels.js` (Spinning Teacup, Windmill Raft, Barrel Dock, Checker Pier), 7 in
  all. There are splash rings where someone lands in the water, a shake, a flash when you fall, and "You flung X!".
- **Ring-a-Ding Rumble:** five halls, looks only (The Big Top, Harbour Ring, Barn Brawl, Moonlight Match, Title
  Fight), named at the start. A red flash when you are hit or knocked down, gold when you land a big swing or a
  knockdown.
- **Rope Rumble:** five grounds, looks only (Village Green, Sandy Beach, Snowy Field, Foam Pit Fair, Autumn Orchard),
  named before the first pull. A "PERFECT ×N!" streak call-out, and a flash plus a shake when a pull is won or lost.
- **Memory Heist:** outside Halloween the vault is one of three themes picked from the seed: The Royal Vault (the
  old twelve), The Pirate's Hold or The Toy Chest. That adds 24 new treasure pictures, and each theme dresses the
  vault differently. There is a new question, "What was just to the LEFT/RIGHT of the robot?". The clock ticks over
  the last 3 s of study, the door slams shut as the questions start, and points pop, with streaks and a "Master
  thief" line. At the reveal, a small map lights the cell that was asked about. The header no longer sits under ☰.
- **Size Up:** 87 more things (153 → 240), with the icons rebuilt by `tools/build-size-up-icons.mjs`; the question
  kinds and the 2.5x rule are the same. The cards slide in, and at the reveal a bar on a log scale under each value
  makes "about 40x" readable at a glance. +points / QUICK! / ✗ pops, a streak line, and "Top sizer".
- **Apple Bobbing:** from the 7th apple on, some apples ZIG (even pace, sharp turns) or DART (linger at the edges,
  rush through the middle). `appleX` stays one fixed function of time on the phone and the server. Three night
  settings are picked from the apples: the porch, a barn with string lights, and a moonlit garden with leaves on the
  water. There are "N in a row!" call-outs, a tub shake on a splash, gold sparkles on a golden apple, and an end line.
- **Costume Catwalk:** 55 more pieces, added at the end of `PIECES` so no index sent to the phones moves (the Halloween
  hats, dragon helm, gowns, cloaks, boots, lute, spell book, wands…), and 16 more themes (34 → 50). The curtain
  follows the theme's colours, the paper doll bounces as you dress, a camera flashes at each pose, and the winner
  gets a gold "Best dressed!" frame.
- **Pumpkin Carve-Off:** 30 more secret prompts (50 → 80). The pumpkin wobbles with every cut, the lanterns light one
  after another, and the best one gets a gold "Best lantern!" banner.
- Not done: the new Memory Heist themes have no Halloween versions (Halloween keeps its one spooky set, as its test
  requires), and Pillow Fight's wobble % tags can still overlap when players stand close.

### New games (batch 1)

The owner (2026-10-24): "Add a side scrolling dirtbike minigame … a wizard battle game … a jenga type minigame … a game
where you work together to defend a castle by clicking to shoot arrows at an arc … create a darts game." Five games,
built to what the ratings say players like (short, physical, one verb you get in five seconds, close results):
- **Dirt Dash** (`dirt-dash`, screen, 1-4, 62 s): a side-on dirt-bike race on one seeded track (kickers, big jumps,
  whoops, hills; 500 m). Hold GAS (right button) to go — speeding up lifts the front wheel and too far loops you over,
  so tap LEAN (left button) to keep it down (a held wheelie scores). In the air GAS spins you back and LEAN forward;
  land level with the ground or crash for 1.2 s. Score = 1 point per 10 m + flips (10, front 12) + big air / perfect
  landings + a finish bonus 12/7/4/2. Everyone rides their own lane, the others are see-through ghosts in yours, a
  strip on top shows the race; a watching screen stacks one lane each. Netcode is different from the other screen
  games: one pure `stepBike` runs in fixed 50 ms ticks on the server AND the rider's phone; the phone sends its
  buttons per tick (`in { k, g, l }`), the server only simulates a bike up to the newest tick it has heard (a quiet
  phone is carried on after 24 ticks), and the phone rolls back to the server's exact bike (`priv`) if they ever
  differ — so a press lands on exactly the tick it was made. Keys → / ← (Space / Shift), a controller's A / B or the
  triggers.
- **Wizard Duel** (`wizard-duel`, arena, 1-4, 75 s): a round floating platform with no railing. Six spells, each with
  its own cool-down: Zip Spark, Big Ember (bursts), Frost Puff (slowing cone), Bubble Ward (spells bounce back), Hop
  Step (a short jump — mind the edge), Homing Wisp. A casts, B picks the next; a bar under the score bar shows the six
  and their cool-downs, and an orb circling each wizard is the colour of the spell in hand. Hits fill the ZAP meter
  and the fuller it is the further you fly; off the edge, or a full meter, costs a heart (credited to the last hitter).
  Three hearts; +1 a heart taken, +2 the last one, +3 still standing. **Teams:** the room now passes `teams` to every
  game's `create` (`js/sim/room.js`, one key); Wizard Duel then puts seats 0+2 against 1+3 (the room's red + green vs
  blue + pink) with no hitting your own side. Solo: straw practice wizards.
- **Tower Pull** (`tower-pull`, screen, 1-4, 82 s): a 13-layer wooden block tower, turns of at most 8 s. Tap a block
  (a tap snaps to the nearest block that may be pulled), then tap PULL while the marker is in the green — a clean pull
  barely shakes the shared WOBBLE meter, a clumsy one adds a lot; the block goes on top. The physics-lite risk table:
  middle of a full layer 8, edge 13, leaving a lone middle 20, leaving a lone edge 34, +0.5 per layer above, +2.5 per
  lone-middle layer and +6 per lone-edge layer in the tower; the green zone narrows with risk; the meter settles a bit
  each turn. Past 100 it crashes: the puller -4 (never below 0), everyone else +2, and a new tower goes up. +1 a clean
  pull, +2 for a risky block. From 50 s, SUDDEN WOBBLE (x1.5). Out of time = a fumbled pull. Arrow keys + Space work.
- **Castle Archers** (`castle-archers`, screen, co-op, 1-4, 80 s): everyone on one castle wall, seen from the side.
  Drag BACK anywhere and let go (a bow string): the direction is the angle, the length the power, a dotted arc shows
  the start of the flight with the wind (a flag on the tower). One pure `stepArrow` flies arrows on the server and
  the phones. Three waves of goblins — Grunt, Runner, Shield (the first hit knocks the shield off), Kite (flies high),
  Bruiser (4 hits) — and the team wins if the gate (100) holds. More archers = more goblins. Points for each goblin
  you finish (1-4).
- **Fair Darts** (`fair-darts`, screen, 1-4, 54 s): your own dartboard; the aim ring wanders on its own and
  "breathes" — it swings wide, then drifts in near the gold bullseye for a moment. Tap THROW at the calm moment.
  Rings 10 / 5 / 3 / 2 / 1, nine darts in three sets, the last three count DOUBLE. Like Ring Toss, the paths are a fixed
  function of the clock in init and the phone sends only WHEN it threw. A watching screen shows every board.
- Halloween (looks only; all five are in `tests/halloween-reskins.test.js`): Night Ride (moon, purple dirt, pumpkins
  by the markers, headlamps), a purple platform with orange runes where the Ember is a pumpkin and the Wisp a ghost,
  Bone Tower (bone-white and orange blocks, cobwebs), Pumpkin Patrol (night sky, pumpkin helmets, bat-wing gliders,
  jack-o'-lanterns on the battlements), Spooky Darts (orange and purple board, a bat for the aim, a jack-o'-lantern
  bullseye).
- Tests: `tests/{dirt-dash,wizard-duel,tower-pull,castle-archers,fair-darts}.test.js` (whole bot games for 1-4
  players, a good player beats a sloppy one at every difficulty, determinism, small state, the rules one by one;
  Dirt Dash also replays a phone's presses and must match the server to the centimetre). UI bots for the four screen
  games in `tests/helpers.js`. Card art: Codex (`assets/art/card-<id>.webp`).

### New games (batch 2)

The owner (2026-10-24): "Create a pizza chef game. Create a game something like [a frontier trail game] with challenges
to try overcome. Create a hide and seek game. Create a jousting game based on accuracy and timing. Create a floor is lava
minigame where you have to platform jump over and dodge lava." Five more, built to the same ratings (short, one clear
verb, close and funny results, a big "do this now" line, phone portrait 402x780 first):
- **Pizza Pronto** (`pizza-chef`, screen, 1-4, 78 s): a ticket asks for a sauce, cheese (or NO cheese) and topping lines
  with amounts and places ("3 peppers · LEFT half", "4 pepperoni · anywhere"); everyone gets the same 14 tickets in the
  same order. Tap a sauce and the cheese, pick a topping and tap the pizza (drag sprinkles one every few centimetres;
  Undo / Redo), then INTO THE OVEN, and PULL IT OUT while the bake bar is in the golden band. Each pizza: match 0-10
  (sauce 2, cheese 2, per line exact count 2 / one off 1 + right place 1, minus 1 per topping nobody ordered, scaled),
  bake 0-4 (golden 4, pale/dark 2, raw/burnt 0; left in it burns by itself), speed 0-2 against a par of 5 s + 2.2 s a
  line. The ticket's pills turn green as you match them, the tray buttons count what you dropped, and the half the
  selected topping belongs on is lit. At the bell a gallery shows each cook's best pizza and their funniest one with its
  name (Charcoal Surprise, Doughy Disaster, Topping Avalanche, Mystery Pie, Naked Pizza, Lonely Crust). The phone sends
  the whole pizza with WHEN it went in, then WHEN it came out (`phoneTime`); the server judges. Difficulty: bake time
  4.4 / 3.7 / 3.1 s, topping amounts and lines. Solo medals 25 / 45 / 65.
- **Wagon Trail** (`wagon-trail`, screen, 1-4, ~70 s): the party rides one wagon to Fairhaven Valley through five
  challenges everyone plays at the same moment, each 7-10 s with a 2.6 s "Next:" card before it and a 2 s outcome
  card after. River (always first): pick Shallow ford 1 / Rope ferry 2 / Deep swim 3, then GO while the bobbing marker
  is in the CALM patch (deeper = smaller patch; a miss costs a food barrel). Hunt: tap the critters hopping across the
  meadow (+1, the gold one +3; shared targets, first tap wins). Wheel: tap the glowing bolt, then the next (six; a wrong
  one jams you 0.6 s); first fixed 3, second 2, the rest 1, nobody = the wagon takes a knock. Storm: a 4 s vote (RIDGE
  quick but stormy / VALLEY costs 2 food), then HOLD ON: tap the moment lightning flashes (+1, the quickest +1 more; a
  ridge the party mostly fails tears the canvas). Trading post (always last): a price needle swings over 4-2-1-3-5;
  tap Spare wheel (+1 heart) or Food sack (+4 food) on a low price (1 = 3 points, 2 = 2, 3 = 1; it costs the party
  that much food). Food and the wagon's three hearts are shared; points are yours; arriving pays everyone a bonus for
  the food left. Never a long vote: the only vote is the 4 s route. Difficulty: marker and needle speed, calm-patch
  size, hit radius, starting food.
- **Hide & Peek** (`hide-and-seek`, arena, 1-4, 54-84 s): a fairground after dark with 12-14 hiding places from the seed
  (barrels, crates, curtained stalls, hay stacks — solid, sent as `arena.posts` / `blocks`). Rounds: 3 for 3-4 players
  (the seeker is whoever has sought least, then has the fewest points), 2 for two; solo = hide from Lamplighter Lou,
  then find three Peekers (CPU stand-ins in the state, drawn with `createActor`). Hide 6 s (the seeker's phone goes
  dark: "Eyes shut!"), seek 17 s. A at a spot climbs in (one hider a spot; A again climbs out), B peeks out for 1.2 s:
  +1 if the lantern does not catch you at it. The seeker's lantern (a fan on the ground; 4.2 / 5 / 5.8 m by difficulty)
  spots anyone in the open in 0.35 s (a peeker in 0.2 s); touching finds them too; A at a spot looks inside (empty = 1 s
  lost). Found = +2 to the seeker, hidden at the bell = +3. A hidden hider is not drawn on any screen (your own spot
  wears a "🙈 You" tag); a peeker is drawn standing in the spot, head out, with a "!" over it.
- **Tilt & Lance** (`jousting`, screen, 1-4, 37-73 s): two knights at a time on hobby horses, three passes a bout.
  Bracket: 2 players three bouts swapping sides; 3 = A v B then the winner v C; 4 = two semi-finals and a final; solo =
  Sir Wobbleton then Dame Clatter (CPU knights, skill by difficulty). The rider's panel: the other knight's target
  shield with your WOBBLING aim dot, a strip where both knights close in on NOW, and one HOLD button. Holding steadies
  the dot (amplitude 1.25 → 0.2-0.32 of the shield over 0.9 s, then it tires and grows again after 1.9 s); letting go
  strikes. q = sqrt(aim x timing) (aim full inside a quarter of the shield, timing full within 0.08 s of the crossing,
  nothing past 0.5 s or off the shield): crack 3 / solid 2 / glance 1 / miss 0; a crack while the other only glances
  or misses UNHORSES them (+3, the bout ends). Bout win +3. Riders not in the bout tap the knight they cheer for before
  the first charge: right = +2. The phone sends only WHEN it pressed and WHEN it let go (`lance { h, t }`); the server
  works the dot out with the same `wobble()` from phases drawn in init, so an aim cannot be made up. Solo medals 8 / 14
  / 20.
- **Floor Is Lava** (`floor-is-lava`, arena, 1-4, up to 70 s): a toy-room floor with 9-12 things to stand on from the
  seed (cushions, footstools, toy boxes, flat rocks — never touching, each within a long jump of another). The floor
  glows for 1.8 s (WARNING), then it is lava for 4-8 s, then cools for 2-3 s; five waves, each longer, then it stays. On
  the floor when it is hot = hot-foot, you are out. A hops (0.42 s); A still held 0.12 s into the hop makes it a LONG
  jump (0.72 s, `F.BOOST` x1.6, so about 6 m). B shoves whoever is in front (a short stun: they can slide off their
  cushion). Whatever you stand on while it is hot wears out (cushion 3.2 s, stool 2.4, box 4.2, rock 6.5; faster with
  two on it; slowly on its own once the lava stays), darkens, shivers and sinks; while it is cool a fresh one rises if
  the floor is getting bare. Last one standing wins; scores are seconds survived (`scoring: 'survival'`). Solo medals
  30 / 45 / 60 s. A pill under the score bar counts down ("LAVA in 2", "Cools in 4").
- Halloween (looks only; all five are in `tests/halloween-reskins.test.js`): Fright Pizza (pumpkin and ghost sauces,
  cobweb cheese, pumpkin coins, toadstools, spooky olives, slime peppers, candy corn), Moonlit Trail (night prairie,
  pumpkin critters), Hide & Peek in the dusk dressing with pumpkin barrels, purple stalls and a green lantern glow,
  Moonlit Joust (moon, purple stands, pumpkin shields), and green slime instead of lava with pumpkins for cushions and
  toadstools for stools.
- Tests: `tests/{pizza-chef,wagon-trail,hide-and-seek,jousting,floor-is-lava}.test.js` (whole bot games for 1-4
  players, a good player beats a sloppy one at every difficulty, determinism, small state, the rules one by one; each
  sim exports its own sensible bot: `perfectPizza`, `trailBot`, `hideBot`, `bestLance`, `lavaBot`). UI bots for the
  three screen games in `tests/helpers.js`. Kinds in `tags.js`: Pizza Pronto reaction + create, Wagon Trail reaction +
  aim, Hide & Peek dodge + guess, Tilt & Lance aim, Floor Is Lava dodge. Card art: Codex (`assets/art/card-<id>.webp`).
- Checked in a browser on two 402x780 phones (plain and Halloween): no console errors. Not tried by real players yet;
  likely knobs after a play-test: Hide & Peek's seek time and beam size, Floor Is Lava's wave lengths, Pizza Pronto's
  par times.

### New games (batch 3)

The owner (2026-10-24): "Create a flood minigame where you have to race to high ground and thwart each other. Create a
crane machine minigame. Create a path tracing minigame. ... Create a cups and ball moving game. ... Create a monster
rampage minigame. Create a zombie survival game." Six more, to the same ratings (short, physical, one verb you get in
five seconds, close results, a big "do this now" line, phone portrait 402x780 first):
- **Flood Rush** (`flood-rush`, arena, 1-4, 74 s): a hilly fairground from the seed (5 flat-topped hills, striped
  stalls on the three biggest with a crate beside each, loose crates, up to 3 plank bridges between hilltops). The
  water rises in 6 stages (2.5 s warning, 2.2 s rise, then a hold of 6.5 / 5.6 / 4.8 s by difficulty); the last level
  is above every hilltop, so only crates and stall roofs stay dry. A jumps about 1 m (crate, then roof; a box too tall
  for your feet is a wall). B at the end of a plank knocks the bridge down, anywhere else it shoves whoever is in front.
  Water over your feet slows you; over your knees you are swept off in a rubber-duck ring. 1 point a second dry, +10
  for the last one dry, +3 per metre above the water at the bell. Solo medals 45 / 60 / 72. A pill says "Water rising
  in 3!". The crates and stalls are solid: `init().arena.blocks`, and the view rewrites `ctx.arena.blocks` from the
  state so a phone predicts against the boxes too tall for its own feet.
- **Monster Rampage** (`monster-rampage`, arena, 1-4, 64 s): everyone is a horned, tailed monster in a toy town of about
  24 buildings on a street grid (houses, shops, towers, a Clock Tower and a Windmill). A punches the building in reach
  (with a little aim help); B stomps (a hop: 1 hit to every building nearby, houses 2, and nearby monsters go dizzy and
  are pushed back; 2.2 s cool-down). 1 point a hit, plus house 2 / shop 4 / tower 6 / landmark 12 when it goes flat.
  Flat buildings burst into toy blocks and are rebuilt after 9 s if the lot is empty. Toy tanks fire slow foam shells and
  helicopters drop a bonk inside a shrinking red ring: dizzy and -2 (never below 0); punch or stomp a tank to flip it
  (+3). Difficulty: building hit points x0.8 / 1 / 1.2, tanks 1 / 2 / 3, helicopters 1 / 1 / 2. Solo medals 90 / 160
  / 230. Not built: grab-and-throw between monsters (the stomp's dizzy push does that job more simply).
- **Claw Machine** (`crane-claw`, screen, 1-4, ~45 s): everyone has their own prize machine with the same heap of
  14 plush prizes from the seed, seen from above through the glass. Drag ANYWHERE to move the claw (like a trackpad,
  so your finger never covers it), tap DROP. The claw hangs on a cable and SWINGS when it stops (a damped spring in the
  pure `stepClaw`, run on the phone), so let it settle over the middle of a prize. Grip chance = how centred you were
  x the prize's grip (`gripChance`; the dice for every grab are rolled up front from the seed). A weak grip often
  slips on the way up and drops the prize somewhere else, and every grab nudges the prizes round it (it is a slippery
  heap; balls roll furthest). Ball 1, duck 2, heart 2, bear 3 (big but heavy), star 4 (small), one golden egg 8 (small
  and slippery, far from the chute). 5 grabs each (4 on hard); difficulty also sets the grip, the claw's speed and
  how much it swings. A grab plays out on the server's clock: down 0.7 s, close, up, over to the chute, let go. The
  others' machines are small windows under yours; a watching screen shows them all. Solo medals 7 / 12 / 18.
- **Steady Hand** (`path-trace`, screen, 1-4, ~65 s): three glowing paths up a tall board, each narrower, longer and
  wigglier (more wiggle stretches and pinches; hard also narrows them). Everyone races the SAME path at once on their
  own phone; the others' dots are see-through ghosts with their initial. Drag anywhere: the dot moves with your
  finger (trackpad again), capped at a top speed. Touch the edge = BZZT: sent back a few steps and frozen for about
  half a second. Each round: first to the top 5 points, then 3 / 2 / 1, +2 for a clean run, +1 for every 3 s left;
  anyone still going at the bell gets up to 3 for how far they got. Netcode is the Dirt Dash way: one pure `advance`
  moves a dot one 50 ms tick on the server AND the phone, the phone sends each tick's finger movement (`tr` { k, d }),
  the server plays them in tick order, and the phone rolls back to the server's dot (`priv`) if they ever disagree.
  A dot only looks for the path near where it already is, so it cannot cut across to a neighbouring bend. Solo medals
  15 / 22 / 28.
- **Shell Shuffle** (`cups-and-ball`, screen, 1-4, ~65 s): a round showman with a curly moustache lifts one cup to show
  the red ball, then shuffles; everyone watches the same shuffle on their own phone and taps a cup at once. 7 rounds of
  3, 3, 4, 4, 5, 5, 5 cups, 4 to 12 moves, quicker each round. Fake-outs from round 2 (a swap that goes half way and
  back, a nudge, an empty cup lifted a crack) and double swaps from 4 cups. Right = 3, +1 for a tap in the first 1.2 s,
  +1 / +2 for a 2nd / 3rd right in a row; your first tap is your answer. Nobody sees anyone's pick until the reveal
  (chips show only "✓ picked"); then every face pops up over the cup it chose. Guess window 5 / 4.2 / 3.6 s (ends early
  once everyone has picked); difficulty also sets swap speed, fake-outs and double swaps. Solo medals 20 / 30 / 38. Keys
  1-5, or arrows + Space.
- **Night of the Shamblers** (`zombie-survival`, arena, co-op, 1-4, 74 s, sunrise at 66 s): after closing time goofy
  green Shamblers in paper party hats waddle in from the fence (a steady stream that speeds up, bursts at 20 / 40 / 56
  s, a Big Shambler in a bow tie now and then). A swings a foam bat (turns you to the nearest one in front, knocks it
  back; two bonks flop a walker, four a Big one). B plants a fence (3 carried, one back every 15 s; they stop and chew
  through it). A Shambler that reaches you starts a hug and slows you; half a second of hug and you are DOWN. A friend
  standing by you for 2 s picks you up (+3 to them) and shoos nearby Shamblers back. Everyone down at once = the night
  is lost; lasting to sunrise wins it. Solo: three hugs to spare, and you get up by yourself after 2.5 / 3.5 / 4.5 s.
  Personal score: 1 a bonk, +1 a flop (+2 a Big one), +3 a revive. Difficulty: pace 1.05 / 1.3 / 1.45 m/s (+35% by the
  end), how often and how many. Not gory: round faces, droopy eyes, smiles, no teeth.
- Halloween (looks only; all six are in `tests/halloween-reskins.test.js`): Flood Rush gets murky glowing swamp water
  with foam and bubbles, purple hills and pumpkins on the crates; Monster Rampage a moonlit haunted town with pumpkin
  houses and little ghost helicopters; Spooky Claw a purple and orange machine full of candy, bats, ghosts, pumpkins,
  witch hats and a golden pumpkin; Steady Hand a night board with a slime-green path and a ghost over the flag; Shell
  Shuffle smiling skull cups, an eyeball ball and a showman in a witch's hat; the Shamblers pumpkin heads, witch hats
  and candy-corn fences.
- Tests: `tests/{flood-rush,monster-rampage,crane-claw,path-trace,cups-and-ball,zombie-survival}.test.js` (whole bot
  games for 1-4 players, a good player beats a sloppy one at every difficulty, determinism, small state, the rules one
  by one; bots exported from the sims: `floodBot`, `rampageBot`, `shamblerBot`, `bestTarget` + `stepClaw`, `traceStep` +
  `advance`, `ballAfter`). UI bots for the three screen games in `tests/helpers.js`. Kinds in `tags.js`: Flood Rush race
  + dodge, Claw Machine aim, Steady Hand aim + reaction, Shell Shuffle memory + guess, Monster Rampage brawl + collect,
  Night of the Shamblers brawl + dodge. Card art: Codex (`assets/inbox/new12c` -> `assets/art/card-<id>.webp`).
- Checked in a browser on two 402x780 phones (plain and Halloween), with no console errors. Real players have not
  tried them yet. Likely knobs after a play-test: Steady Hand's path widths, the claw's swing, and the Shamblers' size
  and the camera framing on a phone.

### Halloween games

The owner (2026-10-24): "Create 10 more halloween minigames based on the highest rated ones." The live ratings at the
time: Pin the Tail 9/0, Apple Bobbing 9/1, Pumpkin Carve-Off 7/1, Bumper Bash 6/0, Long Drive 5/0, Memory Heist 5/0,
Wobblewheel Rally, Size Up, Bat Swarm, Costume Catwalk and Snowball Showdown 4/0. Each new game keeps what is liked
about one of them (its verb, its timing or memory skill) and gives it a new Halloween rule. They are not reskins: those
already exist. All ten have `season: 'halloween'` and the `holiday` tag, so they only come up in October or in a
Halloween lobby. Every one can be played alone (medals or CPU riders) and the difficulty changes a real rule.
- **Patchwork Pal** (`patchwork-pal`, screen, 1-4, 76 s; from Pin the Tail): a stitched monster's face is shown with
  all its parts on (googly eyes, button nose, grin, hat, neck bolt, heart patch, bow). Then the parts pop off and come
  back one at a time ("Pin the HAT!"). Tap once where each one goes. You see only your own pieces. Up to 5 points a part
  for closeness, +1 within 3 units. A gallery puts "The real pal" next to every player's monster. Three monsters. Tricky:
  4 parts, and from the second monster the bare face is hung a little higher, lower, bigger or smaller than it was shown.
- **Cauldron Bobbing** (`cauldron-bobbing`, screen, 1-4, 50 s; from Apple Bobbing): gummy candy eyeballs drift side to
  side AND bob up and down under the bubbles. Bite when one is under your face and at the top. If it is too deep or off
  to the side you get a splash and a pause. Gold eyeballs are 3, three good bites in a row +1, and the crowned toad costs
  a point. The phone sends WHEN it bit and the server judges, as in Apple Bobbing.
- **Shifty Portraits** (`shifty-portraits`, screen, 1-4, 74 s; from Memory Heist): a hall of friendly monster portraits.
  Lights out, a ghost floats by, and some change: a new face, a hat swap, a repainted frame, one turned round, or two
  swapped. The game says how many changed. Tap them: right +3 (+1 for the first to find it), wrong -1. The reveal shows
  a small "was" picture. The hall keeps its changes into the next round. Five rounds. Easy is a 3x2 wall; Tricky is 4x2
  with up to 3 changes.
- **Pumpkin Fling** (`pumpkin-fling`, screen, 1-4; from Long Drive): three flings from a catapult. Tap to stop POWER,
  then tap to LET GO as the arm swings (about halfway up goes furthest). Bats blow a wind. The twist is the graveyard
  wall at 120 m: over it the pumpkin is lost and scores nothing, so the best throw is the longest one that stays in. The
  scarecrow's bucket is +20. Your best fling counts. The phone sends what it locked and the server works out the flight.
- **Monster Line-Up** (`monster-line-up`, screen, 1-4; from Size Up): seven quick questions about 2-4 cartoon monsters:
  MOST EYES? FEWEST LEGS? MOST SPOTS? MOST HORNS? BIGGEST? The answer can always be counted in the picture
  (`js/games/monster-svg.js` draws them; a test counts the drawn shapes against the state). Right 5, +up to 5 for speed.
  Your first tap is final. Tricky: up to 4 monsters, close counts, less time.
- **Monster Makeover** (`monster-makeover`, screen, 1-4, 72 s; from Costume Catwalk): everyone dresses the same monster
  client, which brings a request card: two or three wishes ("3 EYES", "PINK fur", "NO horns") and a style (CUTE / SPOOKY
  / FANCY). Fill six slots from your own tray; the wishes tick green as you meet them. The mirror reveal shows each look,
  and the client gives a star per wish met plus up to 2 for its style. With 3+ players everyone votes (not for their
  own). Score = stars + votes, +1 for the client's favourite. Every wish can be met from every tray.
- **Broomstick Bumpers** (`broomstick-bumpers`, arena, 1-4, 66 s; from Bumper Bash): bumper brooms in a graveyard ring
  with tombstones (or a crypt) from the seed. Ram for 3 / 2 / 1 (behind / side / nose), A = a short boost (+1 on a hit).
  Graves glow green, then open one at a time: bash someone into an open grave for +3, but fly in yourself and you lose 1.
  Pumpkins +2. Alone: three scarecrow riders and medals.
- **Witch's Sweep** (`witchs-sweep`, arena, 1-4, 62 s; from Bat Swarm): a cauldron in the middle of a round courtyard
  spits candy corn (1) and lollipops (3) while the witch's giant broom sweeps round like a clock hand. A = JUMP it; caught
  on the ground and you are swept along and drop sweets. It speeds up, sometimes swings back the other way (with a
  warning), and a second broom joins later. The broom follows a fixed plan from the seed and the clock, so every phone
  draws the same broom.
- **Slime Slingers** (`slime-slingers`, arena, 1-4, 64 s; from Snowball Showdown): nobody is knocked out, because the
  slime is sticky. A throws a glob (1 point a hit). One glob slows you, two slow you more, and the third sticks you for
  2 s (+2 to the thrower). The slowing goes through body flags (SLOW, then SLOW + CARRY), so the phone's own prediction
  agrees. Wash at the pump in the middle (no throwing while you wash). Missed globs leave puddles that slow anyone for
  6 s. B = dodge. Alone: jelly ghosts and medals.
- **Coffin Cart Rally** (`coffin-cart-rally`, arena, 1-4, 75 s; from Wobblewheel Rally): coffin carts on 4 crypt
  layouts (x mirror x direction). No item boxes. Cracks in the floor glow purple, then a friendly bony hand pops up and
  HOLDS any cart on the ground for a second (A = hop over it). Candle gates flicker on their own beat, and rolling
  through one while it is lit gives a burst of speed. B = lid slam: BOO the carts right beside you (a cool-down). Easy has
  4 cracks on a slow beat, Tricky 6 on a quick one. Lesson: the first version gave the boost to the FIRST cart through,
  and the leader took every gate, so the race was decided on lap 1. A gate on a beat gives close finishes (often 0.1 s
  apart in the bot races).
- Tests: `tests/<id>.test.js` for all ten (only offered in season; whole bot games for 1-4 players at every difficulty;
  a good player beats a sloppy one at each difficulty; same seed = same game; small state; the rules one by one; a room
  match with Halloween forced on). UI bots for the six screen games are in `tests/helpers.js`. Kinds are in `tags.js`.
  Card art: Codex (`assets/art/card-<id>.webp`).
- Checked in a browser on two phones at 402x780 (three phones for the voting games): no console errors. Nobody has
  played these for real yet. Knobs likely to need a tweak: Slime Slingers' wash time, Witch's Sweep's broom speed, and
  Coffin Cart Rally's lap count (5-8 short laps).

### Board game

Owner (phone screenshots): "make the board game more interactive with event cards being just the dice duel, also with
better presentation and pacing. Experiment with some more events and board mechanics that would fit nicely." The only
space where anyone did anything was the Dice Duel, and even that was a text box over the middle of the board.

**Presentation** (`js/client/main.js` board functions, `css/board.css`, `js/client/boardview.js`):
- The score strip is ONE row that never wraps: face, tickets over ribbons, a purple badge for prize cards held, the
  current player lit up and scrolled into view; it scrolls sideways before it would wrap. The round number moved down
  to a second row with the bulletin tag, so neither can sit on a chip.
- Nothing covers the middle of the board any more. Results go to a two-line **ticker** docked at the bottom, and pop
  up as "+3" / "−4" / "SPLAT" / "BOOM" over the piece (boardview `pop()`, a name tag that floats away). The ticker and
  the score strip change when the board PLAYS the result (boardview `onPlay`), not when the message arrives, so a "+3"
  never shows before the piece gets there.
- The die tumbles into the top-right corner (52 px) instead of a 110 px card in the middle.
- The camera fits a tall phone: a portrait follow view (it was a landscape one with a band of nothing under it), kept
  on the board near the edges, both players framed in a two-player event, everyone's pieces (not the whole
  landscape-shaped board) in a wide shot. `main.js` measures the bottom panel and frames the board in what is left.
- Your turn: a big "Your turn! ROLL" button (plus your prize cards); everyone else sees whose turn it is.
- The Fair Bulletin is one big line you read in a second (`short`: "Puddles −5", "Striker ×2") with the details small
  under it, shown 2.5 s, then folded into the tag (tap it to read it again).

**Live events** (`js/sim/board.js` `openEvent` / `evInput` / `evTimeout` / `evResolve`, drawn by
`js/client/boardevents.js` as a card docked at the bottom of every phone). Everyone watches the same thing as it
happens; the players it is waiting for get the buttons; a timer answers for anyone who doesn't, so a sleeping phone
never holds the board up. All inputs are `choose { i }` (no new message types). The timing games send how many ms after
the event opened the finger landed; the server turns that into a result with the pure functions in
`js/shared/board-rules.js` (also used to draw the bar and the wheel), clamped so nobody can tap "in the future".
- **Dice Duel** (reworked): you and a random rival each tap ROLL; each die tumbles until its owner taps and is shown to
  everyone as it lands (the dice are rolled when the event opens and never sent early). Higher takes 4.
- **High Striker** (new space): a power bar runs 0→100→0 every 1.3 s; tap at the top. 95+ rings the bell: +8 and a
  prize card; 75+ +5, 45+ +3, else +1 (`chance.json` `board.striker`).
- **Wheel of Whatever** (reworked): eight results drawn from the event list are painted on a wheel that spins on every
  phone; the lander taps STOP and it eases onto the segment under the pointer, which is what happens. Each event now
  has a `short` label for its segment.
- **Shell Game** (new): the lander hides the pea, everyone watches five swaps, a random rival guesses. Right: the
  rival takes 3 from the lander; wrong: the other way round.
- **Steal or Share** (new): you and a rival pick in secret (only "locked in" is broadcast); both share 3 each, one
  steals 6, both steal −2 each.
- **Tomato Toss** (new): everyone votes (live, on screen) who gets a tomato; the most-hit goes back 3 spaces (ties all
  go back), the lander gets +2. No vote = the richest player who isn't you.
- **Fortune Teller** (new): pick one of three face-down cards: a prize card or tickets; all three turn over.
- **Duck Pond**: the same rules, drawn in the event card with the three prizes revealed.
- `botChoice(pid, now)` says what a bot would press in any of them (tests drive whole matches with it).

**Board mechanics** (data in `data/chance.json` `board` and the board tables in `tools/build-board.mjs`):
- **Prize cards** (hold 2; a third pushes out the oldest): **Double Die** (two dice this turn), **Whoopee Cushion**
  (left on your space; the next rival who STOPS there pays you 4, before the space's own effect), **Express Pass**
  (instead of rolling, ride to the next Prize Booth and buy a ribbon if you can). Played before rolling by tapping the
  card (`choose { i }` during `roll`), one a turn. From the Fortune Teller, the High Striker bell, two Wheel results
  ("Prize card", "Double Die") and the Prize Card Party bulletin.
- **Shortcut toll**: the shortcut costs 3 tickets (`toll: [0, 3]` on the crossroads). Too poor = no question, you go
  the long way at once.
- **Cannon** (one per board, one way): fires you through the air over the gate (+5) to its landing pad (Fairground:
  last puddle -> the High Striker; Pier: -> the Duck Pond). A dashed arc on the board shows where it goes.
- **Prize booths buy by themselves** when you pass or stop with enough tickets (the question had one sensible answer
  and was a stop on every lap).
- New bulletins: Free Shortcut (no toll), Strongman Day (striker ×2), Prize Card Party (everyone draws a card), Big
  Pot Night (Steal or Share pot 12). New bonus ribbon: Bell Ringer.
- Both boards: five passive spaces each became the new events (Fairground: High Striker, Fortune Teller, Shell Game,
  Steal or Share, Tomato Toss, Cannon; Pier the same with a Strongman Bell and Pier Cannon). Positions are unchanged
  (the fit files are keyed by space id), so the painted backdrops and the Halloween repaint still line up.

**Pacing** (sim time per turn, 4 players, 40 seeds x 5 rounds; "quick" = players tap within about a second):
ROLL 12 → 9 s, dice 1.1 → 0.7 s, a step 330 → 270 ms, ask 8 → 6 s, a plain result 1.7 → 1.3 s, an empty space 0.5 →
0.3 s, bulletin 4.2 → 2.6 s, no booth question. Quick players: **4.7 s → 4.1 s a turn** on average (longest 8.6 → 9.0 s,
now with a live event on most special spaces); nobody tapping at all: **19.5 s → 15.7 s**. The client catches up when
it falls behind (a queue of more than 2 animations plays 1.6x, more than 4 plays 3x), and several pieces move at once
(Tomato Toss, the Parade, the carousel).

Tests: `tests/board.test.js` (+12: the shared timing rules, each event with real taps and with nobody tapping, every
prize card, the trap, the toll, the cannon, a player leaving mid-event, and 48 whole 4-player matches on both boards
in dice and card modes with bots tapping, every event and card seen, no turn longer than 9.5 s).

### Memory games

The owner (2026-10-24): "Create a few more memory minigames." The memory games players already rate highly are Pin
the Tail (9/0, look and then act from memory), Memory Heist (5/0, remember a vault) and the new Carousel Recall (repeat
a growing tune). Each new game tests a DIFFERENT kind of memory from those and from Crow Count, Potion Mixer, Sketchy
Copy, Monster Forecast and Shifty Portraits. All three are screen games for 1-4 players, use the lobby difficulty, can
be played alone for medals, and draw from one new picture module, `js/games/memory-icons.js` (24 fair prizes, 24
Halloween prizes, 8 foods, 8 Halloween treats, 10 customers with their own hats or monster looks; every picture has
its own shape, so colour is never the only clue).
- **Gone Missing!** (`prize-shelf`, screen, 1-4, 78 s): RECALL — which things were there? A prize stall's shelves
  are shown for a few seconds. Then a shutter rattles down, and when it goes up some prizes have vanished in a puff of
  sparkles. Tap the missing ones in a tray that also holds look-alike prizes that were never on the shelf. You get as
  many taps as there are missing prizes, and every tap is final. Right = 3, and +1 for the first player to find that
  prize. Five shelves. Family: 6-8 prizes, 1-2 gone, 4.6 s to look, and the gaps stay in place. Normal: 6-9 prizes,
  1-3 gone, and the prizes that are left are SHUFFLED round the shelf, so the gaps give nothing away. Tricky: 8-12
  prizes, 2-4 gone, a tray of 8. Solo medals at 50 / 75 / 95% of the most you could score. Which prizes went is never in
  the state before the reveal. Keys 1-8.
- **Pair Panic** (`pair-panic`, screen, 1-4, 62 s): WHERE things are, on one shared table. It is the pairs game with
  no turns: everybody flips cards on the same table at once. Each table is shown face up for a PEEK, then everything
  turns over. A flipped card turns over on every phone with the flipper's colour and initial, so you learn from the
  others' flips too. A pair is 2 points, a streak adds +1 on the 2nd pair and +2 from the 3rd, and the last pair of a
  table is +1. A miss stays up for about a second (everyone sees it) while you wait. A lone card flips back after a few
  seconds. **SNATCH**: your second card may be one a rival is holding up on its own, and if it matches yours the pair
  is yours. This came out of the bot games: with 3-4 players, the last few cards jammed with everybody holding one up
  and no face-down card left to flip. The snatch makes that end the most exciting part instead. A cleared table deals
  a new one. Family 4x4 with a 3 s peek; Normal 4x5 with 2.2 s; Tricky 4x6 with 1.4 s and shorter misses. Solo medals
  20 / 40 / 64.
- **Order Up!** (`order-up`, screen, 1-4, 76 s): WHO wanted WHAT. A line of customers at a food stand, each with a
  different hat, shows their orders in speech bubbles. Then the bubbles pop and the customers come to the counter one
  at a time. Tap the foods that customer wanted onto your tray, then SERVE. Each order scores 1 a right food and -1 a
  wrong one (never below 0), +2 when it is exactly right, and +1 goes to the first player to serve the whole line. One
  more customer joins the line every round (2, 3, 4…). Family: 5 foods and orders of 1-2. Normal: 6 foods and 1-3.
  Tricky: 8 foods, 2-3 items, and the customers come back to the counter in a NEW order, so you must know them by their
  hats. The tray is built on the phone and sent as one `serve`, so it needs one message per order. The tally shows
  every real order next to what you served (wrong foods marked ✗). Unit: tips. Solo medals by difficulty
  (14/22/30, 16/26/34, 16/26/38). Keys 1-8 + Enter.
- Halloween (looks only; all three are in `tests/halloween-reskins.test.js`): Gone Ghostly! is a haunted stall with
  purple stripes, a cobweb, a moon and a ghost on the shutter, selling Halloween prizes. Spooky Pairs has purple card
  backs with a moon and a bat, and Halloween pictures. Monster Snacks has little monster customers (horns, bolts,
  antennae, a ghost hood…) ordering candy apples, witch's brew, eyeball gum and gummy worms. The sims never see the
  season: they send indices, and the view picks the plain or the Halloween picture.
- Tests: `tests/{prize-shelf,pair-panic,order-up}.test.js`. They cover whole bot games for 1-4 players inside the
  clock, a sharp memory beating a sloppy one at every difficulty (same speed, 5 seeds), the rules one by one (taps are
  final, snatch, last pair, served in turn, no answers in the state early, nonsense ignored), determinism, small state
  (< 400 chars), and a real room match with the UI bots, plain and Halloween. Bots exported from the sims
  (`shelfBot`, `pairBot`, `orderBot`) know only what they saw in the public state, each with its own rng. UI bots for
  all three are in `tests/helpers.js`. Kinds in `tags.js`: Gone Missing memory, Pair Panic memory + reaction, Order Up
  memory. Card art: Codex (`assets/inbox/mem12` -> `assets/art/card-<id>.webp`). Codex could not write the files
  itself (its shell transfer failed), so the pictures were picked up from its own output folder.
- Checked in a browser on two 402x780 phones, plain and Halloween, at Family, Normal and Tricky, with no console
  errors. Real players have not tried them yet. Likely knobs after a play-test: Pair Panic's peek length and how long a
  lone card stays up, Gone Missing's study time, and how fast Order Up's line grows.

## Accounts (2026-10-23)

The owner: "sign in optional. QR code to sign in using your phone on all games … I'd like to use my TV account for the
other games — same password, different saves." One games.radgh.com account works in every game (Thousandvale usernames
and passwords included); each game keeps its own save on it.

- **For players.** "Sign in" sits on the title screen, in the ☰ menu and at the bottom of the look editor. It opens the
  shared sign-in box (`shared/rgs-signin.js`: a QR code to approve from a phone that is already signed in, username +
  password, or make an account). It is optional — guests play exactly as before. Signed in, your character, coins and
  costumes are kept on the account, so the same ones turn up on any phone or PC you sign in on. Your in-game name stays
  whatever you typed; the account name only shows on the account button.
- **How the server learns who you are.** The page asks rgs-api for a one-time **ticket** (`account.ticket('tumblefair')`,
  shared/rgs-account.js) and sends it in `hello` (every connect, so a reconnect is still you) or in `account { ticket }`
  (signing in without reconnecting; `account {}` signs out). `js/sim/hub.js` hands it to `redeem` —
  `server/rgs.mjs` `createRedeemer`, which calls `POST <RGS_API>/auth/redeem` (works once, lasts 2 minutes, must be a
  ticket made for this game). Only that answer is believed; a user id from a browser is never used. While a ticket is
  being redeemed, that socket's other messages wait in a short queue. If redeem fails (bad ticket, API down) the player
  carries on as the guest, it is logged (`account.redeem_failed`) and the page says so in a small message.
- **Profile keys** (`js/sim/profiles.js`, `<data>/profiles.json`): a guest is keyed by its random token (the one in the
  browser's localStorage, as before); an account by **`acct:<user id>`**. `profiles.guest(token)` refuses any `acct:` key, so a
  browser can never name one. First sign-in on a device: if the account has no profile yet, the guest profile
  **becomes** the account's (moved, not copied — no coins counted twice; note `moved`); if it has one, the account's is
  used and the guest profile is left alone (note `kept`, and the page says so). Signing out goes back to the device's
  guest profile — a fresh one if it was moved. Signing in while in a room keeps your seat and moves it onto the account
  (the match's coins go to the account). Server answers: `welcome`/`acct` carry `account: { id, name, username } | null`,
  `note`, and the device's guest `token` (omitted when it became the account's).
- **The admin feed** for games.radgh.com/admin/ (`server/rgs.mjs` `createAdminFeed`, also used by Knockabout):
  `GET /internal/admin/feed` -> `{ game, build, uptime_s, online: { rooms, players }, reports (newest 300, no addresses),
  ratings (per minigame: up, down, plays, score, offered, picked, reasons), insights (30-day totals), counts (day by
  day + totals) }`; `POST /internal/admin/action { action: 'report', ids, state: 'done'|'declined'|'new', note }` ->
  `{ ok, changed }` — the same as `tools/feedback-report.mjs --mark` (both use `markReports` in `server/feedback.mjs`).
  Off (404) unless `RGS_ADMIN_SECRET` is set; the request needs header `x-rgs-admin: <secret>` (constant-time compare,
  403 otherwise).
- **Env vars:** `RGS_API` (default `https://games.radgh.com/api`; the droplet and the VM dev unit use
  `http://127.0.0.1:8600/api`) and `RGS_ADMIN_SECRET`. The dev unit gets them from a local drop-in,
  `~/.config/systemd/user/tumblefair-dev.service.d/rgs.conf` (not in git); the droplet unit reads
  `EnvironmentFile=-/etc/tumblefair/env`.
- Tests: `tests/accounts.test.js` (redeem against a pretend rgs-api, the move / keep rules, signing in and out on one
  socket and in a room, the admin feed's lock and the report action) and `tests/accounts.spec.js` (Playwright against the
  dev server + the VM's real rgs-api: the button shows, a guest can host, sign-up / out / in swaps the character).

## Live reports #34-#44: room, board and screens (2026-11-06)

(The minigame reports of the same batch — #35 #36 #37 #39 #41 #45 #46 — are written up with their games.)
- **#34 Chat.** A 💬 button sits under the ☰ on every screen of a room (under it, not beside it, so the corner row of
  ☰ and ! keeps its width and no score bar or title row loses room at 360 px). It opens a sheet: 14 one-tap quick lines
  and reactions (`CHAT_QUICK` in `js/shared/protocol.js`), a text box (80 characters, `cleanChat`), and the last few
  lines. A line pops up as a bubble (face, name in the seat colour) top-left on every screen in the room, the big screen
  too, for 5 s, three at most; a red dot on 💬 while there is something unread. Server: `chat` message (1 a second,
  burst 4), cast to the room, the last 12 kept and sent to a phone that joins or comes back (`chatlog`). Drawn with
  textContent only. `js/client/chat.js`, `js/sim/room.js` `case 'chat'`. No word filter: a public room's host can still
  kick, and the room vote-kick works as before.
- **#38 The Wheel of Whatever is bigger.** On an upright phone the wheel fills the event card's width (up to 330 px,
  was 168) with the name and STOP button in one row under it; drawn at 480 px so it stays sharp (`boardevents.js`
  drawWheel, `css/board.css` `.ev-wheelbox`).
- **#40 A player who left stays "in game".** Closing the page kept the seat for 5 minutes and the board waited out
  every timer for them (9 s rolls, 4-5 s events). Now: their chip and board piece say **away**; the board answers for
  an away player after 1.2 s (`BOARD.AWAY_MS`: roll, crossroads, any live event whose remaining players are all away,
  `waitingOn()` in `js/sim/board.js`); in a match they leave for good after **2 minutes** (`TIMES.GONE_MATCH_MS`, was 5).
  The gone clock only runs while someone is still playing, so a whole room that puts its phones down for a break keeps
  everyone; a match nobody comes back to still closes (`emptySince` now starts on the last disconnect too).
- **#42 Letter Shot: the hoop was under the bars.** The court was framed in the default band for screen games (10% from
  the top) while the score bar, letters strip and pill reach ~110 px down on a phone. The view now measures the free
  band between the lowest top bar and the HOLD panel / mark picker and frames the court in it (`fitSafe` in
  `js/games/letter-shot/view.js`).
- **#43 Two characters inside each other.** Two faults. (1) The line-up builds bodies asynchronously; the title
  screen's own character (pid 0) was often still loading when the lobby's list arrived, and when it finished it was
  checked against its OWN call's list, so it stayed, in the middle, on top of the player standing there.
  `js/client/lineup.js` keeps a finished body only if the latest list has it and places everyone from the latest list.
  (2) The same player in a second window (same account, or a second tab) took over the seat while the first window's
  socket still thought it owned it, so the first window's later drop marked the seat gone. Now the new window takes the
  seat, the old one is told ("You opened this game in another window…") and is ignored (`owns()` in `js/sim/hub.js`);
  signing in as an account already seated in the room does the same (`room.rekey`).
- **#44 "radley keeps beating me": a catch-up.** From round 2, whoever is furthest behind (tickets + 10 a ribbon), if
  they trail the leader by at least a ribbon, gets **+3 tickets** as the round opens (ties share it; not counted for
  Ticket Magnet). It pops over their piece and on the ticker. `BOARD.CATCHUP` / `CATCHUP_GAP`, `catchUp()` in board.js.
- Tests: `tests/room-reports.test.js` (node: chat, both #43 paths, away timing on the board and in a live event, the
  2-minute leave, a sleeping room, catch-up) and `tests/reports-ui.spec.js` (Playwright, own server: the line-up race,
  the second-tab message, the 💬 position + bubbles + markup as text, the wheel's size at 402x684, the away badge, and
  Letter Shot's hoop on screen between the bars and the panel).

## Live reports #47-#50: golfers, rules, time and bots (2026-11-16)

All four from 2-person rooms (Rad + another person; no CPU fairgoers seated — `cpus: 0` in the reports).
- **#47 Mini Golf (👍) "when ur turn over remove the player so they don't stand in the way".** A golfer whose ball is
  in (or picked up) cheers for 1.3 s (0.5 s after a pick-up) and then steps off the course: the shared putting view
  hides the character and its name tag until the next hole (`js/games/golf-view.js` `offAt`, so Putt Party and Haunted
  Hole get it too). Fairway Golf stood finished golfers in a ring 2.2 yd from the cup — on the green, in the putting
  line — and now hides them 1.8 s after the ball drops (`js/games/fairway-golf/view.js`).
- **#48 Pattern Impostor (👎) "each color had its own nuymber of shapes???????"** — he was quoting the round-5 reveal
  ("Each colour had its own number of shapes: every red one had two…"). Nothing on screen let him check it, the
  pairing kind of rule was never explained before it came up, and a small picture of three shapes drew each shape as big
  as a big picture of one. Now: plain rule text with numerals ("The rule: the colour tells you how many shapes. Every
  red picture had 2 shapes, … — but this red picture had 1 shape."); at the reveal every tile carries a label with the
  features the rule uses ("red · 2 shapes"), the impostor's in red, and only the pictures fade; rounds 5-6 show "Example:
  every star is red and every circle is blue. Find the picture that breaks the pairing." while you look; a clue names
  the features halfway through every round (`clueOf`, `CLUE_AT`); rounds take 10/10/13/13/16/16 s (`ROUND_TIMES`), the
  reveal 5.5 s; a small picture is the whole group shrunk to the middle (`SMALL` in view.js); the end screen lists the
  six rules with their impostors (`recap`). Game 122 s (was 88). Tests: `tests/pattern-impostor.test.js` (#48 cases).
- **#49 Letter Shot (👎) "need more time".** His game rang the bell at 90 s with both players on F-A-I. Now 150 s, 7 s
  to pick and 8 s to shoot (were 5 and 6), double letters in the second half (last 75 s). A test plays two people at a
  person's pace who sink 55% of shots: 1 game in 10 reached a winner at 90 s, about half now (the rest still end by
  fewest letters).
- **#50 Snowman Styling (👎) "go away bot"** (owner: "the bot is the AI character that participated"). Two people got
  one CPU builder, Mitten, whose anonymous snowman took both their votes and the judge's: Mitten 4, both people 0. CPU
  builders now come only when you play alone; two people get two CPU judges (they vote, never score) and no builder.
  The class is checked for every minigame: `tests/no-cpu-entrants.test.js` plays each game with 2 and 3 people and
  fails if any reports a CPU entrant's score (`result().cpu`) or a solo `beat` — computer extras with 2+ people may be
  judges, targets to bump (Bumper Boats, Sled Bash) or a fill-in teammate (Court Clash), never rivals for the win.

## Live reports #51-#52: catwalk results on phones, joining a solo practice (2026-12-04)

- **#51 Costume Catwalk results didn't fit an iPhone.** The vote / reveal cards were ~290 px tall in two columns, so a
  phone showed two of the four looks; the 3D name tags floated over the cards and your own card stayed see-through.
  Now on a phone (max-width 520 px or max-height 520 px; `COMPACT` in `view.js` uses the same query) each look is a
  compact row — picture, "Look N · name", fit / pieces, dresser chip, voters, points — one column upright, two columns
  sideways. All four fit without scrolling from 360x640 to 430x932 and in landscape (the page still scrolls if needed,
  nothing scrolls inside it); the 3D name tags are hidden there; "Best dressed!" and the judge's ribbon sit on the
  card's top edge; your card is faded only while voting. `tests/catwalk-fit.spec.js` (a real 4-player match with 3
  CPUs; the reveal is held still while 11 sizes are checked; screenshots `tests/shots/rep51-*`).
- **#52 "Started a game early in solo, then couldn't join the group game; Ready did nothing."** Cause: a friend who
  joined while the host played a solo practice had no seat ("Watching this one", no button) through every minigame of
  that practice match; the host's menu had no way to stop a match (the server's `end` had no button), only Leave — and
  leaving made the room play its empty minigame out for a minute with the friend unseated. Fix (`js/sim/room.js`):
  a match started by one person with no CPUs is `match.solo`; when someone is waiting, it goes back to the lobby at the
  next break (`soloJoined()` in `nextRound`, `startVote` and Story Night's next game), everyone seated; the last
  seated person leaving a match with people waiting sends the room to the lobby at once; the host's ☰ menu has
  **Stop practising / End the match** (`end`), and a bar on the host's screen names who joined with **Stop now — play
  together**; the one waiting sees why (`watchNote()`). A match with CPU fairgoers is unchanged (the joiner takes a
  seat at the next minigame). Tests: `tests/solo-join.test.js` (rules) and `tests/solo-join.spec.js` (host on a
  desktop, friend on a phone: join mid-practice, stop it, both seated, the friend's Ready counts, 0 errors).

## CPU Fairgoers (Expansion 1, M1, 2026-11-07)

A person alone, or two people, can have a whole match: named computer fairgoers sit in the empty seats. **Optional**
(owner 2026-11-07): there are none unless the host adds them, and a room without them plays exactly as it did before.

- **Lobby:** *Computer players* None / 1 / 2 / 3 (only as many as there are empty seats) and *CPU skill* Family / Normal
  / Tricky (a separate setting from the game Difficulty, which changes the games themselves). Options `cpus` and
  `cpuSkill` in `room.js` OPTS. The host's × removes one CPU (and lowers the count). Each CPU gets a name from
  `CPU_NAMES`, a random look and an in-season costume, all from the room's own seed.
- **Marked everywhere:** a small dark **CPU** badge on the face of every chip (lobby, board strip, top bar, results,
  final, the in-game score bar — it stays when narrow phones hide names) and "Name · CPU" over its character.
- **People come first:** someone joining the lobby takes a CPU's seat at once (it comes back if they leave). Someone
  joining mid-match waits as before and, at the next minigame, **takes over a CPU seat whole** — its pid, so its
  tickets, ribbons, board space, points and team carry on under their name (`takeOver` in room.js). People choose the
  minigame: CPU votes only break a tie among what people voted for. CPUs never host, never count for "everyone
  skipped / voted", never keep a room open, cannot be vote-kicked (the host removes them), get no coins, never rate.
- **The board:** `boardMove()` in `js/sim/cpu.js` rolls (or plays a move card / prize card), picks a way at a
  crossroads (the paid shortcut more often when it is better), and plays every live event at a person's pace: the
  High Striker is a timed tap with skill-sized error, the shell game is "did it follow the cups" (a skill roll), the
  tomato toss votes for the leader. It sends the same messages a phone does.
- **Minigames:** a game has a CPU when its folder has `cpu.js` (`createCpu(c) -> { tick(v) }`; `js/sim/cpu.js` finds it,
  nothing to register). `createCpuDriver` runs it every 50 ms with exactly what a phone is shown (`g` the public state,
  `priv` its own private state, the events, `init`, the arena bodies): arena input is queued like a phone's and goes
  through `stepBody`; ui taps go through `act`. A CPU that throws is benched for that game and logged (`cpu.error`).
  With CPUs seated, only games that have a CPU are offered (`hasCpu`; `meta.cpu: false` opts a game out).
- **The kit** `js/games/cpu-kit.js`: `SKILLS` (reaction time, thinking pace, stick push ≤ a person's, aim spread,
  slip chance, tap timing error, how often it takes the best option), `by(skill, [f, n, t])` for per-game tuning,
  `thinker` (a held stick and single presses at a human pace), steering (`stickTo`, `stickFrom`, `blend`, `nearest`,
  `lead`, `wander`), timing (`reacted`, `later`, `readDelay`, `tapTime`, `every`, `once`), error (`noisy`, `slip`,
  `pickBest`) and social stock (`CAPTIONS`, `WORDS`, `DRAWINGS`/`drawingFor`, `voteFor`). The rule for every CPU: never
  read what a phone could not see, never be faster than a sharp person (live report #35).
- **Balance:** `tools/cpu-bench.mjs [ids] --seeds 20` plays each game headless (`simulateGame`, the same driver) with a
  Normal CPU standing in for a person against CPUs of each skill and prints how often the CPU side wins. Aim: Family
  ~0.05-0.35, Normal ~0.5, Tricky ~0.6-0.88; co-op games print a success rate that should rise with skill.
  `tests/cpu-balance.test.js` checks every game (plays to the end at every table size, no errors, Family never beats
  the reference more than 60%, Tricky not worse than Family) and the averages; `tests/cpu.test.js` checks the room
  (seating, the board match, the takeover, the vote, and that a no-CPU room is unchanged).
- **Rival when alone** (owner: every computer player optional): ~40 games give a player who is alone a named computer
  rival of their own (`meta.rival`; e.g. Hopper, Tumbleweed, Quill, Baron Bidwell, Gizmo, Pip, Par Pete). The lobby
  toggle (shown when no CPUs are seated; option `rivals`, default on = as before) is passed to every game as
  `create({ …, rivals })`; off, a lone player plays for a score with no rival. Three games that are no game without
  one (`meta.rival: 'needed'`: Fizzpop Pass, Ring-a-Ding Rumble, Letter Shot) are then not offered. With CPU seats
  filled nobody is alone, so the private rivals step aside for the CPU fairgoers by themselves. A rival that only fills
  an uneven TEAM (Court Clash's third, Net Gains' deckhand) or covers a dropped player stays. `tests/rivals.test.js`.
- Insights: the `match` report carries `cpus` and `cpuSkill`, so the owner can see how often CPUs are used.

## Finish the night (Expansion 1, M2, 2026-11-07)

Live numbers: 74 matches started, 31 finished. Read back from the insights log (`match` / `played` / `final` lines in
order), the unfinished ones were mostly **matches with no end** (The Fair Never Closes, Custom, "first to X tickets":
16 of 43), **matches restarted or left before the first minigame** (17), and **a player alone leaving after one or two
games**. Fixed-length board matches nearly always finished, in 5-11 minutes. So the fix is to say how long things take,
offer a short match, show how far through you are, and make the next match one tap.

- **Measured lengths** (`tools/match-length.mjs`, bots on the test server; "waits" = nobody taps ready, "taps" =
  everyone does): default board match, 4 rounds, 1 person + 3 CPUs: **8.1 min waits / 5.8 min taps** before M2, same
  after (the walk trim saves ~2 s a round). 4 people: 7.0 / 4.8. Live: 2 players, 6 rounds took 9.3-10.7 min.
- **Estimates from the real timers** (`js/sim/match-time.js`): a round = board turns (BOARD.DICE/STEP + a measured
  landing time) + vote + intro + the pool's average minigame clock × 0.67 (live: games run 67% of their clock) +
  results; golf holes × 0.3 (live). No table of minutes: change a timer and the estimate moves. `tests/finish-night.test.js`
  plays matches with bots and fails if the estimate leaves the taps-to-waits range. The room sends `est` in the lobby
  (minutes for every mode, rounds, holes and ticket goal, for the seated count and the host's pool).
- **Lobby:** every mode card says "~7 min" (or "no end · ~1 min a game"), every Rounds / Holes / First-to pill has its
  minutes under it, the Start button says "about N min". The old hard-coded `rounds × 2.6` is gone.
- **⚡ Quick Match** (host, next to Start): a board match of as many rounds as fit in ten minutes (`quickRounds`: 5 at
  4 players, 6 alone), started at once with the other settings as they are. Measured 10.3 min waits / 7.5 taps.
- **Trimmed:** board walk `STEP_MS` 270 → 230, plain spaces 300 → 250. The 25 s intro already ends 0.4 s after every
  person taps ready (CPUs don't count); votes close 0.7 s after the last vote; results/bonus/final end when everyone taps.
- **Match clock:** "Round 3 of 5 · ~6 min left" (room sends `match.left`, ms; the phone counts down). On the board it is
  the round tag in the row under the score strip; on vote / results / pick its own `.match-clock` row UNDER the score
  bar (the round pill left the top bar); on the intro card a note. "Almost done" under 45 s; open-ended modes show only
  the game number.
- **Play again** on the final screen: the host's tap (or every person's) starts the same match straight away (no lobby
  stop) — same seats, CPUs and settings; anyone whose phone has gone is dropped (`rematch()` in room.js); a guest's tap
  shows "X wants to play again". The final screen stays 30 s (was 20).
- **Highlight reel** (`js/sim/highlights.js`): up to five cards — biggest win, photo/closest finish, biggest board swing
  in a round, wheel luck (or woe), a co-op win, one silly stat (on a roll / comfy shoes / dice champion). Built only from
  `match.reel` (every minigame result, each round's swing in tickets + ribbons × 10, every wheel result); no record, no card.
- **Insights:** `match` and `final` carry `quick` / `again`, `final` the minutes taken; a host's **End** writes a `quit`
  line (mode, round, minutes, phase) so the next read can tell abandoned from ended. Page counts: `quick_match`, `play_again`.
- Tests: `tests/finish-night.test.js` (node), `tests/finish-night.spec.js` (Playwright, 402x684 + 360 wide: lobby
  estimates, Quick Match, clock row under the bar, final reel + Play again with no lobby trip).

## Winter Fair (Expansion 1, M6, 2026-11-07)

Why: visits fell from ~21 a day to 1-4 once Halloween ended (EXPANSION-1.md). A second holiday, built the same way.

- **The season:** `js/shared/seasons.js` has a `winter` row, "Winter Fair", **November 1 to January 6** (the range wraps
  past New Year; `seasonByDate` already handled that). Halloween is unchanged (October 1-31).
- **The host's holiday box:** the old "Halloween mode" box is now "<holiday> mode" for whichever holiday is on — the date's
  one, or a forced one (`r.season || r.dateSeason`), so from November it reads "Winter Fair mode". Ticked = only that
  holiday's minigames; unticked = they are mixed in.
- **How the owner previews winter on any day:** open the page with **`?holiday=winter`** (or `?holiday=halloween`,
  `?holiday=off`; `previewFromUrl` in seasons.js). The page's menus go wintry at once. When that page hosts a room, it
  sets the room's `holiday` option to that season (the dev/test option that already existed) and shows a **Holiday
  preview** row in the lobby (By the date / Halloween / Winter Fair / Off), so the whole room — games, reskins, board,
  intro ribbon — is winter. The costume shop on that page also lets you TRY ON the winter costumes; buying and wearing
  them still follows the date (the server refuses outside November 1 - January 6). Example:
  `http://<LAN-IP>:8483/prototypes/tumblefair/?holiday=winter`. Joiners need no flag.
- **The board:** in winter (`js/client/boardview.js` + `js/client/winter.js` `boardSnow`) snow falls over the board,
  snowy evergreens stand round its edge, the skirt is snow, and the Mud Puddle pads are icy blue. A board with a painted
  winter picture uses it (`seasonBackdrops.winter`, same paths as the plain one: the Fairground Loop has a snowy repaint by Codex, `assets/art/board-fairground-loop-winter.webp`); one without (the Moonlit Pier) gets a dusting of snow over
  its picture and a cooler tint. The feed says it the winter way (`js/client/winter-words.js`: "Whumph! Into a
  snowdrift", "Sled ride!", "the snow cannon"). 8 winter Wheel of Whatever results and 4 Fair Bulletins
  (`data/chance.json`, `season: 'winter'`: a jolly gift-giver's present, an icy slip, a toboggan, a snowball swap, a
  reindeer ride, the cocoa stand, the snowman contest, a Double Die in a stocking; Gift Night, Blizzard, Lantern Parade,
  Ticket Snow).
- **Menus:** `body[data-season=winter]` (css/tumblefair.css): a deep winter blue, red buttons, a snowdrift glow and CSS
  snowflakes (the `.bats.snowfall` layer, hidden in games and with reduced motion). The intro card says "Winter Fair
  edition" for regular games.
- **Arena dressing (automatic):** play.js calls `dressWinter` (js/client/winter.js) for every arena game in winter — a
  pale sky and cold light (tinted, never switched off, restored after), a snow blanket outside the play area, snowmen
  and snowy evergreens round the edge, instanced snowfall. A view steers it with `winter: { spots, blanket, flakes, y }`
  or opts out with `winter: false` (the twin of `halloween`).
- **8 winter-only minigames** (`meta.season: 'winter'`, tag `holiday`, 1-4 players, a computer player when alone):
  | id | kind | what |
  |---|---|---|
  | `frost-giant` | co-op boss (Dragon's Weak Spot family) | Fetch snowballs from the piles, dodge icicles, hop the freeze wave; when it is dizzy each phone shows part of the secret crystal order — call it out and throw. Solo: Pip the snow sprite tosses a snowball at the right crystal now and then (often on Family, rarely on Tricky). |
  | `cocoa-pour` | timing | Hold to pour, let go on the line; steam hides the last stretch; pots pour steady, speeding up or in glugs; a spill scores 0. Solo: Mallow the cat. |
  | `snowman-styling` | dress-up + vote | Dress a snowman for the theme card (7 slots x 5), then vote. CPU builders and judges fill small rooms. |
  | `present-peek` | guessing | A toy under wrapping paper torn off strip by strip; first right answers score most, a wrong tap locks you out. Solo: Pip the elf. |
  | `twinkle-tree` | memory | Repeat the tree's light pattern (colour + shape + number); it grows each round. Solo: Twinkle. |
  | `sled-bash` | funny physics | Bump each other off a frozen pond on round sleds. Solo: CPU sledders. |
  | `sleigh-loading` | grab & collect | Catch falling gifts, carry them to your sleigh, tackle carriers. Solo: a CPU elf. |
  | `frosty-freeze-tag` | tag | The Frost freezes people into ice statues; friends thaw them. Solo: a CPU Frost. |
- **Computer players:** every winter game has a room CPU (`js/games/<id>/cpu.js`, M1's contract) and `meta.rival: true`:
  with the lobby's "Rival when alone" off, a lone player gets no in-game rival (no Pip / Mallow / Twinkle / CPU
  sledders / elf / CPU Frost; Snowman Styling alone then skips the vote and scores 1 point per piece that fits the
  theme). `tests/rivals.test.js` checks each.
- **Winter reskins (looks only; the plain game is unchanged):** Pin the Tail (snow over every scene, a red frame,
  flakes), Bumper Bash (an ice rink with candy-cane tubes), Costume Catwalk (snowy stage, red-and-white curtain,
  coloured lights, snowfall), Size Up (snowy night sky, flakes), Long Drive (snowy course, snow-capped trees, frozen
  pond, snowfall) and Memory Heist -> **Gift Heist** (the Gift Vault: twelve wintry treasures — the one sim change, a
  name list chosen by `season`, same rng calls). Apple Bobbing and Bat Swarm were on the wish-list but are
  Halloween-only games (never offered in winter), so Long Drive and Memory Heist took their places.
- **12 winter costumes** (`data/cosmetics.json`, tag Winter, `season: 'winter'`, 4 free): Jolly Gift-Giver, Reindeer
  Romp, Snow Buddy, Workshop Helper, Ice Skater, Cocoa Cozy, Wrapped Present, Snowflake Sparkle, Sled Racer, Holiday
  Pyjamas, Lantern Caroler, Frost Monarch. Two new hats, `antler_band` and `gift_bow` (avatar-3d/js/chibi2-hats.js,
  registered as bespoke in avatar-2d/js/parts/chibi2-parts.js so the seeded random roll never hands them out).
- **Shared winter kit** `js/client/winter.js`: `dressWinter`, `boardSnow`, `snowfall` (3D flakes), `snowOverlay` (DOM
  flakes for screen games, css/games.css `.wf-snow`), `snowmanGeo`, `treeGeo`, `giftGeo`, `flakeTexture`, `PALETTE`.
- **Tests:** `tests/winter.test.js` (dates incl. New Year, the preview flag, all 8 games winter-only, costumes
  date-only, chance + wording, Gift Heist = same game), one test file per new game, and the existing seasons /
  costumes / halloween-reskins / room tests.

## Expansion 1, M4: reworked games (2026-11-07)

The sixteen lowest-rated or "buggy"-flagged minigames from the 2026-11-07 live ratings were played headless and reworked: each now has one clear idea, a one-line goal, thumb-sized phone controls, fair scoring and a computer player (solo rivals or helpers written inside each game, since no shared CPU kit existed when this was built). Each has a test in `tests/<id>.test.js` covering the bug fixed and a bot finishing it.

**Defuse Together** (`defuse-together`). Rated 0 ("confusing", "controls"). The whole game leaned on talking out loud: a reader's phone had no button at all, and in an online room with no voices nothing could happen. Now every step is a tap that works with or without voices: the device holder taps **Call out the clue** (the clue appears on every reader's phone), a reader taps the matching line of their rule book to **Send** it, and it lands on the holder's device ("Wren says: ORANGE → cut RED") with that wire glowing. The reader who sent the right line gets +1. Alone you team up with **Gizmo**, a computer partner who takes every other turn holding the device and reads the book for you on yours. Fuse 78 s, clock 90 s. Test: `tests/defuse-together.test.js` (tap-only team wins at 1-4 players, a reader's Send only works after the call, Gizmo's turns).

**Two Truths, One Goblin** (`two-truths-one-goblin`). Rated "unplayable". The claims were facts about the Teller themselves (letters in their name, how many times they had been the Teller), which nobody could check, and the Teller had to plant, re-word and re-order cards before anyone could guess. Rebuilt around one idea: **look at the prize stall, then spot the lie**. A stall with three shelves of prizes is shown for 6-8 s, then covered; the Goblin makes three claims about it ("There were two 🥁 drums", "A ⭐ star was on the bottom shelf", "There was no 🧸 teddy at all"), two true and one false; tap the lie. With friends, one player a round is the Goblin and taps which of two lies to plant (one tap); alone, **Fib the Goblin** plants them and scores when it fools you. Every claim is checked against the stall by a test. Test: `tests/two-truths-one-goblin.test.js`.

**Storm Shelter** (`storm-shelter`). Rated "confusing" + "controls", and the average game lasted 18 s of its 75: the shelter fell in the third beat. Five-second beats with the full wind from the first beat left a new team no time to read a card, and solo asked for two cards a beat. Now beats are 7 s, the wind builds up over the first three beats, meters start at 7, everyone (solo too) plays one card a beat (tap another to switch), cards that cover the incoming hit wear a green **covers it** tag, and a solo player has **Bramble**, a computer shelter-mate who plays a card after seeing yours. Wind re-tuned so a team that covers the hits nearly always survives and a random one rarely does. Test: `tests/storm-shelter.test.js` (incl. "nobody playing still lasts past beat 3").

**Portal Routing** (`portal-routing`). Rated "confusing", "too easy" and "unfair". Gates were split between owners, so some players had nothing to tap while one did everything, the full trail made each stage a single flip-until-green, and everyone got the same score whatever they did. Now it is a **race**: everyone gets the same ten boards on their own phone, every gate is theirs, and the first to roll their marble home moves on; score = boards cleared (ties to whoever got there first). On normal and hard the glowing trail stops at the next portal (with a "?" in the portal's colour) so you work out where it comes out; on easy it shows the whole way. Alone you race **Pip**, a computer racer who flips one gate at a time at a steady pace (about 4.5 / 5.4 / 6.8 boards a minute on easy / normal / hard). Test: `tests/portal-routing.test.js`.

**Safecracker.** Rated unfair, confusing and long: it was a code-breaking puzzle (guess a code, read "right / moved" counts, limited tries, jams, a once-a-safe LISTEN shortcut that cost points and seconds, a first-to-open bonus). Now it has one idea: turn the dial with big ◀ ▶ buttons (hold to keep turning, ±5 jumps) until the lamp goes from Cold to Warm to Hot to CLICK!, then press SET; three numbers open a safe and the most safes in 50 s wins. A wrong SET jams the dial for a second. Every player's numbers are the same distances apart (shared turns, different starting point), so everyone has the same dialling to do but no two phones show the same numbers. Alone you race Nimble Nell, whose speed follows the difficulty.

**Odd One Out.** Flagged buggy. Two real bugs: a quick second tap on the grid you had just solved (the next grid draws 120 ms later) was judged against the NEW grid and froze you for a "wrong" tap; and a correct tap that reached the server a moment before its own lockout ended was dropped without a word, leaving the phone a grid ahead of the server so every later tap was ignored. Each tap is now tied to its grid, the server allows 0.35 s for the trip, and a phone that is out of step is told where it really is at once. Alone you now race Spotty Sue (CPU) through the same grids.

**Mole Mallet.** Thumbs down and last in its group. The mallet also bonked PLAYERS dizzy, so the lawn turned into a brawl where whoever got bopped stood still while their mole ducked away, and brown moles lasted 1.5-2.3 s, about the time it takes to run two holes over. Player bonks are gone (one idea: bonk the moles, not the bombs), moles stay up 2.0-2.8 s, more pop up with more players, and alone you share the lawn with Gardener Gus (CPU, a dwarf with a green mallet) who goes for the same moles and never bonks a bomb.

**Monster Makeover.** Rated confusing and short. The card asked for wishes AND a style (cute / spooky / fancy) scored as "3 pieces in the style = +1 star, 5 = +2", every part carried style badges, each player got a different random tray and the dressing clock was 24-32 s. Now it is wishes only: everyone gets the same tray with every part, each wish met is a star, and the first to press DONE with every wish ticked wins the Quick ribbon (+1); the vote (3+ players) stays. The dressing clock is 36-40 s, the wish tabs carry a ★ and the next unmet wish opens by itself. Alone you race Stylist Stitch (CPU) for the ribbon.

**Tiptoe Tiger** (`tiptoe-tiger`). What was wrong: the first bell ended the whole game, and a careful player rang it in about 20 s, so most games stopped a quarter of the way through the 75 s clock (the live average was 21 s) and felt broken. A roared player could also land on the start line and walk on while the tiger was still looking. Alone there was nobody to race. What changed: each bell is now one point. Everyone walks back to the start, and each round the tiger gets a little quicker and fakes out more often. The first to ring 3 bells wins; if time runs out, most bells wins, and distance up the field breaks a tie. A roared player waits until the tiger sings again. Alone you race Pip, a computer player who sometimes reacts too slowly to stop. The status pill shows your bells (and Pip's). Tests: `tests/tiptoe-tiger.test.js`.

**Laser Limbo** (`laser-limbo`). What was wrong: the single DODGE button still had a 0.4 s window that the server judged. On a phone a beat behind, you pressed when it said HOP NOW! and got zapped anyway, and an early press hopped and landed before the beam arrived. A spinner's line runs through the middle of the stage, and solo games started you there, so a low spinner was impossible to clear. What changed: the game now holds an early press for you. Press at any point in the last second (the label over your head says PRESS) and the hop goes off at the right moment. A duck stays down until the beam has passed, and pressing while crouched hops the low beam that comes next. The middle is now a solid hub, so nobody can stand on a spinner's pivot. Alone, Sparky (a computer player) dodges beside you and sometimes fluffs one. Tests: `tests/laser-limbo.test.js`.

**Firefly Catch** (`firefly-catch`). What was wrong: fireflies ran away from 2.4 m but the net only reached 2.0 m, so walking up to one pushed it just out of reach and the swing missed every time. The aim help only turned you toward a fly that was already roughly in front of you. Fireflies drifted into bushes, where no net could reach them. Shaking a bush needed a second button. What changed: one button. Fireflies now start to run only once you are inside the net's reach, the aim help turns you to the nearest firefly in any direction, fireflies keep out of bushes, and swinging next to a glowing bush shakes it. Alone you race Wren, a computer player with her own net (her score replaces the old medal targets). Tests: `tests/firefly-catch.test.js`.

**Pillow Fight** (`pillow-fight`). What was wrong: the bed had no wall. Your phone predicts your own walking with the arena rules, so it let you walk off the edge and hover over the rug until the server pulled you back. That rubber-banding happened at every edge, which is exactly where a pillow fight happens. What changed: the arena wall now stands exactly at the bed's edge, so walking and hopping stop there on both the phone and the server. A player who has just been bopped slides with no wall and can still go over. A falling player is frozen for the phone, so it stops guessing. Alone, the sleepwalkers are the computer players. Tests: `tests/pillow-fight.test.js`.

**Meteor Dash** — *Was:* last one standing, with a blast that threw you about 5 m, often into the hole it had just made. Even a bot that dodged every ring was out in about 5 s, and in a two-player match the first fall ended the game for both (live average 7 s of 60, "confusing"). *Now:* one idea, "stay on the island": every second you stand on it is a point. A fall into the lava costs 3 s, then you pop back up on a safe tile inside a gold shield ring. Everyone plays the whole minute. Blasts are softer, holes crust over after 10 s, and the edge crumbles to a small middle by the end. A goal line shows at the start. Alone you race Cinder Sam, a computer fairgoer whose noticing, pace and missed rings follow the difficulty. `steer()` in sim.js drives both him and the test bot. Test: `tests/meteor-dash.test.js` covers that a fall no longer ends the game, that holes heal, and that a dodging bot beats easy Sam while standing still loses.

**Kitchen Catastrophe** — *Was:* each counter belongs to one player, so when a player dropped out (the live data shows one drop-out) their counters stayed locked and every order needing them could never be finished ("buggy"). One wrong part also wiped the whole tray, queued orders ran out while you could not work on them yet, and two customers could stand on one spot. Everyone heard the "wrong counter" sound when anyone pressed at someone else's counter. *Now:* Chef Crumb, a computer cook, takes over the counters of anyone with no input for 3 s and hands them back when they return. Alone, the counters are split between you and him, so it is still a team game. A part that is not next is handed back ("Not yet! Cup goes on first") and costs the order 2 s; the tray is kept. Only the front order counts down at full speed. Customers shuffle up when one is served. Test: `tests/kitchen-catastrophe.test.js` covers that a team with a dropped player still wins with Chef Crumb, that counters come back, the tray rule and the queue rule.

**Fair Darts** — *Was ("buggy"):* a phone whose clock had slipped more than 1 s behind the server had its throw thrown away in silence. The dart flew on screen, then vanished and the dart count went back. Each player also had their own random aim wobble, so one could simply be luckier. *Now:* a late throw counts at the oldest allowed moment (2 s), everyone throws at the same nine aim paths, and alone you play Dead-Eye Dot, a computer darts player in the chip row. The end line says who won. Test: `tests/fair-darts.test.js` covers that a 3.5 s-late dart counts, that paths are equal, and that a sharp bot beats easy Dot while blind throwing loses.

**Mini Golf** — *Was ("buggy", Golf mode only):* the aim line was a row of 5 cm dots. With the whole hole on a phone screen it was nearly invisible, so you could not tell where a putt would go. There was no one to play alone against. *Now:* the aim dots are 2.4 times bigger (an opt-in `aimDot` option in `golf-view.js`; Putt Party and the others are unchanged). Alone you play each hole against Par Pete, a see-through ghost ball that never knocks yours. He putts with the real physics and measures distance by the path round the walls, not in a straight line (straight-line distance sent him up the U's dead end). His look-ahead is spread over server ticks, and his strokes show in the hole pill. Test: `tests/mini-golf.test.js` covers that Pete holes all 18 within budget with no slow ticks, and the path-distance check on the U.

## Expansion 1, M5: new games (2026-11-07)

Ten new all-season minigames built after studying the top of the 2026-11-07 ratings (Pin the Tail, Bumper Bash, Costume Catwalk, Apple Bobbing, Jellybean Jar, Dragon's Weak Spot): one simple verb, silly physics or a funny reveal, short, big phone controls. Mix: four arena games with silly physics (one of them the team game), two judge-and-vote games, two guessing games, two co-op bosses on the boss kit. Every one has a `cpu.js` (room CPUs, built on `cpu-kit.js`; checked with `tools/cpu-bench.mjs`), a tag row in `js/games/tags.js`, a test file, and was looked at on a 402x684 phone. UI games have a bot in `tests/helpers.js` `UI_BOTS`. No card pictures yet (`assets/art/card-<id>.webp`), so their vote/intro cards show without art.

**Bouncy Castle** (`bouncy-castle`, arena). A raised striped bouncy floor with puffy turrets and no walls. A = BIG BOUNCE: where you land the floor heaves and everyone standing within 2.7 m is flung away (harder the closer they are); B = a short belly bump. Fly off the edge and you flop onto the lawn (-1, never below 0) and bounce back on 1.8 s later; whoever flung or bumped you in the last 3 s gets +3. Being in the air when someone lands keeps you safe, so a well-timed hop is a dodge. The last 15 s are MEGA BOUNCE (landings 30% bigger). Alone or with two, bop-bag clowns wobble about to be bounced off too. Bodies' heights come from the sim (`b.y`), and a fallen player's body sits on the grass below the castle (y -0.9). Test: `tests/bouncy-castle.test.js`.

**Seesaw Shove** (`seesaw-shove`, arena). One long waxed plank on a barrel over a duck pond. The sim owns the tilt: torque from everyone standing on it (plus barrels and a seagull that lands on one end every ~11 s) springs the plank toward an angle up to 18°, and everyone on it slides downhill (extra velocity after `stepBody`, which the phone's prediction catches up with like any knock-back). Each body's height on the slope is the sim's (`plankY`), so every screen draws the same slope; a little seesaw in the HUD pill tips with it and arrows glow on the low side. +1 every 2 s on the plank, +3 for shoving someone in (A); B hops (no sliding in the air, barrels roll under you). A plank end that swings up fast catapults whoever is on it toward the middle. Test: `tests/seesaw-shove.test.js`.

**Candy Floss Frenzy** (`candy-floss`, arena). The machine in the middle spits floss puffs that drift and bounce off the fence; walk into one and your cloud grows (it visibly swells on your stick; 6+ and you carry it at 72% speed). A = bonk the one in front: half their floss flies off as puffs anyone can grab. Bank at your own striped tub at the edge. Score = banked + held at the bell; gold puffs are 3; the last 15 s are a sugar rush (twice the puffs). Test: `tests/candy-floss.test.js`.

**Merry-Go-Guess** (`merry-go-guess`, ui). A top-down merry-go-round with one golden horse; it turns for 4.2 s with the lights on and the horse passes the bell, then the lights go out and you ring when you think it is passing again (1 or 2 more laps). Rounds: steady, fast (2 laps), slowing down, speeding up (2 laps), slow. Up to 10 points by how close (`slackMs` = 0.65 s + 0.09 s per second of wait), +3 for the closest ring. The ride's numbers (start, speed, change) are in the state because that is what everyone watches; the answer is not, and the clock is left out of the state in the dark (it runs out answer + 2.2 s later, which would give it away). A phone's ring carries its own time since the lights went out, kept within 0.7 s of the server's (`judgeMs`). Planned rounds re-roll until the wait is 1.3-8 s. Test: `tests/merry-go-guess.test.js` (300 seeds of plans land on the bell, nothing leaked, worst-case game fits the clock).

**Funhouse Mirrors** (`funhouse-mirrors`, ui, vote). Each player gets ANOTHER player's portrait (solo: your own) in a wavy mirror and warps it with seven big - / + controls: Tall, Wide, Bulge (the face is cut in three slices so the middle swells or pinches), Twist, Wobble, Tint and a hand-drawn SVG prop (moustache, glasses, party hat, clown nose, bow tie, unibrow, star shades). CSS transforms only; every value is a small integer the server validates. The reveal wobbles each mirror in big beside the plain face, then everyone votes (not their own); who made which stays hidden until the reveal. 3 points a vote, +1 for a finished mirror, +1 for the silliest; solo scores the silliness (0-18). Test: `tests/funhouse-mirrors.test.js`.

**Mystic Fortunes** (`mystic-fortunes`, ui, vote, no typing). You fill in a friend's fortune: tap a blank, then one of six cards for it. 16 templates with 2-3 blanks, 44-45 original cards for each of four blank kinds. Mystic Mabel's mood (food, animals, fancy, messy, music) shows from the start and every hand holds at least two ★ cards that suit it. A crystal ball reads each fortune with the cards flipping in, then everyone votes. 3 a vote, +1 for filling every blank yourself, +2 for Mabel's favourite; solo: 2 per blank + 3 per ★ card (out of 15). Test: `tests/mystic-fortunes.test.js`.

**Tip the Scales** (`tip-the-scales`, ui, estimating). How many farm ducks (1.5 kg each) balance a mystery thing? 33 things, one per size band from small to huge, with a hint comparison chosen so it never gives the answer away; icons are Font Awesome Pro generated into `icons.js`. Guess with a log-scale slider plus 5% - / + nudges and OK. The reveal rains ducks onto the other pan with a counter until the beam levels, every guess on a meter. Up to 10 points by ratio (double and half count the same), +3 within 10%, +4 for the closest. Four rounds. Test: `tests/tip-the-scales.test.js`.

**Wind-Up Bear** (`windup-bear`, co-op boss on the boss kit). A giant prize teddy chases its "favourite" (the player nearest its nose: a heart balloon and a pink ring). It telegraphs a belly-flop ring, a paw-swipe wedge, a spin (from its third move) and a sit-down ring behind it. A in the gold wedge behind it cranks its wind-up key; crank fast enough and it goes floppy, when every A next to it does double damage. B is a roll that dodges hits. It is dizzy after a swipe or a spin, which is how one player alone gets behind it. Team hearts as in Dragon's Weak Spot. Test: `tests/windup-bear.test.js`.

**Balloon Baron** (`balloon-baron`, co-op boss on the boss kit). Walk into a dart bucket for darts (3 at most); A throws one, snapping toward the nearest balloon in front (`aimHelp`). Pop all his crown balloons and he goes flat: B jumps on him for big stomps. He comes back with one more balloon each time. Attacks: landing rings (never landing so close to a corner that there is no way out), a puff-of-air wedge, confetti-cannon rings from the third bounce. Test: `tests/balloon-baron.test.js`.

**Big Ball Bop** (`big-ball-bop`, team arena). A giant floaty beach ball and a goal at each end; teams are seat % 2 (red + green shoot right, blue + pink left). A next to the ball is a big bop, away from it a lunge that knocks over whoever is in front; B hops (and heads the ball). Pushes on the ball are summed before they are applied, so the order players are listed in never decides a shove (it did: 84-31 in a 1v1), and two players shoving from opposite sides squeeze it up into the air. Goalie Gus keeps goal for the short side with 3 players and is the rival alone (`meta.rival: true`; with Rival when alone off you shoot at an empty goal); he slaps at most once every 0.8 s. Everyone's score is their team's goals, so teammates always share a group. Test: `tests/big-ball-bop.test.js`.

CPU bench (2 players unless noted; competitive = share of games won against a Normal player, co-op = team success): Bouncy Castle 0.13 / 0.63 / 0.67, Seesaw Shove 0.17 / 0.63 / 0.75, Candy Floss 0.00 / 0.42 / 1.00, Merry-Go-Guess 0.00 / 0.31 / 0.78, Funhouse Mirrors 0.22 / 0.46 / 0.71, Mystic Fortunes 0.20 / 0.60 / 0.75, Tip the Scales 0.20 / 0.41 / 0.68, Big Ball Bop 0.00 / 0.40 / 0.95 (a small skill gap snowballs in 1v1); Wind-Up Bear success 0.05 / 0.80 / 1.00 (Normal alone 0.80), Balloon Baron 0.80 / 1.00 / 1.00 (Normal alone 0.85).

## Story Night (Expansion 1, M8, 2026-11-07)

The design doc's "RPG one-shot" as a main mode: a short story adventure for 1-4 players (CPU fairgoers welcome) where
choices and minigame results are remembered and called back later ("After Mabel outran the clockwork guard, …").
Lobby: mode **Story Night**, a **Story** row (Surprise me + the 5 arcs, option `arc`) and **Length** Short / Normal /
Long = 3 / 4 / 5 beats (option `rounds`), each with its minutes from the real timers (about 7 / 9 / 11 minutes).

- **How a story runs** (`js/sim/story.js`, pure): hook (a choice, no minigame) → beats, each a **scene card** where the
  leader picks for the party (`who: active`) or everyone votes (`who: vote`), the choice's outcome, then a minigame
  **encounter**; its winner (or loser) can lead the next beat (`lead`), its result picks the outcome text and flags →
  **interludes** (a quick choice, no minigame; arc ones + `common.json` ones) between beats → the **climax** (a co-op
  boss, `kinds: ["boss"], coop: true`, or a competitive final) → the **epilogue**: how it ended, a Hero of the Night,
  a fun title for everyone (`common.json` `titles`, by stat: stars, encounters won, times led, choice moods, last
  places, fallbacks) and each player's last two deeds. Beats are drawn by act (1 → 2 → 3), weighted, never twice, and
  must pass their `requires` / `not` flags, so two runs of one arc differ.
- **Memory and callbacks:** every choice / encounter with a `deed` is remembered (`{ who, deed, tags }`, the name as it
  was then through `safeName`: no braces or tags, 16 characters). A card's `callbacks` (by tag) — or, with a 60% chance,
  a general line from `common.json` `recall` — call back ONLY a memory recorded earlier in this story; a card is at most
  3 lines. A deed may name the cast ("caught {prize}"), never a player.
- **Text** (`js/sim/story-text.js`, our own 20-line template, not Lingo — Lingo's dictionary + dark tone is more than a
  card needs): `{hero} {winner} {loser} {villain} {ally} {place} {prize} {who} {deed}`; text = a line, a list of lines,
  or `{ "any": [alt, alt] }`. One pass, so a player called "{villain}" stays that; a line whose placeholder has no value
  (a `{loser}` line with one player) is dropped, never printed with a hole.
- **On the room's clock** (`js/sim/story-run.js`): phase `story` with `{ card, votes, ready }`; a choice card waits 15 s
  (then picks), a CPU leader answers after 1.5-3.5 s, a leader whose phone has gone after 1.2 s; votes: people first,
  CPUs only break a tie; a card to read ends when every person taps Next. Phones answer with the messages they already
  had: `vote {i}` and `skip`. Updates go out as `{ t: 'sv', votes, ready, pick }`. Encounters pick a minigame from the
  room's own list (`gamesFor`: the host's pool, the season, CPU seats, rivals), not played yet in this story, matching
  the hook's `prefer` / `kinds` / `coop`. The room's results card shows **stars** (the marathon's 4/3/2/1, co-op 3/1);
  choices and outcomes add their own stars; stars are the match points, so coins are paid as in other modes.
- **room.js hooks** (all marked `M8`): `OPTS.mode` gains `story`, `OPTS.arc`; `startMatch` makes the run; `nextRound`
  hands over to it; `tick` case `story`; `message` sends `vote` / `skip` to it in phase `story`; `endGame` gives it the
  result; `finish` adds `story` (the epilogue) to the final message; `timeLeft` and the lobby `est.story` come from it.
  The server loads `data/story/` with `js/sim/story-data.js` (a missing arc file is skipped, never a crash).
- **Screens** (`js/client/story.js`, `css/story.css`): the card over the 3D line-up (people who just earned stars cheer,
  the leader stands ready), a big title, 1-3 big lines (a callback line in a warm box), big choice buttons with a mood
  icon and voters' dots, the timer, Next; the epilogue card; one line on the final screen; the score bar counts ★ and the
  clock says "Chapter 2 of 5". A TV shows the same card larger.
- **Data** `data/story/`: `index.json` (the arcs, = `STORY_ARCS`), `common.json` (recall lines, fallback lines,
  interludes, titles), `arcs/<id>.json`: `{ id, title, blurb, icon, cast: { villain, ally, place, prize: [names] },
  hooks, beats (with act 1-3), interludes, climax, epilogue: { win, lose, lines: [{ requires, text }] } }`. An event:
  `{ id, weight, act, requires, not, title, text, callbacks: [{ tags, text }], extra: [{ requires, text }], who,
  choices: [{ label, mood, stars, party, flags, unflags, requires, deed: { text, tags, party }, text, game }], game }`;
  a game hook: `{ kinds, prefer, coop, intro, lead, win: { text, stars, flags, deed }, lose: {…} }` (competitive: `win`
  names `{winner}`, `lose` is a line about the last place naming `{loser}`; co-op: success / failure for everyone).
- **The 5 arcs** (original names): 🎠 **The Runaway Carousel** (Captain Clank's clockwork horses), 🪞 **The Haunted Hall
  of Mirrors** (reflections swapping places; the Mirror Marquis), 🦄 **The Lost Prize Pony** (the giant plush from the
  top shelf; Sneaky Sid), 🎈 **The Great Balloon Getaway** (Captain Gusty's runaway balloon), 🎪 **The Midnight Big Top**
  (a midnight circus with no ringmaster; the Shadow Juggler). Each: 2 hooks, 10 beats over three acts, 2 interludes,
  2 climaxes, 3 cast picks per role, flag-driven extras and epilogue lines, 7-10 callbacks.
- **Tests:** `tests/story.test.js` (every arc linted: placeholders only where they may be, every beat/climax path leads
  to a minigame, line and button lengths, flags needed are set, banned words; 600 random stories per arc for 1-4
  players with and without CPUs and awkward names: every choice of every event played to the end, both endings,
  callbacks only from earlier memories, no `{` left, 1-3 lines a card, titles unique), `tests/story-room.test.js` (whole
  bot matches 1-4 players, 1 person + 3 CPUs, a phone that never answers, a drop + rejoin mid-story, the clock, no story
  data), `tests/story.spec.js` (402x684 phone + TV: lobby rows, a real scene card and its outcome, the epilogue and the
  final screen; screenshots `tests/shots/m8-story-*.png`).
- **Not done / to decide:** the design doc's figure was 15-20 minutes; with one minigame a beat the real timers say 7-11
  minutes (Long = 5 beats). A longer story needs more minigames per beat or an "Epic" length — easy to add (`planFor`),
  left for the owner since M2 found long matches are the ones people leave.

## Fair Pass (Expansion 1, M7, 2026-11-07)

Live numbers: costume buying was almost nil (≈10 purchases in 30 days) — nothing to work toward between matches. The
Fair Pass is a power-neutral progression layer: a **sticker book**, a **fairgoer level** and a **daily challenge**.
Nothing in it changes how anyone plays; the rewards are costumes, name-plate colours and coins (which only buy costumes).

- **Sticker book** (`data/stickers.json`, 52 stickers in 9 groups: Getting started, Keep playing, Try everything,
  Together, On the board, Ways to play, Secret, Winter Fair, Halloween). Each row: `id`, `name`, `pic` (an emoji),
  `how` (the hint), `group`, `rule`, optional `hidden` (shown as "?" until earned) and `season` (only earnable while that
  holiday is on, `js/shared/seasons.js` ids). A rule is `{ stat, n }` — a lifetime count — or `{ match, n }` — a value
  inside one match (most tickets held at once, ribbons, minigames won, people playing). Every stat and who writes it is
  listed at the top of `js/sim/pass.js`; they come only from what the room really records: board fx events (jackpot,
  Hall of Mirrors swap, wheel spin, ribbon bought, duck pond, dice duel won, cannon, High Striker bell, mud, shell game,
  both sharing), each minigame's result (played, won, won per kind from `js/games/tags.js`, team-up win, boss beaten as
  a team, placed above a Tricky CPU) and the final standings (match finished / won / won in teams, per mode, Quick
  Match, Play again). "Different games played" and "games rated" are read from the profile's My games list.
- **Fairgoer level** (`data/pass.json`): XP per minigame played (10) and won (+10), scaled down for very short games
  (`seconds / 45`, never below 0.3), +40 a finished match, +20 a match won, +15 a sticker, +25 the daily challenge.
  Level L→L+1 costs `60 + 20·(L−1)` XP, top level 40 (a typical evening is about two levels for a newcomer). The
  `rewards` table unlocks 8 Fair Pass costumes (`cosmetics.json` rows with `pass: <level>`, price 0 but never free and
  never sold — `profiles.buy` refuses them, the shop shows "🎟️ Lv N"), 9 name-plate colours (`plates`) and coins. A
  player's level sits as a small yellow badge on the face of their chip (lobby, board strip, results, final), and the
  chosen plate colours the name (`badge` → the room's `pub()` adds `lv` / `plate`; CPUs have neither).
- **Daily challenge** (`pass.json` `daily`, 14 small goals): picked from the UTC date by a hash (`dailyFor`), the same
  for everyone that day and never the same two days running. Progress counts only what happens on that day; finishing
  pays its coins + 25 XP once (`pass.daily.done`). Shown on the title's Fair Pass button and the Fair Pass screen.
- **Where it lives:** `p.pass = { v, xp, st, got, daily, plate }` on the profile (`js/sim/profiles.js`), so a guest keeps
  it under their token and a signed-in player under `acct:<id>` — and a guest's first sign-in moves it with the rest of
  the profile. `profiles.progress(token, delta, { season })` applies what happened (`applyProgress` in `pass.js`, pure);
  `view()` carries `pass` (passView: level, XP into the level, stickers, stats for the "3/10" hints, today's challenge,
  plate). Without `passData` (older tools/tests) it is all off. The server reads `data/pass.json` + `data/stickers.json`.
- **Room hooks** (tiny, in `room.js`): `createPassMatch` is made at the start of a match; `noteBoard` hands it every
  board event, `endGame` each minigame result, `finish` the standings. It sends the person (never a CPU or the big
  screen) a `{ t: 'pass', stickers, levelUp, rewards, daily, view, coinsNow }` message when something happened; the last
  one of a match has `final: true` and `match` (the stickers won in it).
- **On the phone** (`js/client/pass.js`, `css/pass.css`): the **Fair Pass screen** from the title's Fair Pass button,
  the ☰ menu, the final screen's block and the shop — level + bar, today's challenge, name colours (locked ones say
  their level), the sticker book (earned in colour, others grey with the hint on tap and "3/10" progress, secret ones
  "?", holiday ones dashed out of season), and what the next five levels unlock. The modal scrolls, never a box inside
  it (a scrolling box blanks the 3D canvas). A **pop-up** (one at a time, ~2.8 s, top-middle under the score bar,
  `pointer-events: none`) for each sticker, level and finished daily; the **final screen** gets its own Fair Pass block
  (inserted above Play again; the M2 card is untouched).
- **Message:** `plate { id }` — wear a name-plate colour the pass has reached (refused below its level).
- Tests: `tests/pass.test.js` (node: every sticker earned by its recorded events on exactly the nth and told once,
  holiday stickers only in season, people vs CPUs, CPUs earn nothing, the XP curve + short-game scaling + reward table,
  level-up coins/costumes/plates, the daily seeding + paid once a day + next day resets, save/restart/sign-in move, a
  full bot match through the real hub and room earns what it really happened to give, the plate on the chip) and
  `tests/pass.spec.js` (Playwright at 402x684: the title button, the screen with no inner scroller, a real minigame's
  "First Ride" pop-up clear of the bar and buttons, the final block, the book in colour afterwards; shots in
  `tests/shots/m7-*.png`).

## Learn by doing (Expansion 1, M3, 2026-11-07)

"Confusing" and "controls" were the most common thumbs-down reasons in the 2026-11-07 ratings. Three answers: you can
play a game before it counts, every game says what it is in two short lines with pictures of its controls, and a few
comfort settings.

- **Practice in the intro** (`js/client/practice.js`, `js/client/learn.js`, pure half `js/shared/practice-rules.js`).
  While the intro card is up, each player's phone runs **its own copy of the minigame**: the game's own `sim.js` (pure,
  already loaded by the browser for the view) and its own `view.js`, through the same `createPlay()` a real game uses,
  with a local stand-in for the network. It is the solo version (only you, plus the game's own computer rival if it has
  one) on Easy. **Nothing is sent to the server**, so nothing in practice can touch a score, a ticket or another phone;
  when the copy ends it starts again. The card opens as before but with a green "Practice now: your controls already
  work. Nothing counts." row and **Try it ▸**; Try it (or moving / pressing with a keyboard or pad) shrinks the card to
  a slim bar at the top (**PRACTICE — nothing counts**, the countdown, **Rules**, **I'm ready**) and the practice game
  sits under it. The open card sits above the controls (`z-index`), so its buttons are never under the stick zone.
  **Ready ends it**: "I'm ready" (or 2.5 s before the intro runs out, or the game starting) frees the copy and builds the
  real game behind the card exactly as before; the room's rule is unchanged (starts 0.4 s after every person is ready).
  A screen that only watches (TV, spectators) never practises, nor does a phone rejoining mid-game.
- **Hints**: a ghost thumb circling on the stick, then a pulsing ring on the big button (and the small one), each
  labelled with its words from the controls line, until you have used it; on a screen game a pointing finger at the
  first thing on the screen that can be tapped; on a keyboard the key strip pulses. Labels near a screen edge hang inward.
- **Which games get full practice**: all 147 (`tests/practice.test.js` builds every game's solo practice copy and plays
  it to the end with the game's CPU or a wandering stick, no errors). **The lighter version** exists as a fallback only:
  if a copy cannot load or throws, the real game is built behind the card as before and the controls panel is live
  (the buttons light up, an arrow in the arena follows the stick, nothing moves) — no game uses it today.
  Device setting **Practice in the intro** turns practice off (the old card only).
- **How-to audit** (`js/games/howto.js`, grammar + checks in `js/games/howto-kit.js`). Every game has ONE goal line
  (≤ 60 characters) and ONE controls line (≤ 70 characters of words) written against what its rules really do (the
  sim, not the old text). Controls lines are segments of a token + words: `[stick] walk to paint · [A] grab a paint
  bomb`; tokens `[stick] [A] [B] [tap] [drag] [hold] [type]` are drawn as pictures of the real controls (the stick, the
  big yellow button with ITS label, the small white one; on a keyboard the keys WASD / Space / E, on a pad A / B). The
  intro card shows the goal line big, the controls line under it, and the old blurb + rule lines folded under **More
  rules**. Five old rule lines were wrong and were fixed in their `sim.js` meta: **crane-claw** ("five grabs" — four on
  hard), **fairway-golf** ("B changes the club" — the phone taps the club, there is no B), **monster-makeover** (the
  vote is 3+ players only), **net-gains** (any catch banks at your dock, not only a full net), **pin-the-tail** (every
  pin scores by closeness; the closest gets +3). `tests/howto.test.js`: every game has a row, within the limits, every
  `[A]`/`[B]`/`[stick]` exists in the game's control layout, an arena game names every control it shows, a screen game
  says what to tap. **A new game adds its row to howto.js** (until then the card builds one from its meta).
- **Comfort settings** (`js/client/comfort.js`, `css/learn.css`; ⚙️ Comfort on the title screen and in the ☰ menu),
  saved on the device: **Bigger text** (the room's cards and sheets, score chips, name tags and screen games' words
  are drawn larger — CSS `zoom` on panels, never on the 3D layer), **Less motion** (on by default when the phone asks
  for reduced motion: `js/client/juice.js` skips screen shakes and flashes, the stage camera eases at half speed, the
  bats / snowfall / confetti / camera-flash layers are hidden, and the room's own screens stop bouncing — animations
  INSIDE a minigame are left alone because there an animation can be the game, e.g. a wobbling mirror), **Practice in
  the intro**. **Longer timers** belong to the room: the host's lobby row **Timers: Normal / Relaxed** (`opts.timers`,
  `RELAXED` = 1.6 in `room.js`) stretches the vote, the intro (so practice too), results, bonus ribbons, the board's
  roll / crossroads / bulletin (`createBoardMatch({ slow })`) and Story Night's cards (`createStoryRun` `slow`). A
  minigame's own clock and the board's timed live events are never stretched; the lobby's minute estimates include it.
- Tests: `tests/practice.test.js`, `tests/howto.test.js`, `tests/comfort.test.js` (node); `tests/learn.spec.js`
  (Playwright, 402x684 + 360 wide: the card's lines and pictures, practising Paint Panic with keys and the stick
  without the room noticing, Ready → the real game, Trapdoor Treasury's finger, Balloon Stampede's ghost thumb and A
  ring, the lighter version, the comfort sheet saved across a reload, a Relaxed 40 s intro with big text at 360 px).

## What worked / what didn't

- **Round 4 (2026-10-21):** the lobby on a phone could not reach "Change look"/"Costumes" — the join-code box was pinned
  over the panel and the panel was stacked with `align-content: end`, which pushes overflow off the TOP where no scroll
  reaches. The lobby is a flex column with an auto margin now, and the code box folds to one line (remembered).
- **Board art vs spaces (bug report #1):** the backdrop was painted separately from the formula-laid spaces, so they
  never lined up. Fix: draw the board's own loop as a guide picture, have Codex paint the fairground over it, then
  `tools/fit-board.py` slides each space sideways onto the middle of the painted path (`data/boards/fairground-fit.json`).
- Characters are Chibi 2.5 (Thousandvale's `createTvBody`); the look editor shows the 2.5 extras.
- The browser loads `js/games/metas.js` (generated, meta only) instead of every game's rules.

- The lens-shift camera (`stage.js solve()`) is what made one scene readable on a 1280×720 TV and a 393×852 phone:
  fit the rectangle into the free part of the screen, then slide the picture, so the angle never changes.
- **A scrolling panel inside the page blanks the WebGL canvas behind it in Chromium on phones** (the area above the
  panel showed the page background). Panels never scroll on their own; the screen layer scrolls. Written into the
  minigame contract.
- The page asked the server hello before it had loaded its data, so the reply could arrive before anything listened:
  handlers registered late now replay the last welcome.

## QA pass (2026-11-16)

The playground's per-game QA pass (`tools/prepublish-check.sh tumblefair`; the game is now in `tools/qa-passed.json`):
- **game-lint, 43 → 0.** 37 browser `title=` tooltips became the shared styled tooltip (`data-tip`, `shared/tooltip.js`
  installed once in `js/client/main.js`, coloured in the fair's ink/sun via `--tip-*` in `css/tumblefair.css`) — the
  ☰/QR/!/💬 corner buttons, lobby buttons, board item cards, CPU tags, every minigame's player faces. The costume shop's
  `confirm()` is the shared in-game dialog (`shared/dialog.js` `ask`, themed with `--dlg-*`; a controller's B presses its
  Cancel). Cups and Ball had a local function named `prompt()` (renamed `doLine`). Caption Clash and Draw the Disaster
  read their JSON with import attributes (which kill Steam Deck browsers): now `js/shared/load-json.js` (file read on
  the server, fetch in the browser). "muster" is out of Word Relay's dictionary and on `tools/build-words.py`'s blocklist.
- **Screen walk:** `tests/walk.mjs` (needs the dev server on 8483) visits, on a desktop and a phone: title, look editor,
  costumes, the buy question, My games, Comfort, Find a game, Spectate, What's new, the report form, lobby (3 CPU
  fairgoers), ☰ menu, Fair Pass, minigame pool, big QR, chat, board, board turn, vote, Custom pick, intro, an arena game
  (Paint Panic), results, final standings, a phone-screen game (Tile Flip Race) and back to the title.
- **Fixed from the screenshots:** on a wide screen the title panel hid your character (only the hair showed) — the title
  now stands them to the left of the panel (`safeFor('home')`); the ✨ What's new button was white text on the bright
  stage — it has a dark backing now; a Custom-mode pick of 2-5 games sat stranded at the left of the screen — centred;
  Fair Pass sticker pop-ups landed on a minigame's score strip — they wait for the results now (`pass.js`, `pass.css`).
  In a minigame the 💬 chat button sat on the second row, over Tile Flip Race's CPU score — it joins the ☰/! corner row now
  and the shared score bar leaves room for three buttons (`games.css` `.scorebar` right: 110px); on a narrow phone a results
  row's score line ran under the face's CPU/level badges — indented clear of them.

## Tests

`npm test` here (node): `tests/room.test.js` plays whole matches with bot phones for 1–4 players in both modes,
reconnects, late joiners, host handover, the shop, input cleaning; one test file per minigame. Browser checks:
`tools/phone-check.mjs` (round 5: real touch drags on three phone sizes + a WebKit pass — the menus scroll and Start/Done are reachable; the iPhone lobby could not scroll because `#screen` had `pointer-events: none`, which WebKit will not scroll), `tools/look.mjs` (screenshots) and `tests/tumblefair.spec.js` (Playwright, run from the playground root under the lock).

## Not built yet (parked 2026-10-13 when the owner said "wrap up")

From the design document, deliberately left for a later round:
- **Main modes:** the RPG one-shot (story grammar, callbacks to who did what), branching paths. (Board, Marathon,
  Endless and Teams are built.)
- **Host settings in the lobby:** choosing the minigame pool (the server already accepts `opt pool`), vote shortlist
  size and difficulty are not on the lobby screen yet; only mode, rounds and teams are.
- ~~**Accessibility options:** low motion, adjustable timers, larger text.~~ — built 2026-11-07, see "Learn by doing (Expansion 1, M3)".
- ~~Accounts~~ — built 2026-10-23, see "Accounts (2026-10-23)".
- ~~**Bots** to fill empty seats~~ — built 2026-11-07, see "CPU Fairgoers (Expansion 1, M1)".
- **More boards** (one starter board), seasonal costumes, achievements (achievements done 2026-11-07 as the Fair Pass sticker book, Expansion 1 M7).
- Tuning after real play: Cannonball Catch's difficulty, Meteor Dash's pace, ticket and coin amounts.


## Project history (moved from playground CLAUDE.md, 2026-11-11)

This was the table row for this folder in `playground/CLAUDE.md`, kept word for word when that file was cut down to a short index. Newer notes belong in this README, not in CLAUDE.md.

**Tumblefair** (2026-10-13 →): a couch PARTY game for 2–4 players on phones (the owner's design doc: board game + voted minigames, persistent coins buy costumes, no runtime AI). One page for every device: a phone is a player (sees the game AND holds Thousandvale-style stick/buttons), a TV can join as the big screen. Own Node + ws server, rooms in memory, profiles in JSON: **public https://tumblefair.games.radgh.com/** on the RGS droplet since 2026-10-20 (`rgs update tumblefair`, `~/claude/docs/rgs.md`; the old Cloudflare quick tunnel is retired), LAN **stable :8480** (published copy, user unit `tumblefair`), **dev :8483** (`tumblefair-dev`). An invite link `…/prototypes/tumblefair/?code=ABCD` joins at once; a phone with no character is asked for a name + look first. Publish LAN: `prototypes/tumblefair/tools/publish-tumblefair.sh`; public: publish-stable + publish-pages, then `tools/deploy.sh update tumblefair` in the RGS repo. Chibi 2 avatars + `svgPortrait` faces; a minigame is `js/games/<id>/{sim,view}.js` — **read `docs/MINIGAMES.md` first**. Art made with Codex (`assets/inbox` PNG → `tools/art.sh` → `assets/art/*.webp`). Gotcha found: a scrolling panel inside the page blanks the WebGL canvas behind it on phones (Chromium) — never nest scrollers. **Round 4 (2026-10-21)**: 40 minigames (racing, side-scrolling brawler, toss-out, boxing, dress-up runway + every game on the design doc's 30-game list); other players drawn on the server's clock (`js/client/interp.js`; they were frozen ~90% of frames and 330-650 ms behind); the browser loads `js/games/metas.js` (run `tools/build-metas.mjs` after adding a game); Chibi 2.5; board spaces fitted to the painted path (`tools/fit-board.py`). **Round 5 (2026-10-22)**: 52 minigames (+12), a second board (Moonlit Pier; boards built from tables in `tools/build-board.mjs`, guide drawn by `fit-board.py --guide`), Fair Bulletins each round, duck pond / dice duel / bumper / ghost spaces, 27 wheel results, Bonus Ribbons phase, 35 written-out costumes (inline `outfit` objects in cosmetics.json), lobby difficulty + minigame picker, painted Trapdoor Treasury. Gotcha: two Codex jobs in the SAME folder swap each other's pictures — run one at a time. **Round 6 (2026-10-22) holidays**: `js/shared/seasons.js` is the one holiday table (Halloween Oct 1-31; Christmas planned); 5 Halloween-only minigames (`meta.season`), 11 reskins via `ctx.season`, 20 seasonal costumes (date-only), host Holidays option Auto/Halloween/Off — README "Holidays". **Round 7 (2026-10-22)**: players rate each minigame they played (👍/👎 + reasons + "Tell us more"), rooms report plays/votes/ratings to `<data>/insights/` (`server/insights.mjs`, read with `tools/insights-report.mjs`), Public lobbies + "Find a game", cookie-free page counts (`js/client/tally.js`, GA hook documented), big QR button — README "Ratings, public games and counts". **Round 8 (2026-10-22)**: 77 minigames (+20: 6 co-op/vs bosses on `js/games/boss-kit*.js`, 7 arena, 7 tap; 11 Halloween now) and 12 live reports — ☰ menu everywhere, Just watch / Play instead, Holidays "Holiday games only", tappable bulletin pill; traps: `:where(#game-ui .game) > *` (an id-weighted pointer-events rule let an invisible overlay eat every tap), InstancedMesh is never culled (three keeps the empty bounding sphere from count 0); real Halloween hats in avatar-3d chibi2-hats.js (pumpkin_head, witch_hat, candy_corn_hat, toadstool_cap, ghost_sheet, bolt_crown) — README "Round 8". **Round 9 (2026-10-23)**: live reports #13-#18 — a controller walks every menu (`js/client/padnav.js`, off while an arena game owns the pad), lobby option Moving: dice / Move cards (`board.js` `playCard`, mystery card from a rival), lobbies and empty rooms kept 5 min, look-editor pick-lists, Golem Smash rubblings + B jump/head-stomp — README "Round 9". **Round 10 (2026-10-24)**: Halloween mode box (replaces Holidays), Custom mode (host picks each game), Golf mode, board "first to X tickets", a top-rated vote slot + Favour, new 👍/👎 reasons, minigame kinds (`js/games/tags.js`) + filters, vote-kick, 25 s ready-up intro, My games (plays + likes), fixes for reports #19-#24 — README "Round 10". **Rounds 11-12 (2026-10-24)**: 127 minigames (+42: basketball, fair games, the owner's named list, 10 Halloween from the top-rated, memory games), board game with live events (dice duel, high striker, shell game, steal or share, tomato toss, fortune teller) + prize cards/toll/cannon, polish of top-rated + rework of downvoted games, ✨ New / 🔧 Updated badges (`js/games/fresh.js`), What's new (`shared/whats-new.js`, `data/changelog.json`), shared label declutter (`js/client/declutter.js`) — README "Round 11", "Round 12". **Fishing (2026-10-23)**: 85 minigames (+4: Reel Rumble — cast, hook, reel-tension fight; Pier Pressure — one-button fish-vs-junk timing, solo vs CPU Skipper Pebble; Net Gains — teams sweep a net between two holders, CPU deckhand fills a one-player team; Glimmer Ice — fish only seen when they glimmer, holes freeze over) on `js/games/fish-kit.js` (rules + reel fight) + `fish-species.js` (the fish table, Halloween names) + `fish-view.js` — README "Fishing". **Expansion 1 "The Fair Comes Alive" (2026-11-07, `docs/EXPANSION-1.md`)**: optional CPU fairgoers (`js/sim/cpu.js`, `js/games/cpu-kit.js`, a `cpu.js` per game — `tests/cpu-balance.test.js` fails without one; "Rival when alone" switch, `meta.rival`), Quick Match + time estimates + Play again + highlights (`js/sim/match-time.js`, `highlights.js`), practice in the intro + one-line how-to per game (`js/client/practice.js`, `js/games/howto.js` — a new game needs a row) + Comfort settings, 16 reworked + 10 new games, Winter Fair season Dec 1–Jan 6 (`?holiday=winter` previews), Fair Pass (`js/sim/pass.js`, `data/stickers.json`), Story Night mode (`js/sim/story*.js`, `data/story/`). **Accounts (2026-10-23)**: optional games.radgh.com sign-in (title, ☰, look editor); a ticket in `hello`/`account` is redeemed server-side (`server/rgs.mjs`) and the profile becomes `acct:<user id>` (guest moved on first sign-in, else kept); admin feed `/internal/admin/*` for games.radgh.com/admin (env `RGS_API`, `RGS_ADMIN_SECRET`) — README "Accounts"

**Status / key files:** playable 2026-10-13
