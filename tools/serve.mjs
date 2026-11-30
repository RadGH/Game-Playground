#!/usr/bin/env node
// Playground dev server — the Node twin of tools/serve.py (same behaviour), so the page servers run on the Windows PC
// (no Python there; owner 2026-11-30: everything native on Windows). tools/serve-both.sh uses this when python3 is
// missing. Read serve.py's header for WHY each part exists (keep-alive, gzip, ETag revalidation — Farhold's 190
// modules over wifi). Usage: node tools/serve.mjs [port] [--https]
//   static files from the repo this file lives in (so the stable worktree serves itself), HTTP/1.1 keep-alive,
//   gzip for text >= 1 KB (cached against mtime + size), ETag/304, Cache-Control: no-cache,
//   COOP/COEP for /voice-lab/ and /vendor/kokoro/ (localhost or https only),
//   POST/GET /api/library/sync, POST /api/inbox/<name>, GET /api/inbox, /api/kokoro/* -> 127.0.0.1:$KOKORO_PORT (8402).
import http from 'node:http';
import https from 'node:https';
import { createReadStream, readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SYNC = join(ROOT, 'library', 'synced'), INBOX = join(SYNC, 'inbox');
mkdirSync(INBOX, { recursive: true });
const args = process.argv.slice(2);
const HTTPS = args.includes('--https');
const PORT = Number(args.find(a => !a.startsWith('--')) || 8400);

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.mp4': 'video/mp4',
  '.webm': 'video/webm', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.xml': 'application/xml',
  '.onnx': 'application/octet-stream', '.ktx2': 'image/ktx2', '.hdr': 'application/octet-stream', '.csv': 'text/csv; charset=utf-8',
};
const GZIP = /^(text\/|application\/(javascript|json)|image\/svg\+xml)/;
const cache = new Map();   // path -> { mtimeMs, size, blob, etag }

const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
function json(res, code, obj) {
  const body = Buffer.from(JSON.stringify(obj));
  res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': body.length, 'Access-Control-Allow-Origin': '*' });
  res.end(body);
}
const readBody = req => new Promise((ok, bad) => { const c = []; req.on('data', d => c.push(d)).on('end', () => ok(Buffer.concat(c))).on('error', bad); });

async function proxyKokoro(req, res) {
  const body = req.method === 'POST' ? await readBody(req) : null;
  const up = http.request({ host: '127.0.0.1', port: Number(process.env.KOKORO_PORT || 8402), path: req.url, method: req.method, timeout: 180000,
    headers: { 'Content-Type': req.headers['content-type'] || 'application/json', ...(body ? { 'Content-Length': body.length } : {}) } }, r => {
    const h = { 'Cache-Control': 'no-store' };
    for (const k of ['content-type', 'x-synth-ms', 'x-cache', 'x-phonemes']) if (r.headers[k] != null) h[k] = r.headers[k];
    res.writeHead(r.statusCode, h); r.pipe(res);
  });
  up.on('error', e => json(res, 502, { error: `Kokoro voice service is not running: ${e.message}` }));
  up.end(body || undefined);
}

async function api(req, res, path) {
  if (path.startsWith('/api/kokoro/')) return proxyKokoro(req, res);
  if (req.method === 'GET' || req.method === 'HEAD') {
    if (path.startsWith('/api/library/sync')) { const p = join(SYNC, 'library.json'); return json(res, 200, existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {}); }
    if (path.startsWith('/api/inbox')) return json(res, 200, { files: readdirSync(INBOX).sort() });
    return json(res, 200, {});
  }
  if (req.method !== 'POST') return json(res, 404, { error: 'unknown endpoint' });
  let data; try { data = JSON.parse((await readBody(req)).toString() || '{}'); } catch (e) { return json(res, 400, { error: `bad json: ${e.message}` }); }
  const at = stamp();
  if (path.startsWith('/api/library/sync')) {
    writeFileSync(join(SYNC, 'library.json'), JSON.stringify(data, null, 1));
    writeFileSync(join(INBOX, `library-${at}.json`), JSON.stringify(data, null, 1));
    return json(res, 200, { ok: true, saved: 'library/synced/library.json', entries: Array.isArray(data?.entries) ? data.entries.length : null, at });
  }
  if (path.startsWith('/api/inbox/')) {
    const name = (path.split('/api/inbox/')[1] || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'data';
    const fn = `${name}-${at}.json`; writeFileSync(join(INBOX, fn), JSON.stringify(data, null, 1));
    return json(res, 200, { ok: true, saved: 'library/synced/inbox/' + fn });
  }
  return json(res, 404, { error: 'unknown endpoint' });
}

function listing(res, dir, urlPath) {
  const rows = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
    .map(e => { const n = e.name + (e.isDirectory() ? '/' : ''); return `<li><a href="${encodeURI(n)}">${n.replace(/</g, '&lt;')}</a></li>`; });
  const body = Buffer.from(`<!doctype html><meta charset="utf-8"><title>${urlPath}</title><h1>Directory listing for ${urlPath}</h1><hr><ul>${rows.join('')}</ul><hr>`);
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': body.length, 'Cache-Control': 'no-cache' });
  res.end(body);
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  let path; try { path = decodeURIComponent(url.pathname); } catch { path = url.pathname; }
  const host = (req.headers.host || '').split(':')[0];
  if ((path.startsWith('/voice-lab/') || path.startsWith('/vendor/kokoro/')) && (HTTPS || host === 'localhost' || host === '127.0.0.1')) {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin'); res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Content-Length': 0 });
    return res.end();
  }
  if (path.startsWith('/api/')) return api(req, res, path);
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(501, { 'Content-Length': 0 }); return res.end(); }

  const parts = path.split('/').filter(w => w && w !== '.' && w !== '..');
  let file = normalize(join(ROOT, ...parts));
  if (!file.startsWith(ROOT)) { res.writeHead(403, { 'Content-Length': 0 }); return res.end(); }
  let st; try { st = statSync(file); } catch { const b = Buffer.from('404 Not Found'); res.writeHead(404, { 'Content-Type': 'text/plain', 'Content-Length': b.length }); return res.end(b); }
  if (st.isDirectory()) {
    if (!url.pathname.endsWith('/')) { res.writeHead(301, { Location: url.pathname + '/' + url.search, 'Content-Length': 0 }); return res.end(); }
    const idx = ['index.html', 'index.htm'].map(n => join(file, n)).find(existsSync);
    if (!idx) return listing(res, file, url.pathname);
    file = idx; st = statSync(file);
  }
  const type = TYPES[extname(file).toLowerCase()] || 'application/octet-stream';
  const lastMod = st.mtime.toUTCString();

  if (GZIP.test(type) && st.size >= 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && !req.headers.range) {
    let hit = cache.get(file);
    if (!hit || hit.mtimeMs !== st.mtimeMs || hit.size !== st.size) {
      const raw = readFileSync(file);
      hit = { mtimeMs: st.mtimeMs, size: st.size, blob: gzipSync(raw, { level: 6 }), etag: `"${createHash('sha1').update(raw).digest('hex').slice(0, 20)}"` };
      if (cache.size > 400) cache.clear();
      cache.set(file, hit);
    }
    if (req.headers['if-none-match'] === hit.etag) { res.writeHead(304, { ETag: hit.etag, 'Cache-Control': 'no-cache', 'Content-Length': 0 }); return res.end(); }
    res.writeHead(200, { 'Content-Type': type, 'Content-Encoding': 'gzip', 'Content-Length': hit.blob.length, ETag: hit.etag, Vary: 'Accept-Encoding', 'Cache-Control': 'no-cache', 'Last-Modified': lastMod });
    return res.end(req.method === 'HEAD' ? undefined : hit.blob);
  }
  // everything else: plain bytes, Last-Modified revalidation, single byte ranges (audio/video seeking)
  if (req.headers['if-modified-since'] && new Date(req.headers['if-modified-since']) >= new Date(lastMod)) { res.writeHead(304, { 'Content-Length': 0 }); return res.end(); }
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range) {
    const start = range[1] ? Number(range[1]) : Math.max(0, st.size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1;
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes', 'Last-Modified': lastMod });
    return req.method === 'HEAD' ? res.end() : createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', 'Last-Modified': lastMod });
  return req.method === 'HEAD' ? res.end() : createReadStream(file).pipe(res);
}

const onReq = (req, res) => handle(req, res).catch(e => { try { json(res, 500, { error: e.message }); } catch { /* already sent */ } });
let server;
if (HTTPS) {
  const crt = join(ROOT, 'tools', 'certs', 'dev.crt'), key = join(ROOT, 'tools', 'certs', 'dev.key');
  if (!existsSync(crt) || !existsSync(key)) { console.error('no dev certificate: run tools/make-dev-cert.sh first'); process.exit(1); }
  server = https.createServer({ cert: readFileSync(crt), key: readFileSync(key) }, onReq);
} else server = http.createServer(onReq);
server.keepAliveTimeout = 65000;
server.on('connection', s => s.setNoDelay(true));   // serve.py: Nagle held each body back 40 ms
server.listen(PORT, '0.0.0.0', () => console.log(`serving ${ROOT.split(sep).join('/')} on port ${PORT}  (${HTTPS ? 'https' : 'http'}, HTTP/1.1 keep-alive, gzip)`));
