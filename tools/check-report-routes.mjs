#!/usr/bin/env node
// Every report button on the playground must reach the inbox (owner 2026-12-12: "Saved on this device… I'm tired of
// fixing it. Make sure it works everywhere."). Finds each slug a page posts reports under — createReporter({ game }),
// '/api/report/<slug>', account.call('/report/<slug>') — and asks the live API's probe (GET /api/report/<slug>) whether
// it would take them. Exit 1 if any would be refused. Run after publishing (tools/publish-pages.sh does).
//   node tools/check-report-routes.mjs [--api https://games.radgh.com/api] [--quiet]
import fs from 'node:fs';
import path from 'node:path';
const args = process.argv.slice(2);
const api = (args[args.indexOf('--api') + 1] && args.includes('--api') ? args[args.indexOf('--api') + 1] : 'https://games.radgh.com/api').replace(/\/+$/, '');
const quiet = args.includes('--quiet');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const skip = new Set(['node_modules', 'tests', 'tools', 'test-results', 'shots', '.git', 'data', 'models', 'art', '_raw']);
const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) { if (!skip.has(e.name) && !e.name.startsWith('.')) walk(path.join(d, e.name)); } else if (/\.m?js$/.test(e.name)) files.push(path.join(d, e.name)); } })(root);
const slugs = new Map();   // slug -> first file
const add = (s, f) => { if (s && !slugs.has(s)) slugs.set(s, path.relative(root, f)); };
for (const f of files) {
  const t = fs.readFileSync(f, 'utf8');
  if (!/report/i.test(t)) continue;
  for (const m of t.matchAll(/createReporter\(\{[\s\S]{0,200}?\bgame:\s*['"]([a-z0-9-]+)['"]/g)) add(m[1], f);
  for (const m of t.matchAll(/['"`]\/api\/report\/([a-z0-9-]+)['"`]/g)) add(m[1], f);
  for (const m of t.matchAll(/\.call\(\s*['"`]\/report\/([a-z0-9-]+)['"`]/g)) add(m[1], f);
}
const bad = [];
for (const [slug, f] of [...slugs].sort()) {
  let ok = false, why = '';
  try { const r = await fetch(`${api}/report/${slug}`); const j = await r.json().catch(() => ({})); ok = r.ok && j.accepts === true; why = r.ok ? 'refused' : `HTTP ${r.status}`; }
  catch (e) { why = 'no answer: ' + e.message; }
  if (!ok) bad.push(`${slug} (${f}): ${why}`);
  else if (!quiet) console.log(`  ok  ${slug}`);
}
if (bad.length) { console.error(`✗ reports from these would not arrive (${api}):\n  ` + bad.join('\n  ') + `\n  The API takes any published page or site game/kit — publish the page, or add the slug to rads-game-server/api/src/reports.js REPORT_GAMES, then rads-game-server/tools/deploy.sh update api.`); process.exit(1); }
console.log(`✓ all ${slugs.size} report slugs reach ${api}`);
