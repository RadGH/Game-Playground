"""Which model goes in which pack. A dict instead of a function means: draw another model, tinted and scaled."""
import people as P, creatures as C, buildings as D, nature as N, heroes as H, places as L, power as W, fortress as F, empire as E, wild as Y, rebels as Z, modern as O, biomes as B, keep as K, sea as S, fleet as Q, plus as U, plusunits as X
PACKS = {
    'people': {
        'worker': P.worker, 'club-fighter': P.club_fighter, 'improved-club-fighter': P.improved_club, 'stone-club-fighter': P.stone_club, 'mace-fighter': P.mace_fighter, 'stone-thrower': P.stone_thrower, 'spear-thrower': P.spear_thrower,
        'swordsman': P.swordsman, 'fine-swordsman': P.fine_swordsman, 'master-swordsman': P.master_swordsman, 'archer': P.archer, 'improved-archer': P.improved_archer, 'warrior': P.warrior,
        'horseman': C.horseman, 'catapult': C.catapult, 'settler-wagon': C.settler_wagon,
    },
    'enemies': {
        'troll': P.troll, 'troll-berserker': P.troll_berserker, 'troll-warlord': P.troll_warlord, 'rebel-slave': P.rebel_slave, 'rebel-brute': P.rebel_brute, 'rebel-poacher': P.rebel_poacher, 'rebel-duelist': P.rebel_duelist, 'dread-captain': P.dread_captain, 'night-lord': P.night_lord,
        'young-spider': C.young_spider, 'spider': C.grown_spider, 'stalker': C.stalker,
        'sludge-minion': C.sludge, 'greater-sludge-minion': {'same': 'sludge-minion', 'tint': [.80, .95, 1.0], 'scale': 1.35}, 'huge-sludge-minion': {'same': 'sludge-minion', 'tint': [1.0, .78, .62], 'scale': 1.8},
    },
    'buildings': {
        'wooden-town-hall': D.wooden_town_hall, 'stone-town-hall': D.stone_town_hall, 'hut': D.hut, 'small-house': D.small_house, 'house': D.house, 'large-house': D.large_house, 'farm': D.farm, 'woodcutters-house': D.woodcutters_house, 'campfire': D.campfire, 'fire-pit': D.fire_pit,
        'watch-tower': D.watch_tower, 'guard-tower': D.guard_tower, 'stone-shooting-tower': D.stone_shooting_tower, 'foundation': D.foundation, 'wooden-barracks': D.wooden_barracks, 'improved-barracks': D.improved_barracks, 'archery-range': D.archery_range, 'stables': D.stables, 'siege-workshop': D.siege_workshop, 'science-laboratory': D.science_laboratory,
        'scaffold-2': D.scaffold(2), 'scaffold-4': D.scaffold(4), 'scaffold-8': D.scaffold(8),
    },
    'walls': {
        'wooden-wall-post': D.wood_post, 'wooden-wall-straight': D.wood_straight, 'wooden-wall-gate-closed': D.wood_gate_closed, 'wooden-wall-gate-open': D.wood_gate_open,
        'strong-wall-post': D.strong_post, 'strong-wall-straight': D.strong_straight, 'strong-wall-gate-closed': D.strong_gate_closed, 'strong-wall-gate-open': D.strong_gate_open,
        # the ids the game's data uses, for icons and placing; the game swaps in the piece that fits its neighbours
        'wooden-wall': {'same': 'wooden-wall-straight'}, 'wooden-gate': {'same': 'wooden-wall-gate-closed'}, 'wooden-gate-open': {'same': 'wooden-wall-gate-open'}, 'strong-wall': {'same': 'strong-wall-straight'}, 'strong-gate': {'same': 'strong-wall-gate-closed'}, 'strong-gate-open': {'same': 'strong-wall-gate-open'},
    },
    'nature': {
        'tree-1': N.tree(1), 'tree-2': N.tree(2), 'tree-3': N.tree(3), 'tree-4': N.tree(4), 'pine-1': N.pine(1), 'pine-2': N.pine(2), 'dead-tree': N.dead_tree, 'stump': N.stump, 'rock-1': N.rock(1), 'rock-2': N.rock(2), 'rock-3': N.rock(3), 'bush': N.bush, 'mushrooms': N.mushrooms, 'flowers': N.flowers, 'lily-pads': N.lilypads,
        'bones': N.bones, 'brazier': N.brazier, 'crates': N.crates, 'ruin-column': N.ruin_column, 'ruin-arch': N.ruin_arch,
    },
    # batch 2
    'heroes': H.PEOPLE2, 'mercenaries': H.MERCS, 'town': H.TOWN, 'places': L.HERO_BUILDS, 'items': L.ITEMS, 'late': W.LATE, 'fortress': F.FORTRESS,
    # batch 3
    'civic': dict(E.CIVIC, **{'hut-site': {'same': 'foundation'}, 'camp-campfire': {'same': 'campfire'}}), 'soldiers': E.SOLDIERS, 'walls2': E.WALLS2,
    'wild': Y.WILD, 'rebels': Z.REBELS,
    'modern': O.MODERN, 'troops': O.TROOPS, 'defence': O.DEFENCE, 'plants': O.PLANTS,
    # random maps: other climates, the Emperor's fortress, the refugee camp
    'biomes': B.BIOMES, 'keep': K.KEEP, 'camp': B.CAMP,
    # the expansion: ships and harbours
    'fleet': Q.FLEET, 'sea': S.SEA, 'plus': U.PLUS, 'plus-units': X.UNITS, 'plus-people': X.PEOPLE,
}
SCALE = {**Y.SCALE, **Z.SCALE, **O.SCALE, **X.SCALE}                                 # drawn bigger or smaller than modelled
# ids that are not in data/units.json
PROPS = set(PACKS['nature']) | set(PACKS['items']) | set(PACKS['biomes']) | set(PACKS['keep']) | set(PACKS['camp']) | {k for k in {**PACKS['walls'], **PACKS['walls2'], **PACKS['defence']} if '-wall-' in k} | {'scaffold-2', 'scaffold-4', 'scaffold-8'} | set(PACKS['sea']) | set(PACKS['fleet']) | set(PACKS['plus']) | set(PACKS['plus-units']) | set(PACKS['plus-people'])
SUNK = set(PACKS['sea']) | set(Q.SHIPS) | {'kraken', 'sea-mine', 'shot-rocket', 'shot-torpedo'}                                                # these reach below Z = 0 (the water's surface)
