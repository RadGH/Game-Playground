# Tabard — hand-painted low-poly characters with swappable armour

> **Future soldiers and guns (2026-12-18, Crownmarch R9):** four armour sets for the late ages — Fieldgrey (trench-era
> field soldier: round steel helmet, blanket roll, webbing with pouches + canteen, puttees; a medic's satchel belt and
> armband tunic), Strikeline (modern trooper: helmet with goggles + headset, a chunky plate carrier, elbow + knee pads),
> Vanguard (power armour with a glowing visor and light strips) and Shadeweave (stealth suit, hood + mask with glowing lens
> eyes) — and six guns (service rifle, carbine, long scoped rifle, ray rifle, plasma mortar, sidearm) + an energy blade.
> New shapes: a fitted `vest` and a `bedroll`; pieces marked `livery` carry a side's colour in Fellhost-style armies without
> a cape. Section "Future soldiers and guns". R9b (2026-12-22): Strikeline's elbow pads, glove cuffs and knee pads fitted to the
> limbs, the medic's satchel on the hip, Vanguard off-white.

> **Road weapons (2026-12-16, Wyrmroad R5):** five new held props made the §2g way (code pieces → `tools/build-props.sh` → Codex
> paint → `tools/bake-props.sh`): `road_log` (a mossy log club, pole grip), `road_anchor` (an iron boat anchor, pole grip),
> `road_candelabra` (a three-candle brass candelabra), `road_chain` (a broken chain with a leather grip), `road_scale` (a
> great mossy stone scale, held as a shield on the forearm) — items of the same ids in `data/items.json` (round
> `wyrmroad-r5-2026-12-16`). With the existing `tool_fork` they are Wyrmroad's six road weapons: the same model lies on the
> ground, flies when thrown and is held. Mesh check (`tests/qa-mesh.mjs`): 0 flat / stacked / sliver / degenerate faces.

> **Back gear over capes + Stormvane colours (2026-12-11, S5 / S5b):** a quiver or a weapon on the back now sits OVER the
> cape instead of inside it, lying ON it. The cause was where the gear was seated: on a bare back, while a cape hangs several
> centimetres off it, so standing still the cape went straight through quivers, swords and a lowered hood. Now each piece is
> seated once per outfit on the cape as it hangs (measured in the idle pose, whatever the moment): slice by slice along its
> length, turned to follow the cape's slope (lead review: lifting it clear of the cape's highest point made it float a hand's
> width off). Long pieces stay above the thighs, flat pieces lie flat and a crossbow goes on the back. Combos with a cape
> through back gear standing or sitting **124 → 12** of 5,402 (a new gated check, `gearAtRest`); outside the attack clip
> 301 → 250; all clips 534 → 558 (running: the gear now lies closer to the cape it swings against). Not fixed: the whirl
> attack throws the cape through the gear (324 → 337) — a strap
> that holds the cape under the gear is in the code as a knob, off: it cut those but pressed the cape into the body and
> hair. Stormvane: its helm and pauldrons were a warm dark grey that read black against the blue-steel armour — they are
> now recoloured to the armour's steel (same item ids, saves keep working), and the old dark look is a new set,
> **Stormvane Thunderhead**, with the body pieces recoloured to the same deep warm charcoal (never black). The other 63
> sets checked as drawn: no other dark-helm mismatch (section "Back gear over capes (S5)"; WORKFLOW §2ak; shots
> `test-results/tabard-s5/`).

> **Civilian clothing tiers (2026-12-08, O20):** everyday clothes in five tiers, each richer than the last — Plain (homespun,
> patched), Common (dyed wool, a woven trim), Fine (embroidery, buttons, a silk sash), Rich (velvet, brocade, gold chain, a
> short cape) and Splendid (silk, gold embroidery, fur, jewels). Every outfit and piece now has a tier and a value (loot,
> vendor stock); townsfolk can be dressed by wealth (`dressFor({ wealth })`: a beggar Plain, a merchant Fine, a noble Rich or
> Splendid). 16 new outfits, 4 hats, 4 neck pieces, 4 belts, 3 capes; the cheap image model painted part of them (US$2.93),
> Codex the rest (O21, 2026-12-10): every civilian outfit is finished on both bodies, so each tier has 3-5 outfits a body.
> Oathwild's Weaver sells them (its README "The clothier"). Tab "Clothing tiers"; section "Civilian clothing tiers (O20)"; WORKFLOW §2aj.

> **Capes over shoulder guards (2026-12-08, O19):** capes, cloaks and mantles now lie OVER shoulder guards instead of
> cutting into them: the cloth is pushed out over each guard (never toward the body) and its rest shape is lifted over the
> guard's real shell as the arm moves; a mantle drapes over big guards. Combos with a cape through a guard 563 → 344 of
> 5,042, body through a cape 700 → 586. The combo check's depth measure was fixed first (it read a cape tucked 1 mm behind a
> guard's rim as 200 mm through it). Not fixed: capes against quivers / weapons on the back (484; every cloth rule tried
> made it look worse), a cloak's rigid hood roll against guards. Cost: +0.12 ms for the player's own character near the
> camera with a cape over guards, a 48-person crowd on a phone +0.7 ms mean (95th percentile better), Larkford / Deepmark
> noise. Section "Capes over shoulder guards (O19)"; WORKFLOW §2ai; sheets `shots/combos/o19_*`.

> **Pieces worn together (2026-12-07, O18):** a new check wears capes, long hair, hair extras, quivers and sheathed
> weapons, head items (open and closed), beards, the scarf and shoulder pieces together on both bodies in motion (5,042
> combos, `tests/qa-combos.mjs`, in qa.sh). Soft hems — hoods, coifs, mail curtains, turbans, bandanas — now lie over
> shoulder guards instead of being cut by them (68 → 44–51 combos each; brims and metal helms stay rigid: the guard hides
> their lower edge); the scarf lies over the guards (218 → 145); hair, beards and hair extras keep out of guards, quivers,
> the scarf and a cloak's cowl (hair × guards 115 → 76); a weapon sheathed on the back sits over a cape (guards 84 → 18).
> Only an outfit that can clash does any work (+0.08–0.17 ms a frame near the camera; crowds share one solve a frame). Capes against quivers and mantles
> against guards are not fixed yet (a cloth round).
> Section "Pieces worn together (O18)"; WORKFLOW §2ah; sheets `shots/combos/`.

> **Beard under an open visor, collars up the throat (2026-12-06, O17, owner report):** beards with volume have their own
> matte picture (the head hair's shine band lay across the cheeks as pale streaks) and a lighter top edge (it was a
> near-black ragged band); a mask taken off no longer trims the beard (it was cut against the hidden mask: 31–34
> triangles gone); the bascinet's lower side ends (painted with the face) are left off with the visor up; a high collar
> painted on the chest now carries on up the throat (the neck is in the always-skin head box: a skin rectangle showed
> under the chin). Section "Beard under an open visor (O17)"; WORKFLOW §2ag; shots `shots/beard-visor/`.

> **Face variety + lighter crowds (2026-12-06, O16):** up to three face marks at once (one per kind: freckles OR freckles
> over the nose), eight face paint / tattoo designs of our own in eight colours, lip colour, eye paint (liner, winged,
> shadow, both), age (fine lines; older = deeper lines + grey at the temples and flecks in the beard) — all painted into
> the face picture, no new draws; preset v5. Swinging hair and beards calm down and then hold still away from the camera
> (`hair.js SWING`), and the hat trim got cheaper: crowd of 48 (worst case) ~21 → ~17.4 ms a frame. Long hair beside the
> trail cap's ear flaps shows fewer gaps. Section "Face variety (O16)"; WORKFLOW §2af; sheets `shots/faces/`.

> **Beards with volume + hair extras (2026-12-06, O15):** beards stand out from the face and hang below the chin, built
> from the hair layer's own pieces in the hair's colour and shading, in the hair's one mesh (no extra draw); 8 new
> beards and moustaches (14 in all; stubble stays painted); long, forked and braided beards swing. A closed face cover
> hides the beard, any other head item trims what would poke through (`tests/qa-beard.mjs`, a qa.sh check). New look
> field `hairExtra { id, color }`: ribbon, beads, flower, headband, braid rings, any colour; preset v4. Section "Beards
> and hair extras"; WORKFLOW §2ae; sheets `shots/beards/`.

> **Hair under hats while moving (2026-12-06, O14c):** long hair under the kettle helm (and other dipping brims) no longer
> shows holes just under the brim while running — the swinging hair still inside the hat is brought out to the brim's
> edge instead of whole triangles being dropped (47 → 6 dropped a frame); the wolf cut's ends fall instead of flaring out
> under hats (worst 28° → 6° out from straight down). WORKFLOW §2ad, sheets `shots/hair-under-hats/o14_*`.

> **Hair under hats + far-away people (2026-12-05, O13 + P2):** under every hat, helm and cloth hood the hair now hangs
> out from under the brim at the back and sides (the Bob's curtain no longer crumples into a flap at the cheek; short
> styles show their nape hair): the hat's real lower edge is measured from its own triangles, hair below it is no longer
> pushed into the skin, curtains keep their roots tucked in the hat and their length (`js/hair.js`; WORKFLOW §2ac; sheets
> `shots/hair-under-hats/`). New option `lod` (`js/lod.js`): past 25 / 30 / 35 m a character is one mesh with one
> material and ~40 % of the triangles, with a short fade (section "Far-away people"; Oathwild passes its tier).

> **O12 leftovers (2026-12-05):** the woman's shaved styles no longer show a skin triangle at the back of the crown (the
> back of the skull now follows the head bone like the hair: `js/hair.js rigidSkull`). Hoods, mail coifs, great helms and
> many hats sat 1–5 cm inside the shoulders and upper back (the old check could not see it); every head item's lower part
> is now draped over the shoulders as they stand in the clips (`js/hat-nape.js drapeHem`, a baked depth field per body in
> `data/hat-nape.json`): 88 → 8 item × body over 1.5 mm, worst 49.7 → 4.5 mm. The Nightjar wrap got room at the woman's
> crown. Bangs, Bob and Wolf cut no longer drop their fringe across the face under a cap. The woman's boot toe box is one
> convex shape from above (toe-front notch 5.2 → 0 mm), and the dark lines painted between the toes are filled from the leather
> round them on 168 of her boot paintings (`tools/toe_paint.py`). Shots `shots/leftovers-1205/`. How: WORKFLOW §2ab.

> **Belts on the waistline + boot toes (2026-12-05, owner O11):** the woman's farm, town and trade trousers are painted
> up to her natural waist, so belts built for the hips rode under the jeans' top. Each outfit now carries the belt up
> onto its painted waistline, narrowed to stay snug there (`data/waist-seat.json`, measured by `tests/qa-waist.mjs`, a
> new qa.sh check: every belted set, both bodies, the trousers' top within 2 cm of the belt). Boots and shoes no longer
> show the body's five toes: the toes are smoothed into one toe box while a shoe is worn (`js/boot-toes.js`; sandals,
> foot-wraps and bare feet keep them). Shots `shots/belt-waist/`, `shots/boot-toes/`. How: WORKFLOW §2aa.
>
> **Endgame armour sets (2026-12-05, owner O7):** four complete sets for Oathwild levels 9-10, one per material, flashier
> than the mid-game ones — **Glasswing** (cloth: ivory, violet, gold, glowing aqua; gold circlet with glass butterfly
> wings), **Drakehide** (leather: black-green drake scale, crimson, gold; horned cap with a burning drake-eye stone),
> **Gryphonmark** (mail: bright steel, sapphire, white gold; winged helm with a sky-blue stone), **Goldmane** (plate:
> crimson enamel, polished gold, ivory; winged great helm with a lion's-mane crest and an amber brow stone, the biggest
> shoulder guards of any set). Same base shapes + ADDED parts (new: `gem`, wings on caps and circlets) and their own
> Codex paintings; their stones GLOW (props.json `glow`, a cheap emissive mask from the painting). Look: tab **Armour
> sets**, `shots/armour-sets-5/`. How: WORKFLOW §2y.
>
> **Mid-game armour sets (2026-12-04, owner O5):** four new complete sets for Oathwild levels 7+, one per material —
> **Lanternwick** (cloth: teal, amber, cream; lanterns + moths; scholar's cap with a moth feather), **Duskhound** (leather:
> oxblood, charcoal, bone; hound pelt cap with ears, claw-spiked fur pads), **Hawkridge** (mail: bright steel, wine red,
> brass; spangen helm with a mail curtain and a hawk feather), **Ironoak** (plate: blackened steel, bronze, forest green;
> great helm crowned with oak leaves). Every piece is an existing base shape with ADDED parts (new: pauldron `studs`,
> `ears`, hood `band`) and its own Codex painting. Also two shoulder fixes: mantle tabs now hang from the rim (they
> floated below it) and plate neck guards / crests sit on the pad (they stood up like loose flaps). Look: tab **Armour
> sets**, `shots/armour-sets-4/` (step 0 before / after in `step0/`). How: WORKFLOW §2v.
>
> **Clean meshes + artist-friendly UVs for every prop (G21 rollout, 2026-12-04):** every prop is now built a second
> time as a clean mesh (no faces lying on each other, no needle triangles, no broken edges) with a texture layout an
> artist can paint (a few big pieces cut where an artist would cut), and the existing painting is moved onto it — no
> repaints. **It is part of every prop's build from now on:** `tools/bake-props.sh` runs it, `tools/qa.sh` fails a prop
> with a mesh fault, `tests/relayout.test.js` fails a prop that skipped it. How to add a prop: WORKFLOW "Every new prop";
> numbers per phase in "Mesh and UV cleanup — every prop".
>
> **Town & trades wardrobe (2026-12-04, owner O6):** tab **Town & trades** (`?tab=trades`): **23 profession outfits** on both
> bodies (smith, baker, cook, innkeeper, merchant, noble doublet + gown, priest, monk, scholar, herbalist, bard, sailor, fisher,
> miner, hunter, woodcutter, stablehand, tailor, shepherd, town guard, courier, vagabond — 14 new Codex paintings, 9 recoloured
> from existing ones), each with headwear and most with a hand tool (13 new: hammer, rolling pin, ladle, quill, lute, pickaxe,
> landing net, crook, pitchfork, shears, sealed letter, walking stick, herb basket), **14 town outfits** (8 new, 6 recoloured),
> 16 new hats + 8 recoloured hats / hoods / cloaks, 1–3 colours per outfit. `js/trades.js dressFor()` dresses Schedule Kit
> townsfolk by job (Splat Town, Oathwild). No child outfits (adult bodies only). Section "Town & trades wardrobe", WORKFLOW §2w,
> shots `shots/trades/`.
>
> **Farm & town wardrobe (2026-12-04, checklist item 10, for Larkfield — Larkfield itself unchanged):** tab **Farm & town**
> (`?tab=farm`): 20 everyday outfits on both bodies (work shirts, jerkin, overalls, flannel, sweater, cardigan, dresses,
> apron, denim, field jacket, gilet, smock, waistcoat, braces, ranch shirt, summer clothes, coveralls) + weather wear (rain
> slicker + wellies, winter coat + mittens, knitted scarf), 5 farm hats, 3 glasses (own slot), 3 belts + a seed bag; six
> farm tools (hoe, watering can, wood axe, splitting maul, scythe, fishing rod) in basic / copper / iron / gold; 16 farm &
> home clips (hoe, water, chop, split, mow, cast / wait / reel, carry a crate or a sack, eat, read, standing or sitting);
> items may paint other body areas than their slot (`boxes`); poles and staffs now stand up while walking. **Dye test**:
> dye with masks at load wins (numbers in "Farm & town wardrobe"). Shots `shots/farm-wardrobe/`; WORKFLOW §2u.
>
> **Polish round P1 (2026-12-03 night):** **off-hand weapons** — every one-handed sword, dagger, axe or mace is also an
> off-hand item `off:<id>`, the same model held in the LEFT fist (the right-hand grip mirrored between the hands, so the
> handle runs through the fist: qa-grip ≤ 0.5 cm), and the dual-wield clips aim that blade; Oathwild's off-hand weapon and
> Wyrmroad's Duelist knife show the real item, not a mirrored copy of the main weapon. **A new walk** (`js/anims-walk.js`):
> heel strike, roll, push off the toes, hips rising over each leg and turning, chest turning against them, arms swinging out
> from the body — feet slide 0.25–0.57 cm a step (library walk 2.05–4.71 cm); games play it at ground speed /
> `x.walkSpeed`, and jog (the new run) above ~2.5 m/s. **Face expressions** (`js/face.js` EXPRESSIONS): smile, angry,
> surprised, sad, eyes closed and a talking mouth, on both bodies with every beard; Avatar tab **Face** card, portrait
> option `expression` / `mouthOpen`; cheering, waving, clapping, dancing and bowing smile, laughing talks, sleeping and
> praying close the eyes. **Look-alike sets told apart**: Hooded pilgrim in undyed grey-brown wool with muted green (was blue
> and gold like the Wanderer), Ironjaw knight in dark gunmetal with brass (was bright steel like the Tower banneret).
> Shots: `shots/expressions/`, `shots/lookalike/`, `shots/walk-p1b/`, `shots/anim-round/sheet_dual-wield_*.png`. Section
> "Polish round P1", WORKFLOW §2t.
>
> **Complete sets (2026-12-03, owner G17):** the 13 older presets (Wanderer, Mossgrove, Trailwarden, Trailwarden scout,
> Northwatch raider, Ironlink, Footman, Tower banneret, Ironjaw knight, Bulwark, Ramhorn warlord, Gullwing herald, Stag
> herald) were a helmet (and sometimes shoulder guards) over a shared base outfit; each is now a **complete set of its
> own** — headpiece, shoulder guards, chest, belt, bracers, cuffed gloves and boots, chest crest — in its own colours and
> motif, keeping the helmet, shoulder guards, tabard, cape and weapons it had. Starweaver and Hooded pilgrim got shoulder
> mantles. The old base pieces stay for Oathwild's low-level look. A unit test checks every set is complete with pieces of
> its own. Look: tab **Armour sets** ("Before and after" = the preset as it was), `shots/armour-sets-3/`. Section
> "Complete sets — the old presets", WORKFLOW §2r.
>
> **Round G props (2026-12-03, owner feedback G3 / G4 / G5 / G6 / G7 / G10 / G11 / G13):** helmets no longer show their
> **eye slits twice** (the bake now takes each spot from the painting that faces it most squarely, the front painting first
> on head pieces — all 28 head pieces re-baked from their own paintings, none repainted); **weapons sit in a closed fist**
> (a hand holding something closes round it, and every grip was moved to the fist's middle: 186 held items within 1.2 cm,
> new qa.sh step); **belts hug the waist** (fitted across and front-to-back per body, room kept only over the front of the
> thighs); the **hooded cloaks' lowered hood** has a rounded, folded top that follows the back (no flat board behind the
> shoulders); **Massive weapons** — the big-headed two-handers, kept as they are (flags `massive`, `noDualWield`,
> `minBodySize: 'large'`), each with a regular two-handed copy with a sensible head (`<id>_2h`, same painting); the
> **crossbows** rebuilt as slim traditional crossbows (tiller, thin curved prod, string to a nut, trigger lever, bolt,
> stirrup on the arbalest) and repainted; **Starweaver** and **Hooded pilgrim** wear new-style robes, belts, bracers and
> cuffed gloves and boots (hat and hood kept); a **crimson face mask** for Nightjar. Shots `shots/round-g-props/`;
> WORKFLOW §2q.
>
> **Round G (2026-12-03, owner feedback G8 / G14 / G12):** the man's **mouth sits on his lips** (it was painted 1.2 cm
> high, so from the side it read as a moustache) and every **beard starts right under the nose** (goatee rebuilt);
> **10 new fantasy hair styles** (35 in all) listed as Masculine / Feminine / Neutral; a new **Avatar** tab and
> `js/portrait.js`: the character in a portrait frame (dialog, party frame, nameplate) for games. README "Round G".
> **Status:** 2026-12-03 (checklist item 2 + F6 + F11) — **16 armour sets** (12 new: Moonquill, Sunmantle, Thornbloom,
> Redfern, Saltwind, Copperwick, Ironhorn, Seawarden, Duneguard, Crownwall, Blackthorn, Stormvane — table in "Armour
> sets"), **faction armour** (Highmoor / Stonereach / Redfern / Moonquill recoloured for all six factions: Factions tab),
> **pauldron lames** rebuilt to hang from the pad onto the arm (shots/pauldron-lames/), Halo Staff crystals white,
> Nightjar head in red / black / mask only (shots/nightjar-heads/). WORKFLOW §2l.
> Also 2026-12-03 (owner F14) — **capes hang flat and torn hems are see-through again**: an idle cape now drapes on
> the back and legs (only the collar keeps its modelled line; mean gap 19 → 8 cm on the man), the wind is gentle (Breeze sways
> the hem, Windy / Gale lift it; the dressing room opens on Calm), and the Tattered Wayfarer / Crimson Herald paintings carry
> their alpha (the bake had dropped it: black hem since round 3). Shots `shots/cape-hang/before|after/`; WORKFLOW §2d, §2i.
>
> Earlier 2026-12-03 (owner F4) — **capes move like cloth**: a much looser pull toward the modelled shape, air that
> makes a cape trail and lift when running and swing out on turns, a light wind (Biome Kit weather can drive it:
> `setClothWind` / `followWind` in js/cloth.js), cloth that gathers against the legs, and a finer grid for the player's
> own character (12×16 instead of 7×9; crowds keep the coarse one). Robes unchanged. Look: dressing room → Motion card →
> **Cape cloth** (New / New, crowd grid / Old; Standing / Run a circle / Run, stop, turn; wind), strips
> `shots/cape-cloth/strip_*.png` (old above new). Cost: 0.1 ms a cape on the crowd grid (48 capes 4.8 ms vs 4.5 before),
> 0.5–0.7 ms for the player's fine one. WORKFLOW §2d "Cape cloth v2".
> Earlier 2026-12-03 (owner feedback F2 / F3 / F5 + lantern hang) — **shoulder guards sit on the shoulder** (each pad rolled
> down on the outside, props.json place.seat; tests/qa-pauldron-gap.mjs in qa.sh; shots/pauldron-tilt/); **banner shapes** (kite, heater,
> square, round, pennant, swallowtail, hanging banner on capes / tabards / crests, shields keep their outline; editor Shape card;
> shots/banner-shapes/); **lanterns and tomes held out from the thigh** (place.seat on held items; shots/lantern-hang/); **Halo Staff**
> gets the Chibi gold studs + white crystals back and the Cresset Lantern its iron band (repainted; shots/halo-staff/). Oathwild wears
> the four pilot sets from level 5 (its README).
> Also 2026-12-03 — **weapon idles (checklist F10)**: standing with a bow, a crossbow, a two-hander, a staff or a spear
> plays that weapon's own idle (bow angled across the body, draw hand by the string; crossbow in both hands at the waist;
> great weapon low across the body; staff / spear planted) — by itself, for `idle` and `ready`, once `addAnims` is on
> (README "Weapon idles", WORKFLOW §2m). The bow no longer runs through the helm and shoulder guards (old idle 6–30 % of
> the bow inside the armour, new 0–2 %). Look: `shots/weapon-idles/` (old vs new, both bodies, chunky armour).
> Also 2026-12-03 — **animation round (checklist F1)**: 96 extra clips (Chibi 2.6's attacks per weapon kind,
> emotes, sitting, riding, swimming, work, fishing), a new whole-body run and the side-on bow with a long hold and a
> smooth ease back (README "Extra clips", WORKFLOW §2k). Look: dressing room Motion card, `anim-test/compare/live.html`
> (old vs new run / bow), `shots/anim-round/`. Games opt in with `addAnims(t)`; Oathwild and Wyrmroad use them (2026-12-03: attacks by weapon kind from `data/anims/strokes.json`, the new run, riding, emotes — their READMEs).
> Earlier 2026-12-03 (late night) — **refining (checklist item 9) + weapon nits**: Oathwild and Wyrmroad save the
> look preset with each hero and offer the saved traveller in their creators (WORKFLOW §2e "The games save it");
> Oathwild riders sit on the saddle (Fauna Kit attachRider); **shared textures** for characters dressed alike (README
> "Memory on phones": 48-crowd numbers; the iPhone run is for the owner); the Studded Targe's studs and the Ridged
> Pavise's spine hide under a banner (tools/banner_hide.py, WORKFLOW §2i); lanterns and tomes 10–20 % bigger in the hand
> (props.json place.scale). Look: `shots/banners/items_*_4.png`, `shots/crowd/`, `shots/weapons-round/scale/`.
> Earlier 2026-12-03 (night) — **weapons round** (checklist items 4 + 7, WORKFLOW §2j): **53 new weapons and held
> items**, at least 3 new of every type — swords, axes, maces, daggers, spears, staffs (4), wands (4), bows, crossbows,
> two-handed swords / axes / hammers, shields (banner-ready), orbs, tomes, quivers (worn on the back) and lanterns —
> 41 of them the best Chibi 2.6 weapons recreated as Tabard props (modelled in code, Codex-painted, chunky), 12 new
> designs. All in the dressing room's Main hand / Off hand lists. Review: `shots/chibi-weapons/chibi_before_after_*.png`
> (Chibi original | Tabard), `shots/weapons-round/in_hand_*.png` (both bodies, idle + attack, from the front).
> Earlier 2026-12-03 (late) — **banner nits fixed**: no ghost of the old emblem round a banner on the Tattered
> Wayfarer and Crimson Herald capes (an emblem-free copy of their painting shows while a banner is on —
> `tools/plain_emblem.py`), and the dark band across the top of the long shields is gone (it was the big Highmoor
> shoulder guard coming through the shield: shields now sit a little further out and lower on the forearm). Re-shot:
> `shots/banners/items_*.png`. WORKFLOW §2i "Banner nits".
> Earlier 2026-12-03 (evening) — **banners** (checklist item 6; section "Banners" below, WORKFLOW §2i). A banner is a small
> versioned JSON (field colours + 14 divisions, up to 4 layered charges from 33 original pictures and 9 bands, colour /
> place / size / turn / mirror, a border) with a short URL-safe code. It is painted ONLY over each item's branded area —
> every shield's face inside its rim (the 7 shields incl. the rebuilt fal ones), every cape's crest field, the tabard
> panels and flaps, a crest on the Highmoor breastplate and the Bulwark cuirass — taking the item's own light and texture,
> never a reskin; with no banner every item looks as painted. Tab **Banner** = the editor (live on the character + a flat
> preview; field, colours (heraldic palette + any colour), charges, layers, border, where it shows, undo / redo,
> randomise, "Make one for me": same words → same banner), saved in the look (preset v2). Tab **Factions** = six original
> factions' soldiers in the same armour set (5 sets). Games: `js/heraldry.js`. Shots: `shots/banners/`.
> Earlier 2026-12-03 (later) — **chunky weapons + capes.** All 37 rebuilt weapons are chunkier (wider, thicker
> blades, bigger guards and pommels, bigger axe / mace / staff heads, fatter grips; the four thin ones at their recorded
> sizes), repainted by Codex and switched (`WORKFLOW.md` §2g "Chunky pass"; review `shots/fal-rebuild/held_before_after_*.png`,
> in-hand from the FRONT now: `held_in_hand_*.png`). **11 new capes** (checklist item 5, WORKFLOW §2h): three new shapes —
> a fur-trimmed shoulder mantle, a split-tail riding cape whose two tails swing apart, a hooded cloak with the hood down
> (cowl + hood on the back, fine under every helmet) — and 8 reskins: Frostpine / Marigold Court / Bramblewood mantles,
> Kestrel Riding / Tidewatch / Duskmoor split capes, Greywatch / Sandstride / Hollowlight cloaks, Harrowfield + Stormcrest
> capes. No tattered ones. Every cape is banner-ready (a marked crest field, `brand` in props.json, its texture box in
> `models/props/brands.json`). Capes now slide over worn shoulder guards (pauldrons are cloth colliders) and tuck under
> them. All in the dressing room's Back list. Review: `shots/capes/capes_1-3.png` (both bodies, the four pilot sets, idle
> back / front, run, attack; clay versions in `shots/capes/clay/`).
> Earlier 2026-12-03 — **pilot polish + fal held-item rebuild.** Boot and glove cuffs are now one piece with the boot
> / glove: a shaft that hugs the leg or wrist and ends flush on the painted boot / glove, the fold, then a cuff that
> widens all the way to a rolled top (no more loose rings round the shin); Highmoor and Stonereach cuffs colour-matched to
> their boots and gloves; Bellflower skirt flecks, Highmoor's doubled back ridge and Nightjar's tall bandana fixed
> (`WORKFLOW.md` §2f "Cuff polish"; `shots/armour-pilot/cuffs_before.png` / `cuffs_after.png`). **All 43 fal.ai held
> items rebuilt as Tabard props** (3 shields, orb, tome, 2 bows, 36 weapons; modelled in code, Codex-painted like the
> shields; same `fal:<id>` ids, so Oathwild / Wyrmroad / fal monsters pick them up; old fal files kept as `falFile`):
> `WORKFLOW.md` §2g, review `shots/fal-rebuild/held_before_after_*.png` + `held_in_hand_*.png`, per item in
> `agent/tabard-content-checklist.md` item 3 (four came out slim — bow, bone club, warhammer, totem — thicker builds wait
> for a repaint).
> Earlier 2026-12-02 (armour pilot, waiting for the owner's look before the other 12 sets): **four new armour
> sets, levelling-gear style** — Bellflower (cloth: plum, cream and gold; a tiara), Nightjar (leather: charcoal and
> oxblood; a bandana and bandit mask), Stonereach (mail: steel, forest green and bronze; a mail coif under a nasal
> helm), Highmoor (plate: blued steel, ivory and brass; a sallet). Each: headpiece, shoulder guards, chest, **belt**
> and **bracers** (two NEW slots — 3D bands on the hips and forearms), gloves with big flared 3D cuffs, legs, boots
> with big 3D fold-down cuffs (hidden under a robe). Both bodies, painted by Codex like the older gear; bands measured
> on both bodies and checked through idle / walk / run / attack (qa-poke). Review: tab **Armour sets**
> (`?tab=sets`: both bodies, front / side / back / turntable, "Before and after" beside the old set of the same type);
> the four sets are also in the dressing room's Outfit list. How it is built: `WORKFLOW.md` §2f. Also: thin bands
> (tiara, Moonsilver Circlet) now keep the hair as it is (no more bald patches), and under any hat the short style's
> front locks no longer hang over the eyes. Shots: `shots/armour-pilot/`.
> Earlier 2026-12-01 (helper G): **saved looks** — one appearance preset (`js/preset.js`, WORKFLOW §2e) for body,
> face, hair, colours and any gear slot, with each game's own item mapping; the dressing room keeps your look between
> visits ("Saved look" card, `?look=<JSON>`), Oathwild and Wyrmroad have adapters (not wired into their saves yet),
> old looks load, missing gear shows a plain stand-in. **Kettle helm hair fixed in hair.js** (was 19 style × body
> pairs through the back brim; now none for any head item): tails, buns and curtains start below a brim that rests on
> the nape, or stay tucked inside when there is no room (the woman's kettle helm hides long hair and tails).
> **Shorter neck on the woman** (2026-12-02, owner: "shrink the Tabard Woman's neck slightly, it is too tall"): the
> head sits 3.5 cm lower (`shapes.json female.fit.shift Head [0, 0, -0.035]`; the neck squeezes, head, shoulders and
> body unchanged; about a third less visible neck). `tb_face.py` now applies a head shift to the eyes too. Before /
> after: `shots/neck/before-after.png` (`tests/qa-neck-shots.mjs`: 3/4 + side of 7 looks with hats, hood, coif).
> Round 5 (2026-12-01, rebuilt on the Windows PC from the owner's cloud session): robe back follows the knee
> harder (running poke-through down), pale background streaks keyed out of the bakes, the woman's shoulders 1.6 cm
> wider each side, trouser seams cleaned off the Wanderer's Robe — see "Round 5" below. Earlier: round 3 (2026-11-23) gear variety: 16 new painted props from a variant table (winged / horned greathelms,
> visored helm, nasal + kettle helms, leather cap, hood, mail coif, circlet, wizard hat; round / kite / tower shields;
> spiked + leather pauldrons; a crimson cape), two new outfit paintings (Ironlink mail, Mossgrove robe), 10 more
> outfit sets, and **every fal.ai weapon wearable** (`equip('mainhand', 'fal:axe')`). Wyrmroad's high-detail mode maps
> its items onto these. Earlier: round 2 (2026-11-22) self-QA pass: checks built (mesh health, proportions vs the owner's reference,
> poke-through while animating, 9-angle turntables — `tools/qa.sh`) and their findings fixed: hands shrunk, robe follows
> the legs, slimmer boot cuffs, helm nose/plume, sword grip, head level, cape hangs. Owner direction: Tabard for main
> characters, fal.ai for monsters. **How to make the next model: `WORKFLOW.md`.**
> **Play:** LAN `http://<LAN IP>:8400/avatar-3d/tabard/` (stable) · dev 8401 · tabs: Dressing room / Armour sets / Farm & town (`?tab=farm`) / Banner (`?tab=banner`) / Factions (`?tab=factions&fset=highmoor`) / Comparison / Crowd test
> **Next:** owner look at the farm wardrobe (`?tab=farm`, `shots/farm-wardrobe/`); the dye inside the paint step + the look preset for Larkfield C14. Then: owner look at the new weapons (`shots/chibi-weapons/`, `shots/weapons-round/`, dressing room Main hand / Off hand); then the banners (`shots/banners/`, tabs Banner + Factions); ASK the owner about a paid AI-picture banner
> option (hook `BANNER_AI` in js/banner.js, off); wire banners into Oathwild (steps in "Banners → Oathwild"). Before that: owner look at the chunky weapons and the new capes (`shots/fal-rebuild/`, `shots/capes/`), the polished pilot (tab Armour sets) and the rebuilt held items (`shots/fal-rebuild/`; any items
> not rebuilt yet are listed in the checklist), then the other 12 sets (3 more per type, checklist
> `agent/tabard-content-checklist.md`); earlier: owner look at the new gear (Dressing room sets: mail, Mossgrove, Starweaver, scout, warlord, herald,
> knight, footman, pilgrim, raider, Tower banneret, Stag herald); Wyrmroad high-detail mode wires items to these; then: feedback button on the page (owner to pick: unlisted on games.radgh.com, or home only); known limits in
> `WORKFLOW.md`; then a fal.ai version is being tried in parallel (`avatar-3d/fal/`); then more outfits,
> the goblin and other races, and a Chibi 2.6 drop-in adapter for the games — only if the owner picks this path.
> **Parked:** a body Claude builds from scratch (not asked for; offered as an option); merging swap-in pieces into one
> draw call; compressing the animation file.

The owner's brief (2026-11-22): "I especially emphatically do require models be able to equip armor and weapons. I
would prefer [classic MMO] style, extremely low poly with rich textures and transparency and projected textures."
Then: "Let's regrettably try quaternius again. I just don't like those models or animations, they are too muscular.
Give it a shot and see what you can do for free. Create it as a new model page with comparisons."

Everything here is free: Quaternius CC0 base bodies, the CC0 Universal Animation Library, headless Blender on the VM,
and Codex pictures (the owner's ChatGPT plan). No paid 3D service.

## How it works — three layers, like the classic MMOs

1. **Painted-on armour.** Each body has ONE 1024² texture split into fixed boxes (`data/regions.json`): upper torso,
   lower torso, head, upper/lower arm, hand, upper/lower leg and foot per side. Each box is the body part unrolled like
   a tube with one cut on the back or underside, and the part borders are clean rings at the joints (the mesh is
   sliced there), so a plate chest next to cloth trousers meets in a straight line. An armour slot owns boxes:
   chest = torso upper + upper arms, legs = torso lower + upper legs, hands = forearms + hands, feet = shins + feet.
   `js/tabard.js` paints the texture on a canvas: the bare skin, then each worn item's boxes copied from its outfit
   painting. Swapping gloves re-copies four boxes; the mesh never changes.
2. **Swap-in pieces** (classic MMOs call them geosets) inside the body file: a robe skirt, fold-down boot cuffs, flared
   gauntlet cuffs. Items turn them on (`geosets`) or force them off (`hides`: a robe hides boot cuffs). They have
   their own boxes in the same texture and borrow their paint from the nearest painted body point (cuffs from a
   little further down the limb, where the painted boot top or glove is; the robe hem from higher up the shin).
3. **Props on bones** (built from a variant table — `WORKFLOW.md` §2b): greathelm (plain / winged / horned), visored
   bascinet, nasal helm, kettle helm, leather cap, hood, mail coif, circlet, wizard hat, pauldrons (plate / spiked /
   leather), capes, round / kite / tower / heater shields, tabards (slot `tabard`: a front flap only — the footman's
   "bottom tabard" over pure mail legs —, front + back flaps, or a full classic MMO-style tabard: chest + back panels on the
   chest bone plus the belt flaps; Tower (blue, white tower) and Stag (crimson, golden stag) designs; the flaps swing
   out of the legs' way), plus every fal.ai weapon (`fal:<id>`, §2c; staffs / spears / two-handers held at a right
   angle to the forearm with the elbow bent to carry them, oversized heads shrunk above the fist). The first ones:
   greathelm, pauldrons (one model, mirrored), a cape with a torn see-through hem, a braided
   ponytail of crossed cards (round 1; replaced in round 4 by the hair layer, 4. below), arming sword, oak spellstaff,
   heater shield. Weapons lean back up the arm by `place.tilt` so they stand up when the arm hangs. `models/props/sockets.json` holds each prop's place in its bone's own frame, per
   body, computed in Blender from the rest pose (bone frames are identical in Blender and three.js; the prop file is
   turned +90° about X inside its holder to undo the file's Y-up conversion).

4. **Hair layer** (`js/hair.js`, round 4): its own mesh on the Head bone, separate from the face layer so each can be
   tuned alone. All 25 Chibi 2.6 hair ids (`data/hair.json`, one line of knobs per piece), any colour. Built for THIS
   body's head: rays from inside the skull measure the scalp, so every strand hugs the man's and the woman's head.
   Pieces: a scalp shell that rolls down onto the scalp at a hairline strip of single short hairs (it covers the bald
   scalp itself; O10 2026-12-05), painted strand cards, spikes, buns, round see-through curl puffs, and SWINGING tails (ponytails, braids, locs, twin tails) and curtains (long hair) — small
   point-and-stick simulations that collide with the head, neck, shoulders and back. One shared 1024² strand picture
   painted in code (`js/hair-paint.js`, see-through tips, light/shade only — the material turns it into any colour).
   Cost: 0–1,420 triangles and one draw call per hairdo. Under headwear each head item's `hair` rule applies
   (`hide` | `under` | `keep`): `under` tucks the hair 4 mm inside the hat's real inner surface, drops buns and
   spikes, moves tails and curtains to start below the rim. Any hair triangle that would still cross the hat is left out (P2c, 2026-12-04:
   the brimmed hats — straw, sun, wide-brim, Redfern, Seawarden — tuck hair this way instead of hiding it). The old Hair-slot `ponytail` item now picks the ponytail
   style (`hairStyle`). `createTabard` shows the look's hair (`js/face.js defaultLook` until a look is given).
5. **Cloth** (`js/cloth.js`): any prop with `place.cloth` in props.json (every cape — split tails, rigid collars and hoods, worn pauldrons as colliders: WORKFLOW §2h; the tabard flaps use
   `place.hang` with leg clearing — see WORKFLOW §2d) hangs as cloth —
   a coarse grid of points over the sheet, the top edge sewn to its bone, sliding over capsules fitted to the body
   (torso, hips, thighs, shins, arms) so legs never push through. Options in `WORKFLOW.md` §2d.

Body + swap-in pieces share one material; each prop adds one draw call; the hair adds one.

## Painting: Codex paints the 3D body's own picture ("projected textures")

1. `tools/blender/tb_sheet.py` renders the body in an A-pose as light clay from front, left, back and right
   (orthographic, same scale); `tools/sheet.py` lays them into one 1536×1024 sheet (`ref/<body>/base.png`) and keeps
   the outline mask.
2. `tools/paint.mjs <body> <outfit>` asks Codex to paint over it. The bare **skin** is painted over the clay; every
   other outfit **edits the painted skin sheet** (one picture in). With two pictures in, Codex drew a new figure 17%
   bigger that no longer lined up (2026-11-22). If Codex draws but does not save the picture, the runner takes it from
   `~/.codex/generated_images/<session id>/`. After each painting `tools/align.py` measures every figure; more than 3%
   off the clay size and the job runs again (up to 3 tries). Codex sometimes returns no picture; the retry covers it.
3. `tools/align.py` undoes small shifts/scale (`--fit-width` measures by width when the painter added something on
   top that the model lacks, e.g. the helm's plume) and cuts each view out, with the clay outline (pulled in 3 px) as alpha.
4. `tools/blender/tb_bake.py` poses the body exactly as in the sheet and projects: per vertex, each view's weight is how
   squarely the surface faces it (to the 4th power), zero when something is in front (five spread rays, so the painted
   hand never lands on the thigh beside it) or outside the outline; spots no view sees take their neighbours' colour.
   The shared projection lives in `tools/blender/tb_project.py` (also used for props).
5. `tools/publish.py` writes `models/<body>/<outfit>.webp`.

**Paint-sheet v2 (O8, 2026-12-05 — the standard for new outfits; WORKFLOW §2z).** The artist found the hanging hand
painted onto the thigh and features that changed place between views. New paintings are made from sheets of SEPARATED
parts (the trunk with the arms taken off, each arm alone, the inner legs alone — nothing overlaps anything), with a
design guide (flat colour zones from `data/guides/*.json`) drawn on the clay of every view, the back painted with the
finished front as reference, every view scored on its own, and a view-consistency heat map before the bake
(`tools/blender/tb_sheet2.py`, `tools/paint2.py`, `tools/paint2.mjs`). Pilot: views disagreeing on Highmoor 40 % → 9 %
(woman), the hand shadow gone; the Goldmane and Gryphonmark belts now have their own paintings. Highmoor itself waits for
a Codex repaint (the cheap model's paint was plainer than the old one).

Props go the same way (`tools/blender/tb_prop.py build|bake|sockets`, `node tools/paint.mjs prop <id>`): a low-poly
model built in code, four clay views, Codex paint-over, projection. A prop marked `seeThrough` (the cape) takes its
transparency from the painting: inside the outline, wherever Codex left background (the torn hem), becomes
see-through (alpha-cut, two-sided).

## The bodies

`tools/blender/tb_body.py` (knobs in `data/shapes.json`): weld the glTF's split seams → drop the modelled eyes and
brows (faces are painted) → push each vertex toward or away from its bone line per bone (blended by its bone weights)
→ grow hands, feet and head → smooth the torso and limbs (Taubin passes, no shrinking) to iron out the six-pack → cut
down to 3,000 triangles; the joint cuts bring it to ~3,870 (man) / ~3,790 (woman). The first try slimmed too far
(a skinny mannequin); the kept version keeps the volume and only removes the muscle detail. Codex was told "soft,
ordinary everyday build, NOT muscular" for the skin paintings after it painted a six-pack on the first one.

## Animation

The CC0 Universal Animation Library (43 clips, `models/anims.glb`) uses the same 65-bone skeleton, so clips play
directly (rotations only, plus the pelvis height re-based to the body). The library's posture is athletic (clenched
fists, shoulders up, arms held out); `calm` (0–1, the page's "Calmer posture" slider) eases the spine and neck toward
neutral, opens the hands, and brings the upper arms in.

### Extra clips — the animation round (2026-12-03, checklist F1)

**96 more clips** on top of the library's 43: Chibi 2.6's animations moved onto Tabard (test A's method, the owner's
pick in the blind A/B test), a **new run** and a **reworked bow**. Opt-in, so nothing changes for a game until it asks:

```js
import { addAnims } from './js/anims-extra.js';
const x = await addAnims(t);          // t = createTabard(...): t.play / t.update / t.duration / t.clip now know them
t.play('slash');                      // 'run' is the new run once added; the library run is 'runOld'
import { attacksFor } from './js/anims-catalog.js';
attacksFor(t.worn.mainhand, t.worn.offhand, D.items.items)   // the clips that fit what is held, plain attack first
```

| Kind | Clips (names in `js/anims-catalog.js` EXTRA) |
|---|---|
| Move | run (new), guard, poleGuard, backpedal, strafeL, strafeR |
| Hits & falls | hit2, fall, standUp |
| Sword | slash, slashBack, overhead, thrust, arcCut, lunge, jab, parry |
| Axe & mace | chop, hack, smash, uppercut |
| Dagger | stab, flurry |
| Spear (two hands) | thrust2h, poleSweep, poleSpin |
| Staff (two hands) | castStaff, staffChannel, staffSwing |
| Wand, orb & tome | castPoint, wandCast, orbCast, orbChannel, castBook |
| Bow & crossbow | bow (side-on, 3.1 s), shoot, reload (crossbow, two hands) |
| Shield | bash, block |
| Two-handers | twohand, slam, sweep, spinSweep, whirl, overhead2h, smash2h |
| Dual wield | dual, dualR, dualL, crossSlash, offSlash, offThrust, dualStabR, dualStabL, dualFlurry |
| Bare hands | kick, throw, fistUppercut |
| Emotes | wave, cheer, bowGreet, point, shrug, nod, headShake, laugh, clap, salute, kneel, sitGround, pray, dance2, lookAround, crossArms, stretch, drink, sleep |
| Sit, ride & swim | seated, sitHold, ride, rideGallop, boat, swimBack, swimSide |
| Work | forage, chopSwing, pickSwing, profMine, profChop, profGather, profSkin, profHammer, profStitch, profStir |
| Fishing | fishCast, fishWait, fishReel, fishShow (hands posed for a rod; Tabard has no rod item yet) |

Left out on purpose: the lute clip (no lute item), Chibi's two-great-weapons-at-once pair (`twinCleave`, `twinCrash`:
not a Tabard loadout), and Chibi's own idle / walk / run / sprint / jump / sit / swim / dance where the library's are
better. **How a clip is made** (at play time, ~5–40 ms each, cached per body and per pair of things held): Chibi's
clips are sampled per weapon kind into `data/anims/chibi-<kit>.json` (15 files, 2.3 MB, fetched only for the kinds
used); each is mirrored (main hand stays main hand), retargeted from a matching rest pose, toned down (Chibi is a
cartoon), the weapon **aimed** (Chibi's grip says where the business end and an axe's bit point; past 55° of wrist the
shoulder turns instead), the off hand put **on the handle** of a spear, staff, crossbow or great weapon by IK (the
weapon slides toward the off shoulder when it is out of reach; the hand lets go where it still cannot reach), hands
that meet (clap, pray, drink, salute) placed by IK, weapons and forearms kept out of the trunk, legs by IK on Chibi's
feet. Empty-hand clips (emotes, swimming, work, fishing, kick) hide what is held while they play. Loops are blended
into their first frame so they meet themselves. Details: WORKFLOW §2k.

**Run** (`js/anims-run.js`): a clear forward lean (hips 9°, chest 19°), hips that rise and fall 6 cm, twist 10°
toward the forward leg and drop on the swing side, the chest twisting the other way so the shoulders swing against the
hips (clavicles carried forward and back), a small head bob with the eyes level, arms bent ~80–100° and crossing a
little in front. Planned on the ground at 3.1 m/s (scaled per body): **foot slide 0.4 cm per step (man) / 0.5 (woman)**
vs the library walk's 2–4.7 cm; a game moving the body at another speed plays it at speed / `RUN.speed`.
**Bow** (`js/anims-bow.js`): test B's side-on archer on test A's method — eases in from idle, turns side-on, draws to
the jaw by 1.0 s, **holds to 1.7 s**, looses, holds the follow-through, then **eases back to the idle's first frame over
0.9 s** (3.1 s in all); bow upright with a slight cant, string and arrow drawn while pulled.

Review: dressing room **Motion** card — kinds of motion (first: "Fits what you hold"), the kind's clips, speed (normal /
half / quarter); one-shots repeat. Old vs new: `anim-test/compare/live.html` → "Run: old vs NEW", "Run: test B vs NEW",
"Bow: test A vs NEW", "Bow: test B vs NEW". Pictures: `shots/anim-round/` (a sheet per kind, `strip_run.png`,
`strip_run_old.png`, `strip_bow.png`).

### Weapon idles (2026-12-03, checklist F10)

Owner: "Idle animation with a bow clips with his shoulders, and also isn't how someone would stand." The plain idle
lets the weapon hang from the hand as it was socketed; a bow then runs up through the helm and shoulder guards. Now
`addAnims` plays a **weapon idle** in place of `idle` or `ready` whenever the hands hold one of these (nothing to
change in a game; `t.clip` still says `idle`, `x.current` says which idle plays):

| Held (`weaponKind`) | Idle | How it stands |
|---|---|---|
| bow | `bowIdle` | bow hand in front of the hip, the bow diagonal: upper limb up and out past the left shoulder, lower limb forward to the right; the draw hand on the string by the nocking point. Both arms bent, shoulders down |
| crossbow | `crossbowIdle` | both hands on it at the waist (forearm level across the belly, off hand under the fore-stock), pointing forward and down, prod level |
| great sword / axe / hammer | `twohandIdle` | both hands, held low across the body, head down and forward to the left; a long haft is held flatter so its butt end stays below the chest (away from the shoulder guards) |
| staff, spear | `poleIdle` | planted upright at the right side, butt on the ground (the hand lifted for a long shaft), the other arm loose |

Not for a crossbow or two-hander with something in the off hand (a quiver on the back is fine), nor while the weapons
are put away (`t.sheathe(true)`: Oathwild out of combat) — then the plain idle. Gear put in the hand, drawn or put away
while standing changes the idle by itself. `idleOld` plays the plain library idle for comparison.

**How** (`js/anims-stance.js`, built at play time like the other extras, 40–130 ms once per body and weapon): every
frame of the library `Idle_Loop` (its breathing, weight shift and planted feet, so no foot sliding and the same blend
to walk / run as before), softened as `calm` softens it, then the arms re-posed by IK onto targets measured from the
hips — the weapon's direction set outright, the elbow swung to whichever side leaves the wrist straightest, the weapon
and forearms pushed out of the trunk and thighs, the forearm's twist shared with the hand so neither is turned far from
the walk's (a forearm ~180° from the walk's flipped the hand over in one frame when walking off). The bow shot now
starts from and eases back into the bow idle (blended in the body's frame: a local blend flipped the bow hand 130°).

Checks: `tests/qa-stance-poke.mjs` (each weapon in Highmoor plate + Herald cape and Bulwark plate + hooded cloak, both
bodies, old idle vs new: share of the weapon inside the body / the armour — bow old 6–30 % in the helm, new 0–2.4 %),
qa-poke cases with a weapon held (robe, belts, the glove cuff vs the bent wrist), qa-anim chains with each weapon
(idle → walk → run → idle, idle → its attack → idle, weapon taken away), page test "weapon idles". Pictures:
`node avatar-3d/tabard/tests/anim-round.mjs idles` → `shots/weapon-idles/<weapon>_old_vs_new.png` (front, side,
three-quarter; both bodies) and `strip_<idle>.png` (one loop).

### Reports 321-324 (2026-12-12, from the guest page; the clips on every body)

An outside artist's reports, seen on his model and on the Tabard man / woman. Measured with
`node avatar-3d/tabard/tests/reports-321-324.mjs measure|shots <tag>` (both bodies; shots also on the guest page, desktop +
phone) → `shots/reports-321-324/` (`before-*` / `after-*`, `numbers-before.json` / `numbers-after.json`).

| Report | Fix | Numbers (man / woman) |
|---|---|---|
| 321 walk: the back foot swings up flat instead of pushing off | `anims-walk.js`: toe-off 38° → 48° heel-up; the foot stays toes-down through the first 60 % of the swing (`WALK.pushHold`, was 35 %), the shoe tip kept off the ground | trailing foot at 0.26 s: +3.5° (toes up, flat) → −19.9° (heel up); foot slide still 0.13–0.19 cm a step |
| 322 staff cast / channel: the staff upside down, crystal on the floor | catalog `upright` + `plant`: Chibi's quarterstaff is the same at both ends, so its clips planted our staff's head. The staff is turned end for end about the forearm (twist, not the elbow) and the hand slides down until the butt rests on the ground. The swing keeps its way round (head leads) and `settle` eases its last 0.3 s into the staff idle (it ended head-down and flipped on the way back) | head above the grip: −1.41 m → +1.36 / +1.30 (cast), +1.40 / +1.33 (channel); swing never below the grip (was down 15 % of it) |
| 323 skinning / kneel: the back foot in the air | catalog `kneel` (kneel, profSkin, standUp): the lower knee is put on the ground (the hips come down as far as Tabard's shorter thigh needs), the shin lies back, the foot toes-down with the shoe tip on the ground, blended in as the knee goes down; no sole below the ground while getting up (the kneel loop's rise sank a foot 19 cm) | back foot 27 cm → ≤ 1 cm off the ground; knee/shin 9 → 0 / 2 cm; feet while rising −19 → −4.5 cm |
| 324 walk with a sack: forearm through the chest | `anims-work.js`: the hand in front of the right shoulder (was beside the neck), elbow down and a little out, a straight wrist tipped back 45° (`arm` per clip: pole + wrist) | forearm / hand inside the trunk: 8 / 4.7 cm in every frame → 0 (walk and standing) |

Not changed: Chibi's own knee snap in getting up (standUp, a 31° one-frame thigh turn before, 35° now — qa-anim lists it,
it does not fail); `sitGround` puts both feet ~5 cm into the ground (not a kneel; left as it was).

### Round G animation fixes (2026-12-03, checklist G9 + G15) and cape / mask rules (G1, G2)

Owner round G: the sword + shield Slash ended in an A-pose and froze; Slash and Backhand were too quick; the 2h Overhead
Cleave started with the arm bent fully backwards; the 2h Crushing Blow flipped the weapon mid-swing; 2h Swing and Slam looked
the same; the 2h Sweep's off hand let go; the spins held the blade close in; one frame of exploding triangles at a 2h swing's
start; the orb channel turned the right hand inside out; casts used the off (shield) hand; the new run (seen from Oathwild's
camera) hugged the arms to the body, was too fast and bow-legged.

| What | Now |
|---|---|
| One-shots | Every one-shot (extra clips and the library's attack / cast / punch / hit / use) **settles back into the idle the hands call for** when it ends — the weapon idle when there is one — and keeps breathing. `x.settled` says which one just did; the dressing room plays it again after 0.8 s. A fall / death stays down. `addAnims(t, { settle: false })` opts out. |
| Authored strikes | `slash`, `slashBack`, `twohand` (Swing: from above the LEFT shoulder down past the RIGHT leg), `overhead2h` (lifted in front, over the head, straight down), `smash2h` (cocked over the right shoulder, into the ground in front, deep in the knees), `sweep`, `spinSweep`, `whirl` are built from key poses in `js/anims-strike.js` (Chibi's were too quick or flipped). Wind-up, a step, hips and chest twisting, follow-through, 1.3–1.7 s; both hands on the grip for two-handers; spins keep the blade far out. `slam` stays Chibi's (straight down, as the owner liked). |
| Exploding triangles | A hand bone's turn grew past unit length inside the clip builder (three.js inverts a turn by its conjugate, so 0.1 % too long compounded over hundreds of steps): finger tips 500 000× too long for a frame. Every turn is now kept unit length (`setBone`, `toClip`), and **qa-anim fails on any vertex moving more than 0.6 m (body) / 1.5 m (held item) in 1/60 s**. |
| Casts with the main hand | `wandCast`, `orbCast`, `orbChannel` copy Chibi's casting (left) arm onto the right arm without mirroring; the off arm (a shield, an orb) keeps the idle's pose. The library's `cast` / `channel` cast with the left hand: with the extras on they play a mirrored copy. `castPoint` and `castBook` already used the right hand. |
| Inside-out hand | The forearm's half of the wrist twist is read the way round nearest the last frame's (a twist just past 180° read as −179° flipped it). |
| Run (G15) | Planned at 4.8 m/s with a 3.9 m stride (cycle 0.82 s): Oathwild at 6.2 m/s plays it at 1.3× (~190 steps a minute) instead of 2× (~340). Arms carried out from the trunk (their sideways angle had the wrong sign; the body clearance had pushed them back against the side), knees over the feet (the knee aim pointed out). Foot slide still 0.3–0.5 cm per step. |
| Cape + tabard (G1) | With a cape showing, the tabard's hanging back flap is left off (`capeRule` in js/tabard.js); the front flap and chest panels stay. |
| Nightjar masks (G2) | Face cover open takes the mask off (`open.hide` in data/item-traits.json); visors still tip up. |

Pictures: `shots/anim-fixes-g/<clip>_before.png` / `_after.png` (each clip and 1.2 s after it ends), `swing_vs_slam_*_after.png`
(front + side, both bodies), `gait_run_*.png` / `gait_walk_*.png` (from behind at Oathwild's camera), `shots/cape-tabard/`,
`shots/face-covers/`. Checks: `node avatar-3d/tabard/tests/anim-fixes-g.mjs before|after|swingslam|gait|zoom`,
`tests/qa-cape-tabard.mjs`, qa-anim (vertex jumps + the round-G chains), page test "round G". WORKFLOW §2o.

## Files

| Path | What |
|---|---|
| `index.html`, `tabard.css`, `js/page.js` | review page (`?tab=dress|sets|compare|crowd&body=&set=&clip=`, sets: `&pilot=&mode=&view=`, crowd: `&n=&outfits=repeat&share=0`; `window.__tabard` for tests) |
| `tests/crowd-measure.mjs` | crowd memory + frame time, one texture each vs shared, phone-sized browser (README "Memory on phones") |
| `js/farm-page.js`, `js/anims-work.js`, `js/dye.js`, `data/dye.json` | Farm & town tab; hands-free work poses (carry, eat, read); the dye test's recolour + `dyeOutfit()` (README "Farm & town wardrobe") |
| `tools/farm-wardrobe.mjs`, `tools/bake-outfits.sh`, `tools/shin_fill.py`, `tools/dye_test.py`, `tests/farm-shots.mjs`, `tests/farm.test.js` | the farm wardrobe as data, quick outfit bakes, clean inner shins, dye masks + colour variants, sheets, checks (WORKFLOW §2u) |
| `js/tabard.js` | the runtime: `createTabard({ body, items, clip, calm, pace })` → `{ group, equip, wearSet, play, update, stats }` (`pace`: an async function awaited between the heavy build steps — a game passes "next frame" so a crowd builds in slices; Oathwild 2026-12-04); `falItems()` lists the `fal:<id>` items |
| `data/regions.json` | texture boxes, slots, swap-in pieces |
| `data/items.json` | slots, items (paint / geosets / hides / attach), outfit sets |
| `data/outfits.json` | what Codex paints per outfit (original designs) |
| `data/props.json` | props: look, how they attach |
| `data/shapes.json` | body reshaping knobs |
| `models/` | `male.glb`, `female.glb` (+ `_asis` originals for the comparison), `anims.glb`, `<body>/<outfit>.webp`, `props/` |
| `models/<body>_face.json`, `models/<body>/face.webp` | face layer data (round 4, `tools/blender/tb_face.py`): eyeballs (centre, radius, forward, lid lines, socket opening) in the Head bone's frame + face landmarks in the face texture (u right = character's left, v DOWN) and in the Head frame; the clean painted face (no brows/beard/eyes) in the `face_layer` mesh's own layout |
| `tools/blender/tb_face.py` | builds `face_layer` (copy of the face, ear to ear, eye openings left open, same bone weights, 0.4 mm out, own longitude/latitude layout) into `build/<body>_fit.blend`, measures the eyes + landmarks; `TB_FACE_SHOTS=1` renders them as balls → `shots/<body>_face_*.png` |
| `tools/head_clean.py` | bald, clean-shaven, browless head box in every body painting (from the Codex bald repaint `paint.mjs <body> head`, eyes and leftovers filled), and `models/<body>/face.webp`; `--debug` shows what it replaced |
| `ref/` | clay sheets and Codex paintings (`job-*` folders are ignored by git) |
| `tools/` | the pipeline (below) |
| `assets/quaternius/` | the CC0 Universal Base Characters (free Standard pack: Superhero male + female) |
| `js/preset.js`, `tests/preset.test.js` | the shared appearance preset (WORKFLOW §2e): `migratePreset`, `resolvePreset`, `presetFromTabard`, `tabardLook`, `chibiLook`; v3 display toggles `displayOf` / `displayDiff` |
| `js/traits.js`, `data/item-traits.json` | each armour piece's material (cloth / leather / mail / plate) and each head prop's face cover (visor, mask, fixed), merged into the items at load (see "Show helmet, cape, face cover") |
| `tests/qa-face-covers.mjs`, `tests/qa-dress-panel.mjs` | face covers closed / open on both bodies (front, side, low, attack) → `shots/face-covers/`; the dressing panel on desktop + phone → `shots/dress-panel/` |
| `js/hair.js`, `data/hair.json` | the hair layer: `createHair(ctx)` → `{ set({id, color} \| null), setHead(headItemId \| null), update(dt), settle(), stats(), dispose(), id, styles, ready }`; the 35 styles (+ aliases for the other Chibi ids), each with a `group` (masculine / feminine / neutral) |
| `js/portrait.js`, `js/avatar-page.js` | portraits (round G): `createPortraitRig({ THREE, renderer })` → `{ render(tabard, opts) → canvas, measure(), dispose() }`, `renderPortrait(tabardOrLook, opts)`, `PORTRAIT_PRESETS` (dialog / party / nameplate); the Avatar tab |
| `tools/mouth_fit.py`, `tests/qa-face-shots.mjs` | the man's painted mouth moved onto his lips (head_clean.py runs it); face close-ups per look, front / three-quarter / side |
| `js/anims-walk.js` | the new walk (P1b, `WALK`, `buildWalk`): feet planted, heel-toe roll, whole body |
| `data/set-recolours.json`, `tools/set-recolour.mjs` | look-alike sets recoloured (P1d): `faction_tint.py recolours` makes the pictures, the .mjs points the sets at them |
| `tests/qa-expression-shots.mjs`, `tests/qa-lookalike-shots.mjs`, `tests/walk-shots.mjs` | P1 pictures: faces, set line-ups, walk strips |
| `js/hair-paint.js` | the shared hair picture, painted in code (cap strands, locks, wavy lock, tuft, braid, loc, curls, stubble, curl fringe, leather tie, the hairline strip `edge`, curl `puff`s — O10; the matte `beard` picture — O17) |
| `js/throat.js` | O17: a high collar painted on the chest carried up the throat (the neck lies in the always-skin head box) — section "Beard under an open visor (O17)" |
| `js/cloth.js` | `Verlet` (fixed 1/120 s steps, teleport reset), `bodyColliders()` (capsules fitted per body), `createCloth({ holder, bodyMesh, bones, opts })` → `{ update(dt), reset(), dispose() }` |
| `js/beard.js`, `data/beards.json` | beards with volume and hair extras (O15), built into the hair layer's mesh by `js/hair.js` — section "Beards and hair extras" |
| `tests/qa-beard.mjs` | every beard + hair extra under every head item, both bodies, idle / talk / attack / run: 0 mm through, none under a closed face cover (`build/qa_beard.json`, qa.sh key `beards`) |
| `tests/beard-look.mjs` | beard / headwear / clip / extras sheets (`shots/beards/`) |
| `tests/qa-hair.mjs` | hair sheets (`shots/qa/hair_<body>.png`), hair through headwear (`build/qa_hair_hats.json`), hair + cloth stability (`build/qa_hair_physics.json`) — part of `tools/qa.sh` |
| `tests/qa-hairline-shots.mjs` | hairline close-ups, every style × body: front, 3/4, side, from above, back, 3/4 back, 4 hair colours (`shots/hairline/`, O10) |
| `tests/qa-hat-nape.mjs` | every head item × body in idle / walk / run / attack: skin points outside the item where it covers them (the nape through a cap's back rim, O10) → `build/qa_hat_nape.json` |
| `tests/qa-props.mjs` | close-ups of every attached item per slot per body (part of `tools/qa.sh`) |
| `tools/build-props.sh`, `tools/bake-props.sh` | build props (model, clay views, head checks, paint-over sheet; `CLAY=1` a grey stand-in to look at first) / bake painted props + sockets, one locked Blender run each (armour pilot) |
| `tests/qa-armour-shots.mjs` | the armour pilot pictures: per set views / turntable / motion / before-after, page desktop + phone → `shots/armour-pilot/` |
| `tests/qa-cuff-shots.mjs` | boot + glove cuff close-ups of the armour sets, both bodies, idle and run → `shots/armour-pilot/cuffs_*.png` |
| `tools/seam_clean.py` | blends a painted feature off a texture box's wrap seam (Highmoor's back ridge), run by rebuild-body.sh |
| `data/props.json` `held_<fal id>` | the fal.ai held items rebuilt as Tabard props (WORKFLOW §2g): shape `held` (pieces) or `shield`, socket = the fal grip |
| `tools/held-switch.mjs` | points the fal catalog rows at the rebuilt models (`avatar-3d/fal/data/gear.json` `rebuilt` → build-catalog), drops their `shrinkAbove` |
| `tools/blender/tb_held_sheet.py`, `tests/qa-held-shots.mjs` | the rebuild review: old fal vs new (front + side, same scale) and every item in both bodies' hands → `shots/fal-rebuild/` |
| `data/props.json` `cape_*`, `tests/qa-cape-shots.mjs` | the capes (WORKFLOW §2h): shapes `cape_mantle` / `cape_split` / `cape_hooded` / `cape_wayfarer`, each with a branded field (`brand`); the review sheet on both bodies over the pilot sets → `shots/capes/` |
| `models/props/brands.json` | per cape: the branded field's box in its texture (written by `tb_prop.py bake`), for the coming banner painter |
| `js/banner.js` | banners as data: `normalizeBanner`, `encodeBanner` / `decodeBanner` (short code), `generateBanner(words, { variant })`, `paintBanner(ctx, b, { w, h, shape })`, `PALETTE`, `DIVISIONS`, `CHARGES` (original path art), `BANNER_AI` (hook, off) |
| `js/brand.js`, `data/brand-areas.json` | the branded areas and the shader that paints a banner only there (WORKFLOW §2i) |
| `tools/plain_emblem.py`, `models/props/<id>_plain.webp` | emblem-free copies of old capes' paintings, shown while a banner is on (no ghost emblem; WORKFLOW §2i "Banner nits") |
| `data/props.json` `wpn_*`, `tests/qa-weapons-shots.mjs` | the weapons round (WORKFLOW §2j): 53 weapons / held items (`chibi` = the Chibi 2.6 part recreated); in-hand sheets → `shots/weapons-round/` |
| `tests/qa-chibi-thumbs.mjs`, `tools/blender/tb_chibi_sheet.py` | Chibi 2.6 originals from the Armory (piece alone) and the before / after sheets → `shots/chibi-weapons/` |
| `js/heraldry.js`, `data/factions.json` | the game API (`equipBanner`, `resolveBanner`, `factionSoldier`, `loadFactions`); six example factions + the armour sets their soldiers wear |
| `js/banner-page.js` | the Banner and Factions tabs (controller navigation: the shared tool header, `shared/tool-header.js` — D-pad / stick, A, sliders take left / right, LB / RB tabs) |
| `tests/banner.test.js`, `tests/banner.spec.js`, `tests/qa-banner-shots.mjs` | format / code / generator / factions / areas / preset v2; the editor + factions on desktop and phone; the review sheets → `shots/banners/` |
| `tests/data.test.js`, `tests/tabard.spec.js` | data rules; page tests (slot repaints only its boxes, robe/cuffs, props, tabs, phone) |

## Armour sets — 16 sets, faction armour (2026-12-03, checklist items 1 + 2, F6)

Four sets per armour type in the levelling-gear style (big cuffed boots and gauntlets, shoulder pads, belt and bracers
as 3D pieces, a different kind of headpiece in every set, a chest area left plain for a banner crest). Look: page tab
**Armour sets** (`?tab=sets&pilot=<set>`), pictures in `shots/armour-pilot/` and `shots/armour-sets-2/`.

| Type | Set | Colours · motif | Headpiece |
|---|---|---|---|
| cloth | Bellflower (pilot) | plum, cream, gold · bells | tiara |
| cloth | Moonquill | midnight blue, silver, lilac · moons + stars | pointed star-scholar's hat |
| cloth | Sunmantle | saffron, white, gold · sunbursts | sun-ray crown |
| cloth | Thornbloom | moss, rose, bark · briar roses | antler circlet |
| leather | Nightjar (pilot) | charcoal, oxblood, brass · feathers | bandana + face mask (also red, black and mask-only) |
| leather | Redfern | rust, cream, dark brown · fox + fern | feathered ranger hat |
| leather | Saltwind | sea teal, sand, brass · rope + waves | tricorne |
| leather | Copperwick | copper, mustard, brown · cogs | leather cap with goggles |
| mail | Stonereach (pilot) | steel, forest green, bronze | coif + nasal helm |
| mail | Ironhorn | dark iron, crimson, bronze · bulls | horned helm |
| mail | Seawarden | bright steel, sea teal, white · gulls | kettle hat |
| mail | Duneguard | steel, sand, turquoise · sun scales | turban helm with mail curtain |
| plate | Highmoor (pilot) | blued steel, ivory, brass | sallet |
| plate | Crownwall | white steel, royal blue, gold · lions | crowned open helm |
| plate | Blackthorn | blackened steel, blood red, silver · thorns | visored bascinet with thorn crest |
| plate | Stormvane | gunmetal, storm teal, silver · lightning | great helm with a crest fin |

Face covers that could open (for a later visor toggle): Blackthorn's visor and Highmoor's sallet visor (hinged in the
look), Stormvane's great helm (closed, no hinge), Nightjar's kerchief mask (a face cover, could drop to the neck).

**Faction armour (F6).** One guard set per type — **Highmoor** (plate), **Stonereach** (mail), **Redfern** (leather),
**Moonquill** (cloth) — recoloured for each of the six factions (24 sets, `<set>_<faction>`): steel enamelled in the
faction colour, cloth and quilting in its main colour, brass in its second colour, the banner on the chest crest, the
faction's cape (no tabard, so the armour shows). Page tab **Factions** → "Plate / Mail / Leather / Cloth guard —
faction colours". In code: `factionSoldier('redmarch', 'faction:plate')` (js/heraldry.js). Pictures:
`shots/faction-armour/`. How: WORKFLOW §2l.

**Oathwild mapping (not done in Oathwild — the owner wires it).** Oathwild's `data/armour-sets.json` maps its gear to
Tabard sets (F9). To add the new sets: one entry per set id above (item ids `<slot>_<set>` from data/items.json:
`<set>_head`, `shoulders_<set>`, `chest_<set>` or `robe_<set>`, `belt_<set>`, `bracers_<set>`, `hands_<set>`,
`legs_<set>`, `feet_<set>`), level 5+ like the pilot. Faction guards: give an NPC `factionSoldier(fid, 'faction:<type>')`
(items + banner) or map faction gear to `<item>_<faction>` (e.g. `breastplate_highmoor_redmarch`). Nightjar head
variants: `mask_nightjar_red`, `mask_nightjar_black`, `mask_nightjar_face` (hair stays out with the mask only).

### Complete sets — the old presets (2026-12-03, owner G17)
Owner: "Some armor sets still seem incomplete like Ramhorn Warlord and Gullwing Herald. They have helmet and shoulders,
but nothing else." The 13 older presets wore their own helmet over a shared base outfit. Now each is a complete set of
its own — headpiece, shoulder guards, chest, belt, bracers, gloves with cuffs, legs, boots with cuffs, a chest crest —
in its own colours, keeping the helmet, shoulder guards, tabard, cape and weapons it had. Starweaver and Hooded pilgrim
(done in round G) got shoulder mantles, so they are complete too. Look: tab **Armour sets** (every preset is listed;
"Before and after" shows it as it was), pictures in `shots/armour-sets-3/`. How: WORKFLOW §2r.

| Preset (key) | Type | Colours · motif | Kept | New |
|---|---|---|---|---|
| Wanderer (`cloth`) | cloth | deep blue, gold, dark red · oak leaves | cape, oak staff | wide-brimmed hat, mantle, robe / tunic + leggings, gloves, boots, sash, cuffs |
| Mossgrove (`sage`) | cloth | moss green, cream, silver, pale blue · leaves + moons | Moonsilver circlet, staff | mantle, robe / tunic, … |
| Trailwarden (`leather`) | leather | dark brown, moss green, tan, bronze · pine sprigs | sword | hood, shoulder guards, jerkin, … |
| Trailwarden scout (`ranger`) | leather | dark brown, tan, bronze, forest green · owls | leather cap, Trailwarden pads, bow, cape | jerkin, … |
| Northwatch raider (`raider`) | leather + mail mitts | dark iron, bronze, wolf-grey fur, faded blue · wolves | Northwatch nasal helm, axe, shield | fur-rolled shoulder guards, jerkin, … |
| Ironlink (`mail`) | mail | grey steel, dark blue, brown · rings | mail coif, mace, shield | spaulders, hauberk, … |
| Footman (`footman`) | mail | dull steel, royal blue, white · towers | kettle helm, tower tabard flap, sword, shield | spaulders, hauberk, … |
| Tower banneret (`banneret`) | mail + plate hands / feet | bright steel, royal blue, silver-white, gold · towers | the nasal helm's shape (its own blue-banded copy), tower tabard | pauldrons, hauberk, … |
| Ironjaw knight (`knight`) | mail + plate hands / feet | bright steel, brass, black · hounds | Ironjaw visored helm | pauldrons, hauberk, … |
| Bulwark (`plate`) | plate | polished steel, gold, red · sunbursts | Bulwark greathelm + pauldrons | breastplate, … |
| Ramhorn warlord (`warlord`) | plate | blackened iron, bronze, dull red, ivory · rams' horns | Ramhorn greathelm, Ironspike pauldrons, axe, shield | breastplate, … |
| Gullwing herald (`herald`) | plate | polished steel, white, gold, crimson · gull wings | Gullwing greathelm, crimson cape | pauldrons, breastplate, … |
| Stag herald (`stagherald`) | plate | steel, crimson, black, gold · stags | the Gullwing helm's shape (repainted with crimson wings), stag tabard, cape | pauldrons, breastplate, … |

**Oathwild's low-level gear is unchanged:** the old base pieces stay as they were (`robe_wanderer`, `tunic_wanderer`,
`wraps_wanderer`, `leggings_wanderer`, `shoes_wanderer`, `jerkin_trail`, `gloves_trail`, `trousers_trail`, `boots_trail`,
`cuirass_bulwark`, `gauntlets_bulwark`, `legplates_bulwark`, `sabatons_bulwark`, `hauberk_ironlink`, `mitts_ironlink`,
`chausses_ironlink`, `boots_ironlink`, the Mossgrove robe pieces) — only the presets stopped wearing them.
**New ids for the Oathwild mapping** (not wired in Oathwild): set id → items `<set>_head` (where new), `shoulders_<set>`,
`robe_<set>` + `tunic_<set>` (cloth) or `chest_<set>`, `belt_<set>`, `bracers_<set>`, `hands_<set>`, `legs_<set>`,
`feet_<set>`. Set ids: Wanderer `wayfarer`, Trailwarden `trailwarden`, Bulwark `bulwark`, Ironlink `ironlink` (the four
base outfits' new versions, e.g. `chest_bulwark`, `robe_wayfarer`, `chest_trailwarden`, `chest_ironlink`), Mossgrove
`grove`, scout `trailscout`, raider `northwatch`, `footman`, `banneret` (helm `helm_banneret`), knight `ironjaw`, warlord
`ramhorn`, herald `gullwing`, `stagherald` (helm `stagherald_head`); mantles `shoulders_starweaver`, `shoulders_pilgrim`.
Wanderer's hat `wayfarer_head`, Trailwarden hood `trailwarden_head`.

### Mid-game sets (2026-12-04, owner O5)
"Start on another new set of armor for each tier somewhere mid-game" — Oathwild gear from level 7, between the level-5
pilot sets and endgame. Data: `tools/armour-sets-4.mjs` (same writer as sets 2 / 3). Ids follow the G17 pattern:
`<set>_head`, `shoulders_<set>`, `robe_<set>` + `tunic_<set>` (cloth) or `chest_<set>`, `belt_<set>`, `bracers_<set>`,
`hands_<set>`, `legs_<set>`, `feet_<set>`.

| Set | Type | Colours · motif | Helmet | Base shapes reused (+ added parts) |
|---|---|---|---|---|
| Lanternwick | cloth | deep teal, warm amber, cream · lanterns + moths | Lanternwick Cap (cap + fold + feather) | mantle: dome + flare + roll + studs (amber gems); sash + buckle + pouches; cuffs laces + studs; boot cuff fold + laces |
| Duskhound | leather | oxblood, charcoal, bone · hound heads + claw marks | Duskhound Pelt Cap (cap + earflaps + ears) | pad: dome + fur + spikes (bone claws) + three lames; belt buckle + studs + pouches; bracers studs + strap; boot cuff fold + studs |
| Hawkridge | mail | bright steel, wine red, brass · hawk feathers | Hawkridge Helm (cap + point + nasal + aventail + feather) | pad: dome + lames + flare + studs; belt buckle + plates; bracers ridge + strap |
| Ironoak | plate | blackened steel, bronze, forest green · oak + acorns | Ironoak Great Helm (great helm + crown, closed face) | pad: dome + three lames + neck collar + studs; war belt buckle + plates + studs; vambraces ridge + studs |

Oathwild: `prototypes/oathwild/data/armour-sets.json` (`fromLevel` 7, about a sixth more armour than the level-5 set of the
same material; below item level 7 a piece comes out as that level-5 set, below 5 as the plain piece), item icons from the
models (`tools/set-icons.mjs`). Seats: Lanternwick's bell mantle sits tipped well out (roll 48°), Hawkridge's 1 cm further
out — both picked with `TRY` in qa-pauldron-gap (attack poke under 16 %).

### Endgame sets (2026-12-05, owner O7)
"Endgame armour: one set per material for Oathwild lv 9-10, flashier (glow trims, gems, wings / crests)". Data:
`tools/armour-sets-5.mjs` (same writer and id pattern as the mid-game sets).

| Set | Type | Colours · motif | Helmet | Base shapes reused (+ added parts) |
|---|---|---|---|---|
| Glasswing | cloth | ivory, violet, gold, glowing aqua · glass butterfly wings + stars | Glasswing Circlet (circlet + tiara + wings) | mantle: dome + topcap + flare + roll + gem; sash + buckle + studs; cuffs laces + studs; glove cuff studs; boot cuff fold + studs |
| Drakehide | leather | black-green drake scale, crimson, gold, fire orange · scales, horns, burning eyes | Drakehide Horned Cap (cap + earflaps + horns + gem) | pad: dome + flare + three lames + spined ridge + gem; belt buckle + studs + plates; bracers ridge + studs |
| Gryphonmark | mail | bright steel, sapphire, white gold, sky blue · gryphon wings + stars | Gryphonmark Winged Helm (cap + point + aventail + wings + gem) | pad: dome + three lames + flare + studs + gem (x1.04); belt buckle + plates + studs; bracers ridge + studs |
| Goldmane | plate | crimson enamel, polished gold, ivory, sun amber · lions + sunbursts | Goldmane Great Helm (great helm + wings + mane plume + gem, closed face) | pad: dome + three lames + collar + comb + studs + gem (x1.14, the biggest); war belt buckle + plates + studs; vambraces ridge + studs |

**Glow:** every piece carries the set's `glow` (props.json): the stones, glass wings and glowing beads of its painting
shine (an emissive map made in the browser from the painting's own colours — js/tabard.js `glowMask`). Oathwild:
`prototypes/oathwild/data/armour-sets.json` (`fromLevel` 9, about a sixth more armour than the level-7 set of the same
material; below item level 9 a piece comes out as that level-7 set), `bossDrops` (Old Rootjaw in the Glowroot Caverns
and the top three arena champions: 35 % a share for one endgame piece), item icons from the models.

## Banners (2026-12-03, checklist item 6)

Owner: "customizable banners … painted on to specific shields, tabard, cloaks, and other clothing, only over branded
areas but not as a full reskin … generate soldiers from different factions while wearing the same armor sets … made
available in oathwild", and "an editor the player can create their own banner, or ai generated".

- **Format** (`js/banner.js`): `{ format: 'tabard-banner', v: 1, name?, field: { division, colors }, layers: [{ charge, color, x, y, scale, mirror, rot }], border: { color, width } | null }`.
  Up to 4 layers; bands (fess, pale, bend, chevron, cross, saltire, top band, wedge, corner square) span the field. Short
  code for URLs, presets and chat: e.g. `1_plain_re_lion.go.50.48.70_go.6_Redmarch%20Company`. All art is original SVG
  path data drawn in code (no third-party heraldry sets, no names from other games).
- **Where it paints** (`js/brand.js`, `data/brand-areas.json`): see WORKFLOW §2i. Shields, capes, tabards (top panels front +
  back, flaps), chest crests on `breastplate_highmoor` and `cuirass_bulwark`. `createTabard({ banner, bannerOn })`,
  `actor.setBanner(banner | code | null, [slots])`, `actor.banner`, `actor.bannerOn` (slots: offhand, back, tabard, chest).
- **Shape** (F5, 2026-12-03): `banner.shape` = heater, kite, square, round, pennant, swallowtail or gonfalon ("Hanging
  banner"; `BANNER_SHAPES`) — the outline the banner takes on capes, tabards and chest crests. No shape = each item's own
  outline (every banner made before shapes). Shields always keep their own outline (a kite shield shows a kite). It rides in
  the short code as a suffix on the division (`1_plain.sw_…`); older codes have none. Editor: card **Shape** in the Banner
  tab; Randomise / Make one / a faction keep the picked shape. Review: `tests/qa-banner-shapes.mjs` → `shots/banner-shapes/`.
- **Saved look**: preset v2 (`js/preset.js`) adds `banner` and `bannerOn`; v1 looks load with no banner.
- **Generate for me**: `generateBanner(words, { variant })` — seeded by the words (same words → same banner, "Another one" =
  the next variant); words pick charges and colours ("Harbour" → a ship, "Oak" → a tree, "Night" → black…); the rule of
  tincture holds (a metal charge on a colour, a colour on a metal; a split field pairs a metal and a colour).
- **AI pictures: NOT done, on purpose.** A true AI-painted banner would cost money (fal.ai is for characters only, and any
  paid call is the owner's decision). `BANNER_AI` in js/banner.js is the marked hook (`enabled: false`); the lead should
  ask the owner whether he wants one and which service.
- **Factions** (`data/factions.json`): Redmarch Company (lion), Ashford Wardens (stag), Brightwater League (ship), Calder
  Crown (crown), Stonehollow Clans (anvil), Frostpine Watch (pine) — banner, colours, cape and (for three) a tabard each.
  `soldierSets`: Highmoor, Stonereach, Bulwark, Ironlink, Nightjar + the shield each carries.

### Banners → Oathwild (step 1 DONE 2026-12-03: saved with the hero, drawn on heroes in the world; steps 2-6 open)
1. **Save it** (done — WORKFLOW §2e "The games save it"; the banner travels as its short code in the look): Oathwild's saved look becomes a Tabard preset v2 through its adapter (`prototypes/oathwild/js/game/tabard-look.js`,
   `migratePreset` / `resolvePreset`); `resolvePreset` already returns `banner` and `bannerOn` — pass them to
   `createTabard({ …, banner: r.banner, bannerOn: r.bannerOn })` for the player and for other players (the banner travels in the
   look JSON; its short code `encodeBanner(b)` is ~40–120 characters if the netcode wants it smaller).
2. **Edit it**: open the editor from Oathwild's character screen as its own screen (a "Banner" button), or link to
   `avatar-3d/tabard/index.html?tab=banner` while the game has no editor — both read and write the same saved look
   (`localStorage 'tabard.look'` on this page; Oathwild keeps its own save and hands the preset in).
3. **NPC soldiers**: `const s = await factionSoldier('redmarch', 'highmoor'); createTabard({ body, items: s.items, banner: s.banner })`
   (js/heraldry.js). Map Oathwild's factions / guards to faction ids in Oathwild data, not here. A town guard: its town's banner,
   e.g. `equipBanner(npc, 'Brightwater League')` or `equipBanner(npc, generateBanner(townName))`.
4. **Guild / party banners**: any words → `generateBanner`, or a player-made one shared by code.
5. **Costs**: one shader for every branded item (no rebuild when a banner changes), a 256-px-wide banner picture per item kind
   and banner (cached, at most 96), no extra draw calls.
6. **Test** in Oathwild: a saved look with a banner round-trips its save; a guard spawned by `factionSoldier` wears the
   banner (`actor.banner`); one browser look on desktop and phone.

## Show helmet, cape, face cover (2026-12-03, checklist F12)

Three display switches, part of the look (preset **v3**: `showHelm`, `showCape` default true, `faceOpen` default false;
v1 / v2 looks load with everything shown and covers closed). The gear stays worn when hidden — only its model is left off.

- `createTabard({ …, showHelm, showCape, faceOpen })`, and live: `t.setDisplay({ showHelm, showCape, faceOpen })` (any of
  them; no rebuild, like `setBanner`). `t.display` reads them; `t.faceCover` says what the worn headpiece has.
- **Helmet hidden**: nothing is attached on the head and the hair layer draws as with no hat (`hair.js` under-hat rules
  skipped). **Cape hidden**: the cape is not attached at all, so its cloth sheet is not run either.
- **Face covers** (`data/item-traits.json` `faceCovers`, keyed by prop; a faction reskin uses its source's entry): at load
  the moving part is split off the prop's own mesh (same painting, no new model) and hung on a hinge, so opening is a turn
  or a move of that piece. `part` picks the triangles (`front`: the separate piece reaching furthest forward; `below` +
  `within`: a cut of one shell; `all`); `open` turns it about the side-to-side axis through `hinge` (visors) or moves and
  narrows it (masks); `hole` hides the part of the shell under a visor while it is up.

| Headpiece | Cover | Open |
|---|---|---|
| Highmoor Sallet (+ 6 faction sallets) | visor | the front of the bowl below the brow ridge tips up 54° over the forehead |
| Ironjaw Visored Helm, Blackthorn Bascinet | visor | the snouted visor swings up 78° on its side bolts; the shell over the face is left off |
| Nightjar Mask, Crimson, Black (bandana + mask), Nightjar Face Mask | mask | the kerchief slides down 9 cm onto the neck, narrowed to fit it |
| Bulwark, Gullwing, Ramhorn Greathelms, Stormvane Great Helm | fixed | stays shut (the switch is shown but off) |
| every other headpiece | none | the face is already open |

Check: `node avatar-3d/tabard/tests/qa-face-covers.mjs [ids…]` → `shots/face-covers/sheet_<body>.png`.
Games: Oathwild and Wyrmroad have the three switches in Settings, saved with the hero's look (see their READMEs).

## Dressing panel (2026-12-03, checklist F13)

Every long list folds into a section: its name, the current pick (with a material tag on armour), how many there are.
Tap to open it; on a phone one section is open at a time. **Gear** has a material filter (All / Cloth / Leather / Mail /
Plate — over the outfits and the armour slots; weapons, capes and hair are not filtered; what you wear now always stays in
its list) and **Find by name** (sections without a match hide, the ones with one open). The two hands have a weapon-kind
row (Swords, Axes and maces, Bows…, from `anims-catalog.js weaponKind`). The Armour sets, Banner and Factions tabs fold
their long lists the same way (open on a wide screen, folded on a phone). A controller reaches section headers too.
Links: `?mat=plate`, `?q=sallet`, `?open=outfit,head,motion`, `?helm=0&cape=0&face=1` (with every older parameter).
Materials: an item's own `material`, else `data/item-traits.json` (rules in its `_doc`); every armour piece has one
(`tests/preset.test.js`).
**Pause / Play** (2026-12-05, Oathwild #268 add-on — a friend: "it kinda bounces a lot and distracting"): a round button
at the stage's top right holds every character's pose (the `T.__freeze` hold tests use); turn and zoom still work;
`?pause=1` starts paused. Oathwild's creator and wardrobe have the same toggle.

## Round G — face, hair, portraits (2026-12-03, owner feedback G8, G14, G12)

**Mouth and beards (G8).** The owner: from the side the man's mouth looked like a moustache, and beards left a bare
spot under the nose. Measured on the head itself (the face layer lit and drawn into its own texture square): the man's
lips meet at v 0.736 of the face picture, but the painting had its lip line at 0.698 — 1.2 cm higher, on the front of
the upper lip. `tools/mouth_fit.py` moves the painted mouth down onto the lips (the strip under the nose becomes bare
skin); `tools/head_clean.py` runs it whenever the face is rebuilt. The lip landmarks in `models/<body>_face.json` were
wrong on both bodies too (the groove search found the upper lip's front); `tb_face.py` now writes the measured ones. The
woman's painted mouth already sat on her lips (1 mm off), so her picture is unchanged. Beards (`js/face.js`): the top
edge runs under each nostril and round the sides of the nose, so there is no bare band; the lips are cut out by their own
shape; the goatee is a moustache joined round the mouth corners to a rounded chin patch. Look: `shots/face-fix/before.png`
and `after.png` (every beard, five skin tones, the woman in three; `node avatar-3d/tabard/tests/qa-face-shots.mjs`).

**Hair (G14).** 10 new styles: Warrior's long braid, Side-shaved braid, Wild mane, Elven long, Twin braids, Crown braid,
Ridge mohawk, Flowing waves, Short spiky, Warrior's topknot. Built like the others (data/hair.json pieces), plus one new
piece, `strip`: a braid lying on the scalp along a path of head angles (`closed` = a ring, the crown braid). Every style
has a `group` — masculine, feminine or neutral — and the dressing room lists Hair in those three groups; any style fits
either body. Under hats: `qa-hair.mjs` hats check is all clear for every new style under every helmet and hat on both
bodies; braids and long hair swing like the old long styles. Look: `shots/hair-g/hair_male.png`, `hair_female.png`,
`under_hats.png`. (`QA_STYLES=a,b` makes qa-hair do only those.)

**Portraits (G12).** `js/portrait.js` draws a character into a picture frame with a fixed light set (warm key from the
upper left, cool rim from behind, soft fill — Larkfield's talk-portrait lights, without its pixel-art pass). It frames
from the real pose: the head's own vertices, the helmet and hair, the shoulder guards — measured across the picture, so
crests, horns, wings and wide pauldrons stay inside; spare room goes to the chest, not the sky. Presets: **dialog**
(300 × 380, head and shoulders, gilded frame), **party** (128 × 128, head, round frame), **nameplate** (260 × 76, face,
plate frame); every value can be overridden (`yaw`, `tilt`, `fov`, `zoom`, `crop`, `frame`, `w`, `h`, `scale`,
`background`). A game passes its own renderer (no second WebGL context) and a Tabard character, or a saved look:

```js
import { createPortraitRig, renderPortrait } from '../../avatar-3d/tabard/js/portrait.js';
const rig = createPortraitRig({ THREE, renderer });             // once
const pic = rig.render(hero.tabard, { preset: 'dialog' });      // a <canvas>; drawImage it or use toDataURL()
const tag = await renderPortrait(savedLook, { preset: 'nameplate', THREE, renderer });
```

The **Avatar** tab (`?tab=avatar`) shows the chosen size large with the other two beside it; Turn, Tilt, Lens, Zoom,
Crop and Frame fine-tune it; the Outfit and Helmet steppers walk every set (or your saved look) and every helmet;
**Every set** lays all sets out in the chosen size to spot a bad crop; **Save picture** downloads it. Since P1 the
**Face** card picks an expression and the mouth (README "Polish round P1"). Test: `tests/avatar.spec.js`. Shots:
`shots/avatar-tab/` (`node avatar-3d/tabard/tests/qa-avatar-shots.mjs`: every set, dialog for both bodies and party,
plus the tab on desktop and phone).

## Polish round P1 (2026-12-03 night: off-hand weapons, walk, faces, look-alike sets)

**Off-hand weapons (P1a).** `loadTabardData` adds an item `off:<id>` (slot `offhand`, `offOf: <id>`) for every main-hand
sword, dagger, axe or mace that is one-handed (`canOffhand`: not Massive, not `noDualWield`, not held as a pole; fal items
too). `attach()` seats it with `offhandSockets`: the right-hand socket S mirrored into the left hand,
`L = Bl⁻¹ · Mx · Br · S · F · Rc` — Br / Bl the hands' rest frames (mirror images, so the handle sits in the left fist
exactly as in the right), Mx the left-right mirror, F a flip of the item's thinnest axis (so the model is not turned
inside out; a blade's edge and an axe's bit come out as the mirror image), Rc a turn about the grip point that makes it
stand as the mirror image of the right hand's weapon in the library idle (the idle turns the left wrist differently; a
plain mirror laid the blade across the chest). `data/grip-fit.json <body>.offhand` can move it further (none needed).
The dual clips (`dual`, `dualR`, `dualL`, `crossSlash`, `offSlash`, `offThrust`, `dualStab*`, `dualFlurry`) aim it like the
main one; with two real blades a blade pointing straight down is tipped forward and out (Chibi hangs both along the
shins), the fists and pommels are kept off the trunk, thighs and head. An axe or mace in the off hand gets the dual cuts
too. `x.offhandCopy()` (the old mirrored copy) stays for a game with no off-hand item. Checks: qa-grip includes the 13
Tabard off-hand blades + the fal one-handers (idle + dual: ≤ 0.5 cm), qa-held-poke five blades (idle / walk / run /
attack / dual: under 10 % of the blade inside the body — the cross cuts bring the off hand's hilt against the chest or
neck for a moment, Dunewind 9.8 % at worst). Games: Oathwild `gear.js tabardItems` (OFF_WEAPON), Wyrmroad `hd-models.json
heroes.offhand` (the Duelist's knife).

**Walk (P1b).** `js/anims-walk.js` (`WALK`), built like the run: planned on the ground at 1.45 m/s (man's leg, scaled per
body), cycle 1.08 s, the foot down 61 % of the time; heel strike 17° toes-up, flat, then over the ball to 48° heel-up
(was 38°), the toes staying down through the first part of the swing (report 321: the foot used to swing up flat);
hips highest over the standing leg (±1.9 cm), sway over it, turn 7° toward the forward leg and drop 4° on the swing side;
chest turns 6° the other way; arms swing ±24° from the shoulder, held 15° out from the trunk, elbows bending as they come
forward. `walk` is the new one once `addAnims` is on (`walkOld` = the library's); `x.walkSpeed` = its planned speed on
this body. Foot slide (tests/anim-round.mjs slide): **0.25 / 0.37 cm a step (man), 0.46 / 0.57 (woman)** vs the library
walk's 4.71 / 4.08 and 3.34 / 2.05. Hip bob 3.8 cm. Games: rate = ground speed / `walkSpeed` (0.5–1.7×); faster than 1.7×
(~2.5 m/s) a hero jogs with the new run instead (Wyrmroad's hero walk is 4.2 m/s, so its heroes now jog when moving at
walking pace; Oathwild walks up to 2.5 m/s). Pictures `shots/walk-p1b/{old,new}_{back,side}.png` (back = Oathwild's camera).

**Face expressions (P1c).** `EXPRESSIONS` in js/face.js: neutral, smile, angry, surprised, sad, closed. The face's own
painting is untouched (it stays shared between characters who look alike); an expression is drawn on two small
see-through patches over it — brows and mouth — cut from the face layer's own triangles (same bone weights, drawn just in
front), each with its own small canvas started from a copy of the face's pixels there, so the edge fades in without a seam.
Brows move by expression (raised, knit, inner ends up); the mouth is redrawn (smile with smile lines, frown, sad, an open
"o"), the painted lips covered with the skin round them first, the beard and face marks redrawn over it. The eyes use
the 3D lids (eased). Talking: `t.setTalking(true)` (or `setExpression(name, { talk: true })`) opens and closes the mouth
in syllable-sized steps. Nothing is made until a face first shows an expression (then ~0.5 MB of small pictures and a
repaint of the face once). Portraits: `rig.render(t, { expression, mouthOpen })` — for that picture only. Emotes:
`EMOTE_FACE` in anims-extra. Avatar tab: **Face** card (expression + mouth: closed / half / open / talking). Close-ups
`shots/expressions/` (`node avatar-3d/tabard/tests/qa-expression-shots.mjs`: every beard, both bodies, plus
`portraits.png`). Weak: the open mouth is painted (no jaw drop in the mesh), so from below or the side it reads thin.

**Look-alike sets (P1d).** `data/set-recolours.json` + `$PY tools/faction_tint.py recolours` (the faction recolour, new
files `<outfit>_<suffix>` / `props/<prop>_<suffix>.glb`, socket rows copied) + `node tools/set-recolour.mjs` (points the set
at them; an item only that set wears keeps its id with `recolouredFrom` = the old values, a shared one gets a copy — the
pilgrim's `hood_pilgrim`, so Oathwild's blue Wanderer's Hood is unchanged). Line-ups at game distance:
`shots/lookalike/lineup_{front34,back,side}.png` (`tests/qa-lookalike-shots.mjs`). Weak: Ironjaw's boot cuffs still catch the
light paler than its body from the front.

## Civilian clothing tiers (2026-12-08, owner O20)

Owner: "more civilian clothing, casual style of various levels … tiers of better and more decorative styles. They can be
used as clothes or for npcs." Five tiers, each clearly richer than the last — our own names and look:

| Tier | Look | Outfit value | Extras dressFor adds by chance |
|---|---|---|---|
| 1 Plain | homespun, undyed, patched, foot-wraps | 6 | rope belt, coif / straw hat / ragged hood, homespun cloak |
| 2 Common | dyed wool and linen, a woven trim | 24 | leather belt, headscarf / chaperon / felt hat / hoods, neck kerchief, town cloaks |
| 3 Fine | better cloth, embroidered hems, buttons | 90 | silk sash, feathered felt hat, kerchief |
| 4 Rich | velvet and brocade, gold trim, slashed sleeves | 360 | gilt belt, gold chain, jewelled velvet beret, courtly short cape |
| 5 Splendid | silk, heavy gold embroidery, fur, gems | 1500 | jewelled belt, jewelled chain or fur collar, tall jewelled hat / silk turban, fur-trimmed mantle |

- **Every outfit has a tier** (`data/trades.json` `tier` + `value`; the O6 town and trade outfits too — a vagabond, a sailor
  and the undyed linen are Plain, the everyday tunics and kirtles Common, the merchant and the doublet Fine, the nobles Rich)
  and every piece a `tier` + `value` (`data/items.json`; a piece is its slot's share of the outfit: chest 45 %, legs 22 %,
  feet 15 %, hat 12 %, hands / belt 6 %; the extras carry their own). Games can use them as loot or vendor stock;
  `tiers.vendors` names four clothes shops (rag-and-bone stall, clothier, tailor, court outfitter) with their tiers and markup.
- **16 new outfits** (`civ_*`, category `civil`, 3+ colours each): 14 new paintings — Homespun tunic, Undyed linen shift,
  Dyed tunic with a woven trim, Dyed wool dress, Buttoned frock coat, Embroidered shirt and waistcoat, Embroidered gown,
  Brocade doublet, Velvet long coat, Velvet gown, Gold-embroidered silk doublet, Cloth-of-gold doublet, Embroidered silk
  gown, Fur-trimmed state robe — and 2 recolours (Sackcloth tunic, Undyed smock). Each painting has its design guide
  (`data/guides/civ_*.json`).
- **Painted now (cheap fal image model, US$2.93 of a US$3 cap, tag `tabard-o20-paint`)**: on both bodies Homespun tunic,
  Dyed tunic, Brocade doublet, Silk doublet, Cloth-of-gold doublet + the 4 hats; on one body so far the Frock coat and the
  Embroidered waistcoat (woman), the Velvet long coat and the State robe (man). **Painted by Codex 2026-12-10 (O21, all finished)** — was queued:
  `tools/o20-codex-queue.sh` — the other body of those four, the five gowns / dresses, the four neck pieces. Until then an
  outfit missing a body is `wip` (games and the tab skip it), so Rich and Splendid have 2 finished outfits a body today and
  4-5 after the queue.
- **New pieces**: hats (Feathered felt hat, Jewelled velvet beret, Tall jewelled hat, Silk turban with a jewel — the `cap`
  shape with existing parts, 0 mm through either head, eyes clear, 0 mesh faults), neck pieces (Neck kerchief, Gold chain,
  Jewelled chain, Fur collar — the `scarf` shape with the new `rings` / `grow`: clay built, painting queued), belts (Rope belt,
  Silk sash, Gilt belt, Jewelled belt) and capes (Courtly short cape, Fur-trimmed mantle, Homespun hooded cloak) — the belts
  and capes are recoloured copies of painted ones with the right parts (pilgrim rope, silk sash, gold-studded war belts, the
  lion-buckle belt; the mantles, the hooded cloak).
- **NPCs by wealth** (`js/trades.js`): `dressFor(npc, W, I, { wealth })` — a number 1-5, a word (`beggar`, `poor`, `common`,
  `villager`, `artisan`, `merchant`, `wealthy`, `noble`, `lord`, `royal` …) or `'auto'` (the Schedule Kit job / resident role
  → tier, `tiers.roles`; residents wobble one step up or down by seed, `tiers.spread`). The person's own list is narrowed to
  that tier; nothing fits → the tier's town / civil clothes (from Rich up the nobles' outfits too); none finished yet → the
  nearest tier. A job keeps its work clothes under 'auto'. Then the tier's extras (`tiers.extras`, each slot by its chance).
  It also returns `tier` and `value`. Exported helpers: `tierFor`, `tierOutfits`, `addExtras`.
- **Games**: Oathwild's wardrobe lists the town clothes by tier ("Fine · Buttoned frock coat"), a named person may carry
  `body.wealth`, and `clothierStock(W, kind)` (js/game/npc-dress.js) lists what a clothes shop would sell with prices (no
  Oathwild shop sells clothes yet — the data and helper are ready); Deepmark's townsfolk dress with `wealth: 'auto'`.
- **Page**: tab **Clothing tiers** (`js/tiers-page.js`): all tiers side by side on both bodies, one tier, one outfit (colours,
  extras on / off, pieces with values); the Crowd test has **Townsfolk by wealth**.
- **Sheets**: `node avatar-3d/tabard/tests/tiers-shots.mjs [ladder|lineup|colours|close|crowd|look]` → `shots/clothing-tiers/`.
- How the cheap model was gated (it often handed one figure back unpainted): WORKFLOW §2aj.
- **Checks (2026-12-08)**: qa.sh ALL PASS — hair under every hat ALL CLEAR, beards 2,954 cases clear, belts on the painted
  waistline 174/174 (the new outfits included), meshClean 608 props, grip 326/326; the combo sweep's ceilings were rewritten
  from the full run (the new capes are recolours of the Marigold mantle and the Greywatch cloak — same meshes, same per-combo
  rate — and took over those shapes' rows; without them every class was under the O19 ceilings). Tabard unit 113/113, page
  tests 20/20, WebKit iPhone: dressing room and the Clothing tiers tab load clean (`tests/tiers-webkit.mjs`). Crowd of 60 by
  wealth (12 a tier): 17.6 ms a frame, dressed in 9.1 s (`shots/clothing-tiers/crowd.json`).

## Town & trades wardrobe (2026-12-04, owner O6)

Owner: "Let's generate more regular clothing for NPCs or for the player and a variety of professions; some can just be
reskins." Tab **Town & trades** (`?tab=trades`): both bodies side by side, a **Who wears it** filter (every Schedule Kit job
and resident role), the outfit, its colours, hat / hand tool / cloak swaps, a few work clips. Town outfits stay out of the
dressing room's armour Outfit list (like the farm ones); their pieces are in the slot lists like any gear. How it is made:
WORKFLOW §2w (`tools/trades-wardrobe.mjs` + `tools/trades_dye.py`).

**23 professions** (category `trade`; *new painting* or recoloured from an existing one):
| Outfit | Made | Headwear | In the hands | Dresses (Schedule Kit) |
|---|---|---|---|---|
| Blacksmith — leather apron, rolled sleeves | new | leather skullcap | smith's hammer | smith, mechanic, forge |
| Baker — white apron, flour | new | tall baker's cap | rolling pin | bakery / mill shopkeepers |
| Cook — russet tunic, half apron | new | red kerchief | ladle | innkeeper, kitchen |
| Innkeeper — striped shirt, red apron | recolour of the farm apron outfit | red kerchief | — | innkeeper, inn / tavern |
| Merchant — teal doublet, silk sash | new | feathered hat | ledger (off hand) | trader, shopkeeper, market |
| Noble (doublet) / Noble (gown) | new ×2 | velvet beret | — | manor / hall / keep, elders |
| Priest — cream and gold vestments | recolour of the Sunmantle robe | silk skullcap | holy book | priest, chapel |
| Monk — brown habit | recolour of the Pilgrim wool robe | pilgrim hood | book | priest, abbey |
| Scholar — black gown | new | scholar's cap | quill + book | clerk, library / school |
| Herbalist — green smock | recolour of the gardener's smock | headscarf | herb basket | healer, apothecary / garden |
| Bard — parti-coloured doublet and hose | new | minstrel's cap | lute (held across the chest; plays it: `lutePlay`) | theatre, inn |
| Sailor — canvas shirt, tarred breeches | new | knitted cap | — | dock, harbour |
| Fisher — navy knit sweater | recolour of the cable-knit sweater | knitted cap (sea green) | landing net | fish stalls, river, labourers |
| Miner — dusty tunic, padded trousers | new | miner's cap | pickaxe + lantern | mine / quarry, labourers |
| Hunter — green tunic, leather jerkin | new | fur cap | longbow + quiver | lodge / tannery |
| Woodcutter — rust check shirt | recolour of the plaid flannel | wool beanie | wood axe | carpenter, sawmill, labourers |
| Stablehand — shirt and braces | recolour of the farm braces outfit | flat cap | pitchfork | groom, stable / barn |
| Tailor — plum waistcoat | recolour of the tweed waistcoat | reading glasses | shears | tailor / draper shopkeepers |
| Shepherd — oat jerkin | recolour of the canvas jerkin | straw hat | crook | farmer, pasture, labourers |
| Town guard — gambeson + town surcoat | new | kettle helm | spear | guard, watch, gate / tower |
| Courier — sky-blue riding tunic, satchel strap | new | courier's cap | sealed letter | post / notice |
| Vagabond — patched rags | new | ragged hood (recolour) | walking stick | labourers, alleys |

**14 town outfits** (category `town`): new — Belted wool tunic, Laced kirtle, Blouse bodice and skirt, Quilted doublet,
Travelling coat, Linen smock dress, Laced shirt and vest, Fur-trimmed winter tunic; recoloured — Linen shirt and trousers
(farm linen), Wool work dress (farm work dress), Feast-day dress (Sunday dress), Canvas jerkin, Plain wool robe (Wanderer
robe), Gardener's smock. **New hats**: linen coif, headscarf, felt hat, rolled chaperon (+ the 12 trade hats);
**recolours**: green / russet wool hoods, brown / blue hooded cloaks, grey felt hat, red headscarf. Children: the Tabard bodies
are adult only, so there are no child outfits — the Schedule Kit's children wear the simpler town clothes.
**Colours**: every outfit has 1–3 colours made ahead (`<piece>_<colour>`; the dye test's recolour, data/dye.json names) so a
crowd doesn't look cloned. **Dressing townsfolk** — `js/trades.js dressFor(npc, W, D.items, { sex })`: job → word in the work
place → resident role, one outfit and colour by the person's seed (schedulekit/README "Clothes by job"). Splat Town and
Oathwild's townsfolk use it; the crowd test has **Townsfolk by job** (`?tab=crowd&outfits=town&n=100`).
**A job per trade** (O14a, 2026-12-06): besides the Schedule Kit jobs, every profession has its own job id a game can give a
named person — blacksmith, baker, miller, cook, merchant, noble, scholar, mage, bard, minstrel, sailor, miner, hunter,
courier, vagabond, monk, herbalist, fisher, woodcutter, stablemaster, tailor, weaver, shepherd (`data/trades.json`
dress.jobs). `dressFor(npc, W, I, { outfit })` wears a hand-picked outfit (colour and hat still by seed);
`outfitItems(id, W, I, { colour, hat, tools })` gives one outfit's pieces chosen by hand (a player's town clothes:
hat `true` = its own, `false` = none, or any head item id). Oathwild uses both (its README "Town clothes").
Sheets: `shots/trades/` — `trades_*.png` / `town_*.png` (both bodies, front and back), `colours_*.png`, `hats.png`,
`tools.png`, `crowd_town.png` + `crowd.json`, `page_*.png`.

## Polish round P3 (2026-12-04, from the O5 / O6 weak spots)

- **Lute**: held by its body across the chest, the left hand on the neck (its own idle, `luteIdle`), and a playing loop
  **Play the lute** (`lutePlay`: strums, the fingers move along the neck, the head tips toward them, a little sway) — the
  bard's work clip (`TOOL_CLIPS.lute`), an emote, a chip on the Town & trades tab. Repainted (Codex).
- **Small tools readable at game distance**: quill 1.7x, shears 1.5x, sealed letter 1.6x (same paintings).
- **Colours**: the wool work dress's white flower smears are gone from the skirt (print kept, softer, on the bodice) and
  its green toned down; the green / russet wool hoods toned down; the linen trousers are the same grey on both bodies.
- **Duskhound** pelt cap ears are broad furry hound ears now (were little red horns); **Lanternwick** mantle sits 14°
  less tipped (34° instead of 48°, 10 % smaller — poke in the attack 11.5 % man / 9.2 % woman, was 14.7 / 9.9);
  **Ironoak** greave tops are as dark as the blackened legs.
- **Boot cuffs with a strap** rebuild clean now (they gave stacked faces); `tests/qa-rebuild.mjs` (in qa.sh) checks it.
- **Townsfolk variety**: no outfit, hat or outfit + colour crowds a town any more (linen coif and the rust tunic were
  everywhere): role picks weighted, shopkeepers / traders also in town clothes. Schedule Kit test: 100 people, 4 town
  kinds x 3 seeds, no outfit or hat over 15 %.
Shots: `shots/polish-p3/` (`*_before.png` / `*_after.png`, `a_lute_*.png`). How: WORKFLOW §2x.

## Farm & town wardrobe (2026-12-03, checklist item 10 = Larkfield round-2 T3 / T4 / T5 / T7)

Everyday clothes for Larkfield (the farm game; owner: "somewhat modern but before cell phones … no armor or weapons"),
made usable by any game. Tab **Farm & town** (`?tab=farm`): both bodies side by side, outfits, hat, glasses, scarf, belt or
seed bag, a tool and its tier, the clips, and the dye test's colours. The farm outfits stay out of the dressing room's
armour Outfit list (`sets.<id>.category: 'farm'`); their pieces are in the slot lists like any gear. How it is made:
WORKFLOW §2u (`tools/farm-wardrobe.mjs` holds it all).

**20 outfits** (one Codex painting per body each, in a farm style: the same painterly look, 1970s country clothes):
Linen work shirt · Canvas jerkin · Bib overalls · Plaid flannel shirt · Cable-knit sweater · Wool cardigan · Work dress ·
Striped shirt and apron · Denim jacket · Waxed field jacket · Quilted gilet · Gardener's smock · Tweed waistcoat · Sunday
dress · Shirt and braces · Ranch shirt · Striped tee and shorts · Work coveralls, and the weather wear **Rain slicker**
(with green wellies) and **Winter coat** (knitted mittens). Each gives its pieces (shirt / coat, trousers, boots or shoes,
gloves where it has them): 60 pieces. Effects for the game are noted on the pieces (`effect: 'rain' | 'mud' | 'cold'`;
the game decides the numbers). Dresses use the robe swap-in piece.
**Hats** Straw hat · Flat cap · Sun hat · Wool beanie · Wide-brim hat. **Glasses** Round · Square · Reading (half-moon) —
their own slot (`eyes`), worn with any hat. **Scarf** a knitted scarf (slot `neck`). **Belts** Leather work belt · Tool belt ·
Rancher's belt, and the **Seed bag** (a canvas bag on a waist strap). **Cuffs**: a flared cuff on the leather work gloves,
the rim of the wellies.
**Tools** (main hand, hand-sized): Hoe · Watering can · Wood axe · Splitting maul · Scythe · Fishing rod, each in **four
tiers** — basic (as painted), copper, iron, gold (the metal recoloured; the rod's cane) — `tool_<t>` and `tool_<t>_<tier>`.
Standing, the hoe, axe, scythe and rod are planted at the side, the maul held low in both hands, the can hangs from the
hand. Carried while walking they stand up (fix: the pole hold now also runs under the new walk — it only looked for the
library walk, so staffs and spears were carried level like lances too).
**Clips** (Motion card → "Farm & home clips", and the tab's Clips list; a tool clip puts its tool in the hand):
Hoe the ground · Water the crops · Chop a tree · Split a log · Mow with a scythe · Cast the rod · Wait with the rod ·
Reel in (+ the older Show the catch, Chop wood) · Carry a crate (standing / walking) · Carry a sack (standing / walking) ·
Eat · Eat at the table · Read · Read in a chair · Sit in a chair (the library sit). Games: `attacksFor('tool_hoe')` →
`['hoeChop']`, `stanceFor` → the planted idle.
**Engine (T1)**: `boxes` on an item — the body areas it paints instead of its slot's (a sweater its own sleeves to the wrist,
gloves only the hands, low shoes only the feet under long trousers); borrowed boxes paint first, so armour gauntlets and tall
boots still win theirs. That is the only engine item the clothes needed; see the Larkfield checklist T1 / T2 lines.
Sheets: `shots/farm-wardrobe/` — `outfits_*.png` (both bodies, front and back), `extras_1.png`, `tools_*.png`,
`clip_<name>.png` + `clips_all.png`, `dye_test.png`, `page_desktop.png` / `page_phone.png`.

### Dye test (T7)
Owner: "idk about dye, will it work well". Three outfits — Plaid flannel shirt (a two-colour plaid), Wool cardigan (knit
next to a cream blouse collar and grey trousers), Rain slicker (one shiny colour with metal snaps) — tried two ways with
ONE recolour (OKLab: the cloth's colour lands on the dye, every pixel keeps its painted light and shade; js/dye.js =
tools/dye_test.py), 16 named dyes in data/dye.json, 3 colours each:
(a) **dye at load** — a grey mask per painting (`models/<body>/<outfit>_dye.png`, half size) says which pixels are the
cloth; the browser recolours the painting when the character loads (`dyeOutfit()`); (b) **colours made ahead** — the same
recolour saved as its own painting per colour (`<outfit>_<dye>.webp`, items `<piece>_<dye>`). Plus one colour **painted by
Codex** as a new outfit (green flannel) for the quality comparison. Sheet: `shots/farm-wardrobe/dye_test.png`; numbers:
`dye_numbers.json`.

| | (a) dye at load (mask) | (b) colours made ahead |
|---|---|---|
| Files | one mask per outfit per body: 46–52 KB (≈ 100 KB an outfit, every one of the 16 dyes) | 110–120 KB per colour per body (16 dyes ≈ 3.7 MB an outfit; 40 cloth outfits ≈ 150 MB) |
| Memory | the worn painting as usual (one 1024² picture, 4 MB, while composing) + ~8 MB for ~0.25 s while dyeing (mask + work canvas), then freed | the same 4 MB, nothing extra |
| Load time (this PC, Chrome) | 115–134 ms per body per dyed outfit (+ 106–131 ms WebP encode in the test hook only — handing the canvas straight to the paint step skips it); a phone ≈ 3–4× → ~0.4–0.5 s, once per look (shared paints reuse it) | a download + decode like any outfit, no extra work |
| Quality | the same pixels as (b) when the mask is right | the same as (a); a colour can be checked or fixed by hand one by one |
| Codex-painted colour | — | best-looking cloth, but the colour drifts (asked forest green, got olive) and the plaid lands differently; 2 paintings per colour |

What went wrong on the way and is fixed in the mask maker (each one a rule now): the first masks stopped at the waist — a
shirt's tail and a coat's skirt are painted in the legs' boxes, so a red band of plaid stayed at the hips (masks now cover
the hips and thighs, trousers stay out by colour); picking colour clusters per body caught the woman's grey trousers and
missed patches of her slicker (now per pixel: hue near the cloth's and at least ~40 % of its colourfulness; dark pixels
— a plaid's black squares — only where the cloth surrounds them); metal snaps and an open collar's neck skin were tinted
(grey metal and anything matching the skin painting are never dyed). After those, (a) and (b) look the same on all
three outfits and both bodies, and a dark dye on a plaid keeps its pattern.

**Decision (2026-12-04): dye at load with masks (a)** for plain-coloured cloth pieces — every one of the 16 dyes on every
dyeable piece for ~100 KB an outfit instead of ~3.7 MB, ~0.1 s per character on a PC. Each dyeable piece gets its mask
from `tools/dye_test.py` and ONE look at its dye sheet on both bodies before it ships; a piece whose mask fails that look
(busy prints like the work dress, near-black cloth) is "can't be dyed" or gets 2–3 colours made ahead (b) with the same
tool. Still to build for the game (Larkfield C14): the dye in the look preset (`dyes: { slot: dyeId }`) and the recolour
inside the paint step (js/tabard.js composePaint, cached with the shared paint) instead of the test page's picture URL.

## Art review (2026-12-03)

An artist reviews the characters in Blender and Photoshop: `node tools/review-kit.mjs` builds a zip under 5 MB (both
bodies, the Highmoor plate warrior with the Highland Claymore, PNG paintings, a ready `warrior.blend`, a manifest of
sha1s, a README for him) into `review-kit/`; the page **`review/`** (live: games.radgh.com/playground/avatar-3d/tabard/review/)
takes his returned zip in the browser — nothing uploaded — and shows each changed texture beside the original (changes,
wipe), mesh counts and bone checks, and two characters side by side with his files swapped in (`createTabard({
assetOverrides: { 'models/props/<id>.glb' | 'models/<body>/<outfit>.webp' | 'models/<body>.glb': url } })`, changed
pieces glowing). `node tools/review-import.mjs <zip>` puts his files back as WebP / embedded paintings on the
`art-review` branch, keeps them in `ref/handpainted/` (`--reapply` after any rebuild, which would otherwise re-bake over
them) and runs qa.sh. All of it: `review/README.md`.

**Sending through games.radgh.com:** signed in with a games.radgh.com account, the artist presses **Send to the owner**
on the review page (a note, how to credit him: a name, an optional GitHub name, public or not). The server keeps only
files that changed and that he has not sent before; the owner approves or rejects on the admin page (**Art
submissions** tab, "Open in the compare page"); `node tools/review-import.mjs --approved` on the `art-review` branch pulls
approved sends over ssh and commits each with the artist as the author.

### Art credits

Approved sends whose artists agreed to be named (also on the review page, from `data/art-credits.json`):

<!-- art-credits:start -->
None yet.
<!-- art-credits:end -->

## Mesh and UV cleanup (pilot, 2026-12-03, checklist G21)

**Why.** The artist who looked at the review kit in Blender: changing texture filtering changes nothing, so the texture
itself is the problem; the Highmoor helmet's halves are split over several places on the texture and its triangles are
a mishmash; the Highmoor pauldron has two layers of mesh squashed on top of each other (a triangle pattern, flicker).
He was right on all three. The cause: every prop's UVs came from Blender's automatic "smart project" (dozens of small
islands cut wherever the angle changes), poles were closed with fans of thin triangles, and the pauldron lames were
thickened along the arm's outward direction, which lies inside the plate where the lame runs in from the rim — so its
two faces landed on top of each other.

**What changed (pilot: Highmoor sallet, Highmoor pauldron + its lames).** A clean build of each (`tb_prop.CLEAN`),
UV seams where an artist would cut, the painting moved onto the new layout by a bake, no repaint
(WORKFLOW §2s: `tests/qa-mesh.mjs`, `tools/blender/tb_relayout.py`, `data/relayout.json`). Faction copies re-tinted.

| | Sallet before | after | Pauldron before | after |
|---|---|---|---|---|
| Triangles | 404 | 452 | 722 (lames 560) | 648 (lames 456) |
| Quads in the clean model | — (triangles + fans) | 222 of 224 faces | — | 324 of 324 |
| UV islands | 28 | 7 (2 halves, visor, comb, brow, 2 caps) | 33 | 8 (dome, guard, 3 lames × outside / inside) |
| Texture used | 46 % | 59 % | 46 % | 50 % |
| Texel density (px per m, 512 texture) | 729 | 826 | 630 | 673 |
| Faces lying on another face (≤ 0.5 mm) | 4 | 0 | 153 (518 cm²) | 0 |
| Thin layers (0.5–1.5 mm) | 0 | 2 (the comb's back end crossing the crown, not lying on it) | 24 | 0 |
| Degenerate / sliver triangles | 0 / 0 | 0 / 0 | 10 / 2 | 0 / 0 |

The sallet's visor still splits and opens on both bodies (0 of 75 cover points in the head); the pauldron lames now
hang from the rim as one smooth curve onto the arm (a little less of a flared shelf than before). The painting of
the left and right halves of the sallet is close but not identical (left vs mirrored right paint view: mean 8.8 / 255,
7.5 % of pixels clearly differ; the front view's light is one-sided), so the halves are laid out straight, not mirrored
onto one picture. Mirroring is a next step for an artist's repaint. The pauldron uses `source: "project"` (its lame
texture came from the squashed lames, so it is projected afresh); the sallet uses the default transfer (same look).

Pictures: `shots/mesh-clean/` — `wire_<id>.jpg` (before above, after below, front / side / low), `wire_quads_<id>.jpg`
(after as the review kit's .blend shows it, quads), `wire_lames_highmoor.jpg`, `uv_<id>.jpg` (old | new UV layout on
the texture), `ingame_before.png` / `ingame_after.png` (both bodies, idle, attack, helmet, z-fight close-up),
`zfight_lames.jpg` (the close-up pair: the sawtooth on the lames is gone), `visor_after_<body>.png`.

**All props (`shots/mesh-clean/report.json`, 466 files, 217 different meshes).** 65 meshes have faces lying on top of each other facing opposite ways (3033 triangles), 43 have duplicate layers (994), 68 have thin layers (1615), 76 have slivers (1662), 3 have edges shared by 3+ faces (401); 182 degenerate triangles in all. The two cleaned props have none (`tools/qa.sh` key `meshClean`). Counted over every .glb on disk on 2026-12-03, including the G17 helper's new, not yet committed props.

| Worst (unique meshes) | Triangles | Flat | Stacked | Thin | Slivers | Broken edges | Islands |
|---|---|---|---|---|---|---|---|
| held_silver-longsword | 748 | 0 | 40 | 0 | 2 | 155 | 51 |
| pauldrons_stormvane | 722 | 231 | 114 | 14 | 4 | 0 | 27 |
| pauldrons_gullwing | 722 | 223 | 103 | 22 | 2 | 0 | 25 |
| pauldrons_stagherald | 722 | 223 | 103 | 22 | 2 | 0 | 25 |
| held_silver-rapier | 868 | 0 | 40 | 0 | 6 | 123 | 71 |
| held_sword | 684 | 0 | 40 | 0 | 2 | 123 | 51 |
| pauldrons_seawarden | 690 | 184 | 55 | 42 | 0 | 0 | 29 |
| wpn_tome_codex | 624 | 104 | 40 | 0 | 208 | 0 | 48 |
| pauldrons_crownwall | 754 | 141 | 32 | 14 | 0 | 0 | 33 |
| pauldrons_blackthorn | 834 | 126 | 27 | 24 | 2 | 0 | 55 |
| wpn_tome_chained | 1000 | 52 | 90 | 0 | 72 | 0 | 137 |
| pauldrons_banneret | 722 | 125 | 8 | 8 | 0 | 0 | 31 |

By kind: the **pauldron family** (25 meshes on `pauldron_bulwark`, 15 with the same squashed lames) is the worst and
the cheapest (the lame fix is already in `lame_skirt`, CLEAN path); **held items** (90) have the most slivers and broken
edges (pieces meeting at an edge shared by 3+ faces in `held_piece`); **boot cuffs, bracers, gauntlet cuffs** have thin
layers (the rolled lip of `thick_band` doubles back within 1.5 mm); belts have small duplicate layers (buckles / plates
on the band). UV islands: median 49 per prop.

**Rollout plan (owner decides after the pilot).** Order and effort (helper time; machine time is one Blender job at a
time, ~1–2 min per prop for build + relayout, then a faction re-tint and one `qa.sh` per batch):
1. Pauldrons (25 meshes): add each to `data/relayout.json` with `source: "project"` — the clean dome, lames and seams
   are generic. ~2 h incl. looks + qa.sh. Shapes with extra parts (fur, horn, roll, spikes, tassels, topcap, ridge)
   need seams on those parts: +1 h.
2. Helmets and hats (sallet done; helm_bulwark, helm_open, cap, hood, circlet, hat_wizard, mask — ~25 meshes): a CLEAN
   path per shape (quad caps, sunk parts, seams down the middle) — ~1 h per shape, ~1 day. Face covers: check each
   with `tests/qa-face-covers.mjs`.
3. Bands — belts, bracers, gauntlet + boot cuffs (~42): one CLEAN `thick_band` (lip without doubling back, a seam at the
   back and round the rims) covers most — ~½ day.
4. Held items, weapons, shields (~108): `held_piece` per piece kind (blade, guard, grip, pommel, head, haft) — seams and
   shared edges; ~1 day. Trimmed copies (`trimOf`) re-run `tb_trim.py`.
5. Capes and tabards (~5 shapes): the UV layout drives the banner fields (`brands.json` uv boxes are recomputed by the
   bake) — move them with care, re-check `tests/banner.test.js` — ~½ day.
In all ≈ 3–4 helper days plus ~8–10 h of serial Blender time. Every rebuilt prop keeps its paint sheet; no repaint.

**Weak spots.** The pilot meshes are a little different, not only cleaner: the lames are 3.5 mm plates (were 7 mm,
squashed) and hang straighter; the pauldron dome has 16 sides (was 12). The transfer bake resamples the old texture
once (a slight softening); a fresh paint sheet from the artist goes through the full chain and has no such loss. The
review kit's .blend joins the triangles back into quads on import; the game file stays triangles (glTF has no quads).

## Mesh and UV cleanup — every prop (rollout, 2026-12-04, checklist G21)

The pilot below went to every prop, in five phases (pauldrons, helmets and hats, belts / bracers / cuffs, held items,
capes and tabards), and became the default build step (owner 2026-12-04). What it does, per prop
(`tools/blender/tb_relayout.py`, WORKFLOW §2s and "Every new prop"):
- builds the prop again with `tb_prop.CLEAN = True`. Generic for every shape: `loft` / `tube` / `sweep` mark a UV seam along
  their length and round their caps; a path that comes back to its start (fur rolls, turbans) is one closed ring of tube,
  not two caps lying on each other; a tip ring under 2.5 mm becomes one point; long thin tubes get extra rings (no needle
  triangles); boxes are not cut into needles (`subdivided` is off); plates, buckles and pouches sink 4 mm into the band
  they sit on; a book's page block sinks into its covers. Per shape: see the phase notes below;
- tidies it (points closer than 0.05 mm joined, zero-size and repeated faces dropped; two pieces built end to end — a
  grip's cap on a blade's cap — the smaller end pushed 3 mm into the other; an end lying on another end facing the same
  way moved 1 mm behind it), cuts every closed piece with no seam into a front and a back half, unwraps, and falls back to
  a smart project only for a piece that would fold over itself;
- moves the painting across with a transfer bake (pauldrons with lames: the lames get a fresh projection, their old
  texture came from the squashed shape), exports, stamps the file. Copies (faction, set recolours, tints, trimmed
  two-handers) are made from the cleaned file.
`data/relayout.json` `optOut` lists the three see-through pieces (wayfarer + crimson capes, ponytail card: one UV piece
already, no faults; the transfer bake would drop their alpha).

| Phase | Props (copies) | With a mesh fault | Faces on each other (flat + stacked) | Slivers | Degenerate | Broken edges | UV pieces (avg) | Triangles |
|---|---|---|---|---|---|---|---|---|
| 1 Pauldrons + mantles | 31 (+26) | 20 → 0 | 3154 → 0 | 18 → 0 | 186 → 0 | 0 → 0 | 39.4 → 9.9 | 19806 → 23580 (long thin faces cut) |
| 2 Helmets, hats, hoods, circlets, masks, glasses | 39 (+30) | 18 → 0 | 93 → 0 | 192 → 0 | 0 → 0 | 0 → 0 | 33.3 → 7.1 | 16700 → 16874 |
| 3 Belts, bracers, glove + boot cuffs, scarf | 131 (+102) | 67 → 0 | 400 → 0 | 448 → 0 | 0 → 0 | 0 → 0 | 33.7 → 8.2 | 157264 → 149424 |
| 4 Weapons, shields, off-hand blades, tomes, lanterns, quivers, farm tools | 108 + 12 trimmed two-handers (+18) | 75 → 0 | 1059 → 0 | 1381 → 0 | 27 → 0 | 401 → 0 (+30 repeated faces → 0) | 41.8 → 15.7 | 77349 → 72632 |
| 5 Capes (mantle, split, hooded, two wayfarer cuts), tabard flaps + tops | 15 | 6 → 0 | 0 → 0 | 42 → 0 | 12 → 0 | 0 → 0 (+126 flipped neighbours → 0) | 14.2 → 3.7 | 8724 → 9534 |

Phase 1 visible changes: the flat ledge that stuck out under many pads' rims is gone (it was the old squashed lame
tops; the lames now tuck in under the dome and hang straighter); the lame skirt is 8° narrower at each end (70° each side
of the outer line, was 78°: the ends lay on the dome's rim); Ironjaw's lames start 2 % further out (`build.lameRim 0.98`);
the Sunmantle pad sits 2° more rolled and 6° tipped back (`place.seat` roll 14, pitch −6: with its new 16-sided dome the
raised arm in the attack came through 16.6 % of it, the limit is 16 %; now 15.2 / 13.0 %). Otherwise the same shapes and
paint. Sheets: `shots/mesh-clean/pauldrons/` (`wire_uv_*.jpg`
before / after wire and UV, `ingame_before.jpg` / `ingame_after.jpg`).

Phase 2 (helmets and hats): every head shell is cut into a left and a right half (the artist's first complaint: one
half spread over three places); round crowns are closed with a grid of quads instead of a fan of thin triangles;
pointed caps (nasal helm, Ironhorn, Duneguard) keep their painted cone tip; the visor helms' hole is cut on quad edges
(`face-cover hole`). Fixes: the tricorne's brim faces met where it turns up (its underside now stays 3–8 mm below the
top: the brim is a little thicker there); the circlet's jewel and the tiara's peaks sat 0.5 mm off the band (now the
band runs through them); the winged helms' three feather blades lay on each other at the root (now 3 mm apart); the
wizard hats' bent tip runs on as two rings turned toward the bend (was a fan of needles); the glasses' frame rings no
longer twist at the corners and the arms no longer flip where they turn back over the ears (needles); the coif under
the Stonereach helm sits 1.2 cm lower at the crown (hidden by the helm; it lay on the helm's crown). Sheets:
`shots/mesh-clean/helmets/`.

Phase 3 (bands): every band unfolds as an outside strip and an inside strip. **Boot and glove cuffs:** the top edge
used to run from the inside wall up and out past the cuff, down to a lip 7 mm proud and back in at 45° — a fold that
turned back on itself, and from above two rings 15 mm apart (the "separate rims"); now it is one rounded roll from the
inside wall over the middle of the wall to a 3 mm bead and smoothly down onto the cuff (the lip is a little smaller).
The shaft's inside wall is at least ~3.5 mm from the outside at its end (1.5 mm made needles). Straps follow the band
along their width and sit 3.5 mm into it (they lay on it), their buckle sits in the strap; buckles, plates, pouches
and knots on belts sink into the band by 60 % of its thickness (they floated 2 mm off it); studs sit 2 mm proud (their
backs met the band's inner wall where the hips are hollow), and studs hidden under a strap or a pouch are left out; the
sash's two tails start 4 mm apart in height; the seed bag's mouth sits 4 mm further out. Sheets: `shots/mesh-clean/bands/`.

Phase 4 (held items): the old held swords (`held_sword`, `held_silver-longsword`, `held_silver-rapier`) had been
painted on a build with doubled pieces (401 broken edges, 40 doubled faces) — the clean build has each piece once.
Knife edges are one line (two edge lines 0.1 mm apart made thousands of needles: the war-chief cleaver had 5 330), blade
and spike tips end in a point, tome page blocks sink into their covers and the covers are no longer cut into needles,
the watering can's handle ends sit in the lid (they lay on it, facing it), chain links and other looped paths are one
ring of tube, a piece that crosses its own mirror (a spear's lugs drawn from the middle) is cut at the middle so the
two halves meet instead of lying on each other, a sweep's start sits 8 % inside what it grows from (a bow's limbs lay
on the grip), shield faces are one face each split into good triangles (fans from the middle were 38 cm needles) with
their outline points spread evenly, axe / halberd plates end in strips across the edge. A last pass in tb_relayout.py
runs the mesh check's own test and moves any face still lying on another 2 mm apart. Trimmed two-handers are made from
the cleaned source (each point moved by its own piece's trim); the targe's and pavise's emblem-free copies (`plain`,
shown under a banner) are moved onto the new layout with them (`tools/plain_emblem.py` now writes the projected-layout
copy, `tb_relayout.py` moves it). Sheets: `shots/mesh-clean/held/`.

Phase 5 (capes and tabards): the cloth faces used to be turned away from the neck one by one, which left the fur hem's
tube with neighbours wound opposite ways (126 "flipped"); now each piece is made consistent and an open sheet as a whole
faces away from the neck. The capes' banner fields are measured again on the new layout (`models/props/brands.json`
`uv`; banners themselves are placed by position, `js/brand.js`, so they line up as before); cloth (`place.cloth`)
reads the mesh by position through its own grid, so it is unchanged; the mantles' and hooded capes' rigid collar /
cowl / hood keep their own node. The see-through wayfarer and crimson capes and the ponytail card stay as they were
(`optOut`: already one UV piece, no faults, and a transfer bake would drop their alpha). Sheets: `shots/mesh-clean/capes/`.

**Whole catalogue after the rollout** (`shots/mesh-clean/report.json`, 515 props, 238 different meshes; before → after):
props with faces on each other 68 + 45 → 0 (flat 3050 → 0, stacked 998 → 0), slivers 1715 → 0, degenerate 185 → 0,
broken edges 401 → 0, flipped 42 → 0, repeated faces 30 → 0; median UV pieces 33 → 10; triangles 169 049 → 164 322.
Thin layers (0.5–1.5 mm, listed, not failed) 1736 → 302: the cuffs' shafts hugging the boot / glove and crossbow
strings. `tools/qa.sh` key `meshClean` now fails any prop with a fault (512 checked; the 3 opted-out ones are skipped).

Review kit for the artist's second look: `review-kit/tabard-review-kit-2026-12-04d.zip` (`latest.json`; NOT published) —
the same four sets, now with the cleaned meshes and their new layouts (the .blend joins the triangles back into quads).

## Guns (2026-12-17, Crownmarch R5)

The first firearms, for the gunpowder ages (owner D1 for Crownmarch: new models for the later ages): **Lockfire Musket**
(`wpn_gun_musket`, walnut stock, iron barrel, brass bands and butt plate, flintlock) and **Longsight Rifle**
(`wpn_gun_rifle`, a long blued barrel, a brass telescope on two mounts). Built the weapons-round way (`tools/guns-round.mjs`
writes their props.json / items.json entries; `held` pieces; +z the muzzle, −Y the top, held in the right fist like the
crossbows), painted by Codex (the musket had to be worded as an antique display piece to pass the painter's filter), baked,
mesh check clean (0 faults, `tests/qa-mesh.mjs`). `weaponKind` (js/anims-catalog.js) counts musket / rifle / `wpn_gun_` as
a crossbow, so they aim and fire with the crossbow's shoot clip (Fellhost's troops too). Pictures:
`prototypes/crownmarch/tests/shots/r5/*-34-guns-close.png`.

## Future soldiers and guns (2026-12-18, Crownmarch R9)

Owner D1 for Crownmarch ("new models made for the futuristic ages — future soldiers and guns as Tabard armour sets + weapon
props"). Four sets (`tools/future-sets.mjs`) and six guns + an energy sword (`tools/guns-round-2.mjs`), all our own designs:
no real army's insignia, flags, crosses, letters or numbers. Both bodies, painted by Codex, mesh check clean.

| Set | Ages (Crownmarch) | Pieces (items) | Side colour (`livery`) |
|---|---|---|---|
| **Fieldgrey** `fieldgrey` | Steam / Foundry / Rail | round wide-brimmed steel helmet `fieldgrey_head`, blanket roll over the left shoulder `shoulders_fieldgrey` (prop `pauldrons_fieldgrey`, new shape `bedroll`), wool field tunic `chest_fieldgrey`, webbing belt with four cartridge pouches + a canteen `belt_fieldgrey`, bare hands `hands_fieldgrey`, trousers `legs_fieldgrey`, wrapped puttees over ankle boots `feet_fieldgrey` (+ `bootcuff_fieldgrey`); no bracers (`noBracers`) | helmet + blanket roll |
| Field medic (over Fieldgrey) | — | `belt_fieldgrey_medic` (an off-white satchel instead of the pouches), `chest_fieldgrey_medic` (a plain white armband on the left arm) | — |
| **Strikeline** `strikeline` | Spark / Lightning | combat helmet with goggles, headset, mount plate and side rails `strikeline_head`, plate carrier `shoulders_strikeline` (prop `pauldrons_strikeline`, new shape `vest`), camouflage combat shirt / trousers, battle belt, elbow pads `bracers_strikeline`, tactical gloves, knee pads in the boots' slot `feet_strikeline` (+ `bootcuff_strikeline`) | plate carrier |
| **Vanguard** `vanguard` | Star / Bright | closed power-armour helm with a glowing visor band `vanguard_head`, big shoulder plates, power armour, armoured waist ring, vambraces with a shell plate, gauntlet and greave tops; pale cyan light strips glow (`glow` hue 186) | shoulder plates (keeps the faction's cape) |
| **Shadeweave** `shadeweave` | future stealth | close hood with a full face mask and two glowing violet lens eyes `shadeweave_head`, small segmented shoulder plates, stealth suit, slim belt, guards, glove and boot cuffs; violet seams glow (hue 282) | hood + shoulder plates |

Every set's items are `<slot>_<set>` / `<set>_head` as usual; set weapon: Fieldgrey the service rifle, Strikeline the
carbine, Vanguard the ray rifle, Shadeweave the energy blade. The Armour sets tab shows them with the previous age as
"before" (Fieldgrey ← Copperwick, Strikeline ← Fieldgrey, Vanguard ← Strikeline, Shadeweave ← Duskhound).

**Guns** (held in the right fist like the crossbows: `weaponKind` → crossbow, the crossbow's aim and shoot clips; Fellhost
`attackClip` → shoot): `wpn_gun_service` Service Rifle (bolt action, wood, sling, bayonet lug), `wpn_gun_carbine` Assault
Carbine (compact, curved clip, optic), `wpn_gun_sniper` Long Rifle (long barrel, big scope, folded bipod),
`wpn_gun_ray` Ray Rifle (glowing coils + lens), `wpn_gun_mortar` Plasma Mortar (fat tube, glowing chamber; held like the
long guns — no shoulder pose), `wpn_gun_pistol` Sidearm (held like the others: the fist round the frame, the grip below
it). Plus `wpn_blade_energy` Energy Blade (sword kind: slash; glowing edge). Codex's image check refused the carbine and the
long rifle as replicas; they are painted as toy play-set pieces (same shapes), and the carbine's toy-gold painting was
recoloured to khaki-grey.

**Side colour in games.** Fellhost's baked tiers paint a side's colour on meshes named cape / tabard / shield / banner /
surcoat / mantle. The future sets wear no medieval cape or tabard (`data/factions.json` soldierSets: `cape` / `tabard` /
`shield` null; Vanguard keeps the cape), so their own pieces carry it: props.json `livery: true` → `js/tabard.js` marks the
meshes (`userData.livery`) → `prototypes/fellhost/js/render/vat-bake.js` counts them as team. Up close (full Tabard) they
keep their painted colours. A unit can swap single pieces over its set with Fellhost's `look.wear` (the medic).

Checks: `tests/qa-mesh.mjs` 0 faults on all 30 new props (triangles: helmets 320–876, shoulder pieces 616–1268, belts
596–866, bands 560–1548, guns 180–1200, blade 386); `tests/qa-poke.mjs` R9 cases 120/120 pass (bands + the vest as a
`chest` band; held at first numbers: the Fieldgrey belt's low pouches / canteen against the woman's thigh walk 5 % / run 8 %
/ lunge 20 %, the vest in the man's lunge 11 %, the Shadeweave belt's lunge 15.4 %, the man's tactical glove cuff 31 % of a
few wrist points in the aim stance whatever the cuff's shape); `tests/qa-hat-nape.mjs` room written for the four heads
(one point 4.5 mm on the woman's hood in the run left); unit tests Tabard 113/113, Fellhost 97/97. Pictures (64):
`node avatar-3d/tabard/tests/r9-shots.mjs` → `prototypes/crownmarch/tests/shots/r9/tabard-*.png` (sets: both bodies, front /
back / walk / shoot or slash / head; guns: held, side + three-quarter). Steps and rules learned: WORKFLOW §2al.
**Known:** Codex refused realistic colours on the carbine and long rifle (painted as toy pieces, the carbine recoloured with
`tools/r9_recolour.py`, the Shadeweave guards' / belt's / pads' brown leather and brass trims too); the knee pads and the
tactical glove cuff were reshaped after painting and carry their first painting refitted (`align.py --fit-width`) — repainted
in R9b.

**R9b art follow-up (2026-12-22, lead review of the R9 close-ups):**
- **Strikeline elbow pads, glove cuffs and knee pads** stood off the limbs as big loose hoops. Causes: the elbow pad's strap sat
  at t 0–0.2 of the forearm, where the gun arm's skin is blended with the upper arm and folds 13–25 mm in at idle / shoot (from
  t 0.2 on it follows the bone within ~3 mm; `tests/limb-follow.mjs`, per slice against a rigid ride on the bone); the glove cuff flared 2.8 cm
  (a gauntlet's funnel, wrong for a tactical glove); every band took the largest skin radius of its neighbouring fit samples
  plus 6–7 mm of room and a 7–8 mm wall. Now (`tools/future-sets.mjs`): the elbow strap at t 0.2–0.32 with the hard cap reaching
  up over the elbow point, the knee strap at t 0.05–0.16 below the joint with the cap over the knee, both snug (`fit_spread: 0`
  — new band option in `tb_prop.py`: the skin radius at the sample itself — 2 mm room, a 5 mm wall); the glove cuff a short
  fitted cuff (flare 0.8 cm from t 0.72; its wrist keeps the usual fit: a snug one let the bent wrist through in the lunge).
  Gap to the skin (`tests/band-gap.mjs`, median of 64 cells round each band, idle / shoot / walk): elbow pads 10–18 → 2–6 mm,
  knee pads 11–15 → 3–6 mm, glove cuffs 6–18 → 4–12 mm (their loosest side 20–30 → 8–15 mm). All three repainted by Codex.
- **Field medic's satchel**: its back was 4 cm outside the belt's wall; now on the side of the left hip, a little behind
  (`build.satchel_out` 0.004, `satchel_a` 1.75 — new belt options), repainted, a 1024 px texture (the 19 cm bag got ~95 px
  at 512). Poke-through: a new qa-poke case wears it over Fieldgrey (`slot=item` as the case's fourth field): the thigh
  points are the plain Fieldgrey belt's (man run 10–11 %, woman run 7–8 %), the bag itself is clear.
- **Vanguard** armour read bone / tan: both bodies' painting and the shoulder plates, waist ring, vambraces, gauntlet and
  greave tops recoloured to the helm's off-white (`tools/r9_recolour.py`, now also for a body painting; warm grey shadows so
  `align.py`'s background key does not take the shaded white for the grey background), re-aligned (the four bands with
  `--fit-width`, as painted) and re-baked (`OUTFITS=vanguard tools/rebuild-body.sh male female`; only the two vanguard
  textures kept — the re-bake also re-saved every other outfit with small drift, put back).
- Pictures: `node avatar-3d/tabard/tests/r9b-shots.mjs before|after` → `prototypes/crownmarch/tests/shots/r9b/<tag>/`;
  side by side in `r9b/cmp-*.png`. Checks: `qa-mesh` 0 faults on the nine pieces; `qa-poke` Strikeline / Fieldgrey / medic /
  Vanguard pass (the man's tactical glove cuff idle ceiling 31 → 34 %: the same bent-wrist point under fewer covered points).

## Rebuild

**Blender:** 5.2.2 LTS — the `build/*.blend` files are 5.2 files (Blender 2.93, still in Program Files on the PC,
cannot open them). Windows PC: `D:\blender\blender-5.2.2-windows-x64\blender.exe` (official zip, SHA-256 checked,
2026-12-01), with Pillow + scipy pip-installed into its own Python (`5.2\python\bin\python.exe`; the PC has no other
Python). `tools/env.sh` finds both on the PC and on the old Linux VM (`BLENDER=` / `PYTHON=` override); the `.sh` tools
run in Git Bash. In the manual steps below read `$B` as that Blender and `python3` as that Python.
```
B=~/opt/blender/blender; cd avatar-3d/tabard/tools/blender
for b in male female; do $B -b --python tb_body.py -- $b; $B -b --python tb_uv.py -- $b; $B -b --python tb_geo.py -- $b; $B -b --python tb_sheet.py -- $b; (cd ../.. && python3 tools/sheet.py $b); done
node ../paint.mjs male skin; node ../paint.mjs male cloth   # … each body × skin, cloth, leather, plate (skin first)
node ../paint.mjs male head; node ../paint.mjs female head   # the skin painting made bald + clean-shaven (head_clean.py)
for b in male female; do $B -b --python tb_face.py -- $b; for o in skin cloth leather plate mail sage head clay; do $B -b --python tb_bake.py -- $b $o; done; (cd ../.. && python3 tools/head_clean.py $b); $B -b --python tb_export.py -- $b; done
$B -b --python tb_export.py -- anims; (cd ../.. && python3 tools/publish.py)
for p in $(python3 -c "import json; print(' '.join(json.load(open('../../data/props.json'))['props']))"); do $B -b --python tb_prop.py -- build $p; (cd ../.. && python3 tools/sheet.py prop_$p); node ../paint.mjs prop $p; $B -b --python tb_prop.py -- bake $p; done
$B -b --python tb_prop.py -- sockets
```
Day to day after the paintings exist: `tools/rebuild-body.sh male female` (`UV=1` after a texture layout change)
does geo → fit → face layer → align + bake every painting (+ `head`, `clay`) → head_clean → robe_paint → export → sockets → publish.
Check renders: `tb_regions_look.py <body>` (boxes coloured on the body), `tb_look.py <body> <outfit>` (TB_GEO=robe,…),
`python3 tools/uv_picture.py <body>` (texture layout). Page shots: `node tests/shoot.mjs "<query>" out.png [w h wait]`.

## Licences

Quaternius Universal Base Characters (Standard) and Universal Animation Library: CC0. Codex pictures: generated for
this project. Blender runs only at build time.

## Beards and hair extras (O15, 2026-12-06) — `js/beard.js`, `data/beards.json`

The look's `facialHair.id` now has volume. The face layer still paints each beard's roots on the skin (`js/face.js`; the
new ids paint like their nearest old one, `BEARD_PAINT`, chin strap and side whiskers have outlines of their own), and
the hair layer builds the beard itself INTO its one mesh — the same strand picture, colour and shading as the head hair,
no extra draw call, carried into the far mesh like the hair. Fitted to each body's own face from its landmarks
(`models/<body>_face.json` `head`: jaw line, mouth corners, lips, under the nose, cheekbones, sideburns), so it sits on
the man and the woman alike; the woman's default look has none (any beard can be picked).

| Piece | What it is |
|---|---|
| `shell` | the beard on the face: top line under the lower lip, round the mouth corners and up the cheek (`cheek`) to the sideburn, down the skin thickening to `lift`, then hanging `drop` below the jaw (`point`: 0 boxed, 2+ pointed) with ragged tips, an underside back to the throat and single hairs at its top edge; `spanMc` / `innerMc` limit it to the chin (goatee) or the cheeks (whiskers); `top: 'jaw'` is a chin strap |
| `stache` | the moustache under the nose, over the top of the upper lip (the painted talking mouth stays clear), `droop` round the mouth, `curl` = handlebar ends |
| `chain` | swinging strands from under the beard (long full: five tapered strands, forked: two, braided: a braid) — the hair layer's tails. Their rest shape is laid ON the chest at build (`hair.js restOnChest`: down a segment at a time, pushed out of the chest capsules), they skip the neck / head colliders and the chest capsule's round top end round the chin (`cloth.js NECK_T`), a stiff bend: they rest on the chest and sway, no kink |
| `curtain` | a swinging sheet (kept for data; no style uses it since the lead review — it read as a flat bib) |

Beards (14): stubble (painted only), short beard, full, goatee, moustache, mutton chops, and new: short boxed, long full,
forked, braided, chin strap, pointed goatee (`van_dyke`), handlebar moustache, side whiskers. Triangles 140–1,370 on top
of the hair (sheet `shots/beards/beards_<body>.png`).

**Headwear.** `js/tabard.js beardRuleOf`: a closed face cover (a visor down, a mask up, a closed great helm) hides the
beard; any other head item (hoods, mail coifs, open helms, hats, a visor tipped up) trims the beard's triangles that
would cross the item as worn (`js/hair.js itemVox`, its voxel grid; swinging ones each frame); first every still beard
point past the item is tucked in to 3 mm under it (`tuckBeard`, never into the skin), so the beard goes in under a hood
or coif instead of ending in a cut (hood 48 → 35 trimmed triangles, coif 63 → 38). An item may say
`beard: 'hide' | 'trim' | 'keep'` (per body too). A hood hides the hair, not the beard.

**Hair extras** — look field `hairExtra: { id, color }` (`FACE_OPTIONS.hairExtra` / `hairExtraColor`, preset v4):
ribbon (a bow at the tail's tie, else at the back of the head), beads and braid rings (round each tail / braid, swinging
with it; no tails: a thin braid at each temple carries them), flower (above the left ear), headband. Painted light grey
in the hair picture (`ribbon`, `band`, `metal`, `bead`, `petal`, `leaf`) and dyed by the vertex colour (`tint` 0), so
any colour costs nothing; the far mesh draws them in their own colour (`mesh.userData.dyed`). Under a hat that covers
them they are left out; across one they are trimmed like the beard.

Measured: `tests/qa-beard.mjs` 4,370 cases (every beard and extra × every head item × both bodies, idle / talk / drink / attack / run): 0 mm through, 546 hidden under closed covers (qa.sh runs 2,522 — the same model under another name once, no drink); crowd (`tests/crowd-measure.mjs --o15`, 48 people, phone-sized browser,
men in beards, everyone with an extra, 2 runs): frame time 16.97 → 18.99 ms mean (95th 33.6 → 36.9), triangles 938k → 949k, draws 1,008 → 1,026 (the +18: men whose hair is hidden under a hood or helm now show a beard — still one mesh), browser memory 961 → 1,016 MB (the shared hair picture now on the page), dress 4.7 → 4.8 s. Far mesh: a long full beard + headband add 322 triangles to it, the headband in its own colour. Draw calls per character unchanged (the beard and the extras are
in the hair's mesh). `window.__tabardO15Off = 1` turns the volume and the extras off (before numbers).

Lead review (same day): strand bends, largest angle between neighbouring segments at idle (`tests/beard-kink.mjs`), before →
after: man braided 78° → 31°, forked 78° → 41°, long full 79° (a flat sheet) → 63° (five strands, the bend spread over
three joints); woman forked 174° → 9°, braided 81° → 37°, long full 179° → 36°.

Weak spots: in an attack swing the strands lean out up to ~55° (they swing); the beard is rigid
with the head (the face has no jaw bone — the talking mouth is painted), so it does not open with the mouth; a hood or
coif cuts the beard where it crosses, which can leave a straight cut edge at the item's rim.

## Pieces worn together (O18, 2026-12-07) — `js/worn-fit.js`, `tests/qa-combos.mjs`

Every per-item check passed alone; nothing checked pieces worn together. `tests/qa-combos.mjs` (qa.sh key `combos`) wears
capes / cloaks × long hair × hair extras × quivers and weapons sheathed on the back × head items (face covers open and
closed) × beards × the scarf × shoulder pieces on both bodies — 160 mixed combos a body (chosen so the values of pieces
that touch meet each other) through idle / walk / run / attack / cast / sit, plus every head item × every shoulder piece,
the scarf, every cape × every back item in full: 5,042 combos, ~12 min, repeatable. It measures one piece through another
(mm), z-fighting, capes held off the back, stretched swinging triangles, holes in the hair (WORKFLOW §2ah).

Combos with a piece more than 3 mm through another, before → after (both bodies): **3,180 → 2,995** in all
(5,312 → 4,901 crossings), by kind:

| Where | Before | After | What did it |
|---|---:|---:|---|
| Head item × shoulder guards | 2174 | 2013 | soft hems wrap over the guard (hood, coif, mail curtain, turban 68 → 44–51 each, bandana 41 → 9); brims and metal helms stay rigid — the guard hides their lower edge (O18b, lead: a bent brim read as broken) |
| Head item × scarf | 125 | 112 | the same, over the scarf |
| Scarf × shoulder guards | 218 | 145 | the scarf wraps over the guards |
| Sheathed weapon × shoulder guards | 84 | 18 | a weapon on the back sits 4.5 cm further out over a cape |
| Long hair × shoulder guards | 115 | 76 | hair, beards and extras keep out of the worn rigid pieces' shapes |
| Hair extras × shoulder guards | 23 | 10 | 〃 |
| Hair × quiver / sheathed weapon | 11 | 5 | 〃 (one-sided: hair stays on the body's side) |
| Cape × shoulder guards (mostly the short mantles crumpling) | 563 | 563 | not fixed here — O19: 563 → 344 (section below) |
| Cape × quiver / sheathed weapon | 489 | 487 | not fixed — O19 tried, still open |
| A little worse (a few combos) | | | gear × head 9 → 12, stretched cape triangles 253 → 264 (the weapon seat), hair holes 45 → 48 |
| Body through a cape / long hair (sit, cast; one piece alone) | 708 / 213 | 708 / 209 | single-piece, not a combo — left |

Not fixed, and why: the cape cloth keeps exactly its old colliders. Giving it the back gear made it wrap over and stretch,
or (one-sided) pressed it into the back (body through the cape 200 → 256) and up into the helm; pushing its sewn-on top off
the shoulder guards did nothing for the mantles. Both need a different cloth (finer near the top, two-way with the gear) —
a cloth round. Cost (O18b, lead review): only an outfit with a soft hem near a piece under it does any work (planned
once per outfit, `data/item-traits.json` softHems); within 5 m it is solved every 2nd frame, past that everyone shares one
solve a frame, held past 12 m. Measured: one character near the camera +0.08 ms (hood over the biggest guards) to +0.17 ms
(coif + scarf + the biggest guards), everything else +0; the 48-person armour crowd on a phone-sized screen 19.37 → 19.59
ms a frame; Oathwild Larkford Medium GPU 4.74 → 4.48 ms (noise); a Deepmark town with four armoured heroes together on a
phone 16.65 → 16.65 ms. Sheets: `shots/combos/` (the worst
combo of each kind before → after, phone-size close-up + game distance). `window.__tabardO18Off = 1` = before.

## Capes over shoulder guards (O19, 2026-12-08) — `js/cloth.js`, `js/tabard.js` o19Cloth, `js/worn-fit.js` exitAlong

The two classes O18 left: capes / mantles against shoulder guards and capes against quivers / weapons on the back.

- **The check was wrong first.** The combo sweep measures how far a piece pokes through another as the smaller of two
  sides; when one end of an edge had nothing beyond it, it counted as "under by infinity", so a cape tucked 1 mm behind a
  guard's rim read 200 mm through it — every cape beside any guard. Fixed in `tests/combo-probe.js`; all ceilings
  rewritten from the fixed measure.
- **Capes ride over guards** (only when a cape AND guards are worn): each guard is two spheres round its shell that push
  the cloth out over it — never toward the body — and the cape's rest shape is lifted over the guard's real triangles (one
  row re-measured at a time while the arm moves), at most 7 cm and more outward than upward; the sewn-on edge is a ceiling
  round the neck. Long capes get roomy guard shapes, mantles tight ones (roomy ones flipped a mantle up behind the head).
- **Numbers** (5,042 combos, both bodies, before → after): cape through a guard 563 → 344, body through a cape 700 → 586,
  cape × head item 356 → 343, cape × hair 125 → 119, combos with anything over 3 mm 3,029 → 2,922. Stretched cloth 264 → 335
  (mostly the Bramble mantle wrapped over the biggest guards) and capes held off the back 0 → 101 (they lie over the guards).
- **Not fixed**: capes against quivers / weapons sheathed on the back (484 → 484) — the cape over a quiver can't be clean
  (its top sticks out above the sewn edge), over a greatsword it was thrown out like a flag, kept under a weapon it
  collapsed into the back or stretched; a cloak's rigid hood roll against guards (stacking it tore it). WORKFLOW §2ai lists
  every try.
- **Cost**: one character near the camera with a cape over guards +0.12 ms (crowd detail +0.02-0.035 ms); 48-person crowd
  on a phone-sized screen 19.62 → 20.31 ms mean, 95th percentile 36.8 → 28.7 ms; Oathwild Larkford Medium and a Deepmark
  party of four: noise. `window.__tabardO19Off = 1` = before. Sheets `shots/combos/o19_*.jpg` (before | after, close-up at
  the worst crossing + game distance).

## Back gear over capes (S5, 2026-12-11) — `js/tabard.js` s5Seat / stowOne, `js/worn-fit.js` fitSlab, `js/cloth.js` hang

O18 and O19 left capes against quivers and weapons on the back (484-534 combos). Every cloth rule tried then failed
because the gear sat INSIDE the hanging cape: the cape hangs 5-15 cm off the back, the gear was seated for a bare back.

- **Seat on the cape** (only when a cape and back gear are worn): the cape sheet settled as it hangs (`cloth.hang()`) in a
  fixed pose — the idle clip's first moment with the calm laid over it, so equipping mid-attack gives the same seat — plus
  a hood's rigid cowl, the body itself (where no cape is under the piece) and the shoulder guards; the gear as a strip seen
  from the body (`fitSlab`: ten slices with their own width and depth). Per slice, how far out or in the piece must move for
  its core (6 cm either side of its middle: a greatsword's crossguard tips may dip into the cape's folds) to lie 2 cm off
  what is under it; then the straight line along the piece that lies ON those (for each turn up to 25°, the lowest that no
  slice goes into by more than 1.2 cm; the one with the least gap left), never into a shoulder guard (4 cm room for the arm).
- **Sheathing** (`stowOne`): a piece deeper than wide is turned to lie flat (a crossbow's prod stood 30 cm into the
  back); a long piece's low end stays at most 25 cm below the pelvis (a staff hung to the knees); a crossbow goes on the
  back, not the hip.
- **Numbers** (5,402 combos, both bodies, `build/qa_combos_s5_before.json` → `build/qa_combos_s5_after.json`): a cape
  through back gear while standing / sitting 124 → 12 (gate `gearAtRest`, ceiling 12); outside the attack 301 → 250; all
  clips 534 → 558 (run 101 → 147: lying on the cape, the gear meets it when it swings); gear through shoulder guards 15 → 9.
  Every other class unchanged (±1). How far the gear stands off the cape (`tests/s5-gap.mjs`, the 9 cases, idle / walk /
  run / sit, the middle slice — a straight piece over a curved back keeps some gap at an end): before → after, idle
  wayfarer quiver 76 → 40 mm, mantle quiver 45 → 19, greatsword 17 → 6, staff 16 → 44, crossbow −54 (through) → 12,
  bow −18 → −20, hooded quiver −46 (through the hood) → 32 (over it).
- **First version (f470e8c7e, held by the lead)**: lifted straight out to clear the cape's highest point under any part:
  at rest 124 → 9, but a greatsword hung a hand's width behind the cape and a quiver's foot stood in the air.
- **Not fixed**: the whirl attack (324 → 337 combos). Tried and left off (knobs in `S5_TUNE`, WORKFLOW §2ak): a strap (the
  cloth in the gear's footprint held on the body's side) — attack 203 → 152 but body through the cape +33 and hair +27; a
  two-sided solid gear — worse. A quiver over a lowered hood lies on the hood's flap, its foot ~3-6 cm off the cape below
  the flap (tucked under the flap instead, `cowlGive` 0.16, its fur rim showed through the hood).
- `window.__tabardS5Off = 1` = before. Shots: `test-results/tabard-s5/back-gear/` (before | after, phone + desktop).

### Stormvane colours (S5b, owner 2026-12-10) — `data/set-recolours.json`, `tools/set-recolour.mjs` newSet

Owner: "the Stormvane set has mismatched head/shoulders (black) compared to the armor (blue)". The helm and pauldrons were
painted a warm dark grey with rust-orange edges; the body pieces a cool blue steel. Both done:
- **Stormvane** — the helm and pauldrons recoloured to the breastplate's storm-blue steel (`stormvane_head_steel`,
  `pauldrons_stormvane_steel`; the items `stormvane_head` / `shoulders_stormvane` keep their ids, `recolouredFrom`
  keeps the old look).
- **Stormvane Thunderhead** (new set `stormvane_thunderhead`) — the old warm dark helm and pauldrons as painted, the
  breastplate, gauntlets, legplates, sabatons, vambraces, cuffs and the belt's metal recoloured to the same deep warm
  charcoal (#4a4643 — a dark colour, not black; the teal, orange and silver accents kept). Its items are new ids
  (`*_thunderhead`); Oathwild does not wear Stormvane (its armour sets are other sets), so no game table changed.
- **Every other set** checked: `tools/set_colour_check.py` (the painted textures) and `tests/set-colour-shots.mjs` (as
  drawn: head + shoulder props against the chest armour, median colour) → `test-results/tabard-s5/set-colour/`. No other
  set has a dark helm / shoulders against lighter armour. Flagged for a look, all on purpose by eye: gold shoulder puffs
  on the Moonquill faction guards (Calder purple, Stonehollow black, Redmarch red — they match the gold belt and collar),
  brass helms over mail (Duneguard), silver helms brighter than the tabard (Stag herald).
- Re-run: `$PY tools/faction_tint.py recolours stormvane stormvane_thunderhead && node tools/set-recolour.mjs`.

## Beard under an open visor (O17, 2026-12-06) — `js/beard.js`, `js/hair-paint.js`, `js/throat.js`

Owner (phone, Highmoor set, sallet): "How come when the visor is open it puts stuff in his beard?" — and a flat skin block
under the chin in both shots. What it was (looked at triangle by triangle): with the visor up the beard is the very same
mesh as bare-headed (0 points moved, 0 trimmed under the sallet, the bascinet or the Ironjaw helm), so nothing was cut
or pushed — the beard itself read badly next to the steel (with the visor down only the painted beard shows):

- **Pale streaks:** the beard used the head hair's strand picture (`cap`), whose shine band (0.6–0.8 light, a third of
  the way down) lay across the cheeks. Beards now have their own matte picture (`beard`, 256×128 in the free block under
  `fin`: short wavy hairs 0.36–0.62 round the hair colour, ragged clumps at the bottom, wraps sideways) for the shell,
  its underside, the moustache and the long beard's sheet.
- **Dark ragged band** along the cheek: the top edge's single hairs (the head hairline's dark `edge` picture) drawn at
  0.92; now at 1.3 (the beard's own tone).
- **Masks:** a mask pulled down / taken off is hidden, but the beard was still fitted to it (`wornHead` handed hair.js
  every mesh): 31–34 beard triangles trimmed and 76 points pushed up to 43 mm in. Now only what shows.
- **Bascinet / Ironjaw open:** big skin-painted squares at the jaw (the lower side ends of the shell, painted with the
  face behind them) stayed when the visor rose; the cover's `hole` is a list now and leaves them off
  (`{ below: 0.005, within: 95, by: 'centre' }`, data/item-traits.json).
- **The throat rectangle:** the neck belongs to the head box (Head + neck_01), always drawn from the plain skin painting,
  so a high collar (the Highmoor gambeson, the Blackthorn arming collar) stopped at the torso box's straight top edge.
  `js/throat.js` maps, once per body (~50 ms), every head-box texel on the front and sides of the neck (to 3.5 cm above
  the seam, soft top edge; the nape keeps its painting) to the torso texel mirrored under the seam (inside the 1.2 cm
  band there, so the collar's own pattern repeats, never the armour under it). At paint time a texel takes it only when
  the clothing closes round the front of the neck (80% of the probes across ±30° differ from the skin painting by the
  skin tint's own tolerance): bare necks, shirts open at the neck and low necklines stay exactly as painted. Every
  outfit and every recolour, no repainting. `window.__tabardO17Off = 1` turns it off.

Checks: `tests/qa-beard.mjs` now also runs every item whose face cover opens with it open (`item@open`, only the
visible meshes count), `tests/throat.test.js`, `tests/beard-visor.mjs` → `shots/beard-visor/` (before / after
phone-size close-ups of the owner's case and the other openable items; sheets of 8 beards × 5 items per body).

## Face variety (O16, 2026-12-06) — `js/face.js`, `js/preset.js` v5, `js/hair.js` (grey, swing tiers)

Everything new is painted into the face's own picture (same texture, same shared face pictures for look-alikes, no new
draw); broad shapes that read at game distance, a soft edge and a fine dry-brush grain so the skin shows through up close.

| Look field | Values | Painted |
|---|---|---|
| `extras { id, list }` | up to 3 of the 8 marks; one per KIND (`preset.js MARK_KIND`: freckles / freckles over the nose; war paint stripes / star mark) — the later one wins; `extras.id` stays the first (older readers) | after the beard, soft ones first, scars last (they cut through paint) |
| `paint { id, color }` | `twin_stripes`, `dot_arc`, `eye_band`, `leaf`, `chin_lines`, `brow_sigil`, `half_mask`, `chevrons` × 8 colours (`FACE_OPTIONS.paint`, `paintColor`) — designs of our own | first, on the skin (brows, hairline, beard over it); an eye band / the half mask also tints the 3D lids |
| `lips { color }` | Natural (none) + rose, nude, coral, berry (soft cover) and plum, crimson, black, blue (bold) | a hue over the painted lips + cover; the talking mouth (P1c) takes its colour |
| `eyePaint { id, color }` | `liner`, `winged`, `shadow`, `smoky` (liner + shadow + a smudge under) × 8 colours | shadow under the lash line up to the crease (+ the lid tinted), liner over it; the 3D lid rim widens in the liner colour |
| `age { id }` | `lines` (crow's feet, brow lines, smile lines) / `older` (deeper, bags under the eyes, lines between the brows) | before the hairline; `older` also greys the brows, the painted roots and beard (flecks) |

**Grey hair (older).** The hair layer's `tint` attribute above 1 is that much grey (the material: `tabard-hair-2`), set at
build (`hair.js greyTint`): strongest over the ears / at the temples, fading up and to the back, a little salt everywhere,
flecks in the beard (seeded per point); one mesh, one draw, as before. The far mesh (P2) keeps the hair's own colour.

**Preset v5** (`preset.js`): `face.marks` is a list (a v4 string becomes a one-item list), `face.paint`, `face.lips`,
`face.eyePaint`, `face.age` (none when missing); `tabardLook` writes the new look fields only when chosen, so an old look
keeps its face picture. Helpers: `cleanMarks`, `toggleMark` (preset.js), `marksOf`, `withMark`, `withMarks` (face.js).
Games: the dressing room's Face card (marks toggle as chips), Oathwild creator + Change your look (Marks / Second mark /
Third mark rows offer only marks that do not clash; the world server keeps the fields: protocol.js `cleanLook`),
Wyrmroad's creator (its online look cleaner keeps the marks list).

**Swinging hair near the camera only (O16b).** A game tells each person the camera distance (`t.setLodDistance(d)`, now
also without `lod`); `hair.js SWING = { near: 6, mid: 9, far: 12, band: 1, ease: 2 }`: every frame up to 6 m, every second
frame to 9 m, every third to 12 m (staggered between people; the physics runs on all the time that passed), the swing
calmed down over the last 2 m, past 12 m the strands hold their last shape riding the head (no physics, mesh writes or
trims); back inside 11 m they start from that shape at rest, so nothing jumps. No distance told = always full. Also
cheaper for everyone: the hat / head-item trim test has no allocations and flat voxel cells, each swinging edge is
tested once a frame, only the swinging part of the hair mesh is sent to the graphics card, and the calm step no longer
recomputes every bone and prop's matrix (getWorldQuaternion brings each arm's chain up to date). `window.__tabardO16Off = 1`
turns the tiers and the O16c flap move off.

Crowd of 48, worst case (`tests/crowd-measure.mjs --o16`: men in beards with volume, everyone with a hair extra, shared
textures, phone-sized browser, this PC; before = the O15 code on the stable server, after = dev, 3 fresh browsers each):
frame time mean **21.45 → 17.54 ms** and **20.90 → 17.20 ms** (two sets; a third while other jobs loaded the PC: 23.50 → 19.19) — O15 had taken it from ~17.0 to ~20.9; the per-frame hair work 2.9 → 0.7 ms, the
whole-crowd update 10.5 → ~7.5 ms. The 95th percentile reads 25.9 → 34.5 ms: below ~20 ms this browser's frames come
in uneven pairs (short / long) whether the tiers are on or off — the mean is the number to compare. Triangles, draws and
memory unchanged.

**Ear flaps (O16c).** Long hair beside the trail cap's flaps: a point still under the flap in a crossing triangle first
slides round the head (at its own height) toward the triangle's free corner to just past the flap's edge; only then the
O14 move down under the edge. `tests/o14-hair.mjs` (`O14_ITEMS=cap_trail O14_ONLY=gaps`): visible blanked triangles a
frame 16.98 → 9.8 (woman: long 29.8 → 6.7, wavy 19.6 → 2.7). Sheets `shots/hair-under-hats/o16_flap_<body>[_before].png`
(`tests/o16-flap.mjs`).

Sheets (`node avatar-3d/tabard/tests/o16-faces.mjs`): `shots/faces/{paint,lips,eyes,age,marks,combos,far}_<body>.png` —
every design, colour row, eye paint, age, several marks at once, four combined looks a body, close and at ~3.6 m.

Weak spots: the woman's flowing waves / elven long under the trail cap still lose ~40 triangles a frame at the flap's
lower back corner (all their corners hang free there; the strand from the neck to the curtain wraps the flap's corner);
gold and chalk-white paint read faintly on light skin; the far mesh drops the temple grey; eye paint lives mostly on the
painted skin round the eye (the 3D lids carry only a tint and the rim); the swing tiers need the game to tell the
distance (Oathwild does; Wyrmroad and Fellhost keep full rate).

## Far-away people (P2, 2026-12-05) — `js/lod.js`

A game passes `lod` to `createTabard` and tells the camera distance each frame; past `far` metres the character is ONE
skinned mesh with ONE material (one draw instead of 11–25), and it costs no hair / cloth physics and half the clip steps.

```js
const t = await createTabard({ body, items, look, lod: 'medium' });   // or { far: 30, band: 3, fade: 0.3, minProp: 0.05, cell: 0.025, camera? }
// every frame:
t.setLodDistance(distanceToCamera); t.update(dt);                       // t.lodLevel: 'near' | 'toFar' | 'far' | 'toNear'
```

| | |
|---|---|
| Tiers (`LOD_TIERS`) | Low 25 m, Medium 30 m, High 35 m (Oathwild passes its graphics tier; its own hero never) |
| The far mesh | body + shown body pieces + face layer (3 mm out) + hair as it lies + every worn prop + anything on a bone, skinned to the body's one skeleton (rigid pieces 100 % to their bone); props under 5 cm (studs, buckles, eyeballs) left out; points of the same part within 2.5 cm and the same atlas patch merged (vertex clustering: −55–65 % triangles) |
| The picture | a 512² atlas: the body's painting in one quarter, every other picture in a 128 px cell (64 px past 12), the hair colour baked into its cell, cut-outs kept (alphaTest); shared between people wearing the same pictures (`ATLAS.cache`, counted, freed with the last user) |
| No pop | a 0.3 s screen-door crossfade (near and far each keep the pixels the other drops: no pixel drawn twice) + a 3 m band (far from 30 m out, near again inside 27 m) |
| Rebuilds | any gear / look / display / banner / cloth change goes back to near at once and rebuilds the far mesh when next needed; one far mesh built per frame page-wide (`LOD_BUDGET`); 7–13 ms each on this PC (the first on a page ~22 ms) |
| Shaders | with `lod`, every near material gets the dither (one noise sum; `|tbd` program key); the far material is drawn once at creation (`warm()`), so a game warming its shaders behind a loading screen never compiles one at a switch. Without `lod` nothing changes (Wyrmroad, Fellhost, the dressing room) |

Measured (`tests/lod-check.mjs` → `shots/tabard-lod/`, Medium, both bodies):

| Set · body | draws near → far | triangles near → far | far build |
|---|---|---|---|
| goldmane · male | 22 → 1 | 26932 → 9511 | 22.5 ms |
| goldmane · female | 22 → 1 | 26852 → 8936 | 10 ms |
| trade_merchant · male | 11 → 1 | 11232 → 4129 | 8.2 ms |
| trade_merchant · female | 11 → 1 | 11130 → 4037 | 7 ms |
| moonquill · male | 19 → 1 | 17944 → 7442 | 12.6 ms |
| moonquill · female | 19 → 1 | 17848 → 6865 | 9.1 ms |
| farm_ranch · male | 11 → 1 | 12094 → 4359 | 7.8 ms |
| farm_ranch · female | 11 → 1 | 11989 → 4163 | 7.6 ms |
| duskhound · male | 22 → 1 | 23682 → 9349 | 11.6 ms |
| duskhound · female | 22 → 1 | 23586 → 8589 | 9.9 ms |

The fade takes 17 frames at 60 a second; no shader is built during any fade (lod-check counts the programs); a gear change while far goes back to near at once and the far mesh is rebuilt. Low tier (25 m): same checks pass. Oathwild numbers: prototypes/oathwild/README.md "Far-away people".

**Far capes and hair sway (P3b, 2026-12-06)** — the far mesh was a still copy, so a cape or long hair froze in shape past
the line. Now each far point carries a sway weight (vertex attribute `tbSway`, worked out when the far mesh is built: 0 on
the body; down a cape / cloak / hanging piece — anything under a cloth or `hang` holder — from 0 at its top to 1 at its
hem, `swayWeight`; hair from 4 cm under the Head bone in proportion to how far it hangs, `hairSwayWeight`, so a
shoulder-length cut and a long braid swing through the same angle; carried through the clustering as the mean). The far
material's vertex shader moves weighted points by one offset a person (`createSway` in `lod-core.js`, once a frame on
the CPU while far or fading): the hem trails behind the body's speed on a damped spring (0.09 m per m/s, at most 0.38 m,
lifted by a third), swings on past the body when the person stops or turns, settles, and flutters sideways a little
faster the faster they go; walking backwards drops most of the trail (no cape through the legs); a teleport or a gap
restarts it. Same draw, one float a point, a few shader lines (the far shader is still one program, warmed as before).
Also in P3b: the far mesh is built only after ~0.4 s (24 frames) of near updates since the last change, so the cloth and
hair have settled (a body made far away or re-dressed while far froze a cape in its flat drawn shape, sticking out
behind); far meshes are culled when out of view (a sphere round the bind pose + 0.8 m; they were always drawn); and on
the frames a far person's clip does not step (every second frame) its bones are not sent to the graphics card again —
the far mesh keeps the bind inverse of the last upload, so the body still moves and turns smoothly (`LOD_HOLD`).
Checks: `tests/lod.test.js` (weights, the spring: still / trail / swing past / settle / backwards / teleport / 20 vs 60
frames a second, clustering keeps the weight); `tests/lod-check.mjs` now adds the ranger (cape) set and checks the
swaying points (cape 150-194, long hair 59-81, none under a helm), 0.41 m of trail after a second at 5 m/s, 0.002 m once
standing, and side pictures standing / running (`shots/tabard-lod/lod_<set>_<body>.png`). Cost: the crowd page with the
far LOD from 8 m (`?tab=crowd&n=48&outfits=repeat&lod=8`, `&sway=0` = still copies; `tests/crowd-measure.mjs --p3b`,
3 runs each): 297 draws both, frame 8.56 → 8.61 ms (noise), the whole far update per person 0.03-0.06 ms CPU.

Weak spots: the far mesh's sway is one offset per person (no wind gusts, no per-strand motion), and its shadow (High
casts people's shadows to ~48 m) does not sway; up close
the clustering leaves rough edges and the eyes are gone (never seen at 25-35 m); a far mesh is built in one go
(7-13 ms here, the first ~22 ms; maybe 2-3x on a slow PC; once per person when they first pass the line, then kept).

## Memory on phones (2026-11-30)

Owner: *"Tabard crowd test on iphone 16 pro 24 characters = 60fps, 48 characters = crash … is this something we can fix
or optimize"* — the tab showed "Can't open this page", which is iOS killing it for memory. Each character kept two
1024² drawing canvases (body paint + face: 4 MB each, and iOS caps ALL canvas memory near 384 MB — 48 × 2 × 4 MB is that
limit) plus a 4 MB skin-tinted face copy, on top of two 1024² textures on the graphics card.

Now (`js/tabard.js settle`): when a paint finishes, the picture goes to the texture as an ImageBitmap and the canvas is
shrunk to 1×1 (the next paint wakes it); `js/face.js` drops its tinted copy after each `set`; on phones (coarse pointer,
short side < 820 px) the body and face textures go up at **512²** — a quarter of the graphics memory, no visible loss at
phone size. `createTabard({ texSize: 1024 })` forces full size; `{ keepCanvas: true }` keeps the live canvas (the
dressing room's atlas preview). Checked: crowd of 48 in a phone-sized browser, all textured, every canvas freed, no
errors.

**Shared textures (2026-12-03).** Characters dressed alike — same body, skin tone and painted gear — now show ONE body
texture, and the same face look ONE face texture (`js/tabard.js` `sharedPaint`, `setFace`; counted, the last one to
change or leave frees it; `TEXTURE_SHARING.on = false` goes back to one each; the dressing room keeps its own live
canvas). Oathwild's townsfolk and guards and Wyrmroad's heroes get it with no change. Crowd test: **Repeated outfits**
(four outfits, two skin tones, three faces) and **Shared textures / One texture each** chips (`?tab=crowd&n=48&outfits=repeat&share=0|1`).
Measured by `tests/crowd-measure.mjs` — 48 characters, phone-sized browser (390 × 844, touch, 3× pixels: 512² textures),
this PC's desktop graphics card, mean of 2 fresh browsers each:

| | one texture each (before) | shared (after) |
|---|---|---|
| body + face pictures on the graphics card | 106 | 30 (8 bodies, 12 faces, 10 other) |
| their size (with mipmaps) | 145 MB | 44 MB |
| all textures the crowd uses | 149 MB | 48 MB |
| browser memory (all its processes, private) | 991 MB | 857 MB |
| time to dress the 48 | 7.6 s | 4.0 s |
| frame time, no frame cap (mean / 95th percentile) | 13.3 / 14.1 ms | 13.0 / 13.9 ms |

Frame time hardly moves on this PC (texture memory, not drawing, was the problem); the gain is memory and loading.
**Still to do (owner): the same URL on the physical iPhone** — 48 repeated characters with sharing on and off
(`?tab=crowd&n=48&outfits=repeat&share=1`, then `share=0`): does 48 still crash, and the frames per second.
Known old test mismatch (not this change): tabard.spec.js "hair … a hat tucks it" expects the kettle helm to tuck hair
`under`; the Oathwild gear round (9a4b160b) made it `hide`.

- **Tools overhaul T2 (2026-12-15)** — `js/pad-nav.js` removed: the shared tool header runs UI Kit's `createPadNav` (sliders take left / right, LB / RB tabs); Share, Picture, What's new (`data/changelog.json`), Report a bug (slug `tools`).
