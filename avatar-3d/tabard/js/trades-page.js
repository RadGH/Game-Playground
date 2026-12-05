// Tabard review page — the Town & trades tab (O6, 2026-12-04): the profession outfits and the regular town clothes on both
// bodies side by side, filtered by who wears them (the Schedule Kit's jobs and residents), each in its colours, with the
// outfit's hat and hand tool (or another / none) and a cloak. Data: data/trades.json + data/items.json sets with category
// 'trade' / 'town' (tools/trades-wardrobe.mjs writes them); js/trades.js dresses townsfolk from the same table.
//   ?tab=trades&to=<outfit>&trole=<job:x|role:x>&tcol=<colour>&that=<item>|none&thand=<item>|none&tcloak=<item>&tclip=
import { createTabard } from './tabard.js';
import { addAnims } from './anims-extra.js';
import { EXTRA } from './anims-catalog.js';
import { loadTrades } from './trades.js';

const JOB_NAMES = { smith: 'Smith', mechanic: 'Mechanic', groom: 'Groom', carpenter: 'Carpenter', innkeeper: 'Innkeeper', healer: 'Healer', watch: 'Watch', priest: 'Priest', clerk: 'Clerk', farmer: 'Farmer', shopkeeper: 'Shopkeeper', trader: 'Trader', guard: 'Guard' };
const ROLE_NAMES = { villager: 'Villager', labourer: 'Labourer', elder: 'Elder', child: 'Child' };

export function tradesPage({ D, view, T, $, chipsInto, clearStage, loading, setTick }) {
  const q = new URLSearchParams(location.search);
  let W = null;
  const t = { outfit: q.get('to'), role: q.get('trole') || 'all', colour: q.get('tcol') || null, hat: q.has('that') ? (q.get('that') === 'none' ? null : q.get('that')) : 'set',
    hand: q.has('thand') ? (q.get('thand') === 'none' ? null : q.get('thand')) : 'set', cloak: q.get('tcloak') || null, clip: q.get('tclip') || 'idle', actors: [] };
  T.trades = t;
  const sets = () => Object.entries(D.items.sets).filter(([, s]) => (s.category === 'trade' || s.category === 'town') && (!s.wip || q.has('wip')));   // ?wip=1: unfinished ones too (pieces still missing are left off)
  const fits = id => t.role === 'all' || (W.outfits[id]?.roles || []).includes(t.role);
  const url = () => {
    const u = new URL(location.href);
    const set = (k, v) => { if (v == null || v === 'set' || v === 'all') u.searchParams.delete(k); else u.searchParams.set(k, v); };
    set('to', t.outfit); set('trole', t.role); set('tcol', t.colour); set('that', t.hat === null ? 'none' : t.hat); set('thand', t.hand === null ? 'none' : t.hand);
    set('tcloak', t.cloak); set('tclip', t.clip === 'idle' ? null : t.clip);
    history.replaceState(null, '', u);
  };
  const of = (slot, test) => Object.entries(D.items.items).filter(([id, it]) => it.slot === slot && !it.wip && !it.colour && test(id, it));
  /** Every item the two characters wear: the outfit's pieces in the colour, then the picks here (set = the outfit's own). */
  function wornList() {
    const set = D.items.sets[t.outfit], worn = {};
    for (const id of set.items) { const it = D.items.items[id]; if (!it || it.wip) continue; worn[it.slot] = id; }
    if (t.colour) for (const [slot, id] of Object.entries(worn)) { const c = D.items.items[id + '_' + t.colour]; if (c && !c.wip) worn[slot] = id + '_' + t.colour; }
    const extra = (slot, v) => { if (v === 'set') return; if (v) worn[slot] = v; else delete worn[slot]; };
    extra('head', t.hat);
    if (t.hand !== 'set') { delete worn.mainhand; delete worn.offhand; if (t.hand) worn[D.items.items[t.hand].slot] = t.hand; }
    if (t.cloak) worn.back = t.cloak;
    return Object.values(worn);
  }
  async function show() {
    W ||= await loadTrades();
    const list = sets();
    if (!t.outfit || !D.items.sets[t.outfit] || (D.items.sets[t.outfit].wip && !q.has('wip'))) t.outfit = list.find(([id]) => fits(id))?.[0] || list[0]?.[0];
    clearStage(); loading(true, 'Dressing for town…');
    const wide = view.renderer.domElement.clientWidth >= view.renderer.domElement.clientHeight * 0.9;
    const items = wornList();
    const actors = await Promise.all(['male', 'female'].map(body => createTabard({ body, items, clip: 'idle', calm: 0.6 })));
    await Promise.all(actors.map(a => addAnims(a)));
    actors.forEach((a, i) => { a.group.position.set((i - 0.5) * (wide ? 1.1 : 0.85), 0, 0); view.scene.add(a.group); T.actors.push(a); a.play(t.clip, 0); });
    t.actors = actors;
    view.controls.target.set(0, 0.95, 0); view.camera.position.set(0.5, 1.4, wide ? 3.8 : 5.2); view.controls.update();
    setTick(() => {});
    loading(false); draw(); url();
  }
  async function redress() {
    const items = wornList();
    await Promise.all(t.actors.map(async a => {
      const want = {}; for (const id of items) want[D.items.items[id].slot] = id;
      for (const slot of new Set([...Object.keys(a.worn), ...Object.keys(want)])) if ((a.worn[slot] || null) !== (want[slot] || null)) await a.equip(slot, want[slot] || null);
      a.play(t.clip, 0.2);
    }));
    url(); draw();
  }
  function draw() {
    const roles = [['all', 'Everyone'], ...Object.keys(W.dress.jobs).map(j => ['job:' + j, JOB_NAMES[j] || j]), ...Object.keys(W.dress.roles).map(r => ['role:' + r, ROLE_NAMES[r] || r])];
    chipsInto($('#t-roles'), roles, id => id === t.role, id => { t.role = id; if (!fits(t.outfit)) { t.outfit = sets().find(([o]) => fits(o))?.[0] || t.outfit; t.colour = null; url(); show(); return; } url(); draw(); });
    for (const cat of ['trade', 'town']) chipsInto($('#t-outfits-' + cat), sets().filter(([id, s]) => s.category === cat && fits(id)).map(([id, s]) => [id, s.name]),
      id => id === t.outfit, id => { t.outfit = id; t.colour = null; redress(); });
    const cols = W.outfits[t.outfit]?.colours || [];
    chipsInto($('#t-colours'), [['', 'As painted'], ...cols.map(c => [c, W.palette[c]?.name || c])], id => (id || null) === t.colour, id => { t.colour = id || null; redress(); });
    const hats = of('head', (id, it) => it.trade === 'hats' || it.farm === 'hats' || ['hood_pilgrim', 'helm_kettle'].includes(id));
    chipsInto($('#t-hats'), [['set', 'Outfit’s own'], ['none', 'None'], ...hats.map(([id, it]) => [id, it.name])], id => (id === 'none' ? t.hat === null : id === t.hat), id => { t.hat = id === 'none' ? null : id; redress(); });
    const hands = of('mainhand', (id, it) => it.trade === 'tools' || (it.farm === 'tools' && !it.tier) || (it.tool && !it.tier && !it.reskinOf));
    chipsInto($('#t-hands'), [['set', 'Outfit’s own'], ['none', 'Empty hands'], ...hands.map(([id, it]) => [id, it.name])], id => (id === 'none' ? t.hand === null : id === t.hand), id => { t.hand = id === 'none' ? null : id; redress(); });
    const cloaks = of('back', (id, it) => it.trade === 'cloaks' || /^cape_hooded_/.test(id));
    chipsInto($('#t-cloaks'), [['', 'None'], ...cloaks.map(([id, it]) => [id, it.name])], id => (id || null) === t.cloak, id => { t.cloak = id || null; redress(); });
    const clips = [['idle', 'Stand'], ['walk', 'Walk'], ['sit', 'Sit'], ...['talk', 'wave', 'lutePlay', 'profHammer', 'profStir', 'profStitch', 'profGather', 'read', 'pray', 'eat', 'carryBox'].filter(k => EXTRA[k]).map(k => [k, EXTRA[k].label])];
    chipsInto($('#t-clips'), clips, id => id === t.clip, id => { t.clip = id; for (const a of t.actors) a.play(id, 0.2); url(); draw(); });
    const o = W.outfits[t.outfit];
    const rows = [['Made', o?.made === 'reskin' ? `Recoloured from ${D.items.sets[o.from]?.name || o.from}` : 'Painted'],
      ['Dresses', (o?.roles || []).map(r => { const [k, v] = r.split(':'); return k === 'job' ? JOB_NAMES[v] || v : k === 'role' ? ROLE_NAMES[v] || v : null; }).filter(Boolean).join(', ') || '—'],
      ...wornList().map(id => [D.items.slots[D.items.items[id].slot]?.name || D.items.items[id].slot, D.items.items[id].name])];
    $('#t-pieces').replaceChildren(...rows.flatMap(([k, v]) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; return [dt, dd]; }));
  }
  // tests (tests/trades-shots.mjs): set any of the picks and dress again; resolves once both characters stand dressed
  T.tradesSet = async patch => { Object.assign(t, patch); url(); await show(); };
  return { showTrades: show, state: t };
}
