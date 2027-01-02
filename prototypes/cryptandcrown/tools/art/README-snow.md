# World pieces and grounds (act 3: the mountain and the king's hall)

Act 3 has its own painted picture, ground sheet, three packs and manifest, so nothing of acts 1 and 2 is touched. Read `README-world.md` first (shape tools, fields); this page only says what is different. Everything is made by our own code.

| File | What it does |
|---|---|
| `snow_atlas.py` | paints `assets/models/snow-atlas.png` (2048; alpha = glow) and `snow-layout.json` |
| `snow_ground.py` | paints `assets/ground/snow.webp` + `snow.json` (4 x 4 tiles of 512, seamless, one tile = 4 x 4 m) |
| `snow_kit.py` | things act 3 shares: snow caps and drifts, icicles, snowy roofs, the king's cold fire |
| `snow_land.py` | pack `snow` (66 models): pines, cliffs, rope bridge, frozen lake, castle wall and gate |
| `snow_hearth.py` | pack `hearth` (30): the town Last Hearth |
| `snow_hall.py` | pack `hall` (118): the king's hall; uses `world_crypt.py` for everything that must fit the same grid |
| `snow_build.py`, `snow_sheets.py`, `snow_scenes.py` | build, contact sheets, staged scenes (`shots/art/snow-*.png`) |

## Rebuild

    python -B snow_build.py                     everything
    python -B snow_build.py hall check          one part (atlas ground snow hearth hall check)
    python -B snow_sheets.py h-walls hall-game  chosen pictures (no name = all)

The `snow_*` programs set `ART_SET=snow` themselves. A change in `world_crypt.py` also changes the hall at its next build. The three packs share `assets/models/manifest-snow.json`.

## Extra manifest fields

| Field | Meaning |
|---|---|
| `ground: 4` | cliff pieces: the land behind them (+y) is 4 m higher than the land in front |
| `ramp: [y0, z0, y1, z1]` | `snow-cliff-stairs`: walked height climbs from y = -4.4, z = 0 to y = 0, z = 4 |
| `deck` | height people walk on. Rope bridge and its posts: 0, so place them at the height of the high ground |
| `steps` | `hall-throne`: list of [x0, y0, x1, y1, z]; the last one that holds a point gives its height |
| `seat`, `crown` | `hall-throne`: top of the seat cushion, and the middle of the glowing crown place |
| `portcullis: {y, lift}` | `snow-gatehouse`: where `snow-portcullis` stands, and how far it goes up |
| `muzzle` | `snow-ballista`: where the bolt leaves; it shoots to -y |
| `water: 0` | `snow-ice-plate`, `snow-ice-hole`: flush with ice at z = 0 |
| `on`, `open`, `low` | id of the lit, opened (or released), cut-down twin with the same foot |
| `hang` | hangs from above: z = 0 is the point it hangs from |

`opening`, `exit`, `blocks`, `cell`, `light`, `bits`, `at`, `breaks` are as in acts 1 and 2.

## How the kits join

- **Cliffs**: 4 m tiles, 4 m high. The edge of the high ground is the line y = 0 of the piece, rock looks to -y. `snow-cliff`, `-b`, `snow-cliff-stairs` and both `snow-ice-cliff-*` follow each other along x in any order. `snow-cliff-out`: high only in the quarter +x, +y. `snow-cliff-in`: low only in the quarter -x, -y. `snow-cliff-end` runs out to nothing at -x, `snow-cliff-end-r` at +x. Draw the high ground up to the line y = 0; the snow on the piece covers its edge.
- **Rope bridge**: `snow-rope-bridge` joins itself along its length; `snow-rope-bridge-post` stands at each end.
- **Castle wall**: `snow-wall`, `-b` and `-end` run along x and meet `snow-gatehouse` and `snow-tower`. The gatehouse has no portcullis of its own: always add `snow-portcullis` at `portcullis.y` and move it up by `lift`.
- **Hall**: same grid, ids, sizes and heights as the crypt: put `hall-` where `crypt-` was. Pots are `hall-pot-*`. There are no pits, altar, bell, urns, statues, chains, cobwebs or standing coffins; `hall-tomb` takes the place of the sarcophagus. `hall-throne` is the whole dais, 8 x 6 m.
- `hall-great-doors` stands on a cell edge and is 4 m wide (two cells); its leaves open to +y.
- `hall-floor-carpet` joins along y; `hall-floor-carpet-end` closes it at the front (-y).

## Light

Outdoors and in the town every fire is warm. In the hall, `hall-wall-torch`, `hall-stairs-down`, `hall-brazier-cold` and the throne burn the king's cold green-white; `hall-wall-hearth`, candles, candelabra, chandelier and `hall-brazier-lit` are warm. `hall-brazier`, `hall-brazier-lit` and `hall-brazier-cold` have the same foot.
