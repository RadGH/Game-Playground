// Films the shots of a trailer: serves the stage, draws every frame in a headless browser and pipes the raw pictures to ffmpeg.
//   node tools/trailer/film.mjs girderfall [shot…] [--sheet] [--size 3840x2160] [--subs 8] [--out dir]
//   --sheet   a quick contact sheet of each shot (small, no blur) instead of the film: for choosing cameras
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, extname, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../..'), WORK = resolve(ROOT, '../trailers');
export const FF = process.env.FFMPEG || 'D:/tools/ffmpeg/ffmpeg-master-latest-win64-gpl/bin/ffmpeg.exe';
const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a.splice(i, 2)[1]; }, flag = n => { const i = a.indexOf('--' + n); if (i < 0) return false; a.splice(i, 1); return true; };
const sheet = flag('sheet'), cut = opt('cut', 'wide'), [W, H] = opt('size', sheet ? (cut === 'tall' ? '270x480' : '640x360') : cut === 'tall' ? '1080x1920' : '3840x2160').split('x').map(Number), subs = +opt('subs', sheet ? 1 : 8), fps = +opt('fps', sheet ? 60 : 60), every = +opt('every', 0), file = opt('file', 'shots.mjs'), out0 = opt('out', ''), game = a.shift();
const outDir = out0 || join(WORK, game, sheet ? 'sheets' : `shots-${cut}`); mkdirSync(outDir, { recursive: true });
const { SHOTS } = await import(pathToFileURL(join(HERE, game, file)).href);
const want = SHOTS.filter(s => !a.length || a.includes(s.id)).map(s => (cut === 'tall' && s.tall ? { ...s, ...s.tall } : s));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };
let sink = null, whole = null, got = 0;
const server = createServer(async (q, r) => {
  if (q.method === 'POST') {   // a piece of a frame: put it in its place; the last piece sends the whole frame to ffmpeg
    const u = new URL(q.url, 'http://x').searchParams, len = +u.get('len'); let at = +u.get('at'); if (!whole || whole.length !== len) { whole = Buffer.allocUnsafe(len); got = 0; }
    for await (const c of q) { c.copy(whole, at); at += c.length; got += c.length; }
    if (got === len) { const b = whole; whole = null; got = 0; if (sink && !sink.stdin.write(b)) await new Promise(ok => sink.stdin.once('drain', ok)); }
    r.end(); return;
  }
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = p.startsWith('/takes/') ? join(WORK, game, p) : join(ROOT, p);
  if (!resolve(f).startsWith(p.startsWith('/takes/') ? WORK : ROOT)) { r.writeHead(403).end(); return; }
  try { const b = await readFile(f); r.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }).end(b); } catch { r.writeHead(404).end(); }
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--force-color-profile=srgb'] }), page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.log('PAGE', String(e).slice(0, 300))); page.on('console', m => { if (m.type() === 'error') console.log('ERR', m.text().slice(0, 300)); });
await page.goto(`${base}/tools/trailer/stage.html`); await page.waitForFunction(() => window.ready, null, { timeout: 60000 });
// (Playwright copies every upload for its own network log, which makes a 4K frame 14 times slower to hand over: log off)
try { await page._connection.toImpl(page).delegate._mainFrameSession._client.send('Network.disable'); } catch { console.log('(network log still on: slower)'); }
for (const S of want) {
  const t0 = Date.now(), { frames } = await page.evaluate(([S, o]) => window.setup(S, o), [S, { fps, draft: sheet }]);
  if (sheet) {
    const step = every || Math.max(1, Math.round(frames / 11)), pics = await page.evaluate(([n, step, o]) => { const out = []; for (let i = 0; i < n; i++) { if (i % step === 0 || i === n - 1) { window.frame(i, o); out.push([i, window.jpg()]); } else if (i % 3 === 0) window.frame(i, o); } return out; }, [frames, step, { fps, subs: 1 }]);
    const p2 = await browser.newPage({ viewport: { width: Math.ceil(Math.min(4, pics.length) * W * 0.75), height: Math.ceil(Math.ceil(pics.length / 4) * H * 0.75) } });
    await p2.setContent(`<body style="margin:0;background:#000;display:flex;flex-wrap:wrap;font:700 15px sans-serif;color:#ff0">${pics.map(([i, d]) => `<div style="position:relative;width:${W * 0.75}px;height:${H * 0.75}px"><img src="${d}" style="width:100%"><b style="position:absolute;left:4px;top:2px;text-shadow:0 0 3px #000,0 0 3px #000">${S.id} ${(i / fps).toFixed(2)}</b></div>`).join('')}`);
    writeFileSync(join(outDir, `${S.id}.jpg`), await p2.screenshot({ type: 'jpeg', quality: 80 })); await p2.close();
  } else {
    sink = spawn(FF, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-s', `${W}x${H}`, '-r', String(fps), '-i', '-', '-c:v', 'hevc_nvenc', '-preset', 'p4', '-rc', 'constqp', '-qp', '12', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', join(outDir, `${S.id}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise(ok => sink.on('close', ok));
    for (let i = 0; i < frames; i += 30) await page.evaluate(async ([a, b, o]) => { for (let i = a; i < b; i++) { window.frame(i, o); await window.send('/frame'); } }, [i, Math.min(frames, i + 30), { fps, subs }]);
    sink.stdin.end(); await done; sink = null;
  }
  console.log(`${S.id}: ${frames} frames, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
await browser.close(); server.close();
