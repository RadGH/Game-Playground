#!/usr/bin/env node
// Serve every game's fonts from this site instead of Google Fonts (2026-12-28, the Leaderboard Kit privacy audit: a
// fonts.googleapis.com link hands every visitor's internet address to Google). For each page or stylesheet that links
// Google Fonts it:
//   1. asks Google for the same stylesheet (as a desktop browser, so the answer lists woff2 files), keeps the Latin and
//      Latin-extended parts, downloads those font files into shared/fonts/<family>/ and writes shared/fonts/<family>.css
//      (one file per family, every weight and style any page asked for: a browser downloads only the ones it uses);
//   2. swaps the page's preconnect + stylesheet lines (or a CSS @import) for links to those files.
// Safe to run more than once. Licences: every Google Fonts family is under the SIL Open Font License or Apache 2.0
// (shared/fonts/README.md lists them).
//   node tools/self-host-fonts.mjs [--dry] [--skip prototypes/larkfield] [files…]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const OUT = path.join(ROOT, 'shared', 'fonts');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const KEEP = new Set(['latin', 'latin-ext']);
const args = process.argv.slice(2), dry = args.includes('--dry');
const skip = args.flatMap((a, i) => (args[i - 1] === '--skip' ? [a.replace(/\\/g, '/')] : []));
const named = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--skip');
const slug = fam => fam.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const GURL = /https:\/\/fonts\.googleapis\.com\/css2?\?[^"')\s]+/g;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'test-results', '.git', '_vm-home', 'vendor'].includes(e.name) || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) { try { if (fs.lstatSync(p).isSymbolicLink()) continue; } catch { continue; } walk(p, out); }
    else if (/\.(html|css)$/.test(e.name)) out.push(p);
  }
  return out;
}
const rel = p => path.relative(ROOT, p).replace(/\\/g, '/');
const files = (named.length ? named.map(f => path.resolve(f)) : walk(ROOT)).filter(f => {
  const r = rel(f); if (r.startsWith('shared/fonts/') || skip.some(s => r.startsWith(s))) return false;
  try { return /fonts\.googleapis\.com/.test(fs.readFileSync(f, 'utf8')); } catch { return false; }
});

/** Google's stylesheet for a css2 address -> [{ family, style, weight, stretch?, range, url, subset }] (Latin parts). */
async function faces(url) {
  const css = await (await fetch(url.replace(/&amp;/g, '&'), { headers: { 'user-agent': UA } })).text();
  const out = [];
  for (const [, subset, body] of css.matchAll(/\/\*\s*([a-z0-9-]+)\s*\*\/\s*@font-face\s*\{([^}]*)\}/g)) {
    if (!KEEP.has(subset)) continue;
    const get = k => (new RegExp(`${k}:\\s*([^;]+);`).exec(body) || [])[1]?.trim();
    out.push({ family: get('font-family').replace(/['"]/g, ''), style: get('font-style') || 'normal', weight: get('font-weight') || '400', stretch: get('font-stretch'), range: get('unicode-range'), url: /url\(([^)]+)\)/.exec(body)[1], subset });
  }
  return out;
}

const byFamily = new Map(), pageFamilies = new Map();
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8'), urls = [...new Set(text.match(GURL) || [])], fams = new Set();
  for (const u of urls) for (const face of await faces(u)) {
    fams.add(face.family);
    const list = byFamily.get(face.family) || []; const k = `${face.style}|${face.weight}|${face.subset}`;
    if (!list.some(x => `${x.style}|${x.weight}|${x.subset}` === k)) list.push(face);
    byFamily.set(face.family, list);
  }
  pageFamilies.set(f, [...fams]);
}

// 1. the font files and one stylesheet per family (merged with what is already there)
let downloaded = 0;
for (const [family, list] of byFamily) {
  const s = slug(family), dir = path.join(OUT, s), cssFile = path.join(OUT, `${s}.css`);
  if (!dry) fs.mkdirSync(dir, { recursive: true });
  const rules = new Map();
  if (fs.existsSync(cssFile)) for (const m of fs.readFileSync(cssFile, 'utf8').matchAll(/@font-face \{[^}]*\}/g)) { const k = /font-style: ([^;]+);[^}]*font-weight: ([^;]+);[^}]*url\(([^)]+)\)/.exec(m[0]); if (k) rules.set(`${k[1]}|${k[2]}|${k[3]}`, m[0]); }
  for (const x of list.sort((a, b) => `${a.style}${a.weight}${a.subset}`.localeCompare(`${b.style}${b.weight}${b.subset}`))) {
    const file = `${s}-${x.weight.replace(/\s+/g, '_')}${x.style === 'italic' ? 'i' : ''}${x.stretch ? `-${x.stretch.replace(/[^0-9a-z]+/g, '_')}` : ''}-${x.subset}.woff2`;
    const target = path.join(dir, file);
    if (!dry && !fs.existsSync(target)) { const buf = Buffer.from(await (await fetch(x.url, { headers: { 'user-agent': UA } })).arrayBuffer()); if (buf.subarray(0, 4).toString() !== 'wOF2') throw new Error(`not a woff2: ${x.url}`); fs.writeFileSync(target, buf); downloaded++; }
    rules.set(`${x.style}|${x.weight}|${s}/${file}`, `@font-face { font-family: '${family}'; font-style: ${x.style}; font-weight: ${x.weight};${x.stretch ? ` font-stretch: ${x.stretch};` : ''} font-display: swap; src: url(${s}/${file}) format('woff2'); unicode-range: ${x.range}; }`);
  }
  const css = `/* ${family}, served from this site instead of Google Fonts (tools/self-host-fonts.mjs; licence: shared/fonts/README.md). */\n${[...rules.values()].join('\n')}\n`;
  if (!dry) fs.writeFileSync(cssFile, css);
}

// 2. the pages
let changed = 0;
for (const [f, fams] of pageFamilies) {
  let t = fs.readFileSync(f, 'utf8'); const before = t;
  const up = path.relative(path.dirname(f), OUT).replace(/\\/g, '/');
  const links = fams.map(fam => `<link rel="stylesheet" href="${up}/${slug(fam)}.css">`).join('\n');
  t = t.replace(/[ \t]*<link[^>]+rel="preconnect"[^>]+fonts\.(googleapis|gstatic)\.com[^>]*>[ \t]*\r?\n?/g, '');
  let first = true;
  t = t.replace(/([ \t]*)<link[^>]+href="https:\/\/fonts\.googleapis\.com\/css2?\?[^"]+"[^>]*>/g, (m, ind) => { const r = first ? `${ind}${links.split('\n').join(`\n${ind}`)}<!-- served from this site, not Google Fonts (privacy, 2026-12-28) -->` : ''; first = false; return r; });
  t = t.replace(/@import url\(['"]?https:\/\/fonts\.googleapis\.com\/css2?\?[^'")]+['"]?\);?/g, () => fams.map(fam => `@import url('${up}/${slug(fam)}.css');`).join('\n'));
  if (t !== before) { changed++; if (!dry) fs.writeFileSync(f, t); }
  console.log(`${t !== before ? 'changed' : 'left   '} ${rel(f)}: ${fams.join(', ')}`);
}
console.log(`${changed} files changed, ${byFamily.size} families, ${downloaded} font files downloaded${dry ? ' (dry run)' : ''}`);
