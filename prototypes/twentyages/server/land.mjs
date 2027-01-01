// Makes a random land away from the rooms that are playing (it takes a second or two).
import { parentPort, workerData } from 'node:worker_threads'; import { makeMap } from '../js/sim/land.js';
parentPort.postMessage(JSON.stringify(makeMap(workerData)));
