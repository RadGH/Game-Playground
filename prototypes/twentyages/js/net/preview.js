// Makes a random land off the page's thread, for the picture on the setup screen; the same land is used when the match starts.
import { makeMap } from '../sim/land.js'; import { paintLand } from '../ui/land-pic.js';
let mean = null;
self.onmessage = async ({ data: { land, key } }) => { try { mean ??= Object.assign({}, ...await Promise.all(['ground', 'ground-2'].map(f => fetch(new URL(`../../assets/ground/${f}.json`, import.meta.url)).then(r => r.ok ? r.json() : {}).then(j => j.mean ?? {})))); const map = makeMap(land), { S, a } = paintLand(map, mean); postMessage({ key, map, S, a: a.buffer, spots: map.spots.length }, [a.buffer]); } catch (e) { postMessage({ key, error: String(e.message ?? e) }); } };
