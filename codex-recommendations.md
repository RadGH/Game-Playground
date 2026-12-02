# Codex recommendations for Playground

Use this as the backlog when planning reusable kits. Read [Dungeon Kit](dungeonkit/README.md) for the active implementation and its acceptance checks. Pick a scoped backlog item when it fits the current task, and coordinate with any agent editing the same files.

| Area | Next action | Acceptance check |
|---|---|---|
| Tabard | Version an appearance preset for body, face, hair, colors, and equipment slots. Keep game item IDs in each game's mapping. | The same traveler loads in the dressing room, Oathwild, and Wyrmroad. Older saved looks still load and missing gear has a visible fallback. |
| Tabard fit and memory | Regenerate the hair-fit report against current gear. Align the browser test with current kettle-helm behavior and inspect any reported intersections. Evaluate sharing composed textures for repeated NPC appearances. | Unit and browser checks agree. Measure a repeated-outfit crowd on a physical iPhone before and after any texture change. The prior 48-character check used a phone-sized browser. |
| Tree Kit and Biome Kit | Let a biome weather preset drive Tree Kit wind, rain, and wetness. | One seed previews in clear and storm weather with consistent conditions across the scene. |
| Fauna Kit and Crowd Kit | Verify one herd and one mount in a game. | Check speed-matched gait on slopes, turns, rider alignment, trunks, and narrow gates. |
| House Kit | Measure the existing unit suite and add appropriate tests to the root command, which omitted House Kit at review time. | Normal test runs cover layout, collision, road connectivity, and roof clearance. |
| Icon Kit | Extend the review page with game coverage for authored art, legacy glyphs, and generic fallbacks. | A game can identify missing art and repeated generic hotbar icons from its own data. ✅ Done 2026-12-01: Icon Kit **Coverage** tab, an adapter per game (Oathwild, Wyrmroad; Larkfield listed), tests (`iconkit/README.md`). |
| House Kit settlement presets | Add reusable market-town and frontier-outpost data with activity anchors for stalls, workyards, stables, and patrols. | Splat Town can show how the anchors work with villagers at street level. |
| Spell Lab | Add presentation recipes that pair Icon Kit glyphs, wind-up, projectile or ground markers, impact, and Sound Lab cues. | One projectile and one ground spell work in a separate consumer with its own combat rules. ✅ Done 2026-12-01: `spellkit/data/recipes.json` + checks, Fireball and Frost Field in the Recipe Range (`avatar-3d/spellkit/range/`), tests. |

Codex is a good fit for schema compatibility, integration fixtures, performance measurement, and test and asset checks. Claude can continue owning game content, outfit direction, and larger feature rounds. Use separate worktrees for overlapping work.

Prior Tabard check ran two unit files with 18 passes and one failure. The checked-in hair-fit report listed 19 intersections, including kettle-helm cases. Re-run against the current assets before treating those intersections as current defects. The broader House Kit run was stopped before completion.
