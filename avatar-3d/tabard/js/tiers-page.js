// Tabard review page — the Clothing tiers tab (O20, 2026-12-08): civilian clothes in five tiers, each richer than the last
// (Plain, Common, Fine, Rich, Splendid). Three views:
//   ladder  one outfit of every tier side by side, both bodies (the climb from homespun to cloth-of-gold)
//   tier    every finished outfit of one tier on one body
//   outfit  one outfit on both bodies, in its colours, with the tier's extras (hat, neck piece, belt, cape) or without
// Data: data/trades.json (`tier`, `value` on every outfit; `tiers` = names, extras, wealth words) + data/items.json; the same
// table js/trades.js dressFor({ wealth }) dresses townsfolk from.
//   ?tab=tiers&tmode=ladder|tier|outfit&ttier=1-5&tout=<outfit>&tcol=<colour>&tbody=male|female&textras=0
import { createTabard } from './tabard.js';
import { addAnims } from './anims-extra.js';
import { loadTrades, outfitItems, addExtras } from './trades.js';

export function tiersPage({ D, view, T, $, chipsInto, clearStage, loading, setTick }) {
  const q = new URLSearchParams(location.search);
  let W = null;
  const s = { mode: ['ladder', 'tier', 'outfit'].includes(q.get('tmode')) ? q.get('tmode') : 'ladder', tier: Math.min(5, Math.max(1, +q.get('ttier') || 1)),
    outfit: q.get('tout'), colour: q.get('tcol') || null, body: q.get('tbody') === 'female' ? 'female' : 'male', extras: q.get('textras') !== '0', pick: {}, actors: [] };
  T.tiers = s;
  const set = id => D.items.sets[id];
  /** Finished outfits of a tier (a dress only on the woman's body), the new civil ones first. */
  const outfitsOf = (tier, body = null) => Object.entries(W.outfits).filter(([id, o]) => o.tier === tier && !o.wip && set(id) && !set(id).wip && (!body || body === 'female' || !o.dress))
    .sort((a, b) => (a[1].category === 'civil' ? 0 : 1) - (b[1].category === 'civil' ? 0 : 1)).map(([id]) => id);
  const tierName = t => W.tiers?.levels?.[t - 1]?.name || 'Tier ' + t;
  const url = () => {
    const u = new URL(location.href), put = (k, v) => { if (v == null || v === '') u.searchParams.delete(k); else u.searchParams.set(k, v); };
    put('tmode', s.mode === 'ladder' ? null : s.mode); put('ttier', s.tier === 1 ? null : s.tier); put('tout', s.mode === 'outfit' ? s.outfit : null);
    put('tcol', s.colour); put('tbody', s.body === 'male' ? null : s.body); put('textras', s.extras ? null : '0');
    history.replaceState(null, '', u);
  };
  /** What one person wears: the outfit's pieces (colour), its own hat / belt / neck / cape, and the tier's extras. */
  function wear(id, colour, seed) {
    const o = W.outfits[id];
    const items = outfitItems(id, W, D.items, { colour, hat: true, tools: false }).items;
    if (s.extras && o.tier) addExtras(items, o.tier, seed, W, D.items);
    return items;
  }
  /** Who stands on the stage, in order: [{ body, outfit, colour }]. */
  function cast() {
    if (s.mode === 'ladder') {
      const out = [];
      for (let t = 1; t <= 5; t++) for (const body of ['male', 'female']) {
        const list = outfitsOf(t, body); if (!list.length) continue;
        const id = s.pick[`${t}:${body}`] && list.includes(s.pick[`${t}:${body}`]) ? s.pick[`${t}:${body}`] : list[0];
        out.push({ body, outfit: id, colour: null, tier: t });
      }
      return out;
    }
    if (s.mode === 'tier') return outfitsOf(s.tier, s.body).map(id => ({ body: s.body, outfit: id, colour: null, tier: s.tier }));
    return ['male', 'female'].filter(b => b === 'female' || !W.outfits[s.outfit]?.dress).map(body => ({ body, outfit: s.outfit, colour: s.colour, tier: W.outfits[s.outfit]?.tier }));
  }
  async function show() {
    W ||= await loadTrades();
    if (!s.outfit || !W.outfits[s.outfit] || W.outfits[s.outfit].wip) s.outfit = outfitsOf(s.tier)[0] || outfitsOf(1)[0];
    clearStage(); loading(true, 'Dressing the tiers…');
    const who = cast();
    const actors = await Promise.all(who.map((c, i) => createTabard({ body: c.body, items: wear(c.outfit, c.colour, 7 + i * 13), clip: 'idle', calm: 0.6 })));
    await Promise.all(actors.map(a => addAnims(a)));
    const wide = view.renderer.domElement.clientWidth >= view.renderer.domElement.clientHeight * 0.9;
    const n = actors.length, perRow = wide ? n : Math.min(n, s.mode === 'outfit' ? 2 : 4), gap = s.mode === 'outfit' ? 1.0 : 0.78;
    actors.forEach((a, i) => {
      const r = Math.floor(i / perRow), c = i % perRow, inRow = Math.min(perRow, n - r * perRow);
      a.group.position.set((c - (inRow - 1) / 2) * gap, 0, -r * 1.3); view.scene.add(a.group); T.actors.push(a); a.play('idle', 0);
      a.cast = who[i];
    });
    s.actors = actors;
    const span = Math.max(1, perRow) * gap, rows = Math.ceil(n / perRow);
    view.controls.target.set(0, 0.95, -(rows - 1) * 0.65);
    view.camera.position.set(0, 1.35, Math.max(3.0, span * (wide ? 0.62 : 1.45) + (rows - 1) * 1.2));
    view.controls.update();
    setTick(() => {});
    loading(false); draw(); url();
  }
  function draw() {
    chipsInto($('#ti-mode'), [['ladder', 'All tiers side by side'], ['tier', 'One tier'], ['outfit', 'One outfit']], id => id === s.mode, id => { s.mode = id; s.colour = null; show(); });
    chipsInto($('#ti-tier'), [1, 2, 3, 4, 5].map(t => [t, tierName(t)]), id => id === s.tier, id => { s.tier = id; s.outfit = outfitsOf(id)[0]; s.colour = null; if (s.mode === 'ladder') s.mode = 'tier'; show(); });
    chipsInto($('#ti-body'), [['male', 'Man'], ['female', 'Woman']], id => id === s.body, id => { s.body = id; show(); });
    chipsInto($('#ti-outfits'), outfitsOf(s.tier).map(id => [id, W.outfits[id].name]), id => s.mode === 'outfit' && id === s.outfit, id => { s.outfit = id; s.colour = null; s.mode = 'outfit'; show(); });
    const cols = s.mode === 'outfit' ? (W.outfits[s.outfit]?.colours || []) : [];
    chipsInto($('#ti-colours'), [['', 'As painted'], ...cols.map(c => [c, W.palette[c]?.name || c])], id => (id || null) === s.colour, id => { s.colour = id || null; show(); });
    $('#ti-colours-card').hidden = s.mode !== 'outfit';
    $('#ti-body-wrap').hidden = s.mode !== 'tier';
    chipsInto($('#ti-extras'), [['on', 'With the tier’s extras'], ['off', 'Outfit only']], id => (id === 'on') === s.extras, id => { s.extras = id === 'on'; show(); });
    const lv = W.tiers?.levels?.[s.tier - 1];
    $('#ti-about').textContent = s.mode === 'ladder' ? 'From homespun to cloth-of-gold: one outfit of each tier on both bodies, left to right. Tap a tier to see all of its clothes.' : `${lv?.name}: ${lv?.look || ''}`;
    // what is worn (one outfit mode) or the line-up (other modes), with values
    const items = D.items.items, rows = [];
    if (s.mode === 'outfit') {
      const o = W.outfits[s.outfit];
      rows.push(['Tier', `${tierName(o.tier)} (${o.category === 'civil' ? 'new' : o.category === 'trade' ? 'trade' : 'town'})`], ['Outfit value', `${o.value} coins`]);
      for (const id of s.actors[0]?.cast ? wear(s.outfit, s.colour, 7) : []) rows.push([D.items.slots[items[id]?.slot]?.name || items[id]?.slot, `${items[id]?.name}${items[id]?.value ? ` · ${items[id].value}` : ''}`]);
    } else for (const a of s.actors) rows.push([`${tierName(a.cast.tier)} · ${a.cast.body === 'male' ? 'man' : 'woman'}`, W.outfits[a.cast.outfit].name]);
    $('#ti-pieces').replaceChildren(...rows.flatMap(([k, v]) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; return [dt, dd]; }));
    const counts = [1, 2, 3, 4, 5].map(t => `${tierName(t)} ${outfitsOf(t, 'male').length} / ${outfitsOf(t, 'female').length}`);
    $('#ti-counts').textContent = `Finished outfits (man / woman): ${counts.join(' · ')}`;
  }
  // tests + shots (tests/tiers-shots.mjs): set any of the picks and dress again; resolves once everyone stands dressed
  T.tiersSet = async patch => { Object.assign(s, patch); url(); await show(); };
  return { showTiers: show, state: s };
}
