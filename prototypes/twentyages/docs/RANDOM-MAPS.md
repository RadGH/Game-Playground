# Random lands

Made by `js/sim/land.js`: a few choices and a number (the seed) become the same data as `data/maps/first-land.json`. Asked for by Radley on 2026-12-31, after the random maps of
*Empires: Dawn of the Modern World* ("It doesn't have to be exact, it should still match our game. Maps should have a variety of base spots with sufficient clearing for a good base, with nature
pathways and cliffs all around").

## What that game did
From its manual: the host picks a map type and a map size (the manual advises Tiny or Small for slow computers and praises "truly Huge maps"), and can reveal the map; each match then gets a
fresh map of that type. Cliffs and forests stop most land units. A 2004 patch added "Peloponnese": two fairly flat lands joined by a narrow strip with water on both sides. No full official list of
its map types was found, so our shapes are our own.

## How ours is made
1. **Waters** of the shape (sea, lake, strait, rivers).
2. **Clearings**: the fortress, 7 / 13 / 20 base spots (20 to 34 tiles across), two camps, wild glades. None may touch another.
3. **Paths** between neighbours (no third clearing lies between them), which always joins everything and leaves loops. Long water crossings are dropped while the rest still hangs together.
4. **Walls**: whatever is left becomes cliffs, woods or ponds, by shape and climate.
5. **Fortress**: a walled square terrace with 1 to 3 gates, higher courts, the throne hall. Medium has about the original's guards.
6. **Check**: a flood over the walk grid. Places nobody can reach are closed; a land with a cut-off camp or throne, or too few base spots, is thrown away and the next variation tried.
7. **Starts**: base spots far from the fortress; friends side by side, rivals far apart. Monsters and rebels keep away from them.

## Rules
- A running match keeps its own land (in the save, or `<code>.map` beside the room's save), so changing the generator never breaks a match. The same number may give another land after a change.
- `node tools/lands.mjs out.png medium 1` draws two lands of each shape; `node tools/shots.mjs lands` photographs them in the game.
- New shape: a row in LAYOUTS and a case in `sea`. New climate: a row in BIOMES (ground names from the two sheets, model names from the packs).
- The server makes the land in its own thread (`server/land.mjs`), so rooms that are playing don't stutter.
