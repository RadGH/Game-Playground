// Shared writer for the armour-set generators (tools/armour-sets-2.mjs: the 16 new sets + Starweaver / Hooded pilgrim;
// tools/armour-sets-3.mjs: the old presets made into complete sets, owner G17 2026-12-03). A generator holds the data
// (per set: its outfit painting(s), its props, its items + set, its chest crest) and calls writeSets(SETS, ROUND).
// Re-running overwrites only those ids and keeps hand-added keys (place.seat, tone, …). WORKFLOW §2l / §2r.
// Set options (beside id, type, name, colours, motif, outfit, robe, head / shoulders / belt / bracers / gloves / boots):
//   keepHead / keepShoulders  an existing item id is the set's head / shoulders (no new prop)
//   noShoulders               no shoulder piece at all
//   setKey                    the items.json set it replaces (an old preset): written only once the set is --done
//   setName, fullName         the set's name if not `name`; fullName = the whole label ("Stag herald (plate + tabard)")
//   weapon, shield, extra     the rest of the preset (main hand, off hand, cape / tabard …)
//   names                     piece names per slot over the type's (a mail set with plate gauntlets: { hands: 'Gauntlets' })
//   materials                 { slot: material } for pieces of another material than the set's type (mixed sets)
//   before                    the preset's old items (Armour sets tab "Before and after", tests/qa-armour-shots.mjs)
//   ownHead                   { item, name, prop, hair } an item made here for a recoloured head prop (data/prop-tints.json)
//   only                      write only these slots' props (the rest of the set was made elsewhere)
// R9 (2026-12-18, Crownmarch's future soldiers, tools/future-sets.mjs):
//   noPilot                   not one of the levelling-gear pilots (no `pilot`; give `before` for the Armour sets tab)
//   skip                      { slot: 'why' } a slot the set has no piece for: bracers / shoulders = no item (the set
//                             carries no<Slot>: why), gloves / boots = the hands / feet painting without a 3D cuff
//   livery                    slots whose props carry the wearer's side colour in games (props.json `livery: true`)
//   noCrest                   no chest crest (no banner area painted or drawn on the chest)
//   setExtra                  more keys on the items.json set
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const T = fileURLToPath(new URL('../', import.meta.url));
const J = f => JSON.parse(readFileSync(T + f, 'utf8'));
export const props = J('data/props.json'), items = J('data/items.json'), outfits = J('data/outfits.json'), brands = J('data/brand-areas.json');
export const GLOVE_NOTE = props.props.glovecuff_nightjar.viewNote, BOOT_NOTE = props.props.bootcuff_nightjar.viewNote;
export const NO_BELT = 'No belt is painted: at the waist only a plain narrow dark waistband (a separate 3D belt is added later).';
export const PURE_BELOW = 'Nothing hangs below the waist: no cloth strip, no tabard, no flap, no emblem on the hips or legs.';
export const SEAT_LAMES = { roll: 24, dx: 0.01, dz: 0.02 }, SEAT_CLOTH = { roll: 20, dx: 0.01, dz: 0.02 }, SEAT_PLAIN = { roll: 28, dz: 0.02 };
// crest on the chest (banners): the pilot plate's place; mail / leather a little lower and smaller (a harness plate,
// a jerkin's panel), cloth on the robe's front panel
export const CREST = {
  plate: { shape: 'heater', male: { centre: [0, 1.36], size: [0.16, 0.18] }, female: { centre: [0, 1.32], size: [0.14, 0.16] }, detail: 0.3 },
  mail: { shape: 'heater', male: { centre: [0, 1.34], size: [0.14, 0.16] }, female: { centre: [0, 1.3], size: [0.12, 0.14] }, detail: 0.35 },
  leather: { shape: 'round', male: { centre: [0, 1.35], size: [0.12, 0.12] }, female: { centre: [0, 1.31], size: [0.11, 0.11] }, detail: 0.4 },
  cloth: { shape: 'kite', male: { centre: [0, 1.33], size: [0.13, 0.17] }, female: { centre: [0, 1.29], size: [0.11, 0.15] }, detail: 0.45 }
};
export const CREST_NOTE = { plate: 'a plain smooth area in the middle of the breastplate (no emblem painted there: a crest is added later)',
  mail: 'a plain round-topped leather or metal plate in the middle of the chest (no emblem painted there: a crest is added later)',
  leather: 'a plain round leather patch in the middle of the chest (no emblem painted there: a crest is added later)',
  cloth: 'a plain panel in the middle of the chest (no emblem painted there: a crest is added later)' };
// pieces a type wears and what they are called
const NAMES = {
  cloth: { chest: 'Robe', tunic: 'Tunic', hands: 'Gloves', legs: 'Leggings', feet: 'Boots' },
  leather: { chest: 'Jerkin', hands: 'Gloves', legs: 'Trousers', feet: 'Boots' },
  mail: { chest: 'Hauberk', hands: 'Gloves', legs: 'Chausses', feet: 'Boots' },
  plate: { chest: 'Breastplate', hands: 'Gauntlets', legs: 'Legplates', feet: 'Sabatons' }
};
const keepOld = (old, nu) => ({ ...old, ...nu, place: { ...(old?.place || {}), ...nu.place } });

/** Write SETS into props / items / outfits / brand-areas (argv: --dry, --list, --done=<set,…|all>). */
export function writeSets(SETS, ROUND, argv = process.argv) {
  const DONE = (argv.find(a => a.startsWith('--done=')) || '--done=').slice(7);
  const ids = [];
  for (const S of SETS) {
    const N = { ...NAMES[S.type], ...(S.names || {}) }, crest = CREST_NOTE[S.type];
    const fix = t => t.replace("'CRESTNOTE'", crest).replace('CRESTNOTE', crest);
    // outfits: the set painting (every type) + the robe painting (cloth)
    const body = S.only ? '' : fix(S.outfit);
    const outfitText = body + (S.noCrest || body.includes(crest) || S.type === 'cloth' ? '. ' : `; on the chest ${crest}. `) + (S.type === 'leather' || S.type === 'plate' ? PURE_BELOW + ' ' : '') + NO_BELT;
    if (!S.only) {
      outfits.outfits[S.id] = { name: `${S.name} ${S.type === 'cloth' ? 'leggings, gloves and boots' : S.type} (${S.type})`, all: outfitText, round: ROUND };
      if (S.robe) outfits.outfits[S.id + '_robe'] = { name: `${S.name} robe (cloth)`, all: `${S.robe}; on the chest ${crest}. ${NO_BELT}`, round: ROUND };
    }
    let P = {
      ...(S.keepHead || S.ownHead ? {} : { head: [`${S.id}_head`, S.head] }), ...(S.noShoulders || S.keepShoulders ? {} : { shoulders: [`pauldrons_${S.id}`, S.shoulders] }), belt: [`belt_${S.id}`, S.belt],
      bracers: [`bracers_${S.id}`, S.bracers], gloves: [`glovecuff_${S.id}`, S.gloves], boots: [`bootcuff_${S.id}`, S.boots]
    };
    if (S.only) P = Object.fromEntries(Object.entries(P).filter(([slot]) => S.only.includes(slot)));
    for (const slot of Object.keys(S.skip || {})) delete P[slot];
    // props
    const anchor = { head: 'head', shoulders: 'shoulder', belt: 'waist', bracers: 'forearm', gloves: 'forearm', boots: 'shin' };
    const metal = m => m === 'plate';
    const kind = { shoulders: 'pauldron', belt: 'belt', bracers: 'bracer', gloves: metal(S.materials?.hands || S.type) ? 'gauntlet cuff' : 'glove cuff', boots: metal(S.materials?.feet || S.type) ? 'greave top' : 'boot cuff' };
    for (const [slot, [pid, [name, build, look, x = {}]]] of Object.entries(P)) {
      const place = { anchor: anchor[slot], ...(slot === 'head' ? {} : { both: slot !== 'belt' ? true : undefined }), ...(x.place || {}), ...(x.seat ? { seat: x.seat } : {}) };
      if (place.both === undefined) delete place.both;
      const pr = { name, kind: x.kind || kind[slot] || 'helm', texture: 512, build, place, look, round: ROUND, set: S.id };
      if (slot !== 'head' && slot !== 'shoulders' || x.fitWidth) pr.fitWidth = true;
      // no tone match here (the pilot's cuffs needed it): its per-colour-channel transfer turned these two-colour cuffs
      // (leather + a coloured lining) olive green — Ironhorn's brown and crimson boot tops came out green (2026-12-03)
      if (slot === 'gloves') pr.viewNote = GLOVE_NOTE;
      if (slot === 'boots') pr.viewNote = BOOT_NOTE;
      if (x.viewNote) pr.viewNote = x.viewNote;   // R9: a piece that is not a cuff (knee pads in the boots' slot) says what it is
      if ((S.livery || []).includes(slot)) pr.livery = true;
      const old = props.props[pid];
      props.props[pid] = keepOld(old, pr);
      if (old?.tintOf || old?.shapeOf) props.props[pid].build = old.build;   // a recoloured copy of another set's piece (data/prop-tints.json) keeps that shape; shapeOf: painted on its own since (round G) but built in that piece's shape
      delete props.props[pid].tone;
      if (x.tone) props.props[pid].tone = x.tone;   // one-colour steel greave tops only (G17: Codex painted them cooler than the legs)
      ids.push(pid);
    }
    // items + set
    const I = items.items, it = {};
    const mat = slot => S.materials?.[slot] ? { material: S.materials[slot] } : {};
    if (S.ownHead) it[S.ownHead.item] = { slot: 'head', name: S.ownHead.name, attach: S.ownHead.prop, hair: S.ownHead.hair || 'under' };
    else if (!S.keepHead && P.head) it[P.head[0]] = { slot: 'head', name: S.head[0], attach: P.head[0], hair: S.head[3]?.item?.hair || 'under' };
    if (P.shoulders) it[`shoulders_${S.id}`] = { slot: 'shoulders', name: S.shoulders[3]?.itemName || S.shoulders[0] + (S.type === 'cloth' || /s$/.test(S.shoulders[0]) ? '' : 's'), attach: P.shoulders[0] };   // (itemName, R9: a vest / a blanket roll is not a pair)
    if (!S.only) {
      if (S.type === 'cloth') {
        it[`robe_${S.id}`] = { slot: 'chest', name: `${S.name} ${N.chest}`, paint: S.id + '_robe', geosets: ['robe'], hides: ['bootcuff_l', 'bootcuff_r'] };
        it[`tunic_${S.id}`] = { slot: 'chest', name: `${S.name} ${N.tunic}`, paint: S.id };
      } else it[`chest_${S.id}`] = { slot: 'chest', name: `${S.name} ${N.chest}`, paint: S.id, ...mat('chest') };
      it[`belt_${S.id}`] = { slot: 'belt', name: S.belt[0], attach: P.belt[0] };
      if (P.bracers) it[`bracers_${S.id}`] = { slot: 'bracers', name: S.bracers[0], attach: P.bracers[0], ...mat('bracers') };
      it[`hands_${S.id}`] = { slot: 'hands', name: `${S.name} ${N.hands}`, paint: S.id, ...(P.gloves ? { attach: P.gloves[0] } : {}), ...mat('hands') };
      it[`legs_${S.id}`] = { slot: 'legs', name: `${S.name} ${N.legs}`, paint: S.id, ...mat('legs') };
      it[`feet_${S.id}`] = { slot: 'feet', name: `${S.name} ${N.feet}`, paint: S.id, ...(P.boots ? { attach: P.boots[0] } : {}), hideWith: ['robe'], ...mat('feet') };
    }
    // wip: the dressing room hides a set and its pieces until they are painted + baked (js/page.js); --done=<set,…|all>
    // clears it; otherwise an entry keeps what it had (new ones start as wip)
    const done = DONE === 'all' || DONE.split(',').includes(S.id), wipOf = old => done ? undefined : (old ? old.wip : true);
    for (const [k, v] of Object.entries(it)) { I[k] = { ...(I[k] || {}), ...v, round: ROUND, wip: wipOf(I[k]) }; if (!I[k].wip) delete I[k].wip; }
    if (S.only) {   // a finished set getting one more piece: added to the preset once it is done
      const key = S.setKey || S.id, set = items.sets[key];
      if (done && set && P.shoulders && !set.items.includes(`shoulders_${S.id}`)) set.items.splice(1, 0, `shoulders_${S.id}`);
      if (set) { delete set.noShoulders; if (done && S.before) set.before = S.before; }
      continue;
    }
    const chest = S.type === 'cloth' ? `robe_${S.id}` : `chest_${S.id}`;
    const key = S.setKey || S.id, wasWip = items.sets[key] ? items.sets[key].wip : true;
    const head = S.ownHead ? S.ownHead.item : S.keepHead || P.head[0], shoulders = S.keepShoulders || (S.noShoulders ? null : `shoulders_${S.id}`);
    const setItems = [head, ...(shoulders ? [shoulders] : []), chest, `belt_${S.id}`, ...(P.bracers ? [`bracers_${S.id}`] : []), `hands_${S.id}`, `legs_${S.id}`, `feet_${S.id}`, ...[].concat(S.weapon || []), ...(S.shield ? [S.shield] : []), ...(S.extra || [])];
    // an old preset (setKey) keeps its old items until the new pieces are done; a new set starts hidden (wip)
    if (!S.setKey || done) items.sets[key] = { ...(done || !wasWip || S.setKey ? {} : { wip: true }), name: S.fullName || `${S.setName || S.name} (${S.type})`, ...(S.setKey || S.noPilot ? {} : { pilot: S.type }), type: S.type, round: ROUND, colours: S.colours, motif: S.motif, ...(S.before ? { before: S.before } : {}),
      ...Object.fromEntries(Object.entries(S.skip || {}).filter(([k]) => ['bracers', 'shoulders'].includes(k)).map(([k, why]) => ['no' + k[0].toUpperCase() + k.slice(1), why])), ...(S.setExtra || {}), items: setItems };
    if (S.noCrest) delete brands.chest[chest]; else brands.chest[chest] = CREST[S.type];
    if (S.type === 'cloth') brands.chest[`tunic_${S.id}`] = CREST.cloth;
  }
  if (argv.includes('--list')) { console.log(ids.join(' ')); return ids; }
  if (argv.includes('--dry')) { console.log(SETS.length, 'sets,', ids.length, 'props'); return ids; }
  writeFileSync(T + 'data/props.json', JSON.stringify(props, null, 1) + '\n');
  writeFileSync(T + 'data/items.json', JSON.stringify(items, null, 1) + '\n');
  writeFileSync(T + 'data/outfits.json', JSON.stringify(outfits, null, 1) + '\n');
  // brand-areas.json keeps its one-line-per-entry layout
  const block = o => '{\n' + Object.entries(o).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n }';
  writeFileSync(T + 'data/brand-areas.json', '{\n' + Object.entries(brands).map(([k, v]) => ` ${JSON.stringify(k)}: ${v && typeof v === 'object' ? block(v) : JSON.stringify(v)}`).join(',\n') + '\n}\n');
  console.log(SETS.length, 'sets,', ids.length, 'props written');
  return ids;
}
