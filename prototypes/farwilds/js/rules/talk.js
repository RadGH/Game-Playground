// Far Wilds C5 — what the towns' people are called and what they say. Pure. The ONE reader of data/talk.json.
//
//   roleOf(post)                         → a data/talk.json roles key ('combat' | 'magic' | 'faith' | 'smith' | 'inn' | 'board' | 'store' | …)
//   personName(D, seed, townId, key, sex) → a first name (same world + town + post = the same name)
//   plateOf(D, seed, post, town)          → { name, title, icon, colour, role }   (a post's name plate)
//   folkPlate(D, job, label)              → { title, icon }                       (a townsperson's plate)
//   line(D, role, kind, k, ctx)           → a greet / talk line with {town} {ring} {name} filled in
//   folkLine(D, act, k, ctx)              → what a townsperson says, by what they are doing
//   greetDue(memo, id, now, D)            → true when this person may greet again (and notes it)

const T = D => D.talk;
function hash(...a) { let h = 2166136261 >>> 0; for (const v of a) { const s = String(v); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } h ^= 0x9e37; h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }

export function roleOf(post) {
  if (!post) return null;
  if (post.kind === 'trainer') return post.group || 'combat';
  if (post.kind === 'trader') return 'store';
  return post.kind;
}

export function personName(D, seed, townId, key, sex = 'female') {
  const L = T(D).names[sex === 'male' ? 'male' : 'female'];
  return L[hash(seed, townId, key) % L.length];
}

export function plateOf(D, seed, post, town = null) {
  const role = roleOf(post), R = T(D).roles[role] || null;
  const name = personName(D, seed, town?.id ?? post.town ?? '', post.post || post.id, post.body?.sex);
  return { role, name, title: R?.title || post.name, icon: R?.icon || 'talk', colour: R?.colour || '#e2b25a' };
}

export function folkPlate(D, job, label = '') {
  const icons = T(D).roleIcon, j = String(job || '').toLowerCase();
  const key = Object.keys(icons).find(k => !k.startsWith('_') && (j.includes(k) || String(label).toLowerCase().includes(k))) || 'villager';
  return { title: label || 'Townsperson', icon: icons[key] || 'talk' };
}

const fill = (s, ctx = {}) => String(s).replace(/\{(\w+)\}/g, (m, k) => (ctx[k] != null ? String(ctx[k]) : m));

export function line(D, role, kind = 'greet', k = 0, ctx = {}) {
  const L = T(D).roles[role]?.[kind];
  if (!L?.length) return '';
  return fill(L[((k % L.length) + L.length) % L.length], ctx);
}

export function folkLine(D, act, k = 0, ctx = {}) {
  const F = T(D).townsfolk;
  const L = (F[act] && F[act].length ? F[act] : F.any);
  return fill(L[((k % L.length) + L.length) % L.length], ctx);
}

/** A greeting is said at most once every greetSeconds a person (memo: id → when it was last said, seconds). */
export function greetDue(memo, id, now, D) {
  const last = memo.get(id);
  if (last != null && now - last < (T(D).greetSeconds ?? 120)) return false;
  memo.set(id, now);
  return true;
}
