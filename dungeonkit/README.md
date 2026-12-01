# Dungeon Kit

**Status** — Local review build verified on 2026-12-01. Blackpine Camp is a new two-tier outdoor site. The Catacombs adapts Oathwild's existing three-floor layout, including its ramp links, chapel lever, and secret crypt.

**Play** — Open `http://localhost:8401/dungeonkit/` on this PC or `http://192.168.1.111:8401/dungeonkit/` on the LAN. The Playground experiments list also links here. Use `?site=catacombs&seed=42` to open the Catacombs directly.

**Next** — Use the exported Blackpine plan in a local Oathwild integration branch. Wire walk and bridge links to the game's collision and movement, then implement the lift and ferry with authoritative rider state. Connect the boss objective to the actual encounter and verify co-op behavior on the same seed before enabling a live game entrance.

**Parked** — Free movement and collision in this review page, game combat, multiplayer synchronization, sky and space art sets, and a dedicated layout editor. The format already supports disconnected regions via portals, non-enclosed areas, and multiple elevations.

## Review route

1. At Blackpine, take the key at Scout Post. Return to Woodland Trail and enter Stockade Yard.
2. Cross the bridge and divert the millstream at Sluice Works. Return to the yard to release the lift brake, then come back and ride the lift. The platform waits at each end and the rider stays aboard until the destination dock.
3. At Captain’s Lookout, guard to create an opening and strike three times. Ride the ferry to Ridge Escape and finish the route.
4. Change the seed to compare optional branches. Switch between plan view and third person during the same session. Use the floor selector in plan view and export the generated JSON.
5. In the Catacombs, find the optional hidden latch at Old Chapel and the required lever at Lever Chapel. Reach the throne, defeat the Deep King using the same review controls, and finish.

The review uses guided travel between areas and a turn-based duel. Its geometry is a schematic display of routes and footprints. The Catacombs retains its real room layout and gate topology. The game's tile-accurate collision, chasms, monsters, alternate entrances, and camera collision stay in Oathwild. Blackpine reuses Tree Kit pines, Biome Kit rocks, and House Kit fences. Its generated anchors can also be consumed by a renderer with entirely different art.

## Game-facing contract

- `js/plan.js` produces and validates a plain JSON `dungeonkit/1` plan. Levels and areas have stable IDs, elevations and footprints. A site brief can pin required areas, vary placement, and pick optional branches by seed. Layout adapters can supply their own geometry and use the same plan.
- Links have a direction, world-space route, travel mode, and optional objective prerequisites. Walk, ramp, bridge, portal, lift, moving platform, and optional jump all use the same connection model. Validation checks objective references, route endpoints, deadlocked objectives, and a way to finish with jumping disabled.
- Objectives have a location, kind, and optional prerequisite IDs. An engine can award an objective ID from actual combat, an interaction, an inventory action, or a quest. Gates and exit conditions read those IDs. The renderer gets named asset anchors with seeds, kinds and positions.
- `js/session.js` is a reference route session and contains the deterministic platform schedule. `js/view.js` and `js/page.js` are browser-only. Game engines should use their own physics, collision, saves, and camera with the exported plan.
- `js/catacombs.js` is the Oathwild-specific layout adapter. No changes to Oathwild's dungeon runtime are needed to use it in the review page.

## Claude handoff

The shared format, outdoor generator, Catacombs adapter, playable reviewer, and kit asset anchors are implemented. Treat the local review as the baseline before adding a dragon’s lair. A useful lair brief would start with an outdoor approach, connect to a cavern with a locked shortcut, and reserve a boss arena and event anchors without assuming a particular camera or renderer.

Run `node --test dungeonkit/tests/plan.test.mjs tests/experiments.test.js` for deterministic generation, export compatibility, both campaigns, platform schedules, and the homepage listing. All 13 checks passed. Run `npx playwright test dungeonkit/tests/review.spec.js` for the complete Blackpine route, JSON export, camera switching, and Catacombs floor selection at a phone-sized viewport. That test passed on Chromium. A physical phone and multiplayer movement remain untested. The broader Thousandvale public-list suite reported three failures about other game paths. Targeted static checks served the new kit and its Catacombs dependencies.

Update this status and the pointer in `../CLAUDE.md` after each implementation round.
