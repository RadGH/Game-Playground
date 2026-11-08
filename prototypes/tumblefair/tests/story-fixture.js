// Story Night tests: the story data as the server loads it (js/sim/story-data.js), plus every arc file on disk.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadStoryData } from '../js/sim/story-data.js';
const path = p => fileURLToPath(new URL('../' + p, import.meta.url));
const read = p => JSON.parse(readFileSync(path(p), 'utf8'));
/** The arc files that exist (arcs/*.json), by id. */
export const ARC_FILES = readdirSync(path('data/story/arcs')).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
/** The data as the server loads it (a missing arc is skipped there too, and named in `skipped`). */
export const STORY_DATA = loadStoryData(read);
export const INDEX = read('data/story/index.json');
