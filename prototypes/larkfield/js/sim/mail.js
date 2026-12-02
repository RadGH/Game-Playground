// Larkfield — letters (PLAN §2.21). PURE. Letters arrive in the mailbox overnight (the flag goes up in the world);
// attachments (items, recipes, coins) are taken with "Take". The words are data/mail.json (helper C writes the letters;
// a letter id with no row yet still arrives with its key, so the UI can name it). The Sunday recap is built here.
//
//   post(save, { id, from?, day, player?, attach?, vars? })   → the letter (once per id per player)
//   take(save, player, letterId, ctx)                           → { ok, why?, items, coins } (all-or-nothing on bag room)
//   overnightMail(save, data, { absDay, weekday, intros, players, recap })   the night's letters (step 14)
//   unread(save, player)
//   hookMail(save, data, { absDay, players })                 letters a player's friendships have earned (heart levels; recipes, the lucky lure)
import { add, room } from './items.js';

export function post(save, { id, from = null, day, player = null, attach = null, vars = null }, data = null) {
  save.mail ||= [];
  if (save.mail.some(m => m.id === id && m.player === player && !id.startsWith('sunday_recap'))) return null;
  const row = data?.mail?.[id.replace(/@.*$/, '')] || null;
  const letter = { id, key: id.replace(/@.*$/, ''), from: from || row?.from || 'council', day, player, read: false, taken: false,
    attach: attach || row?.attach || [], ...(vars ? { vars } : {}) };
  save.mail.push(letter);
  if (save.mail.length > 120) save.mail.splice(0, save.mail.length - 120);
  return letter;
}

export function take(save, player, letterId, { data, playerRec }) {
  const m = save.mail.find(x => x.id === letterId && (!x.player || x.player === player));
  if (!m) return { ok: false, why: 'No such letter' };
  if (m.taken) return { ok: false, why: 'Already taken' };
  const items = m.attach.filter(a => a.item), coins = m.attach.filter(a => a.coins).reduce((s, a) => s + a.coins, 0);
  const recipes = m.attach.filter(a => a.recipe).map(a => a.recipe);
  for (const a of items) if (room(playerRec.bag, data, a.item, a.q ?? 0) < (a.n ?? 1)) return { ok: false, why: 'Bag is full' };
  for (const a of items) add(playerRec.bag, data, a.item, a.q ?? 0, a.n ?? 1);
  playerRec.recipes ||= [];
  for (const r of recipes) if (!playerRec.recipes.includes(r)) playerRec.recipes.push(r);
  save.purse += coins;
  m.taken = true; m.read = true;
  return { ok: true, items: items.map(a => ({ item: a.item, q: a.q ?? 0, n: a.n ?? 1 })), coins, recipes };
}

/** Letters with when.heart: posted to each player whose friendship with that person reached the level (once each). */
export function hookMail(save, data, { absDay, players = {} }) {
  const out = [], had = new Set((save.mail || []).map(x => `${x.key}@${x.player}`));     // a follow-up letter waits for a night after the one before
  for (const [id, row] of Object.entries(data.mail || {})) {
    if (id.startsWith('_') || !row?.when?.heart) continue;
    const [person, level] = row.when.heart;
    for (const [pid, p] of Object.entries(players)) {
      if ((p.friends?.[person]?.level ?? 0) < level) continue;
      if (row.when.after && !had.has(`${row.when.after}@${pid}`)) continue;
      if (save.mail?.some(x => x.key === id && x.player === pid)) continue;
      const l = post(save, { id: `${id}@${pid}`, from: row.from, day: absDay + 1, player: pid, attach: row.attach }, data);
      if (l) { l.key = id; out.push(l); }
    }
  }
  return out;
}

export const unread = (save, player) => (save.mail || []).filter(m => (!m.player || m.player === player) && !m.read).length;

/** Step 14: letters from today's intros, and the Sunday recap (the week's shipped coins and firsts). */
export function overnightMail(save, data, { absDay, weekday, intros = [], recap = null }) {
  const out = [];
  for (const it of intros) {
    const letter = it.through?.letter;
    if (letter) { const m = post(save, { id: letter, day: absDay + 1 }, data); if (m) out.push(m); }
  }
  if (weekday === 'sun' && recap) {
    const m = post(save, { id: `sunday_recap@${absDay}`, from: 'council', day: absDay + 1, attach: [], vars: { recap } }, data);
    if (m) out.push(m);
  }
  return out;
}
