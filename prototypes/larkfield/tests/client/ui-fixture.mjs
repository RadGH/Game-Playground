// Shared loader for the UI tests (helper C): the data files the screens read + the mock snapshot folded into UI state.
import { readFileSync, existsSync } from 'node:fs';
import { createUiState } from '../../js/client/ui/state.js';
import { setNames } from '../../js/client/ui/names.js';

const D = new URL('../../data/', import.meta.url);
const read = f => JSON.parse(readFileSync(new URL(f, D), 'utf8'));
export const DATA_FILES = ['items', 'crops', 'people', 'skills', 'shops', 'weather-words', 'tuning', 'schedules', 'tools', 'festivals', 'changelog', 'recipes',
  'farm-level', 'milestones', 'animals', 'buildings', 'pets', 'fish', 'forage', 'trees', 'projects', 'relations'];
export function loadData() {
  const data = {};
  for (const f of DATA_FILES) if (existsSync(new URL(f + '.json', D))) data[f] = read(f + '.json');
  setNames(data);
  return data;
}
export const MOCK = JSON.parse(readFileSync(new URL('../fixtures/mock-state.json', import.meta.url), 'utf8'));
export function mockState() { return createUiState().feedAll(MOCK.messages); }
export const ids = obj => Object.keys(obj || {}).filter(k => !k.startsWith('_'));
