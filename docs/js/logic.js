// Lógica pura (sin DOM): fechas, calendario, etapas, progresión y estadísticas.
// Se puede probar con `node --test tests/`.
import { PHASES, TOTAL_WEEKS, MAX_LOAD_KG } from './plan.js';

// ---------- Fechas (siempre en hora local, formato YYYY-MM-DD) ----------
export function toISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export function parseISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function todayISO() { return toISO(new Date()); }
export function addDays(s, n) {
  const d = parseISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
export function daysBetween(a, b) {
  return Math.round((parseISO(b) - parseISO(a)) / 86400000);
}
/** 0 = lunes … 6 = domingo */
export function dayIndex(s) { return (parseISO(s).getDay() + 6) % 7; }
export function mondayOf(s) { return addDays(s, -dayIndex(s)); }

const DAY_NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export function dayName(s) { return DAY_NAMES[dayIndex(s)]; }
export function shortDate(s) {
  const d = parseISO(s);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
export function longDate(s) { return `${dayName(s)} ${shortDate(s)}`; }

// ---------- Calendario del plan ----------
export const TRAINING_DAYS = [0, 2, 5]; // lunes, miércoles, sábado

/** Semana del plan (1, 2, …) para una fecha. 0 si es antes del inicio. */
export function weekNumber(startDate, date) {
  const diff = daysBetween(mondayOf(startDate), date);
  return diff < 0 ? 0 : Math.floor(diff / 7) + 1;
}
export function weekStart(startDate, week) {
  return addDays(mondayOf(startDate), (week - 1) * 7);
}

/** Rutina prevista ('A' | 'B') o null. Semanas impares: A-B-A; pares: B-A-B. */
export function scheduledRoutine(startDate, date) {
  const w = weekNumber(startDate, date);
  if (w < 1) return null;
  const di = dayIndex(date);
  if (!TRAINING_DAYS.includes(di)) return null;
  const odd = w % 2 === 1;
  if (di === 2) return odd ? 'B' : 'A';
  return odd ? 'A' : 'B';
}

/** 'A' | 'B' | 'walk' (martes/viernes) | 'rest' (jueves/domingo) | 'before' */
export function dayPlan(startDate, date) {
  if (weekNumber(startDate, date) < 1) return 'before';
  const r = scheduledRoutine(startDate, date);
  if (r) return r;
  const di = dayIndex(date);
  return di === 1 || di === 4 ? 'walk' : 'rest';
}

export function phaseFor(week) {
  if (week < 1) return { name: 'Antes de empezar', focus: 'El plan todavía no comenzó.', from: 0, to: 0 };
  if (week > TOTAL_WEEKS) {
    return { name: 'Ciclo completado', focus: 'Revisá resultados y planificá el siguiente bloque.', from: 13, to: 13 };
  }
  return PHASES.find((p) => week >= p.from && week <= p.to);
}
export function isReviewWeek(week) { return week > 0 && week % 4 === 0; }

// ---------- Sesiones y progresión ----------
export function lastExerciseLog(sessions, exerciseId, beforeDate = '9999-99-99', excludeId = null) {
  const sorted = [...sessions]
    .filter((s) => s.date <= beforeDate && s.id !== excludeId)
    .sort((a, b) => (a.date === b.date ? (a.createdAt || 0) - (b.createdAt || 0) : a.date < b.date ? -1 : 1));
  for (let i = sorted.length - 1; i >= 0; i--) {
    const ex = sorted[i].exercises.find((e) => e.id === exerciseId && e.sets.some((st) => st.reps > 0));
    if (ex) return { ...ex, date: sorted[i].date };
  }
  return null;
}

/**
 * Sugerencia de progresión doble a partir del último registro.
 * Devuelve { level: 'start'|'up'|'add'|'hold', text }.
 */
export function progressionAdvice(ex, last) {
  if (!last) {
    const start = ex.loaded ? ' Elegí una carga que deje 2–3 repeticiones en reserva.' : '';
    return { level: 'start', text: `Primera vez: empezá en la parte baja del rango (${ex.repMin}).${start}` };
  }
  const done = last.sets.filter((s) => s.reps > 0);
  const planned = last.plannedSets || ex.sets;
  const allTop = done.length >= planned && done.every((s) => s.reps >= ex.repMax);
  const anyLow = done.some((s) => s.reps < ex.repMin);
  const load = Number(last.load) || 0;

  if (allTop) {
    if (ex.loaded && load < MAX_LOAD_KG) {
      return { level: 'up', text: `Máximo en todas las series: subí ligeramente la carga (siguiente disco, máx. ${MAX_LOAD_KG} kg) y volvé a la parte baja del rango.` };
    }
    if (ex.loaded) {
      return { level: 'up', text: `Ya usás los ${MAX_LOAD_KG} kg: progresá con ${ex.harder}.` };
    }
    return { level: 'up', text: `Objetivo cumplido: probá ${ex.harder}.` };
  }
  if (anyLow) {
    return { level: 'hold', text: 'Alguna serie quedó bajo el rango: mantené la dificultad y priorizá técnica. Si se repite, reducila un poco.' };
  }
  return { level: 'add', text: 'Misma carga: intentá sumar 1 repetición en alguna serie con buena técnica.' };
}

export function totalReps(ex) { return ex.sets.reduce((a, s) => a + (Number(s.reps) || 0), 0); }

/** Serie de puntos de un ejercicio a lo largo del tiempo. */
export function exerciseHistory(sessions, exerciseId) {
  return [...sessions]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((s) => {
      const ex = s.exercises.find((e) => e.id === exerciseId);
      if (!ex || !ex.sets.some((st) => st.reps > 0)) return null;
      return { date: s.date, load: Number(ex.load) || 0, reps: ex.sets.map((st) => st.reps), total: totalReps(ex), variant: ex.variant || '' };
    })
    .filter(Boolean);
}

// ---------- Peso corporal ----------
export function avg(nums) {
  const v = nums.filter((n) => typeof n === 'number' && !Number.isNaN(n));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

/** Promedios por semana calendario (lunes). [{ monday, avg, n }] ordenado. */
export function weeklyWeightAverages(weights) {
  const groups = {};
  for (const w of weights) (groups[mondayOf(w.date)] ||= []).push(w.kg);
  return Object.keys(groups).sort().map((monday) => ({ monday, avg: avg(groups[monday]), n: groups[monday].length }));
}

/**
 * Ritmo de cambio y sugerencia calórica según el plan:
 * objetivo +0,1–0,25 kg/semana; sin subida en 2–3 semanas → +100–150 kcal.
 */
export function weightAdvice(weights, today = todayISO()) {
  const thisMonday = mondayOf(today);
  // Semanas completas (excluye la semana en curso) con al menos 2 pesajes.
  const weeks = weeklyWeightAverages(weights).filter((w) => w.monday < thisMonday && w.n >= 2);
  if (weeks.length < 3) {
    return { rate: null, level: 'wait', text: 'Hacen falta 3 semanas con al menos 2 pesajes cada una para evaluar la tendencia. Pesate 3–4 mañanas por semana.' };
  }
  const recent = weeks.slice(-3);
  const span = daysBetween(recent[0].monday, recent[2].monday) / 7;
  const rate = (recent[2].avg - recent[0].avg) / span;
  const r = rate.toFixed(2).replace('.', ',');
  if (rate < 0.1) return { rate, level: 'up', text: `Ritmo: ${r} kg/semana. Está por debajo de 0,1: agregá unas 100–150 kcal diarias y reevaluá en 2–3 semanas.` };
  if (rate > 0.3) return { rate, level: 'down', text: `Ritmo: ${r} kg/semana. Es rápido: si también sube mucho la cintura, reducí unas 100–150 kcal.` };
  return { rate, level: 'ok', text: `Ritmo: ${r} kg/semana. Dentro del objetivo (0,1–0,25): mantené las calorías.` };
}

// ---------- Nutrición ----------
export function dayTotals(entries = []) {
  return entries.reduce(
    (t, e) => ({ kcal: t.kcal + (Number(e.kcal) || 0), protein: t.protein + (Number(e.protein) || 0), fat: t.fat + (Number(e.fat) || 0) }),
    { kcal: 0, protein: 0, fat: 0 },
  );
}

// ---------- Resumen semanal ----------
export function weekDates(startDate, week) {
  const mon = weekStart(startDate, week);
  return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
}

export function weekStats(db, week) {
  const dates = weekDates(db.settings.startDate, week);
  const inWeek = (d) => dates.includes(d);
  const sessions = db.sessions.filter((s) => inWeek(s.date));
  const weights = db.weights.filter((w) => inWeek(w.date));
  const sleeps = dates.map((d) => db.sleep[d]).filter((h) => typeof h === 'number');
  const foodDays = dates.filter((d) => (db.nutrition[d] || []).length);
  const totals = foodDays.map((d) => dayTotals(db.nutrition[d]));
  return {
    dates,
    sessions,
    sessionsDone: sessions.length,
    weighIns: weights.length,
    avgWeight: avg(weights.map((w) => w.kg)),
    avgSleep: avg(sleeps),
    sleepDays: sleeps.length,
    foodDays: foodDays.length,
    proteinDays: totals.filter((t) => t.protein >= db.settings.proteinMin).length,
    avgKcal: avg(totals.map((t) => t.kcal)),
    avgProtein: avg(totals.map((t) => t.protein)),
  };
}

export function fmt(n, dec = 1) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return Number(n).toFixed(dec).replace('.', ',');
}
export function parseNum(v) {
  if (v === null || v === undefined) return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isNaN(n) ? null : n;
}
