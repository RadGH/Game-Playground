// Conversations you can see. The sim says two people are chatting; this gives them words: a line every few seconds, turn
// about, over their heads, and sound for the one nearest the middle of the screen. Off-screen pairs produce nothing at all.
const BEAT = 3.1, MAX_PAIRS = 2;

export function createChatter({ town, people, talk, bubbles, voice, voiceOn, profileFor, delivery }) {
  const pairs = new Map();
  const stats = { lines: 0, spoken: 0 };
  const self = {
    stats, pairs,
    /** A one-off bubble: someone reacts to an order, a tow, a bad day. */
    bark(id, intent) {
      const p = town.roster?.people[id]; if (!p) return null;
      const out = talk().bark({ ...p, id }, intent);
      if (out) self.show(id, out, true);
      return out;
    },
    show(id, line, loud) {
      const person = town.roster.people[id];
      bubbles.show(id, line.text);
      stats.lines++;
      if (loud && voiceOn()) {
        const d = delivery(line.text, { household: people.household.has(id) });
        voice.speak(profileFor({ ...person, id }), d.text, { engine: d.engine, priority: d.priority, speaker: id });
        stats.spoken++;
      }
    },
    update(dt, zoom, speed) {
      if (!talk()?.ready || !town.roster) return;
      if (speed <= 0) return;
      const shown = people.shown, seen = new Set();
      for (const q of shown) {
        const p = town.mirror.people.get(q.id);
        if (!p || p.a !== 'chat' || p.w == null || p.w < 0 || q.hidden || !town.mirror.people.has(p.w)) continue;
        const key = `${Math.min(p.i, p.w)}:${Math.max(p.i, p.w)}`;
        seen.add(key);
        if (!pairs.has(key) && pairs.size < MAX_PAIRS) pairs.set(key, { a: Math.min(p.i, p.w), b: Math.max(p.i, p.w), i: 0, wait: 0.4 });
      }
      for (const [key, c] of pairs) {
        if (!seen.has(key)) { pairs.delete(key); continue; }
        c.wait -= dt;
        if (c.wait > 0 || zoom > 150) continue;
        c.wait = BEAT;
        const [from, to] = c.i % 2 === 0 ? [c.a, c.b] : [c.b, c.a];
        const rA = town.roster.people[from], rB = town.roster.people[to], row = town.mirror.people.get(from);
        const line = talk().beat({ ...rA, id: from }, { ...rB, id: to }, c.i, row?.op ?? 0);
        c.i++;
        if (line) self.show(from, line, zoom < 80);
      }
    },
  };
  return self;
}
