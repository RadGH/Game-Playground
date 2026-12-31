// The Long Road: small helpers every event is written with, so an event reads like a page of a book and not like code.
// An option is one of: tryIt (skill + number to beat, the player picks who), sure (certain), gold (one person's own way), item (something you found).
// An outcome is [text, effects, extra]; extra = { stay, next, cue, end }. {who} = the person who did it.
import { here, has, member, withTalent, skillOf, thing, part, land } from '../rules.js';
export function ctx(S, D) {
  const c = { S, D, F: S.flags, land: land(S), n: id => D.byId[id].short, has: id => has(S, id), who: t => withTalent(S, D, t), done: k => (S.flags.seen || []).includes(k), thing: k => thing(S, k), part: k => part(S, k), lie: k => !!S.truth[k], secret: S.truth.secret };
  c.keen = (skill, min) => here(S).filter(p => p.trust > -2 && skillOf(S, D, p.id, skill) >= min).sort((a, b) => skillOf(S, D, b.id, skill) - skillOf(S, D, a.id, skill))[0]?.id || null;
  c.likes = tag => here(S).find(p => D.byId[p.id].likes === tag)?.id || null; c.fears = f => here(S).find(p => D.byId[p.id].fear === f)?.id || null; c.any = i => here(S)[i % here(S).length].id;
  /** The first of these people who is here says their line: say('mara', '...', 'hob', '...', '*', 'anyone') */
  c.say = (...l) => { for (let i = 0; i < l.length; i += 2) { if (l[i] === '*') return [c.any(S.stop), l[i + 1]]; if (has(S, l[i])) return [l[i], l[i + 1]]; } return null; };
  return c;
}
const out = o => (Array.isArray(o) ? { text: o[0], fx: o[1] || [], ...(o[2] || {}) } : o);
export const tryIt = (id, label, skill, dc, tags, ok, bad, x = {}) => ({ id, label, skill, dc, tags, ok: out(ok), bad: out(bad), ...x });
export const sure = (id, label, tags, ok, x = {}) => ({ id, label, tags, ok: out(ok), ...x });
export const gold = (c, talent, id, label, tags, ok, x = {}) => { const w = c.who(talent); return w && { id, label: label.replaceAll('{who}', c.n(w)), talent: w, tags, ok: out(ok), ...x }; };
export const item = (c, k, id, label, tags, ok, x = {}) => (c.thing(k) ? { id, label, thing: k, tags, ok: out(ok), ...x } : null);
export const lock = (c, talent, label, need) => (c.who(talent) ? null : { id: `locked-${talent}`, locked: true, label, need });
export const once = (c, o) => (o && !c.done(o.id) ? o : null);
export const tale = t => ['tale', t];
export const event = (title, lines, options, x = {}) => ({ title, lines: lines.filter(Boolean), options: options.filter(Boolean), ...x });
export { here, has, member };
