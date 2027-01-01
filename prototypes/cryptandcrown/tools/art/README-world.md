# World pieces and grounds (act 1: The Moor)

Everything here is made in code: one painted picture (atlas), three packs of models, one sheet of ground tiles. Nothing is bought or copied. The heroes have their own files; these are the `world_*.py` ones.

| File | What it does |
|---|---|
| `world_atlas.py` | paints `assets/models/world-atlas.png` (2048; alpha = glow, 255 shines by itself) and `world-layout.json` (where each picture sits) |
| `world_ground.py` | paints `assets/ground/moor.webp` + `moor.json` (4 x 4 tiles of 512 px, seamless; one tile covers 4 x 4 m) |
| `world_kit.py` | the shape tools: `block`, `box`, `beam`, `loft`, `tube`, `gable` (roof), `walls`, `sheet`, `face`... |
| `world_parts.py` | things many models share: flame, candle, chain, skull, barrel, crate, boulder, tree limbs, leaf clumps |
| `world_crypt.py`, `world_graves.py`, `world_stonewell.py` | the models; `PACK` at the bottom is the list of ids |
| `world_pack.py` | runs inside Blender: soft shadows in the corners, hidden faces removed, glb + manifest lines |
| `world_check.py` | looks for flicker (two faces in one plane), floating things, kit gaps, pieces over budget |
| `world_sheets.py`, `world_scenes.py` | pictures in `shots/art/world-*.png`: contact sheets and three staged scenes |

## Rebuild

In this folder, with Python 3 (numpy, Pillow). Blender waits for the one-heavy-job lock by itself.

    python -B world_build.py                     everything
    python -B world_build.py crypt check         one pack, then the checks (names: atlas ground crypt graves stonewell check)
    python -B world_sheets.py crypt-walls scene-town-game     chosen pictures (no name = all)

Models that did not change come from `cache/` (safe to delete). After a change in `world_kit.py` or `world_pack.py` raise `VERSION` in `world_pack.py`, so all are made again.

## Add a piece

1. Write a function in the right `world_<pack>.py`: `m = Model('name')`, build in metres, front to the south (-y), foot at z = 0; end with `m.info.update(footprint=[w, d])` and `return m`.
2. Add it to `PACK` (ids: `crypt-`, `moor-`, `town-`).
3. Run the file alone (`python -B world_crypt.py`) for the triangle count, build, check, then **look** at its sheet.

Useful to know: no two faces may lie in one plane (the builder pushes them 3 mm apart and the check reports the rest); thin things seen from both sides need `m.back()` or `hang()`; `m.sunk = True` lets a model go below the ground; `m.loose = True` lets parts float (chains, flying bits). A new picture goes into the cell list of `world_atlas.py`; then rebuild all packs, since places in the atlas can move. Houses: see `house2()`; walls, `frame()` for timbers, `win()`, `door_()`, `m.gable()`.

## Manifest (`assets/models/manifest-world.json`)

Axes: x east, y north, z up, metres. `pack node tris height footprint [w, d] solid light {color x y z r} cell`, and:

| Field | Meaning |
|---|---|
| `low` | id of the 0.5 m version of a crypt wall |
| `open` | id of the open version (doors, chests, tombs) |
| `on` | the glowing version of the way-stone |
| `breaks`, `bits`, `at` | what stays when it is broken, the pieces that fly, where each starts |
| `blocks` | solid boxes `[x0, y0, x1, y1]`; use these instead of the footprint |
| `cell` | `{on, size}`: `tile` fills a cell, `edge` stands on the line between two cells, `corner` on a corner point |

## How the kits join

- **Crypt**, 2 m grid: floors fill cells; walls stand on the lines and are finished on both sides; a pier (`crypt-wall-corner-in`, `-corner-out`, `-wall-end`) goes on every corner point where a wall turns, ends or crosses. Doors stand in `crypt-arch`. Floors, pits, the grate and the stairs down go below z = 0: no flat ground under them.
- **Fences and low walls** (`moor-fence-*`, `moor-wall-*`), 2 m tiles: runs go along x through the middle of the tile; a corner joins the +x and +y sides; an end comes from -x.
- **Cliffs**, 4 m tiles, 3.5 m high: `moor-cliff` is high on its +y half; `-out` only in the +x+y quarter; `-in` is low only in the -x-y quarter; `-slope` runs out at -x.
- **Palisade** (`town-palisade-*`), 4 m tiles, same rules as the fences; cross beams on the town side (+y). `town-gate` takes three tiles (12 m); its front looks south, out of the town.
- **Bridge**: 4 m wide, 7 m long, road along y; it needs a stream bed about 0.9 m below the road.
