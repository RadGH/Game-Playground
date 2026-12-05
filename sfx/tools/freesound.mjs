#!/usr/bin/env node
// Find, fetch and measure CC0 recordings on freesound.org without an API key — the Node twin of
// freesound.py (2026-12-05: this PC is Windows with no Python). Same search, same output files.
//
//   node sfx/tools/freesound.mjs search "arrow impact wood" [--max 25] [--min 0.2] [--maxsecs 4] [--sort downloads|rating|score]
//        prints: id  user  secs  downloads  rating  title   (CC0 only)
//   node sfx/tools/freesound.mjs page <id>          title, author, licence, tags and description of one sound
//   node sfx/tools/freesound.mjs fetch <id> <out.ogg> [--start S] [--len S] [--fade S] [--gain dB] [--loop] [--skip S]
//        downloads the high-quality preview (128 kbps mp3, same licence) and makes a mono 44.1 kHz Ogg Vorbis
//        file: leading silence trimmed (unless --start), cut to --len, faded out (or, with --loop, the tail
//        cross-faded into the head). Writes <out.ogg>.json beside it with the credit, exactly as freesound.py.
//        --skip S drops S seconds after the trimmed start (freesound.py has no such option).
//   node sfx/tools/freesound.mjs measure <file> [...]
//        what we can check without ears: length, peak, loudness, how fast it starts, the level every 50 ms
//        and how the energy splits between low (<300 Hz), mid (300-3k) and high (>3k) — a thud is low-heavy,
//        a metal tick high-heavy, a horn call mid-heavy with a long steady body.
//
// ffmpeg: $FFMPEG, else D:\llm\tools\ffmpeg\bin\ffmpeg.exe, else `ffmpeg` on PATH.
import { existsSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const UA = { 'User-Agent': 'Mozilla/5.0 (playground sfx tool)' };
const CACHE = process.env.FS_CACHE || join(tmpdir(), 'sfx-fs-cache');
const FFMPEG = process.env.FFMPEG || (existsSync('D:/llm/tools/ffmpeg/bin/ffmpeg.exe') ? 'D:/llm/tools/ffmpeg/bin/ffmpeg.exe' : 'ffmpeg');

const unescape = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

async function get(url, binary = false) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return binary ? Buffer.from(await r.arrayBuffer()) : r.text();
}

export async function search(q, sort = 'downloads', page = 1) {
  const s = { downloads: 'Downloads (most first)', rating: 'Rating (highest first)', score: 'Automatic by relevance' }[sort];
  const p = new URLSearchParams({ q, s, page: String(page), f: 'license:"Creative Commons 0"' });
  const h = await get('https://freesound.org/search/?' + p);
  const out = [];
  for (const m of h.matchAll(/<div\s+class="bw-player"([\s\S]*?)tabindex/g)) {
    const a = Object.fromEntries([...m[1].matchAll(/data-([a-z-]+)="([^"]*)"/g)].map(x => [x[1], x[2]]));
    if (!a['sound-id']) continue;
    const pos = h.indexOf(`data-sound-id="${a['sound-id']}"`);
    const r = /Average rating of ([0-9.]+)/.exec(h.slice(pos, pos + 6000));
    out.push({ id: +a['sound-id'], user: a.username, title: unescape(a.title || ''), secs: +(a.duration || 0),
      downloads: +(a['num-downloads'] || 0), rating: r ? +r[1] : 0, mp3: (a.mp3 || '').replace('-lq.mp3', '-hq.mp3') });
  }
  return out;
}

export async function info(sid) {
  const h = await get(`https://freesound.org/s/${sid}/`);
  const lic = /href="(https?:\/\/creativecommons.org\/[^"]+)"/.exec(h);
  const title = /og:audio:title" content="([^"]*)"/.exec(h);
  const user = /og:audio:artist" content="([^"]*)"/.exec(h);
  const mp3 = /(https:\/\/cdn.freesound.org\/previews\/[^"]+-lq.mp3)/.exec(h);
  const desc = /id="soundDescriptionSection">([\s\S]*?)<\/div>/.exec(h);
  const tags = [...h.matchAll(/href="\/browse\/tags\/([^/"]+)\/?"/g)].map(m => decodeURIComponent(m[1]));
  const u = user ? user[1] : 'x';
  return { id: sid, title: title ? unescape(title[1]) : String(sid), user: user ? user[1] : '?', licenseUrl: lic ? lic[1] : '',
    mp3: mp3 ? mp3[1].replace('-lq.mp3', '-hq.mp3') : '', url: `https://freesound.org/people/${u}/sounds/${sid}/`,
    description: desc ? unescape(desc[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()) : '', tags: [...new Set(tags)] };
}

export function licenseName(url) {
  if (url.includes('publicdomain/zero')) return 'CC0 1.0';
  const m = /licenses\/([a-z-]+)\/([0-9.]+)/.exec(url);
  return m ? `CC ${m[1].toUpperCase()} ${m[2]}` : url;
}

function ff(args) {
  const r = spawnSync(FFMPEG, args, { encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${args.join(' ')}\n${r.stderr}`);
  return r.stderr;
}

// Python's json.dump(indent=1) escapes every non-ASCII character; do the same so the files look alike.
const pyJson = o => JSON.stringify(o, null, 1).replace(/[\u0080-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

export async function fetchSound(sid, out, { start = null, len = null, fade = 0.15, loop = false, gain = 0, skip = 0 } = {}) {
  mkdirSync(CACHE, { recursive: true });
  const meta = await info(sid);
  if (!/publicdomain\/zero/.test(meta.licenseUrl)) throw new Error(`${sid} is not CC0 (${meta.licenseUrl})`);
  const src = join(CACHE, `${sid}.mp3`);
  if (!existsSync(src)) writeFileSync(src, await get(meta.mp3, true));
  mkdirSync(dirname(resolve(out)), { recursive: true });
  const af = [];
  if (start == null) af.push('silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.01');
  if (skip) af.push(`atrim=start=${skip},asetpts=PTS-STARTPTS`);   // drop S seconds after the trimmed start (a lead-in whoosh)
  if (gain) af.push(`volume=${gain}dB`);
  const args = ['-v', 'error', '-y'];
  if (start != null) args.push('-ss', String(start));
  args.push('-i', src);
  if (len) args.push('-t', String(len + (loop ? fade : 0)));
  if (loop && len) {
    const tmp = join(CACHE, `t${process.pid}.wav`), head = join(CACHE, `h${process.pid}.wav`), body = join(CACHE, `b${process.pid}.wav`);
    ff([...args, '-ac', '1', '-ar', '44100', ...(af.length ? ['-af', af.join(',')] : []), tmp]);
    ff(['-v', 'error', '-y', '-i', tmp, '-t', String(fade), head]);
    ff(['-v', 'error', '-y', '-i', tmp, '-ss', String(fade), body]);
    ff(['-v', 'error', '-y', '-i', body, '-i', head, '-filter_complex', `acrossfade=d=${fade}:c1=qsin:c2=qsin`, '-c:a', 'libvorbis', '-q:a', '4', out]);
    for (const f of [tmp, head, body]) rmSync(f, { force: true });
  } else {
    if (len) af.push(`afade=t=out:st=${Math.max(0, len - fade)}:d=${fade}`);
    af.push('afade=t=in:d=0.004');
    ff([...args, '-ac', '1', '-ar', '44100', '-af', af.join(','), '-c:a', 'libvorbis', '-q:a', '4', out]);
  }
  const credit = { source: 'freesound', id: sid, title: meta.title, author: meta.user, url: meta.url,
    license: licenseName(meta.licenseUrl), licenseUrl: meta.licenseUrl };
  writeFileSync(out + '.json', pyJson(credit));
  return credit;
}

function stats(file, filter) {
  const e = ff(['-hide_banner', '-i', file, '-af', (filter ? filter + ',' : '') + 'astats=metadata=0,volumedetect', '-f', 'null', '-']);
  const rms = /RMS level dB:\s*(-?[\d.inf]+)/.exec(e.split('Overall')[1] || e);
  const peak = /max_volume:\s*(-?[\d.]+)/.exec(e);
  const dur = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(e);
  return { rms: rms ? parseFloat(rms[1]) : -99, peak: peak ? +peak[1] : -99, dur: dur ? +dur[1] * 3600 + +dur[2] * 60 + +dur[3] : 0 };
}

export function measure(file) {
  const all = stats(file);
  const low = stats(file, 'lowpass=f=300,lowpass=f=300').rms;
  const mid = stats(file, 'highpass=f=300,highpass=f=300,lowpass=f=3000,lowpass=f=3000').rms;
  const high = stats(file, 'highpass=f=3000,highpass=f=3000').rms;
  const e = ff(['-hide_banner', '-i', file, '-af', 'asetnsamples=n=2205:p=0,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level', '-f', 'null', '-']);
  const env = [...e.matchAll(/RMS_level=(-?[\d.inf]+)/g)].map(m => Math.max(-60, Math.round(parseFloat(m[1]) || -60)));
  const top = Math.max(...env);
  const onset = env.findIndex(v => v > top - 6) * 0.05;
  const body = env.filter(v => v > top - 12).length * 0.05;   // how long it stays within 12 dB of its loudest
  return { file, dur: +all.dur.toFixed(2), peak: all.peak, rms: all.rms, onset: +onset.toFixed(2), body: +body.toFixed(2),
    bands: { low, mid, high }, env };
}

function args(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--loop') o.loop = true;
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i];
    else o._.push(a);
  }
  return o;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const o = args(process.argv.slice(2));
  const [cmd, a, b] = o._;
  if (cmd === 'search') {
    const rs = (await search(a, o.sort || 'downloads')).filter(r => r.secs >= +(o.min || 0) && r.secs <= +(o.maxsecs || 1e9)).slice(0, +(o.max || 25));
    for (const r of rs) console.log(`${String(r.id).padStart(7)}  ${(r.user || '').slice(0, 18).padEnd(18)} ${r.secs.toFixed(1).padStart(6)}s ${String(r.downloads).padStart(7)}  ${r.rating.toFixed(1)}  ${r.title.slice(0, 70)}`);
  } else if (cmd === 'page') {
    const m = await info(+a);
    console.log(`${m.id} ${m.title} by ${m.user} (${licenseName(m.licenseUrl)})\ntags: ${m.tags.join(' ')}\n${m.description}`);
  } else if (cmd === 'fetch') {
    const c = await fetchSound(+a, b, { start: o.start != null ? +o.start : null, len: o.len ? +o.len : null,
      fade: o.fade != null ? +o.fade : 0.15, loop: !!o.loop, gain: o.gain ? +o.gain : 0, skip: o.skip ? +o.skip : 0 });
    console.log(`${b} <- ${c.title} by ${c.author} (${c.license})`);
  } else if (cmd === 'measure') {
    for (const f of o._.slice(1)) {
      const m = measure(f);
      console.log(`${f}\n  ${m.dur}s peak ${m.peak} dB rms ${m.rms} dB onset ${m.onset}s body ${m.body}s  low/mid/high ${m.bands.low}/${m.bands.mid}/${m.bands.high} dB\n  env(50ms): ${m.env.join(' ')}`);
    }
  } else {
    console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 17).join('\n'));
  }
}
