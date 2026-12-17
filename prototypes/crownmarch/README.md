# Crownmarch (working name)

**Status:** planning — R0 done 2026-12-17: the owner's reference map read in full (private, outside the repo) and the
design + round plan written in [docs/PLAN.md](docs/PLAN.md). No game code yet.
**Play:** nothing to play yet. From R1: `http://localhost:8401/prototypes/crownmarch/` (dev), stable 8400 once
published; own room server from R4 on ports 8730 ws / 8731 wss (dev), 8732 / 8733 (stable).
**Next:** owner answers the open decisions D1–D11 in PLAN §0 (defaults are built if he doesn't), then R1 — ground,
strategy camera, select and order.
**Parked:** a rivals mode (war between players), a hands-on hero mode, random maps until R11 — all in PLAN.md.

Crownmarch is a co-op strategy game for 1–8 people on one big map. Each player runs an **empire** (a town that grows
from huts through twenty ages, with roads, walls, gates and towers on a grid, an army drawn in Fellhost's three tiers)
or plays a **hero** (a blank adventurer who levels up, trains eight weapons, forges gear and runs quests). Together
they hold off the waves of **the Black Keep**, an enemy fortress that grows stronger the longer the game runs, and
finally storm it. Long sessions: the world is saved on the server, towns keep growing, and anyone can leave and come
back to the same seat.

Independent project by Radley Sustaire. Sandbox. Built on the playground kits: Tabard, Fellhost army tech, House Kit,
Build Kit, Net Kit, Realm / Biome / Tree / Water Kits, Crowd Kit, Schedule Kit, Model Library and fal monsters, Spell
Kit, Icon Kit, UI Kit.

## Files

| File | What it is |
|---|---|
| [docs/PLAN.md](docs/PLAN.md) | §0 owner rulings + open decisions, names, the system map (reference system → our kit), numbers, the map, multiplayer, controls, performance budget, rounds R1–R12, risks |

Round checklist: `D:\playground\agent\crownmarch-checklist.md` ("Rounds (RESUME HERE)").

## History

- **R0 (2026-12-17)** — reference read (every trigger, object, terrain; the analysis and tables stay private in
  `D:\playground\references\heroes-and-empires\`), plan written, ports 8730–8733 reserved.
