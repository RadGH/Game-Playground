# Crypt and Crown: plan

An action RPG seen from above, 1-4 players, couch and online in any mix, always split screen. Folder `cryptandcrown`, unit and slug the same.
Radley's words and his 30 answers: `D:\playground\agent\arpg-checklist.md`. They win over this file.

## 1. What it has to feel like
- **Hordes come apart.** Chain lightning goes into 30 enemies and forks until all of them are hit, once talents and gear allow it. Bodies fly, drops rain.
- **Builds bend spells.** Ranks are felt (20%+ each), upgrades change what a spell does, rare and legendary affixes give a spell a second nature ("your Fireball leaves a pool that gives mana").
- **Everybody has their own screen.** Own view, own windows, own pad focus. Nobody's menu covers or stops anybody else. Only when every player of a party is in a menu does the world wait.
- **Easy to judge loot.** One square per item, one clear better / worse / sidegrade mark, the two cards side by side, green and red numbers.
- **A finished game look.** No first-version screens. Chunky painted Twenty Ages look, zoomable from the whole fight to the face of your hero.

## 2. Rules in short
- Six skill places: basic (free), four, ultimate; plus dodge and potion. Mana is the only brake; only ultimate and dodge have a waiting time. Potion charges come back from kills.
- Level 1-100. A level gives one **skill point** (class tree) and one **web point** (passive web, ~150 points to have with quests). Respec in town, cheap.
- Class tree: ten active skills, each 5 ranks (each +25% or more) and four upgrades that change it. Shared passive web: nine regions, small (+), notable, and keystone nodes.
- **Support stones** (PoE support gems): each skill place opens 1-3 sockets as you level; a stone in the socket changes that skill. **Auras** hold back a share of mana while on.
- **Crafting shards** (currency): make magic, make rare, reroll, add, remove, lock one, reroll numbers. **Salvage** gives dust and shards. **Patterns** unlock by level; the strongest are found as recipes and learned by using them.
- Ten slots: helm, chest, gloves, boots, belt, amulet, two rings, main hand, off hand. Normal, magic (2), rare (4-6), legendary (fixed effect + affixes). Class gear carries class affixes.
- Dying: friends revive; alone you are back at the last waypoint, nothing lost, the dead stay dead.
- Enemies: normal, magic packs, rare leaders with powers, legendary ones with a name. Loot share: own (default), group, roll, free for all.
- Mercenary: one each, alone or with one friend: guard, archer, healer.

## 3. The world
The old king was buried with his crown. Someone opened the crypt, broke the crown, and gave the pieces to the dead.
Act 1 **The Moor** (autumn, graves, candle light), act 2 **The Drowned Coast**, act 3 **The Ash Throne**.
Act 1 first slice: **Stonewell** (town) → **The Old Road** (level 1-4, way-stone half way) → **Burial Field** (4-7, way-stone) → **The Lower Crypt**, two floors (7-9) → **The Bell Warden** (boss).
The route, towns and way-stones are fixed. Side paths, dungeons and enemies come from a seed per game.

## 4. How it is built
Plain HTML / CSS / ES modules, no build step. Node 22 room server holds the truth, heroes live there.
| Folder | What |
|---|---|
| `js/data/` | Tables only: `classes`, `skills`, `web`, `affixes`, `bases`, `legends`, `monsters`, `areas`, `stones`, `crafts` |
| `js/sim/` | Rules, no browser and no Node parts, seeded: `stats`, `zone` (one running area), `fight`, `cast`, `brain` (monsters), `minions`, `loot`, `items`, `hero`, `town`, `gen` (areas), `grid` |
| `js/net/` | `pack` (frames), `link` (the page's connection), `predict` (own hero moves at once) |
| `server/` | `main.mjs` rooms + zones, `heroes.mjs` store |
| `js/render/` | `figures` (people and monsters, instanced), `land`, `lights`, `views` (split screen), `spells` (Spell Kit bridge) |
| `js/ui/` | one instance of everything per player: `view`, `nav` (pad / keys / mouse), `windows`, `bag`, `sheet`, `tree`, `web`, `map`, `card` (items + compare), `words` (the one printer of numbers) |
| `assets/models/` | our packs, full size; `tools/slim.py` makes the small copies in `assets/slim/` the page loads |
| `tools/art/` | Blender scripts, built on `../twentyages/tools/art` |

**Units:** 1 unit = 1 m, x east, y north (drawn at z = -y), 20 ticks a second. Walk grid cells 0.5 m. Angles in radians, 0 = east, counter-clockwise.

### The stat language (everything that gives anything uses it)
A mod is `{ s, op, v, t?, k?, f? }`. `s` stat, `op` `add` | `inc` (added up) | `more` (multiplied), `v` a number (0.25 = 25%) or `[lo, hi]` for flat damage, `t` tags the skill must all have, `k` only this skill. A behaviour is `{ f: 'manaPool', k: 'fireball', v }`.
Items, tree ranks, upgrades, web nodes, stones, auras, buffs are all lists of mods. `stats.js` turns hero + lists into one sheet; `skillOf(hero, id)` gives the numbers a cast really uses. `ui/words.js` prints mods and skills from the same values. Nothing else may print or compute them.

### Figures (models that move)
Same table idea as Twenty Ages (`docs/ART.md` there: `rigs.json`, `rigs.bin`, `manifest.json`, one atlas), with three additions:
1. **Two bones per vertex**: attributes `_BONE` (a), `_BONEB` (b), `_MIX` (0 = all a, 1 = all b). Old packs lack b and mix: treated as 0.
2. **Two clips at once**: bones below index `split` in rigs.json follow the lower clip (walk), the others the upper clip (cast, swing).
3. **Gear pieces** are their own models on the same skeleton: `manifest[id].slot` = `helm chest gloves boots belt main off`, `hides: ['hair', 'torso', …]` names the body pieces it replaces. A hero is drawn as: body pieces not hidden + worn pieces.

## 5. Rounds
- **R1 (slice):** everything in section 2 that the slice needs, Sorcerer + Necromancer, act 1 up to the Bell Warden, character select with all ten, bag / sheet / tree / web / map at final quality, town with merchant, smith (salvage, craft), stash, mercenary; couch 1-4 + rooms. Live.
- **R2+:** one hero at a time, rest of act 1, arena, random missions, acts 2 and 3, Nightmare / Hell, endless.
