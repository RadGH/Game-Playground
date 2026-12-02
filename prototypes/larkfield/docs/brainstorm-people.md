# Larkfield — brainstorm: people, animals and every model (2026-12-01)

Area: the story premise, the townsfolk, friendship, dialog and portraits, festivals, animals and pets, the full model
list, and dye. Written as a brainstorm: each decision lists options with trade-offs, then **Pick:** with the reason,
then the full spec. The owner's answers in `D:\playground\agent\farm-game-questions.md` win over anything here.
Other brainstorm files (systems, world, UI) may set the calendar, items and projects differently. Where this file
leans on them it says **(assumed)**, and the merge should take theirs.

Read first: `BRIEF.md`. Sources read for this file: Tabard `README.md` + `WORKFLOW.md` + `data/*.json` +
`js/tabard.js` (clip list, skin tint) + `js/face.js` (face options), Fauna Kit README (rounds 1-3), Crowd Kit README,
Lingo README, Conversations README, Oddhaven line packs (`data/lines/*.txt`, `tools/build-lines.mjs`,
`tools/bake-portraits.mjs`), Thousandvale `portrait-mode.js`, Roverlands vehicle models + `avatar-3d/data/vehicle-catalog.json`,
House Kit README (farm + trades), Biome Styles (pixel art filter), lessons rules 19-21, 48, 72, 77, 84, 88, 93,
game-standards §12 and §15, `docs/banned-names.md`.

**Assumed calendar** (Q6 "you decide"; the systems brainstorm may change it): 4 seasons × 21 days, 7-day weeks
(Monday-Sunday), a day runs 06:00-02:00. Birthdays and festivals below use "Spring 3", etc.

**Banned-word check:** no third-party names. None of these words appear in names: muster, ember, veil, rim, gyre,
shove, honored, revered, exalted, rested, renown. The beekeeper's hat is called a "bee hood", not a "veil".

---

## 1. The valley and why you come

### Options

| # | Premise | For | Against |
|---|---|---|---|
| A | **Inherited farm**: a grandparent leaves you the farm | Instant attachment, a classic opening | The best-known opening in the genre. Grief at the start |
| B | **The valley's own ad**: the Valley Council (or a neighbour) advertises *"Farm to let. No rent for a year to whoever will work it."* | The valley *wants* you, which sets up town projects from day 1. Light and warm, with no death | Less personal. Needs a reason the farm is empty |
| C | **Return to a childhood summer place** | Nostalgia; people remember you | Needs a backstory for the player character. Gets in the way of a custom character |
| D | **Relief after a disaster**: a flood emptied the valley | Strong reason to fix things | Too heavy for "light, warm" |

**Pick: B, with a touch of D kept small and in the past.** It is warm (people asked for help, and you answered), it
explains the town projects, and it works for any player character, solo or co-op. The flood is two years past and is
spoken of with a sigh, not as a tragedy.

### The premise (in-game text is written later; this is the bible)

- **Larkfield Valley** is a green valley with a market town (Larkfield) in the middle. The Brannock river runs
  through it into Stillwater Lake. Haskett Wood covers the north slopes and Beacon Hill has the old radio mast. Orchard
  Rise lies across the river to the east, and Heron Isle sits in the lake. The year is unspoken, but the feel is
  "the last summer before everyone had a phone": party-line telephones and a phone box on the square, the radio on
  in every kitchen, a weekly paper, a jukebox at the inn, station wagons, pickups and a school bus that no longer
  runs.
- **What went sleepy:** two springs ago the Brannock flooded and took the **old river bridge**, so trucks to the city
  go the long way round. The **rail halt** had already closed, and then the **creamery** shut. The young went to
  the city. Shops open short hours, the **market hall roof** leaks, the **dance hall** is boarded up, the **radio
  mast** coughs static so forecasts arrive half-heard, the **lake ferry** to Heron Isle is beached, the **school** may be
  merged into the next valley's, and the square's **flower clock** has been bare soil for years. Nobody is unhappy
  exactly. The valley is just *dozing*.
- **Why you come:** old **Ezra Coldwell**, the farmer next door, talked the Valley Council (chaired by **Agnes
  Thornbury**) into putting an ad in the city paper for **Lark Hollow**, the farm his late friend worked for fifty
  years. You answer it. The first morning, Agnes meets you at the halt (closed, so the bus drops you there) with a
  key, a rusty hoe and a council project board: *"Grow things. Sell things. And if you've any spare, the valley
  could use a hand."*
- **The thread through every year:** each town project wakes up part of the valley and brings back a person, a shop
  or a place (§2.3). There is no villain and no deadline. The city is not evil, just far away. The emotional arc
  is the valley waking up around you, one project at a time, while each person's own small story plays out at their
  friendship levels.
- **Co-op:** the ad said "whoever will work it". Two to four friends answering together fits the same story. Agnes's
  first line uses the plural when more than one player is there.

---

## 2. The cast

### 2.1 How many, and who

| Option | For | Against |
|---|---|---|
| ~20 core, no newcomers | Less writing | No payoff for town projects; the owner asked for projects that unlock people |
| **~25 core + 6 who arrive with projects** | Projects pay off in *people*; a big valley feels lived in | ~6,000 lines to write (§4.4); more Tabard bodies on screen |
| 40+ with procedural extras | Bustling | Shallow people; Tabard phone memory (48 bodies crashed an iPhone) |

**Pick: 25 core + 6 arrivals = 31 named people.** On market days a few unnamed visitors from the next valley fill
the square. They use crowd-template looks, have no friendship and say one ambient line each. At most ~16 Tabard
bodies are drawn near the camera at once (see §7.9).

**Ages and bodies:** Tabard has two adult bodies (man, woman). Children would need a third body on the same
skeleton, and every outfit would need painting again for it.

| Option | For | Against |
|---|---|---|
| Adults only | Zero new body work | A school with no pupils is odd |
| **Adults + teens (16-19) using a `youth` fit, no young children** | `tb_fit.py` reshapes without breaking the paintings, so teens cost no new paint | No small children in town |
| A child body | A true family town | A new body + every outfit repainted (~2× paint work); new proportions QA |

**Pick: adults + teens through body fits.** The school is the "upper school" with Bram and four unnamed teens. A child
body is listed in Open questions.

**Body fits** (new rows in `data/shapes.json <body>.fit`; points only, so the paintings still fit): `standard`, `tall`
(+6 %), `short` (-6 %), `stout` (wider torso and waist, thicker upper arms/thighs), `slim`, `youth` (-5 % height, narrower
shoulders, slightly larger head ratio) and `elder` (-3 % height, rounder shoulders). The elder stoop is a runtime
posture: spine_02/03 +8° forward and the neck back up, applied after `calm` on the clean pose (WORKFLOW §6 rule 1).
Elders walk at 0.8× speed, some with a cane.

### 2.2 Data shape (one JSON row per person, `data/people.json`)

```json
{
  "id": "agnes", "name": "Agnes Thornbury", "short": "Agnes", "pronouns": "she", "age": 68,
  "job": "postmistress", "shop": "post_office", "home": "post_office_flat",
  "traits": ["organiser", "proud", "kind", "early_bird"],
  "sliders": { "warmth": 0.6, "energy": 0.7, "tidiness": 0.95, "curiosity": 0.6, "humour": 0.4, "patience": 0.5 },
  "weather": { "likes": ["sun", "snow"], "dislikes": ["heatwave", "storm"] },
  "gifts": { "loved": ["rhubarb_crumble", "sweet_pea", "plum_cake"], "liked": ["strawberry", "honey", "apple_pie", "lavender"],
             "disliked": ["carp", "wild_garlic", "junk"] },
  "birthday": "spring-3",
  "schedule": "agnes",            // data/schedules.json
  "relations": { "elsie": { "warmth": 0.5, "kind": "old_friend_rival" }, "lottie": { "warmth": 0.8, "kind": "goddaughter" } },
  "arc": "agnes",                 // data/arcs.json — heart events
  "look": { "body": "female", "fit": "elder", "skin": "#f0c9a8", "eyes": { "id": "hooded", "color": "#6a6a7a" },
            "brows": "thin", "extras": ["age_lines"], "facialHair": "none",
            "hair": { "id": "set_curls", "color": "#c9c6c2" },
            "items": ["cardigan_twinset@lavender", "skirt_tweed", "shoes_court", "glasses_halfmoon"] },
  "voice": "warm_alto",           // murmur set, §4.6
  "vehicle": null
}
```

**Traits** are ids that behaviour reads; none are just flavour.

| Trait | What it changes |
|---|---|
| `early_bird` / `night_owl` | Shifts the schedule ±1.5 h. A night owl is at the inn after 22:00 and grumpy before 09:00 |
| `homebody` / `outdoorsy` | Rain sends a homebody home and gives an outdoorsy one a small mood boost. Fair weather adds outdoor stops |
| `gossip` | Hears your news 1 day sooner and passes it on (§3.6). Has more "did you hear" lines |
| `green_thumb` | Comments on your field's quality. Loves flowers or crops a little more |
| `animal_lover` | Greets your pet first and pets it. Animal gifts and lines |
| `foodie` | Cooked gifts move one step up (liked → loved for any dish not on their disliked list) |
| `thrifty` | Haggles in the shop UI (prices ±). Raw produce is liked more than gifts in fancy wrapping |
| `competitive` | Enters festival contests and brings up the results for a week |
| `sentimental` | Remembers gifts twice as long and has more callback lines |
| `proud` / `stubborn` | Slow to warm up (×0.8 points until level 3), then loyal (no drift down) |
| `shy` | ×0.7 points from talk until level 2. Looks away in portraits; warmer later |
| `tinkerer` / `artistic` / `bookworm` / `storyteller` / `organiser` | Choose topic pools and the work done at home (pose clips) |
| `worrier` | Mood falls more on bad weather or bad news, and recovers with company |
| `generous` | Sometimes gives *you* a gift (once a week at most, from their work) |

**Sliders** (0-1) feed Lingo's tag weights (formality, cheer and so on) and the mood model (§3.5).

### 2.3 Places (ids used in schedules)

`farm` Lark Hollow (you) · `coldwell` Ezra's farm next door · `square` town square + bandstand + flower-clock bed ·
`post_office` · `store` Vance General Store · `feed` Ostrander Feed & Seed + pens · `diner` the Kettle · `bakery`
Holloway Bakery · `inn` the Sheaf & Lantern · `clinic` · `school` · `library` (Elsie's cottage beside it) · `garage`
Pike's Garage · `yard` Brennick building yard · `nursery` Brennick Nursery & greenhouse · `radio` Beacon Hill radio shack +
mast · `tailor` Quill's Tailoring & dye shed · `tackle` Dunmore's tackle shop, boat shed and pier on Stillwater Lake ·
`mill` Greaves sawmill on the Brannock · `market` Market Hall · `crier` Valley Crier print office · `ranger` ranger hut in
Haskett Wood · `council` council hall · `chapel` the chapel hall (a community hall with a bell) · `lake`, `river`,
`wood`, `meadows` (upper meadows), `phone_box`.
After projects: `halt` Larkfield Halt · `creamery` · `orchard` Orchard Rise (across the new bridge) · `dance_hall` ·
`isle` Heron Isle.

**Town projects that bring people** (the project list belongs to the systems brainstorm; this table is the people half):

| Project | Brings |
|---|---|
| Lake ferry repaired | **Tamsin Wick** (painter on Heron Isle); Wren's heronry arc can finish |
| Radio mast restored | Lottie's "Valley Hour"; Otto's 4-day outlook |
| River bridge rebuilt | Orchard Rise opens: **Mirela Tosh** (beekeeper / orchardist) |
| Rail halt reopened | **Gideon Hale** (stationmaster) and **Cosmo Varga** (weekly city buyer); inn guests |
| Creamery restored | **Solveig Brandt** (cheesemaker; buys milk, sells cheese and butter) |
| Dance hall reopened | **Felix Okafor** (bandleader and projectionist): Saturday film nights, barn dance band |
| Market hall roof, flower clock, school bus, clinic wing | No new person: each finishes someone's arc (Margo, Pilar, Nell, Iris) |

### 2.4 Item names used for gifts (assumed; reconcile with the farming brainstorm)

- **Crops.** Spring: potato, carrot, radish, peas, strawberry, cauliflower, rhubarb, spring onion, tulip, sweet pea.
  Summer: tomato, sweetcorn, green beans, cucumber, melon, pepper, blueberry, sunflower, lavender, wheat. Autumn:
  pumpkin, squash, beetroot, cabbage, sweet potato, cranberry, dahlia, oats. Winter (greenhouse or cold frame):
  kale, leek, parsnip. Orchard: apple, pear, plum, cherry, walnut.
- **Animal goods:** egg, brown egg, duck egg, milk, goat milk, wool, honey; cheese and butter after the creamery.
- **Fish:** perch, brook trout, carp, pike, catfish, bream, eel, sunfish, crayfish, grayling, chub, whitefish (ice),
  char. Rare: "Old Brass", the lake's huge golden carp. Junk: old boot, tin can, soggy newspaper.
- **Forage:** wild garlic, morel, dandelion, nettles · wild strawberry, elderflower, blackberry · chanterelle, hazelnut,
  sloe, rosehip, chestnut · holly, pine cone, winter mushroom, snowdrop. Dug finds (hoe and dog): old coin, clay pipe,
  horseshoe, glass bottle, arrowhead. These go to Elsie's library shelf.
- **Cooking:** vegetable soup, pumpkin soup, nettle soup, leek and potato soup, corn chowder, hearty stew, potato bake,
  garden salad, mushroom omelette, pancakes, blueberry pancakes, roast trout, campfire trout, fish pie, apple pie,
  rhubarb crumble, plum cake, strawberry shortcake, honey bread, cheese toastie, blackberry jam, roast chestnuts, hot
  cocoa.

Gift tiers: **loved** (3-4 items), **liked** (4-6 items or a category), **neutral** (everything else) and **disliked**
(2-3 items, plus junk for everyone). There is no "hated" tier (owner: simple).

### 2.5 Schedule format

`data/schedules.json`, one entry per person. Each entry has blocks by day type, plus overrides for weather, season
and festival:

```json
"agnes": {
  "weekday": [["06:30","home"],["08:00","post_office:counter"],["12:00","diner:booth_2"],["13:00","post_office:counter"],
              ["17:00","home"],["19:00","home:armchair"],["22:00","home:bed"]],
  "tue,thu": { "after": "17:00", "blocks": [["17:30","council:chair"],["20:00","home"]] },
  "sat": [["09:00","market:browse"],["12:00","diner"],["14:00","square:flower_bed"],["16:30","home"]],
  "sun": [["10:00","chapel:choir"],["12:30","home"],["14:00","library:tea_with_elsie"],["17:00","home"]],
  "rain": { "replace": { "square:flower_bed": "home:armchair" } },
  "snow": { "replace": { "square:flower_bed": "post_office:counter" } },
  "festival": "host"            // festivals put every person at their festival spot (§5)
}
```

A block names a place plus an optional **spot** (a House Kit or interior anchor), so the activity pose comes from the
spot: counter, booth, armchair, workbench, bench, pier end. The game walks or drives people between blocks on the
pavement and road graph, using Crowd Kit `steerMoves` so nobody walks through anybody (rule 93). Traits shift blocks
(early_bird -60 min). Mood can cut a block short: a low mood sends them home an hour early, and a cheerful one adds a
square or lake stop.
**Below, each schedule is written in short form**: `hh place`. "Wkdy" is Monday-Friday. Rain, snow and heatwave lines
list only what changes.

### 2.6 The 25 core townsfolk

Each entry: **who** · traits · loves / likes / dislikes · birthday · schedule · relations · arc (heart events at
levels 2, 4, 6, 8, 10) · **look** (Tabard: body/fit, skin, eyes, brows, face extras, hair, items; new items are
listed in §7). Colours are starting points that must survive the pixel palette (§8).

---

**1. Agnes Thornbury** — 68, postmistress and chair of the Valley Council. Lives in the flat above the post office.
- Traits: organiser, proud, kind, early_bird. Weather: likes sun and snow, dislikes storms.
- Loved: rhubarb crumble, sweet pea, plum cake · Liked: strawberry, honey, apple pie, lavender · Disliked: carp, wild garlic.
- Birthday: Spring 3.
- Schedule: Wkdy 06:30 home · 08 post office counter · 12 diner booth · 13 counter · 17 home. Tue/Thu 17:30-20 council
  hall. Sat 09 market browse · 14 square flower bed · 16:30 home. Sun 10 chapel choir · 14 tea at Elsie's · 17 home. Rain:
  armchair instead of the flower bed. Festivals: hosts at the podium.
- Relations: Elsie (old friend and rival over who remembers valley history better) · Lottie (goddaughter, dotes on her) ·
  Otto (teases him about wrong forecasts) · Hugo (respects him) · Ezra (he talked her into the ad).
- Arc **"The chair who turned the lights off"**: 2 — sorting undeliverable letters, she asks you to take one to Ezra
  (first errand, teaches walking to a neighbour's door) · 4 — the 30-year-old council photo with a packed square; she
  admits she fears being the chair who let the valley go quiet · 6 — asks which project you would do next (your pick
  gives that project a 10 % cost cut; flavour otherwise) · 8 — her late husband's letters from the halt's busy days;
  you read one aloud at the halt (or its ruin) · 10 — she names you to the Council: you get a council-hall key and a
  vote on each festival's theme (a cosmetic choice: lantern colours, the show's special category).
- Look: woman/elder, skin Light `#f0c9a8`, eyes hooded grey, brows thin, extras age lines (new), hair **set curls**
  (new) silver `#c9c6c2`. Lavender twin-set cardigan over a cream blouse, oatmeal tweed knee skirt (new skirt
  geoset), navy court shoes, half-moon glasses on a chain (new prop), satchel-style mailbag on Sundays only. Palette:
  lavender, oatmeal, navy.

**2. Teodor Vance** — 52, owns Vance General Store (groceries, tools, the seed catalogue, sundries). Lives in the house behind the store.
- Traits: thrifty, worrier, chatty (Lingo `jolly`), tinkerer. Weather: likes cloud, dislikes heatwave.
- Loved: corn chowder, potato bake, walnut · Liked: potato, carrot, egg, cheese · Disliked: nettles, eel.
- Birthday: Summer 5.
- Schedule: Mon-Sat 07:30 store counter · 12:30 back room lunch · 18 home. Wed: shuts at 13, then 14-17 lake pier
  fishing. Fri 18:30 diner supper. Sun 10 home accounts · 13 drives the box truck to the city to restock and is
  gone until 20 (after the bridge: 15-19). Rain on Wednesday: stays at the store.
- Relations: widower · Lottie (daughter; worries she'll leave) · Margo (price rival, secretly friendly) · Calvin (school
  friend) · Roz (she calls his prices "antique").
- Arc **"Vance & Daughter"**: 2 — asks you to supply a fresh-produce shelf (consignment: he sells your crops at the
  bin price +5 %) · 4 — shows the shop sign he painted the year Lottie was born · 6 — Lottie wants to go to the city and
  he asks your advice (a two-way choice that changes Lottie's level-8 scene) · 8 — father and daughter argue at the
  diner; you carry his note to her · 10 — he repaints the sign "Vance, Daughter & Neighbours" and opens special orders:
  one rare seed packet per season from the catalogue.
- Look: man/stout, skin Olive `#c98e66`, eyes round brown, brows thick, facial hair moustache, hair **comb-over
  crown** (new) dark grey `#4a4440`. Shopkeeper's brown canvas apron (tabard slot, apron shape), white shirt with
  rolled sleeves, sleeve garters, brown trousers, black shoes, pencil behind the ear (tiny head prop). Palette: brown,
  white, deep green apron trim.

**3. Lottie Vance** — 19, runs the store's radio and records counter and helps Otto at the radio shack.
- Traits: dreamer, night_owl, restless, music_lover. Weather: likes sun, dislikes fog.
- Loved: strawberry shortcake, melon, sunflower · Liked: blueberry, cherry, hot cocoa · Disliked: cabbage, beetroot, pike.
- Birthday: Summer 14.
- Schedule: Wkdy 09 store radio counter · 13 square bench lunch · 18 radio shack (Tue/Thu) or diner (Mon/Wed/Fri) ·
  20 home. Fri/Sat 20-23 inn jukebox. Sun 10:30 wakes · 11 lake pier · 15 home with records. Summer evenings 19-21
  lake. Rain: home with the radio.
- Relations: Teodor (dad) · Wren (best friend) · Otto (mentor) · Bram (he hero-worships her; she treats him like a
  little brother) · Roz (makes her clothes) · Agnes (godmother).
- Arc **"On air"**: 2 — asks you to fetch copper wire from Calvin for a radio · 4 — you catch her practising announcements
  alone in the radio shack · 6 — she runs a request show; you can phone in a dedication from the phone box (+mood for
  the whole town that day, once a week) · 8 — a city station invites her to audition; you drive her to the halt or the
  bus stop (driving scene) · 10 — she comes back and chooses to host the "Valley Hour" on the restored mast, and her
  weekly show mentions your farm (lines pulled from your week's events).
- Look: woman/slim, skin Light `#f0c9a8`, eyes doe green, brows soft, freckles over the nose, hair **feathered
  shoulder** (new) honey blonde `#c79a4a`. Cropped denim jacket, striped tee, high-waisted flared jeans, canvas
  sneakers, oversized headphones round her neck when off duty (new prop). Palette: denim, mustard, red stripe.

**4. Mabel Ostrander** — 61, runs Ostrander Feed & Seed (seeds, saplings for crops, feed, fertiliser). Lives in the yard house beside the shop.
- Traits: gruff, generous, early_bird, green_thumb. Weather: likes rain ("the crops need it"), dislikes drought.
- Loved: nettle soup, cauliflower, leek and potato soup · Liked: potato, peas, parsnip, pumpkin · Disliked: tulip, dahlia, strawberry shortcake.
- Birthday: Autumn 4.
- Schedule: 06 own vegetable plot · 07 feed counter (Mon-Sat) · 12 diner · 13 counter · 17 own plot · 19 home. Sun 08
  Coldwell farm with Ezra · 12 home · 14 inn stove corner, knitting. Rain: counter all day, knitting between customers.
  Winter: counter 08-16.
- Relations: Ruben (son) · Ezra (friend since school) · Pilar (prickly: "flowers don't feed anybody") · June (respects her) · Margo (trades fairly with her).
- Arc **"The seed tin"**: 2 — has you plant a perfect row of potatoes and inspects your spacing (teaches the tile
  marker) · 4 — shows her late husband's seed tin, full of empty heirloom packets · 6 — while foraging you find a
  half-wild bean vine on Ezra's land (marked hunt) · 8 — she plants it with you at Lark Hollow (seeded cutscene, both of
  you crouched) · 10 — gives you **Ostrander Runner Bean** seeds (a unique trellis crop) and a key to the back seed room
  (one rare seed packet each season, free).
- Look: woman/stout, skin Warm `#e7b48f`, eyes narrow brown, brows straight, extras age lines, hair **low bun** grey-brown
  `#7a6a5a` under a **headscarf** (new head prop) in faded red. Quilted work gilet over a plaid shirt, canvas work
  trousers, green rubber boots, gardening gloves on her belt. Palette: rust, olive, faded red.

**5. Ruben Ostrander** — 34, rancher: runs the livestock pens behind Feed & Seed, sells animals, does animal health visits, and runs the valley's animal rescue corner (pet adoption, §6.2).
- Traits: shy, animal_lover, patient, outdoorsy. Weather: likes cloud, dislikes heatwave (for the animals).
- Loved: hearty stew, apple, cheese · Liked: carrot, milk, egg, sweetcorn · Disliked: cucumber, sweet pea.
- Birthday: Winter 12.
- Schedule: 06 pens, rounds · 08 pens sales · 12 diner · 13 farm visits in the pickup with the livestock trailer
  (Tue/Fri he stops at your farm once you own animals) · 17 pens · 19 home. Fri 20-22 inn darts. Sun 09 pony ride to
  the upper meadows · 14 pens. Rain: barn, mending tack.
- Relations: Mabel (mum) · Hollis (friend) · Bram (teaches him animals) · Ezra (helps with his cows) · Nell (friendly; she brings pupils to see lambs).
- Arc **"The sheepdog whistle"**: 2 — asks you to keep a lame lamb overnight in your barn (care minigame: feed, brush)
  · 4 — at the pens he shows you his young sheepdog in training · 6 — the rescue corner fills up after a bad winter;
  he asks you to take one more pet or to find homes (talk to three neighbours) · 8 — on a storm night a calving at
  Coldwell's, and you help (hands-on scene) · 10 — gives you his grandfather's **sheepdog whistle**: your dog can
  herd animals into the barn at dusk.
- Look: man/tall, skin Bronze `#a9714c`, eyes almond brown, brows bushy, stubble, hair **wolf_cut** black `#1e1a18` under a
  wide-brim felt **rancher hat** (new). Sheepskin-collared denim jacket, flannel shirt, work jeans, worn leather boots,
  rope coil on his belt (prop). Palette: denim, sheepskin cream, brown.

**6. Dr Iris Kemble** — 45, runs the valley clinic.
- Traits: bookworm, precise, kind, worrier. Weather: likes fog and cloud, dislikes heatwave.
- Loved: garden salad, blueberry, mushroom omelette · Liked: honey, tomato, egg, brook trout · Disliked: potato bake, sloe.
- Birthday: Spring 12.
- Schedule: Wkdy 08 clinic · 12:30 diner · 13:30 clinic (Wed 13-17 house calls by car: Coldwell, library, Fergus) ·
  17:30 river path jog (fair weather) · 19 home reading. Sat 09-12 clinic (emergencies) · 14 lake bird hide with Wren.
  Sun 10 library · 15 home. Thu 20-22 inn chess with Otto. Rain: library instead of the jog and the hide.
- Relations: Otto (chess) · Wren (birding) · Elsie (her patient, and a friend) · Agnes (council doctor's seat).
- Arc **"Slow medicine"**: 2 — asks for wild garlic and nettles for her remedies cupboard · 4 — over a quiet supper she
  tells you she left a city hospital burnt out · 6 — Ezra twists his ankle in the snow and you drive her there (a timed
  drive with no fail, only a faster or slower arrival) · 8 — teaches you first aid, which unlocks the **Restoring broth**
  recipe (energy) · 10 — decides to stay and asks for the clinic wing (the project unlocks a small energy perk each
  morning you visit).
- Look: woman/standard, skin Deep `#5e3b28`, eyes almond dark brown, brows arched, beauty mark, hair **short natural
  curls** (`curly` style) black with grey streak `#2a2422`, square glasses (new). White knee-length doctor's coat (coat
  skirt geoset), teal blouse, grey slacks, flat shoes, stethoscope (new neck prop). Palette: white, teal, grey.

**7. Calvin Pike** — 39, mechanic at Pike's Garage (sells and repairs vehicles and tractor attachments). There is no fuel in this valley, so the garage is a workshop with a lift.
- Traits: tinkerer, jolly, messy, competitive. Weather: likes sun, dislikes rain (mud in the bay).
- Loved: corn chowder, cheese toastie, sweetcorn · Liked: potato, egg, hot cocoa, pepper · Disliked: lavender, garden salad, tulip.
- Birthday: Summer 2.
- Schedule: Mon-Sat 08 garage bay · 12 diner (his wife's) · 13 garage · 18 home. Fri 20-23 inn darts (rivalry with
  Hugo). Sun 09 his yard, restoring the old tractor · 13 lake with Bram · 17 home. Rain: garage all day.
  After the school-bus project he drives the bus at 07:30 and 15:15.
- Relations: June (wife) · Bram (son) · Teodor (school friend) · Hugo (tractor-pull rival).
- Arc **"Dad's tractor"**: 2 — sells you your first used bicycle cheap ("pay me in sweetcorn") · 4 — shows the dented
  tractor-pull cup from twenty years ago · 6 — a part hunt: a gearbox cog in the sawmill scrap pile · 8 — the old red
  tractor runs, and he gives you a seated ride round the square · 10 — gives you the plans for the **old red tractor**
  (your first tractor costs 30 % less, or he restores yours to the classic paint).
- Look: man/stout, skin Warm `#e7b48f`, eyes round blue, brows straight, short beard, hair **short** ginger `#a5552a`
  under a grease-marked **peaked cap** (new). Navy coveralls with oil smudges (a chest and legs painting that matches
  across slots), rag in the back pocket (painted), work boots, a wrench (held prop when working). Palette: navy, oil black, red cap.

**8. June Pike** — 37, runs the Kettle diner (breakfast and lunch every day but Sunday, suppers Thursday-Saturday).
- Traits: warm, busy (Lingo `jolly`), foodie, gossip. Weather: likes sun, dislikes storms (power flickers).
- Loved: pumpkin soup, apple pie, cranberry · Liked: any cooked dish, tomato, egg, milk · Disliked: carp, crayfish, nettles.
- Birthday: Autumn 13.
- Schedule: 06 diner kitchen · 07-15 diner counter · 15 home rest · 17-21 diner (Thu-Sat). Sun 10 chapel choir with
  Agnes · 13 family picnic at the lake (fair) or home (rain). Mon 15-17 store and bakery errands.
- Relations: Calvin (husband) · Bram (son) · Delphine (best friend and supplier, a friendly pie rival) · Agnes (gossip
  partner) · Anjali (feeds her news).
- Arc **"The valley menu"**: 2 — needs a dozen fresh eggs by Friday · 4 — gives you her mother's recipe card (unlocks a
  recipe; every level after this one, she teaches one more) · 6 — practises for the Harvest Show cooking table and
  asks you to taste (pick the best of three) · 8 — the old stove dies mid-breakfast; you bring firewood for the backup
  range and the diner runs on it for a day (forestry tie-in) · 10 — names a dish after your farm ("Lark Hollow
  Breakfast"), buys one cooked dish a day from you at a set price, and gives you 10 % off.
- Look: woman/standard, skin Tan `#d59c74`, eyes storybook hazel, brows soft, soft blush, hair **high_ponytail** auburn
  `#7a3a22` with a polka-dot hair scarf band (hair accessory prop). Mint diner dress with white collar (chest painting
  + knee skirt geoset), white half apron (apron flap), white sneakers, order pad and pencil (prop). Palette: mint, white, cherry red.

**9. Bram Pike** — 16, at school on weekdays. Fishes, tinkers and wants a raft.
- Traits: curious, shy, restless, music_lover. Weather: likes rain (fish bite), dislikes snow (no fishing).
- Loved: campfire trout, blackberry, melon · Liked: sweetcorn, pancakes, any fish · Disliked: cauliflower, garden salad, cabbage.
- Birthday: Winter 4.
- Schedule: school days 07:45 bus or walk · 08-15 school · 15 lake pier fishing (fair) or garage (rain) · 18 home.
  Sat 10 Haskett Wood with Hollis or Lottie's counter · 13 lake · 18 home. Sun family. Summer (no school): 08-18 lake.
  Winter: ice hut with Fergus on weekends.
- Relations: Calvin and June (parents) · Lottie (idol) · Tobin (friend; carving) · Fergus (fishing teacher) · Nell (teacher) · Ruben (animals).
- Arc **"The raft"**: 2 — trades a fishing tip for a worm tin (teaches bait) · 4 — his first raft sinks at the pier
  (comic scene) · 6 — asks for 10 planks and rope; you build it together on the beach (pose: hammering) · 8 — the
  Regatta: you can crew his raft in the race (§5) · 10 — he asks for a Saturday job: once a week he waters one field or
  feeds the animals at your farm (a helper, toggled in the journal).
- Look: man/youth, skin Warm, eyes round brown, brows soft, freckles, hair **messy** ginger. Faded band tee (original
  design: a lightning-bolt guitar), unbuttoned short-sleeve check shirt over it, cut-off denim shorts in summer, jeans
  otherwise, scuffed canvas sneakers, fishing cap turned backwards (peaked cap prop, `turn 180`). Palette: red check, denim, black.

**10. Elsie Marchbank** — 72, retired teacher who keeps the library and is the valley's historian. Lives in the library cottage.
- Traits: bookworm, sharp (Lingo `sarcastic`, low), sentimental, homebody. Weather: likes rain ("reading weather"), dislikes heatwave.
- Loved: plum cake, honey bread, roast chestnuts · Liked: apple, pear, honey, hot cocoa · Disliked: pepper, catfish, wild garlic.
- Birthday: Winter 16.
- Schedule: 08 cottage garden (fair) or reading (rain) · 10-16 library desk (Tue-Sat) · 16 a walk round the square with her cane (fair) ·
  18 home. Sun 14 hosts Agnes for tea. Mon home. Rain and snow: home except library hours.
- Relations: Agnes (friend and rival) · Nell (her successor; mentor) · Iris (doctor) · Ezra (classmate seventy years ago).
- Arc **"A History of Larkfield"**: 2 — asks you to bring dug-up finds (coins, horseshoes, bottles from hoeing or your
  dog's digging); each goes on the library's **valley shelf** · 4 — tells the story of the halt's last train · 6 — the
  missing 1950s photo album turns up in your farmhouse attic · 8 — you go to her reading at the library (an evening
  event, a chair circle) · 10 — she dedicates her finished book to you; the library shelf becomes a small museum with
  labels for every find.
- Look: woman/elder, skin Fair `#f6d7bd`, eyes sleepy blue, brows thin, age lines, hair **low bun** white `#e8e4de`,
  round glasses (new). Long cable-knit cardigan in moss green, blouse with a cameo brooch (painted), long tweed skirt (robe
  geoset), lace-up shoes, wooden cane (new prop, left hand). Palette: moss green, cream, plum.

**11. Nell Ashdown** — 29, the upper-school teacher (came three years ago). Lives in the teacher's cottage.
- Traits: kind, energetic, outdoorsy, perfectionist. Weather: likes sun and snow, dislikes fog.
- Loved: strawberry, garden salad, sunflower · Liked: blueberry, apple, carrot, wild strawberry · Disliked: eel, catfish, morel.
- Birthday: Spring 15.
- Schedule: school days 07:30 school · 15:30 marking at school · 17 nature walk on the river path (fair) · 19 home. Sat
  09 lake path · 13 nursery (chatting with Pilar) · 16 home. Sun 08 Haskett Wood hike with Hollis · 14 library with Elsie.
  Rain: library instead of walks.
- Relations: Elsie (mentor) · Hollis (hiking friend) · Pilar (friend) · Bram (pupil) · Ruben (field trips to the lambs).
- Arc **"Keep the school"**: 2 — asks for a forage item for the class nature table · 4 — an inspector's letter says
  too few pupils, and the school may merge · 6 — a school garden planted with your seeds (bring 3 kinds) · 8 —
  inspector day: you supply the school lunch from your crops · 10 — school saved (with the bus project); she gives you
  her pressed-flower book, and your forage journal shows where each forage item grows.
- Look: woman/standard, skin Brown `#8d5a3c`, eyes round brown, brows curved, hair **braids** (box braids) black with
  a yellow tie. Mustard sweater vest over a white blouse, rust corduroy knee skirt, tights, brown boots, canvas satchel
  (shoulder prop). Palette: mustard, rust, white.

**12. Hugo Brennick** — 47, carpenter and builder. He works on every town project and builds your coop, barn and house upgrades.
- Traits: stubborn, proud, hard_worker, early_bird. Weather: likes cloud, dislikes rain (stops work).
- Loved: hearty stew, roast trout, walnut · Liked: pumpkin, potato, honey bread, apple · Disliked: radish, blueberry, strawberry shortcake.
- Birthday: Spring 20.
- Schedule: 06:30 yard · 07 **the current project site** (moves with the active project) or your farm while building ·
  12 lunch on site (a pie from Delphine) · 17 mill, ordering timber · 18 home. Fri 19-22 inn darts. Sun 08-12 odd jobs
  round town for free (a random fence, bench or shutter) · 14 home. Rain: workshop.
- Relations: Pilar (wife) · Calvin (rival) · Amos and Tobin (timber) · Agnes (respects her) · Bram (gives him nails).
- Arc **"My father's bridge"**: 2 — asks for 20 hardwood logs · 4 — shows the old bridge plans; his father built the
  bridge the flood took, and he feels he should have reinforced it · 6 — bridge project milestone: you watch the first
  span go in · 8 — opening day: he won't come, so you walk him down (the first one across, together) · 10 — he carves
  a **farm name sign** for Lark Hollow's gate (a decoration with your farm name).
- Look: man/tall, skin Light, eyes narrow grey, brows thick, full beard, hair **buzz** dark brown greying, flat cap (new).
  Rolled-sleeve work shirt in brick red, leather tool belt (belt prop with a hammer and tape), canvas work trousers,
  steel-toe boots, pencil behind the ear. Palette: brick red, tan leather, khaki.

**13. Pilar Brennick** — 44, florist and tree nursery owner (flower seeds, fruit-tree saplings, bouquets).
- Traits: artistic, gentle (Lingo `kind`), green_thumb, sentimental. Weather: likes rain and sun in turn, dislikes frost.
- Loved: dahlia, lavender, cherry · Liked: any flower, honey, plum, sweet pea · Disliked: cabbage, eel, catfish.
- Birthday: Summer 11.
- Schedule: Mon-Sat 08 nursery counter · 12 home lunch · 13 nursery (Wed 13-16 bicycle deliveries round town) · 17
  greenhouse · 19 home. Sun 09 square planters · 14 lake easel, painting (fair) · 17 home. Rain: greenhouse.
- Relations: Hugo (husband) · Nell, Roz (friends) · Mabel (gentle rivalry) · Tamsin (after the ferry: painting friend).
- Arc **"The flower clock"**: 2 — delivers flowers with you by bicycle (follow her bike) · 4 — shows old photos of the
  square's flower clock · 6 — the clock project needs 40 flowers you grew, in four colours · 8 — at the Blossom Walk the clock
  blooms; she cries a little · 10 — gives you **night phlox** seeds (a rare flower that opens after dark, white with a faint
  glow in the moonlit style).
- Look: woman/slim, skin Olive, eyes almond green, brows soft, soft blush, hair **long** wavy black `#1a1412` with a
  flower tucked behind the ear (hair accessory prop). Floral summer dress (knee skirt) or, at work, a green gardening apron
  over a cream smock, rubber clogs (new feet), gardening gloves, secateurs (held prop). Palette: sage, cream, rose.

**14. Otto Fairweather** — 58, radio operator and weather forecaster, Beacon Hill radio shack ("Valley Radio"). He lives there.
- Traits: scholar, eccentric (Lingo `jolly` + `scholar`), night_owl, cheerful. Weather: **loves storms**, dislikes
  still heat (no weather to report).
- Loved: hot cocoa, blueberry pancakes, honey · Liked: tomato, egg, brook trout, chestnut · Disliked: rhubarb, radish.
- Birthday: Autumn 7.
- Schedule: 05:30 radio desk, morning forecast at 06:00 · 07 sleeps · 12 diner · 13 instrument walk (rain gauges at the
  lake, the square and your farm) · 17 radio desk, evening forecast at 18:00 · 20 inn (Thu: chess with Iris) · 23 radio
  desk, listening to far-off stations. Storm: stands on the hill, delighted (umbrella turned inside out).
- Relations: Lottie (protégée) · Iris (chess) · Agnes (teases him) · Fergus (they argue about whether the lake "tells" the weather).
- Arc **"Usually right"**: 2 — asks you to read the rain gauge on your farm each morning for a week · 4 — the mast is
  failing and forecasts drop out (radio mast project) · 6 — a storm he called wrong flattens the town's bunting, and
  he is crushed; you help him tie down the mast · 8 — mast restored, and Lottie's first live show · 10 — gives you a
  **barometer** for your farmhouse: the outlook gains a 4th "maybe" day.
- Look: man/slim, skin Fair, eyes storybook blue, brows bushy, mutton chops, hair **balding fringe** (new: a ring of hair, bald
  crown) wild white `#eeeae4`. Oversized Fair-Isle-style sweater (original pattern), corduroy trousers, desert boots,
  headphones (prop) round his neck, a pencil and a weather notebook (held prop). Palette: oatmeal knit, brown cord, sky blue.

**15. Rosalind "Roz" Quill** — 33, tailor and dyer: clothing shop, mending, and natural dyes (§8) made from crops you bring.
- Traits: stylish (Lingo `posh` tic light), sarcastic, perfectionist, night_owl. Weather: likes fog ("moody"), dislikes rain (dye won't dry).
- Loved: blackberry jam, beetroot, plum cake · Liked: blueberry, sunflower, wool, cherry · Disliked: morel, catfish, sweetcorn.
- Birthday: Winter 6.
- Schedule: Tue-Sat 10-18 tailor counter · Mon 10-16 dye shed vats on the river bank · 19 home sketching · Fri/Sat
  20-23 inn. Sun 12 bandstand sketching (fair) · 16 home. Rain: no dyeing; shop.
- Relations: Pilar (friend; they talk colour) · Lottie (her model) · Wren (close friend) · Teodor (needles him about prices) · Felix (after the dance hall: costumes).
- Arc **"Colours of the valley"**: 2 — needs 5 wool for winter scarves · 4 — teaches you which crops make dyes (opens
  the dye list: beetroot → beet red, blueberry → ink blue, sunflower → sun yellow, and so on) · 6 — commissions festival costumes
  and asks for help picking colours (you choose 2 of 4) · 8 — her show at the Long Night market · 10 — designs **the
  Lark Hollow outfit** for you (unique: flannel in your farm colours, embroidered lark).
- Look: woman/slim, skin Light, eyes cat green, brows slanted, hair **pixie cut** (new) dyed plum `#5a2a4a`. Tailored
  black waistcoat over a white shirt with puffed sleeves, high-waisted wide trousers in charcoal check, pointed shoes,
  measuring tape round the neck (neck prop), a pincushion on the wrist. Palette: black, white, plum.

**16. Fergus Dunmore** — 64, fisherman. Runs the tackle shop and boat shed at Stillwater Lake and keeps the (beached) ferry.
- Traits: gruff, storyteller, patient, early_bird. Weather: likes fog and drizzle (fish bite), dislikes wind.
- Loved: fish pie, campfire trout, rhubarb crumble · Liked: any fish, potato, honey bread · Disliked: garden salad, tulip, melon.
- Birthday: Summer 16.
- Schedule: 05 rowboat on the lake · 09-17 tackle shop (closed Mon) · 17 pier end · 19 inn (tells stories) · 22 home. Sun:
  pier all day. Storm: boat shed. Winter: ice hut on the lake 07-14, shop 14-17.
- Relations: Wren (granddaughter) · Baxter (drinking pal) · Bram (pupil) · Ezra (old friend) · Otto (weather arguments).
- Arc **"Old Brass"**: 2 — teaches the cast (fishing tutorial with him on the pier) · 4 — tells the legend of Old Brass,
  the golden carp · 6 — ferry repair project; you bring planks and rope · 8 — a dawn outing in his rowboat, sitting and
  rowing (seated scene) · 10 — gives you his **lucky lure** (the only lure Old Brass bites).
- Look: man/stout, skin Tan, eyes hooded grey, brows bushy, full beard white `#dedad4`, hair short white under a navy **knit
  beanie** (new). Cream cable-knit fisherman's sweater, yellow oilskin bib trousers (rain wear), tall rubber boots, a pipe-less
  mouth (no smoking props), fishing creel on a strap. Palette: cream, oilskin yellow, navy.

**17. Wren Dunmore** — 24, apprentice boatbuilder in the boat shed and the lake's bird counter.
- Traits: curious, shy, outdoorsy, animal_lover. Weather: likes fog and drizzle, dislikes heatwave.
- Loved: wild strawberry, blackberry, roast chestnuts · Liked: any berry, brook trout, honey, sunflower · Disliked: cabbage, cheese, eel.
- Birthday: Spring 5.
- Schedule: 06 bird hide at the lake (fair) · 09 boat shed · 12 pier lunch · 13 boat shed · 16 marsh path · 19 home
  (above the tackle shop). Sat: canoe to Heron Isle (fair). Sun 09 with Iris birdwatching · 14 Lottie. Rain: boat shed all day.
- Relations: Fergus (grandad) · Lottie (best friend) · Iris (birding) · Roz (friend) · Tobin (they share tools; boats and carving).
- Arc **"The heronry"**: 2 — gives you a bird notebook and asks you to note birds you see (the journal page lists
  every Fauna Kit bird you spot) · 4 — the herons stopped nesting on Heron Isle · 6 — plant reeds at the isle's
  shallows (bring reed cuttings, plant with a dibber) · 8 — the herons are back; at dawn on the isle you watch three land
  (Fauna Kit heron landing) · 10 — gives you a carved wooden **heron** and a **bird bath** for your farm; birds visit
  your pond more often.
- Look: woman/slim, skin Fair, eyes round grey-blue, brows soft, freckles, hair **short wavy bob** (`curly_bob`) copper.
  Olive waxed field jacket, striped long-sleeve tee, rolled work trousers, wellies, binoculars on a strap (new neck prop). Palette: olive, navy stripe, copper.

**18. Baxter Holloway** — 41, innkeeper of the Sheaf & Lantern (bar, jukebox, darts, six empty guest rooms).
- Traits: jolly, sociable (Lingo `jolly`), night_owl, generous. Weather: likes rain ("everyone comes in"), dislikes heatwave.
- Loved: potato bake, cheese, walnut · Liked: apple, pear, honey bread, egg · Disliked: radish, rhubarb, nettles.
- Birthday: Autumn 16.
- Schedule: 10 market hall buying · 11 inn bar until 24 (Mon from 17) · Sun 14-24 inn. He lives upstairs. Mornings: asleep until 10.
- Relations: Delphine (sister) · Fergus (pal) · Calvin and Hugo (he runs their darts rivalry) · Gideon (after the halt: old acquaintance).
- Arc **"Rooms to let"**: 2 — needs vegetables for a stew night · 4 — shows the old guestbook full of names from the
  halt's busy years · 6 — rail halt project (he donates the bunting) · 8 — the first guests in years; you help serve
  (carry plates, a short busy scene) · 10 — hangs your picture (a portrait render of your character) on the inn wall
  ("regular of the year") and gives you free supper every Friday (an energy meal).
- Look: man/stout, skin Light, eyes round brown, brows straight, goatee, hair **slicked-back quiff** (new) brown.
  Burgundy waistcoat over a white shirt with sleeves rolled, bar towel over the shoulder (prop), dark trousers,
  polished shoes. Palette: burgundy, white, brass.

**19. Delphine Holloway** — 40, baker. Holloway Bakery is next to the inn, and she has a stall on Saturday market days.
- Traits: early_bird, perfectionist, warm (Lingo `kind`), competitive. Weather: likes snow, dislikes heatwave (dough over-proves).
- Loved: rhubarb, honey, strawberry · Liked: egg, milk, wheat, apple, any berry · Disliked: carp, catfish, eel, wild garlic.
- Birthday: Summer 7.
- Schedule: 04:30 bakery ovens · 07-13 bakery counter · 13 nap · 15 deliveries to diner and inn · 18 home. Sat 07-14 market
  stall. Sun 09 rest · 14 practising pies (home kitchen). Mon closed: walks by the river.
- Relations: Baxter (brother) · June (friend and pie rival) · Mabel (buys her wheat via Mabel) · Solveig (after the creamery: butter!).
- Arc **"The blue ribbon"**: 2 — needs wheat for a special loaf · 4 — her grandmother's pie recipe, lost at the city
  fair she once entered and lost · 6 — Harvest Show pie with your fruit (you pick apple, plum or cherry) · 8 — judging
  day; she wins or comes second (she is fine either way, and the line differs) · 10 — names a loaf after you, and one
  warm loaf (energy) is waiting at your door each Monday.
- Look: woman/stout, skin Light, eyes round hazel, brows arched, soft blush, flour dust on cheeks (new face extra
  `flour`), hair **bun** strawberry blonde under a white baker's headscarf. Baker's whites (white jacket, checked trousers),
  long white apron, clogs. Palette: white, blue check, strawberry.

**20. Amos Greaves** — 55, owns the sawmill on the Brannock (buys logs and firewood, sells planks; forestry buyer).
- Traits: gruff, thrifty, stubborn, hard_worker. Weather: likes frost (hard ground for hauling), dislikes mud and rain.
- Loved: hearty stew, roast chestnuts, cheese toastie · Liked: potato, chanterelle, honey bread, pear · Disliked: tulip, garden salad, strawberry.
- Birthday: Winter 2.
- Schedule: 06 mill yard · 12 mill office lunch · 13 mill yard · 17 diner · 18 home. Wed 19-22 inn. Tue and Sun 08-12
  Haskett Wood marking timber with Hollis · Sun 14 home. Rain: the indoor saw only, grumbling.
- Relations: Tobin (nephew; raised him) · Hollis (felling versus conservation; tense) · Hugo (best customer) · Calvin (fixes the saw engine).
- Arc **"The water wheel"**: 2 — wants 10 oak logs · 4 — shows the mill's old water wheel, which once drove the saw ·
  6 — a storm drops an ancient oak and he and Hollis argue over it; you choose: salvage it for the bridge or leave it
  as a habitat (both are fine, each gives a different level-8 scene and a different reward) · 8 — the replanting day
  he organises (you plant saplings in a row with him) · 10 — gives you a **forged axe head** (your next axe upgrade
  costs half) and buys firewood at +15 % for good.
- Look: man/stout, skin Tan, eyes narrow brown, brows bushy, short grey beard, hair **buzz** grey. Red-black buffalo check
  flannel, braces (overlay paint), heavy canvas trousers, logging boots, ear defenders round the neck (prop), leather gloves.
  Palette: red check, black, tan.

**21. Tobin Greaves** — 27, sawmill hand and quiet woodcarver.
- Traits: shy, artistic, kind, homebody. Weather: likes rain (carving days), dislikes wind.
- Loved: pancakes, pear, mushroom omelette · Liked: apple, honey, chanterelle, hazelnut · Disliked: pepper, radish, pike.
- Birthday: Autumn 2.
- Schedule: 06 mill yard · 15 mill porch, carving · 18 home (Fri 19-22 inn, quiet corner). Sun 08 Haskett Wood foraging · 14
  mill porch. Rain: carving shed all day after 15.
- Relations: Amos (uncle) · Bram (friend; teaches him to carve) · Wren (shared tools) · Hugo (looks up to him).
- Arc **"Show someone"**: 2 — asks for a nice piece of walnut wood · 4 — you find his shelf of carvings · 6 — persuades
  himself to take a stall at the market; you help set up (carry a crate) · 8 — sells out at the Long Night market · 10 —
  carves a **weathervane** for your barn (a lark, or the animal you own most of).
- Look: man/slim, skin Fair, eyes sleepy blue, brows soft, stubble, hair **messy** tow blond. Moss-green henley, canvas carpenter
  apron with wood shavings, work trousers, boots, carving knife and a small block (held props when carving). Palette: moss, canvas, blond.

**22. Margo Lindqvist** — 50, runs the Market Hall: sets the day's prices and deals with city buyers.
- Traits: shrewd (Lingo `greedy`, low), proud, competitive, honest. Weather: likes sun (busy market), dislikes storm.
- Loved: melon, cherry, cheese · Liked: any top-quality crop, honey, cranberry · Disliked: nettles, dandelion, wild garlic.
- Birthday: Spring 18.
- Schedule: Tue/Thu/Sat 06-16 market hall floor (market days) · other weekdays 08-14 hall office, price board · 14
  home. Sun: drives to the city (until the halt opens) or 10-14 bakery café. Rain: hall office.
- Relations: Teodor (rival) · Mabel (trusts her) · Delphine (Saturday neighbour) · Cosmo (after the halt: a city buyer she respects and outbids).
- Arc **"Regional"**: 2 — teaches crop quality (shows a poor, a good and a gold carrot side by side) · 4 — offers a
  weekly contract (deliver 20 of a named crop for +20 %) · 6 — a bad harvest elsewhere makes demand spike; she asks you
  to plant for it · 8 — market hall roof project; she reopens the upper gallery · 10 — a **standing contract**: one
  crop each week at +25 %, your choice from her list.
- Look: woman/tall, skin Fair, eyes sharp grey, brows straight, hair **sleek bob** (`bob`) platinum `#d8d2c0`. Navy blazer,
  white turtleneck, camel trousers, low heels, a clipboard (held prop). Palette: navy, camel, white.

**23. Ezra Coldwell** — 80, the farmer next door who got the ad placed. He is the player's mentor.
- Traits: wise (Lingo `scholar` low + `kind`), patient, early_bird, stubborn. Weather: likes rain on crops, dislikes ice.
- Loved: pumpkin, honey bread, leek and potato soup · Liked: any vegetable, egg, milk, apple · Disliked: melon, pepper.
- Birthday: Autumn 20.
- Schedule: 05:30 his three cows · 07 porch rocking chair · 09 walks his fence line · 12 home · 13 at your fence
  (Mon/Wed/Fri: leans on it, a talk spot) · Tue/Thu 13 town in his old tractor (diner, Feed & Seed) · 17 home. Sun: Mabel
  visits. Rain: home. Winter: home mostly; asks you for a lift into town once a week.
- Relations: Mabel (best friend) · Fergus (old friend) · Agnes (he talked her round) · the late previous farmer of Lark Hollow (his friend Abel Hesketh).
- Arc **"Abel's farm"**: 2 — shows you the farm's old boundary stones, a walk round your land · 4 — stories about
  Abel; a carved initial on your barn beam · 6 — twists his ankle in the snow, and you and Iris help (§2.6 #6) · 8 —
  gives you his old cow **Clover** and lends you his tractor until you have your own · 10 — signs over the **Coldwell
  orchard field** to you (new land: 12 old fruit trees).
- Look: man/elder, skin Warm, eyes hooded brown, brows bushy white, extras age lines, stubble white, hair `balding
  fringe` white. Faded denim bib overalls over a collarless grandad shirt, patched tweed jacket in cold weather, old
  straw hat (summer) or flat cap, worn boots, walking stick (cane prop). Palette: faded denim, oatmeal, straw.

**24. Anjali Mehra** — 31, editor, reporter and printer of the weekly *Valley Crier* (out on Fridays).
- Traits: curious, gossip, energetic, night_owl. Weather: likes storm ("news!"), dislikes cloud ("nothing happens").
- Loved: tomato, pepper, corn chowder · Liked: egg, cucumber, garden salad, cherry · Disliked: carp, cabbage, potato.
- Birthday: Autumn 15.
- Schedule: 08 town rounds (walks to whoever has news; she seeks you out after big events) · 12 diner · 13 print office
  · 19 home (Thu 19-23 typesetting late) · Fri 07 bicycle round delivering papers · Sat market · Sun lake (fair). Rain: office.
- Relations: June (news source) · Agnes (council minutes) · Lottie (they plan radio + paper tie-ins) · Margo (prices column).
- Arc **"Front page"**: 2 — interviews you (three questions; your answers appear in Friday's paper) · 4 — photographs
  your farm (you pick the spot) · 6 — a scoop on the next project: deliver her a quote from Hugo before the press runs ·
  8 — the paper might close, so you place a weekly ad for your farm (a small cost; makes buyers come by) · 10 —
  "Farmer of the Year" on the front page; the Crier starts a recipe column using your dishes.
- Look: woman/standard, skin Bronze, eyes almond brown, brows thick, hair **long** black in a side braid (`long_braid`).
  Ink-stained rolled sleeves on a pale blue shirt, a knitted tank top, tan trousers, loafers, film camera on a strap (new
  neck prop), notebook. Palette: pale blue, mustard knit, tan.

**25. Hollis Reyes** — 36, forest ranger of Haskett Wood: trails, tree planting, foraging rules, wildlife.
- Traits: outdoorsy, calm (Lingo `kind` + low aggression), principled (`honorable`), early_bird. Weather: likes fog, dislikes drought (fire risk).
- Loved: chanterelle, hazelnut, mushroom omelette · Liked: any forage, brook trout, any berry · Disliked: strawberry shortcake, plum cake, cheese.
- Birthday: Spring 10.
- Schedule: 06 forest patrol (walks a loop) · 12 ranger hut · 13 trails / planting / fire watch (fire tower in drought) · 18
  diner · 20 home (ranger hut). Tue/Sun 08-12 timber marking with Amos. Sun 08 with Nell. Rain: hut, radio log.
- Relations: Amos (tense, warms with the arc) · Nell (hiking friend) · Ruben (friend) · Wren (wildlife counts) · Bram (Saturday tag-along).
- Arc **"The old grove"**: 2 — teaches forage rules (forage spots regrow; take one in three) · 4 — shows you the
  ancient oak grove · 6 — the storm-felled giant (shared with Amos's 6) · 8 — replanting day (shared with Amos's 8) · 10
  — gives you a key to the **hidden glade** (rare forage spots that move each season).
- Look: man/standard, skin Brown, eyes round brown, brows straight, short beard, hair **short** black under a ranger
  **campaign hat** (new, flat wide brim). Khaki ranger shirt with a (painted, original) leaf patch, olive trousers, hiking
  boots, canvas backpack (back prop), a radio handset on the belt. Palette: khaki, olive, brown.

### 2.7 The six who arrive with projects

**26. Gideon Hale** — 60, stationmaster (rail halt). Traits: proud, punctual (`organiser`), storyteller, early_bird.
Loved: fish pie, honey bread, apple · Liked: egg, potato, any orchard fruit · Disliked: radish, nettles. Birthday Winter 14.
Schedule: 06:30-19 halt platform and ticket office (train times on the board: 08:10, 13:40, 18:05), 19:30 inn, Sun 10-14
platform (one Sunday train), 15 home (station cottage). Relations: Baxter, Agnes (knew her husband), Cosmo.
Arc **"The last train, the first train"**: 2 — oil the platform lamps · 4 — his model railway of the valley · 6 — a lost
parcel hunt · 8 — he lets you blow the whistle for the 08:10 · 10 — a free weekly ticket: ship one crate to the city
market at city price. Look: man/tall, skin Deep, eyes round brown, brows thick, grey moustache, hair `short` grey. Navy
stationmaster uniform with brass buttons (painted), **peaked uniform cap** (new), pocket watch chain, polished shoes. Palette: navy, brass.

**27. Cosmo Varga** — 45, a travelling city buyer who comes on the Thursday train (10:00-17:00 at a market-hall stall).
Traits: charming (`jolly`), greedy (high), curious, restless. Loved: melon, honey, Old Brass (if you are mad enough to sell
it) · Liked: rare seasonal crops, gold-quality anything · Disliked: junk, cabbage, potato. Birthday Summer 20. Relations:
Margo (rival), Lottie (city stories). Arc **"Big city tastes"**: 2 — wants a gold-quality crop · 4 — a city-chef
request (a cooked dish) · 6 — brings you exotic seed (a one-off crop) · 8 — he admits he grew up in the valley · 10
— buys one item a week at double price. Look: man/slim, skin Olive, eyes sharp hazel, brows arched, pencil
moustache, hair **slicked-back quiff**. Checked travelling suit, a loud tie, a two-tone brogue, a sample case
(held prop). Palette: camel check, teal tie.

**28. Solveig Brandt** — 38, cheesemaker (creamery). Traits: precise, patient, homebody, early_bird. Loved: milk (gold), goat
milk, apple · Liked: honey, walnut, pear, bread · Disliked: pepper, sweetcorn. Birthday Spring 7. Schedule: 05-15 creamery,
16 diner, 18 home (creamery house); Sat market stall; Sun cows at Coldwell's with Ezra. Relations: Delphine (butter),
Ezra, Ruben. Arc **"The cave"**: 2 — your best milk for a trial · 4 — the old ageing cave · 6 — a cheese named for
your herd · 8 — Harvest Show cheese prize · 10 — your milk always fetches gold price at her door. Look: woman/tall, skin
Fair, eyes round blue, brows thin, hair `long_braid` flaxen. White smock and cap, blue striped apron, rubber boots. Palette: white, blue stripe.

**29. Mirela Tosh** — 46, beekeeper and orchardist on Orchard Rise (bridge). Traits: calm, generous, outdoorsy, green_thumb.
Loved: lavender, sunflower, plum cake · Liked: any flower, any orchard fruit, honey bread · Disliked: carp, catfish.
Birthday Summer 12. Schedule: 06-12 hives and orchard, 12 home, 14-18 orchard; Wed and Sat market stall; Sun 10 square. Relations:
Pilar (flowers for bees), Delphine (honey). Arc **"The swarm"**: 2 — help catch a swarm in a basket (calm, slow
scene) · 4 — teaches you hives · 6 — your first hive (sold to you) · 8 — the orchard blossom night · 10 — a queen from
her best line (your hives make more honey). Look: woman/standard, skin Tan, eyes almond brown, brows soft, hair `wavy`
chestnut under a **bee hood hat** (wide brim with mesh, new) when working. White bee suit or a linen shirt and
dungarees, rubber gloves. Palette: white, linen, honey.

**30. Felix Okafor** — 30, bandleader and projectionist at the dance hall. Traits: jolly, music_lover, night_owl, sociable.
Loved: hot cocoa, cheese toastie, strawberry shortcake · Liked: any sweet dish, melon, cherry · Disliked: cabbage, eel.
Birthday Autumn 11. Schedule: 12 diner, 14-18 hall rehearsals, Sat 19-23 film night or dance, Thu 20-22 inn piano, 01 home.
Relations: Lottie (radio), Roz (costumes), Baxter. Arc **"The band"**: 2 — find a lost saxophone reed box · 4 —
he needs players (unnamed visitors join after you talk to three people) · 6 — film-night choice (you pick the season's
film: one of three original titles) · 8 — first barn dance with the new band · 10 — a song about the valley, played at every
festival. Look: man/tall, skin Deep, eyes storybook brown, brows curved, short beard, hair `short` with a sharp part,
round glasses. Mustard corduroy suit, wide-collar shirt, bow tie on show nights, two-tone shoes. Palette: mustard, brown, cream.

**31. Tamsin Wick** — 74, painter living on Heron Isle (ferry). Traits: eccentric, kind, homebody, artistic. Loved: blackberry,
elderflower, roast trout · Liked: any flower, honey, plum · Disliked: potato, cabbage. Birthday Winter 18. Schedule:
08-17 easel somewhere on the isle (moves with the light), 18 cottage; first Saturday of each season she takes the ferry to town.
Relations: Wren, Pilar, Fergus (an old friendship; once nearly more, left unsaid). Arc **"Paint the farm"**: 2 — brings you a
sketch of your farm · 4 — needs pigments (beetroot, blueberry) · 6 — paints you at work (pick a pose) · 8 — an exhibition in
the library · 10 — gives you **the painting of Lark Hollow** (a farmhouse wall piece, painted from a real render of your
farm that day). Look: woman/elder, skin Fair, eyes round green, brows soft, age lines, hair `long` silver loose, a paint-
splashed linen smock, a beret (new), wide linen trousers, sandals. Palette: linen, cobalt splashes, red beret.

### 2.8 Birthday calendar (no birthday on a festival day)

| Season | Birthdays |
|---|---|
| Spring | 3 Agnes · 5 Wren · 7 Solveig · 10 Hollis · 12 Iris · 15 Nell · 18 Margo · 20 Hugo |
| Summer | 2 Calvin · 5 Teodor · 7 Delphine · 11 Pilar · 12 Mirela · 14 Lottie · 16 Fergus · 20 Cosmo |
| Autumn | 2 Tobin · 4 Mabel · 7 Otto · 11 Felix · 13 June · 15 Anjali · 16 Baxter · 20 Ezra |
| Winter | 2 Amos · 4 Bram · 6 Roz · 12 Ruben · 14 Gideon · 16 Elsie · 18 Tamsin |

Festivals (§5) fall on Spring 8 and 17, Summer 9 and 19, Autumn 10 and 18, and Winter 8 and 20.

### 2.9 The relationship web (NPC to NPC, starting values)

Families: Teodor+Lottie · Mabel+Ruben · Calvin+June+Bram · Hugo+Pilar · Fergus+Wren · Baxter+Delphine (siblings) ·
Amos+Tobin. Close friends: Agnes–Elsie (with rivalry), Mabel–Ezra, Lottie–Wren, Iris–Otto (chess), Nell–Hollis, Pilar–Roz,
June–Delphine, Fergus–Baxter, Ruben–Hollis. Gentle tension (warmth around 0, rises through arcs): Amos–Hollis, Teodor–Margo,
Mabel–Pilar, Calvin–Hugo (rivals who like each other). Mentors: Otto→Lottie, Elsie→Nell, Fergus→Bram, Ezra→you.
There is **no romance among NPCs either**: couples are already married and nobody courts on screen (owner: no
romance). Friendships and rivalries change instead.

---

## 3. Friendship (Sims-like, no romance)

### 3.1 Levels

| Option | For | Against |
|---|---|---|
| 5 levels | Simple, fast | Too few beats for 31 arcs |
| **10 levels shown as hearts, named bands** | One heart event every 2 levels; the hearts read at a glance | Every arc needs 5 scenes |
| Hidden numbers only | Most Sims-like | The owner wants clear progress (rule 3, numbers shown) |

**Pick: 10 levels, shown as hearts on the person's journal page and in the dialog name plate (small).** The bands have
plain names: 0 Stranger · 1-2 Acquaintance · 3-4 Neighbour · 5-6 Friend · 7-8 Good friend · 9-10 Close friend.
Points needed per level rise slowly: 60, 80, 100, 120, 140, 160, 180, 200, 220, 240 (1,500 in total), so level 10 takes about one
in-game year of steady attention, or a season of focus.

### 3.2 What raises and lowers it

| Action | Points | Notes |
|---|---|---|
| First talk of the day | +8 | `shy` ×0.7 until level 2; `proud`/`stubborn` ×0.8 until level 3 |
| Chat topic answered (one per day, §4.3) | +6 good / +2 neutral / -2 poor | "Good" fits their traits: ask Otto about storms, not Iris |
| Gift: loved / liked / neutral / disliked | +60 / +25 / +8 / -15 | Birthday ×3 (loved = +180). Quality: gold +25 %, silver +10 % |
| Same item again within 7 days | ×0.5, then ×0.25 | They say so: "Trout again? I'm not complaining. Much." |
| Request done (§3.4) | +40 to +80 | Late but done: half points; no penalty for refusing |
| Heart event seen | +30 | |
| Festival: talked to them there | +15 | Taking part in their contest with them: +25 |
| Petting their pet / helping their animals | +5 | Ruben, Mabel, Ezra |
| Missed their birthday after being told | -20 once | Told = they mentioned it in the 3 days before. Never more than this |
| Hitting them with a tool, a vehicle bump, sprinkler spray | -5, -10, -3 | Rate-limited (once per hour). Rule 39: never punish what you didn't see; bumps under walking speed don't count |
| Not talked to for 7+ days | -2 a day | Only above level 4; **never drops below the start of the current level** (no lost hearts). Off for `proud`/`stubborn` past level 6 |

### 3.3 Gifts: limits, how, and memory

- **Limit: 2 gifts a week per person (the week resets Monday), and at most one a day. A birthday gift doesn't count toward the 2.**
  Options were "1 a day, no weekly cap" (too grindy, gifts become spam) or "unlimited" (no). Two a week makes each gift
  a small choice.
- **How:** hold an item and press Talk. The greeting line shows, then a two-button choice: **"Give the brook trout"** /
  **"Just chat"**. A tap opening the dialog never answers it (rule 86: the first input is swallowed for 250 ms).
- **Reaction:** a gesture plus a line from the gift pool for that tier (§4.4), with the item named. Gold-quality loved
  items get the "overjoyed" gesture.
- **Memory:** every person keeps a gift log (`gifts: [{ item, quality, day, tier }]`, last 20) and **known likes**. The
  first time you learn a person's tier for an item, it is written into their journal page ("Loves: plum cake ✓"). Lines
  call back to past gifts using Lingo MemoryBank-style fading (a recent, loved, rare gift is brought up most): *"I
  made jam from those blackberries. There's a jar for you behind the counter."* Sentimental people recall gifts twice as long.
- **Gifts back:** `generous` people (Mabel, Baxter, Mirela, Ezra) and anyone at level 6+ may leave a gift at your door
  once a week at most, always something from their own work: a loaf, seeds, a jar of honey.

### 3.4 Helping requests

- **Posted requests:** a cork board outside the post office. Agnes pins 2-4 a day: fetch (bring 10 carrots), fix (mend
  a fence at Coldwell's), deliver (a parcel to the isle), drive (take Elsie to the clinic), find (a lost cat in the
  wood). Each has a giver, a reward (money + friendship + sometimes an item) and a gentle deadline, after which the request comes down
  with no penalty.
- **Personal asks:** at levels 1, 3, 5, 7 and 9, each person asks one personal favour that fits their arc (the arc
  entries above list the even-level events; the odd levels are these smaller asks).
- **Seen in the world:** an asker's name tag never floats (rule 15). The only marker is a small pixel envelope above the
  board when it has new requests, and in the journal.

### 3.5 Moods and needs: how much Sims?

| Option | For | Against |
|---|---|---|
| Full needs (hunger, energy, social, fun, hygiene, comfort) with bars | Deeply Sims-like | Clutter (the owner's main complaint); 31 sims to balance; behaviour noise |
| **Three hidden needs + one mood, shown by body and lines only** | Lively and readable with no UI; cheap | Less depth than The Sims |
| Mood only, from weather and events | Cheapest | People feel scripted |

**Pick: three hidden needs drive one mood.**
- Needs (0-1, simulated hourly in the game's pure sim): **energy** (falls with work, refills with sleep and meals),
  **social** (rises when chatting with friends or you, falls when alone; `homebody` falls slower), **comfort** (warm,
  dry, fed; rain on an outdoor person lowers it, a hot meal raises it).
- **Mood** = weighted needs + weather preference + recent events (a gift, a festival win, a project finished, an
  argument), mapped to five states: **cheerful, content, fine, low, cross**.
- **What mood does:** shifts the schedule (low → home an hour early, cheerful → an extra square or lake stop), changes
  walking speed (×0.9 to ×1.1), posture (Tabard `calm` slider plus a head-down pose for low; brisk arm swing for
  cheerful), the first line's pool and expression, gift points ±10 %, and whether they join others to chat.
- **What the player sees:** body language. **No bars.** The journal's person page shows one mood word with a reason
  ("Low: the rain spoiled her dye vats"). A small pixel thought icon (a raincloud, a music note, a heart, a sweat drop)
  appears over a person's head only when you are within 6 m, for 2 s, one at a time across the whole screen (§9 of the
  UI rules: one small message at a time).

### 3.6 Life between people (visible town social life)

- **Relations:** directional warmth and familiarity per pair (Lingo `relations.js` factors, a subset: warmth, trust,
  familiarity). They change when people meet, through arc events (Amos and Hollis warm after the grove scenes) and
  through projects (the dance hall raises everyone's familiarity a little).
- **Meetings:** when two people share a place, they may stop and face each other. Chats play the Tabard
  `Idle_Talking_Loop` with gesture layers (§4.5): laughs, nods, arms crossed for an argument. Friends sit together at
  the diner, couples walk side by side, and Calvin and Hugo play darts. These are drawn, never captioned.
- **Listen in:** stand within 3 m of two people chatting for 2 s and a small "…" appears beside them (in the world, not
  over your target). Press Talk to hear a 2-4 line overheard exchange in the dialog panel. Exchanges come from a
  **Larkfield topic file for the Conversations engine** (roles asker, answerer and third, with requirements on facts).
  Topics are about each other, the projects, the weather, your farm ("Did you see the size of those pumpkins at Lark
  Hollow?") and the arcs. Target: 160 topics.
- **Gossip:** a news item (you won the Harvest Show, you gave Lottie a melon, a project was finished) starts with the
  people who saw it and spreads one hop a day through `gossip` people (June, Anjali, Agnes), and slower through others.
  People who have heard it get the matching lines for 5 days.
- **Visitors:** on market days 4-8 unnamed visitors (crowd-template looks, §7.1) walk the square, buy at stalls and
  leave on the bus or, later, the train.

---

## 4. Dialog

### 4.1 Engine: Lingo / Conversations or a simpler format?

| Option | For | Against |
|---|---|---|
| Lingo grammar for every line (intents, trait weights) | Endless variety, already built | Lines sound generic; its built-in tone is dark fantasy; hard to give each person a real voice |
| Conversations topics for everything | Structured, fact-driven | Built for party camp talk; overkill for one-on-one chats |
| **Hand-written lines per person in plain text, chosen by tags; Lingo only for filling templates; Conversations only for overheard NPC-to-NPC talk** | Each person sounds like themself; plain files the owner can read and edit; proven in Oddhaven (1,100 lines, `tools/build-lines.mjs`, no line twice in 5 days) | Many lines to write (§4.4); a small selector to build |

**Pick: the third.** Lines live in `data/lines/<person>.txt`. Each block starts with a header of tags, then one line per
row, with Lingo templates allowed (`{crop.a}`, `{player.name}`, `{n, plural, …}`, `{~a|b|c}`). A build tool (copied
from Oddhaven's) turns them into `data/lines.json`. The runtime picks lines and calls `lingo.expand` for the
templates. Speech output (`line.speech`) is not used: there is no voice.

```text
# greet lvl:0-2 season:spring time:morning
Morning. You're the one Ezra put the ad in for. Well. Welcome.
Up early? Good. The valley rewards early.
# greet lvl:5+ weather:rain mood:cheerful
Rain on the gauge, kettle on the stove. Best kind of morning, {player.short}.
# gift:loved item:plum_cake
Oh! You've been talking to Elsie. Don't tell her I cried.
# gift:any repeat:2
{gift.the.cap} again? I'm starting a collection.
# project:bridge state:done days:0-3
I walked across it twice this morning. Just because I could.
```

### 4.2 How a line is chosen

1. **Slot:** what this talk needs: `greet` (first talk of the day), `chat` (a topic with a choice), `small`
   (later talks), `gift:<tier>`, `birthday`, `request`, `event`, `festival`, `bye`.
2. **Filter:** keep blocks whose tags all match the moment: friendship level (`lvl:3-5`), season, weather (sun, cloud,
   rain, storm, wind, fog, snow, heatwave, drought), time band (dawn 05-08, morning, midday, afternoon, evening, night),
   place (their shop, home, lake…), mood, festival day or the eve of one, project state (`project:ferry state:building|done`),
   recent events (`news:harvest_win`, `memory:gift_loved`), their arc stage, your farm facts (owns cows, has a dog,
   field size), day of week, and the player count (co-op lines address "you lot").
3. **Score:** specificity (more tags = higher, as in Conversations) × recency (a line used in the last 5 days is out,
   Oddhaven's rule; a block used in the last 2 days ×0.3) × mood fit.
4. **Pick** the best of the top three at random (seeded per day so co-op players hear the same line).
5. **Co-op:** each player's talk counts for that player's own friendship. The line pool's anti-repeat is shared, so
   two players talking to June hear different lines.

### 4.3 What a talk looks like

- **First talk of the day:** greeting + one topical line (weather, what they're doing, news), then a **chat topic** with
  2-3 short answer buttons ("Storms are the best", "I hid under the bed", "Didn't notice"). The answers are scored by
  traits (§3.2).
- **Second talk:** a `small` line (no points).
- **Third and later:** a short `bye` ("I'd best get on.") and a cheerful wave.
- **Shop people:** the shop UI is reached from a talk ("Let's see what you've got" opens the detailed shopkeeper
  screen, which the UI brainstorm owns). The first talk still greets.
- **Clock:** the game clock stops while a dialog is open (genre sheet `nothing-lost`). In co-op, the clock never stops
  (§Open questions); the dialog still opens, and the speaker stands and talks to you in the world.

### 4.4 How many lines (targets)

Per core person (25 people):

| Pool | Lines | Pool | Lines |
|---|---|---|---|
| Greetings (5 level bands × 4 seasons × ~3 weather/time variants) | 60 | Chat topics (each 1 line + 3 replies) | 12 topics |
| Small talk | 40 | Gift reactions (4 tiers × 4 + item-specific for loved/disliked) | 30 |
| Birthday (before, on, after; received/forgotten) | 8 | Requests (offer, reminder, done, late) | 16 |
| Festivals (8 × eve and day) | 16 | Projects (10 × building/done) | 20 |
| News and gossip reactions | 15 | Memory callbacks | 12 |
| Arc events (5 scenes × ~12 lines) | 60 | Weather extremes, night, illness, your pet | 15 |
| Shop lines (if a shopkeeper) | 20 | **Total ≈ 330 per person** | |

The 6 arrivals have ~200 lines each (they join later, so fewer seasons have passed). Overheard topics: 160 × ~3 lines.
Ambient visitor lines: 80. **Total ≈ 10,000 lines.** That is a lot, but it is what "no MVP content" means for a town of
31 people. Writing is staged by friendship level: levels 0-4 lines first (what a player meets in season 1), then the
higher bands. Every line is original, plain, warm and in era (no phones; radios, letters and party lines). Lines are
checked by a test: every person has ≥ 3 lines for every reachable greeting combination, no line is over 140 characters, no
banned word appears, and no `{…}` is left unresolved.

### 4.5 The dialog UI with a 3D gesturing portrait

**Where the portrait comes from:**

| Option | For | Against |
|---|---|---|
| A live portrait drawn into a DOM box (Thousandvale's live path) | A real model | Flickered and drew in the wrong spot on iPhone (canvas/DOM rectangle mismatch, read-backs); Thousandvale limited it to desktop |
| Baked still portraits (Oddhaven `bake-portraits.mjs`) | Cheap, safe on phones | Doesn't gesture (the owner asked for gesturing) |
| A second WebGL canvas for the portrait | Separate and simple | A second context loads the Tabard model and textures twice (phone memory); shader builds at open |
| **An in-world close-up: the same renderer draws a second camera aimed at the real NPC standing in the world, into a portrait rectangle defined in canvas pixels; the main view is held as a still frame while the clock is stopped** | Gestures are the real model in its real place and light; no read-back; no second context; co-op players see the NPC gesture too | Two scene passes while talking (the main pass is reused as a still when the clock is stopped, so it is really ~1); the layout must be computed from canvas numbers, not DOM rectangles |

**Pick: the in-world close-up.** Rules from the Thousandvale lesson:
- The portrait rectangle and the text box are both laid out **from the canvas size in JavaScript**, and the DOM text
  box is placed from the same numbers. The game never reads a DOM rectangle to find out where the GL viewport is.
- The portrait is rendered to its own render target (the main pass too), then put together with the pixel-art filter
  pass. The portrait uses a **finer pixel size** (about half the world's) so the face reads, with the same palette and outline.
- Light: a soft permanent portrait fill light lives on a light layer that only the portrait camera sees. Its intensity
  is animated, but it is never toggled visible or added (rule 29). At night the fill is warm lamplight or cool moonlight to
  match the scene.
- Background: the real location behind the NPC, pushed back with depth blur and a 25 % darkening, so the face pops.
- Fallback: if a device can't afford it (low tier), the portrait is the same camera at 6 frames a second with no
  gestures beyond the talk loop. It is never a 2D picture (rule 19).

**Framing (rule 21: framed around the body):** a **waist-up bust**, so hands and gestures are in frame. The camera
sits at the NPC's eye level, 15° off their left or right (whichever side faces the light), 1.3-1.6 m away, with a 30°
field of view. The NPC turns to face the player first (rule 48) and their head looks at the camera when speaking
(head bone look-at, limited to ±35°). Hats and hair are in frame. A short person (youth, elder) gets a lower camera, not
a crop. Two-person scenes (overheard talk, arc events) use a two-shot that cuts between the speakers.

**Layout:**
- **Phone, portrait orientation:** the world on top (still frame), the dialog sheet at the bottom 42 % of the screen.
  Inside the sheet: the portrait square on the left (40 % of the sheet width), with the name plate and small hearts above
  the text on the right. Text is 17 px or larger, 3 lines at most per box. Choices are full-width buttons stacked under the text
  (up to 3, each at least 48 px high).
- **Phone landscape / desktop:** the portrait on the left of a bottom band, 30 % of the band's width and 34 % of the screen height,
  with text on the right.
- **Nothing covers the person you talk to in the world view (rule 15):** the camera eases so the speaker sits in the
  top half on phones.
- **Controls (few buttons):** tap anywhere, A / Space / E advances. A tap during typing completes the line; the next tap
  advances. D-pad / arrows / stick move between choices (focus starts on the first, rule 27). B / Esc closes when no
  choice is pending; ending a conversation always takes one press of Back. There is no "skip all" (lines are short).
- **Text speed:** setting Slow 30, Normal 50 (default), Fast 90 characters a second, or Instant. Punctuation pauses:
  `,` 80 ms, `.?!` 220 ms, `…` 400 ms.
- **Gift and choice buttons** use plain words, no icons alone (rule 3); the item button shows the item's small icon,
  drawn from its model (rule 20).

**Gestures and expressions.** Each line carries an optional `{g:shrug}` / `{e:happy}` tag (authored, or inferred from
the block's tags: gift loved → `overjoyed`).

Library clips that exist in `models/anims.glb` (43; Tabard names in brackets):

| Use in dialog | Clip | Note |
|---|---|---|
| Base talking loop (standing) | `Idle_Talking_Loop` (talk) | Default under every line |
| Base talking loop (seated: diner, bench, porch) | `Sitting_Talking_Loop` | Needs a seat spot |
| Listening / idle between lines | `Idle_Loop` (idle), `Sitting_Idle_Loop` | With `calm` 0.7 for townsfolk |
| Hand something over / receive a gift | `PickUp_Table`, `Interact` (use) | Gift reaction start |
| Surprise / "Oh!" | `Hit_Chest` (played at 0.5 weight, slowed 0.7×) | Softened so it never reads as a blow |
| "Oops / silly me" | `Hit_Head` (0.4 weight, slowed) | Followed by a laugh layer |
| Delight, arms up | `Spell_Simple_Enter` → `Spell_Simple_Exit` | Reads as "ta-da!"; no spell effect |
| Big explaining hands | `Spell_Simple_Idle_Loop` (0.5 weight) | Otto on storms |
| Festival joy | `Dance_Loop` | Short burst |
| Kneeling / working while talking | `Fixing_Kneeling`, `Crouch_Idle_Loop` | Mabel at her plot, Ruben at a pen |
| Lantern held up (Lantern Night) | `Idle_Torch_Loop` | With a lantern prop |
| Driving (a talk through a car window) | `Driving_Loop` | Seated in a vehicle |

Not used in Larkfield: sword, pistol, punch, roll, death and swim (swim may come back for summer lake swimming).

**New gesture layers** (procedural pose clips: keyframes on the upper body and head bones as data, played over the base
loop after `calm` on the clean pose, as Tabard's `hold: "pole"` does; §7.6 says how they are made): nod, head shake,
shrug, wave, laugh (shoulders bounce, head back), chuckle (small), sigh (shoulders drop, head down), arms crossed, hands on
hips, scratch head, point (right arm toward a world target), beckon, hand on chest (touched), hands clasped (pleased or
pleading), thumbs up, hand to forehead (oh no), wipe brow (hot or tired), rub hands (cold), hug self (cold), look away
(shy), lean in (secret, gossip), tip hat (if wearing a hat), hold mug (with a mug prop), check notebook (Otto,
Anjali), think (hand to chin), wag finger (teasing), shush.

**Expressions** (face layer, `js/face.js`): the eyelids already make the eye shape, so an expression is a set of
lid offsets plus a brow offset and a mouth shape:
- New: brows drawn with an offset (raised, lowered, inner up for sad) and **three mouth shapes** (closed, open,
  smile) painted on the face layer from the existing mouth landmarks.
- Repainting the face canvas is only done for the **one** speaking person, at 512², so iOS memory stays fine.
- Expressions: neutral, happy, laughing, shy-pleased, surprised, sad, worried, annoyed, thinking, tired, proud.
- While text types, the mouth swaps between open and closed every 90-140 ms on vowels (a soft "talking" read). It
  stops on punctuation.
- Blinks continue as now.

### 4.6 Sound: no voice, but not silent

| Option | For | Against |
|---|---|---|
| Silence + a page sound | Calm | Lifeless for 10,000 lines |
| Per-letter babble (pitched blips per person) | Characterful | This is the "robotic" family the owner rejected. Cartoony (rule 88) |
| Synth voice (Voice Lab) | Words spoken | Owner: "too robotic". No |
| **One short recorded human sound per line, at its start, matched to the gesture: "hm?", "oh!", a soft laugh, a sigh, "well…", a hum, by voice type** | Human and warm, never robotic. Sparse, so it doesn't grate | Needs CC0 recordings of non-word vocal sounds (Sound Lab) |

**Pick: the recorded "murmur" at line starts.** There are 8 voice types (deep, warm baritone, light tenor, bright
young, warm alto, low alto, soft high, elder) × 12 sounds (hm, hm-questioning, oh, ah, laugh soft, laugh big, sigh, tut,
well, hum, mm-hm agree, ooh). Each person has a voice type plus a pitch shift of ±1.5 semitones, so two warm altos still
differ. A sound plays on maybe 1 line in 3, plus always on gift reactions and surprise. Sounds come from CC0 recordings in
the Sound Lab, normalised and checked against the banned list (rule 88: nothing cartoony, no stings). A soft
paper-tick for typing is an **option, off by default**.

---

## 5. Festivals and events

The calendar is **assumed** 21-day seasons. There are two festivals a season. On a festival day shops close, the festival
runs 09:00-02:00 (night ones 17:00-01:00), farm chores can still be done before or after, and every person stands at a
festival spot with their own activity. The festival site is laid out from House Kit pieces (stalls, bunting, a stage,
bale seating).

| Day | Festival | Where | What happens | Activities (non-combat) |
|---|---|---|---|---|
| Spring 8 | **Seed Swap Fair** | Square | Stalls trade seeds; Mabel judges the best seedling tray; first lambs shown at Ruben's pen | **Seed swap** (trade 3 of your seeds for 1 rare packet, from a rotating table); **seedling tray contest** (enter your best spring crop); **lamb naming** (bottle-feed a lamb: a hold-and-release timing game); maypole-style ribbon dance (a rhythm game, 3 buttons) |
| Spring 17 | **Blossom Walk** | Orchard path → square (flower clock) | A slow evening walk under the blossom, ending at the flower clock; picnic blankets | **Flower crown** (pick 5 flowers on the walk, wear the crown: a cosmetic for the day); **photograph** for the Crier (Anjali poses you with a friend; the picture goes in Friday's paper); **picnic** (bring a dish and share it: +friendship with everyone on the blanket) |
| Summer 9 | **Lake Regatta** | Stillwater Lake | Raft and rowboat races, pier stalls, Fergus starts the race with a horn | **Raft race** (steer a raft round three buoys: one stick, a paddle button); **rowing pairs** with a friend; **duck race** (pick a numbered wooden duck, watch the current); **pier fishing hour** (biggest fish in 10 minutes) |
| Summer 19 | **Lantern Night** | Lake shore, at night | Floating paper lanterns on the lake; the band plays; moon on the water (the owner's moonlight reflection) | **Lantern float** (crouch and set yours on the water; it drifts with the others, and you can write one word on it); **star count** with Otto's telescope (find 3 constellations, all original); slow dance (a hold-hands sway; friends only, no romance); fireworks finale (Otto runs them) |
| Autumn 10 | **Harvest Show** | Market Hall + square | The valley's big show: weigh-ins, best in show, the cooking table, a tractor pull | **Giant vegetable weigh-in** (your biggest pumpkin, squash or cabbage); **best in show** (one crop per class, judged on quality); **cooking table** (enter a dish; June, Delphine and Margo judge by quality + match to the class); **tractor pull** (drive your tractor with a weighted sled: a hold-the-throttle balance game; Calvin and Hugo compete); **animal show** (bring an animal; judged on happiness and care) |
| Autumn 18 | **Cider Pressing & Barn Dance** | Coldwell barn and orchard | The valley presses apples on Ezra's old press, then dances in the barn | **Apple pressing** (turn the crank in time; the juice yield shows in litres, rule 3); **bale maze** (a hay-bale maze built each year from a new seed); **apple bobbing**; **barn dance** (a caller calls steps: a follow-the-arrows rhythm game for 1-4 players in co-op) |
| Winter 8 | **Ice Derby** | Frozen Stillwater Lake | Ice-fishing huts, a cocoa stand, sledding on Beacon Hill | **Ice-fishing derby** (most weight in an hour; Fergus judges); **sled run** (one-button steering down Beacon Hill, timed); **snow sculpture** (pick a shape from 8 and build it in 3 steps; voted by the town) |
| Winter 20 | **Long Night Market** | Square, evening to midnight | Lights in every window, stalls (Tobin's carvings, Roz's show, Delphine's spiced bread), a choir, a lantern parade, the year's gift swap | **Gift swap** (draw a name; give them something from a hint, for big points if it is a loved item); **Roz's fashion show** (pick an outfit from your wardrobe; townsfolk vote); **choir** (join and hold notes: a gentle press-hold game); **year look-back** (Anjali reads the year's front pages at the bandstand, listing the projects finished, your festival wins and new faces) |

Also on the calendar:
- **Market days:** Tuesday, Thursday and Saturday at the Market Hall, with prices posted on Margo's board.
- **Film night:** Saturdays (after the dance hall project).
- **Council meeting:** first Thursday of each season, where projects are voted (you can attend; after Agnes's level 10 you vote).
- **Season eve:** the Valley Radio special on the last evening of each season.
- **Birthdays:** a person's birthday is mentioned by their friends in the 3 days before.

Festival rewards are ribbons and rosettes (displayed in your farmhouse), small prizes (seeds, a rare dye, a pet
accessory) and friendship. Each has a festival outfit set (§7.1). Rule 88 applies: no fanfares. A brass band on the
stage, a crowd cheer, the chapel bell and the regatta horn are the sounds.

---

## 6. Animals

### 6.1 Farm animals

What exists comes from the Fauna Kit (rounds 1-3): fal.ai painted set `fa_*` on the four-leg gait, kit birds, and kit
critters. Rule 77: no untextured models; every row below is textured.

| Animal | Model today | Status | Work needed |
|---|---|---|---|
| Hen (brown, white, speckled, black) + rooster | Fauna Kit `hen` (5 looks), procedural | **Exists** | Coop behaviour: walk, peck, roost at dusk (`makeFlock` hen walk-and-peck + perch on roost bars) |
| Chick | — | **New** (kit bird look: tiny round body, no tail, yellow/brown) | One more `hen` look with chick proportions; follows a hen |
| Duck (white farm duck) | Fauna Kit `duck` | **Exists** | Pond swim/dabble (exists), waddle to the coop at dusk |
| Duckling | — | **New** kit look | As chick |
| Goose (white farm goose) | Fauna Kit `goose` | **Exists** | Grazing walk, honk (a goose sound from Sound Lab) |
| Cow | fal `fa_cow` | **Exists** | Tints only change the whole colour. **Buy 2 more looks** (black-and-white dairy, belted dark), US$0.50 each |
| Calf | — | **Adapt** first: cow with head ×1.3, legs ×1.15, body ×0.55 by bone scale; **new** fal model if it looks wrong (US$0.50) | Gait handles it; check rig bone scale on the quad rig |
| Bull / ox | fal `fa_bull`, `fa_ox` | **Exists** | Ox pulls a cart at the Cider Pressing (optional) |
| Pig | fal `fa_pig` (+ CC0 Quaternius pig as fallback) | **Exists** | Mud wallow: lie-down pose (new pose clip) |
| Piglet | — | Adapt (bone scale) / new | As calf |
| Sheep (woolly) | fal `fa_sheep` | **Exists** | **Shorn look**: a FLUX edit + Tripo, as for the plain horse (US$0.54); wool regrows over 3 days and the model swaps overnight |
| Lamb | — | Adapt / new | As calf |
| Ram | fal `fa_ram` | **Exists** | |
| Goat | fal `fa_goat` | **Exists** | Climbs onto low walls and crates (a hop-up move on the gait: new) |
| Kid (young goat) | — | Adapt / new | |
| Horse (plain) / pony | fal `riding-horse-plain`, `fa_pony` | **Exists** | Riding (rider seat sockets exist for the riding horse); stable idle |
| Donkey | fal `fa_donkey` | **Exists** | Ezra's donkey at the Cider Pressing |
| Llama | fal `fa_llama` (alpaca CC0 fallback) | **Exists** | Wool animal, unlock later |
| Rabbit (hutch) | Fauna Kit `rabbit` critter | **Exists** | Hutch idle; hop; be held (cradled pose) |
| Bees | — | **New** Fauna Kit critter `bee` (procedural: striped body, wings like the midges/butterflies, a dance-and-forage loop round flowers, home to a hive) | House Kit `beehive` piece (§7.8) |
| Barn cat / farm dog | fal `fa_village-cat`, `fa_village-dog` | **Exists** | See pets |

**Animal actions needed (new pose clips for the four-leg rig, the same data format as §7.6):** lie down + get up, sleep
(lying, slow breathing), eat from a trough or the ground (graze exists), drink, stand still to be milked or brushed
(idle exists), lean into petting (head turn + tail wag), sheep shake after shearing, hen sit (laying), a startle jump,
and follow-the-leader into the barn at dusk (Crowd Kit herd with `home` = barn door; `scare: 0` for cattle).

**Happiness** (systems owns the numbers): fed, watered, petted, outdoors in fair weather, a clean barn. It is shown by
behaviour (playful hops, tail wags, lying in the sun), never by bars.

### 6.2 Pets: a "browse many" adoption screen

**Where:** Ruben's **rescue corner** at the Feed & Seed pens. It opens on day 3 (Ruben's first visit) with no friendship
needed, and stays open year-round. The litter changes each season.

**Model source:**

| Option | For | Against |
|---|---|---|
| CC0 downloads per breed (Quaternius, Poly Pizza CC0, OpenGameArt, Kenney) | Owner asked for CC0; free | Every model a different style and rig; the Fauna Kit verdict: flat "blocky" Quaternius look, Kenney blockier; few cats exist |
| fal.ai per breed (US$0.50 each) | Matches the painted animal set (the village dog and cat already exist) | Each look costs money; one fixed look per model |
| **Fauna-Kit-style procedural dogs and cats built in code (like the 12 bird kinds × 57 looks), painted in code, walked by the gait; CC0 and fal models used as reference and side-by-side** | Hundreds of breed × coat × size combinations at no cost, one consistent style, any size, rigged to one map; the browse screen can show real variety | A new builder to write (like `birds.js`); must look as good as the fal dog up close |

**Pick: build the procedural pet kit, and give the owner a "pet test" like the camel test before deciding.** The pet
test puts ours, the fal village dog and cat, and the best 2 CC0 candidates side by side, walking and sitting. The owner asked for CC0
models, so the CC0 candidates are checked and shown honestly. If he prefers one, its breed joins the list as a fixed look.

**CC0 sources to check** (not downloaded; check each page's licence line, since Poly Pizza mixes CC0 and CC-BY):
- **Quaternius**: the animated animal packs (the Fauna Kit already took fox, doe, horse, donkey, alpaca and pig from
  here; look for dog breeds such as husky, shiba-like and pug-like, and any cat).
- **Poly Pizza**: search "dog" and "cat", filter by CC0 (the Fauna Kit found camels there that were CC-BY, not CC0).
- **Kenney**: the animal and cube-pet kits (CC0, very blocky; the Fauna Kit verdict was "no").
- **OpenGameArt**: CC0 dog and cat base meshes (the Fauna Kit used a CC0 camel base mesh from here).
- **Sketchfab**: CC0 filter (needs an account; each model a different painter).
- **itch.io**: asset packs marked CC0 (read each licence).
- Record each candidate's licence in `shared/credits.json` if used.

**The procedural pet kit (`faunakit/js/pets.js`, plus `data/pets.json`):**
- **Body plan:** a loft body (chest, belly, hips), neck, head with a snout of a chosen length and width, ears (pricked,
  folded tip, drop, long drop, bat, rounded), tail (curled over the back, sabre, otter, plume, docked short, bob,
  whip), legs (length, thickness), paws, and a coat. The coat is painted in code: regions plus patterns over a fur
  picture, with optional shag fringes (cards like the hair layer's strand cards) for long coats.
- **Dog types** (generic, plain words; real breed words are ordinary language): Shepherd collie, Retriever, Labrador type,
  Spaniel, Terrier (wire), Scottie type, Beagle-type hound, Long hound (dachshund type), Low herder (corgi type),
  Sheepdog (shaggy), Husky type (sled dog), Spitz (fox-faced), Snub (pug type), Curly (poodle type), Big (mastiff type),
  Greyhound type, Village mutt (random mix of the knobs). That makes 17 types × 3 sizes where it fits.
- **Dog coats:** solid (8 colours: black, chocolate, liver, red, gold, cream, white, grey), black-and-tan, tricolour,
  merle (blue, red), brindle, sable, spotted, ticked, bicolour with a white blaze and socks, harlequin patches. Eye colours: brown,
  amber, blue, odd eyes.
- **Cat types:** shorthair, longhair (fluffy), big longhair (forest-cat type), oriental slim, point (colour-point), stubby-tail
  (bob), folded-ear, hairless. That makes 8 types.
- **Cat coats:** solid (black, white, grey, cream, ginger), tabby (mackerel, classic, spotted) in brown, grey or ginger,
  tuxedo, calico, tortoiseshell, bicolour, point (seal, blue, flame). Eyes: green, gold, copper, blue, odd.
- **Sizes:** true size (rule 21). A terrier is ~0.3 m at the shoulder and a big dog ~0.75 m; cats are 0.23-0.3 m. They stay
  readable through the pixel filter thanks to bold silhouettes and an outline, not by being oversized.

**The adoption screen** (designed, not MVP; it fits a 360 × 640 phone):
- **Left:** a live 3D pen where the chosen pet walks, sits, wags or plays. Drag to turn it; pinch or scroll to zoom.
  A "See it play" button runs fetch and greet. On phones the pen sits above the list.
- **Right:** a **browse grid** of the season's litter: 24 animals, a mix of dogs and cats with a seeded variety. Each is a
  baked portrait from the real model (rule 19, the Oddhaven bake approach, made at load and cached). Filter chips: Dog,
  Cat, Small, Medium, Large, Long coat, Short coat. A **"Meet more"** button rolls another 12 from Ruben's "the next
  farm over has a litter" list (unlimited, seeded).
- **A pet's card:** its type in plain words ("Low herder, red and white"), size with shoulder height in cm, coat,
  personality (Ruben's one-line note: "Bold. Digs everything."), and **personality traits** (playful, calm, curious,
  brave, cuddly, independent). Two traits each change behaviour weights.
- **Naming:** a name field with the on-screen keyboard for controllers (Thousandvale input layer), plus a **"Suggest"**
  button that rolls from a list of 200 original pet names (Biscuit, Juniper, Pepper, Maple, Scout, Tilly, Rufus, Pip,
  Hazel, Bramble, Toffee, Dot, Ziggy, Sable, Otis, Moss, Fennel, Nutmeg, Rosie, Bean…).
- **Collar** colour (8) and tag shape (round, bone, heart, star).
- **Commit:** one big "Take [name] home" button, separate from looking (rule 47).
- **Limits:** start with 1 pet. More come with farm levels or a co-op player count, up to 1 dog + 1 cat per player,
  4 in all. Rehoming is possible (Ruben takes it back, with kind words and no penalty).

**Pet behaviours** (the pet sim is pure, so co-op uses the same seed; Crowd Kit for steering, rule 93):

| Behaviour | Dog | Cat |
|---|---|---|
| Follow | Crowd Kit formation `front` (the owner's rule), ranging ahead 3-6 m and checking back; never blocks the path; drops behind in doorways | Independent: follows 50 % of the time at a distance, else roams the farm |
| Sit / stay | Command from the pet's talk menu (Talk to your pet: Pet · Sit · Stay here · Come · Play fetch) | Ignores Sit half the time (a shrug line in the journal) |
| Fetch | Throw a stick (carried prop): run, bring it back, drop it at your feet, wag | Bats a ball of wool instead |
| Sleep | In its bed (House Kit pet bed and dog house), on the porch in the sun, by the stove in winter | On your bed, the tractor seat, a sunny fence post, the warm car bonnet |
| Greet | Morning: waits at the door, jumps and wags; greets villagers it likes (animal_lover people stop and pet it) | Rubs against your legs, tail up |
| Dig | Once a day digs a spot: a forage item, a dug find (Elsie's shelf), or nothing; holes refill overnight | — |
| Ride along | **In the truck bed or passenger seat** (a seat socket on each vehicle), head out of the window; on the tractor footplate | Refuses vehicles (hides under the porch) |
| Herd | After Ruben's level 10 (the whistle): brings farm animals into the barn at dusk | — |
| Chase | Scatters ducks and songbirds (`flock.scatter`), never catches them; chases butterflies | Stalks birds and catches mice in the barn (rats/mice from the Fauna Kit critters; no gore, the mouse runs off) |
| Swim / shake | Jumps in the pond and shakes off (water drops) | — |
| Mud | Rolls in mud after rain; muddy coat (an overlay) until brushed | — |
| Beg | Sits by you when you cook | Meows by the bowl |
| Petting | Leans in, tail wag; +pet happiness | Purr (a soft CC0 purr), kneads |
| Weather | Hides under the porch in storms, plays in snow | Stays indoors in rain |

**Pet animations needed (gait + pose clips):** walk, trot, run (the gait has them), sit, lie down, sleep curled, beg,
jump up (greet), dig loop, carry stick (mouth socket), drop, shake, roll, play bow, swim paddle, ride (sitting in the
truck with a head-out pose), stretch, groom (cat), knead (cat), stalk crouch (cat), pounce (cat).

### 6.3 Birds (owner: idle flights, landing at ponds; no bug-like flocking)

- **Use `makeFlock`** (the living-flock behaviour: perch-hopping, swimming, wading, walking hens), **not**
  `createFlock`'s swarm preset (the "bugs" look).
- **Farm and town:** songbirds (sparrow, finch, robin, swallow, starling in small groups of 3-8) perch on fences,
  gutters, wires and crowns. This needs **House Kit roof and fence perch points** (`planFauna({ roofs })` takes them;
  wiring a House Kit roof list is the Fauna Kit's open item). Crows land in fields after sowing. The scarecrow is a
  decoration that crows land beside, unless the systems brainstorm wants a crow mechanic. Hens walk and peck.
- **Ponds and lake:** ducks swim and dabble, herons wade and strike (the heronry arc), geese graze the banks, gulls
  over the lake, swans in winter. Birds take off when a player runs up (they're skittish) and land again a little
  later.
- **Sky:** a single hawk soaring over the meadows (`soar` preset, slow and graceful). In spring and autumn,
  **one V of geese** passes high overhead now and then (`v` preset). This needs a quick owner check that it doesn't
  read as bugs. It is on a setting, on by default if he likes it.
- **Night:** owls on barn roofs (hoot), bats at dusk (`bat` flitting), fireflies in summer meadows, moths round lamps.
- **Small animals:** rabbits and squirrels in Haskett Wood, frogs at ponds (spring chorus), butterflies at flowers,
  dragonflies at the lake, fish shoals under the pier (visible in clear water), deer and fox at the wood's edge
  (fal `fa_deer`, `fa_doe`, `fa_fox`), a badger at night.

---

## 7. The full model list

Status: **Exists** (use as is) · **Adapt** (exists, needs changes) · **New**. Each row says how it is made. Paths: Tabard
= `avatar-3d/tabard/`.

### 7.1 Tabard clothing (paintings and swap-in pieces)

**How Tabard clothing works (constraints that shape this list):**
- An *outfit painting* is one Codex paint-over of the body sheet per body (man and woman), cut into the slot boxes:
  **chest** = upper torso + upper arms; **legs** = lower torso + upper legs; **hands** = forearms + hands; **feet** = shins + feet.
- **Trousers below the knee belong to the feet slot**, so a low shoe would show bare shins unless the feet painting includes
  the trouser leg.
- **New engine options (code in `js/tabard.js`, small):**
  1. **`boxes` per item:** a feet item can paint only `foot_l` / `foot_r` (low shoes, clogs). The shin boxes then come
     from the legs item's painting (which paints full-length trousers). Without this, every shoe would need a version per trouser.
  2. **`overlay: true` items:** painted with see-through backgrounds and stacked on top of the slot's painting after it
     (bib overalls, braces, sleeve garters, a tool belt's painted strap, mud and flour). The painter paints the overlay on a neutral
     base, and the build keys the base out (`align.py` BGKEY already does this kind of keying).
  3. **Skirt and coat geosets** (`tb_geo.py`, like the robe): `skirt_knee`, `coat_knee` (open at the front, splits over the
     legs), and the existing ankle `robe` reused for long skirts, rain coats and long coats. The robe lessons apply
     (tuck ring, weights, qa-poke).
- **Hanging pieces are props, never paint** (WORKFLOW §6): aprons use the `tabard_top` + `tabard_flap only:[front]` shapes,
  and a scarf is a new neck prop with `place.hang`.

**Work and everyday (each an outfit painting for both bodies unless marked):**

| Item | Slots | Status | How |
|---|---|---|---|
| Plaid flannel shirt (red, green and blue via dye, §8) | chest | New | Codex painting; plaid kept chunky for the pixel filter |
| Plain work shirt, rolled sleeves | chest | New | Painting |
| T-shirt (plain, striped, band tee) | chest | New | 3 paintings |
| Cable-knit sweater / Fair-Isle-style sweater / cardigan | chest | New | 3 paintings (original patterns) |
| Henley, blouse, turtleneck | chest | New | 3 paintings |
| Sweater vest / waistcoat | chest | New | 2 paintings |
| Denim jacket, waxed field jacket, quilted gilet | chest | New | 3 paintings |
| Bib overalls (denim; faded denim) | legs + overlay bib on chest | New | Legs painting + overlay |
| Coveralls (mechanic) | chest + legs (one painting) | New | Painting |
| Jeans, canvas work trousers, corduroys, check trousers | legs (+ shins via `boxes`) | New | 4 paintings |
| Shorts (cut-off, khaki) | legs (bare shins) | New | 2 paintings |
| Knee skirt (tweed, corduroy, floral) | legs + `skirt_knee` | New | 3 paintings + geoset |
| Long skirt / dress | legs + `robe` geoset | Adapt | Robe geoset + paintings |
| Sundress / diner dress | chest + legs + `skirt_knee` | New | 2 paintings |
| Work gloves (leather), knit mittens, rubber gloves, gardening gloves | hands | New | 4 paintings |
| Rubber boots (green, yellow), work boots, logging boots, hiking boots | feet | New | 4 paintings |
| Low shoes: sneakers, loafers, court shoes, clogs, sandals | feet (`boxes: foot`) | New | 5 paintings |

**Weather wear (light effects, systems sets the numbers):**

| Item | Slots / props | Status | How |
|---|---|---|---|
| Oilskin rain coat (yellow, olive) | chest + `coat_knee` geoset | New | Painting + geoset |
| Sou'wester rain hat | head prop | New | Variant of the new `hat_brim` shape with a long back flap part (props.json, no code beyond the part) |
| Winter duffel coat / parka | chest + `coat_knee` | New | 2 paintings |
| Scarf (knit; long tails) | new neck prop `scarf` (anchor neck_01, tails on `place.hang`) | New | Blender shape in `tb_prop.py` + paint |
| Knit beanie (+ bobble part) | head prop, `cap` shape, new part `bobble` | New | props.json + part |
| Earmuffs | head prop | New | Small shape |
| Straw hat (wide brim) | head prop, new `hat_brim` shape (brim droops ≥ 20°, eye check) | New | Blender shape |
| Peaked farm cap (+ turned-backwards option `turn 180`) | `cap` shape + new part `bill` | New | props.json + part |
| Flat cap | `cap` shape + part `flat` | New | Part |
| Bucket hat, headscarf, sun bonnet | new shapes | New | 3 shapes |
| Waders (fishing) | legs + feet full-height painting | New | Painting |

**Shop uniforms per job** (built from the pieces above plus these):

| Job | Uniform pieces (new unless marked) |
|---|---|
| Postmistress | Twin-set cardigan, tweed skirt, mailbag (shoulder prop) |
| Storekeeper | Canvas shop apron (apron flap), sleeve garters (overlay), pencil behind the ear (tiny prop) |
| Feed & seed | Quilted gilet, gardening gloves, headscarf |
| Rancher | Rancher hat (`hat_brim` variant, felt), sheepskin-collar denim jacket, rope coil (belt prop) |
| Doctor | White coat (`coat_knee`), stethoscope (neck prop) |
| Mechanic | Coveralls, peaked cap, rag (painted), wrench (held) |
| Diner | Diner dress, half apron (flap), hair-scarf band, order pad |
| Baker | Baker's whites, long apron, baker's headscarf |
| Teacher | Sweater vest, knee skirt, satchel |
| Builder | Work shirt, tool belt (belt prop: hammer + tape), flat cap |
| Florist | Gardening apron (apron bib + flap), secateurs |
| Radio | Fair-Isle-style sweater, headphones (neck/head prop) |
| Tailor | Waistcoat, puffed-sleeve shirt, measuring tape (neck prop), pincushion (wrist prop) |
| Fisherman | Fisherman's sweater, oilskin bibs (overlay), knit beanie, creel (strap prop) |
| Boatbuilder | Field jacket, striped tee, binoculars (neck prop) |
| Innkeeper | Burgundy waistcoat, bar towel (shoulder prop) |
| Sawmill | Buffalo-check flannel, braces (overlay), ear defenders (neck prop) |
| Market manager | Blazer, turtleneck, clipboard (held) |
| Newspaper | Pale shirt with ink-stained sleeves, knitted tank top, film camera (neck prop) |
| Ranger | Khaki shirt with a painted leaf patch, campaign hat (new `hat_brim` flat variant), backpack (back prop), radio handset (belt prop) |
| Stationmaster | Uniform jacket, peaked uniform cap (`cap` + `bill` + `band` parts), pocket-watch chain (painted) |
| Cheesemaker | White smock, cap, striped apron |
| Beekeeper | Bee suit (chest + legs painting), bee hood hat (`hat_brim` + mesh part, see-through like the cape hem), rubber gloves |
| Bandleader | Corduroy suit, bow tie (neck prop) |
| Painter | Paint-splashed smock (`coat_knee`), beret (new shape) |

**Festival clothes** (one set each, both bodies): Seed Swap (light spring jacket + flower crown head prop), Blossom
Walk (floral dress / pastel shirt), Regatta (striped boat-neck top, white trousers, canvas shoes), Lantern Night
(light linen), Harvest Show ("Sunday best": suit or dress, rosette pin prop), Barn Dance (check shirt, neckerchief
neck prop, full skirt with the `skirt_knee` geoset flared), Ice Derby (parka, bobble beanie, mittens), Long Night (a
festive patterned sweater of original design, red scarf, the Lark Hollow outfit from Roz).

**Crowd templates for unnamed visitors:** 12 sets mixed from the pieces above, sharing body paintings so the texture
cache shares them (the README's "villagers dressed alike share it").

**Rough paint count:** about 70 outfit paintings × 2 bodies ≈ 140 Codex paint jobs, plus ~45 prop paintings. At the
current pipeline pace (paint-over + align + bake, retries) that is several rounds of paint work and needs its own
checklist.

### 7.2 Faces, hair and bodies for variety

| Item | Status | How |
|---|---|---|
| Body fits: tall, short, stout, slim, youth, elder | New | `data/shapes.json <body>.fit` (points only, so paintings still fit) + `tb_measure.py` checks; the elder stoop is a runtime pose |
| Face extra **age lines** (crow's feet, forehead, smile lines) | New | Face layer painting in `js/face.js marks` |
| Face extra **flour / smudge / soot / mud dab** | New | Face marks (work dirt; washes off at home) |
| Face extra **rosy cheeks (cold)** | New | Weather-driven blush |
| Beards: **long grey**, **chin curtain**, **handlebar moustache**, **pencil moustache**, **sideburns** | New | `face.js` beard areas from landmarks |
| Eye shape **smiling kind** (low lower lid, slight squint) and **tired** | New | `EYE_SHAPES` rows |
| Expression offsets (brows) + 3 mouth shapes | New | `face.js` (§4.5) |
| Glasses: round, square, half-moon on a chain, cat-eye, aviator-style | New | Head props, a new `glasses` shape (front frame, arms to the ears, lens alpha); `hair: keep`; eye check inverted (lenses must sit IN front of the eyes) |
| Hair: **set curls** (older perm), **comb-over crown**, **balding fringe** (ring), **slicked-back quiff**, **feathered shoulder**, **pixie cut**, **low bun**, **side-swept long**, **crew cut with part**, **headscarf-tucked bun** | New | `data/hair.json` lines (cap, locks, knot pieces). Code only, no Blender |
| Hair accessories: flower behind the ear, polka-dot band, bobby pins | New | Small head props |
| Child body | Not planned | See Open questions |

### 7.3 Tool props (held, built in Blender from `data/props.json`, Codex paint, `tb_prop.py`)

Every tool needs a new `shape` in `tb_prop.py build_mesh` (parts listed), sized against the hand (rule 84: the head of a
tool is fist-to-forearm size). Long tools use `hold: "pole"`. **Two-handed tools need a new left-hand reach (a two-bone
reach of the left arm onto a `grip_l` point on the shaft)**, applied in the tool pose clips.

| Tool | Shape / parts | Grip | Tiers (visual) | Animations |
|---|---|---|---|---|
| Hoe | `hoe`: shaft + blade (+ `wide` part) | Two-hand pole | Wood → iron → steel → copper-bound | Hoe swing (overhead into ground), walk-hoe |
| Watering can | `watering_can`: body, spout, rose, handle | Right hand | Tin → galvanised → copper → brass | Pour (tilt + water arc particles), walk-water |
| Axe (felling) | `axe_felling`: shaft + wedge head | Two-hand | 4 tiers | Chop (horizontal diagonal), fell (the tree tips) |
| Splitting maul | `maul`: shaft + heavy wedge | Two-hand | 4 tiers | Overhead split on the chopping block |
| Scythe | `scythe`: snath with two nibs + long blade | Two-hand | 2 tiers | Sweep loop (grass, wheat) |
| Sickle | `sickle`: short handle + curved blade | Right hand | 2 tiers | Crouched cut |
| Pitchfork / hay fork | `fork`: shaft + 3 or 4 tines | Two-hand | 1 | Toss hay |
| Spade / shovel | `spade` | Two-hand | 2 | Dig (planting trees) |
| Rake | `rake` | Two-hand | 1 | Rake loop |
| Fishing rod (bamboo, fibreglass, split cane) + reel + line (line drawn in code, bends under load) | `rod` | Right hand (+ left on the reel) | 3 | Cast, hold idle with bob, bite jerk, reel loop, catch show-off (fish held up) |
| Landing net | `net` | Left hand | 1 | Scoop |
| Milk pail + milking stool | `pail`, `stool` | Placed + right hand | 1 | Seated milking loop |
| Shears | `shears` | Right hand | 2 | Shear loop (crouched at the sheep) |
| Animal brush | `brush` | Right hand | 1 | Brush loop |
| Forage basket (wicker) | `basket` | Left forearm | 1 | Carry while walking |
| Seed bag (shoulder, cloth) | `seed_bag` (strap prop on spine) | Worn | 1 | Sow scatter |
| Wheelbarrow | `wheelbarrow` | Two-hand push | 1 | `Push_Loop` (exists) |
| Lantern | `lantern` | Left hand | 1 | `Idle_Torch_Loop` (exists), walk with lantern |
| Umbrella (open/closed) | `umbrella` | Right hand raised | 1 | Umbrella hold layer (NPCs in rain) |
| Bucket (water, feed) | `bucket` | Side carry | 1 | Pour into trough |
| Dibber, trowel | `dibber`, `trowel` | Right hand | 1 | Crouched planting |
| Hammer, hand saw, wrench, rolling pin, spatula, coffee pot, clipboard, notebook, camera, carving knife + block, secateurs, order pad, pipe-free props for each job | Small shapes | Right hand | — | Job idle layers |
| Stick (fetch), wool ball, dog lead | Small shapes | Hand / mouth socket | — | Fetch |
| Mug of cocoa, picnic basket, bouquet, pie dish, rosette, lantern for floating | Small shapes | Hand | — | Festivals, gifts |

### 7.4 Carried items (props on hands, used by the carry poses)

Produce crate (empty, full: crate + a heap of the crop's own model as a top layer), potato sack, single log on the shoulder,
firewood bundle (an armful), hay bale, milk churn, egg basket, wool bundle, honey jar, held fish (each fish's own model,
in a "show" hold), each crop held up at harvest (the crop's own model). Crop and fish models are the farming
brainstorm's. They must be textured (rule 77) and are drawn in code or via the prop pipeline.

**Carry poses (new pose clips, like `hold: "pole"` but for these):** `carry_front` (two arms forward, elbows bent:
crates, bales, firewood), `carry_shoulder` (log, sack), `carry_side` (bucket, pail, one arm straight down), `carry_under`
(something small under one arm), `hold_up` (harvest pop: a crop or fish raised to the chest, 0.6 s).

### 7.5 Vehicles

What exists: **Roverlands** procedural models in `prototypes/roverlands/js/client/models/` (catalogued in
`avatar-3d/data/vehicle-catalog.json`): tractor (Furrowline, with a mower deck and a three-point hitch), seed drill,
water bowser, produce trailer, utility trailer, harvester, trail jeep, sedan, delivery van, tow truck, bicycle,
motorcycle. Oddhaven bakes them into instanced near and far shells (`vehicle-bake.js`). **Problem:** they are
**flat vertex-colour** (`kit.js`, no textures), which rule 77 forbids, and their styling is modern rather than "before
phones".

| Option | For | Against |
|---|---|---|
| Use as is | Free, ready | Breaks rule 77; wrong era |
| **Adapt the shapes to the era (round lamps, chrome bumpers, bench seats, wood panels) and add paint: a code-painted panel and grime atlas with box-projected UVs for all of them, plus a Codex paint-over (Tabard prop pipeline: clay sheet → paint → projection) for the hero vehicles the player owns** | Keeps the working models (seats, hitches, wheels); textured; matches the era | Work per vehicle; the paint pipeline needs the model exported to Blender |
| fal / Tripo vehicles (US$0.50 each) | Painted look | Wheels and seats must be split out and rigged by hand; costs money |

**Pick: adapt + paint.** Seat sockets (`def.seats`) already exist, so the driver uses `Driving_Loop` (exists). The tractor
seat is open: add an arm-on-wheel pose layer.

| Vehicle | Source | Status | Notes |
|---|---|---|---|
| Bicycle (with front basket) | `rl_bicycle` | Adapt | First vehicle (Calvin); a pedalling pose clip (new) |
| Pickup truck (1970s round-lamp) | `gv_truck` / `rl_tow_truck` cab | Adapt → new body | Player's first motor vehicle; truck bed holds 4 crates; pet seat in the bed |
| Station wagon (wood panels) | `rl_sedan` | Adapt | Otto's; a player option |
| Sedan (round-lamp) | `rl_sedan` | Adapt | Margo, Iris |
| Jeep (canvas top, spare wheel) | `rl_trail_jeep` | Adapt | Off-road: the wood and meadows |
| Box truck (bakery and store delivery) | `rl_delivery_van` | Adapt | Teodor; large market runs (8 crates) |
| Valley school bus | — | New (built in the Roverlands kit style) | School bus project; Calvin drives |
| Mail van | `rl_delivery_van` | Adapt | Agnes on Mondays |
| Livestock trailer | `rl_trailer_utility` | Adapt (slatted sides, ramp) | Ruben; you buy one to take animals to the show |
| Small open-cab tractor (old red) | `rl_tractor` | Adapt (remove the cab, round fenders) | Ezra's / Calvin's arc; first tractor |
| Cab tractor | `rl_tractor` | Adapt (paint) | Later tier |
| Tractor attachments: plough, rotary tiller, seed drill (exists), sprayer/water tank (bowser exists), mower deck (exists), hay baler, hay rake, front loader bucket, log grapple trailer, wood splitter (PTO), produce trailer (exists), hay wagon | Mix | 4 exist, 8 new | Each hitches at the three-point hitch / drawbar (`def.tow`); one animation each (tines spin, baler packs) |
| Small harvester (pull-type) | `rl_harvester` is a big combine | New | The big Goldline is too modern and too big; a pull-type harvester behind the tractor fits the era |
| Railcar + one carriage | — | New | Rail halt project; rides along rails only, set times |
| Ferry (small motor launch) | Farhold `fb_launch` | Adapt + paint | Ferry project |
| Rowboat, canoe | Thousandvale `tv_rowboat`, `tv_canoe` | Adapt (texture check) | Fishing, regatta, isle trips; seated rowing pose (new) |
| Raft | — | New (planks + barrels) | Bram's arc, regatta |
| Sled | — | New | Ice Derby |
| Horse riding | fal riding horse (saddled) | Exists | Optional: ride in the meadows |

There is **no fuel** (owner), so no pumps at the garage. Trucks never crash-damage.

### 7.6 Animations: what exists and what is new

**Exists (CC0 Universal Animation Library, 43 clips):** walk, formal walk, jog, sprint, idle, talk, sit (enter, idle, talk,
exit), crouch idle/walk, interact, pick up (table), push loop, fixing (kneeling), driving, torch idle, dance, jump,
swim, hit (chest/head), plus sword, spell and pistol clips (not used, except spell enter/idle/exit as "delight" and "explain").

**New, and how they are made:**

| Option | For | Against |
|---|---|---|
| **Pose clips as data**: keyframes per bone (quaternions or Euler degrees) in JSON, authored by Claude, played as full-body or upper-body layers over the library clips, with the same rules as Tabard's pole hold (after `calm`, on the clean clip pose, blended with `blendTo`) | Free; quick to change; one format for people, pets and farm animals; testable by the existing qa-anim (weight sum, no T-pose, no drift) | Hand-keyed motion can look stiff; needs a review page with slow motion |
| Blender keyframes in scripts | Precise, exports into `anims.glb` | Slow loop; hard to tweak |
| Another CC0 library | Real motion capture feel | Must check licence; few farm motions exist; retargeting to the 65-bone skeleton |

**Pick: pose clips as data**, with a "Clips" tab on the Tabard page to review each one on both bodies (front, side,
slow), and qa-anim runs over them. Check first whether the Universal Animation Library has a second free part with
tool or work clips (licence check before use).

New human clips (each loops or plays once, with the tool's `grip_l` reach where two-handed): hoe, walk-hoe, water pour,
walk-water, sow scatter, crouch harvest pick, reach-up pick (orchard), chop, split, scythe sweep, sickle cut, fork toss,
dig, rake, fishing (cast, hold, bite, reel, show), net scoop, milking (seated), shearing, brushing, petting (crouch +
stroke), feeding (scatter grain, pour into a trough), the 5 carry poses, push wheelbarrow (Push_Loop exists), pedal,
row, paddle, climb in and out of a vehicle, sleep (lie in bed: the library has none), eat and drink (hand to mouth), read
a newspaper, umbrella hold, stir a pot (cooking), counter lean (shopkeepers), sweep, hammer, saw, knit (seated), sketch or paint
at an easel, the dialog gesture layers (§4.5), festival claps and cheers, the barn-dance partner step, the regatta paddle, sled
seated, ice-fishing jig, hold lantern down to the water, and an elder walk with a cane.

### 7.7 Animals (see §6) — summary of model work

Exists: hen ×5 looks, duck, goose, rabbit, cow, bull, ox, pig, sheep, ram, goat, donkey, pony, horse, llama, village dog,
village cat, deer, doe, fox, badger, all wild birds and small animals. **New:** chick, duckling, bee (Fauna Kit
procedural); calf, lamb, piglet, kid, foal (bone-scale first, fal if poor); 2 cow looks and a shorn sheep (fal, ≈ US$1.54);
the procedural pet kit (dogs and cats). **New animal pose clips:** lie, sleep, eat, drink, be milked, lean-in, shake,
sit-lay (hen), startle, goat hop-up; pet clips (§6.2).

**Optional fal spend** (owner approves): 2 cow looks US$1.00 + shorn sheep US$0.54 + up to 5 young animals US$2.50 ≈
**US$4.04** (≈ US$5.25 with the 30 % margin). The ledger had ≈ US$26 left on 2026-11-30.

### 7.8 Farm buildings and town pieces (House Kit; another helper is adding farming-village and farmstead presets)

The owner's rule: town and building pieces are made in `housekit/` as reusable, documented pieces. The list below is what
Larkfield needs. The farmstead and village presets in progress will cover many of them; whatever they don't cover is
added there, never in the game.

| Group | Pieces | Status (from the House Kit README) |
|---|---|---|
| Farmstead | Farmhouse (2 storeys, porch, 3 upgrade looks), barn (+ hayloft, big doors), coop, stable, byre (exists), pigsty, sheepfold, henyard (exist as workyards), silo, greenhouse, tool shed, root cellar door, windmill water pump, well (exists), log store, chopping block, sawhorse, washing line, beehives, cold frames, compost bins, rabbit hutch, dog house, pet bed, scarecrow, shipping bin, mailbox, farm gate + name sign, troughs (exist) | Workyards and troughs exist; most else New, or in the farmstead preset |
| Fences | Post-and-rail, picket, stone wall (exists), hedge (exists), wire, gates of each | Some exist |
| Farm equipment (placeable, the farming brainstorm's) | Sprinklers (3 tiers), rain barrel, hay feeder, incubator, cheese press (after the creamery, if kept), cider press (Coldwell's) | New |
| Town | Post office, general store, feed & seed + pens, diner, bakery, inn, clinic, school, library + cottage, garage (a workshop with a lift, no pumps), building yard, nursery + greenhouse, radio shack + lattice mast, tailor + dye shed, tackle shop + boat shed + pier, sawmill + water wheel, market hall (open sides, gallery), print office, ranger hut + fire tower, council hall, chapel hall with bell, bandstand, flower-clock bed, phone box, bus stop, notice board, benches, lamps (exist), market stalls (exist) | Many trades exist; the modern-era shop fronts are new (signs with original names, era window displays) |
| Projects (before and after looks) | Broken bridge → covered bridge (Net Kit has a covered bridge kind), boarded halt → halt + platform + water tower, shut creamery → creamery, boarded dance hall → dance hall, leaky market roof → new roof, beached ferry + jetty, bare flower clock → planted clock, failing mast → new mast | Each needs a "before" and an "after" look |
| Festival dressing | Bunting, stage, bale seating, lantern strings, pie table, weigh-in scale, tractor-pull sled, ice huts, cocoa stand, choir risers, gift-swap tree | New House Kit decoration pieces |

### 7.9 Budget notes (phones)

The iPhone 16 Pro ran 24 Tabard characters at 60 fps and crashed at 48 (memory), before the canvas fix. Larkfield needs:
- at most **~16 full Tabard bodies drawn near the camera**;
- people beyond ~45 m drawn as cheaper copies (the same model at 512² or 256² with no props; the pixel filter hides the
  difference);
- shared textures for anyone dressed alike (uniform repeats, crowd templates);
- the portrait person at 512² on phones.

Props add one draw each, so props are limited to two per townsperson in the world view (the job prop plus a hat or
glasses). The portrait shows everything.

---

## 8. Dye

**How Tabard colours work today:**
- Outfits are **Codex paintings**, copied box by box onto one canvas per body.
- Skin tone is changed by `tintSkin`: it recolours only pixels that still equal the skin painting, scaled by
  wanted/painted per channel, with guards for warm hues and near-black.
- Hair is any colour (a material colour over a light-and-shade strand picture).
- Clothing has **no colour control at all**.

### Options

| # | Approach | For | Against |
|---|---|---|---|
| A | **No dye**; colours come from separate paintings only | Always looks as painted | Each colour costs a whole painting; the owner asked |
| B | Whole-texture hue shift of the outfit's boxes | Trivial | Shifts leather, buttons, skin edges, stitching and metal too: muddy, "cheap palette swap" |
| C | **Dye masks: each outfit painting gets a mask picture (same layout) marking its main cloth (R) and second cloth (G); dye recolours only those pixels, keeping the painted light and shade** | Looks painted; leather, metal and trims stay; works for props too | A mask per painting; colours must be chosen to survive the pixel palette |
| D | Paint a white or grey "dyeable" version of each outfit and multiply by colour | Clean tinting | A second Codex job per outfit, aligned within 3 % or it smears; white cloth loses painted colour variation |

**Pick: C, with a fixed palette and cloth-only rules.** It answers "will it look good": yes, if dye touches only cloth and
keeps the painting's shading.

- **Masks without a second painting:** `tools/dye-mask.py <body> <outfit>` clusters the painting's colours (k-means in
  OKLab inside each slot box), and a small table in `data/outfits.json` says which clusters are `main` and `second` cloth
  (for example "plaid red + plaid dark" → main, "buttons, leather" → none). It writes `models/<body>/<outfit>_dye.webp`
  (R = main, G = second, 0-255 = strength, feathered 1 px). The masks are reviewed in a contact sheet (dyed red, blue,
  green, yellow side by side). The mask comes from the same pixels as the painting, so it cannot be misaligned (unlike D).
- **Recolour rule (in `js/tabard.js`, next to `tintSkin`):** per masked pixel in OKLab, keep the painted lightness
  *variation* (pixel L minus the cluster's mean L), set the mean to the dye's L, and replace hue and chroma with the dye's,
  scaling chroma by the painted pixel's relative chroma. Blend by mask strength. Dark dyes keep their highlights and pale
  dyes keep their creases. The result is cached under (outfit, skin, dye) so townsfolk who match still share a texture.
- **Fixed palette, not a colour wheel:** 16 dyes chosen from the pixel-art palette in use (Biome Styles "Vale 32"). The
  pixel filter snaps every colour to its palette, so an off-palette dye would land on a neighbour colour and look wrong.
  Dyes are named plainly: Beet Red, Rose, Rust, Pumpkin, Sun Yellow, Mustard, Moss, Leaf Green, Teal, Lake Blue, Ink Blue,
  Lavender, Plum, Oat, Slate, Charcoal.
- **Where dye works:** cloth (cotton, wool, canvas, knit, felt). **Not dyeable:** leather, rubber, metal, denim (it
  stays denim blue, except one "black denim" dye), patterns with printed designs (the band tee).
- **Props:** hats, scarves and aprons get the same mask (from their own 512 painting).
- **The second channel** (G) is visible mostly in portraits. In the world view a character is ~50-70 pixels tall
  through the filter, so the main colour does the work.
- **Tie-in:** dyes come from Roz (§2.6 #15). You bring the crop (beetroot → Beet Red, blueberry → Ink Blue, sunflower →
  Sun Yellow, cranberry → Rose, pumpkin → Pumpkin, nettles → Moss, walnut husks → Charcoal…) and she sells the dye.
  Applying it is a choice in the wardrobe at home, live on the 3D preview (rule 19), with an undo. Nothing is
  crafted by the player.
- **Test before committing to all outfits:** mask and dye 3 outfits (flannel, cardigan, rain coat) on both bodies,
  look at them through the pixel filter at in-game size and in portrait framing, and show the owner side by side. Go
  ahead only if it reads as painted.

---

## 9. Open questions / risks

1. **Calendar and items are assumed** (21-day seasons; the crop, fish, forage and dish lists). Birthdays, festival days and
   the gift lists must be redone if the systems brainstorm picks something else. They are data, so it's a quick pass.
2. **Line count (~10,000).** This is the biggest content cost. A plan: write levels 0-4 for everyone first (what season 1
   shows), then the higher bands per round. Tests guard coverage (≥ 3 lines per reachable greeting). Risk: the quality of
   so many lines. Mitigation: one voice sheet per person (5 sample lines and words they would or wouldn't say), plus a
   read-through pass.
3. **Children.** There are no young children. A child body (a third Tabard body on the same skeleton) would double paint
   work. Owner call: is a school of teens enough?
4. **Portrait approach.** The in-world close-up is new. It is untested on iPhone. The Thousandvale lesson (no DOM-rect →
   GL-viewport mapping, no read-backs) is designed around, but it needs a phone check in both orientations early on.
   In co-op the clock doesn't stop, so a dialog in co-op is "talk while the world moves". Is that OK?
5. **Gesture quality.** Hand-keyed pose clips risk stiffness. Each needs owner taste (WORKFLOW §5: "only the owner"
   judges feel). Plan a gestures review sheet early.
6. **Face expressions** require new face-layer features (brow offsets, mouth shapes). The painted head has a mouth in
   the skin painting: check that `head_clean.py`'s clean head plus a painted mouth layer look right before relying on
   lip flaps.
7. **Paint volume** (~140 outfit paint jobs + ~45 props). Codex sometimes returns nothing (retries exist). It needs a checklist
   (`agent/larkfield-checklist.md`) so a disconnect doesn't lose the place.
8. **Two-handed tool grips** need a new left-hand reach in Tabard. That is a real engine addition with qa-poke and qa-anim checks.
9. **Vehicles fail rule 77 today.** Roverlands models are flat vertex colour, so every vehicle needs the paint step
   before Larkfield can use it.
10. **Pets.** The owner asked for CC0 dog and cat models. This plan recommends a procedural pet kit for variety, with
    a CC0 side-by-side test. He should see the test before the pet kit is built out.
11. **Geese V overhead:** confirm it doesn't read as "bugs" before turning it on.
12. **Dye** is recommended only after the 3-outfit test passes the owner's eye.
13. **fal spend** for 2 cow looks, a shorn sheep and the young animals (≈ US$4-5): owner approval needed (Fauna Kit rule:
    no spend without asking).
14. **House Kit pieces:** a lot of the farm and town list depends on the farming-village and farmstead presets another helper
    is adding. Merge the lists to avoid making the same piece twice.
15. **Bird perches on roofs** need the House Kit roof perch list wired into `planFauna({ roofs })` (a Fauna Kit open item).
16. **Phone memory with 31 people:** the town draws at most ~16 full bodies; schedules must keep crowds spread out, or
    the far-copy rule (§7.9) carries it. Test with a market-day crowd on a phone early.
17. **Murmur sounds:** finding CC0 recordings of non-word vocal sounds that are warm and not silly (rule 88) for 8 voice
    types may be hard. Fallback: 4 voice types × fewer sounds, or silence with the optional page tick.
18. **Names** are original but not checked against every existing game in the playground. Run a quick grep across
    `prototypes/` for clashes before they are final (Oddhaven and Thousandvale have big casts).
