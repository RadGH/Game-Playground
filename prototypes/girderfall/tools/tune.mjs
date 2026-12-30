// Girderfall R7 — tune-pars and tune-times for several jobs at once, one process per job, then written into
// data/levels.json together (the two tools alone play one job after another).
//   node prototypes/girderfall/tools/tune.mjs [--what pars|times|both] [--workers 8] id [id ...]
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), FILE = join(here, '..', 'data', 'levels.json'), args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args.splice(i, 2)[1]; };
const what = opt('--what', 'both'), workers = Number(opt('--workers', 8)), dir = mkdtempSync(join(tmpdir(), 'gf-tune-'));
const list = args.flatMap(id => (what === 'both' ? ['pars', 'times'] : [what]).map(w => [w, id])), KEYS = { pars: ['budget', 'par'], times: ['parTime', 'timeFloor', 'fewTools'] };
let next = 0, bad = 0;
await Promise.all(Array.from({ length: workers }, async () => { while (next < list.length) {
  const [w, id] = list[next++], p = spawn(process.execPath, [join(here, `tune-${w}.mjs`), id], { env: { ...process.env, GF_PART: join(dir, `${w}-${id}.json`) } });
  let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; }); if (await new Promise(r => p.on('close', r))) bad++; process.stdout.write(out);
} }));
const book = JSON.parse(readFileSync(FILE, 'utf8'));
for (const [w, id] of list) { const f = join(dir, `${w}-${id}.json`); if (!existsSync(f)) continue; const v = JSON.parse(readFileSync(f, 'utf8'))[id], j = book.jobs.find(x => x.id === id); if (v) for (const k of KEYS[w]) if (v[k] != null) j[k] = v[k]; }
writeFileSync(FILE, JSON.stringify(book, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]').replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2, $3]'));
process.exit(bad ? 1 : 0);
