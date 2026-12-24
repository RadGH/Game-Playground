// Deepmark — the world map (round D4; owner 2026-12-06: "a mostly linear, level scaling world map"). One window: the act's
// road from its town through every zone in order, each stop with its levels, whether it is open (and what opens it), its
// waystone, and its dungeons (cleared or not, a later round's shown as such). Where you stand is marked. Opened from a
// waystone it is also the travel screen: every found waystone has a Travel button (the old yes / no question is gone).
// Data: js/rules/zones.js actMap (world.json + the hero's trip). Words only — no icons (owner: designed pictures or none).
//
//   const M = createWorldMap(app)   M.open({ travel: false })
import { fmt } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { actMap, actOf, actsShown, zoneState } from '../rules/zones.js';
import { placeMarks } from '../rules/quests.js';

const TEMPLATE_NAME = { cellars: 'Cellars', caverns: 'Caves', barrow: 'Barrow', rootcaves: 'The Rook Caves', brokenkeep: 'The keep below', mirehold: 'The Drowned Hold', cragdeep: 'The Old Pass Mine', sunkenchapel: 'The Sunken Chapel', rothollow: 'The Rotting Hollow', drownedabbey: 'The Drowned Abbey', saltcaves: "The Wreckers' Caves", wyrmdeep: 'The Sunken Cathedral', dusttombs: "The Dust Kings' Tombs", rimehalls: 'The Rime Halls', glassvault: 'The Glassfall Vault', stoneroot: 'The Stoneroot Deep', crownfire: 'The Crownfire Deep' };
const BIOME_WORD = { meadow: 'Farmland and meadow', autumn_deciduous: 'Autumn wood', temperate_forest: 'Old wood', moor: 'Open moor', mountain: 'Mountain pass', mountain_rock: 'Mountain pass', ruins: 'Ruined keep', gloom_hills: 'Ruined keep', fen: 'Fen and marsh', swamp_wetland: 'Drowned wood', haunted_marsh: 'Dead marsh and lake shore', beach: 'Strand and sea cliffs', bone_fields: 'Bone flats', badlands: 'Red rock barrens', frostwood: 'Frozen forest', crystal_fields: 'Crystal flats', petrified_forest: 'Stone forest', volcanic_ashlands: 'Ash and black glass' };
const lv = l => (l[0] === l[1] ? `Level ${fmt(l[0])}` : `Levels ${fmt(l[0])}-${fmt(l[1])}`);

export function createWorldMap(app) {
  let travel = false, actId = null;
  /** Where the hero is now: the hub, a zone, or the zone / hub that owns the dungeon they are in. */
  function hereId() {
    const S = app.play?.S; if (!S) return null;
    if (S.kind === 'town') return app.play.place.townId || 'millbridge';
    if (S.kind === 'fields') return app.play.place.zoneId;
    return S.owner || null;
  }
  function dungeonRows(list) {
    if (!list.length) return '';
    return `<ul class="dm-map-dungeons">${list.map(d => {
      const name = d.name || `${TEMPLATE_NAME[d.template] || 'Dungeon'}`;
      const st = d.later ? 'Found in a later part' : d.cleared ? 'Cleared' : 'Not cleared yet';
      return `<li class="${d.later ? 'dm-later' : d.cleared ? 'dm-done' : ''}"><b>${esc(name)}</b><span>${esc(lv(d.levels))} · ${esc(st)}</span></li>`;
    }).join('')}</ul>`;
  }
  function stop(s, { hub = false, here, index }) {
    const open = s.state === 'open', planned = s.state === 'planned';
    const canGo = travel && open && s.waystone && !here;
    const state = here ? 'You are here' : planned ? 'Later' : open ? 'Open' : 'Closed';
    return `<li class="dm-map-stop dm-bio-${esc(hub ? 'town' : s.biome || 'meadow')}${here ? ' dm-here' : ''}${planned ? ' dm-planned' : ''}${s.state === 'closed' ? ' dm-closed' : ''}" data-stop="${esc(s.id)}">
      <span class="dm-map-step" aria-hidden="true">${hub ? '' : fmt(index)}</span>
      <div class="dm-map-card">
        <p class="dm-map-kind">${esc(hub ? 'Town' : BIOME_WORD[s.biome] || 'Wilds')}</p>
        <h3>${esc(s.name)}</h3>
        <p class="dm-map-lv">${hub ? 'Safe, no monsters' : esc(lv(s.levels))}</p>
        <p class="dm-map-state"><b>${esc(state)}</b>${s.why && !open && !planned ? `<span>${esc(s.why)}</span>` : ''}</p>
        ${planned ? '' : `<p class="dm-map-way">${s.waystone ? 'Waystone found' : 'Waystone not found yet'}</p>`}
        ${questMarks(s.id)}
        ${planned ? '' : dungeonRows(s.dungeons)}
        ${canGo ? `<button type="button" class="dm-btn dm-main dm-map-go" data-travel="${esc(s.id)}">Travel</button>` : ''}
      </div></li>`;
  }
  /** The quest marks on a stop (round D5): a quest to take there, one to hand in there, a quest's goal there. */
  function questMarks(id) {
    const c = app.play?.char || app.char; if (!c || !app.TOWN) return '';
    const m = placeMarks(app.D, app.TOWN, c, id), out = [];
    if (m.hand) out.push(`<li class="dm-mq-hand"><i aria-hidden="true">?</i>${m.hand > 1 ? `${fmt(m.hand)} quests` : 'A quest'} to hand in</li>`);
    if (m.give) out.push(`<li class="dm-mq-give"><i aria-hidden="true">!</i>${m.give > 1 ? `${fmt(m.give)} quests` : 'A quest'} to take</li>`);
    if (m.goal) out.push(`<li class="dm-mq-goal"><i aria-hidden="true"></i>${m.goal > 1 ? `${fmt(m.goal)} quest goals` : 'Your quest leads here'}</li>`);
    return out.length ? `<ul class="dm-map-quests">${out.join('')}</ul>` : '';
  }
  function open(o = {}) {
    travel = !!o.travel;
    actId = o.act || actOf(app.D, hereId() || 'millbridge');   // (round D9: the act you are in; the tabs show the others)
    app.windows.open({
      id: 'map', title: travel ? 'Travel by waystone' : 'World map', size: 'wide', cls: 'dm-mapwin',
      render(body) {
        const c = app.play?.char || app.char, M = actMap(app.D, c, actId), here = hereId();
        // one tab an act once its town is open or you are in it (round D9: the Duskwater after Lord Hadric)
        const acts = actsShown(app.D).filter(a => a.id === actId || zoneState(app.D, c, a.hub.id).state === 'open');
        const tabs = acts.length > 1 ? `<nav class="dm-map-acts" aria-label="Acts">${acts.map(a => `<button type="button" class="dm-btn dm-small${a.id === actId ? ' dm-on' : ''}" data-act-tab="${esc(a.id)}" aria-pressed="${a.id === actId}">${esc(a.name)}</button>`).join('')}</nav>` : '';
        const zones = M.zones.map((z, i) => stop(z, { here: here === z.id, index: i + 1 })).join('');
        body.innerHTML = `<div class="dm-map">${tabs}
          <header class="dm-map-head"><h2>${esc(M.name)}</h2><p>${esc(lv(M.levels))} · the road east from ${esc(M.hub.name)}. Monsters keep their place's level: a place you have outgrown stays easy.</p></header>
          <ol class="dm-map-path">${stop(M.hub, { hub: true, here: here === M.hub.id, index: 0 })}${zones}</ol>
          ${travel ? '<p class="dm-dim dm-map-note">A waystone takes you to any waystone you have found. Walk up to a new one to add it.</p>' : '<p class="dm-dim dm-map-note">Waystones are found by walking up to them; any waystone then takes you to the others.</p>'}
        </div>`;
        const h = body.querySelector('.dm-here'); h?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
      },
    });
  }
  document.addEventListener('click', e => {
    const tab = e.target.closest('.dm-mapwin [data-act-tab]');
    if (tab) { actId = tab.dataset.actTab; app.windows.find('map')?.render(); return; }
    const b = e.target.closest('.dm-mapwin [data-travel]'); if (!b) return;
    const id = b.dataset.travel;
    app.windows.find('map')?.close();
    
    app.travelTo?.(id);
  });
  return { open };
}
