# Monsters, hired help and townspeople (acts 1 and 2)
All code, no Blender. Output in `assets/models/`: `foes.glb`, `foes-atlas.png` (alpha = glow), `foes-rigs.json/.bin`, `manifest-foes.json` (also merged into `manifest.json`).

| To change | Edit | Then run (in `tools/art`) |
|---|---|---|
| a picture or face | `foes_atlas.py` | `python foes_atlas.py <tile…>` |
| a move | `foes_rigs.py`, `foes_moves.py`, `foes_beasts.py`, `foes_town.py` (hired help, town) | `python foes_rigs.py <pool…>` then `python foes_pack.py pack` |
| a body | `foes_bones`, `foes_people`, `foes_big`, `foes_beasts`, `foes_dark`, `foes_town` | `python foes_pack.py <id or group 1-4>` |
| who exists, height, rig | `foes_cast.py` | `python foes_pack.py <id>` |

Pools: bones, dead, big, warden, rat, hound, crow, robes, shade, bloat, merc, folk, kid.
Check: `python foes_check.py` (triangles, moves, strike frames, bone numbers, stray points). Look: `python foes_view.py turn|face|far|line <ids…>`, `move <one id>`; options `out= px= w= hgt= cols= night=1`; sheets go to `shots/art/`.
The bodies use the heroes' modules through `foes_shop.shop()`, which loads private copies; if those modules change, a rebuild here can change too. Packed files don't.

## Act 2, the Drowned Fen
| File | Holds |
|---|---|
| `foes_fen_atlas.py` | faces and materials of act 2 (the lower third of the atlas, which is 2048 x 3072; the upper 2048 rows never change) |
| `foes_fen.py` | drowned (3 looks), spearfisher; weed, shells, corks; `steep()` bleaches cloth and stains hems green |
| `foes_fenkin.py` | sedgewitch, diver, mudback (the mudback borrows the golem's moves; each limb half sits on its own bone because that death drops them apart) |
| `foes_fenbeasts.py` | leech, toad, wisp, midges: own small skeletons, moves and bodies |
| `foes_ferryman.py` | the Last Ferryman: pool `ferry`, extra bones boat, lantern, anchor. `W2()` places the oar in room metres; plain hand keys are in the chest's frame and tip over when he bends |
| `foes_fen_moves.py` | rise, and the moves of spearfisher (`sf_`), sedgewitch (`sw_`), diver (`dv_`) in pool `dead` |
| `foes_fenfolk.py` | ferrywoman (`fw_`, in pool `folk`), eelsmith, peddler, fishfolk1, fishfolk2 |

More pools: leech, toad, wisp, midges, ferry. Face tiles are called `face-<name>` (`python foes_atlas.py face-drowned`); a wrong name paints nothing and prints 0 tiles.
**Colours:** the game's light is about a quarter brighter and stronger than the preview. Always judge with `python foes_view.py turn <id> game=1 ground=#5a6248`. Large areas muted and wet, one small bright accent each. More view options: `n= tall= pitch= ground=water|mud|boards|#hex`.

## Act 3, the Frozen Mountain
A pack of its own, so acts 1 and 2 never load it: `foes3-atlas.png`, `foes3.glb`, `foes3-rigs.bin/json`, `manifest-foes3.json`. **Set `FOES_ACT=3` for every tool** (`foes_atlas.py`, `foes_rigs.py <pools>`, `foes_pack.py <ids>`, `foes_view.py`, `foes_check.py`); without it the same tools work on acts 1 and 2.
| File | Holds |
|---|---|
| `foes3_atlas.py` | faces and materials of act 3 (layout in `foes3-layout.json`) |
| `foes3_cast.py` | who is in the pack, heights, skeletons and moves |
| `foes3_host.py` | icebound (3 looks), pikeman, frostarcher, bannerman, houseservant, royalguard, frostwitch; ice, mail, iron hats, `shaggy()` fur |
| `foes3_moves.py` | pool `host`: `ib_ pk_ fa_ bn_ hs_ rg_ fw_` |
| `foes3_beasts.py` | icehound, snowcrow, icegiant (pools `hound`, `crow`) |
| `foes3_bigmoves.py` | pool `heavy`: the giant (`gi_`, extra bone `boulder`) and the captain (`gc_`) |
| `foes3_king.py` | guardcaptain, king, king-crowned; pool `king` (`kg_`, extra bone `crown`, hidden except in `crowned`) |
| `foes3_folk.py` | the six people of Last Hearth, pool `folk3`: `ik_ gd_ ft_ ts_ ma_ mb_` |

The king: `seated` needs a seat about 1.0 m high with arm rests at 1.45 m. `crowned` shows the pieces in the hand and sets them on the head at its hit frame; swap to `king-crowned` when it ends (same size, same rig). `death` begins where `kneel` ends, so play `kneel` first.
`houseservant` is the plan's `servant`: act 1 already has that id.
Judge with `game=1 ground=snow`. The view draws snow almost white, which is the worst case.
