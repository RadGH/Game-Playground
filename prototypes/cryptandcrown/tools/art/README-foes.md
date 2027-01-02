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
