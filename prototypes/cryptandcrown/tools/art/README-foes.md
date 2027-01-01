# Monsters, hired help and townspeople (act 1)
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
