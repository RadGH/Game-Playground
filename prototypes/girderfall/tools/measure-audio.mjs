// Girderfall R7 — the recordings in audio/, in numbers (no ears needed): length, where the hit starts, loudness, how long
// the body lasts, the split between low (<250 Hz), mid (250-2500) and high, and the level every 0.25 s.
//   node prototypes/girderfall/tools/measure-audio.mjs      (needs the page server on 8401)
import { chromium } from 'playwright';
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'audio'), files = readdirSync(dir).filter(f => f.endsWith('.mp3'));
const b = await chromium.launch(), p = await b.newPage(); await p.goto('http://localhost:8401/prototypes/girderfall/data/tools.json');
for (const f of files) console.log(await p.evaluate(async f => {
  const raw = await (await fetch(`/prototypes/girderfall/audio/${f}`)).arrayBuffer(), buf = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(raw), sr = 44100;
  const band = async (type, freq) => { const o = new OfflineAudioContext(1, buf.length, sr), s = o.createBufferSource(); s.buffer = buf; let n = s; for (const [t, fr] of [].concat(type.map((t, i) => [t, freq[i]]))) for (let k = 0; k < 2; k++) { const q = o.createBiquadFilter(); q.type = t; q.frequency.value = fr; n.connect(q); n = q; } n.connect(o.destination); s.start(); return (await o.startRendering()).getChannelData(0); };
  const rms = (a, i = 0, n = a.length) => { let e = 0; for (let k = i; k < Math.min(a.length, i + n); k++) e += a[k] * a[k]; return Math.sqrt(e / n); }, db = x => Math.round(20 * Math.log10(x + 1e-6));
  const all = buf.getChannelData(0), w = sr * .02 | 0; let peak = 0; for (const x of all) peak = Math.max(peak, Math.abs(x)); let on = 0; while (on < all.length && rms(all, on, w) < peak * 0.12) on += w;
  const env = []; for (let i = 0; i < all.length; i += sr / 4) env.push(db(rms(all, i | 0, sr / 4)));
  return `${f.padEnd(15)} ${buf.duration.toFixed(1)} s  hit at ${(on / sr).toFixed(2)}  peak ${db(peak)}  loud ${db(rms(all))}  low ${db(rms(await band(['lowpass'], [250])))} mid ${db(rms(await band(['highpass', 'lowpass'], [250, 2500])))} high ${db(rms(await band(['highpass'], [2500])))}  | ${env.slice(0, 40).join(' ')}`;
}, f));
await b.close();
