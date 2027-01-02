# Act 3: "Nobody Buries a King" (plan, 2027-01-01)
Both crown pieces turned north and up. The last act is snow: a dead pass, a frozen lake with an army under it, and the hall where the king still sits.

**What really happened.** King Aldred the Second knew he was dying and did not want to. As long as the crown was whole he could be buried, so he broke it himself and paid three servants to carry the pieces away: the bell warden, who rang so nobody would sleep; the ferryman, who let nobody cross; and his own guard captain, who stands at the door. Nobody is allowed to end until he ends. That is why the dead get up.

**Mood:** blue-white evening, low sun, long shadows, blowing snow, warm windows; indoors dark timber, gold, tattered banners, cold green fire.

| Place | id | Kind | Level | What is special |
|---|---|---|---|---|
| Last Hearth | `lasthearth` | town in a mountain inn yard, half snowed in | – | the innkeeper, the gravedigger (a survivor of the nine), fur trader; captain, keeper and sister come along |
| The Cold Stair | `coldstair` | open, climbing W→E: cliffs, switchbacks, rope bridges, shrines | 20–23 | gusts of snow that push you; campfires you can light: near one nothing chills you |
| The Glass Lake | `glasslake` | open, a frozen lake, wrecked sledges, an army standing under the ice | 23–26 | sliding ice, cracks that open under big blows, the host breaks out where you fight |
| The King's Road | `kingsgate` | castle outworks: walls, gatehouse, ballista yard | 26–28 | three gate chains to drop (guarded), siege engines that shoot at you |
| The Long Hall | `hall1` | indoors, set `hall`: feast tables, pillars, banners | 28–29 | the dead feast; they stand up table by table |
| The Empty Throne | `hall2` | indoors, boss | 29–30 | **Captain of the Guard** half-way, **King Aldred** at the end |

**Monsters:** frozen soldier (shield wall, three looks), pikeman, frost archer (arrows that chill), ice hound pack, snow crow, banner bearer (the ones near him are faster; kill him first), frost witch (walls of ice), ice giant (throws boulders, big slam), house servant (throws plates, runs), royal guard (front shield, charge), the Captain (boss one), King Aldred (boss two).

**King Aldred, three phases.** 1: seated, the crown's empty place glowing; he commands guards and throws blades of light from the throne. 2: he stands, great sword: long sweeps, leap to where you were, rings of ice with gaps. 3: he puts on the crown pieces he tears from YOU (they fly to him): the hall goes dark, only braziers that you light are safe ground.

**Quests:** up the stair; the gravedigger's two missing friends; light the three beacon fires; drop the gate chains; the Captain; bury the king (the last step is a choice-free scene: everybody who was dead lies down, all over the map).

**After it:** the end screen with the party's numbers, Nightmare opens (already built), arena survival and random missions at Last Hearth.

## Art lists (ids the code will ask for)
**Monsters** (`tools/art/foes_*.py`, same pack and painted picture as act 2; every one with idle, walk, run where it fits, attack, attack2, death; hit frames noted)
| id | what | extra clips |
|---|---|---|
| `icebound`, `icebound-b`, `icebound-c` | frozen soldier of the king's host: sword, torn blue-grey surcoat, ice grown over one side; three looks (helmet, hood, bare skull with frozen beard) | `rise` (breaks up through ice) |
| `pikeman` | long pike, kettle hat | attack = long thrust |
| `frostarcher` | tall bow, white cloak, quiver of ice arrows | `shoot` |
| `icehound` | gaunt white hound, ice spines on the back | own beast skeleton |
| `snowcrow` | big white crow, black beak | flies |
| `bannerman` | carries a tattered tall royal banner | `call` (plants and raises it) |
| `frostwitch` | old mountain woman in furs, antler comb, ice lantern | `cast`, `cast2` (raises a wall) |
| `icegiant` | 3.6 m, hide apron, tree-trunk club, frozen beard | `slam`, `throw` (boulder) |
| `servant` | dead house servant in livery, stack of plates | `throw` |
| `royalguard` | full gilded plate gone dull, tower shield, halberd | `charge`, `bash` |
| `guardcaptain` | boss, 3 m, black and gold plate, two-handed axe, one piece of old banner as a cloak | `sweep`, `slam`, `charge`, `roar`, `wake` (stands up from kneeling) |
| `king` | last boss, 4.2 m: King Aldred, gaunt, great white fur cloak, gold plate, long grey hair, bare brow with the dent where the crown sat, great sword | `seated` (loop), `point` (from the throne), `wake` (stands up), `sweep`, `slam`, `leap`, `roar`, `crowned` (puts the crown on), `kneel` (end), `death` (lies down calmly, hands on the sword) |
| `king-crowned` | the same king wearing the mended crown, eyes lit | shares the skeleton |
| townsfolk | `innkeeper` (quest giver, stout, apron over furs), `gravedigger-old` (the last of the nine, spade, bandaged hand), `furtrader` (merchant), `tinsmith` (smith), `mountainfolk1`, `mountainfolk2` | idle, talk, walk |

**Scenery** (`ART_SET=snow`: `snow-atlas.png`, `manifest-snow.json`, `assets/ground/snow.webp` + `snow.json`)
- Pack `snow` (open): snow pine x4 (one bare, one fallen), snow boulder x4, cliff edge pieces (4 m: straight, corner in, corner out, end; 4 m high), ice cliff x2, icicle fringe, snow drift x3, frozen bush x2, dead grass tuft in snow, mile post, shrine with a bell, prayer flags on a line, rope bridge (4 m pieces + posts), stairs cut in rock (4 m), cairn x2, campfire unlit / lit, broken sledge x2, tent wreck, frozen cart, ice spike x3, cracked ice plate, soldier under the ice x3 (flat figure seen through ice), fish hut, hole in the ice, ladder, castle outworks: wall 4 m, wall end, tower, gatehouse with portcullis (separate), ballista, chain winch, brazier on a tripod, banner pole, barricade, spears in the snow, way-stone in snow.
- Pack `hearth` (town): inn (big, galleried, lit windows), stable, smithy, chapel, three houses with snowed roofs, woodpile x2, well under a roof, market sledge (merchant), notice board, lantern post, lantern string, fire bowl, bench, barrels and crates in snow, snow heaps along paths, fence, gate arch, snowman with a helmet.
- Pack `hall` (indoors, same piece ids and sizes as `crypt`/`sluice`, prefix `hall-`): floors (plain, worn, rug x3, broken), walls timber + stone with banner / window with blue light / shield / hearth / torch, corners, piers, pillars carved + broken, stairs, throne on a dais (separate, 8 x 6 m), feast table (whole, broken, overturned), bench, chair, fallen chandelier, hanging chandelier, candelabra lit / unlit, brazier unlit / lit, armour stand, royal tomb, treasure heap, barrels, pots + broken, bone pile, tattered banners, great doors (closed, open), rubble, coffin.
