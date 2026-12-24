// Chimneylight — the carols, written out by hand as note lists (all traditional tunes long out of copyright:
// "Jingle Bells" 1857, "Deck the Halls", "We Wish You a Merry Christmas", "Joy to the World", "God Rest Ye Merry,
// Gentlemen", "Silent Night"), and the little arranger that adds a bass and broken chords under any of them. Pure:
// the node test checks every bar adds up.
//
// A tune: { bpm, meter (beats in a bar), key: 'C' | 'Em', pickup (beats before bar one), notes: 'E4:1 G4:.5 R:1 …' }
// (name + octave : length in beats; R is a rest; | is only for the eye)
export const TUNES = {
  jingle: { bpm: 152, meter: 4, key: 'C', pickup: 0, voice: 'lead', notes: `
    E4:1 E4:1 E4:2 | E4:1 E4:1 E4:2 | E4:1 G4:1 C4:1.5 D4:.5 | E4:4 | F4:1 F4:1 F4:1.5 F4:.5 | F4:1 E4:1 E4:1 E4:.5 E4:.5 | E4:1 D4:1 D4:1 E4:1 | D4:2 G4:2 |
    E4:1 E4:1 E4:2 | E4:1 E4:1 E4:2 | E4:1 G4:1 C4:1.5 D4:.5 | E4:4 | F4:1 F4:1 F4:1.5 F4:.5 | F4:1 E4:1 E4:1 E4:.5 E4:.5 | G4:1 G4:1 F4:1 D4:1 | C4:4 |
    G3:1 E4:1 D4:1 C4:1 | G3:3 G3:.5 G3:.5 | G3:1 E4:1 D4:1 C4:1 | A3:4 | A3:1 F4:1 E4:1 D4:1 | B3:4 | G4:1 G4:1 F4:1 D4:1 | E4:4 |
    G3:1 E4:1 D4:1 C4:1 | G3:4 | G3:1 E4:1 D4:1 C4:1 | A3:3 A3:1 | A3:1 F4:1 E4:1 D4:1 | G4:1 G4:1 G4:1 G4:1 | A4:1 G4:1 F4:1 D4:1 | C4:2 G4:2` },
  jingle2: { like: 'jingle', bpm: 168, up: 2 },
  deck: { bpm: 138, meter: 4, key: 'C', pickup: 0, voice: 'lead', notes: `
    G4:1.5 F4:.5 E4:1 D4:1 | C4:1 D4:1 E4:1 C4:1 | D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 | C4:1 B3:1 C4:2 |
    G4:1.5 F4:.5 E4:1 D4:1 | C4:1 D4:1 E4:1 C4:1 | D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 | C4:1 B3:1 C4:2 |
    D4:1.5 E4:.5 F4:1 D4:1 | E4:1.5 F4:.5 G4:1 D4:1 | E4:.5 F#4:.5 G4:1 A4:.5 B4:.5 C5:1 | B4:1 A4:1 G4:2 |
    G4:1.5 F4:.5 E4:1 D4:1 | C4:1 D4:1 E4:1 C4:1 | A4:.5 A4:.5 A4:.5 A4:.5 G4:1.5 F4:.5 | E4:1 D4:1 C4:2` },
  wish: { bpm: 150, meter: 3, key: 'C', pickup: 1, voice: 'lead', notes: `
    G4:1 | C5:1 C5:.5 D5:.5 C5:.5 B4:.5 | A4:1 A4:1 A4:1 | D5:1 D5:.5 E5:.5 D5:.5 C5:.5 | B4:1 G4:1 G4:1 | E5:1 E5:.5 F5:.5 E5:.5 D5:.5 | C5:1 A4:1 G4:.5 G4:.5 | A4:1 D5:1 B4:1 | C5:2
    G4:1 | C5:1 C5:1 C5:1 | B4:2 B4:1 | C5:1 B4:1 A4:1 | G4:2 D5:1 | E5:1 D5:1 C5:1 | G5:1 G4:1 G4:.5 G4:.5 | A4:1 D5:1 B4:1 | C5:2` },
  joy: { bpm: 112, meter: 4, key: 'C', pickup: 0, voice: 'lead', notes: `
    C5:1 B4:.75 A4:.25 G4:1.5 F4:.5 | E4:1 D4:1 C4:1.5 G4:.5 | A4:1.5 A4:.5 B4:1.5 B4:.5 | C5:3.5 C5:.5 |
    C5:.5 B4:.5 A4:.5 G4:.5 G4:.75 F4:.25 E4:.5 C5:.5 | C5:.5 B4:.5 A4:.5 G4:.5 G4:.75 F4:.25 E4:.5 E4:.5 |
    E4:.5 E4:.5 E4:.5 E4:.25 F4:.25 G4:1.5 F4:.25 E4:.25 | D4:.5 D4:.5 D4:.5 D4:.25 E4:.25 F4:1.5 E4:.25 D4:.25 |
    C4:.5 C5:1 A4:.5 G4:.75 F4:.25 E4:.5 F4:.5 | E4:1 D4:1 C4:2` },
  rest: { bpm: 144, meter: 4, key: 'Em', pickup: 1, voice: 'lead', notes: `
    E4:1 | E4:1 B4:1 B4:1 A4:1 | G4:1 F#4:1 E4:1 D4:1 | E4:1 F#4:1 G4:1 A4:1 | B4:3
    E4:1 | E4:1 B4:1 B4:1 A4:1 | G4:1 F#4:1 E4:1 D4:1 | E4:1 F#4:1 G4:1 A4:1 | B4:3
    B4:1 | C5:1 A4:1 B4:1 C5:1 | D5:1 E5:1 B4:1 A4:1 | G4:1 E4:1 F#4:1 G4:1 | A4:2 G4:1 A4:1 |
    B4:2 C5:1 B4:1 | B4:1 A4:1 G4:1 F#4:1 | E4:2 G4:.5 F#4:.5 E4:1 | A4:2 G4:1 A4:1 | B4:1 C5:1 D5:1 E5:1 | B4:1 A4:1 G4:1 F#4:1 | E4:3` },
  silent: { bpm: 84, meter: 3, key: 'C', pickup: 0, voice: 'bell', notes: `
    G4:1.5 A4:.5 G4:1 | E4:3 | G4:1.5 A4:.5 G4:1 | E4:3 | D5:2 D5:1 | B4:3 | C5:2 C5:1 | G4:3 |
    A4:2 A4:1 | C5:1.5 B4:.5 A4:1 | G4:1.5 A4:.5 G4:1 | E4:3 | A4:2 A4:1 | C5:1.5 B4:.5 A4:1 | G4:1.5 A4:.5 G4:1 | E4:3 |
    D5:2 D5:1 | F5:1.5 D5:.5 B4:1 | C5:3 | E5:3 | C5:1 G4:1 E4:1 | G4:1.5 F4:.5 D4:1 | C4:3 | R:3` },
};

const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midiOf(name) {
  const m = /^([A-G])(#|b)?(\d)$/.exec(name); if (!m) return null;
  return 12 * (Number(m[3]) + 1) + NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
export const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);

/** 'E4:1 R:2 …' → [{ at, len, midi | null }] with at and len in beats. */
export function parseNotes(text) {
  const out = []; let at = 0;
  for (const tok of text.split(/[\s|]+/).filter(Boolean)) {
    const [name, len] = tok.split(':'), beats = Number(len);
    out.push({ at, len: beats, midi: name === 'R' ? null : midiOf(name) }); at += beats;
  }
  return out;
}

const CHORDS = {
  C: [['C', [0, 4, 7]], ['G', [7, 11, 2]], ['F', [5, 9, 0]], ['Am', [9, 0, 4]]],
  Em: [['Em', [4, 7, 11]], ['B', [11, 3, 6]], ['Am', [9, 0, 4]], ['G', [7, 11, 2]], ['D', [2, 6, 9]]],
};
/** One chord per bar: the one that holds the most of the bar's melody (the downbeat counts double). */
export function harmonise(notes, { meter, key, pickup = 0 }) {
  const total = notes.reduce((a, n) => Math.max(a, n.at + n.len), 0), bars = Math.ceil((total - pickup) / meter - 1e-6), list = CHORDS[key] || CHORDS.C, out = [];
  for (let b = 0; b < bars; b++) {
    const from = pickup + b * meter, to = from + meter; let best = list[0], bestScore = -1;
    for (const ch of list) {
      let score = 0;
      for (const n of notes) { if (n.midi == null || n.at >= to || n.at + n.len <= from) continue; const part = Math.min(to, n.at + n.len) - Math.max(from, n.at); if (ch[1].includes(n.midi % 12)) score += part * (Math.abs(n.at - from) < 1e-6 ? 2 : 1); }
      if (score > bestScore + 1e-6) { best = ch; bestScore = score; }
    }
    out.push({ name: best[0], tones: best[1] });
  }
  if (out.length) out[out.length - 1] = { name: list[0][0], tones: list[0][1] };
  return out;
}

/** A tune by id → everything the player needs: { bpm, beats (loop length), lead: [...], bass: [...], chords: [...], voice }. */
export function arrange(id) {
  let src = TUNES[id]; if (!src) return null;
  let up = 0, bpm = src.bpm;
  if (src.like) { up = src.up || 0; src = TUNES[src.like]; }
  const lead = parseNotes(src.notes).map(n => ({ ...n, midi: n.midi == null ? null : n.midi + 12 + up }));
  const chords = harmonise(parseNotes(src.notes), src), pickup = src.pickup || 0, beats = lead.reduce((a, n) => a + n.len, 0);      // (a tune with a pickup ends one pickup short: the loop's first note fills its last bar)
  const bass = [], arp = [];
  chords.forEach((ch, b) => {
    const at = pickup + b * src.meter, root = 36 + ch.tones[0] + up;
    if (src.voice === 'bell') { bass.push({ at, len: src.meter, midi: root + 12 }); ch.tones.forEach((t, k) => arp.push({ at: at + k, len: 1, midi: 60 + t + up })); return; }
    bass.push({ at, len: 1, midi: root }); bass.push({ at: at + (src.meter === 3 ? 1 : 2), len: 1, midi: root + (src.meter === 3 ? 12 : 7) }); if (src.meter === 3) bass.push({ at: at + 2, len: 1, midi: root + 12 });
    for (let k = 0; k < src.meter * 2; k++) arp.push({ at: at + k * 0.5, len: 0.5, midi: 60 + ch.tones[[0, 1, 2, 1][k % 4]] + up });
  });
  return { id, bpm, beats, meter: src.meter, pickup, voice: src.voice, lead, bass: bass.filter(n => n.at < beats - 1e-6), arp: arp.filter(n => n.at < beats - 1e-6), chords };
}
