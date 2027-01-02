// Which rules a match is played by: the normal game, or one of the custom games. Used when a match starts and when a saved one is opened.
import { World } from '../world.js'; import { BarracksWar } from './barracks.js';
const KIND = { barracks: BarracksWar };
export const worldOf = options => KIND[options?.game?.id] ?? World;
export const makeWorld = setup => new (worldOf(setup.options))(setup);
