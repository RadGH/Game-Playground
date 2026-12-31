// Writes assets/models/files.json: a short fingerprint of every model file. The game asks for each file by name + fingerprint, so a browser can
// never mix yesterday's file with today's (2026-12-31: an iPhone kept the old skeletons and the settler wagon was invisible).
//   node tools/files.mjs          (tests/files.test.mjs refuses a publish when it is out of date)
import { createHash } from 'node:crypto'; import { readdirSync, readFileSync, writeFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const DIR = new URL('../assets/models/', import.meta.url);
export const prints = () => Object.fromEntries(readdirSync(DIR).filter(f => f !== 'files.json').sort().map(f => [f, createHash('sha1').update(readFileSync(new URL(f, DIR))).digest('hex').slice(0, 10)]));
if (process.argv[1] === fileURLToPath(import.meta.url)) { writeFileSync(new URL('files.json', DIR), JSON.stringify(prints(), null, 1) + '\n'); console.log('files.json written'); }
