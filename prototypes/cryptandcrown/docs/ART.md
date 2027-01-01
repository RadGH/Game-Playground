# Crypt and Crown: art brief

Look: the chunky painted look of Twenty Ages (`../../twentyages/docs/ART.md`: read it first, its tools and its rules apply), but heroes are seen **from a metre away** as well as from 25 m. Everything from our own Python scripts in Blender (`D:\Blender 5.2\blender.exe`). Never another game's assets, no fal.ai, no tribal stereotypes, no revealing outfits.
Blender and browsers take turns through `../../tools/browser-guard.cjs` (see `twentyages/tools/art/build.py`): one heavy job at a time on this machine, never `HEAVY_LOCK=0`.

## Heroes
- 2.0 m tall, facing -Y in Blender, slightly big head, hands and weapons; 5,000-8,000 triangles dressed. Smooth joints (two bones per vertex). Real faces: brow, nose, lips, jaw, ears, eyes with whites, iris and lids; hair as shaped locks; hands with thumb and separate fingers in a relaxed curl. Cloth with folds modelled in, thick edges, stitched trims, buckles, pouches.
- Every hero is one designed person with a strong outline that differs from the other nine.
- Body pieces as separate meshes: `head`, `hair` (+ `beard`), `torso`, `arms`, `hands`, `legs`, `feet`. Starting clothes are gear pieces.
- Gear pieces per slot `helm chest gloves boots belt main off`. Robes and capes move: bones for skirt and cape.
- Skeleton `champion`: lower bones first (hips, thighs, shins, feet, toes, skirt front / back / left / right), then `split`, then spine, chest, neck, head, shoulders, arms, forearms, hands, two weapon bones, cape 1-3. 30 frames a second.
- Clips: `idle run walk cast1` (one hand throws, 0.5 s) `cast2` (both hands push) `cast3` (arms raised, for rings and summoning) `channel` (loop) `swing1 swing2 stab smash shoot dodge` (a roll, 0.45 s) `hit death revive drink show` (a proud gesture for the character select, 2.5 s, ends in idle) `stand` (calm loop for the character select). Runs have weight, casts a clear wind-up, `hit` frame where the spell leaves.

## Files
`assets/models/<pack>.glb`, `champion.json/.bin` merged into our `rigs.json` / `rigs.bin`, `manifest.json`, own atlas `assets/models/heroes-atlas.png` (2048, same alpha rule is NOT used here: alpha = glow, 255 = shines by itself).
Worlds: `graves`, `crypt`, `stonewell` packs use the Twenty Ages atlas format with our own atlas `world-atlas.png` (2048), alpha = glow.
