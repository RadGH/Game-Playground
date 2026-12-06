# Real-world biomes for the tree kit (research notes)

Purpose: give the stylized (painted, classic-MMO-like) tree kit real numbers to copy, so that a
"boreal" or "savanna" scatter *reads* like the real place even though every tree is a
cartoon. Written 2026-11-30.

How to read the numbers:
- **Heights** are typical mature heights in metres; "record" is the tallest measured.
- **Stems per hectare** (stems/ha) = trees per 100 x 100 m. That is the same unit the
  game table at the end uses, so the numbers can be copied directly.
- **Canopy cover %** = how much of the ground is hidden under leaves when seen from straight above.
- **Coarse woody debris (CWD)** = fallen logs and big branches on the ground, measured
  as wood volume in cubic metres per hectare (m3/ha). For a sense of scale: one fallen
  oak trunk 15 m long and 60 cm thick is about 4 m3.
- Numbers marked with a source link were checked during this research. Numbers with no
  link are standard textbook / field-guide values (rounded); treat them as good-enough for art,
  not as science.

Key general sources: [Wikipedia: Biome](https://en.wikipedia.org/wiki/Biome),
[USDA Silvics of North America](https://www.srs.fs.usda.gov/pubs/misc/ag_654/table_of_contents.htm),
[Wikipedia: List of tallest trees](https://en.wikipedia.org/wiki/List_of_tallest_trees).

## Cross-biome quick reference

| Biome | Canopy height | Canopy cover | Mature stems/ha | Dead wood on ground |
|---|---|---|---|---|
| Temperate deciduous (beech/oak) | 25-40 m | 80-95 % | 150-400 (+ thousands of saplings) | 10-30 m3/ha managed; ~130 m3/ha old-growth |
| Temperate mixed | 25-35 m | 75-90 % | 300-600 | 20-80 m3/ha |
| Boreal / taiga | 10-25 m | 30-70 % (patchy) | 1,000-3,500 (black spruce) | 20-60 m3/ha, plus fire snags |
| Temperate rainforest (PNW) | 50-90 m | 85-95 % | 50-150 giants + hemlock fill | 170-580 m3/ha logs |
| Mediterranean woodland/scrub | 5-15 m (scrub 1-4 m) | 30-70 % | 100-400 | low, fire clears it |
| Savanna | 5-15 m, scattered | 10-40 % | 20-500 | very low |
| Tropical rainforest | 30-45 m, emergents 60-100 m | 90-100 % | 400-700 (>10 cm thick) | 30-100 m3/ha, rots fast |
| Tropical dry forest | 10-25 m | 60-90 % wet season, bare in dry | 500-1,500 | moderate |
| Desert / xeric shrubland | 1-3 m (Joshua tree 5-12 m) | 2-20 % | 0-50 "trees" | almost none |
| Swamp (cypress-tupelo) | 25-37 m | 70-90 % | 300-800 | water hides most |
| Alpine treeline | 3-10 m, krummholz <1.5 m | 5-40 % | patches | low |
| Riparian | 15-30 m | 60-90 % strip | 200-600 | high (flood-dropped logs) |
| Orchards | 3-8 m | 30-60 % in rows | 40-770 (style dependent) | none (tidy) |

## 1. Temperate deciduous broadleaf forest (European beech/oak, US eastern hardwood)

Source overview: [Wikipedia: Temperate deciduous forest](https://en.wikipedia.org/wiki/Temperate_deciduous_forest).

**Dominant trees**
| Species | Mature height | Record / giant |
|---|---|---|
| European beech (*Fagus sylvatica*) | 30-40 m | ~50 m |
| English / sessile oak (*Quercus robur/petraea*) | 20-35 m | ~45 m; ancient oaks 800-1000+ years, girth 10-13 m |
| Hornbeam (*Carpinus*) | 15-25 m | ~30 m |
| Sycamore / field maple (*Acer*) | 15-30 m | ~35 m |
| Ash (*Fraxinus excelsior*) | 25-35 m | ~45 m |
| Lime / linden (*Tilia*) | 20-35 m | ~45 m |
| Silver birch (gaps/edges) | 15-25 m | ~30 m |

**Structure**
- Layers: canopy (25-40 m), sub-canopy/understory trees (hornbeam, holly, young beech, 5-15 m),
  shrub layer (hazel, hawthorn, holly, elder 2-6 m), ground layer (bluebells, wood anemone, ferns).
- Pure old beech has almost no middle layer: a closed roof, then bare floor with saplings in gaps.
  One Hainich (Germany) beech plot had a closed canopy with "a second layer of lower sub-canopy
  trees almost absent" yet ~31,600 tree saplings/ha on the floor
  ([Göttingen study sites](https://www.uni-goettingen.de/en/study+sites/93505.html)).
- Canopy cover 80-95 % in summer. Mature stems 150-400/ha; ancient "pasture oaks" in parkland
  stand 10-30/ha with huge spreading crowns.
- Beech casts deeper shade than oak, so beech woods have a barer floor
  ([Springer, max stem numbers by species](https://link.springer.com/article/10.1007/s10342-018-1149-5)).

**Understory shrubs and flowers**
| Shrub | Height | Flower colour | Season |
|---|---|---|---|
| Hazel | 3-6 m | yellow catkins | Feb-Mar |
| Hawthorn | 4-8 m | white (pink-tinged) | May |
| Blackthorn | 2-4 m | white, before leaves | Mar-Apr |
| Holly | 3-10 m (evergreen) | small white; red berries in winter | May / Nov-Feb |
| Elder | 3-6 m | cream flat flower heads | Jun |
| Dog rose | 1-3 m | pale pink | Jun |
| Bluebell carpet (ground) | 0.3 m | violet-blue | Apr-May |

**Ground cover**
- Leaf litter: 2-8 cm in autumn, thinning to 1-3 cm by late summer (rots within 1-3 years).
- Dead wood: managed beech ~13-34 m3/ha; 86 European beech reserves averaged **130 m3/ha**
  (range ~0-550); unmanaged forests hold 10-20x more than intensively managed ones
  ([Vandekerkhove 2009 summary, NW-FVA](https://www.nw-fva.de/fileadmin/nwfva/publikationen/pdf/vandekerkhove_2009_when_nature_takes_over.pdf);
  [Forest Systems managed beech](https://fs.revistas.csic.es/index.php/fs/article/view/9009/3080)).
- Mosses on north sides of trunks and on logs; bracken and male fern in clearings; stumps from
  coppicing (cut-and-regrow) in managed woods.

**Colours**
- Spring: beech new leaves very bright lime `#B5D65A`; oak yellow-green `#A8C25B`.
- Summer: mid-deep green `#4F7A2E` (beech), oak slightly olive `#5C7A34`.
- Autumn: beech copper-orange `#C2762A` to russet `#8E4A1E`; oak tan-brown `#9A7A3C`; maple see §14.
- Bark: beech smooth silver-grey `#9EA3A0`; oak deeply furrowed grey-brown `#5E5448`;
  birch white `#E8E4DA` with black marks `#2A2A2A`.

**How it reads**
- From above: a near-continuous lumpy blanket of round crowns, very little ground visible;
  colour variation by species patch; gaps where an old tree fell.
- From below: tall straight grey columns (beech), "cathedral" feel, light shafts, open floor,
  bright green saplings in light gaps, a few huge oaks with wide low limbs.

## 2. Temperate mixed forest (broadleaf + conifer)

Source: [Wikipedia: Temperate broadleaf and mixed forests](https://en.wikipedia.org/wiki/Temperate_broadleaf_and_mixed_forests).

- **Dominant trees**: oak, beech, maple (sugar/red) 20-35 m; eastern white pine 30-45 m (record ~57 m);
  hemlock 25-35 m; Norway spruce 30-45 m (record ~62 m); silver fir 30-50 m; birch, aspen 15-25 m.
- **Structure**: canopy 25-35 m with conifer spires poking 5-10 m above the broadleaf roof;
  understory of young hemlock/fir (shade tolerant) and hazel/viburnum; 300-600 stems/ha;
  cover 75-90 %. Conifer patches sit on poorer/cooler slopes, broadleaves on richer lower ground.
- **Shrubs**: mountain laurel / rhododendron (US Appalachian, 2-5 m, pink-white, May-Jun),
  witch-hazel (yellow, autumn), blueberry/bilberry (0.3-0.6 m), holly, hazel.
- **Ground**: mixed litter 3-8 cm (needles under conifers, leaves elsewhere); 20-80 m3/ha dead wood;
  biodiversity thresholds for montane mixed forest ~30-40 m3/ha
  ([Müller & Bütler 2010 via review above](https://www.nw-fva.de/fileadmin/nwfva/publikationen/pdf/vandekerkhove_2009_when_nature_takes_over.pdf));
  moss mats under conifers, ferns in damp hollows.
- **Colours**: dark blue-green conifer `#2E4A36` against lighter broadleaf `#5E8A3A`; in autumn the
  contrast is the whole look — evergreen spires among orange/red/yellow.
- **How it reads**: from above a two-tone texture: dark pointed stars (conifers) dotted through soft
  round blobs. From below: mixed trunk colours, dim under hemlock, bright under maple.

## 3. Boreal forest / taiga

Source: [Wikipedia: Taiga](https://en.wikipedia.org/wiki/Taiga).

**Dominant trees**
| Species | Mature height | Notes |
|---|---|---|
| Black spruce | 5-15 m | narrow, "bottle-brush" on bogs |
| White spruce | 15-30 m | |
| Norway spruce (Eurasia) | 20-35 m | |
| Scots pine | 15-25 m | orange upper bark |
| Siberian / Dahurian larch | 15-25 m | needles turn gold and drop |
| Balsam / Siberian fir | 15-20 m | |
| Paper birch, trembling aspen | 10-20 m | after fires |

**Structure**
- Mostly two layers: conifer canopy + ground (moss/lichen/berry shrubs). Little middle layer.
- Dense black spruce stands: 1,390-3,590 stems/ha in an 80-year fire-origin stand
  ([Dufour et al. 2016](https://constellation.uqac.ca/id/eprint/3392/1/Dufour_etal_2016_BorEnvRes.pdf));
  larch at the tundra edge ranges 300 to 37,000 stems/ha, getting shorter and sparser toward tundra
  ([NSF-funded larch study](https://par.nsf.gov/servlets/purl/10290523)).
- Canopy cover is patchy: 30-70 %, open "lichen woodland" further north (10-30 %).
- Fire every 50-200 years makes a mosaic: even-aged patches, birch/aspen after burns, standing dead snags.

- **Shrubs**: Labrador tea (0.5-1 m, white, Jun), blueberry/lingonberry (0.1-0.4 m, pink-white
  flowers, red/blue berries Aug), alder and willow thickets (2-5 m) along wet ground, dwarf birch.
- **Ground**: thick feather moss and sphagnum (5-30 cm), pale reindeer lichen `#C9CDB8` in dry pine
  stands, needle litter 2-5 cm; dead wood 20-60 m3/ha (biodiversity threshold ~20-30 m3/ha,
  same review); many fire snags and windthrown root plates.
- **Colours**: spruce very dark blue-green `#1F3A2C`; pine lighter `#3F5E3A`; larch spring
  `#9CC46A`, autumn gold `#D8A93A`; birch/aspen autumn yellow `#E2C03C`. Bark: spruce grey-brown
  `#5A4E44`, Scots pine top orange `#B5643A`.
- **How it reads**: from above, countless small dark points with pale moss/lichen showing between,
  bog openings, golden larch and yellow aspen patches in autumn. From below: thin straight trunks,
  same height, spongy green floor, lots of grey snags.

## 4. Temperate rainforest (Pacific Northwest giants)

Sources: [Wikipedia: Temperate rainforest](https://en.wikipedia.org/wiki/Temperate_rainforest),
[List of tallest trees](https://en.wikipedia.org/wiki/List_of_tallest_trees).

**Dominant trees**
| Species | Mature height | Record |
|---|---|---|
| Coast redwood | 60-90 m | Hyperion 116.07 m (2019) ([Wikipedia](https://en.wikipedia.org/wiki/List_of_tallest_trees)) |
| Coast Douglas-fir | 50-75 m | Doerner Fir 99.7 m living; historic ~126 m (same list) |
| Sitka spruce | 45-70 m | ~100 m (Redwood NP) |
| Western redcedar | 40-60 m | ~75 m; trunks 4-6 m wide |
| Western hemlock | 30-60 m | ~83 m |
| Bigleaf maple | 15-30 m | moss-draped limbs |
| Red alder (streams, disturbed) | 15-25 m | |

**Structure**
- Emergent giants (Douglas-fir, redwood, spruce) 60-90 m; canopy of hemlock/cedar 30-50 m;
  understory vine maple, young hemlock 5-15 m; shrubs 1-4 m; huge fern layer.
- Giants are sparse: tens per hectare; hemlocks fill gaps. Cover 85-95 %.
- Biomass is among the highest on Earth: redwood groves ~3,200-4,500 t/ha
  ([Humboldt redwoods review](https://www.humboldt.edu/redwoods/docs/Antoine&Sillett2022_IDS%202021.pdf)).
- One 86 m Sitka spruce carried 68 epiphyte species, mosses having the biggest cover
  ([Evansia / BioOne](https://bioone.org/journals/Evansia/volume-36/issue-1/0747-9859-36.1.12/Epiphyte-Diversity-Abundance-and-Distribution-in-an-Old-Sitka-Spruce/10.1639/0747-9859-36.1.12.full)).

- **Shrubs**: salal (0.5-2 m, pinkish-white bells, May-Jun), salmonberry (2-4 m, magenta flowers
  Apr, orange berries), huckleberry (red/evergreen), Oregon grape (yellow), devil's club (huge
  leaves), rhododendron (Pacific, pink, May-Jun).
- **Ground**: the defining feature — enormous fallen logs. Early old-growth Douglas-fir stands
  hold **172-584 m3/ha of logs** plus 42-140 m3/ha of snags
  ([USFS PNW](https://www.fs.usda.gov/pnw/pubs/229chpt1.pdf);
  [Spies et al. data](https://apps.fs.usda.gov/decaid/views/spiesDataMethods.html)).
  "Nurse logs" grow rows of seedlings; trees on stilt roots where the log rotted away.
  Sword fern carpets (1-1.5 m), moss 5-20 cm thick on everything, oxalis.
- **Colours**: deep green `#24452E`; hanging moss yellow-green `#8DA84A`; redwood bark cinnamon-red
  `#8A4A2E`; cedar bark stringy red-grey `#7A5A48`; Douglas-fir bark dark grey-brown deeply ridged
  `#4A3F38`. Light is blue-green and misty.
- **How it reads**: from above, an uneven, very tall canopy with deep shadow pits and a few
  giant crowns standing out; from below, trunks wider than a cart, everything green-furred, logs
  you climb over, ferns waist-high. Scale is the whole effect: giants 3-5x the "normal" tree.

## 5. Mediterranean scrub and woodland (maquis, garrigue, oak/pine woodland)

Sources: [Wikipedia: Mediterranean forests, woodlands, and scrub](https://en.wikipedia.org/wiki/Mediterranean_forests,_woodlands,_and_scrub),
[EUNIS maquis habitat](https://eunis.eea.europa.eu/habitats/8162).

- **Dominant trees**: holm oak 10-20 m (the most abundant tree in the region), cork oak 10-20 m
  (bark stripped every ~9-12 years shows red-orange trunk), Aleppo pine 10-20 m (dry edge,
  300-600 mm rain), stone/umbrella pine 12-25 m (flat parasol crown), Italian cypress 15-30 m
  (narrow column), olive 5-10 m (wild/cultivated), carob, strawberry tree 5-10 m, juniper 3-10 m
  ([Wikipedia: Mediterranean woodlands and forests](https://en.wikipedia.org/wiki/Mediterranean_woodlands_and_forests)).

**Structure**
- Maquis: dense evergreen shrubland 1.5-4 m, fairly closed; under drought, grazing and fire it
  becomes garrigue: low (0.3-1 m) and patchy with bare rock ([EUNIS](https://eunis.eea.europa.eu/habitats/8162)).
- Woodland ("dehesa"/"montado" pasture): 20-80 oaks/ha, 20-40 % cover, grass under.
- Closed holm-oak forest: 300-1,000 stems/ha, 70-90 % cover.

- **Shrubs**: rosemary (1-1.5 m, pale blue, winter-spring), lavender (0.5 m, purple, Jun-Jul),
  cistus/rock rose (1 m, white or pink, Apr-May), broom/gorse (1-3 m, bright yellow, spring),
  myrtle (white, summer), oleander along dry streams (2-5 m, pink, summer), kermes oak scrub.
- **Ground**: thin litter (1-3 cm, hard leaves), bare pale soil and limestone rock showing, dry
  grass gold in summer, little dead wood (fire and wood collection), terraces and stone walls.
- **Colours**: evergreen grey-green `#6B7A4E`, olive silver underside `#A8B09A`, holm oak dark
  `#3E4E32`; summer grass `#C9AE6A`; soil ochre `#B98E5A`, rock `#D8D0C0`. Bark: cork oak thick
  grey cork `#8A8074` or fresh-stripped red `#A0452E`; olive twisted grey `#7D776A`.
- **How it reads**: from above, round dark-green dots on a tan/ochre background, a few umbrella
  pines as flat discs and dark cypress pencils; from below, low gnarled trees, bright sky, spiky
  aromatic bushes, bright yellow/pink spring flowers.

## 6. Savanna

Source: [Wikipedia: Savanna](https://en.wikipedia.org/wiki/Savanna).

- **Dominant trees**: umbrella thorn acacia (*Vachellia tortilis*) 4-15 m, flat-topped; fever tree
  15-25 m (yellow bark, near water); baobab 5-25 m, trunk up to 10-14 m wide, can live 1,000+
  years; marula 10-18 m; mopane 4-18 m; candelabra euphorbia 5-12 m; Borassus palm in wetter
  savanna ([Wikipedia savanna genera](https://wikiwand.com/en/Savanna)).
- **Structure**: one scattered tree layer over a continuous grass layer (0.5-2 m tall in wet
  season). Sudan savanna woodland: 20-500 stems/ha
  ([2025 synthesis, Frontiers](https://www.frontiersin.org/journals/forests-and-global-change/articles/10.3389/ffgc.2025.1581188/pdf));
  Brazilian cerrado denser (800-3,300/ha but small). Tree cover 10-40 % in Africa; wet savannas
  held below closed canopy by fire and elephants
  ([FAO / continental tree-cover analysis](https://agris.fao.org/search/en/records/65dfdf6a0f3e94b9e5dd1515)).
  Trees often in clumps on termite mounds or along dry riverbeds.
- **Shrubs**: low thorny bushes 1-3 m (sicklebush, *Commiphora*), wild sage; flowering: flame
  lily, aloes (red-orange spikes, winter dry season).
- **Ground**: grass tufts, bare red/orange soil, termite mounds (1-5 m), very little dead wood
  (fire, termites, elephants eat it), occasional knocked-over tree.
- **Colours**: wet season grass `#8FA845`, dry season straw `#D8BF7A`; acacia leaves small
  grey-green `#7A8A4A`; soil red-ochre `#A6542E`; baobab bark pinkish-grey `#9C8A80`;
  fever tree bark sulphur yellow-green `#C8C26A`.
- **How it reads**: from above, scattered round/flat dark discs with strong cast shadows on
  yellow grass — the shadows matter as much as the trees. From below: wide sky, flat-topped
  crowns at head-to-house height, one giant baobab as a landmark.

## 7. Tropical rainforest

Sources: [Wikipedia: Tropical rainforest](https://en.wikipedia.org/wiki/Tropical_rainforest),
[Arbor Day: layers](https://www.arborday.org/programs/rainforest/layers-of-the-rain-forest.cfm).

- **Dominant trees** (hundreds of species; pick shapes not species):
  | Type | Height | Record |
  |---|---|---|
  | Dipterocarps (meranti) — Asia | 45-70 m | Menara (yellow meranti) 100.8 m, Sabah ([Wikipedia](https://en.wikipedia.org/wiki/Menara_(tree))) |
  | Kapok (*Ceiba*) — Americas/Africa | 40-60 m | ~70 m ([Guinness](https://www.guinnessworldrecords.com/world-records/404523-tallest-tropical-rainforest-trees)) |
  | Angelim vermelho — Amazon | 50-70 m | 88.5 m |
  | Brazil nut | 30-50 m | |
  | Strangler fig | 20-40 m | |
  | Palms, tree ferns (understory) | 3-20 m | |
- **Structure**: four classic layers — emergent (50-70 m, a few widely scattered trees per
  hectare), canopy (25-45 m, closed roof), understory (5-20 m: palms, young trees, tree ferns),
  forest floor (dark, ~2 % of sunlight). 400-700 stems/ha >10 cm thick; cover 90-100 %.
  Buttress roots 2-5 m tall on big trees; lianas (woody vines) and epiphytes (orchids, bromeliads).
- **Shrubs/flowers**: heliconia (1-4 m, red/yellow "lobster claws"), gingers, philodendron,
  bamboo thickets in gaps, ferns; flowering is year-round and mostly up in the canopy.
- **Ground**: leaf litter thin (1-2 cm) because it rots in months; fallen trunks 30-100 m3/ha but
  quickly covered in fungus/moss; big root mats; light gaps where a giant fell are crowded with
  saplings.
- **Colours**: canopy many greens `#2F6B2A` to `#5E9A2E`, glossy; emergent crowns often lighter or
  flowering (pink/yellow/purple bursts in season); bark pale grey-white `#C8C4B4` with lichen
  blotches; floor very dark `#2A2A1E`.
- **How it reads**: from above, a bumpy "broccoli" surface of crowns at many heights, a few
  emergent domes standing far above; from below, enormous pale buttressed trunks, vines, ferns,
  almost no sky.

## 8. Tropical dry forest

Source: [Wikipedia: Tropical and subtropical dry broadleaf forests](https://en.wikipedia.org/wiki/Tropical_and_subtropical_dry_broadleaf_forests).

- **Dominant trees**: teak 25-40 m (India/SE Asia), sal 25-35 m, guanacaste 20-35 m (huge
  spreading crown), gumbo-limbo 10-20 m (red peeling bark), ceiba, flamboyant/flame tree
  10-15 m, *Bursera*, tabebuia (pink/yellow trumpet trees) 10-25 m, baobab (Madagascar dry forest).
- **Structure**: canopy 10-25 m, lower than rainforest; understory of shrubs and thorny saplings;
  500-1,500 stems/ha, mostly thin. Cover 60-90 % in wet season; many trees drop all leaves in
  the 4-7 month dry season.
- **Shrubs**: lantana (1-2 m, orange/pink, all year), bougainvillea-type vines, cacti and
  agaves on rock, thorn scrub.
- **Ground**: dry leaves pile up 3-6 cm in dry season (fire risk), bare soil, termite mounds.
- **Colours**: wet season fresh `#6FA23A`; dry season leafless grey-brown `#8A7E6A`; mass bloom of
  leafless trees: pink tabebuia `#E07AB0`, yellow `#F0C83A`, flame tree scarlet `#E0442A`.
- **How it reads**: the season IS the look — green blanket vs. grey twig-field speckled with
  bright blossom crowns. Good for a "dry season" variant.

## 9. Desert and xeric shrubland

Sources: [Wikipedia: Deserts and xeric shrublands](https://en.wikipedia.org/wiki/Deserts_and_xeric_shrublands),
[NPS Joshua Tree plant communities](https://www.nps.gov/jotr/learn/nature/plant_communities.htm).

- **"Trees"**: Joshua tree 5-12 m (trees over 10 m rare) ([USFS FEIS](https://www.fs.usda.gov/database/feis/plants/tree/yucbre/all.html));
  saguaro cactus 12-15 m (record ~24 m); palo verde 5-10 m (green bark); mesquite 3-10 m;
  acacia; desert ironwood; date palm at oases 15-25 m; juniper/pinyon on desert hills 5-10 m.
- **Structure**: no canopy; shrubs spaced evenly (root competition) 1-5 m apart; total plant
  cover 2-20 % (<2 % counts as "sparse" at Joshua Tree NP). Trees 0-50/ha. Oases are tight
  clusters of palms around water.
- **Shrubs**: creosote bush (1-3 m, yellow flowers spring), sagebrush (0.5-2 m, silver-grey),
  ocotillo (wand stems, red tips), brittlebush (yellow), cholla cactus.
- **Ground**: bare sand/gravel `#D8C29A`, desert pavement, rocks; almost no litter; bleached dead
  branches and skeletons last decades.
- **Colours**: grey-green `#8C9A78`, silver sage `#B4B8A4`; soil sand to red `#C06A3A`.
- **How it reads**: from above, evenly spaced small dots on bare ground, long shadows; from
  below, open horizon, odd silhouettes (Joshua tree, saguaro) as landmarks.

## 10. Wetlands: swamp, marsh, mangrove

Sources: [Wikipedia: Swamp](https://en.wikipedia.org/wiki/Swamp),
[Arnold Arboretum: cypress knees](https://arboretum.harvard.edu/stories/cypress-knees-an-enduring-enigma/),
[Wikipedia: Mangrove](https://en.wikipedia.org/wiki/Mangrove).

**Dominant trees**
| Species | Height | Notes |
|---|---|---|
| Bald cypress | 30-37 m ([USFS FEIS](https://www.fs.usda.gov/database/feis/plants/tree/taxspp/all.html)) | wide flared base, "knees" commonly head-high, record ~4 m ([Arnold Arboretum](https://arboretum.harvard.edu/stories/cypress-knees-an-enduring-enigma/)) |
| Water tupelo | 25-30 m | swollen base |
| Black willow / alder | 10-20 m | swamp edges |
| Red mangrove | 5-25 m | arching stilt roots |
| Black mangrove | 5-20 m | pencil-like breathing roots poking from mud |
| Swamp red maple | 15-25 m | red in autumn |

- **Structure**: swamp = forested wetland, 300-800 stems/ha, cover 70-90 %, trees standing in
  water. Marsh = no trees, just reeds/cattails 1-3 m. Mangrove: dense tangle at the shore,
  canopy 5-25 m, low, uniform.
- **Shrubs/plants**: buttonbush (white ball flowers, summer), swamp rose (pink), iris (blue/yellow),
  cattails, reeds, water lilies, duckweed carpets.
- **Ground**: water surface, mud, floating logs, stumps of drowned trees, Spanish moss hanging
  from branches (grey-green `#9AA08A`).
- **Colours**: dark water `#2E3A2E` with green duckweed `#7FA040`; cypress feathery needles
  light green `#7BA05A`, rusty orange in autumn `#B8642E`; bark fibrous grey-red `#8A7462`.
- **How it reads**: from above, crowns with dark water between, reflections; from below, flared
  trunks rising from water, knees, hanging moss, fog.

## 11. Alpine and treeline

Sources: [Wikipedia: Treeline](https://en.wikipedia.org/wiki/Tree_line),
[NPS Glacier alpine vegetation](https://www.nps.gov/articles/000/upload/Alpine-vegetation-resource-brief-GLAC.pdf).

- **Dominant trees**: subalpine fir 10-20 m (narrow spire), Engelmann spruce 15-30 m, whitebark
  pine 5-15 m, Swiss stone pine (*Pinus cembra*) 10-20 m, European larch 20-35 m, mountain pine
  (*Pinus mugo*) shrub 1-3 m, bristlecone pine 5-15 m (oldest trees on Earth, ~4,800+ years).
- **Structure**: zoned uphill — closed forest, then open woodland with tree islands, then
  krummholz ("crooked wood": wind-flattened trees under 1.5 m, often flag-shaped with branches
  only on the downwind side), then alpine meadow. Treeline is usually defined by trees at least
  3 m tall ([Arctic, Antarctic & Alpine Research](https://informahealthcare.com/doi/abs/10.1080/15230430.2020.1794098)).
  Whitebark pine often founds tree islands; subalpine fir fills in below
  ([PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC4984493);
  [USFS FEIS whitebark pine](https://www.fs.usda.gov/database/feis/plants/tree/pinalb/all.html)).
- **Shrubs/flowers**: alpenrose rhododendron (0.5-1 m, pink-red, Jun-Jul), dwarf juniper, heather
  (purple, Aug), dwarf willow; meadow flowers (gentian blue, lupine purple).
- **Ground**: rock, scree, short grass, snow patches into summer, silver-weathered dead snags
  (bleached `#C8C0B0`).
- **Colours**: dark fir `#22402E`; larch autumn gold; rock grey `#8E8E88`; meadow `#7FA04A`.
- **How it reads**: from above, trees thin into clumps then dots then nothing, following valleys
  and sheltered spots; from below, short twisted wind-bent trees and gnarled dead snags against
  rock and sky.

## 12. Riparian (riverbank)

Source: [Wikipedia: Riparian forest](https://en.wikipedia.org/wiki/Riparian_forest).

- **Dominant trees**: willows (white/crack willow 15-25 m, weeping willow 10-20 m), black and
  Lombardy poplar 20-35 m, cottonwood 25-35 m, alder 15-25 m, plane/sycamore 25-35 m, ash, river
  red gum (Australia).
- **Structure**: a band 10-100 m wide along the water; tall fast-growing trees, dense shrubs at
  the water edge; 200-600 stems/ha; trees lean over the water. Pollarded willows (cut back to a
  knob each few years) in farmland.
- **Shrubs**: willow scrub, elder, dogwood (red stems in winter), meadowsweet (cream, summer),
  purple loosestrife, yellow iris, reeds.
- **Ground**: flood debris piles, driftwood logs, gravel bars, exposed roots on undercut banks,
  lots of moss and ferns in shade.
- **Colours**: willow silvery green `#8FA878`; poplar leaves flutter silver underside; autumn
  yellow `#D8C04A`; bark willow fissured grey `#7A7466`, poplar pale `#B0A890`.
- **How it reads**: from above, a winding ribbon of tree crowns following the water through
  open land; from below, arching willows dipping into water, columnar poplars as landmarks.

## 13. Orchards and cultivated trees

Sources: [apples.extension.org tree sizes](https://apples.extension.org/understanding-apple-tree-size-dwarf-semi-dwarf-and-standard/),
[Ontario orchard design](https://omafra.gov.on.ca/neworchard/english/apples/6design.html),
[Olive Australia grove layout](https://oliveaustralia.com.au/Olifax_Topics/Grove_Layout/grove_layout.html).

- **Trees**: apple (standard 6-9 m, semi-dwarf 4-5 m), pear 8-12 m (taller, upright), cherry
  8-12 m, plum 4-6 m, orange/lemon 4-8 m (evergreen, dense rounded), olive 4-8 m, walnut
  15-25 m, chestnut.

**Spacing (in rows)**
- Old standard apple: 40 x 40 ft (12 x 12 m) ≈ **100 trees/ha** ("40 per acre").
- Semi-dwarf: 16x22 ft to 10x14 ft ≈ **300-770 trees/ha**.
- Modern high-density: 1,500-2,500 trees/ha (trellised walls — not "fantasy" looking).
- Traditional olive grove: 10 x 10 to 12 x 12 m, **70-120 trees/ha** (range 30-200)
  ([Olive Times](https://www.oliveoiltimes.com/world/5-5-million-hectares-of-traditional-olive-groves-at-risk-of-abandonment/98974)).

- **Flowers/fruit by season**: apple blossom white-pink `#F4D8DC` (Apr-May), cherry white/pink
  `#F8E0E8` (Apr), pear pure white (Apr), plum white (Mar-Apr), orange blossom white (spring,
  fruit orange `#F08A1E` in winter), lemon yellow `#F2D83A` fruit year-round; apples red `#C0302A`
  or green `#9AC24A` Aug-Oct.
- **Ground**: mown grass between rows, bare strip under trees, ladders, baskets, windfall fruit;
  stone wall or hedge round the edge; no fallen logs.
- **How it reads**: from above, the GRID is what reads — evenly spaced round crowns in rows of
  equal size and age. From below: short trees with low branches, all alike, fruit/blossom colour.

## 14. Autumn deciduous (a seasonal variant, not a separate biome)

Sources: [USDA Forest Service: Why leaves change colour](https://www.fs.usda.gov/visit/fall-colors/science-of-fall-colors),
[Wikipedia: Autumn leaf color](https://en.wikipedia.org/wiki/Autumn_leaf_color).

Green chlorophyll breaks down; yellow/orange pigments (carotenoids) were there all along; reds and
purples (anthocyanins) are made fresh in sunny, cool autumns. Oaks hold brown leaves into winter.

| Tree | Autumn colour | Hex |
|---|---|---|
| Sugar maple | orange to scarlet | `#E8702A`, `#C8281E` |
| Red maple | bright red | `#C0201E` |
| Japanese maple | crimson | `#A81830` |
| Birch, aspen, poplar, larch | gold-yellow | `#E8C232` |
| Beech | copper-orange then russet | `#C2762A` |
| Oak | rusty brown / deep red (red oak) | `#8E4A22` |
| Sweetgum / dogwood | purple-red | `#7A2A3E` |
| Ash, hornbeam | pale yellow | `#D8C86A` |

Peak lasts 1-3 weeks; colours vary tree to tree (genetics), and sunny edges colour before
shaded interiors. Ground gets a fresh 3-8 cm litter layer, orange-brown leaf piles in hollows.

- **How it reads**: from above, a patchwork quilt — no two neighbouring crowns exactly the same
  colour, a few stubborn greens and evergreen darks between. That variety is the key.

## 15. Extra biome worth adding: fantasy "elder grove" (ancient woodland)

Real reference: ancient wood-pasture and old-growth oak, e.g. Białowieża Forest (oaks 35-40 m,
dead wood 100-150+ m3/ha) ([Wikipedia: Białowieża Forest](https://en.wikipedia.org/wiki/Bia%C5%82owie%C5%BCa_Forest)).
Few huge trees (10-40/ha), each with a big clear ring around it, many dead snags and fallen
giants, holly and yew understory, moss-covered everything. Works as the home of `elder_oak`.

# How to mimic in a stylized game

General rules learned from the numbers above:

1. **Density per 100 x 100 m (= 1 ha) in-game should be lower than real life** for mature trees.
   Real forests are 300-3,000 stems/ha but most are thin understory trees. Stylized trees have
   2-4x wider crowns than real ones (readability), so count crowns, not stems: aim to roughly
   cover the real canopy cover % with your crown sizes.
   Rule of thumb: `trees_per_ha ≈ canopy_cover% x 10000 / (π x crown_radius²)`.
   E.g. 85 % cover with 6 m radius crowns → ~75 big trees/ha + undergrowth.
2. **Size classes**: real forests have many more small trees than big ones (a "reverse J" curve).
   Managed/young forests: few ancients. Old-growth: 5-15 % big, plus dead.
3. **Dead wood is a "how old is this forest" dial**: 0 for orchards, low for managed woods,
   very high for PNW rainforest and elder groves.
4. **Clumping**: real trees are not uniform random. Savanna = clumps; desert = evenly spaced;
   orchards = grid; boreal = even-aged patches; riparian = ribbon.
5. **Colour variance**: give every crown a small random hue/brightness shift (±5-10 %),
   larger in autumn (pick from a palette per species).

Size classes used below: `sapling` (<20 % of mature height), `young` (20-60 %), `mature`
(60-100 %), `ancient` (100-130 %, wider trunk, gnarlier), `giant` (150 %+ — a landmark).

Density numbers are **game trees per 100 x 100 m**, assuming roughly 1.5-2x real crown width.
Shrub/ground numbers are **counts per 100 x 100 m**.

Kit species ids marked **(new)** are on the planned list and do not exist yet.

### temperate_deciduous
```json
{
  "species": { "beech": 0.30, "oak": 0.30, "ancient_oak": 0.04, "gnarled_oak": 0.04,
               "maple": 0.10, "silver_birch": 0.08, "birch": 0.04, "holly": 0.05, "dead_snag": 0.05 },
  "sizes":   { "sapling": 0.25, "young": 0.30, "mature": 0.35, "ancient": 0.08, "giant": 0.02 }, "density": 70,
  "shrubs":  { "holly": 0.25, "elderflower": 0.15, "rose_bush": 0.10, "fern_clump": 0.35, "boxwood": 0.05, "gorse": 0.10, "count": 120 },
  "ground":  { "fallen_log": 6, "stump": 8, "leaf_pile": 25, "moss_patch": 15 },
  "colours": "spring #B5D65A, summer #4F7A2E, autumn beech #C2762A; beech bark #9EA3A0, oak bark #5E5448"
}
```
Needs new: `maple`, `holly`, `elderflower`, `fern_clump`, `rose_bush` (dog rose). Optional: `boxwood`, `gorse`.

### temperate_mixed
```json
{
  "species": { "oak": 0.15, "beech": 0.10, "maple": 0.15, "pine": 0.15, "spruce": 0.12, "fir": 0.10,
               "birch": 0.08, "aspen": 0.07, "dead_snag": 0.04, "dead_pine": 0.04 },
  "sizes":   { "sapling": 0.25, "young": 0.35, "mature": 0.32, "ancient": 0.07, "giant": 0.01 }, "density": 85,
  "shrubs":  { "rhododendron": 0.20, "fern_clump": 0.40, "holly": 0.15, "elderflower": 0.10, "lilac": 0.05, "boxwood": 0.10, "count": 110 },
  "ground":  { "fallen_log": 8, "stump": 6, "leaf_pile": 15, "moss_patch": 25, "needle_bed": 15 },
  "colours": "conifers #2E4A36 vs broadleaf #5E8A3A; key look is dark spires through soft blobs"
}
```
Needs new: `maple`, `aspen`, `rhododendron`, `fern_clump`, `holly`. (`lilac` only for village edges.)

### boreal_taiga
```json
{
  "species": { "spruce": 0.45, "pine": 0.15, "larch": 0.12, "fir": 0.08, "birch": 0.07, "aspen": 0.05,
               "dead_snag": 0.04, "dead_pine": 0.04 },
  "sizes":   { "sapling": 0.30, "young": 0.40, "mature": 0.28, "ancient": 0.02, "giant": 0.0 }, "density": 120,
  "clumping": "even-aged patches 30-80 m across; occasional burn scar with birch/aspen + snags",
  "shrubs":  { "fern_clump": 0.15, "heather": 0.25, "juniper": 0.20, "berry_shrub": 0.40, "count": 150 },
  "ground":  { "fallen_log": 10, "stump": 4, "moss_patch": 50, "lichen_patch": 30, "root_plate": 2 },
  "colours": "spruce #1F3A2C, larch autumn #D8A93A, birch/aspen autumn #E2C03C, lichen #C9CDB8"
}
```
Note: use thin/narrow spruce scale (height:width ≈ 4:1). Needs new: `larch`, `aspen`, `juniper`,
`heather`, `fern_clump` (berry shrub can reuse `heather` with a red-berry tint).

### temperate_rainforest
```json
{
  "species": { "redwood": 0.12, "fir": 0.20, "spruce": 0.15, "cedar": 0.18, "maple": 0.08,
               "story_fern_a": 0.04, "story_fern_b": 0.03, "dead_snag": 0.08, "dead_pine": 0.04,
               "willow": 0.03, "birch": 0.05 },
  "sizes":   { "sapling": 0.25, "young": 0.25, "mature": 0.30, "ancient": 0.12, "giant": 0.08 }, "density": 45,
  "shrubs":  { "fern_clump": 0.55, "rhododendron": 0.15, "elderflower": 0.10, "holly": 0.05, "salal_bush": 0.15, "count": 220 },
  "ground":  { "fallen_log": 25, "nurse_log": 6, "stump": 10, "moss_patch": 60, "leaf_pile": 5 },
  "colours": "deep green #24452E, hanging moss #8DA84A, redwood bark #8A4A2E, cedar bark #7A5A48; blue-green fog"
}
```
Giants should be 3-5x normal tree height and 3-6x trunk width. Fewer trees, huge logs.
Needs new: `redwood`, `maple` (bigleaf), `rhododendron`, `fern_clump`, `holly`, `elderflower`.

### mediterranean
```json
{
  "species": { "olive": 0.25, "cedar": 0.10, "pine": 0.15, "cypress_italian": 0.10, "gnarled_oak": 0.20,
               "juniper": 0.10, "lemon": 0.05, "orange": 0.05 },
  "sizes":   { "sapling": 0.15, "young": 0.30, "mature": 0.40, "ancient": 0.13, "giant": 0.02 }, "density": 30,
  "shrubs":  { "gorse": 0.25, "rosemary_lavender": 0.25, "rose_bush": 0.10, "boxwood": 0.15, "juniper": 0.15, "heather": 0.10, "count": 180 },
  "ground":  { "fallen_log": 1, "stump": 2, "rock": 30, "dry_grass": 60, "leaf_pile": 2 },
  "colours": "grey-green #6B7A4E, olive silver #A8B09A, summer grass #C9AE6A, ochre soil #B98E5A, cork-red trunk #A0452E"
}
```
Gnarled oak here stands in for holm/cork oak (dark, round, evergreen). `cypress` in the kit
list is the *swamp* cypress; the tall Italian column cypress is a different shape — suggest a
separate id (`cypress_italian`) or a `cypress` variant flag. Needs new: `olive`, `juniper`,
`gorse`, `boxwood`, `rose_bush`, `heather`, `lemon`, `orange`; lavender/rosemary has no id yet
(could be a `heather` recolour in pale purple).

### savanna
```json
{
  "species": { "acacia": 0.65, "baobab": 0.08, "palm_fan": 0.07, "gnarled_oak": 0.05, "dead_snag": 0.05, "fever_tree": 0.10 },
  "sizes":   { "sapling": 0.15, "young": 0.30, "mature": 0.45, "ancient": 0.08, "giant": 0.02 }, "density": 12,
  "clumping": "clusters of 2-6 around termite mounds / dry riverbeds; 1 baobab landmark per few hectares",
  "shrubs":  { "gorse": 0.30, "thorn_bush": 0.50, "aloe": 0.20, "count": 60 },
  "ground":  { "fallen_log": 1, "stump": 0, "termite_mound": 3, "grass_tuft": 300, "rock": 10 },
  "colours": "wet grass #8FA845 / dry straw #D8BF7A, acacia leaf #7A8A4A, red soil #A6542E; strong cast shadows"
}
```
Needs new: `acacia`, `baobab`. `fever_tree` can be an `acacia` variant with a yellow trunk.
`gorse` can stand in for thorny scrub.

### tropical_rainforest
```json
{
  "species": { "emergent_broadleaf": 0.062, "palm_fan": 0.20, "story_fern_a": 0.08, "story_fern_b": 0.07, "story_fern_c": 0.05,
               "bamboo": 0.07, "broadleaf_canopy": 0.40, "dead_snag": 0.05 },
  "sizes":   { "sapling": 0.30, "young": 0.30, "mature": 0.28, "ancient": 0.07, "giant": 0.05 }, "density": 110,
  "shrubs":  { "fern_clump": 0.45, "heliconia_like": 0.20, "bamboo": 0.155, "rhododendron": 0.15, "count": 300 },
  "ground":  { "fallen_log": 8, "stump": 2, "moss_patch": 30, "root_buttress": 15, "leaf_pile": 5 },
  "colours": "canopy #2F6B2A..#5E9A2E, glossy; pale trunks #C8C4B4; occasional flowering emergent (pink/yellow)"
}
```
The kit has no real tropical canopy tree; `broadleaf_canopy` can be a recoloured `beech`/`oak`
with a flatter, wider crown, and `emergent_broadleaf` a scaled `elder_oak` with pale bark and
buttress roots. Needs new: `bamboo`, `fern_clump`, `rhododendron`; tree ferns
(`story_fern_a/b/c`) exist. A dedicated `kapok`/`buttress_tree` would be the single biggest win.

### tropical_dry
```json
{
  "species": { "acacia": 0.25, "baobab": 0.06, "blossom_tree": 0.15, "palm_fan": 0.10, "gnarled_oak": 0.20, "bamboo": 0.10, "dead_snag": 0.14 },
  "sizes":   { "sapling": 0.20, "young": 0.35, "mature": 0.38, "ancient": 0.06, "giant": 0.01 }, "density": 60,
  "seasons": "dry season: 70% of trees leafless (bare-branch variant), 10% in bright bloom",
  "shrubs":  { "gorse": 0.30, "rose_bush": 0.15, "thorn_bush": 0.40, "bamboo": 0.15, "count": 120 },
  "ground":  { "fallen_log": 3, "stump": 2, "leaf_pile": 30, "termite_mound": 1, "rock": 15 },
  "colours": "wet #6FA23A, dry bare #8A7E6A, bloom pink #E07AB0 / yellow #F0C83A / scarlet #E0442A"
}
```
`blossom_tree` with pink/yellow/scarlet palette = trumpet trees and flame trees. Needs new: `acacia`, `baobab`, `bamboo`.

### desert_xeric
```json
{
  "species": { "juniper": 0.35, "acacia": 0.25, "palm_fan": 0.15, "dead_snag": 0.15, "dead_pine": 0.10 },
  "sizes":   { "sapling": 0.20, "young": 0.35, "mature": 0.35, "ancient": 0.10, "giant": 0.0 }, "density": 3,
  "clumping": "evenly spaced (minimum distance rule); palms only in tight oasis clusters near water",
  "shrubs":  { "gorse": 0.30, "heather": 0.10, "sage_bush": 0.45, "juniper": 0.15, "count": 80 },
  "ground":  { "fallen_log": 0, "bleached_branch": 4, "rock": 60, "stump": 1 },
  "colours": "grey-green #8C9A78, silver sage #B4B8A4, sand #D8C29A, red rock #C06A3A"
}
```
Missing shapes: cactus (saguaro), Joshua tree. Needs new: `juniper`, `acacia`, `gorse`.
`sage_bush` can be a grey-silver `boxwood` recolour.

### swamp_wetland
```json
{
  "species": { "cypress": 0.45, "willow": 0.20, "maple": 0.10, "dead_snag": 0.15, "gnarled_oak": 0.10 },
  "sizes":   { "sapling": 0.15, "young": 0.30, "mature": 0.40, "ancient": 0.12, "giant": 0.03 }, "density": 55,
  "shrubs":  { "fern_clump": 0.30, "rose_bush": 0.10, "elderflower": 0.15, "reeds": 0.45, "count": 200 },
  "ground":  { "fallen_log": 10, "stump": 15, "cypress_knee": 80, "lily_pad": 60, "hanging_moss_per_tree": 0.6 },
  "colours": "water #2E3A2E + duckweed #7FA040, cypress #7BA05A (autumn #B8642E), bark #8A7462, moss #9AA08A"
}
```
Coastal variant `mangrove_coast`: `mangrove` 0.85, `palm_fan` 0.10, `dead_snag` 0.05; density 90;
sizes mostly young/mature; ground = mud + stilt roots.
Needs new: `cypress` (swamp), `mangrove`, `maple`, `fern_clump`, `elderflower`, `rose_bush`.

### alpine_treeline
```json
{
  "species": { "fir": 0.35, "spruce": 0.20, "pine": 0.15, "larch": 0.12, "dead_pine": 0.10, "dead_snag": 0.08 },
  "sizes":   { "sapling": 0.20, "young": 0.45, "mature": 0.30, "ancient": 0.05, "giant": 0.0 }, "density": "40 at the bottom of the band → 5 at the top (fade by altitude); krummholz above",
  "variant": "krummholz = 0.2-0.4x height, 1.5x width, flag-shaped (branches on downwind side)",
  "shrubs":  { "rhododendron": 0.30, "juniper": 0.30, "heather": 0.40, "count": 100 },
  "ground":  { "fallen_log": 3, "stump": 1, "rock": 80, "snow_patch": 10, "bleached_snag": 4 },
  "colours": "dark fir #22402E, larch gold in autumn, rock #8E8E88, meadow #7FA04A, bleached wood #C8C0B0"
}
```
Needs new: `larch`, `juniper`, `rhododendron` (alpenrose), `heather`.

### riparian
```json
{
  "species": { "willow": 0.40, "poplar": 0.25, "aspen": 0.08, "silver_birch": 0.07, "oak": 0.07, "dead_snag": 0.05, "alder_like_birch": 0.08 },
  "sizes":   { "sapling": 0.20, "young": 0.35, "mature": 0.35, "ancient": 0.08, "giant": 0.02 }, "density": "80 within 15 m of water, fading to 0 by 40-60 m",
  "shrubs":  { "elderflower": 0.25, "reeds": 0.35, "fern_clump": 0.20, "rose_bush": 0.10, "hydrangea": 0.10, "count": 160 },
  "ground":  { "fallen_log": 12, "driftwood_pile": 3, "stump": 5, "gravel_bar": 2, "moss_patch": 15 },
  "colours": "willow #8FA878 with silver underside, autumn #D8C04A, bark #7A7466 / poplar #B0A890; trees lean toward water"
}
```
Needs new: `aspen`, `elderflower`, `fern_clump`, `rose_bush`, `hydrangea` (garden/village banks only).

### orchard (and cultivated groves)
```json
{
  "layout": "grid: 10-12 m spacing (old standard / olive) or 5-7 m (semi-dwarf); rows ±0.5 m jitter",
  "variants": {
    "apple_orchard":  { "apple": 1.0 },
    "mixed_orchard":  { "apple": 0.40, "pear": 0.25, "cherry": 0.20, "plum": 0.15 },
    "citrus_grove":   { "orange": 0.6, "lemon": 0.4 },
    "olive_grove":    { "olive": 1.0 }
  },
  "sizes":   { "sapling": 0.05, "young": 0.15, "mature": 0.75, "ancient": 0.05, "giant": 0.0 }, "density": "100 (12 m grid) for old/olive; 250-300 (6 m grid) for semi-dwarf",
  "shrubs":  { "boxwood": 0.30, "rose_bush": 0.20, "lilac": 0.20, "hydrangea": 0.15, "holly": 0.15, "count": 25, "placement": "hedge along edges only" },
  "ground":  { "fallen_log": 0, "stump": 1, "windfall_fruit": 40, "basket_ladder": 3, "mown_path": "between rows" },
  "colours": "blossom apple #F4D8DC, cherry #F8E0E8, pear white; fruit apple #C0302A/#9AC24A, orange #F08A1E, lemon #F2D83A"
}
```
Needs new: `apple`, `pear`, `cherry`, `plum`, `orange`, `lemon`, `olive`, `boxwood`, `lilac`,
`hydrangea`, `rose_bush`, `holly`. (`blossom_tree` can stand in for cherry until it exists.)

### autumn_deciduous (seasonal palette swap)
```json
{
  "base": "temperate_deciduous or temperate_mixed",
  "species": { "autumn_maple": 0.25, "maple": 0.10, "oak": 0.20, "beech": 0.15, "birch": 0.10, "aspen": 0.08, "larch": 0.04, "pine": 0.05, "spruce": 0.03 },
  "palette_per_crown": {
    "autumn_maple": ["#E8702A", "#C8281E", "#A81830", "#F0A030"],
    "beech":        ["#C2762A", "#8E4A1E", "#B8862A"],
    "oak":          ["#8E4A22", "#9A7A3C", "#6E5A2A"],
    "birch|aspen|larch": ["#E8C232", "#F0D050", "#D8A93A"],
    "keep_green":   0.08
  },
  "ground":  { "leaf_pile": 60, "fallen_log": 6, "stump": 6, "leaf_litter_tint": "#A0642A" }
}
```
Rule: neighbouring crowns must differ (never paint a whole patch one colour); 5-10 % still green.
Needs new: `maple`, `aspen`, `larch`.

### elder_grove (fantasy ancient woodland)
```json
{
  "species": { "elder_oak": 0.10, "ancient_oak": 0.25, "gnarled_oak": 0.20, "oak": 0.15, "beech": 0.10, "holly": 0.08, "dead_snag": 0.12 },
  "sizes":   { "sapling": 0.10, "young": 0.15, "mature": 0.30, "ancient": 0.30, "giant": 0.15 }, "density": 25,
  "spacing": "clear ring of 1.5x crown radius around each giant; 1 elder_oak per hectare as a landmark",
  "shrubs":  { "holly": 0.35, "fern_clump": 0.40, "elderflower": 0.15, "rhododendron": 0.10, "count": 90 },
  "ground":  { "fallen_log": 15, "stump": 6, "moss_patch": 50, "leaf_pile": 20, "root_arch": 4 },
  "colours": "deep moss green trunks #4E6A34, warm canopy #4F7A2E, god-ray light; bark #4E443A"
}
```
Needs new: `elder_oak`, `holly`, `fern_clump`, `elderflower`, `rhododendron`.

## Which planned ids each biome needs (summary)

| Biome | Planned (new) ids needed |
|---|---|
| temperate_deciduous | maple, holly, elderflower, fern_clump, rose_bush (gorse, boxwood optional) |
| temperate_mixed | maple, aspen, rhododendron, fern_clump, holly (lilac optional) |
| boreal_taiga | larch, aspen, juniper, heather, fern_clump |
| temperate_rainforest | redwood, maple, rhododendron, fern_clump, holly, elderflower |
| mediterranean | olive, juniper, gorse, boxwood, rose_bush, heather, lemon, orange (+ italian cypress shape) |
| savanna | acacia, baobab, gorse |
| tropical_rainforest | bamboo, fern_clump, rhododendron (+ a buttress/kapok tree would help most) |
| tropical_dry | acacia, baobab, bamboo |
| desert_xeric | juniper, acacia, gorse (+ cactus / Joshua tree shapes not on list) |
| swamp_wetland | cypress, mangrove, maple, fern_clump, elderflower, rose_bush |
| alpine_treeline | larch, juniper, rhododendron, heather |
| riparian | aspen, elderflower, fern_clump, rose_bush, hydrangea |
| orchard | apple, pear, cherry, plum, orange, lemon, olive, boxwood, lilac, hydrangea, rose_bush, holly |
| autumn_deciduous | maple, aspen, larch |
| elder_grove | elder_oak, holly, fern_clump, elderflower, rhododendron |

- **Most reused new ids (build first):** `fern_clump` (8 biomes), `maple` (5), `rhododendron` (5),
  `holly` (5), `elderflower` (5), `juniper` (4), `rose_bush` (5), `acacia` (3), `larch` (3),
  `aspen` (4). Fruit trees only matter for orchards.
- **Gaps not on the planned list** that would noticeably improve realism: a tropical
  buttress/kapok tree, a narrow Italian (column) cypress distinct from swamp cypress, a cactus /
  Joshua tree, reeds/cattails, and lavender/rosemary (could be recolours of `heather`).

Ground details referenced above that the kit may not have yet: fallen_log, nurse_log, stump,
leaf_pile, moss_patch, lichen_patch, needle_bed, root_plate, root_buttress, cypress_knee,
lily_pad, termite_mound, rock, snow_patch, driftwood_pile, windfall_fruit, grass_tuft.
