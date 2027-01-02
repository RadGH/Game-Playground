# Act 1, second half: "The Rope Goes On" (plan, 2027-01-02)
Radley: "Act 1 should continue to a new final boss, it was pretty short." The Bell Warden becomes the boss half way; the act ends with **Abbot Osmer**.

**The story.** The Bell Warden is dead and that night the bell rings again. He only pulled: the rope goes on, through the back of the hill, over the moor, up to the Abbey of Nine Bells. Abbot Osmer was to read the burial service for King Aldred. The coffin came up to him empty. Nobody has told him to stop, so he reads it again every night, over every grave there is, and at "rise" they rise.

**Mood:** late autumn night, a big low moon, cold silver-blue light, torn clouds, thin ground mist, wind in dry grass; the only warm light is candles. Indoors: pale grey stone gone green at the foot, moonlight in long shafts through tall broken windows with blue and wine-red glass, candle wax everywhere, ropes hanging down out of the dark. Not the brown crypt, not the king's green fire.

| Place | id | Kind | Level | What is special |
|---|---|---|---|---|
| Gallows Moor | `gallowsmoor` | open (`moor`), west to east | 9-10 | the bell rope runs beside the road on leaning posts; gallows trees; the Hanged drop from them |
| The Abbey Close | `abbeyclose` | open, new kind `close`: walled gardens, cloister walks, a pond, the monks' graves | 10-11 | three bell ropes come down here; cut them |
| The Abbey Church | `abbey1` | indoors, set `abbey` | 11-12 | side chapels; gargoyles that are statues until you pass |
| The Choir | `abbey2` | indoors, set `abbey`, boss | 12-13 | **Abbot Osmer** |

Acts 2 and 3 move up two levels.

**Quests:** `rope` (follow the rope over Gallows Moor to the abbey), `ropes` (cut the three bell ropes in the Close), `abbot` (end the service). They sit between `crown` and `river`.

**Abbot Osmer, 3.4 m.** Crozier sweeps and long thrusts; *Ashes*: grey fire falls where you stand; *Dust*: a wave of it runs down the hall in lanes; *bells*: one of the nine falls out of the dark on a marked spot and its ring runs outward. At 75, 50 and 25% he goes to the lectern and reads: two, three, then four readers stand round him, nobody can hurt him while one of them lives, and the floor graves open. Kill the readers. Under 25% bells keep falling.

## Art lists (ids the code asks for)
**Monsters** (`manifest-foes1b.json`, `foes1b.glb`, own atlas and rigs, exactly like `foes3`; every one: idle, walk, run where it fits, attack, attack2, hit, death; hit frames noted in the manifest)
| id | what | extra clips |
|---|---|---|
| `hanged`, `hanged-b`, `hanged-c` | a hanged man who walks: head tilted on a long neck, short end of rope trailing, bare feet, tattered shirt or coat or sack over the head; three looks | `drop` (falls out of a tree and stands up, 1.0 s), attack = lurching grab, attack2 = swings the rope end like a whip |
| `ashfriar` | lean friar, face smeared with ash, grey-white habit burnt at the hem, smoking censer on a chain | `cast` (censer swung over the head, ash falls), `chant` (loop, arms open, head back) |
| `gargoyle` | stone beast, 1.5 m at the shoulder, folded stone wings, long snout, lichen | `stone` (one still frame: crouched on its haunches as a statue), `wake` (0.9 s, cracks loose), `leap` |
| `bellringer` | huge monk, 2.9 m, bald, blindfold, sleeves rolled up over enormous forearms, a cracked bronze church bell held by its crown as a hammer | `slam` (bell down on the floor), `ring` (swings it overhead, it tolls) |
| `reader` | the abbot's reader: tall, thin, white surplice over black, open book in both hands, candle stuck on the cowl | `read` (loop, rocking slightly), `cast` |
| `abbot` | boss, 3.4 m: Abbot Osmer, very old and dried out, tall mitre gone black with candle smoke, wax run down over it and the shoulders, a cope once white and gold now ash-grey with a long train, heavy crozier with a small bell hanging in its crook, big chained book at the hip | `wake` (closes the book, turns round), `sweep`, `slam` (crozier butt down), `thrust`, `raise` (both arms up, for bells and ash), `read` (loop, book open in front of him), `roar`, `kneel`, `death` (sinks down and folds his hands, no gore) |

**Scenery** (`ART_SET=abbey`: `abbey-atlas.png`, `manifest-abbey.json`)
- Pack `close` (open, ids `close-...`): bell-rope post x2 (leaning, with a pulley) and a 4 m rope span that hangs between two of them; gallows tree x2 (old oak with two or three cut rope ends); abbey wall 4 m x2 (one broken low), wall end, wall gate (pointed arch, 4 m opening); cloister arcade 4 m (low wall, twin columns, pointed arches) straight, corner, broken; buttress ruin; free-standing ruined gable with an empty rose window (tall, 9 m); abbey front with the doors (the way in, like `snow-gatehouse` is for act 3, 12 m wide, two stumps of towers, lit windows); hand-bell frame (`close-bell-frame` with the rope taut, `close-bell-frame-cut` with the rope gone and the bell on the ground); well head; stone pond edge 4 m straight + corner; herb bed x2; bare apple tree x2; yew x2 (dark, trimmed once); monk's grave x3 (plain low crosses in a row), stone coffin lid; beehive (straw); cart with bells under sacking; iron fence 2 m; candle cluster on a stone; lantern on a hook (lit); way-stone.
- Pack `abbey` (indoors, same piece ids, sizes and grid as `crypt` / `hall`, prefix `abbey-`, built through `world_crypt.py` like `snow_hall.py`): floors (plain, worn, carpet + carpet-end in wine red, broken, grave slab), walls pale stone (plain, niche with a saint worn faceless, cracked, tall window with blue and red glass and a soft glow, torch = iron candle bracket), corners, piers, pillars (clustered shafts) whole + broken, stairs up / down, pew (whole, broken), choir stall 4 m, lectern (big eagle-less book stand with open book, glowing faintly), high altar with candles, font, rood screen 4 m with an opening, tomb with a lying bishop, grave slab closed / open (`abbey-slab`, `abbey-slab-open`, 2 x 1.2 m), candle stand unlit / lit, brazier, hanging chandelier, censer on a chain, hanging bell rope (from above, 5 m), fallen bell (1.8 m bronze, cracked), bell whole, statue (faceless saint), book pile, bones, urn + broken, crate, barrel, coffin, rubble, shelf with books, web pieces.
