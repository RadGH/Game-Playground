# Railbloom

**Status:** LIVE 2026-12-22 — first public build: the region, towns, roads with bridges and tunnels, growth by Reach, power / water, money, four ages; curved rails (Transit Kit) with stations, lines and trains that raise Reach and research; ferries and air links; City Kit Ages buildings; traffic; the council (Tabard portraits) and Citywire; Take the wheel (car + rescue helicopter missions); sound and music; play together on its room server; cloud saves. Not yet played by a person.
**Play:** https://games.radgh.com/railbloom/ · on this PC http://localhost:8400/prototypes/railbloom/ (stable) or :8401 (dev) · a phone on the LAN http://192.168.1.111:8400/prototypes/railbloom/ · together: Play together (live server wss://games.radgh.com/ws/railbloom; locally node server/main.mjs on 8750).
**Next:** the owner plays it and says what to change; real recordings for the four stand-in sounds (zone, buy, horn, siren); solid traffic cars in driving; balance from play (docs/feel-log.md).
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
| `js/render/` | `view.js` (renderer, camera rig, day/night, picking), `terrain.js` (+ the rail shaper), `water.js` (Water Kit), `roads.js`, `blocks.js` (far buildings + scaffolding), `models.js` (City Kit Ages up close), `rails.js` (Transit Kit track, stations, trains), `trees.js`, `traffic.js` (Vehicle Kit cars), `ghost.js`, `pulse.js` |
| `js/ui/` | `hud.js`, `panels.js`, `council.js`, `feed.js`, `rail.js` (track / station / line tools, Lines window), `icons.js` (Lucide subset, `tools/icons.mjs`) |
| `js/sim/rail.js`, `data/transit.json` | rails in the sim: plan + lay track, stations, lines, monthly riders / fares / links / research, ferry + air links |
| `js/client/cloud.js` | cloud saves + the conflict kit (describe, stale tab) |
| `tools/` | `map-png.mjs` (draw a generated region), `play-town.mjs` (a scripted mayor in node), `two-towns.mjs` (two towns, then a rail line: Reach and research before / after), `bake-advisors.mjs` (Tabard portraits), `icons.mjs` |
| `tests/` | node tests (`node --test prototypes/railbloom/tests/*.test.mjs`), `walk.mjs` (strict screen walk: `node tools/walk-screens.mjs railbloom --strict`) |
| `docs/feel-log.md` | every balance change with why |

## History

- 2026-12-22 — R0 plan with the owner's request; R1 part 1: region generator, the sim in a worker, the 3D top-down view, HUD, saves; the council and Citywire. Kits: Water Kit `setWaterScale`, City Kit Ages (helper), Transit Kit (new, helper).
- 2026-12-22 — The council's faces (helper): seven advisor portraits rendered from real Tabard bodies (`tools/bake-advisors.mjs` → `art/advisors/<id>.webp`, 256 px, transparent so the round frame's colour sits behind), each dressed for the job from the existing wardrobe (looks as data in `data/advisors.json`, hi-vis and lab-coat colours dyed through Tabard's dye masks); `portraits: true` switches them on.
- 2026-12-22 — Playing together (helper, R5 early): the room server `server/` (Node + `ws`, ports 8750–8753; `main.mjs` HTTP/WS, `/healthz`, `/status`, admin feed, origin check, graceful 1012 restart, `--stdin-stop`; `hub.js` codes, public list, your regions, hosting from a device save; `room.js` the same sim on a clock of `dayMs / speed`, changes after every day and command, seats by browser token / account, host hand-over; `store.js` gzipped saves every 30 s and when the last player leaves), the page's line `js/client/net-host.js` (`createRemoteHost`, same methods as the worker host; also the wire both ends share: message checks + rate limits, binary packing of the typed arrays), `js/ui/together.js` (Play together screen, Host a region, the Players window: invite code / link / QR, gifts, share all my land, host's tools, Leave; others' pointers in their colour) + `css/together.css`. Busy town ≈ 120–220 bytes a day on the wire, a join ≈ 280 KB. Tests: `tests/server.test.mjs` (7, real server + the page's own host + mirror).
- 2026-12-22 — R2: rails in the game (Transit Kit), Reach from rail / ferry / air links, research from riders between towns; City Kit Ages models near the camera; Vehicle Kit cars; cloud saves; sim tests (10) + strict walk; City Voice moved to `shared/cityvoice.js`.
- 2026-12-22 — Sound and music (helper): `js/audio/` — `audio.js` (`createAudio(app)`: one-shots through the Sound Lab, positioned + panned by where they happen, quieter zoomed out, repeat limits; mirror events → sounds; settings section with Volume / Music / Effects / Ambience + Mute), `mix.js` (pure: camera-height mix, what lies under the camera — traffic map, sea / river, towns, a passing train — the horn picker, the event → sound table), `voices.js` (our own stand-ins until the Sound Lab has a recording: train horns by age, siren, deed stamp, brush stroke; synthesized traffic, surf, river and train-rumble beds), `music.js` (procedural music by age: Today piano + guitar, Smart Age electric piano + pads, Green Age airy pads + marimba + flute, Neon Age Arcline synthwave; night thins it; a swell when an age begins). Tests: `tests/audio.test.mjs` (16).
- 2026-12-22 — LIVE (with Crownmarch R10, stable 1425e940f): room server 8752 behind /ws/railbloom; runs on iPhone WebKit; phone frame 16.7 ms median with the CPU 4× slower.
