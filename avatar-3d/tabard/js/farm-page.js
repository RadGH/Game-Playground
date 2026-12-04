// Tabard review page — the Farm & town tab (2026-12-03, checklist item 10 / Larkfield round-2 T3–T5, T7): the everyday
// countryside wardrobe on both bodies side by side — outfits, weather wear, hats, glasses, scarf, belts and the seed bag,
// the farm tools with their tiers, the farm & home clips, and (T7) the colour choices of the three dye-test outfits.
// Separate from the armour sets on purpose. Data: data/items.json sets with category 'farm', items with `farm` (group),
// tools `tool_*` + tiers; tools/farm-wardrobe.mjs writes them.
//   ?tab=farm&fo=<outfit set>&fhat=<item>|none&fglass=&fscarf=&fbelt=&ftool=hoe&ftier=basic|copper|iron|gold&fclip=&fcol=<colour id>
import { createTabard } from './tabard.js';
import { addAnims } from './anims-extra.js';
import { EXTRA, TOOL_CLIPS, toolOf } from './anims-catalog.js';
import { DYE, DYE_DATA, dyeOutfit } from './dye.js';

const TIERS = [['basic', 'Basic'], ['copper', 'Copper'], ['iron', 'Iron'], ['gold', 'Gold']];
const TOOL_NAMES = { hoe: 'Hoe', can: 'Watering can', axe: 'Wood axe', maul: 'Splitting maul', scythe: 'Scythe', rod: 'Fishing rod' };

export function farmPage({ D, view, T, $, chipsInto, clearStage, loading, setTick }) {
  const q = new URLSearchParams(location.search);
  const OUTFITS = Object.entries(D.items.sets).filter(([, s]) => s.category === 'farm');
  const of = (slot, group) => Object.entries(D.items.items).filter(([id, it]) => it.slot === slot && it.farm && (!group || it.farm === group) && !it.reskinOf);
  const HATS = of('head'), GLASSES = of('eyes'), SCARVES = of('neck'), BELTS = of('belt');
  const TOOLS = Object.keys(TOOL_NAMES).filter(t => D.items.items['tool_' + t]);
  const CLIPS = [['idle', 'Stand'], ['walk', 'Walk'], ['sit', 'Sit in a chair'], ...Object.entries(EXTRA).filter(([, e]) => e.group === 'Farm & home clips').map(([k, e]) => [k, e.label])];
  const pick = (k, list, d) => { const v = q.get(k); return v === 'none' ? null : list.some(([id]) => id === v) ? v : d; };
  const f = {
    outfit: pick('fo', OUTFITS, OUTFITS[0]?.[0]),
    hat: q.has('fhat') ? pick('fhat', HATS, null) : 'set', glasses: pick('fglass', GLASSES, null), scarf: q.has('fscarf') ? pick('fscarf', SCARVES, null) : 'set',
    belt: q.has('fbelt') ? pick('fbelt', BELTS, null) : 'set',
    tool: TOOLS.includes(q.get('ftool')) ? q.get('ftool') : null, tier: TIERS.some(([t]) => t === q.get('ftier')) ? q.get('ftier') : 'basic',
    clip: q.get('fclip') || 'idle', colour: q.get('fcol') || null, dye: q.get('fdye') === 'mask' ? 'mask' : 'variant', actors: [], dyeMs: [],
  };
  T.farm = f;
  const url = () => {
    const u = new URL(location.href);
    const set = (k, v) => { if (v == null || v === 'set') u.searchParams.delete(k); else u.searchParams.set(k, v); };
    set('fo', f.outfit); set('fhat', f.hat === null ? 'none' : f.hat); set('fglass', f.glasses); set('fscarf', f.scarf === null ? 'none' : f.scarf);
    set('fbelt', f.belt === null ? 'none' : f.belt); set('ftool', f.tool); set('ftier', f.tier === 'basic' ? null : f.tier); set('fclip', f.clip === 'idle' ? null : f.clip); set('fcol', f.colour); set('fdye', f.dye === 'mask' ? 'mask' : null);
    history.replaceState(null, '', u);
  };
  const toolItem = () => f.tool ? ('tool_' + f.tool + (f.tier === 'basic' ? '' : '_' + f.tier)) : null;
  /** Every slot the two characters wear: the outfit's pieces, then the extras picked here (set = the outfit's own). */
  function wornList() {
    const set = D.items.sets[f.outfit], worn = {};
    for (const id of set.items) worn[D.items.items[id].slot] = id;
    const col = f.colour && { id: f.colour };   // a made-ahead colour: the pieces' <id>_<colour> items (handgreen: the Codex-painted one)
    if (col && f.dye === 'variant') for (const [slot, id] of Object.entries(worn)) if (D.items.items[id + '_' + col.id]) worn[slot] = id + '_' + col.id;   // (b) a colour variant made ahead
    const extra = (slot, v) => { if (v === 'set') return; if (v) worn[slot] = v; else delete worn[slot]; };
    extra('head', f.hat); extra('eyes', f.glasses); extra('neck', f.scarf); extra('belt', f.belt);
    const tool = toolItem(); if (tool) worn.mainhand = tool;
    return Object.values(worn);
  }
  async function show() {
    clearStage(); loading(true, 'Dressing for the farm…');
    const wide = view.renderer.domElement.clientWidth >= view.renderer.domElement.clientHeight * 0.9;
    const items = wornList();
    // (a) dye at load: the painting recoloured in the browser, painted from through assetOverrides (js/dye.js)
    for (const u of f.dyeUrls || []) URL.revokeObjectURL(u);
    f.dyeUrls = []; f.dyeMs = [];
    const over = {};
    if (f.colour && f.dye === 'mask' && DYE[f.outfit]) for (const body of ['male', 'female']) {
      const r = await dyeOutfit(body, f.outfit, f.colour); over[body] = { [`models/${body}/${f.outfit}.webp`]: r.url }; f.dyeUrls.push(r.url); f.dyeMs.push({ body, ...r });
    }
    const actors = await Promise.all(['male', 'female'].map(body => createTabard({ body, items, clip: 'idle', calm: 0.6, assetOverrides: over[body] || null })));
    await Promise.all(actors.map(a => addAnims(a)));
    actors.forEach((a, i) => { a.group.position.set((i - 0.5) * (wide ? 1.1 : 0.85), 0, 0); view.scene.add(a.group); T.actors.push(a); a.play(f.clip, 0); });
    f.actors = actors;
    view.controls.target.set(0, 0.95, 0); view.camera.position.set(0.5, 1.4, wide ? 3.8 : 5.2); view.controls.update();
    let again = 0;
    setTick(dt => {   // a one-shot clip plays again after a short pause
      for (const a of actors) if (a._extra?.settled === f.clip) { again += dt; if (again > 0.8) { again = 0; for (const b of actors) b.play(f.clip, 0.2); } break; }
    });
    loading(false); draw();
  }
  async function redress() {
    const items = wornList();
    await Promise.all(f.actors.map(async a => {
      const want = {}; for (const id of items) want[D.items.items[id].slot] = id;
      for (const slot of new Set([...Object.keys(a.worn), ...Object.keys(want)])) if ((a.worn[slot] || null) !== (want[slot] || null)) await a.equip(slot, want[slot] || null);
      a.play(f.clip, 0.2);
    }));
    url(); draw();
  }
  const chooser = (el, list, cur, set, { none = true, setLabel = null } = {}) => chipsInto($(el),
    [...(setLabel ? [['set', setLabel]] : []), ...(none ? [['none', 'None']] : []), ...list],
    id => (id === 'none' ? cur() === null : id === cur()), id => { set(id === 'none' ? null : id); redress(); });
  function draw() {
    const groups = [['clothes', 'Everyday'], ['weather', 'Weather wear']];
    const isWeather = id => D.items.sets[id].items.some(x => D.items.items[x].farm === 'weather');
    for (const [g] of groups) chipsInto($('#f-outfits-' + g), OUTFITS.filter(([id]) => (g === 'weather') === isWeather(id)).map(([id, s]) => [id, s.name]),
      id => id === f.outfit, id => { f.outfit = id; f.colour = null; redress(); });
    chooser('#f-hats', HATS.map(([id, it]) => [id, it.name]), () => f.hat, v => { f.hat = v; }, { setLabel: 'Outfit’s own' });
    chooser('#f-glasses', GLASSES.map(([id, it]) => [id, it.name]), () => f.glasses, v => { f.glasses = v; });
    chooser('#f-scarf', SCARVES.map(([id, it]) => [id, it.name]), () => f.scarf, v => { f.scarf = v; }, { setLabel: 'Outfit’s own' });
    chooser('#f-belt', BELTS.map(([id, it]) => [id, it.name]), () => f.belt, v => { f.belt = v; }, { setLabel: 'Outfit’s own' });
    chooser('#f-tools', TOOLS.map(t => [t, TOOL_NAMES[t]]), () => f.tool, v => { f.tool = v; const c = v && TOOL_CLIPS[v]?.[0]; if (c && !TOOL_CLIPS[v].includes(f.clip)) f.clip = c; });
    chipsInto($('#f-tiers'), TIERS, id => id === f.tier, id => { f.tier = id; redress(); });
    $('#f-tiers').hidden = !f.tool;
    chipsInto($('#f-clips'), CLIPS, id => id === f.clip, id => {
      f.clip = id; const need = EXTRA[id]?.tool;
      if (need && f.tool !== need) { f.tool = need; redress(); return; }       // a tool clip puts its tool in the hand
      if (EXTRA[id]?.work && f.tool) { f.tool = null; redress(); return; }     // carrying / eating / reading: hands free
      for (const a of f.actors) a.play(id, 0.2); url(); draw();
    });
    const dye = DYE[f.outfit];
    $('#f-colour-card').hidden = !dye;
    if (dye) {
      const cols = f.dye === 'mask' ? DYE_DATA.palette : dye.colours;   // dyed at load: any of the 16 dyes
      chipsInto($('#f-colours'), [['', 'As painted'], ...cols.map(c => [c.id, c.name])], id => (id || null) === f.colour, id => { f.colour = id || null; f.dye === 'mask' ? (url(), show()) : redress(); });
      chipsInto($('#f-dye-way'), [['variant', 'Made ahead'], ['mask', 'Dyed at load']], id => id === f.dye, id => { f.dye = id; if (id === 'variant' && f.colour && !dye.colours.some(c => c.id === f.colour)) f.colour = null; url(); show(); });
      $('#f-colour-note').textContent = dye.note;
    }
    const rows = wornList().map(id => [D.items.slots[D.items.items[id].slot]?.name || D.items.items[id].slot, D.items.items[id].name]);
    $('#f-pieces').replaceChildren(...rows.flatMap(([k, v]) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; return [dt, dd]; }));
  }
  // tests (tests/farm-shots.mjs): set any of the picks and dress again; resolves once both characters stand dressed
  T.farmSet = async patch => { Object.assign(f, patch); url(); await show(); };
  return { showFarm: show, state: f, toolOf };
}
