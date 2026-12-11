// Look-alike sets told apart (P1d, 2026-12-03): the data side of data/set-recolours.json. For each entry it writes
//   data/outfits.json   <outfit>_<suffix>  (reskinOf: the painting it was recoloured from)
//   data/props.json     <prop>_<suffix>    (a copy of the prop's entry + reskinOf; model models/props/<prop>_<suffix>.glb)
//   data/items.json     the set's pieces pointed at the recoloured paintings / props: an item only this set wears is
//                       switched in place (its id stays, so the games' saved looks keep working; `recolouredFrom` keeps
//                       the old values for the before / after), an item other sets share (or listed in copyItems: a
//                       game's own table wears it) gets a copy in this set.
// Run after: $PY tools/faction_tint.py recolours (the pictures + the copies' rows in models/props/sockets.json).
// Re-running is safe (it starts from `recolouredFrom`).
//   node avatar-3d/tabard/tools/set-recolour.mjs [--dry]
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const T = fileURLToPath(new URL('../', import.meta.url));
const J = f => JSON.parse(readFileSync(T + f, 'utf8'));
const R = J('data/set-recolours.json'), O = J('data/outfits.json'), P = J('data/props.json'), I = J('data/items.json');
let n = 0;
for (const [sid, r] of Object.entries(R)) {
  if (sid.startsWith('_')) continue;
  // S5b (2026-12-11): newSet = a NEW set made from another (a named colour variant): { from, name, … set fields } — its
  // items start as the source set's, in their ORIGINAL looks (a piece the source set had recoloured in place goes back to
  // its painting / props as a copy <item>_<suffix>); then the recolour below copies every recoloured piece (shared with
  // the source set). The source set's own entry (earlier in the file) is left as it is.
  if (r.newSet) {
    const from = I.sets[r.newSet.from]; if (!from) throw new Error('no set ' + r.newSet.from);
    const { from: _f, ...fields } = r.newSet;
    I.sets[sid] = { ...JSON.parse(JSON.stringify(from)), ...fields, recolourOf: r.newSet.from };
    if (!('pilot' in fields)) delete I.sets[sid].pilot;   // not one of the designed pilot sets: a colour variant of one
    delete I.sets[sid].before;
    I.sets[sid].items = from.items.map(id => {
      const it = I.items[id]; if (!it?.recolouredFrom || r.props.some(pp => [].concat(it.recolouredFrom.attach || []).includes(pp))) return id;
      const nid = `${id}_${r.suffix}`; const { recolouredFrom, ...rest } = it;
      I.items[nid] = { ...rest, ...recolouredFrom, name: r.names?.[nid] || `${it.name} (${r.suffix})`, reskinOf: id };
      return nid;
    });
  }
  const set = I.sets[sid]; if (!set) throw new Error('no set ' + sid);
  const sfx = r.suffix, copies = r.copyItems || {};
  for (const o of r.outfits) O.outfits[`${o}_${sfx}`] = { name: `${O.outfits[o].name} — ${r.note.split(' (')[0]}`, all: O.outfits[o].all, reskinOf: o };
  for (const p of r.props) {
    const base = P.props[p]; if (!base) throw new Error('no prop ' + p);
    const np = { ...JSON.parse(JSON.stringify(base)), reskinOf: p };
    if (r.names?.[p]) np.name = r.names[p];
    delete np.round; P.props[`${p}_${sfx}`] = np;
  }
  const sharedBy = id => Object.entries(I.sets).some(([k, s]) => k !== sid && s.items.includes(id));
  const back = Object.fromEntries(Object.entries(copies).map(([a, b]) => [b, a]));
  set.items = set.items.map(id => {
    const id0 = back[id] || id;                               // a copy made by an earlier run: start from its source
    const it0 = I.items[id0], src = it0.recolouredFrom ? { ...it0, ...it0.recolouredFrom } : { ...it0 };
    delete src.recolouredFrom;
    const paintMine = src.paint && r.outfits.includes(src.paint);
    const att = [].concat(src.attach || []), attachMine = att.length > 0 && att.every(a => r.props.includes(a));
    if (!paintMine && !attachMine) return id;
    const ni = { ...src };
    if (paintMine) ni.paint = `${src.paint}_${sfx}`;
    if (attachMine) ni.attach = Array.isArray(src.attach) ? src.attach.map(a => `${a}_${sfx}`) : `${src.attach}_${sfx}`;
    n++;
    if (copies[id0] || sharedBy(id0)) {
      const nid = copies[id0] || `${id0}_${sfx}`;
      I.items[nid] = { ...ni, name: r.names?.[nid] || r.names?.[att[0]] || `${src.name} (${sfx})`, reskinOf: id0 };
      return nid;
    }
    const from = {}; if (paintMine) from.paint = src.paint; if (attachMine) from.attach = src.attach;
    I.items[id0] = { ...ni, recolouredFrom: from };
    return id0;
  });
}
if (process.argv.includes('--dry')) { console.log(n, 'items'); process.exit(0); }
writeFileSync(T + 'data/outfits.json', JSON.stringify(O, null, 1) + '\n');
writeFileSync(T + 'data/props.json', JSON.stringify(P, null, 1) + '\n');
writeFileSync(T + 'data/items.json', JSON.stringify(I, null, 1) + '\n');
console.log(n, 'items pointed at recoloured pieces');
