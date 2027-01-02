// Which rules a match is played by: the normal game, or one of the custom games. Used when a match starts and when a saved one is opened.
import { World } from '../world.js'; import { BarracksWar } from './barracks.js'; import { ShipBattles, HarborWatch } from './ships.js';
import { TowerDefence } from './defence.js'; import { CastleClash, TugOfWar } from './clash.js'; import { TowerDuel } from './duel.js'; import { LastStand } from './stand.js'; import { ThreeRoads } from './roads.js'; import { HeroArena } from './arena.js'; import { HideAndSeek } from './hide.js'; import { HeroLanes } from './lanes.js'; import { PartyGames } from './party.js';
const KIND = { barracks: BarracksWar, ships: ShipBattles, watch: HarborWatch, defence: TowerDefence, lanes: HeroLanes, clash: CastleClash, tug: TugOfWar, duel: TowerDuel, stand: LastStand, roads: ThreeRoads, arena: HeroArena, hide: HideAndSeek, party: PartyGames };
export const worldOf = options => KIND[options?.game?.id] ?? World;
export const makeWorld = setup => new (worldOf(setup.options))(setup);
