#!/usr/bin/env node
// The insights report (game-standards §5: read it to find the unfun parts): the room server writes one 'insight' line
// per counted event (server/admin.js createTally). Feed it the server's log:
//   ssh rgs "journalctl -u wyrmroad --since '14 days ago' -o cat" | node tools/insights-report.mjs
//   node tools/insights-report.mjs some.log
// Prints: page counts (screens opened), chapters — started, cleared, lost, left half way (who dropped out), the median
// clear time — the choices picked, side paths, online rooms, and the classes played.
import { readFileSync } from 'node:fs';

export function parseLines(text) {
  const out = [];
  for (const line of String(text).split('\n')) {
    const i = line.indexOf(' insight {'); if (i < 0) continue;
    try { out.push({ at: line.slice(0, 24), ...JSON.parse(line.slice(i + 9)) }); } catch { /* not a whole line */ }
  }
  return out;
}
const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const mmss = s => (s == null ? '-' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);

export function summarize(ev) {
  const count = (pred, key) => { const m = {}; for (const x of ev.filter(pred)) { const k = key(x); m[k] = (m[k] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const chapters = {};
  for (const x of ev.filter(x => ['start', 'clear', 'lost', 'leave'].includes(x.e) && x.chapter)) {
    const c = chapters[x.chapter] || (chapters[x.chapter] = { start: 0, clear: 0, lost: 0, leave: 0, times: [] });
    c[x.e]++; if (x.e === 'clear' && x.time > 0) c.times.push(x.time);
  }
  return {
    events: ev.length,
    screens: count(x => x.e === 'screen', x => x.name),
    chapters: Object.entries(chapters).map(([id, c]) => ({ id, ...c, median: median(c.times), times: undefined })).sort((a, b) => b.start - a.start),
    choices: count(x => x.e === 'choice', x => `${x.choice} → ${x.pick}`),
    classes: count(x => x.e === 'start', x => x.cls || '?'),
    online: count(x => x.e === 'online', x => x.what || '?'),
  };
}

if (process.argv[1]?.endsWith('insights-report.mjs')) {
  const file = process.argv[2];
  const text = file ? readFileSync(file, 'utf8') : readFileSync(0, 'utf8');
  const S = summarize(parseLines(text));
  console.log(`${S.events} events`);
  console.log('\nScreens opened:'); for (const [k, n] of S.screens) console.log(`  ${k.padEnd(14)} ${n}`);
  console.log('\nChapters (started / cleared / lost / left half way / median clear):');
  for (const c of S.chapters) console.log(`  ${c.id.padEnd(13)} ${String(c.start).padStart(4)} ${String(c.clear).padStart(4)} ${String(c.lost).padStart(4)} ${String(c.leave).padStart(4)}   ${mmss(c.median)}`);
  console.log('\nChoices picked:'); for (const [k, n] of S.choices) console.log(`  ${k.padEnd(28)} ${n}`);
  console.log('\nClasses played:'); for (const [k, n] of S.classes) console.log(`  ${k.padEnd(10)} ${n}`);
  console.log('\nOnline:'); for (const [k, n] of S.online) console.log(`  ${k.padEnd(10)} ${n}`);
}
