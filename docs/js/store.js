// Persistencia en localStorage + copia de seguridad.
import { DEFAULT_SETTINGS } from './plan.js';
import { mondayOf, todayISO } from './logic.js';

const KEY = 'hipertrofia.v1';

export function defaults() {
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS, startDate: mondayOf(todayISO()) },
    sessions: [],
    draft: null,
    rests: {},
    weights: [],
    measures: [],
    tests: [],
    nutrition: {},
    water: {},
    sleep: {},
    weekly: {},
    schedule: {},
    customFoods: [],
    evaluations: [],
    evalDraft: null,
  };
}

/** Completa claves faltantes para que datos viejos o importados sigan funcionando. */
export function migrate(data) {
  const base = defaults();
  if (!data || typeof data !== 'object') return base;
  const out = { ...base, ...data };
  out.settings = { ...base.settings, ...(data.settings || {}) };
  for (const k of ['sessions', 'weights', 'measures', 'tests', 'customFoods', 'evaluations']) if (!Array.isArray(out[k])) out[k] = [];
  for (const k of ['rests', 'nutrition', 'water', 'sleep', 'weekly', 'schedule']) if (!out[k] || typeof out[k] !== 'object') out[k] = {};
  if (out.settings.onboarded === undefined) out.settings.onboarded = out.sessions.length > 0 || out.weights.length > 0;
  if (!out.settings.plates) out.settings.plates = base.settings.plates;
  out.version = 1;
  return out;
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? migrate(JSON.parse(raw)) : defaults();
  } catch {
    return defaults();
  }
}

export function save(db) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    return true;
  } catch {
    return false;
  }
}

export function clearAll() {
  try { localStorage.removeItem(KEY); } catch { /* sin acceso */ }
}

/** Pide al navegador que no borre los datos automáticamente. */
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) await navigator.storage.persist();
  } catch { /* opcional */ }
}
