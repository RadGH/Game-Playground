# World pieces and grounds (act 2: the drowned fen)

Act 2 has its own painted picture, ground sheet, three packs and manifest, so nothing of act 1 is touched. The shape tools are the same ones: read `README-world.md` first; this page only says what is different.

| File | What it does |
|---|---|
| `fen_atlas.py` | paints `assets/models/fen-atlas.png` (2048; alpha = glow) and `fen-layout.json` |
| `fen_ground.py` | paints `assets/ground/fen.webp` + `fen.json` (4 x 4 tiles of 512, seamless, one tile = 4 x 4 m) |
| `fen_kit.py` | things act 2 shares: planks, posts in water, boat hulls, reed roofs, hanging moss, green lamps, herons |
| `fen_land.py` | pack `fen` (63 models): trees, reeds, causeway, boats, Nether Wick, the sluice house |
| `fen_reedholm.py` | pack `reedholm` (34): the town on posts |
| `fen_sluice.py` | pack `sluice` (77): the dungeon kit; uses `world_crypt.py` for everything that must fit the same grid |
| `fen_build.py`, `fen_sheets.py`, `fen_scenes.py` | build, contact sheets, staged scenes (`shots/art/fen-*.png`) |

## Rebuild

    python -B fen_build.py                     everything
    python -B fen_build.py sluice check        one part (atlas ground fen reedholm sluice check)
    python -B fen_sheets.py s-walls reedholm-far     chosen pictures (no name = all)

`world_kit`, `world_pack`, `world_check` and `world_sheet` read the environment variable `ART_SET`: not set = `world` (act 1), `fen` = act 2. The `fen_*` programs set it themselves. `world_build.py` never writes an act 2 file, and the other way round.
A change in `world_crypt.py` also changes the sluice kit at its next build.

## Heights

| | z |
|---|---|
| water outdoors | -0.25 |
| dry ground | +0.1 to +0.5 |
| shallows / deep bed | -0.55 / -1.4 |
| deck of boardwalks, jetty, town square | exactly 0.35 |
| water / bed in a sluice channel | -0.35 / -1.1 (the game draws both) |

Extra manifest fields: `level: "water"` = made for the heights above, place it at z = 0 whatever the ground does (water lilies, boats and rafts, boardwalks, jetty, bridge, hut, everything `sunk-`, church tower). No `level` = foot at 0, set it on the ground, or on the deck (z 0.35) in Reedholm. `deck` = height people walk on. `ramp`, `hump` = a deck that climbs (`fen-boardwalk-end`, `fen-bridge`). `water`, `bed` = heights for a channel tile. `hang` = hangs from above. The other fields are as in act 1.

## How the kits join

- **Boardwalk** (`fen-boardwalk*`): runs along x, 4 m long, 3 m wide, end to end. `reed-boardwalk-square`: 4 x 4 m, joins on all sides; `reed-boardwalk-corner` is cut off at +x, -y.
- **Sluices**: same grid, names and heights as the crypt: put `sluice-` where `crypt-` was. Urns are `sluice-pot-*`. There are no doors, arches, tombs or biers.
- **Channels**, 2 m tiles, same way round as `crypt-pit`: `sluice-channel` has floor to the front (-y) and water behind; `-out` has floor only in the quarter -x, -y; `-in` has water only in the quarter +x, +y. Open water needs no model. `sluice-channel-bridge` is walked along y, top at 0, one per cell.
- **Pipes**: `sluice-pipe-wall` lies on the wall's own line (cell `edge`), in front of it, and passes under lamps and low walls. `sluice-pipe-elbow` fills the corner cell whose walls are at +y and +x. `sluice-pipe-big` joins itself along x.
- `sluice-lock-gate` fills three cells across (6 m). `sluice-water-wheel` turns about y at the height given in `turns`; its feet are at z = 0, so set it at -1.1 in a channel.
