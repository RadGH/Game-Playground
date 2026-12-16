// Dungeon Kit review page. Builds a dungeon from a theme brief + seed, shows it in 3D and as a plan, lists what every
// room holds, runs the checks, walks the route and exports the plan.
import { adaptCatacombs } from './catacombs.js';
import { buildSite, canUse } from './plan.js';
import { buildDungeon, compactPlan } from './dungeon.js';
import { validateDungeon } from './validate.js';
import { createSession, platformModes } from './session.js';
import { createPlanView, drawMark, MARKS, PURPOSE_HUE } from './planview.js';
import { fmt } from '../../shared/format.js';
import { createWalkInput, walkHint } from './walkinput.js';
import { currentHeader } from '../../shared/tool-header.js';

const $ = id => document.getElementById(id);
const THEMES = ['sunken-keep', 'glowroot-caverns', 'ashfang-lair', 'hoarfrost-barrow'];
const SITES = [...THEMES, 'catacombs', 'bandit-camp'];
const params = new URLSearchParams(location.search);
if (SITES.includes(params.get('site'))) $('site').value = params.get('site');
if (/^\d+$/.test(params.get('seed') ?? '')) $('seed').value = params.get('seed');
const files = {
  purposes: new URL('../data/purposes.json', import.meta.url),
  'bandit-camp': new URL('../data/bandit-camp.json', import.meta.url),
  catacombs: new URL('../../prototypes/oathwild/data/dungeons/catacombs.json', import.meta.url),
  ...Object.fromEntries(THEMES.map(id => [id, new URL(`../data/themes/${id}.json`, import.meta.url)])),
};
const cache = new Map();
const load = async key => {
  if (!cache.has(key)) cache.set(key, fetch(files[key]).then(r => { if (!r.ok) throw new Error(`Could not load ${key} (HTTP ${r.status})`); return r.json(); }));
  return cache.get(key);
};

// Display names (never show an id: lessons rule 2)
const MONSTER_NAMES = {
  road_thug: 'Road thug', orc_grunt: 'Orc grunt', bandit_crossbow: 'Bandit crossbow', shrine_cultist: 'Shrine cultist', hill_ogre: 'Hill ogre',
  cutpurse: 'Cutpurse', barn_rat: 'Giant rat', bandit_chief: 'Bandit chief', skeleton_warrior: 'Skeleton warrior', skeleton_archer: 'Skeleton archer',
  barrow_ghoul: 'Barrow ghoul', crypt_zombie: 'Crypt zombie', zombie: 'Shambler', hollowborn: 'Hollowborn', wraith_knight: 'Wraith knight',
  goblin_warrior: 'Goblin warrior', goblin_sneak: 'Goblin sneak', goblin_shaman: 'Goblin shaman', goblin_warchief: 'Goblin warchief',
  earth_elemental: 'Earth elemental', cave_bat: 'Cave bat', bridge_troll: 'Cave troll', choir_speaker: 'Choir speaker', drake_whelp: 'Drake whelp',
  rook_varrow: 'Cinder priest', the_sexton: 'The Sexton', deep_king: 'The Deep King', drowned_lord: 'The Drowned Lord', deep_troll: 'Old Rootjaw',
  ashfang: 'Ashfang', named_dead: 'Restless dead',
  'frost-goblin': 'Frost goblin', 'rime-spirit': 'Rime spirit', 'rime-troll': 'Rime troll', 'rime-wolf': 'Rime wolf', 'tomb-guard': 'Tomb guard',
  'rime-king': 'Troll chieftain', 'snow-bear': 'Snow bear', 'glass-golem': 'Glass golem',
};
const ROLE_LABEL = { boss: 'Boss', leader: 'Leader', brute: 'Brute', melee: 'Fighter', ranged: 'Archer', caster: 'Caster', skirmisher: 'Skirmisher', minion: 'Minion' };
const ROLE_COLOR = { boss: '#ff4d5e', leader: '#ff9a3c', brute: '#e8664a', melee: '#e66a6a', ranged: '#f2c94c', caster: '#b67cff', skirmisher: '#5fd0c0', minion: '#c9a0a0' };
const TIER = ['Common', 'Uncommon', 'Rare', 'Epic'];
const CONDITION = { kept: 'Kept', worn: 'Worn', ransacked: 'Ransacked', collapsed: 'Partly fallen', wild: 'Untouched', settled: 'Lived in', scorched: 'Scorched' };
const monsterName = id => MONSTER_NAMES[id] ?? id.replaceAll('_', ' ').replace(/^\w/, c => c.toUpperCase());

let purposes = null, plan = null, report = null, session = null, areaMap = new Map(), buildId = 0, loading = false;
let viewMode = params.get('view') === 'plan' ? 'plan' : '3d', selected = null, notice = '';
let view3d = null, routeView = null, planView = null, view3dError = '', walkOn = false, walkInput = null, hudText = null;

// ------------------------------------------------------------ helpers
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  for (const child of children.flat()) if (child !== null && child !== undefined && child !== false) node.append(child);
  return node;
}
function button(label, action, reason = '') {
  const node = el('button', { type: 'button', textContent: reason ? `${label} · ${reason}` : label, disabled: Boolean(reason) });
  node.addEventListener('click', action);
  return node;
}
const isGrid = () => !!plan?.grid;

// ------------------------------------------------------------ build
async function generate() {
  const id = ++buildId;
  if (walkOn) setWalk(false);
  const site = $('site').value;
  const seed = $('seed').valueAsNumber;
  loading = true;
  $('busy').hidden = false;
  refreshWalk();
  try {
    purposes ??= await load('purposes');
    const brief = await load(site);
    if (id !== buildId) return;
    await new Promise(requestAnimationFrame);   // let the busy badge show before the heavy build
    const next = THEMES.includes(site) ? buildDungeon(brief, purposes, seed)
      : site === 'catacombs' ? adaptCatacombs(brief, seed, purposes) : buildSite(brief, seed);
    if (id !== buildId) return;
    plan = next;
    areaMap = new Map(plan.areas.map(area => [area.id, area]));
    report = validateDungeon(plan);
    selected = null;
    const url = new URL(location.href);
    url.searchParams.set('site', site);
    url.searchParams.set('seed', String(seed));
    history.replaceState(null, '', url);
    $('level').replaceChildren(new Option('All floors', 'all'), ...plan.levels.map((level, i) => new Option(level.name, plan.grid ? String(i + 1) : level.id)));
    showStage();
    renderOverview();
    renderChecks();
    renderCurve();
    renderRooms();
    renderRoom();
    renderLegend();
    resetWalk();
    if (isGrid()) {
      planView.setPlan(plan, mainRoute());
      if (view3d) {
        try { await view3d.setPlan(plan, purposes); }
        catch (error) { view3dError = `3D view could not build: ${error.message}`; console.error(error); }
      }
    } else routeView?.setPlan(plan);
    if (routeView && !isGrid()) routeView.loadAssets(plan).catch(() => {});
    if (id !== buildId) return;
    const want = params.get('room');
    if (want && plan.grid?.rooms.some(r => r.id === want)) { select(want, true); params.delete('room'); }
  } catch (error) {
    console.error(error);
    if (id === buildId) { $('name').textContent = 'Could not build'; $('summary').textContent = error.message; }
  } finally {
    if (id === buildId) { loading = false; $('busy').hidden = true; refreshWalk(); }
  }
}

/** The corridor tree from the start to the boss: the route a first run takes. */
function mainRoute() {
  const boss = plan.objectives.find(o => o.kind === 'boss');
  if (!boss) return [];
  const prev = new Map([[plan.start, null]]), queue = [plan.start];
  for (const id of queue) for (const link of plan.links.filter(l => !l.loop && !l.shortcut)) {
    const other = link.from === id ? link.to : link.to === id ? link.from : null;
    if (other && !prev.has(other)) { prev.set(other, id); queue.push(other); }
  }
  const path = [];
  for (let at = boss.area; at; at = prev.get(at)) path.unshift(at);
  return path;
}

// ------------------------------------------------------------ the stage
function showStage() {
  const grid = isGrid();
  $('view3d').hidden = !grid || viewMode !== '3d';
  $('plan').hidden = !grid || viewMode !== 'plan';
  $('route-view').hidden = grid;
  $('map-labels').hidden = grid || viewMode !== 'plan';
  $('cutaway').hidden = $('lighting').hidden = !grid || viewMode !== '3d';
  $('walk-btn').hidden = !grid || !view3d;
  if (walkOn) $('cutaway').hidden = true;
  $('legend').hidden = !grid;
  if (!grid) $('walk').open = true;
  for (const tab of document.querySelectorAll('[role="tab"]')) tab.setAttribute('aria-selected', String(tab.dataset.view === viewMode));
  if (grid && viewMode === 'plan') planView.draw();
}
function renderLegend() {
  if (!isGrid()) { $('legend').replaceChildren(); return; }
  const counts = {
    monsters: plan.encounters.reduce((s, p) => s + p.members.filter(m => !m.boss).length, 0),
    boss: plan.encounters.filter(p => p.kind === 'boss').length,
    loot: plan.loot.length, traps: plan.hazards.filter(h => !h.pit).length, lights: plan.lights.filter(l => l.kind !== 'sun').length,
    events: plan.events.length, objectives: plan.grid.features.filter(f => f.kind === 'lever' || f.kind === 'key').length,
    secrets: plan.secrets.length, props: plan.assets.filter(a => a.solid).length, route: mainRoute().length,
  };
  const layers = planView.layers();
  const chips = Object.entries(MARKS).filter(([kind]) => kind !== 'boss').map(([kind, mark]) => {
    const swatch = el('canvas', { width: 36, height: 36 });
    drawMark(swatch.getContext('2d'), kind, 18, 18, 30);
    const chip = el('button', { type: 'button', className: 'chip' }, swatch, mark.label, el('span', { className: 'count', textContent: fmt(counts[kind]) }));
    chip.setAttribute('aria-pressed', String(layers[kind]));
    chip.addEventListener('click', () => {
      const on = chip.getAttribute('aria-pressed') !== 'true';
      chip.setAttribute('aria-pressed', String(on));
      planView.setLayers({ [kind]: on });
      if (['monsters', 'traps', 'events', 'objectives'].includes(kind)) view3d?.setLayers({ [kind]: on });
    });
    return chip;
  });
  $('legend').replaceChildren(...chips);
}

// ------------------------------------------------------------ side panel
function renderOverview() {
  $('name').textContent = plan.name;
  $('summary').textContent = plan.summary ?? (plan.grid ? 'Oathwild\'s own layout and encounters, dressed by the kit.' : 'A two-tier outdoor route with lifts and a ferry.');
  if (!isGrid()) {
    $('stats').replaceChildren(...[['Areas', plan.areas.length], ['Routes', plan.links.length], ['Goals', plan.objectives.length], ['Scenery', plan.assets.length]]
      .map(([label, value]) => el('div', { className: 'stat' }, el('b', { textContent: fmt(value) }), el('span', { textContent: label }))));
    return;
  }
  const monsters = plan.encounters.reduce((s, p) => s + p.members.length, 0);
  const tiles = plan.grid.cells.filter(c => c === 1).length * 4;
  $('stats').replaceChildren(...[
    ['Floors', plan.levels.length], ['Rooms', plan.grid.rooms.length], ['Monsters', monsters], ['Packs', plan.encounters.length],
    ['Loot', plan.loot.length], ['Traps', plan.hazards.filter(h => !h.pit).length], ['Lights', plan.lights.filter(l => l.kind !== 'sun').length],
    ['Props', plan.assets.length], ['Secrets', plan.secrets.length], ['Shortcuts', plan.shortcuts.length], ['Floor m²', tiles], ['Events', plan.events.length],
  ].map(([label, value]) => el('div', { className: 'stat' }, el('b', { textContent: fmt(value) }), el('span', { textContent: label }))));
}

function renderChecks() {
  $('checks').replaceChildren(...report.checks.map(check => el('li', { className: check.ok ? 'pass' : 'fail' },
    el('span', { className: 'mark', textContent: check.ok ? '✓' : '!' }), el('span', { textContent: check.label }),
    el('span', { className: 'detail', textContent: check.ok ? check.detail : check.problems.map(p => p.replace(/[-_]/g, ' ')).join(' · ') }))));
}

function renderCurve() {
  const curve = report.curve;
  $('curve-card').hidden = !curve.length;
  if (!curve.length) return;
  const svg = $('curve'), W = 300, H = 90, pad = 14;
  const lo = Math.min(...curve.map(c => c.level)) - 1, hi = Math.max(...curve.map(c => c.level)) + 1;
  const x = i => pad + (W - pad * 2) * (curve.length === 1 ? 0.5 : i / (curve.length - 1));
  const y = level => H - pad - (H - pad * 2) * (level - lo) / Math.max(1, hi - lo);
  const ns = 'http://www.w3.org/2000/svg';
  const node = (tag, attrs) => { const n = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  const kids = [];
  for (let level = lo + 1; level < hi; level++) kids.push(node('line', { x1: pad, x2: W - pad, y1: y(level), y2: y(level), stroke: '#2e3732', 'stroke-width': 1 }));
  kids.push(node('polyline', { points: curve.map((c, i) => `${x(i)},${y(c.level)}`).join(' '), fill: 'none', stroke: '#e9bc72', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
  curve.forEach((c, i) => {
    const dot = node('circle', { cx: x(i), cy: y(c.level), r: i === curve.length - 1 ? 6 : 4, fill: i === curve.length - 1 ? '#ff4d5e' : '#f6d9a0' });
    kids.push(dot);
    const label = node('text', { x: x(i), y: y(c.level) - 9, 'text-anchor': 'middle', 'font-size': 11, fill: '#d9d0bd' });
    label.textContent = String(c.level);
    kids.push(label);
  });
  svg.replaceChildren(...kids);
  $('curve-note').textContent = `${curve.length} fights on the way: level ${curve[0].level} at ${curve[0].name}, level ${curve.at(-1).level} at ${curve.at(-1).name}.`;
}

function renderRooms() {
  $('rooms-card').hidden = !isGrid();
  if (!isGrid()) return;
  const groups = plan.levels.map((level, i) => {
    const rooms = plan.grid.rooms.filter(r => r.level === i + 1);
    return el('div', { className: 'floor-group' }, el('div', { className: 'floor-name', textContent: level.name }),
      rooms.map(room => {
        const info = plan.rooms.find(r => r.id === room.id);
        const packs = plan.encounters.filter(p => p.area === room.id && !p.corridor);
        const loot = plan.loot.filter(l => l.area === room.id).length;
        const btn = el('button', { type: 'button', className: 'room-btn' },
          el('span', { className: 'dot', style: `background:${PURPOSE_HUE[room.purpose] ?? '#666'}` }),
          el('span', {}, info.name, el('span', { className: 'sub', textContent: `${purposes.purposes[info.purpose]?.label ?? 'Room'}${room.boss ? ' · boss' : ''}` })),
          el('span', { className: 'tags', textContent: `${packs.length ? `${fmt(packs.reduce((s, p) => s + p.members.length, 0))} foes` : 'quiet'} · ${fmt(loot)} loot` }));
        btn.dataset.room = room.id;
        btn.addEventListener('click', () => select(room.id, true));
        return btn;
      }));
  });
  $('rooms').replaceChildren(...groups);
}

function select(id, fly) {
  selected = id;
  for (const btn of document.querySelectorAll('.room-btn')) btn.setAttribute('aria-current', String(btn.dataset.room === id));
  renderRoom();
  planView?.select(id);
  if (fly) view3d?.focus(id);
  if (matchMedia('(max-width: 900px)').matches && fly) $('room-card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function renderRoom() {
  const card = $('room-card');
  if (!selected || !isGrid()) { card.hidden = true; return; }
  card.hidden = false;
  const room = plan.grid.rooms.find(r => r.id === selected), info = plan.rooms.find(r => r.id === selected);
  const K = purposes.purposes[info.purpose];
  const [x0, z0, x1, z1] = room.rect;
  $('room-name').textContent = info.name;
  const floor = plan.levels[room.level - 1]?.name;
  $('room-meta').textContent = `${K.label} · ${CONDITION[info.condition] ?? 'Kept'} · ${fmt(x1 - x0)} × ${fmt(z1 - z0)} m · ceiling ${fmt(room.ceiling, { decimals: 0 })} m · ${floor}`;
  const body = [];
  const packs = plan.encounters.filter(p => p.area === selected && !p.corridor);
  if (packs.length) {
    body.push(el('h4', { textContent: 'Who lives here' }));
    body.push(el('ul', { className: 'list' }, packs.map(pack => el('li', {},
      el('div', { className: 'tagline' }, pack.members.map(m => el('span', {},
        el('span', { className: 'role', style: `background:${ROLE_COLOR[m.role]}`, textContent: ROLE_LABEL[m.role] ?? 'Fighter' }),
        `${m.name ?? monsterName(m.monster)} · level ${m.level}`)) ),
      el('small', { textContent: `${pack.kind === 'boss' ? 'Boss fight' : pack.kind === 'named' ? 'Named elite' : pack.kind === 'ambush' ? 'Ambush: hidden until you come within 6 m' : 'Pack'} · threat ${fmt(pack.threat, { decimals: 1 })}` })))));
  } else body.push(el('p', { className: 'muted', textContent: 'No one lives here.' }));
  const loot = plan.loot.filter(l => l.area === selected);
  if (loot.length) {
    body.push(el('h4', { textContent: 'Loot' }));
    body.push(el('ul', { className: 'list' }, loot.map(item => el('li', {}, `${purposes.loot[item.kind]?.label ?? 'Chest'} `,
      el('span', { className: `tier tier-${item.tier}`, textContent: TIER[item.tier] }), item.hidden ? el('small', { textContent: 'Hidden: found by searching' }) : null))));
  }
  const hazards = plan.hazards.filter(h => h.area === selected && !h.corridor);
  if (hazards.length) {
    body.push(el('h4', { textContent: 'Traps and hazards' }));
    body.push(el('ul', { className: 'list' }, hazards.map(h => el('li', {}, purposes.traps[h.kind]?.label ?? { lava: 'Lava', 'deep-water': 'Deep water', chasm: 'Chasm' }[h.kind] ?? 'Hazard',
      el('small', { textContent: `Tell: ${h.tell}` })))));
  }
  const events = plan.events.filter(e => e.area === selected);
  if (events.length) {
    body.push(el('h4', { textContent: 'Boss fight anchors' }));
    body.push(el('ul', { className: 'list' }, events.map(e => el('li', {}, { perch: 'Perch', landing: 'Landing spot', 'breath-lane': 'Breath lane', collapse: 'Ceiling collapse', 'entry-seal': 'Entry seal', reinforcements: 'Reinforcements', 'phase-two': 'Phase two' }[e.kind] ?? 'Event',
      el('small', { textContent: e.note })))));
  }
  const objectives = plan.objectives.filter(o => o.area === selected && o.kind !== 'boss');
  if (objectives.length) {
    body.push(el('h4', { textContent: 'Objectives' }));
    body.push(el('ul', { className: 'list' }, objectives.map(o => el('li', {}, o.name, o.optional ? el('small', { textContent: 'Optional' }) : null))));
  }
  const props = plan.assets.filter(a => a.area === selected && !a.corridor);
  const tally = new Map();
  for (const a of props) { const label = purposes.catalog[a.kind]?.label ?? 'Prop'; tally.set(label, (tally.get(label) ?? 0) + 1); }
  const lights = plan.lights.filter(l => l.area === selected && !l.corridor && l.kind !== 'sun');
  body.push(el('h4', { textContent: `Dressing · ${fmt(props.length)} pieces, ${fmt(lights.length)} lights` }));
  body.push(el('div', { className: 'tagline' }, [...tally].map(([label, n]) => el('span', { className: 'tag', textContent: n > 1 ? `${label} × ${n}` : label }))));
  $('room-body').replaceChildren(...body);
}

// ------------------------------------------------------------ walk the route (the reference session)
function resetWalk() {
  session = createSession(plan);
  session.state.jump = $('jump').checked;
  notice = '';
  refreshWalk();
}
const bossAt = area => plan.objectives.find(objective => objective.area === area && objective.kind === 'boss')?.id;
function refreshWalk() {
  if (!session) return;
  const { state } = session;
  const area = areaMap.get(state.area);
  $('place').textContent = area.name;
  $('status').textContent = loading ? 'Building…' : state.finished ? 'Route complete.' :
    state.travel ? (platformModes.has(state.travel.link.mode) && !state.travel.boarded
      ? 'Waiting for the platform.' : `Travelling to ${areaMap.get(state.travel.to).name}.`) :
    state.duel ? `Your resolve ${state.duel.health}/3 · Opponent ${state.duel.enemy}/3. ${state.duel.opening ? 'You have an opening.' : 'The opponent is ready to counter.'}` :
    notice || view3dError || plan.levels.find(level => level.id === area.level)?.name || '';
  const locked = loading || state.travel || state.duel || state.finished;
  $('jump').disabled = Boolean(locked);
  $('reset').disabled = loading;
  $('export').disabled = loading;
  const names = ids => ids.filter(id => !state.done.has(id)).map(id => plan.objectives.find(objective => objective.id === id).name);
  const actions = [];
  if (state.duel) {
    for (const [label, action] of [['Guard', 'guard'], ['Strike', 'strike']]) {
      actions.push(button(label, () => {
        session.fight(action);
        if (!state.duel && !state.done.has(bossAt(area.id))) notice = 'The opponent won. Challenge again when ready.';
        refreshWalk();
      }));
    }
  } else if (!locked) {
    for (const objective of plan.objectives.filter(item => item.area === area.id && !state.done.has(item.id))) {
      actions.push(button(objective.name, () => { session.interact(objective.id); notice = ''; refreshWalk(); }, names(objective.requires ?? []).join(', ')));
    }
    if (area.id === plan.exit) actions.push(button('Finish route', () => { session.finish(); refreshWalk(); }, names(plan.completion ?? []).join(', ')));
  }
  $('actions').replaceChildren(...(actions.length ? actions : [el('p', { className: 'muted', textContent: 'Nothing to do here.' })]));
  $('routes').replaceChildren(...session.exits().map(({ link, to }) => {
    const available = canUse(link, state.done, session.options());
    const reason = locked ? 'Busy' : !available ? (link.mode === 'jump' && !state.jump ? 'Jumping is off' : names(link.requires ?? []).join(', ')) : '';
    return button(`${areaMap.get(to).name} (${link.mode.replace('-', ' ')})`, () => { notice = ''; session.take(link.id); refreshWalk(); }, reason);
  }));
  $('objectives').replaceChildren(...plan.objectives.map(objective => {
    const item = el('li', { textContent: `${state.done.has(objective.id) ? '✓ ' : ''}${objective.name} · ${areaMap.get(objective.area).name}${objective.optional ? ' (optional)' : ''}` });
    item.dataset.done = String(state.done.has(objective.id));
    return item;
  }));
}

// ------------------------------------------------------------ wiring
$('controls').addEventListener('submit', event => { event.preventDefault(); void generate(); });
$('site').addEventListener('change', () => $('controls').requestSubmit());
$('reroll').addEventListener('click', () => { $('seed').value = String(Math.floor(Math.random() * 100000)); $('controls').requestSubmit(); });
$('reset').addEventListener('click', resetWalk);
$('jump').addEventListener('change', () => { if (session) session.state.jump = $('jump').checked; refreshWalk(); });
$('level').addEventListener('change', () => {
  const value = $('level').value;
  if (isGrid()) { view3d?.setLevel(value); planView.setLevel(value); }
});
for (const tab of document.querySelectorAll('[role="tab"]')) tab.addEventListener('click', () => {
  viewMode = tab.dataset.view;
  if (viewMode !== '3d' && walkOn) setWalk(false);
  const url = new URL(location.href); url.searchParams.set('view', viewMode); history.replaceState(null, '', url);
  showStage();
  if (viewMode === 'plan' && isGrid()) planView.fit();
});
$('cutaway').addEventListener('click', () => { const on = $('cutaway').getAttribute('aria-pressed') !== 'true'; $('cutaway').setAttribute('aria-pressed', String(on)); view3d?.setCutaway(on); });
$('lighting').addEventListener('click', () => { const on = $('lighting').getAttribute('aria-pressed') !== 'true'; $('lighting').setAttribute('aria-pressed', String(on)); view3d?.setLighting(on ? 'day' : 'torch'); });
$('frame').addEventListener('click', () => { if (viewMode === 'plan') planView.fit(); else view3d?.frameAll(); });
$('room-close').addEventListener('click', () => { selected = null; renderRoom(); planView.select(null); for (const b of document.querySelectorAll('.room-btn')) b.setAttribute('aria-current', 'false'); });
$('export').addEventListener('click', () => {
  if (!plan) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(compactPlan(plan))], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: `${plan.id}-${plan.seed}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
addEventListener('resize', () => { if (viewMode === 'plan' && isGrid()) planView.draw(); });

planView = createPlanView($('plan'), { onPick: id => select(id, false) });
const phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
try {
  const { createDungeonView } = await import('./view3d.js');
  view3d = createDungeonView($('view3d'), { onPick: id => select(id, false), quality: phone ? 'low' : 'medium' });
} catch (error) { view3dError = '3D view unavailable on this device. The plan, rooms and checks still work.'; console.warn(error); viewMode = 'plan'; }
if (view3d) walkInput = createWalkInput({ canvas: $('view3d'), host: document.querySelector('.canvas-wrap'), onLeave: () => { void setWalk(false); }, onDevice: d => { $('walk-hint').textContent = walkHint(d); if (walkOn) walkInput.showTouch(d === 'touch' || matchMedia('(pointer: coarse)').matches); hudText = null; } });
// a controller walks the page's menus too (UI Kit); while walking the pad is the walker's
currentHeader()?.padBusy(() => walkOn);   // (the shared tool header runs UI Kit's pad navigation over the whole page, header included)
try {
  const { createView } = await import('./view.js');
  routeView = createView($('route-view'), $('map-labels'));
} catch { /* the route controls work without WebGL */ }

// ------------------------------------------------------------ free walk (js/freewalk.js + js/walkinput.js)
async function setWalk(on) {
  if (on === walkOn || !view3d) return;
  if (on) {
    if (!isGrid() || loading) return;
    if (viewMode !== '3d') { viewMode = '3d'; showStage(); }
    walkOn = true;
    if (!(await view3d.startWalk(selected))) { walkOn = false; return; }
  } else { walkOn = false; view3d.stopWalk(); }
  walkInput.enable(walkOn);
  $('walk-btn').setAttribute('aria-pressed', String(walkOn));
  $('walk-btn').textContent = walkOn ? 'Stop walking' : 'Walk';
  $('walk-hud').hidden = true; hudText = null;
  $('walk-hint').hidden = !walkOn;
  $('walk-hint').textContent = walkHint(walkInput.device);
  showStage();
  if (walkOn) $('view3d').scrollIntoView?.({ block: 'nearest' });
}
function walkHud() {
  const w = view3d.walker();
  const text = w?.prompt ? (w.prompt.can ? `${{ keys: 'E', pad: 'A', touch: 'Use' }[walkInput.device]}: ${w.prompt.label}` : w.prompt.label) : '';
  if (text === hudText) return;
  hudText = text;
  $('walk-hud').hidden = !text;
  $('walk-prompt').textContent = text;
  $('walk-hud').dataset.can = String(!!w?.prompt?.can);
}
$('walk-btn').addEventListener('click', () => { void setWalk(!walkOn); });

let previous = performance.now();
function frame(now = performance.now()) {
  const dt = (now - previous) / 1000;
  previous = now;
  if (session && !loading) {
    const state = session.state, travel = state.travel, boarded = travel?.boarded;
    session.tick(dt);
    if (state.travel !== travel || travel?.boarded !== boarded) refreshWalk();
  }
  if (plan && !loading) {
    if (isGrid() && viewMode === '3d') {
      if (walkOn) view3d.walkInput(walkInput.read(dt));
      view3d?.render($('walk').open && !walkOn ? session : null);
      if (walkOn) walkHud();
    }
    else if (!isGrid()) routeView?.render(session, viewMode === 'plan' ? 'map' : 'follow', $('level').value);
  }
  requestAnimationFrame(frame);
}
window.dungeonKit = { get plan() { return plan; }, get view() { return view3d; }, get walking() { return walkOn; }, setWalk, get report() { return report; }, get stats() { return view3d?.stats; }, planPoint: (x, z) => planView.screenOf(x, z) };
void generate();
requestAnimationFrame(frame);
