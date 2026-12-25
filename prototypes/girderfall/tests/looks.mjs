// The names of the times of day the picture knows (js/render/view.js LOOKS), read from its source so the node tests
// can check job data without loading three.js.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const src = readFileSync(fileURLToPath(new URL('../js/render/view.js', import.meta.url)), 'utf8');
const body = src.slice(src.indexOf('export const LOOKS = {'), src.indexOf('const QUALITY = {'));
export const LOOK_NAMES = [...body.matchAll(/^\s{2}(\w+): \{/gm)].map(m => m[1]);
