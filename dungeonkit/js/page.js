import { adaptCatacombs } from './catacombs.js';
import { buildSite, canUse } from './plan.js';
import { createSession, platformModes } from './session.js';
import { createView } from './view.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
if (['bandit-camp', 'catacombs'].includes(params.get('site'))) $('site').value = params.get('site');
if (/^\d+$/.test(params.get('seed') ?? '')) $('seed').value = params.get('seed');
const data = {
  'bandit-camp': new URL('../data/bandit-camp.json', import.meta.url),
  catacombs: new URL('../../prototypes/oathwild/data/dungeons/catacombs.json', import.meta.url),
};
const cached = new Map();
let view, session, plan, areaMap, buildId = 0, loading = false, assetsError = '', notice = '';

function button(label, action, reason = '') {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = reason ? `${label} · ${reason}` : label;
  element.disabled = Boolean(reason);
  element.addEventListener('click', action);
  return element;
}

function refresh() {
  if (!session) return;
  const { state } = session;
  const area = areaMap.get(state.area);
  $('place').textContent = area.name;
  $('status').textContent = loading ? 'Building site…' : state.finished ? 'Route complete.' :
    state.travel ? (platformModes.has(state.travel.link.mode) && !state.travel.boarded
      ? 'Waiting for the platform.' : `Travelling to ${areaMap.get(state.travel.to).name}.`) :
    state.duel ? `Your resolve ${state.duel.health}/3 · Opponent ${state.duel.enemy}/3. ${state.duel.opening ?
      'You have an opening.' : 'The opponent is ready to counter.'}` :
    notice || assetsError || plan.levels.find(level => level.id === area.level).name;
  const locked = loading || state.travel || state.duel || state.finished;
  $('jump').disabled = Boolean(locked);
  $('reset').disabled = loading;
  $('export').disabled = loading;
  const names = ids => ids.filter(id => !state.done.has(id))
    .map(id => plan.objectives.find(objective => objective.id === id).name);
  const actions = [];
  if (state.duel) {
    for (const [label, action] of [['Guard', 'guard'], ['Strike', 'strike']]) {
      actions.push(button(label, () => {
        session.fight(action);
        if (!state.duel && !state.done.has(bossAt(area.id))) notice = 'The opponent won. Challenge again when ready.';
        refresh();
      }, loading ? 'Building' : ''));
    }
  } else if (!locked) {
    for (const objective of plan.objectives.filter(item => item.area === area.id && !state.done.has(item.id))) {
      actions.push(button(objective.name, () => {
        session.interact(objective.id);
        notice = '';
        refresh();
      }, names(objective.requires ?? []).join(', ')));
    }
    if (area.id === plan.exit) {
      actions.push(button('Finish route', () => { session.finish(); refresh(); }, names(plan.completion ?? []).join(', ')));
    }
  }
  $('actions').replaceChildren(...(actions.length ? actions : [document.createTextNode('No actions here.')]));
  $('routes').replaceChildren(...session.exits().map(({ link, to }) => {
    const available = canUse(link, state.done, session.options());
    const reason = locked ? 'Unavailable' : !available
      ? (link.mode === 'jump' && !state.jump ? 'Jumping disabled' : names(link.requires ?? []).join(', ')) : '';
    const mode = link.mode.replace('-', ' ');
    return button(`${areaMap.get(to).name} (${mode})`, () => {
      notice = '';
      session.take(link.id);
      refresh();
    }, reason);
  }));
  $('objectives').replaceChildren(...plan.objectives.map(objective => {
    const item = document.createElement('li');
    item.dataset.done = String(state.done.has(objective.id));
    item.textContent = `${state.done.has(objective.id) ? '✓ ' : ''}${objective.name} · ${areaMap.get(objective.area).name}`;
    return item;
  }));
}

const bossAt = area => plan.objectives.find(objective => objective.area === area && objective.kind === 'boss')?.id;

async function generate() {
  const id = ++buildId;
  const site = $('site').value;
  const seed = $('seed').valueAsNumber;
  loading = true;
  refresh();
  $('status').textContent = 'Building site…';
  try {
    if (!cached.has(site)) {
      const response = await fetch(data[site]);
      if (!response.ok) throw new Error(`Site data returned HTTP ${response.status}`);
      cached.set(site, await response.json());
    }
    if (id !== buildId) return;
    const brief = cached.get(site);
    const next = site === 'catacombs' ? adaptCatacombs(brief, seed) : buildSite(brief, seed);
    plan = next;
    areaMap = new Map(plan.areas.map(area => [area.id, area]));
    view?.setPlan(plan);
    $('level').replaceChildren(new Option('All floors', 'all'),
      ...plan.levels.map(level => new Option(level.name, level.id)));
    $('level').disabled = $('camera').value !== 'map';
    const url = new URL(location.href);
    url.searchParams.set('site', site);
    url.searchParams.set('seed', String(seed));
    history.replaceState(null, '', url);
    assetsError = view ? '' : '3D preview unavailable. Routes and objectives still work.';
    loading = false;
    reset();
    view?.loadAssets(next).catch(error => {
      if (id !== buildId) return;
      assetsError = `Some scenery could not load. ${error.message}`;
      refresh();
    });
  } catch (error) {
    if (id !== buildId) return;
    loading = false;
    refresh();
    $('status').textContent = error.message;
  }
}

function reset() {
  if (!plan) return;
  session = createSession(plan);
  session.state.jump = $('jump').checked;
  notice = '';
  refresh();
}

$('controls').addEventListener('submit', event => {
  event.preventDefault();
  void generate();
});
$('site').addEventListener('change', () => $('controls').requestSubmit());
$('reset').addEventListener('click', reset);
$('jump').addEventListener('change', () => {
  if (session) session.state.jump = $('jump').checked;
  refresh();
});
$('camera').addEventListener('change', () => {
  $('level').disabled = $('camera').value !== 'map';
});
$('export').addEventListener('click', () => {
  if (!plan) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: `${plan.id}-${plan.seed}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

try { view = createView($('view'), $('map-labels')); } catch { /* The route controls work without WebGL. */ }
let previous = performance.now();
function frame(now) {
  if (session) {
    const state = session.state;
    const travel = state.travel, boarded = travel?.boarded;
    if (!loading) session.tick((now - previous) / 1000);
    if (state.travel !== travel || travel?.boarded !== boarded) refresh();
    view?.render(session, $('camera').value, $('level').value);
  }
  previous = now;
  requestAnimationFrame(frame);
}
void generate();
requestAnimationFrame(frame);
