// Lógica pura (sin DOM): fechas, calendario, etapas, progresión y estadísticas.
// Se puede probar con `node --test tests/`.
import { PHASES, TOTAL_WEEKS, MAX_LOAD_KG, EVAL_STAGES, EXERCISES } from './plan.js';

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

// Semanas reorganizadas por el usuario: { [semana]: [índices de día] } (0 = lunes).
let SCHEDULE_OVERRIDES = {};
export function setScheduleOverrides(o) { SCHEDULE_OVERRIDES = o || {}; }
export function trainingDaysForWeek(week) { return SCHEDULE_OVERRIDES[week] || TRAINING_DAYS; }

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
  const pos = trainingDaysForWeek(w).indexOf(dayIndex(date));
  if (pos < 0) return null;
  const pattern = w % 2 === 1 ? ['A', 'B', 'A'] : ['B', 'A', 'B'];
  return pattern[pos] || null;
}

/**
 * Propuesta para entrenar hoy en un día de descanso: conserva las sesiones ya hechas esta semana
 * y reparte las restantes desde hoy dejando un día de descanso entre sesiones.
 * Devuelve { week, days } o null si no corresponde (hoy ya toca, ya entrenó hoy o ayer).
 */
export function shiftProposal(db, today = todayISO()) {
  const start = db.settings.startDate;
  const w = weekNumber(start, today);
  if (w < 1 || scheduledRoutine(start, today)) return null;
  const has = (d) => db.sessions.some((s) => s.date === d);
  if (has(today) || has(addDays(today, -1))) return null;
  const t = dayIndex(today);
  const dates = weekDates(start, w);
  const days = dates.map((d, i) => (i < t && has(d) ? i : -1)).filter((i) => i >= 0);
  if (days.length >= 3) return null;
  for (let d = t; d <= 6 && days.length < 3; d += 2) days.push(d);
  return { week: w, days };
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
export function progressionAdvice(ex, last, loads = null) {
  if (!last) {
    const start = ex.loaded ? ` Carga sugerida: ${ex.startLoad ? `${ex.startLoad} kg` : 'la que deje 2–3 repeticiones en reserva'}; ajustala si hace falta.` : '';
    return { level: 'start', text: `Primera vez: empezá en la parte baja del rango (${ex.repMin}).${start}` };
  }
  const done = last.sets.filter((s) => s.reps > 0);
  const planned = last.plannedSets || ex.sets;
  const allTop = done.length >= planned && done.every((s) => s.reps >= ex.repMax);
  const anyLow = done.some((s) => s.reps < ex.repMin);
  const load = Number(last.load) || 0;

  if (allTop && (last.technique === 'partial' || last.technique === 'bad')) {
    return { level: 'hold', text: `Llegaste al máximo, pero marcaste la técnica como «a mejorar». Repetí ${planned} × ${ex.repMax} con ejecución limpia antes de subir la dificultad.` };
  }
  if (allTop) {
    if (ex.loaded && loads && loads.size > 1) {
      const next = nextLoad(load, loads);
      if (next !== null) {
        const fallback = next - load >= 10 ? ` Si con ${fmt(next, next % 1 ? 1 : 0)} kg no llegás a ${ex.repMin} limpias, volvé a ${fmt(load, load % 1 ? 1 : 0)} kg con ${ex.harder}.` : '';
        return { level: 'up', nextLoad: next, text: `Máximo en todas las series: subí a ${fmt(next, next % 1 ? 1 : 0)} kg y volvé a la parte baja del rango (${ex.repMin}).${fallback}` };
      }
      return { level: 'up', text: `Ya usás la carga máxima de tus discos: progresá con ${ex.harder}.` };
    }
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

export function plural(n, one, many) { return `${n} ${n === 1 ? one : many}`; }

// ---------- Discos ----------
/** "2x5 4x2,5" o "5 5 2,5 2,5" → [5, 5, 2.5, 2.5, 2.5, 2.5] */
export function parsePlates(str) {
  const out = [];
  for (const tok of String(str || '').split(/[\s+;/]+/).filter(Boolean)) {
    const m = tok.match(/^(\d+)\s*[x×*]\s*(\d+(?:[.,]\d+)?)$/i);
    if (m) {
      const w = parseNum(m[2]);
      for (let i = 0; i < Number(m[1]); i++) if (w > 0) out.push(w);
    } else {
      const w = parseNum(tok);
      if (w > 0) out.push(w);
    }
  }
  return out.sort((a, b) => b - a);
}

/** Cargas totales posibles con discos colocados en pares (simétricos). Map total → discos por lado. */
export function achievableLoads(plates) {
  const pairs = {};
  const counts = {};
  for (const p of plates) counts[p] = (counts[p] || 0) + 1;
  for (const [w, c] of Object.entries(counts)) if (c >= 2) pairs[w] = Math.floor(c / 2);
  let combos = [[]];
  for (const [w, p] of Object.entries(pairs)) {
    const next = [];
    for (const side of combos) for (let k = 0; k <= p; k++) next.push([...side, ...Array(k).fill(Number(w))]);
    combos = next;
  }
  const map = new Map();
  for (const side of combos) {
    const total = Math.round(side.reduce((a, b) => a + b, 0) * 2 * 100) / 100;
    const sorted = side.sort((a, b) => b - a);
    // Preferir la combinación con menos discos
    if (!map.has(total) || map.get(total).length > sorted.length) map.set(total, sorted);
  }
  return new Map([...map.entries()].sort((a, b) => a[0] - b[0]));
}
export function nextLoad(current, loads) {
  for (const total of loads.keys()) if (total > current + 1e-9) return total;
  return null;
}

// ---------- Récords ----------
function sortSessions(sessions) {
  return [...sessions].sort((a, b) => (a.date === b.date ? (a.createdAt || 0) - (b.createdAt || 0) : a.date < b.date ? -1 : 1));
}
/** Récords que consiguió `session` frente a todas las sesiones anteriores. */
export function detectPRs(sessions, session) {
  const ordered = sortSessions(sessions.filter((s) => s.id !== session.id));
  const prior = ordered.filter((s) => s.date < session.date || (s.date === session.date && (s.createdAt || 0) < (session.createdAt || 0)));
  const prs = [];
  for (const ex of session.exercises) {
    const sets = ex.sets.filter((s) => s.reps > 0);
    if (!sets.length) continue;
    const before = prior.map((s) => s.exercises.find((e) => e.id === ex.id)).filter((e) => e && e.sets.some((s) => s.reps > 0));
    if (!before.length) continue;
    const load = Number(ex.load) || 0;
    const maxLoad = Math.max(...before.map((e) => Number(e.load) || 0));
    const bestSet = Math.max(...sets.map((s) => s.reps));
    if (load > maxLoad) { prs.push({ id: ex.id, type: 'load', load }); continue; }
    const sameLoad = before.filter((e) => (Number(e.load) || 0) === load);
    if (!sameLoad.length) continue;
    const prevBest = Math.max(...sameLoad.flatMap((e) => e.sets.map((s) => s.reps)));
    const prevTotal = Math.max(...sameLoad.map((e) => totalReps(e)));
    if (bestSet > prevBest) prs.push({ id: ex.id, type: 'reps', load, reps: bestSet });
    else if (totalReps(ex) > prevTotal) prs.push({ id: ex.id, type: 'total', load, total: totalReps(ex) });
  }
  return prs;
}

// ---------- Fatiga ----------
/** Señales de fatiga acumulada según los últimos registros. */
export function fatigueSignals(db, today = todayISO()) {
  const reasons = [];
  const recent = sortSessions(db.sessions).slice(-2);
  if (recent.length === 2 && recent.every((s) => s.energy && s.energy <= 2)) {
    reasons.push('Energía baja (≤2) en las dos últimas sesiones.');
  }
  const dropped = [];
  const ids = new Set(db.sessions.flatMap((s) => s.exercises.map((e) => e.id)));
  for (const id of ids) {
    const h = exerciseHistory(db.sessions, id).slice(-3);
    if (h.length === 3 && h.every((x) => x.load === h[0].load) && h[1].total < h[0].total && h[2].total < h[1].total) dropped.push(id);
  }
  if (dropped.length) reasons.push({ dropped });
  const lastS = recent[recent.length - 1];
  if (lastS && lastS.fatigue === 'yes') reasons.push('Marcaste fatiga excesiva en la última sesión.');
  const pains = lastS ? lastS.exercises.filter((e) => e.pain) : [];
  if (pains.length) reasons.push(`Molestias en la última sesión: ${pains.map((e) => `${EXERCISES[e.id]?.name || e.id} (${e.pain})`).join('; ')}. Si persisten o hay dolor agudo, no fuerces y consultá.`);
  const sleeps = Array.from({ length: 7 }, (_, i) => db.sleep[addDays(today, -i)]).filter((v) => typeof v === 'number');
  const s = avg(sleeps);
  if (sleeps.length >= 3 && s < 6.5) reasons.push(`Sueño medio de ${fmt(s)} h en los últimos 7 días.`);
  return reasons;
}

// ---------- ¿Listo para un 4º día? ----------
/** Criterio: 4 semanas completas seguidas con 3/3 sesiones, energía media ≥3,5, sueño medio ≥7 h y sin señales de fatiga. */
export function fourthDayReadiness(db, today = todayISO()) {
  const cw = weekNumber(db.settings.startDate, today);
  const weeks = [];
  for (let w = cw - 1; w >= Math.max(1, cw - 4); w--) weeks.push(w);
  const checks = weeks.map((w) => {
    const st = weekStats(db, w);
    const energy = avg(st.sessions.map((s) => s.energy).filter(Boolean));
    return { week: w, sessions: st.sessionsDone >= 3, energy: energy === null || energy >= 3.5, sleep: st.avgSleep !== null && st.avgSleep >= 7 };
  });
  const okWeeks = checks.filter((c) => c.sessions && c.energy && c.sleep).length;
  const fatigue = fatigueSignals(db, today).length > 0;
  return { ready: weeks.length === 4 && okWeeks === 4 && !fatigue, okWeeks, fatigue, checks };
}

// ---------- Exportaciones ----------
function csv(rows) {
  const cell = (v) => {
    const s = v === null || v === undefined ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + rows.map((r) => r.map(cell).join(';')).join('\r\n');
}
export function sessionsCSV(sessions, names) {
  const rows = [['fecha', 'semana', 'rutina', 'reducida', 'ejercicio', 'carga_kg', 'variante', 'serie', 'reps', 'rir', 'energia', 'notas']];
  for (const s of sortSessions(sessions)) {
    for (const e of s.exercises) {
      e.sets.forEach((st, i) => rows.push([s.date, s.week, s.routine, s.reduced ? 'sí' : 'no', names[e.id] || e.id, Number(e.load) || 0, e.variant || '', i + 1, st.reps, st.rir ?? '', s.energy ?? '', e.notes || '']));
    }
  }
  return csv(rows);
}
export function dailyCSV(db) {
  const dates = new Set([...db.weights.map((w) => w.date), ...Object.keys(db.sleep), ...Object.keys(db.nutrition), ...Object.keys(db.water)]);
  const rows = [['fecha', 'peso_kg', 'sueno_h', 'kcal', 'proteina_g', 'grasa_g', 'agua_vasos', 'entreno']];
  for (const d of [...dates].sort()) {
    const t = dayTotals(db.nutrition[d]);
    const has = (db.nutrition[d] || []).length;
    const sess = db.sessions.find((s) => s.date === d);
    rows.push([d, db.weights.find((w) => w.date === d)?.kg ?? '', db.sleep[d] ?? '', has ? Math.round(t.kcal) : '', has ? Math.round(t.protein) : '', has ? Math.round(t.fat) : '', db.water[d] ?? '', sess ? sess.routine : db.rests[d] || '']);
  }
  return csv(rows);
}

/** Calendario .ics con las 36 sesiones, recordatorio de sueño y revisión semanal. Horas locales "flotantes". */
export function calendarICS(startDate, { weeks = 12, trainTime = '0620', sleepTime = '2100', reviewTime = '1900', now = new Date() } = {}) {
  const mon = mondayOf(startDate);
  const end = addDays(mon, weeks * 7);
  const d8 = (s) => s.replace(/-/g, '');
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ev = [];
  const alarm = (min, text) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text}`, `TRIGGER:-PT${min}M`, 'END:VALARM'];
  for (let w = 1; w <= weeks; w++) {
    for (const di of trainingDaysForWeek(w)) {
      const date = addDays(mon, (w - 1) * 7 + di);
      const r = scheduledRoutine(startDate, date);
      ev.push('BEGIN:VEVENT', `UID:hip-${d8(date)}@hipertrofia`, `DTSTAMP:${stamp}`, `DTSTART:${d8(date)}T${trainTime}00`,
        'DURATION:PT55M', `SUMMARY:🏋️ Rutina ${r} · semana ${w}`, 'DESCRIPTION:Calentamiento + rutina. Registrala en la app.', ...alarm(0, `Rutina ${r}`), 'END:VEVENT');
    }
  }
  ev.push('BEGIN:VEVENT', 'UID:hip-sueno@hipertrofia', `DTSTAMP:${stamp}`, `DTSTART:${d8(mon)}T${sleepTime}00`, 'DURATION:PT30M',
    `RRULE:FREQ=DAILY;UNTIL=${d8(end)}T000000`, 'SUMMARY:🌙 Empezar a bajar el ritmo', 'DESCRIPTION:Acostarse 21:30–22:00 para dormir 7–9 h.', ...alarm(0, 'Bajar el ritmo'), 'END:VEVENT');
  ev.push('BEGIN:VEVENT', 'UID:hip-revision@hipertrofia', `DTSTAMP:${stamp}`, `DTSTART:${d8(addDays(mon, 6))}T${reviewTime}00`, 'DURATION:PT15M',
    `RRULE:FREQ=WEEKLY;UNTIL=${d8(end)}T000000`, 'SUMMARY:📋 Revisión semanal', 'DESCRIPTION:Completar la revisión semanal en la app.', ...alarm(0, 'Revisión semanal'), 'END:VEVENT');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hipertrofia en casa//ES', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n') + '\r\n';
}

// ---------- Racha de constancia ----------
/** Días de entrenamiento cumplidos en una semana: sesiones + días adaptados (descanso por recuperación). */
export function weekCompliance(db, week) {
  const dates = weekDates(db.settings.startDate, week);
  const sessions = db.sessions.filter((s) => dates.includes(s.date)).length;
  const adapted = dates.filter((d) => scheduledRoutine(db.settings.startDate, d) && db.rests[d] && !db.sessions.some((s) => s.date === d)).length;
  return { sessions, adapted, total: sessions + adapted, complete: sessions + adapted >= 3 };
}

/** Semanas seguidas cumpliendo 3/3 (la semana en curso suma sólo si ya está completa). */
export function streakInfo(db, today = todayISO()) {
  const cw = weekNumber(db.settings.startDate, today);
  if (cw < 1) return { current: 0, best: 0, thisWeek: 0 };
  const done = (w) => weekCompliance(db, w).complete;
  const thisWeek = weekCompliance(db, cw).total;
  let current = done(cw) ? 1 : 0;
  for (let w = cw - 1; w >= 1 && done(w); w--) current++;
  let best = 0, run = 0;
  for (let w = 1; w <= cw; w++) {
    if (done(w)) { run++; best = Math.max(best, run); } else if (w < cw) run = 0;
  }
  return { current, best, thisWeek };
}

// ---------- Tendencia del peso (Hoy) ----------
export function weightTrend(weights, today = todayISO()) {
  const inRange = (from, to) => weights.filter((w) => w.date > addDays(today, -from) && w.date <= addDays(today, -to)).map((w) => w.kg);
  const last7 = avg(inRange(7, 0));
  const prev7 = avg(inRange(14, 7));
  const recent = weights.filter((w) => w.date > addDays(today, -28)).sort((a, b) => (a.date < b.date ? -1 : 1));
  return { last7, prev7, delta: last7 !== null && prev7 !== null ? last7 - prev7 : null, points: recent };
}

// ---------- Estadísticas de una sesión ----------
export function sessionStats(session) {
  let sets = 0, reps = 0, volume = 0;
  for (const e of session.exercises) {
    for (const s of e.sets) {
      if (!(s.reps > 0)) continue;
      sets++;
      reps += s.reps;
      volume += (Number(e.load) || 0) * s.reps;
    }
  }
  return { sets, reps, volume, minutes: typeof session.durationMin === 'number' ? session.durationMin : null };
}

// ---------- Mapa del bloque de 12 semanas ----------
/** Estado de cada día de entrenamiento: done | reduced | adapted | missed | today | future */
export function blockMap(db, today = todayISO(), weeks = TOTAL_WEEKS) {
  const out = [];
  for (let w = 1; w <= weeks; w++) {
    out.push(weekDates(db.settings.startDate, w).filter((d) => scheduledRoutine(db.settings.startDate, d)).map((d) => {
      const s = db.sessions.find((x) => x.date === d);
      let state = 'future';
      if (s) state = s.reduced ? 'reduced' : 'done';
      else if (d < today) state = db.rests[d] ? 'adapted' : 'missed';
      else if (d === today) state = 'today';
      return { date: d, routine: scheduledRoutine(db.settings.startDate, d), state, sessionId: s?.id || null };
    }));
  }
  return out;
}

// ---------- Evaluación técnica ----------
export function evalStageFor(week) { return EVAL_STAGES.find((e) => e.week === week) || null; }
/** Próxima etapa de evaluación pendiente (la de esta semana o la siguiente). */
export function nextEvalStage(db, week) {
  return EVAL_STAGES.find((e) => e.week >= week && !db.evaluations.some((v) => v.stageWeek === e.week)) || null;
}
/** Puntaje técnico 0–100 según los puntos marcados (2 = sí, 1 = a veces, 0 = no). */
export function techniqueScore(exEval) {
  const vals = Object.values(exEval?.cues || {}).filter((v) => v === 0 || v === 1 || v === 2);
  return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / (vals.length * 2)) * 100) : null;
}
/** Historial técnico de un ejercicio, con el rendimiento registrado hasta esa fecha. */
export function evalHistory(db, exId) {
  return [...db.evaluations]
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .filter((v) => v.exercises && v.exercises[exId])
    .map((v) => {
      const e = v.exercises[exId];
      const perf = lastExerciseLog(db.sessions, exId, v.date);
      return {
        id: v.id, date: v.date, week: v.week, stageWeek: v.stageWeek,
        score: techniqueScore(e), control: e.control ?? null, feel: e.feel || [], notes: e.notes || '',
        perf: perf ? { load: Number(perf.load) || 0, reps: perf.sets.map((x) => x.reps) } : null,
      };
    });
}
/** Ejercicios con más series registradas que las planificadas. */
export function extraSets(session) {
  return session.exercises
    .filter((e) => e.plannedSets && e.sets.length > e.plannedSets)
    .map((e) => ({ id: e.id, done: e.sets.length, planned: e.plannedSets }));
}
