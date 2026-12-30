// Girderfall R7 — every test of tests/jobs-suite.mjs, one process a job, a few at a time (they do not depend on each other),
// each with its own time limit, so a job that hangs is named instead of holding everything up. This is ONE suite: do not
// run it beside a browser, Blender or another suite.
//   node prototypes/girderfall/tests/run-jobs.mjs [--workers 8] [--limit 100] [job id ...]
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpus } from 'node:os';
const here = dirname(fileURLToPath(import.meta.url)), args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : Number(args.splice(i, 2)[1]); };
const workers = Math.max(1, Math.min(opt('--workers', 8), Math.floor(cpus().length / 2))), limit = opt('--limit', 100);
const book = JSON.parse(readFileSync(join(here, '..', 'data', 'levels.json'), 'utf8')), esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const list = [...book.jobs.filter(j => !args.length || args.includes(j.id)).map(j => ({ id: j.id, only: `^${esc(j.name)}: ` }))];
if (!args.length) list.push({ id: '(the rest)', only: '^(every job|money is|Good Neighbour: felling|sandbox site)' });
const t0 = Date.now(), bad = []; let next = 0, passed = 0; const times = [];
const one = async () => { while (next < list.length) {
  const j = list[next++], t = Date.now(), p = spawn(process.execPath, ['--test-reporter=tap', '--test-name-pattern', j.only, join(here, 'jobs-suite.mjs')], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', slow = false; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  const timer = setTimeout(() => { slow = true; if (process.platform === 'win32') spawnSync('taskkill', ['/T', '/F', '/PID', String(p.pid)]); else p.kill('SIGKILL'); }, limit * 1000);
  const code = await new Promise(r => p.on('close', r)); clearTimeout(timer);
  const n = (out.match(/^ok \d+ (?!.*# SKIP)/gm) || []).length; passed += n; times.push([Math.round((Date.now() - t) / 1000), j.id]);
  if (code || slow || !n) bad.push(`${j.id}: ${slow ? `not done after ${limit} s` : (out.match(/error: (?:\|-?\s*\n\s*)?.*/g) || ['no test ran']).map(s => s.replace(/\s+/g, ' ')).join(' | ')}`);
} };
await Promise.all(Array.from({ length: workers }, one));
console.log(bad.sort().join('\n') || 'all good'); times.sort((a, b) => b[0] - a[0]);
console.log(`${passed} tests passed, ${bad.length} jobs with a problem, ${Math.round((Date.now() - t0) / 1000)} s with ${workers} workers; slowest: ${times.slice(0, 5).map(([s, id]) => `${id} ${s} s`).join(', ')}`);
process.exit(bad.length ? 1 : 0);
