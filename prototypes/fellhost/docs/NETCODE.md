# Fellhost — online play (M1b)

Owner answer 5 (docs/PLAN.md): online from the start — a shared overworld and battles with friends on an
authoritative Node server like Oathwild's; bots fill armies; solo still works offline; the battle is decided by the
server and stays in step everywhere; low bandwidth with 600 soldiers (group state + events, never every soldier's
position every tick).

## How a battle stays in step without sending soldiers

The battle sim (`js/sim/battle.js`) gives the same result every time from the same seed and the same inputs. So:

1. The server builds the battle from a small **setup** (seed, groups, heroes, who owns what) and sends that setup once
   (`start`). Every page builds the **same** battle from it.
2. Players send only what they do: orders, their hero's position, spells. The server stamps each with the tick it
   applies on (the next one) and runs its own battle.
3. Ten times a second the server sends a **frame**: "step up to tick N, applying these stamped inputs on the way", plus
   the soldiers it saw die. Each page steps its own copy, never past tick N. 600 soldiers move on every page with no
   per-soldier traffic.
4. Once a second the server sends a **check**: a fingerprint of the whole battle (`hash()`) and the per-group summary
   (`groupState()`: position, facing, order, how many alive, morale).
5. If a page's fingerprint differs (another browser can round maths slightly differently), it pulls its groups to the
   server's summary at once (soldiers walk back into their slots) and, if the gap is big (soldiers missing, groups
   more than 6 m off) or it stays for three checks, asks for the **whole state** (`resync` → `full`). The whole state is
   exact (no rounding), so the page is back in step from that tick on. Late joiners and rejoiners get the same.
6. Your own hero is drawn from your own controls (no wait). If the server had to clamp a move (faster than a hero can
   run), the page gets a `heroSnap` event and moves the hero back. Other players' heroes are drawn two ticks back and
   smoothed (`heroPose`), on the server's clock.
7. Bots: enemy armies and empty captain slots are run by the sim's own group AI (on the server and on every page alike,
   since it is part of the sim). Bot captains' heroes are steered by the server (their moves are stamped inputs like
   anyone's): walk at the nearest enemy, throw chain lightning every 8 s.

Files: `js/net/protocol.js` (messages, checks, rate limits), `js/net/battle-net.js` (setup, stamped inputs, server
battle, page copy, corrections), `js/net/world-room.js` (shared overworld), `js/net/hub.js` (rooms, seats, the clock —
pure, so the page can run it too), `js/net/client.js` (what the game calls), `server/main.mjs` (HTTP + WebSocket).

## Measured (tests/net/server.test.mjs, real sockets, 2026-12-05)

A 604-soldier battle (≈300 a side: three players + one bot captain against a reaver host), three pages, 40 s of fighting
measured after the first 5 s, two pages steering their heroes and giving orders and spells:

| What | Per page |
|---|---|
| Messages the page reads (JSON text) | **≈ 800 bytes/s** |
| Bytes that arrive on the socket (after compression + WebSocket framing) | **≈ 325 bytes/s** |
| Messages a second | ≈ 11 (10 frames + 1 check) |
| One whole-state resync (≈ 600 soldiers) | ≈ 120 KB of text, ≈ 44 KB compressed — only after a drift, a late join or a rejoin |
| Hash checks agreeing (pages never pushed out of step) | 40 of 40 |

TCP/IP packet headers come on top (≈ 11 packets/s × ~50 bytes ≈ 0.5 KB/s) — still far under the 5 KB/s target. Most of
the text is the once-a-second group check; it compresses well.

The overworld view (`['w', …]`) is ≈ 100–300 bytes, twice a second, only while you are not in a battle.

## Messages

Page → server (JSON objects; checked field by field, rate-limited per kind — `js/net/protocol.js`):

| Message | Fields | Limit |
|---|---|---|
| `hello` | `v`, `token?`, `name?` | 1/s |
| `rooms` | — | 2/s |
| `create` | `name?`, `public?`, `mode?` ('world' / 'skirmish'), `perSide?`, `seed?`, `company?` | 0.5/s |
| `join` | `code?` (none = quick join), `company?` | 1/s |
| `leave`, `start`, `resync` | — | 1/s, 1/s, 0.5/s |
| `ready` | `on` | 2/s |
| `ride` | `x,z` (ride there) or `sx,sz` (steer) or `town` | 8/s |
| `order` | `group`, `order` (follow hold charge line advance), `x?`, `z?`, `facing?` | 6/s |
| `hero` | `x`, `z`, `yaw`, `seq` | 24/s (the page sends 10/s) |
| `cast` | `spell` (chain nova fire dodge heal), `ax?`, `az?`, `dir?` | 4/s (+ per-spell cooldowns on the server) |
| `ping` | `at` | 2/s |

Server → page: `['f', upTo, inputs, deaths, ack?]` (frame), `['s', tick, hash, groups]` (check), `['w', day, hour×100,
you, players, parties]` (overworld near you), and objects `welcome`, `room`, `rooms`, `start`, `full`, `result`, `meet`,
`arrive`, `left`, `err`, `pong`.

Stamped inputs (`[tick, kind, …]`): `'o'` order `[t,'o',group,orderIndex,x?,z?,facing?]`, `'h'` hero
`[t,'h',heroGroup,x,z,yaw,clamped?]`, `'c'` cast `[t,'c',heroGroup,spellIndex,ax,az,dir]`, `'a'` a group handed to (1) or
taken back from (0) the bots.

## Rooms, seats, hosts

- Four-letter codes without look-alike letters (no I, L, O). Public rooms are listed (`rooms`); invite-only rooms are
  joined by code. Up to 8 seats; more joiners **watch** and take the next free seat (a joiner always gets in). Quick join
  (no code) takes the fullest public room with a seat or makes a new public world room.
- The first player is the host. When the host leaves, the next seat by join order becomes host.
- A dropped page keeps its seat **5 minutes in a lobby, 90 s in a match**; it comes back with its token (kept in the
  page's local storage) to the same seat — in a battle it gets the battle again plus the whole state. After the time is
  up, the bots take that captain's troops.
- A room with no seats left ends (its battles end too).
- **world** rooms: the shared overworld starts at once. A band that meets a company starts a battle with that company
  and every friend within 14 map units who is not already fighting (up to 4 captains a side). Friends elsewhere keep
  riding. The band is the band (no bot fill). After the battle, survivors go back into each company and the band
  shrinks or is gone.
- **skirmish** rooms: a lobby; the host presses start (or everyone marks ready). Bot captains fill your side and the foes
  are scaled so each side has `perSide` soldiers (300 by default = the phone target of 600 on the field). After the
  battle the room is back in its lobby.

## The shared overworld

`js/net/world-room.js`: one map from the room's seed (`worldMap` from `js/sim/overworld.js`, the same land every page
draws), one clock (`hoursPerSecond`, always running online), the roaming bands, one token per player. Bands chase or
flee the nearest company they can see, by strength, with the solo rules. Each page gets only the players and bands in
its 80-unit map cell and the eight around it (**interest management**), twice a second.

`js/sim/overworld.js` runs one company for solo play (`st.player`); its band movement and spawner are private, so
world-room.js follows the same rules for several companies (and copies the terrain speed table — keep it in step).

## How the game calls it

```js
import { connect, offline } from './js/net/client.js';
const R = await loadRules();                                     // js/rules.js
const net = online ? connect('wss://…/ws/fellhost', { troops: R.troops, name, kinds: Object.keys(R.world.bands) })
                   : offline({ troops: R.troops, W: R.world, T, name });   // T = makeTuning(tuning.json)
net.on('room', r => …);  net.on('start', s => …);  net.on('result', r => …);  net.onSnapshot(v => …);  net.onEvents(ev => …);
net.createRoom({ mode: 'skirmish', public: false, perSide: 300, company: { troops: { spearman: 40 }, hero: { mount: true } } });
net.joinRoom('KXQB', company);   net.joinRoom(null, company);   // quick join
net.start();  net.setReady(true);  net.leave();  net.listRooms();
net.ride({ x, z });  net.ride({ sx, sz });  net.ride({ town: 'harrowford' });
// in battle: draw net.battle.b (soldiers px/pz → x/z by net.battle.alpha), your slot is net.battle.me = { hero, groups }
net.sendOrder(net.battle.me.groups[0], 'charge');
net.sendHero(x, z, yaw);                 // every frame; goes out 10 a second when it moved
net.sendCast('chain', { x: ax, z: az });  // nova, fire (dir), dodge, heal
net.battle.heroPose(otherHeroGroup);     // another player's hero, smoothed
function frame(dt) { net.update(dt); … }  // every animation frame (seconds)
```

The page maps its class abilities onto the five spell kinds (chain, nova = anything round, fire = cone / beam, dodge,
heal); damage is `heroPower` × the numbers in `battle-net.js` SPELL.

## Run the server locally

```
cd prototypes/fellhost
npm install                       # once: the ws package
npm start                         # ws://localhost:8690/ws  (dev)
node server/main.mjs --port 8690 --https-port 8691     # + wss for the https pages (gamepads on the LAN)
node server/main.mjs --build stable --port 8692 --https-port 8693
npm run test:net                  # the online tests (≈ 15 s)
```

Ports 8690 (ws dev), 8691 (wss dev), 8692 / 8693 (stable) — reserved in docs/projects.md. `GET /healthz`, `GET /status`
(also under `/ws/fellhost/`). Admin: `/internal/admin/feed` and `/internal/admin/action` (`{ action: 'close-room', code }`)
with the `x-rgs-admin` header when `RGS_ADMIN_SECRET` is set. Ctrl+C (or SIGTERM on the droplet) saves the world rooms to
`saves/<build>/rooms.json` (loaded at the next start; players come back to their seats with their tokens) and closes
sockets with 1012 so pages reconnect by themselves. Battles in progress are not kept over a restart (they end).

## Not done yet (and why)

- **The game page uses it (2026-12-05):** title → Play with friends (js/play/online.js): create a room (shared map or quick
  battle, public or invite only), join by code, an invite link (`?code=ABCD`) or a QR code, quick join, the public list;
  seats + host options (read-only for the others) on the lobby / Room button; Leave the room in the ☰ menu; the shared map
  draws friends as pieces with their names; battles with friends use the game's battle screen in net mode
  (js/play/battle-play.js + js/play/net-hero.js: your hero predicted and sent, other captains drawn with `heroPose`). The page
  maps class abilities onto chain / nova / fire / heal and the held attack onto a new `strike` spell (battle-net.js SPELL).
  Server address: `?server=` wins, else this host on **8690 (http pages) / 8691 (https pages)**.
  **TODO (going live):** the public address `wss://fellhost.games.radgh.com/ws` (an RGS subdomain + systemd unit) — not set
  up; the page will need that address when it is served from games.radgh.com.
- **Town visits online** change your roster on your page only; the server keeps the company you declared when you joined
  (re-join to bring new troops). Dragons are solo-only for now (world-room.js has no lair).
- **Companies are declared by the page** (`company` on create / join, cleaned and capped to 300). The server does not
  own rosters, silver or saves yet, so a changed page could bring a bigger company. Fine for friends; server-owned
  companies (and accounts) come with going live.
- **No player-against-player battles.** Every human fights on side 0 against bands / bots.
- **Hero mana and class abilities** live in the page; the server only checks per-spell cooldowns.
- **Not deployed**: no systemd unit / RGS entry yet (local only). Not added to `tools/game-servers.sh`.
- **The SIGTERM save** is tested through `hub.save()` / `hub.load()`, not by killing a real process (Windows has no real
  SIGTERM; Ctrl+C works).

## Guesses made (owner asleep)

- Online the overworld clock always runs (0.7 game hours a real second, `hoursPerSecond`); solo still pauses when you
  stop.
- Friends within 14 map units are pulled into a battle; up to 4 captains a side; groups of at most 120 soldiers.
- Skirmish fills both sides to 300 with bot captains; overworld battles use the band as it is (no fill).
- A battle nobody wins ends after 8 minutes (the side with more standing wins).
- Spell numbers and cooldowns (chain 6 s, nova 8 s, fire 7 s, dodge 1.1 s, heal 12 s) are first guesses.
- A company wiped out comes back as 30 militia.
- A full room makes joiners watchers rather than refusing them.
