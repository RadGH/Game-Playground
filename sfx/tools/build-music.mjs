// Builds Sound Lab's music from sfx/data/music-sources.json:
//   download (cached) → cut → level to the target loudness → encode MP3 → measure → find the beat → write
//   sfx/assets/music/<id>.mp3, sfx/data/music.json (generated) and the "Music" group of shared/credits.json.
//
//   node sfx/tools/build-music.mjs [--only <id>] [--no-encode]      (--no-encode: re-measure the existing files only)
//
// Needs ffmpeg + ffprobe: FFMPEG=<folder with ffmpeg.exe>, else D:\llm\tools\ffmpeg\bin, else PATH.
// Downloads are kept in MUSIC_CACHE (default: <os temp>/sfx-music-cache). The Kenney jingles are not fetched: unzip
// "Music Jingles" from https://kenney.nl/assets/music-jingles into <cache>/kenney-jingles/ first.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SFX = join(HERE, '..'), ROOT = join(SFX, '..');
const SRC = JSON.parse(readFileSync(join(SFX, 'data/music-sources.json'), 'utf8'));
const OUT_DIR = join(SFX, 'assets/music'); mkdirSync(OUT_DIR, { recursive: true });
const CACHE = process.env.MUSIC_CACHE || join(tmpdir(), 'sfx-music-cache'); mkdirSync(CACHE, { recursive: true });
const binDir = process.env.FFMPEG || (existsSync('D:/llm/tools/ffmpeg/bin/ffmpeg.exe') ? 'D:/llm/tools/ffmpeg/bin' : '');
const FF = binDir ? join(binDir, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg') : 'ffmpeg';
const arg = n => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
const ONLY = arg('only'), ENCODE = !process.argv.includes('--no-encode');
const T = SRC.targets;

const ff = (args, opts = {}) => execFileSync(FF, ['-hide_banner', '-nostdin', ...args], { maxBuffer: 1 << 29, stdio: ['ignore', 'pipe', 'pipe'], ...opts });
function stderrOf(args) { return spawnSyncSafe(FF, ['-hide_banner', '-nostdin', ...args, '-f', 'null', '-']); }
function spawnSyncSafe(cmd, args) { const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26 }); if (r.status !== 0) throw new Error(`${cmd} failed: ${r.stderr.slice(-400)}`); return r.stderr; }

async function fetchTo(url, file) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (sound-lab build)' } });
  if (!r.ok) throw new Error(`download ${url}: ${r.status}`);
  writeFileSync(file, Buffer.from(await r.arrayBuffer()));
}
async function sourceFile(t) {
  if (t.local) { const f = join(CACHE, t.local); if (!existsSync(f)) throw new Error(`${t.id}: put ${t.local} in ${CACHE} (see the header)`); return f; }
  const f = join(CACHE, decodeURIComponent(basename(new URL(t.url).pathname)).replace(/\s+/g, '_'));
  if (!existsSync(f)) { console.log(`  downloading ${t.url}`); await fetchTo(t.url, f); }
  return f;
}

/** Integrated loudness (LUFS) and true peak (dBTP) of a file or a cut of it. */
function loudness(file, cut = {}) {
  const pre = []; if (cut.start) pre.push('-ss', String(cut.start)); if (cut.end) pre.push('-to', String(cut.end));
  const log = stderrOf([...pre, '-i', file, '-af', 'ebur128=peak=true', '-vn']);
  const sum = log.slice(log.lastIndexOf('Summary:'));
  const I = +(/I:\s+(-?[\d.]+) LUFS/.exec(sum)?.[1] ?? NaN), P = +(/Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(sum)?.[1] ?? NaN);
  return { lufs: I, peak: P };
}
function duration(file) {
  const probe = join(dirname(FF), process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');
  return +execFileSync(binDir ? probe : 'ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim();
}
/** Leading silence and where the sound really ends (below −48 dB for good), in seconds. */
function edges(file, dur) {
  const log = stderrOf(['-i', file, '-af', 'silencedetect=n=-48dB:d=0.3', '-vn']);
  const starts = [...log.matchAll(/silence_start: (-?[\d.]+)/g)].map(m => +m[1]), ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map(m => +m[1]);
  const head = starts.length && starts[0] <= 0.05 && ends.length ? ends[0] : 0;
  const lastStart = starts.length ? starts[starts.length - 1] : null;
  const tail = lastStart != null && lastStart > head && (ends.length < starts.length || Math.abs(ends[ends.length - 1] - dur) < 0.15) ? lastStart : dur;
  return { head: +head.toFixed(3), end: +tail.toFixed(3) };
}

// ---- the beat: onset envelope → tempo by autocorrelation (with a gentle prior round 110 bpm) → phase
const SR = 11025, HOP = 128;
function pcm(file, ss, t) {
  const a = []; if (ss != null) a.push('-ss', String(ss)); if (t != null) a.push('-t', String(t));
  const raw = ff([...a, '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-']);
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
}
function onsets(x) {
  const N = 512, n = Math.max(0, Math.floor((x.length - N) / HOP)), env = new Float32Array(n); let prev = 0;
  for (let k = 0; k < n; k++) { let e = 0; const s = k * HOP; for (let i = 1; i < N; i++) { const d = x[s + i] - x[s + i - 1]; e += d * d; } const l = Math.log(1e-9 + e); env[k] = Math.max(0, l - prev); prev = l; }
  const out = new Float32Array(n), W = 16;
  for (let k = 0; k < n; k++) { let m = 0, c = 0; for (let j = Math.max(0, k - W); j < Math.min(n, k + W); j++) { m += env[j]; c++; } out[k] = Math.max(0, env[k] - m / c); }
  return out;
}
function beat(file, dur, fixedBpm = null) {
  const fps = SR / HOP;
  let bpm = fixedBpm, conf = fixedBpm ? 99 : 0;
  if (!fixedBpm) {
    const env = onsets(pcm(file, Math.min(5, dur * 0.1), Math.min(60, dur))), scores = [];
    for (let b = 60; b <= 180; b += 0.5) {
      const lag = fps * 60 / b; let s = 0;
      for (const m of [1, 2, 4]) { const L = lag * m, i0 = Math.floor(L), fr = L - i0; let c = 0; for (let k = 0; k + i0 + 1 < env.length; k++) c += env[k] * (env[k + i0] * (1 - fr) + env[k + i0 + 1] * fr); s += c / (m === 1 ? 1 : 1.5); }
      scores.push([b, s * Math.exp(-0.5 * (Math.log2(b / 110) / 0.6) ** 2)]);
    }
    scores.sort((a, b) => b[1] - a[1]);
    bpm = scores[0][0]; conf = scores[0][1] / (scores.reduce((a, s) => a + s[1], 0) / scores.length);
  }
  const full = onsets(pcm(file)), lag = fps * 60 / bpm; let off = 0, best = -1;
  for (let p = 0; p < lag; p += 0.25) { let s = 0; for (let t = p; t < full.length - 1; t += lag) s += full[Math.round(t)]; if (s > best) { best = s; off = p; } }
  return { bpm, offset: +(off / fps).toFixed(3), conf: +conf.toFixed(2) };
}
const TRUST = 4;   // below this the beat estimate is a guess: the track switches without waiting for a beat

async function build(t) {
  const stinger = !!t.stinger, target = t.target ?? (stinger ? T.stinger : T.bed), out = join(OUT_DIR, `${t.id}.mp3`);
  if (ENCODE) {
    const src = await sourceFile(t), cut = t.cut || {};
    const srcDur = duration(src), start = cut.start || 0, end = Math.min(cut.end || srcDur, srcDur), len = end - start;
    const m = loudness(src, cut);
    const gain = +(target - m.lufs).toFixed(2), peakAfter = m.peak + gain;
    const af = [];
    if (cut.fadeIn) af.push(`afade=t=in:st=0:d=${cut.fadeIn}`);
    if (cut.fadeOut) af.push(`afade=t=out:st=${(len - cut.fadeOut).toFixed(3)}:d=${cut.fadeOut}`);
    af.push(`volume=${gain}dB`);
    if (peakAfter > T.truePeak) af.push(`alimiter=limit=${Math.pow(10, (T.truePeak - 0.5) / 20).toFixed(4)}:attack=5:release=60:level=false`);
    const pre = []; if (start) pre.push('-ss', String(start)); if (cut.end) pre.push('-to', String(end));
    ff(['-y', ...pre, '-i', src, '-vn', '-af', af.join(','), '-ac', '2', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', T.bitrate, '-map_metadata', '-1', '-id3v2_version', '0', out]);
    console.log(`  ${t.id}: source ${m.lufs.toFixed(1)} LUFS, peak ${m.peak.toFixed(1)} → gain ${gain} dB${peakAfter > T.truePeak ? ' + limiter' : ''}`);
  }
  if (!existsSync(out)) throw new Error(`${t.id}: ${out} missing (run without --no-encode)`);
  const dur = +duration(out).toFixed(3), after = loudness(out), e = edges(out, dur);
  const row = { file: `assets/music/${t.id}.mp3`, kind: stinger ? 'stinger' : 'bed', set: t.set, title: t.title, author: t.author, page: t.page, license: t.license,
    dur, head: e.head, end: e.end, lufs: +after.lufs.toFixed(1), peak: +after.peak.toFixed(1), bytes: statSync(out).size };
  if (!stinger) {
    const b = beat(out, dur, t.bpm || null);
    Object.assign(row, b.conf >= TRUST ? { bpm: b.bpm, offset: b.offset, beatsPerBar: t.beatsPerBar || 4, beatConf: b.conf } : { bpm: null, beatGuess: b.bpm, beatConf: b.conf });
  }
  return row;
}

const prev = existsSync(join(SFX, 'data/music.json')) ? JSON.parse(readFileSync(join(SFX, 'data/music.json'), 'utf8')) : { tracks: {} };
const tracks = { ...(prev.tracks || {}) };
for (const t of SRC.tracks) {
  if (ONLY && t.id !== ONLY) continue;
  console.log(t.id);
  tracks[t.id] = await build(t);
}
for (const id of Object.keys(tracks)) if (!SRC.tracks.some(t => t.id === id)) delete tracks[id];
const sets = {};
for (const [id, s] of Object.entries(SRC.sets)) {
  const mine = SRC.tracks.filter(t => t.set === id), moods = {}, stingers = {};
  for (const t of mine) { for (const m of t.moods || []) (moods[m] ||= []).push(t.id); if (t.stinger) stingers[t.stinger] = t.id; }
  sets[id] = { name: s.name, about: s.about, games: s.games, moods, stingers, ...(s.fallback ? { fallback: s.fallback } : {}) };
}
const out = { about: 'GENERATED by sfx/tools/build-music.mjs from data/music-sources.json — do not hand-edit. Every file is CC0 (public domain).', targets: T, sets, tracks };
writeFileSync(join(SFX, 'data/music.json'), JSON.stringify(out, null, 1) + '\n');

// shared/credits.json: one "Music" group, a row per track, games from its set
const credPath = join(ROOT, 'shared/credits.json'), cred = JSON.parse(readFileSync(credPath, 'utf8'));
const items = SRC.tracks.map(t => ({ title: t.title, author: t.author, license: 'CC0 1.0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', url: t.page, games: SRC.sets[t.set].games.length ? SRC.sets[t.set].games : ['sound-lab'] }));
const group = { id: 'music', title: 'Music', items };
const gi = cred.groups.findIndex(g => g.id === 'music');
if (gi >= 0) cred.groups[gi] = group; else cred.groups.splice(1, 0, group);
// (in the file's own layout — one line per item — so a diff shows only the rows that changed)
const val = x => (Array.isArray(x) ? '[' + x.map(e => JSON.stringify(e)).join(', ') + ']' : JSON.stringify(x));
const line = o => '{ ' + Object.entries(o).map(([k, x]) => JSON.stringify(k) + ': ' + val(x)).join(', ') + ' }';
writeFileSync(credPath, `{\n "about": ${JSON.stringify(cred.about)},\n "groups": [\n` + cred.groups.map(g => `  {\n   "id": ${JSON.stringify(g.id)},\n   "title": ${JSON.stringify(g.title)},\n   "items": [\n` + g.items.map(i => '    ' + line(i)).join(',\n') + '\n   ]\n  }').join(',\n') + '\n ]\n}\n');
const total = Object.values(tracks).reduce((a, t) => a + t.bytes, 0);
console.log(`music.json: ${Object.keys(tracks).length} files, ${(total / 1048576).toFixed(1)} MB`);
