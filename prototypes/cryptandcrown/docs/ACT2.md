# Act 2: Low Water

Written 2027-01-01. Act 1 is the moor: warm autumn, evening, graves. Act 2 must look like another country at first sight: **a drowned fen in a pale morning mist.** Cool green and silver light, black still water, pollard willows, reeds, boardwalks, stilt houses, green lanterns. Clear to read from above: water dark and calm, paths light (boards, pale mud), enemies stand out from both.

## Story
The king's crown was broken and handed round among the dead. The Bell Warden had one piece. The second went down the river. At Reedholm the water has risen for nine weeks although it has not rained. Somebody below the old Sluice keeps the gates shut: the Last Ferryman, who was paid with a piece of the crown to take the king across, and never let anybody off the boat again.

## Places
| id | name | what | levels |
|---|---|---|---|
| `reedholm` | Reedholm | town on stilts: boardwalk square round a great eel-smoking fire, houses on posts, moored boats, the ferry bell. Reached by barge from Stonewell after act 1 | town |
| `causeway` | The Causeway | long fen: a road of boards and banks between pools, side islands (eel traps, a wreck, a hermit's hut, a stone circle half under water) | 9 to 12 |
| `netherwick` | Nether Wick | the drowned village: roofs and chimneys out of the water, a leaning church tower, streets knee deep, gardens on banks | 12 to 15 |
| `sluice1` | The Sluice House | waterworks under the hill: brick vaults, channels with black water, iron pipes, valve wheels, grates | 15 to 16 |
| `sluice2` | The Deep Locks | the lower floor, ends in the lock basin where the Ferryman waits with his boat | 16 to 18 |

## Who lives there (ids of the models in brackets)
| id | name | behaves | look |
|---|---|---|---|
| `drowned` | Drowned Man | melee, slow, many; some rise out of the water beside you | swollen grey-green corpse in soaked clothes, weed over one shoulder, a shell or two, long wet hair; 3 looks (`drowned`, `drowned-b` a woman in a torn dress, `drowned-c` a fisherman with sou'wester) |
| `leech` | Fen Leech | swarm, quick, drains | fat glossy black-olive leech as long as an arm, round toothed mouth, rears up to bite |
| `toad` | Mire Toad | leaps at you (charger), heavy landing | waist-high warty toad, ochre belly, gold eyes, wide mouth |
| `spearfisher` | Eel Spearer | throws barbed spears from afar | lean drowned fisherman, three-pronged eel spear in the hand, bundle of spears on the back, net over the shoulder |
| `sedgewitch` | Sedge Witch | caster: poison pools, lets reeds hold you | tall bent woman of reeds and bog cloth, heron skull mask, bulrush staff with a green lantern |
| `wisp` | Marsh Light | floats, lightning that leaps between heroes; blinks away | pale green-blue flame with a small lantern cage of bones round it |
| `midges` | Midge Cloud | fast flying swarm, weak, annoying | a ball of some 30 big midges (one model, wings as thin quads) |
| `mudback` | Mudback | slammer brute: mud slam that slows | hulking man-high heap of mud, roots and planks, old boat rib as a shoulder, no neck, small pale eyes |
| `diver` | Lock Diver | shield: armoured front, slow | drowned lock-keeper in a riveted copper diving helmet, lead boots, one big round hatch lid as a shield, boat hook |
| `ferryman` | The Last Ferryman | boss, about 5 m | giant gaunt ferryman in a long oilskin coat crusted with mussels, wide hat rotted to its brim, beard of weed, a whole rowing boat on his back like a shell, a lantern hanging from its bow over his head, a huge oar with an iron blade in both hands, one piece of a golden crown hammered into the hat |
| townsfolk | `ferrywoman` (quest giver, broad, one eye, pipe), `eelsmith` (smith), `peddler` (merchant on a raft), `fishfolk1`, `fishfolk2` | stand and idle | fen people: oilskins, clogs, reed hats, woven eel baskets |

The Ferryman's blows: wide oar sweep, oar slam in a line, anchor on a chain thrown and dragged back, the flood (lanes of water roll through the basin, step between them), the toll (calls the drowned).

## Who does what
- Foe art (helper): models, moves, pack `manifest-foes.json`. Files `tools/art/foes_*.py`.
- Fen art (helper): `tools/art/fen_*.py`, own painted picture `assets/models/fen-atlas.png`, `assets/models/manifest-fen.json`, ground `assets/ground/fen.webp` + `fen.json`, models `assets/models/fen.glb`, `reedholm.glb`, `sluice.glb`.
- Rules, water, drawing code, story, sound (main session): everything in `js/`, `tests/`, `css/`, `tools/*.mjs`.
