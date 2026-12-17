# Wyrmroad — the whole story (Acts I–III)

Owner, 2026-11-21: "add act 2 and 3 continuing the story. Act 2 should offer some other choices and both act 2 and 3
should change drastically depending on your choices, not just minor alternations like a different enemy appears, but
entirely different paths, different bosses, different cinematics. More story/cinematics, that's fine, that's the whole
point. Go crazy building up to the final boss fight." Also: "what happens with the dragon that was unchained or kept
chained, either becoming friendly or the final boss perhaps depending on other choices."

Every name, place and line below is original (playground rule: no third-party names; see docs/banned-names.md).

## Shape

```
Act I  The Wyrmroad (8 chapters: R7 added Fenmere Crossing + The High Pass)  ── choice at the wyrm's crown ──┐
                                                                              │
     ┌──────────── "Break the chain" (free) ─────────────┐   ┌──── "Take the lantern" (hold) ────┐
Act II  The Undermaw: Brokenreach → The Underway →              The Lantern Crown: Kingsway → Gallows Moor →
        Glowroot Hollow → Bellwater (R8)                         Rookhaven → The Kiln (R8)
     ── choice at Bellwater ──┐                                 ── choice in the Kiln ──┐
     "Ring the bells"  "Chain her over the pit"                 "Keep the lantern"  "Smash the lantern"
         (bond)              (seal)                                  (crown)              (break)
Act III  The Land Awake    The Wyrm's Wrath                     Crown of Lanterns     Unbound Fire
         Halvenmark         Ashfall → Bell Foundry →             Siege of Halvenhold → The Wild Wyrm →
         Halvenhold → On    The Great Bell Tower                 Millbrook's Last      Wraithlight Abbey →
         the Wyrm's Back →  FINAL: Ossmara the                   the Gate → Inside the    The Burning Crown
         The Undermaw       Unforgiving                          Lantern               FINAL: the Lantern
         FINAL: the                                              FINAL: Aldric         Wraith (Ossmara
         Undermaw (Ossmara                                       Eternal (Ossmara      fights beside you)
         fights beside you)                                      leashed, beside you)
```

28 chapters in all (R8: Glowroot Hollow, Gallows Moor) and four optional side paths; any one play-through is 15 (8 + 4 + 3). Four endings. 18 new bosses (+ 2 in R8, + 4 side-path mini-bosses). The wyrm (her name is
**Ossmara**, learned in Act II) is a friend on two paths, a leashed weapon on one, and the final boss on one.

**Her body (owner 2026-12-16, D4: "Dragons would not go well")**: Ossmara is NOT a dragon. She is a wingless serpent of
stone, moss and roots — the land itself; the Wyrmroad runs along her back. She moves through the earth: she rises out of
the ground, sinks back into it and surges through hills and mountainsides. Her fire comes UP through cracks in the road,
never down from the sky. Her brood on the wrath road are ash imps led by the Imp Queen (the Brood Mother); the creatures
of her spine are stonelings. Lines that said she flies, has wings or fights "above the clouds" were rewritten (R2) with
the same story beats.

**Saved and online (Round 3):** each hero's story lives in its save (save **v4** since R7: `story.reached`, `done`,
the two road choices, endings, and `flags` + `got` — every choice with a price and what it gave; older saves load and keep
their place, an added chapter behind one already cleared is passed by). Online (**protocol 8**) each device answers for its
own hero; the choices that change the chapter or the road are the host's; a "Just watch" seat is never asked.

Progress follows the hero's choices (`js/sim/route.js`). A choice is made when its scene is reached in play; replaying
that chapter lets the hero choose again (the road after it changes; chapters done on the other road stay done).

## Act I, R7 (2026-12-17): two new chapters

Millbrook → Thornwood → **Fenmere Crossing** → Saltmere Docks → Greyspire Abbey → **The High Pass** → The Spine →
Crownhollow (levels 1, 3, 4, 5, 7, 8, 9, 11; every Act I chapter gives three quarters of its old experience, so eight
chapters bring a hero to the same level six did). Old saves keep their place: an added chapter (`added` in
data/acts.json) that lies behind a chapter already cleared is open to play but never in the way (`progressOf`).

- **Fenmere Crossing** — "The stones go by water". After Thornwood Maud sends you east through the fen; Nell the
  reed-cutter tells you the Rooks' boats went through at midnight, low in the water, and that Hobb the Ferryman holds the
  only ferry over the deep water. A plank-and-mud causeway across the fen at dusk (Water Kit fen water both sides,
  House Kit plank footbridges to the reed-cutters' island, fishing huts, racks, boats, Hobb's moored ferry, Biome Kit
  reeds / cattails / lily pads, willows and snags, herons, frogs, midges). Rook smugglers (pole fighters), **bog folk**
  (the Model Library lizardfolk, with painted spears, clubs and hatchets) and **bog lurkers** (fal). At the third
  fight the toll-man stands by the ferry: **pay** (120 gold, the ferry carries you past the fight) or **fight the crew**
  (one more squad, their strongbox). Boss **Hobb the Ferryman** (Tabard): pole jabs and sweeps, a thrown boat hook that
  pulls you in, a pole slam into the mud, his crew called in. If you spared Maud she walks in before the fight with two
  of her wolves. Outro: Hobb names who pays for the stones — Captain Vessa of the Lantern Guard, at Saltmere.
- **The High Pass** — "The stones go up the mountain". After Greyspire, Grell finds deep cart tracks: Brother
  Halloran's caravan is taking the stones up to the Spine. A cart track through snow (House Kit carts, hay carts, crates,
  sacks, waystones; Tree Kit pines behind; Biome Kit snow drifts, ice and rock spires; falling snow and
  wind; hawks over the peaks; the wyrm's spine close now). Caravan guards in shield walls (a pale Lantern Guard), zealots,
  acolytes, hounds, crossbows. Boss **Brother Halloran** (Tabard, tower shield): mace, shield rush, a lantern beam, a
  shield wall of guards. Outro: the last carts on the edge — **cut the ropes** (fewer zealots on the Spine) or **take the
  strongbox**.

## Choices with a price (R7)

Owner 2026-12-16: "Choices could effect outcome or grant benefits for trade off." Thirteen choices (R8: the glowcap; data/choices.json,
js/sim/choices.js). Each is a designed card (js/ui/choice.js): who asks, the question, two options side by side (stacked
on a phone) with what you GAIN in green and what it COSTS in red, in numbers, and the later scene it changes in gold.
A choice is asked in a closing scene (an `["@ask", id]` line; the lines after it follow what was picked) or by a spot
in the street (a person or a shrine you use with Spell/Action). Each hero keeps their own (`story.flags`); one that
changes the chapter itself (the ferry, the chase) is the lead hero's — online, the host's. Gold and gear are given the
first time only; a toll is paid each time. Replaying a chapter asks again.

| Where | Choice | Gain | Cost |
|---|---|---|---|
| Millbrook (end) | Grell: let him get up / take his sabre | Grell fights beside you +25% in Act I · a Storied weapon now | no gear · Grell −20% in Act I; his Saltmere line changes |
| Millbrook (end) | The Rooks' purse: keep / give back | +150 gold · the Peddler −10% in Act I | the Peddler +15% in Act I · no gold |
| Thornwood (end) | Maud: let her go / take her cloak | her wolves at Fenmere, a gift · a Storied armour set | no gear · no wolves, no gift; she mentions it at Brokenreach |
| Thornwood (end, if spared) | The thorn-mark: take / refuse | +20% spell damage in Act I · full health | −10% max health in Act I · no bonus |
| Fenmere (spot) | The ferry: pay / fight the crew | skip the third fight · the crew's strongbox (gear for everyone) | 120 gold · one more squad |
| Saltmere (end) | Vessa: let her go / take her sword | one fewer Lantern squad in each Greyspire fight · a Storied weapon | no sword · Greyspire at full strength; her Wraithlight lines change |
| High Pass (end) | The caravan: cut the ropes / take the strongbox | one fewer zealot squad in each Spine fight · a Storied trinket | the strongbox falls · the Spine at full strength |
| Brokenreach / Kingsway (spot) | The Blood Bell: ring / leave it | +15% damage in Act II · food as usual | food heals 30% less in Act II · no bonus |
| Brokenreach (end) | Marrow: let him be / take his lantern | two of his hollowborn beside you against Aldric · a Storied trinket | no gear · nobody beside you |
| Kingsway (end) | Orsolya: let her keep her shield / take it | one fewer Silver squad in each Siege fight; she speaks for you there · a Storied off hand | no gear · the Siege at full strength |
| Rookhaven (spot, after the boss) | Grell runs: let him go / chase him | — · Grell's Lucky Hook for certain | no hook · one more fight now; Millbrook Bars the Gate +20% enemy health, +10% damage |
| The Kiln (end, before the lantern) | Sabel: leave her the staff / take it | your spell charges 15% faster in Act III; she is remembered at the road's end · a Storied weapon | no gear · no blessing |
| Glowroot Hollow (spot, R8) | The glowcap from Old Pim: eat it / no | your spell charges 25% faster in Act II · full health | −10% max health in Act II · the spell as usual |

"Finish" never kills: every boss who is beaten and
robbed still has their later scenes — Grell, Maud, Vessa, Orsolya and Sabel appear again.

## Act II, R8 (2026-12-17): one more chapter on each road

Levels re-spread so the new ones fit: Act II 12, 13, 14, 15 on both roads, Act III 16, 17, 18 (the cap stays 20); each
new chapter's gear is its neighbour's tier, its enemies halfway to the next (`foeTier`). Old saves keep their place
(`added`: a hero already past it finds it open, never in the way).

- **Glowroot Hollow** (free road, between the Underway and Bellwater) — "Where the roots glow". Maud leads the way
  under the hills to Bellwater: a cavern of giant mushrooms and crystals glowing teal and violet (Biome Kit mushroom
  forest + crystal fields, repainted for the dark by the Dungeon Kit's glow paint), the Undermaw's roots down the walls
  and fallen through the hollow (Tree Kit), spores drifting. Hollowborn, root callers, shades, wingspawn and the new
  **sporelings**. **Old Pim the glowcap-picker** offers a glowcap (choice 8). Boss **the Rootmother** ("the hollow's
  heart", a root caller grown huge): root lashes, root snares, a spore cloud that lingers, sprouts more of her children,
  spore rain in her second phase. Outro: the roots let go; the ones on Ossmara are thinner now.
- **Gallows Moor** (hold road, between the Kingsway and Rookhaven) — "The Queen's hounds". Bryony the shepherd warns
  you off the road: the Queen's patrols sweep the moor and Sir Aubel's hounds have your scent. Open moor in a low fog
  (Biome Kit moor + gloom hills), a drystone wall, empty crossroads gibbets and beacon fires (two new House Kit pieces),
  standing stones, crows. The Queen's Silver (knights, archers, bounty hunters, levies) and the new **warhounds**.
  Boss **Sir Aubel**, the Queen's hound-master (Tabard): spear, a thrown net that slows, hounds loosed, a horn blast
  and a charge in his second phase. Outro: the hounds will not run for him now; Bryony points east to Rookhaven.

## Side paths (R8)

Optional chapters off the road (`side: { after }` in data/acts.json): on no route, never needed for an ending, open
once the chapter they leave is cleared, shown on that chapter's map as a fingerpost on a dotted spur. A short story
scene, one or two fights, a mini-boss, then each hero picks ONE of three pieces of gear for their class (Rare or better
the first time, Fine or better on a replay).

| Side path | Off | Place (kits) | Enemies | Mini-boss |
|---|---|---|---|---|
| **The Tide Caves** — "The wreckers' cove" | Saltmere Docks (Act I, level 6) | a cove at low tide: wet sand, the Water Kit sea, a cliff of Biome Kit rocks, House Kit boats / pots / nets, Nan's false lamps | Rook smugglers, footpads, bog folk, a bog lurker, a crossbow | **Nan Saltjaw**, wrecker of the tide caves (Tabard): hook knife, a lantern on a line that pulls you in, a slosh that knocks you down, her crew |
| **The Bone Fields** — "Where the old wyrms lie" | The Spine (Act I, level 10) | Biome Kit bone fields: ribcages and skulls of older wyrms, the Order's bone-carts and green lanterns, the Spine's ridge | Lantern zealots, acolytes, a priest, a crossbow, a stoneskin, **bone walkers** and **bone archers** | **The Bone Reeve** (fal barrow king, bone-white): scythe, bone spikes, raises walkers + an archer, bone rain |
| **The Petrified Wood** — "A forest turned to stone" | Brokenreach (Act II free, level 13) | Biome Kit petrified forest, grey snags and pines, a House Kit charcoal-burners' camp | hollowborn, root callers, shades, stonelings, sporelings, a stoneskin | **Old Flint**, the stone bear (fal bear, stone-grey): swipes, a maul charge, a roar, falling rocks |
| **The Frostwood** — "Charcoal for the bell" | Ashfall (Act III seal road, level 17) | Biome Kit frostwood, Tree Kit spruces in winter, House Kit charcoal kilns + log stacks, ice spikes, falling snow | **frost wolves**, **frost goblins**, briar elementals, a stoneskin | **Old Knuckle**, the frost troll (fal troll, ice-blue): club, a stomp, a thrown ice lump that leaves frost, calls wolves and goblins |

The Tide Caves: Nell knows the Rooks keep stones in the caves under the cliff, where Nan lights false lamps to wreck the
fishing boats. The Bone Fields: Grell — the Order digs up old wyrm bones and grinds them into the lantern glass; the bones
get up and walk. The Petrified Wood: Tamsin and Maud — the old wood turned to stone the night Ossmara rose, and the
roots have woken Old Flint. The Frostwood: the Bell Foundry needs charcoal; the burners in the Frostwood went quiet.

Co-op sergeant names (R8): a sergeant leading an extra co-op squad never shares a name with a named officer of the same
chapter, nor with a story person (R7 met "Brother Fenwick" and "Sergeant Fenwick" in one fight).

## The cast (new)

- **Hobb the Ferryman** (R7) — runs the Rooks' boats across Fenmere; carries what he is paid to carry.
- **Brother Halloran** (R7) — the Lantern Order's caravan master: thirty winters on the High Pass, never lost a load.
- **Nell the reed-cutter** (R7) — lives on the fen island; lends you her punt.
- **Old Pim the glowcap-picker** (R8) — lives in Glowroot Hollow; eats what he picks.
- **Bryony the shepherd** (R8) — keeps her flock on Gallows Moor and the Queen's patrols off it.
- **Sir Aubel** (R8) — the Queen's hound-master; has run outlaws down across three counties.
- **The Rootmother** (R8) — what grew where the Undermaw's roots meet: it feeds them.
- **Ossmara** — the wyrm. Old, vast, slow to speak, speaks in capitals. Not a monster: the land's oldest guardian.
- **The Undermaw** — the thing under the road. A hunger of roots and teeth that Ossmara lay on for an age. It whispers.
- **Queen Isolde** — Halvenmark's queen at Halvenhold. Hard, fair, frightened of lanterns and wyrms alike.
- **Dame Orsolya of the Silver** — the queen's champion; lance and tower shield.
- **Sexton Marrow** — the Order's gravekeeper at Brokenreach, who has listened to the Undermaw for forty years.
- **Mother Sabel** — Kilnkeeper of the Kiln Cathedral, where every lantern of the Order was blown from green glass.
- Returning: **Aldric/the Lamplord** (hollowed on the free road, a voice in the lantern on the hold road), **Grell**,
  **Tamsin**, **Maud**, **Vessa**, **Corwen**.

## Act II — free road: "The Undermaw"

Aldric fell into the dark under the wyrm's head when she rose. Three days later the long trench where she lay starts
breathing cold, and villages along it go quiet.

- **7F Brokenreach** — "Where the wyrm lay". The road ends in a trench; cold blue mist; split bell towers. Hollowborn
  (pale root-folk) climb out of the ground. Boss **Sexton Marrow**: grave spade, blue grave-lantern, raises hollowborn
  from the ground, a root snare (warning circle). Twist: *the wyrm was never the prisoner — she was the lid.*
- **7.5** Pre-boss scene: Marrow at an open grave, talking to the ground.
- **8F The Underway** — "Under the road". Caverns, glowing roots, the ribs of older wyrms. Twist: *the land had many
  wyrms; the Undermaw ate them; Ossmara is the last.* Boss **Aldric, the Hollowed** — your teacher, alive, root-veined,
  a blue lantern. He dies explaining himself: he chained her because he heard the Undermaw too and thought a leash was
  safer than a door.
- **9F Bellwater** — "The drowned bells". A lake village drowned to the roofs; bell towers in a mirror lake; Ossmara
  lies wounded in the shallows with roots on her. Boss **the Undermaw's Hand** — a giant root hand out of the lake
  (slams, sweeps, grabs; its fingers are weak points). **Choice:**
  - **Ring the bells for her** (bond) — the bell-stones' song heals her; she trusts you. *She will fight beside you.*
  - **Chain her over the pit** (seal) — the pit is shut; the bell-stones are her chains again. *She will not forgive it.*

## Act II — hold road: "The Lantern Crown"

You hold the lantern; the wyrm's leash is in your hand. Aldric's body fell, but his voice is in the glass.

- **7H Kingsway** — "The new Lamplord". The royal highway, banners, autumn. The Order's survivors kneel; Grell walks
  away; Queen Isolde names you outlaw. Foes: the Queen's Silver (knights, archers, hounds) and bounty hunters. Boss
  **Dame Orsolya** (lance charge, shield wall, rally). After: *the lantern speaks — Aldric's voice.*
- **8H Rookhaven** — "Grell's last hideout". A stilt village over a marsh. Millbrook has joined the Rooks; Tamsin is
  there. Boss **Grell, the Free Hook** (rematch: thrown hook, chain whirl, calls Rooks; stronger). Grell escapes; the
  lantern says "finish him"; you don't.
- **9H The Kiln** — "Where lanterns are made". A cathedral built round a green-glass furnace; Ossmara chained above it.
  Boss **Mother Sabel** (molten glass, beams, glass shards). **Choice:**
  - **Keep the lantern** (crown) — rule the road; the wyrm obeys. *Your friends will not forgive it.*
  - **Smash the lantern** (break) — free the wyrm, and whatever is inside the glass.

## Act III — four roads

**Free + bond: "The Land Awake"** (in every fight Ossmara sends fire up through cracks in the road onto your foes)
- 10 **Halvenhold** — the capital at night, the Undermaw's hollowborn pouring up through the streets. Boss **Queen Isolde,
  Hollow-ridden** (you free her by beating her).
- 11 **On the Wyrm's Back** — a fight on Ossmara's back as she surges through a mountainside, the rock face streaming
  past; wingspawn follow through the stone. Boss **Gloomwing**.
- 12 **The Undermaw** — the pit's floor: a ring of roots and teeth around a beating heart. **FINAL: the Undermaw**
  (roots → the eye → the heart; Ossmara bursts up through the pit floor for phase 3). Ending **"The Wyrm's Friend"**.

**Free + seal: "The Wyrm's Wrath"** (Ossmara is the enemy)
- 10 **Ashfall** — burning fields; ash imps pour out of the cracks she leaves and burn the villages. Boss **the Imp Queen**
  (id brood_mother: the winged imp, giant and recoloured, calling her ash imps).
- 11 **The Bell Foundry** — casting the Great Bell, the only song she might remember. Boss **the Bronze Warden**.
- 12 **The Great Bell Tower** — storm, the tower's top, Ossmara coiled round its foot, rearing out of the hill.
  **FINAL: Ossmara the Unforgiving** (coil strikes, fire through the cracks, quakes that shake stones loose, into the
  earth and up under you). Ending **"The Last Song"**: you ring the bell; she remembers it, and lies down to
  sleep for good, becoming a new range of hills.

**Hold + crown: "Crown of Lanterns"** (Ossmara, leashed, sends green fire up through the road for you — a grim help)
- 10 **The Siege of Halvenhold** — you march on the capital. Boss **Queen Isolde** (silver armour, the real queen).
- 11 **Millbrook Bars the Gate** — home, at night, barricaded against you. Boss **Grell and Tamsin** together.
- 12 **Inside the Lantern** — the lantern burns your hand; you fight inside the glass. **FINAL: Aldric Eternal**.
  Ending **"The Lantern Crown"**: you win the lantern for yourself. You rule. The wyrm waits.

**Hold + break: "Unbound Fire"**
- 10 **The Wild Wyrm** — highlands, burning heather; Ossmara half-mad from the leash. Boss **Ossmara, Maddened** — the
  fight ends when she calms (not killed). After: she remembers who broke the lantern.
- 11 **Wraithlight Abbey** — Greyspire at night, ghost-green: Aldric's freed spirit raises the dead Order. Boss
  **Vessa, Wraith-bound**.
- 12 **The Burning Crown** — Crownhollow again, on fire. **FINAL: the Lantern Wraith** (Ossmara joins in phase 2).
  Ending **"Unbound"**: the wraith burns out; Aldric's last words are kind; Ossmara sinks into the land, free; Grell comes back.

## New enemies (Acts II–III)

| id | name | body | job |
|---|---|---|---|
| hollowborn | Hollowborn | fal hollowborn (pale, root-veined) | rises out of the ground; slow grab-and-bite brawler |
| rootcaster | Root Caller | fal root caller (hooded, pale) | caster: root snares under your feet (warning circle) |
| drowned | Drowned Ringer | fal drowned brute (sodden, bell) | slow, tough, bell swing knocks down; heavy |
| knight | Silver Knight | fal silver knight (plate, halberd) | shield front + halberd sweep (guard brain) |
| archer | Royal Archer | fal royal archer (silver + blue) | keeps distance, arrow volleys |
| hunter | Bounty Hunter | fal bounty hunter (leather, net) | skirmisher; throws a net (slows) |
| glassmonk | Kiln Monk | fal kiln monk (green-glass robe) | throws glass that shatters into a small burning zone |
| wingspawn | Wingspawn | Fauna Kit bat, 2 m wingspan (R5) | flies in, swoops, floats |
| drake | Ashback Boar | fal boar, recoloured ash (no dragons: R2) | charges, fire spit; heavy |
| ash_imp | Ash Imp | fal winged imp, recoloured (R2) | the Imp Queen's brood: fire spit, claw (the stoneling's numbers) |
| wisp | Lantern Elemental | fal fire elemental, recoloured lantern green (R5) | floats, explodes near you after a wind-up |
| smuggler | Rook Smuggler (R7) | fal knifer, sea-blue, a long pole | pole jab, jab, sweep |
| bogfolk | Bog Folk (R7) | Model Library lizardfolk (spear / club / hatchet) | fodder: one jab |
| boglurker | Bog Lurker (R7) | fal bog lurker | elite: slam, slam, grab |
| caravan_guard | Caravan Guard (R7) | fal Lantern Guard, pale | shield up, spear, bash |
| sporeling | Sporeling (R8) | fal thornling, teal, glowing | caster: a spore puff that stings and lingers, a swipe |
| warhound | Queen's Warhound (R8) | fal wolf, silver-grey | circles, pounces, bites (Sir Aubel's packs) |
| bonewalker | Bone Walker (R8) | Model Library skeleton, bone-white | fodder: one club blow |
| bonearcher | Bone Archer (R8) | fal skeleton warrior with a bow | aims, shoots on the volley beat, reloads |
| frostwolf | Frost Wolf (R8) | fal wolf, ice-white | circles, pounces, bites |
| frostgoblin | Frost Goblin (R8) | Model Library goblin, ice-blue | fodder: one chop |
| wraith | Order Wraith | fal wraith knight (ghostly green, see-through) | guard brain, passes through crates, fades in |

## New bosses

marrow · aldric_hollow · maw_hand · orsolya · grell_free · sabel · isolde_hollow · gloomwing · undermaw (FINAL) ·
brood_mother · bronze_warden · ossmara_wrath (FINAL) · isolde · grell_last + tamsin_last (pair) · aldric_eternal (FINAL)
· ossmara_mad · vessa_wraith · lantern_wraith (FINAL) · R8: rootmother · aubel; side-path mini-bosses nan_saltjaw ·
bone_reeve · old_flint · knuckle.

Big bodies (render, R2: js/render/giants.js + data/hd-models.json): Ossmara (a stone serpent rising out of the ground
at the play area's back edge — she is too big to stand on the road), the Undermaw (ring of bark roots + eye + heart),
the Undermaw's Hand (giant root hand from the lake), Gloomwing (big winged root-bat), the Imp Queen (giant winged
imp), the Bronze Warden (bronze golem), Aldric Eternal / the Lantern Wraith (giant green see-through ghosts with a flame
aura). Everyone else is a fal body (monsters) or a Tabard character (people). The Spine Stoneling (id `wyrmling`) is drawn as a
moss-grown stoneling (an earth elemental).

## Her fire through the road (bond, crown, break-from-ch11)

A chapter may carry `sky: { who: 'ossmara', fire: 'gold'|'green', every: s }` (the id stays): the road cracks open along
one lane while her stone back surges through the ground behind the street, and fire bursts up through the crack on the
foes — a warning line first (rule 39: allies' fire never hurts heroes, but foes
get the same warning look so it reads).

## Pre-boss scenes

Every Act II/III chapter has a short scene before its boss fight (`bossScene`), staged in the street, so the story
runs through the chapter and not only between them.
