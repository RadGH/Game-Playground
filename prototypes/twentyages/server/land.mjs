// Makes a random land away from the rooms that are playing (it takes a second or two).
import { parentPort, workerData } from 'node:worker_threads'; import { makeLand } from '../js/sim/modes/games.js';
parentPort.postMessage(JSON.stringify(makeLand(workerData)));
