# Girderfall — research and brainstorm (2026-12-24)

Short research before any code: how physics demolition games make buildings break, and what fits a phone.

## How others do it (and what we took)

| Technique | Who uses it | What we took |
|---|---|---|
| **Rigid bodies joined by breakable constraints.** Every part is a body; a constraint between two parts is deleted when the force or twist through it passes a limit. | The usual set-up for destruction in physics engines (Bullet's fracture demos, Erwin Coumans' SIGGRAPH 2011 course notes: "pre-fracture the model, connect the pieces with breakable constraints"); bridge-building games. | The whole structural model. Limits come from the material and the size of the joint (`js/rules/blueprint.js jointStrength`). |
| **Pre-fracturing.** A part is cut into pieces ahead of time (or by a fixed rule at the moment it breaks), not by simulating cracks. | Most games; Smash Hit breaks glass by rule at the hit point when the impulse passes a threshold. | Concrete, brick and wood are cut into up to eight chunks by a seeded rule when a hit carries enough energy (`js/rules/fracture.js`); glass cracks in a spoke-and-ring pattern from where it was hit (`js/render/fx.js shatter`). |
| **Stress read back from the solver.** The solver's own impulses (lambdas) per constraint say how hard each joint is working. | Jolt, Bullet and PhysX all expose them. | Each awake joint's force and twist are read after every step; pulling, sliding and twisting add up to a load from 0 to 1; pushing never breaks a joint. |
| **Plastic hinges for metal.** A real steel joint first yields (bends for good at a roughly constant moment) and only tears after a large rotation. | Structural engineering; soft-body vehicle games do it with beams. A 2018 paper (Li et al., "Energized Rigid Body Fracture") notes that plain deletion of constraints loses the stored energy. | A steel joint past its yield stops holding its angle and resists with a fixed friction torque instead (Jolt's six-axis constraint: rotation freed, `SetMaxFriction`), weakening as it bends and tearing at a limit. The page draws the girder ends curved by half the hinge's angle each. |
| **Voxels.** The world is small cubes; anything not attached falls. | Voxel destruction games. | Not used: needs a voxel renderer and loses the feel of girders and slabs. |
| **Rope as a chain of bodies** vs **rope as a distance limit.** | Both are common; chains wrap round things but are heavy and jitter. | A distance limit (only pulls) drawn as a sagging tube. Cheap and stable on a phone. Wrapping round corners is a later round. |

Sources read: the Bullet / SIGGRAPH 2011 destruction course notes (pybullet.org), a write-up of real-time destruction techniques
(riordan-dc.github.io, 2023), the Smash Hit developer's post on procedural glass breaking (gamedeveloper.com), Li et al. 2018
"Energized Rigid Body Fracture", and Jolt's own headers (`vendor/jolt/types.d.ts`). No other game's art, names, levels or
sounds are used.

## The Jolt spike (node, before building anything)

A ten-storey frame of 350 parts and 1,106 joints, single-thread WebAssembly build:

- It stands, and falls asleep (0.02 ms a step asleep). Awake it costs **about 8 microseconds a joint a step**; bodies
  and contacts are cheap next to that. So: few joints per part (a slab hangs on two beams, a column runs through the floor),
  colliders 2 cm smaller a side so joined neighbours never rub, and everything asleep until touched.
- Six of twelve ground columns removed: it tips, joints break by their real load, the top lands 20 m away.
- Found later, each cost an hour: the solver reports a locked joint's force in **world axes as applied to body 2** (not in the
  joint's own frame); a joint does **not wake** a sleeping body (a sleeping part holds its neighbours up like a rock), so a
  building is woken whole when first touched; the plain fixed constraint exposes no lambdas in this build, the six-axis one does.

Rapier (also vendored) was not spiked: Jolt already runs in this repo (Drive Kit), exposes the lambdas and the friction hinge
this design needs, and passed the spike.

## Ideas kept for later rounds

- Ropes that wrap round corners; chains; a magnet crane; hydraulic jacks that push; thermite that melts slowly through steel.
- Fire that spreads through wood; water mains that burst; gas tanks.
- Stress colours (a view that paints each joint by its load) as a planning aid.
- Timed sequences as a timeline bar instead of a fuse per charge.
- Dust that drifts with wind and settles on cars; neighbours' car alarms.
- A level editor on the sandbox (blueprints are already data).
- Daily job with a seed; ghosts of friends' collapses.
