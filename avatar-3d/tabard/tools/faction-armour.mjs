// Faction armour (F6, 2026-12-03): the data side of the faction reskins. For every pick in data/faction-armour.json
// (one guard set per armour type) and every faction in data/factions.json it writes:
//   data/outfits.json   <outfit>_<faction>  (reskinOf: the painting it was recoloured from)
//   data/props.json     <prop>_<faction>    (a copy of the prop's entry + reskinOf; the model is models/props/<prop>_<faction>.glb)
//   data/items.json     <item>_<faction> for every piece of the set, and the set <set>_<faction> (faction, reskinOf)
//   data/brand-areas.json chest crest for the faction chest piece (the same place as the set's)
//   data/factions.json  factions.<id>.armour = { plate, mail, leather, cloth } set ids (the Factions tab wears them)
// Re-running overwrites only these ids. Then: $PY tools/faction_tint.py build (the pictures), tb_prop.py sockets.
//   node avatar-3d/tabard/tools/faction-armour.mjs [--dry]
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const T = fileURLToPath(new URL('../', import.meta.url));
const J = f => JSON.parse(readFileSync(T + f, 'utf8'));
const FA = J('data/faction-armour.json'), F = J('data/factions.json'), O = J('data/outfits.json'), P = J('data/props.json'), I = J('data/items.json'), B = J('data/brand-areas.json');
const short = f => f.name.split(' ')[0];                         // Redmarch Company -> Redmarch
const TYPE = { plate: 'plate', mail: 'mail', leather: 'leather', cloth: 'cloth' };
let n = 0;
const DONE = process.argv.includes('--done');   // clears "wip" (the dressing room hides wip sets and items, js/page.js)
for (const [type, pick] of Object.entries(FA.picks)) {
  const set = I.sets[pick.set]; if (!set) throw new Error('no set ' + pick.set);
  const setName = set.name.replace(/\s*\(.*\)$/, '');            // Highmoor (plate) -> Highmoor
  for (const [fid, fac] of Object.entries(F.factions)) {
    const nm = s => s.replace(setName, short(fac));
    for (const o of pick.outfits) O.outfits[`${o}_${fid}`] = { name: `${short(fac)} ${O.outfits[o].name.replace(setName + ' ', '')}`, all: O.outfits[o].all, reskinOf: o, faction: fid };
    for (const p of pick.props) {
      const base = P.props[p]; if (!base) throw new Error('no prop ' + p);
      P.props[`${p}_${fid}`] = { ...JSON.parse(JSON.stringify(base)), name: nm(base.name), reskinOf: p, faction: fid };
      delete P.props[`${p}_${fid}`].round;
    }
    const ids = [];
    for (const id of set.items) {
      const it = I.items[id];
      const paintOnly = it.paint && pick.outfits.includes(it.paint);
      const attachMine = [].concat(it.attach || []).every(a => pick.props.includes(a)) && it.attach;
      if (!paintOnly && !attachMine) { ids.push(id); continue; }   // weapon, shield: the faction's own (unchanged)
      const nid = `${id}_${fid}`, ni = { ...it, name: nm(it.name), reskinOf: id, faction: fid, wip: DONE ? undefined : (I.items[nid] ? I.items[nid].wip : true) };
      if (!ni.wip) delete ni.wip;
      if (paintOnly) ni.paint = `${it.paint}_${fid}`;
      if (attachMine) ni.attach = Array.isArray(it.attach) ? it.attach.map(a => `${a}_${fid}`) : `${it.attach}_${fid}`;
      delete ni.round;
      I.items[nid] = ni; ids.push(nid); n++;
      if (B.chest[id]) B.chest[nid] = B.chest[id];
    }
    const sid = `${pick.set}_${fid}`, swip = DONE ? false : (I.sets[sid] ? I.sets[sid].wip : true);
    I.sets[sid] = { ...(swip ? { wip: true } : {}), name: `${short(fac)} ${TYPE[type]} guard`, faction: fid, reskinOf: pick.set, type, items: ids };
    (F.factions[fid].armour ||= {})[type] = `${pick.set}_${fid}`;
  }
}
if (process.argv.includes('--dry')) { console.log(n, 'items'); process.exit(0); }
const block = o => '{\n' + Object.entries(o).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n }';
writeFileSync(T + 'data/brand-areas.json', '{\n' + Object.entries(B).map(([k, v]) => ` ${JSON.stringify(k)}: ${v && typeof v === 'object' ? block(v) : JSON.stringify(v)}`).join(',\n') + '\n}\n');
writeFileSync(T + 'data/outfits.json', JSON.stringify(O, null, 1) + '\n');
writeFileSync(T + 'data/props.json', JSON.stringify(P, null, 1) + '\n');
writeFileSync(T + 'data/items.json', JSON.stringify(I, null, 1) + '\n');
// factions.json keeps its hand layout: only each faction's "armour" line is added / replaced
let ft = readFileSync(T + 'data/factions.json', 'utf8');
for (const [fid, fac] of Object.entries(F.factions)) {
  const line = `   "armour": ${JSON.stringify(fac.armour)},\n`;
  const re = new RegExp(`(\\n  "${fid}": \\{\\n)((?:   "armour": .*\\n)?)`);
  ft = ft.replace(re, (m, a) => a + line);
}
writeFileSync(T + 'data/factions.json', ft);
console.log(n, 'faction items written');
