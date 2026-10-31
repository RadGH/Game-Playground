// Words (PLAN §2 "Words"): one Lingo with Oddhaven's pack merged in. Built on Lanternfall's bridge: game code asks for a line
// and gets { text, speech } or null, and if Lingo cannot load the game carries on in silence. Only conversations somebody can
// see produce words; people in the background swap small numbers in the sim.
//
//   const talk = await createTalk({ seed, places });
//   talk.say(person, 'od_greet', { listener });           one line
//   talk.beat(a, b, i, like)                              the i-th line of a conversation between two people
//   talk.bark(person, 'od_ack')                           a short reaction
const LINGO = new URL('../../../../lingo/', import.meta.url);

export async function getJSON(url) {
  if (typeof window === 'undefined' && String(url).startsWith('file:')) {
    const { readFile } = await import('node:fs/promises'); const { fileURLToPath } = await import('node:url');
    return JSON.parse(await readFile(fileURLToPath(url), 'utf8'));
  }
  const r = await fetch(url); if (!r.ok) throw new Error(`${url} ${r.status}`); return r.json();
}

function seeded(seed) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const first = name => String(name).split(' ')[0];

export const stubTalk = reason => ({ ready: false, reason, say: () => null, beat: () => null, bark: () => null, intentsFor: () => [] });

export async function createTalk(opts = {}) {
  try { return await build(opts); } catch (e) { console.warn('[oddhaven] words not available:', e?.message || e); return stubTalk(String(e?.message || e)); }
}

async function build({ seed = 1 }) {
  const L = await import(new URL('js/lingo.js', LINGO).href), R = await import(new URL('js/relations.js', LINGO).href);
  const [lexicon, grammar, traits, pack, relations] = await Promise.all(['data/lexicon.json', 'data/grammar.json', 'data/traits.json', 'data/packs/oddhaven.json', 'data/relations.json'].map(f => getJSON(new URL(f, LINGO))));
  const lingo = new L.Lingo({ lexicon, grammar, traits, seed });
  for (const e of pack.entries) lingo.lexicon.add(e);
  lingo.invalidatePronunciations();
  for (const [name, list] of Object.entries(pack.symbols)) for (const entry of list) lingo.grammar.add(name, entry);
  const rng = seeded(seed ^ 0x0dd);
  const graph = new R.RelationGraph(relations);
  const speakers = new Map(), used = new Map();
  const placeIds = pack.entries.filter(e => e.tags.includes('place')).map(e => e.id), townIds = pack.entries.filter(e => e.tags.includes('town')).map(e => e.id);
  const entity = id => new L.Entity(lingo.lexicon.get(id), { lexicon: lingo.lexicon });
  const pick = l => l[Math.floor(rng() * l.length)];

  function speaker(p) {
    let s = speakers.get(p.id ?? p.name);
    if (!s) { s = new L.Speaker({ id: String(p.id ?? p.name), name: first(p.name), lexicon: lingo.lexicon, speech: { traits: (p.traits || []).filter(t => traits[t]), pronouns: p.gender === 'f' ? 'she' : 'he' } }); speakers.set(p.id ?? p.name, s); }
    return s;
  }
  /** Never the same line twice until the pool has run out (M6 stretches this to 5 days). */
  function say(p, intent, { listener = null } = {}) {
    const pool = lingo.grammar.symbols[intent];
    if (!pool?.length) return null;
    let seen = used.get(intent);
    if (!seen) used.set(intent, seen = new Set());
    if (seen.size >= pool.length) seen.clear();
    const sp = speaker(p), who = listener ? speaker(listener) : sp;
    const out = lingo.speak(intent, { speaker: sp, listener: who, place: entity(pick(placeIds)), town: entity(pick(townIds)), exclude: new Set(seen) });
    if (!out?.text || out.error) return null;
    if (out.entry?.id) seen.add(out.entry.id);
    return { text: out.text, speech: out.speech };
  }
  /** Which pools this person can talk from. */
  const flavour = p => [`od_race_${p.race}`, ...(p.quirks || []).map(q => `od_quirk_${q}`), ...(p.job ? ['od_work'] : [])].filter(s => lingo.grammar.symbols[s]);
  /** How they feel right now: the sim's "like" number, moved by what is being said (seeded, so nothing differs by device). */
  function feeling(a, b, like) {
    const rel = graph.get(a.id, b.id);
    rel.set('warmth', Math.max(-1, Math.min(1, like / 100)));
    graph.apply(a.id, b.id, like < -5 ? 'argument' : 'compliment', { traits: (a.traits || []), targetTraits: b.traits || [], now: 0, strength: 0.2, rng });
    return rel.opinion();
  }
  function beat(a, b, i, like = 0) {
    if (i === 0) return say(a, 'od_greet', { listener: b });
    const o = feeling(a, b, like);
    if (i >= 5) return say(a, 'od_part', { listener: b });
    if (i % 2 === 1) { const f = flavour(a); if (f.length && rng() < 0.6) return say(a, pick(f), { listener: b }); }
    return say(a, o < -0.04 ? 'od_tense' : o > 0.12 && rng() < 0.5 ? 'od_warm' : 'od_small', { listener: b });
  }
  return { ready: true, lingo, graph, say, beat, bark: (p, intent) => say(p, intent), flavour, pack };
}
