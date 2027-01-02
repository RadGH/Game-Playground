// The page part of every custom game
import { barracksPage } from './barracks.js'; import { clashPage, tugPage } from './clash.js'; import { duelPage } from './duel.js'; import { standPage } from './stand.js'; import { roadsPage } from './roads.js'; import { lanesPage } from './lanes.js'; import { defencePage } from './defence.js'; import { shipsPage, watchPage } from './ships.js';
export const PAGES = { barracks: barracksPage, ships: shipsPage, watch: watchPage, defence: defencePage, lanes: lanesPage, clash: clashPage, tug: tugPage, duel: duelPage, stand: standPage, roads: roadsPage };
