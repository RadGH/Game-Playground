// Writes assets/models/files.json: a short fingerprint of every model file, so a browser never mixes an old file with a new one.
// The page loads assets/slim/ (python tools/slim.py makes it from assets/models/), so the big files are left out.
//   node tools/files.mjs      (tests/files.test.mjs refuses a publish when it is out of date)
import { createHash } from 'node:crypto'; import { readdirSync, readFileSync, writeFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const DIR = new URL('../assets/', import.meta.url);
export const prints = () => Object.fromEntries(readdirSync(DIR, { recursive: true }).map(f => f.replaceAll('\\', '/')).filter(f => /\.(glb|bin|json|webp|png)$/.test(f) && f !== 'files.json' && f !== 'slim/from.json' && !(f.startsWith('models/') && !f.endsWith('.json'))).sort().map(f => [f, createHash('sha1').update(readFileSync(new URL(f, DIR))).digest('hex').slice(0, 10)]));
if (process.argv[1] === fileURLToPath(import.meta.url)) { writeFileSync(new URL('files.json', DIR), JSON.stringify(prints(), null, 1) + '\n'); console.log('files.json written'); }
