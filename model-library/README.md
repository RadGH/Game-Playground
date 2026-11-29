# Model Library

> **Status:** models built 2026-11-11 · used by **Grimring** (`prototypes/grimring/`, 2026-11-15, an arena to see them fight) and **Oathwild** (2026-11-29, owner: "use the Model Library's Meshy enemies in Oathwild" — skeleton archers, zombies, named dead, the sexton and choir speaker (cultist), the hill ogre, the grave robber and Rook Varrow (bandit), Redtusk (orc); map in `prototypes/oathwild/data/library-mobs.json`, drawn by its `js/client/render/library-mobs.js` with Grimring's loader + weapons); not used by Thousandvale or Rogueloot yet (owner decides per game). Not used anywhere yet: goblin warrior / shaman / shieldbearer, bandit archer, lizardfolk
> **Play:** LAN `http://<LAN IP>:8400/model-library/` (stable) · the page is not public; the GLBs + models.json ARE on GitHub Pages since 2026-11-15 (Grimring loads them)
> **Next:** when Thousandvale or Rogueloot is worked on, remind the owner these exist and ask whether to use them
> **Parked:** four-legged creatures (wolf, horse, dragon, boar…) — Meshy's auto-rig only does two-legged characters, so
> the owner dropped them (2026-11-11); a Blender rig would be the way if they come back

Rigged, animated 3D enemy models for any medieval-fantasy game, made with the **Meshy** service from **Codex**
reference sheets — the same workflow that made Kestrel's Meshy bodies (`avatar-3d/kestrel/meshy/README.md`). The page
shows every model in an orbit viewer with each animation clip, its numbers, the reference sheet and the exact prompt.

The owner's brief (2026-11-11): "Determine the best candidate enemy models… Goblin (melee, caster, and tank), Wolf,
Horse, Dragon… Skeleton, Zombie, Orc, Ogre. Avoid bosses, focus on enemies that can be used frequently as mobs. Avoid
abstract made-up fantasy things like orbs… traditional creatures… reusable in other games. Use all remaining credits."
Then: "If Meshy cannot rig 4-legged creatures then omit those." The Meshy subscription is cancelled; the last credits
expire around 2026-11-27, so this library is what they bought.

**The Kestrel male and female bodies are not for games** (owner, 2026-11-11) and are not in this library.

## The models

| id | Name | Stands in for (Thousandvale / Rogueloot) |
|---|---|---|
| goblin_warrior | Goblin Warrior | Hollowhorn Raider / Cutthroat, road raiders |
| goblin_shaman | Goblin Shaman | Hollowhorn Bonechanter, Slagborn Firecaller |
| goblin_guard | Goblin Shieldbearer | Hollowhorn Breaker |
| skeleton_warrior | Skeleton Warrior | Ossuary Knight, Barrow Husk |
| skeleton_archer | Skeleton Archer | Rattlebone Archer |
| zombie | Zombie | Drowned / Barrow / Sludge Husk, blight |
| orc_warrior | Orc Warrior | Hollowhorn Warcaller, Slagborn Raider |
| ogre | Ogre | Glade Warden / Cairn Sentinel re-skin, toll-bridge trolls |
| bandit | Bandit | Road Brigand (Thousandvale's most common enemy) |
| bandit_archer | Bandit Archer | Road Brigand archers |
| cultist | Cultist | Sky Cultist, Gravesworn Chanter / Keeper |
| lizardfolk | Lizardfolk Warrior | Mire Lurker, marsh country |

`data/models.json` is the catalog (look, height, clips, what each could stand in for, plus the Meshy task ids, credits
and file size the pipeline writes back). `data/spend.json` lists every paid job.

## What each model is

* One GLB (`models/<id>.glb`): one skinned mesh remeshed to about 8,000 triangles, Meshy's 24-bone humanoid skeleton
  (hips, three spine bones, neck, head, shoulders, arms, forearms, hands, thighs, shins, feet, toes — **no fingers, no
  face**), three 1K JPEG textures (colour, normal, metal/rough).
* Clips: `walk` and `run` (free with the rig) plus the row's library clips, renamed: `idle`, `ready`, `attack`,
  `attack2` / `cast2` / `block` / `shamble` / `scream` / `roar`, `hit`, `death`. Meshy's clips move the hips; a game
  that owns movement removes the hip travel (Kestrel's `js/glb-attempt.js` does exactly that, and also aliases the
  bones to Chibi 2's names and adds palm grip points — the way to plug these into a Chibi 2 game).
* Hands are EMPTY on purpose: weapons, shields and staves are separate models attached to the grip points, so a goblin
  can carry any weapon the game has. Hands can't close (no finger bones).
* Clothing and armour are part of the one mesh (not modular). Re-colouring needs a texture edit.

## Rebuild / add a model

1. Add a row to `data/models.json` (id, name, group, role, height in metres, `look`, `clips` = Meshy library ids → our
   names; `node avatar-3d/kestrel/tools/meshy.mjs library` lists the 678 library clips).
2. `node model-library/tools/sheet.mjs <id>` — Codex draws `ref/<id>/turnaround.png` (four views in one row, A-pose,
   empty hands, flat grey). Look at it before paying for anything; `--again` redraws.
3. `python3 -I model-library/tools/crop.py <id>` — cuts it into `front/left/back/right.png` (same scale, same band;
   figures that touch are split at the emptiest column).
4. `node model-library/tools/build.mjs <id>` — Meshy multi-image-to-3d (30 credits) → auto-rig (5, gives walk + run)
   → one animation request (3 per clip) → `avatar-3d/kestrel/tools/pack-glb.py` → `models/<id>.glb`. Steps already
   SUCCEEDED in `runs/<id>/` are never paid twice.
5. `python3 -I model-library/tools/sync.py` — rebuilds status/credits/size in the catalog, the card pictures and the
   sheet WEBPs from what is on disk (safe to run any time; fixes the catalog if parallel builds raced).

`runs/` (raw Meshy downloads, FBX, 2K textures), `ref/*/job/` (Codex working folders) and the PNG sheets/crops are
git-ignored; the committed sheet is `ref/<id>/turnaround.webp`, and the prompt is `ref/<id>/prompt.txt`.

## Files

| File | What |
|---|---|
| `index.html`, `js/library.js`, `css/library.css` | the page: cards, filters by group, orbit viewer with every clip, wireframe, numbers, sheet + prompt. `window.modelLibrary.select(id)` / `.state()` for tests |
| `data/models.json`, `data/spend.json` | catalog + every paid job |
| `tools/sheet.mjs`, `tools/crop.py`, `tools/build.mjs`, `tools/sync.py` | the pipeline above |
| `models/<id>.glb`, `models/<id>.webp` | the packed models and their card pictures |
| `ref/<id>/turnaround.webp`, `ref/<id>/prompt.txt` | the Codex reference sheet and its prompt |
