# Arcline

**Status:** building (started 2026-11-15) — round 0 (City Kit art) done; rounds 1–4 (world, city sim, defence, depth) in progress.
**Play:** http://192.168.1.34:8400/prototypes/arcline/ (stable, LAN) · live: https://games.radgh.com/arcline/ once published.
**Next:** finish the city view (ships strip, nests + attacks wired), title + world map screens, then round 5 polish and publish.
**Parked:** trade routes between your own cities (owner: "tbd"); shared online world; controller support. See `docs/PLAN.md`.

A SimCity 4-style isometric city builder: a futuristic cyber city (skyscrapers, hotels, neon) on an alien world,
held behind walls and powered turrets against native wildlife that flocks in from its nests. No units. You generate a
world, pick a region of a mixed-size region map, land a Colony Core, and grow — people arrive by ship (that's the main
way a city grows), zoning decides where they live and work.

- **Plan + owner rulings:** `docs/PLAN.md` (§0 overrides everything), the owner's own words: `docs/OWNER-BRIEF.md`.
- **Code map:** `docs/ARCH.md`. Sim = `js/sim/` (pure, tested in node). City view = `js/render/` + `js/ui/` + `js/main.js`.
- **Art:** baked from `../../citykit/` (procedural three.js models → iso 2D day + night-lights pictures).
- **Feel:** effects follow `docs/research-boom-feel.md` (why Kindlewild's meteor felt good and Stoneward's didn't).
- **Tuning:** every balance number is in `data/tuning.json`; press ` (or add `?tune`) for the tuning panel; paste its
  Save block to Claude → `node tools/apply-tune.mjs arcline --why "…"` writes it and logs it in `docs/feel-log.md`.

## Tests

`node --test prototypes/arcline/tests/*.test.mjs` (sim), `tests/walk.mjs` (every screen, strict), Playwright specs.

## History

- 2026-11-15 — planned in a Q&A with the owner; City Kit (round 0) built; sim core (world, terrain, networks, zoning
  growth, arrivals-first population, budget, land value, industry, milestones); city renderer + tools + HUD.
