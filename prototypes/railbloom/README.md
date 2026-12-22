# Railbloom

**Status:** R1 + R2 in progress (2026-12-22) — the region, towns, roads with bridges and tunnels, zoning and growth by Reach, power / water, money, ages, the council and the Citywire feed run in the browser; rails (Transit Kit), City Kit Ages buildings up close, driving missions and play together are being wired in. Not published yet.
**Play:** http://localhost:8401/prototypes/railbloom/ on this PC (dev) · a phone on the LAN: http://192.168.1.111:8401/prototypes/railbloom/ · live: https://games.radgh.com/railbloom/ once published.
**Next:** rails + stations + trains in the game, Reach from rail links, City Kit models near the camera, drive missions, the room server and lobby, sound; then the publish round (docs/PLAN.md §12).
**Parked:** nothing yet — every owner item (docs/PLAN.md §0, O1–O18) is planned into R1–R6.

A city builder across a whole region, with no combat: buy land tiles, found towns, zone them, and tie them together with
curving rails over bridges and through tunnels. A lone town draws only on itself; linked towns draw on each other
(**Reach**), so the region grows faster than any one town. Passengers travelling between towns bring research home,
and the region moves through four ages — Today, the Smart Age, the Green Age and the Neon Age — rebuilding its skyline
in each age's look. Seven advisors sit on the council; citizens post about real problems on Citywire (tap a post to fly
to the street). Take the wheel for missions in the city car or the rescue helicopter. Multiplayer from day one: the
same sim runs in a worker (solo) or on a room server (together).

Independent project by Radley Sustaire. Sandbox.

## Files

| Path | What it is |
|---|---|
| `docs/PLAN.md` | §0 the owner's words + items O1–O18, the design, numbers, rounds R0–R6, risks |
| `data/tuning.json` | every balance number (tuning panel: the ` key or `?tune`) |
| `data/buildings.json`, `ages.json`, `advisors.json`, `changelog.json` | placed buildings, the four ages, the council, What's new |
| `js/sim/` | the sim — pure, no DOM, runs in the worker and (R5) on the server: `worldgen.js` (region), `state.js` (state, saves, snapshot), `build.js` (commands: land, towns, roads, zones, buildings, clearing), `growth.js` (growth by Reach, fires, ages rebuild), `utilities.js` (power + water grids), `maps.js` (cover, pollution, noise, traffic, land value), `towns.js` (links, Reach, demand, money, research, ages), `voice.js` (Citywire), `sim.js` (the object a host drives) |
| `js/host/worker.js` | the solo host |
| `js/client/` | `mirror.js` (the page's copy), `host-link.js`, `controls.js` (camera + pointer, all devices), `tools.js` (build tools + ghosts), `saves.js` |
| `js/render/` | `view.js` (renderer, camera rig, day/night, picking), `terrain.js`, `water.js` (Water Kit), `roads.js`, `blocks.js` (far buildings), `trees.js`, `traffic.js` (Vehicle Kit cars), `ghost.js`, `pulse.js` |
| `js/ui/` | `hud.js`, `panels.js`, `council.js`, `feed.js`, `icons.js` (Lucide subset, `tools/icons.mjs`) |
| `tools/` | `map-png.mjs` (draw a generated region), `play-town.mjs` (a scripted mayor in node), `icons.mjs` |
| `tests/` | node tests (`node --test prototypes/railbloom/tests/*.test.mjs`) |

## History

- 2026-12-22 — R0 plan with the owner's request; R1 part 1: region generator, the sim in a worker, the 3D top-down view, HUD, saves; the council and Citywire. Kits: Water Kit `setWaterScale`, City Kit Ages (helper), Transit Kit (new, helper).
- 2026-12-22 — The council's faces (helper): seven advisor portraits rendered from real Tabard bodies (`tools/bake-advisors.mjs` → `art/advisors/<id>.webp`, 256 px, transparent so the round frame's colour sits behind), each dressed for the job from the existing wardrobe (looks as data in `data/advisors.json`, hi-vis and lab-coat colours dyed through Tabard's dye masks); `portraits: true` switches them on.
- 2026-12-22 — Playing together (helper, R5 early): the room server `server/` (Node + `ws`, ports 8750–8753; `main.mjs` HTTP/WS, `/healthz`, `/status`, admin feed, origin check, graceful 1012 restart, `--stdin-stop`; `hub.js` codes, public list, your regions, hosting from a device save; `room.js` the same sim on a clock of `dayMs / speed`, changes after every day and command, seats by browser token / account, host hand-over; `store.js` gzipped saves every 30 s and when the last player leaves), the page's line `js/client/net-host.js` (`createRemoteHost`, same methods as the worker host; also the wire both ends share: message checks + rate limits, binary packing of the typed arrays), `js/ui/together.js` (Play together screen, Host a region, the Players window: invite code / link / QR, gifts, share all my land, host's tools, Leave; others' pointers in their colour) + `css/together.css`. Busy town ≈ 120–220 bytes a day on the wire, a join ≈ 280 KB. Tests: `tests/server.test.mjs` (7, real server + the page's own host + mirror).
