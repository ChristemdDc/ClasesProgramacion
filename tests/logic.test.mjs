import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  weekNumber, scheduledRoutine, dayPlan, phaseFor, isReviewWeek, mondayOf, progressionAdvice,
  lastExerciseLog, weightAdvice, weeklyWeightAverages, dayTotals, weekStats, parseNum, addDays,
} from '../docs/js/logic.js';
import { EXERCISES } from '../docs/js/plan.js';
import { defaults, migrate } from '../docs/js/store.js';

const START = '2026-11-30'; // lunes

test('lunes de la semana', () => {
  assert.equal(mondayOf('2026-12-06'), '2026-11-30'); // domingo
  assert.equal(mondayOf('2026-11-30'), '2026-11-30');
});

test('número de semana', () => {
  assert.equal(weekNumber(START, '2026-11-29'), 0);
  assert.equal(weekNumber(START, '2026-11-30'), 1);
  assert.equal(weekNumber(START, '2026-12-06'), 1);
  assert.equal(weekNumber(START, '2026-12-07'), 2);
  assert.equal(weekNumber('2026-12-02', '2026-11-30'), 1); // inicio a mitad de semana → su lunes
});

test('alternancia A-B-A / B-A-B', () => {
  const w1 = ['2026-11-30', '2026-12-02', '2026-12-05'].map((d) => scheduledRoutine(START, d));
  const w2 = ['2026-12-07', '2026-12-09', '2026-12-12'].map((d) => scheduledRoutine(START, d));
  const w3 = ['2026-12-14', '2026-12-16', '2026-12-19'].map((d) => scheduledRoutine(START, d));
  assert.deepEqual(w1, ['A', 'B', 'A']);
  assert.deepEqual(w2, ['B', 'A', 'B']);
  assert.deepEqual(w3, ['A', 'B', 'A']);
  assert.equal(dayPlan(START, '2026-12-01'), 'walk');
  assert.equal(dayPlan(START, '2026-12-03'), 'rest');
  assert.equal(dayPlan(START, '2026-12-04'), 'walk');
  assert.equal(dayPlan(START, '2026-12-06'), 'rest');
  assert.equal(dayPlan(START, '2026-11-20'), 'before');
});

test('etapas y revisiones', () => {
  assert.equal(phaseFor(1).name, 'Adaptación');
  assert.equal(phaseFor(3).name, 'Construcción');
  assert.equal(phaseFor(10).name, 'Progresión');
  assert.equal(phaseFor(12).name, 'Evaluación');
  assert.equal(phaseFor(13).name, 'Ciclo completado');
  assert.ok(isReviewWeek(4) && isReviewWeek(8) && isReviewWeek(12));
  assert.ok(!isReviewWeek(3));
});

test('progresión doble', () => {
  const remo = EXERCISES.remo;
  assert.equal(progressionAdvice(remo, null).level, 'start');
  assert.equal(progressionAdvice(remo, { load: 15, plannedSets: 3, sets: [{ reps: 15 }, { reps: 15 }, { reps: 15 }] }).level, 'up');
  assert.match(progressionAdvice(remo, { load: 20, plannedSets: 3, sets: [{ reps: 15 }, { reps: 15 }, { reps: 15 }] }).text, /20 kg/);
  assert.equal(progressionAdvice(remo, { load: 15, plannedSets: 3, sets: [{ reps: 12 }, { reps: 11 }, { reps: 10 }] }).level, 'add');
  assert.equal(progressionAdvice(remo, { load: 15, plannedSets: 3, sets: [{ reps: 12 }, { reps: 9 }, { reps: 8 }] }).level, 'hold');
  // Sesión reducida (2 series planificadas) al máximo → sube
  assert.equal(progressionAdvice(remo, { load: 15, plannedSets: 2, sets: [{ reps: 15 }, { reps: 15 }] }).level, 'up');
  // Incompleta (falta una serie) → no sube
  assert.notEqual(progressionAdvice(remo, { load: 15, plannedSets: 3, sets: [{ reps: 15 }, { reps: 15 }] }).level, 'up');
});

test('último registro de un ejercicio', () => {
  const sessions = [
    { id: '1', date: '2026-11-30', exercises: [{ id: 'remo', load: 10, sets: [{ reps: 10 }] }] },
    { id: '2', date: '2026-12-05', exercises: [{ id: 'remo', load: 12, sets: [{ reps: 11 }] }] },
  ];
  assert.equal(lastExerciseLog(sessions, 'remo').load, 12);
  assert.equal(lastExerciseLog(sessions, 'remo', '2026-12-01').load, 10);
  assert.equal(lastExerciseLog(sessions, 'remo', '9999', '2').load, 10);
  assert.equal(lastExerciseLog(sessions, 'curl'), null);
});

test('tendencia de peso y ajuste calórico', () => {
  const mk = (monday, kg) => [{ date: monday, kg }, { date: addDays(monday, 2), kg }];
  const flat = [...mk('2026-11-30', 64.5), ...mk('2026-12-07', 64.5), ...mk('2026-12-14', 64.5)];
  assert.equal(weightAdvice(flat, '2026-12-21').level, 'up');
  const good = [...mk('2026-11-30', 64.5), ...mk('2026-12-07', 64.7), ...mk('2026-12-14', 64.9)];
  assert.equal(weightAdvice(good, '2026-12-21').level, 'ok');
  const fast = [...mk('2026-11-30', 64.5), ...mk('2026-12-07', 65.2), ...mk('2026-12-14', 65.9)];
  assert.equal(weightAdvice(fast, '2026-12-21').level, 'down');
  assert.equal(weightAdvice(good, '2026-12-16').level, 'wait'); // la semana en curso no cuenta
  assert.equal(weeklyWeightAverages(good).length, 3);
});

test('totales de nutrición y resumen semanal', () => {
  assert.deepEqual(dayTotals([{ kcal: 100, protein: 10, fat: 1 }, { kcal: 50, protein: 5 }]), { kcal: 150, protein: 15, fat: 1 });
  const db = defaults();
  db.settings.startDate = START;
  db.sessions.push({ id: 'x', date: '2026-12-02', exercises: [] });
  db.weights.push({ date: '2026-12-01', kg: 64 }, { date: '2026-12-03', kg: 65 });
  db.sleep['2026-12-01'] = 7;
  db.sleep['2026-12-02'] = 8;
  db.nutrition['2026-12-01'] = [{ kcal: 2400, protein: 130, fat: 70 }];
  db.nutrition['2026-12-02'] = [{ kcal: 2000, protein: 100, fat: 60 }];
  const st = weekStats(db, 1);
  assert.equal(st.sessionsDone, 1);
  assert.equal(st.avgWeight, 64.5);
  assert.equal(st.avgSleep, 7.5);
  assert.equal(st.proteinDays, 1);
  assert.equal(st.avgKcal, 2200);
});

test('números con coma y migración', () => {
  assert.equal(parseNum('64,5'), 64.5);
  assert.equal(parseNum(''), null);
  const m = migrate({ settings: { kcal: 2500 }, sessions: [{ id: 'a' }] });
  assert.equal(m.settings.kcal, 2500);
  assert.equal(m.settings.proteinMin, 125);
  assert.deepEqual(m.weights, []);
  assert.equal(m.sessions.length, 1);
});
