import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parsePlates, achievableLoads, nextLoad, progressionAdvice, detectPRs, fatigueSignals,
  fourthDayReadiness, sessionsCSV, dailyCSV, calendarICS, plural, addDays,
} from '../docs/js/logic.js';
import { EXERCISES } from '../docs/js/plan.js';
import { defaults } from '../docs/js/store.js';

test('inventario de discos', () => {
  assert.deepEqual(parsePlates('2x5 4x2,5'), [5, 5, 2.5, 2.5, 2.5, 2.5]);
  assert.deepEqual(parsePlates('5 5 1,25 1.25'), [5, 5, 1.25, 1.25]);
  assert.deepEqual(parsePlates(''), []);
  const loads = achievableLoads(parsePlates('2x5 4x2,5'));
  assert.deepEqual([...loads.keys()], [0, 5, 10, 15, 20]);
  assert.deepEqual(loads.get(10), [5]); // menos discos
  assert.equal(nextLoad(10, loads), 15);
  assert.equal(nextLoad(20, loads), null);
  // un disco suelto no se usa (hace falta par)
  assert.deepEqual([...achievableLoads(parsePlates('2x5 1x2,5')).keys()], [0, 10]);
});

test('progresión con discos', () => {
  const loads = achievableLoads(parsePlates('2x5 4x2,5'));
  const top = { load: 10, plannedSets: 3, sets: [{ reps: 15 }, { reps: 15 }, { reps: 15 }] };
  const a = progressionAdvice(EXERCISES.remo, top, loads);
  assert.equal(a.nextLoad, 15);
  assert.match(a.text, /15 kg/);
  assert.match(progressionAdvice(EXERCISES.remo, { ...top, load: 20 }, loads).text, /carga máxima/);
});

test('récords', () => {
  const s1 = { id: '1', date: '2026-11-30', exercises: [{ id: 'remo', load: 10, sets: [{ reps: 12 }, { reps: 11 }] }] };
  const s2 = { id: '2', date: '2026-12-05', exercises: [{ id: 'remo', load: 10, sets: [{ reps: 13 }, { reps: 11 }] }] };
  const s3 = { id: '3', date: '2026-12-07', exercises: [{ id: 'remo', load: 15, sets: [{ reps: 10 }] }] };
  const s4 = { id: '4', date: '2026-12-09', exercises: [{ id: 'remo', load: 15, sets: [{ reps: 10 }, { reps: 10 }] }] };
  const all = [s1, s2, s3, s4];
  assert.deepEqual(detectPRs(all, s1), []); // primera vez no es récord
  assert.equal(detectPRs(all, s2)[0].type, 'reps');
  assert.equal(detectPRs(all, s3)[0].type, 'load');
  assert.equal(detectPRs(all, s4)[0].type, 'total');
});

test('señales de fatiga', () => {
  const db = defaults();
  const mk = (id, date, reps, energy) => ({ id, date, energy, exercises: [{ id: 'remo', load: 10, sets: reps.map((r) => ({ reps: r })) }] });
  db.sessions = [mk('a', '2026-11-30', [12, 12], 3), mk('b', '2026-12-02', [11, 11], 2), mk('c', '2026-12-05', [10, 10], 2)];
  const r = fatigueSignals(db, '2026-12-06');
  assert.equal(r.length, 2);
  assert.deepEqual(r[1].dropped, ['remo']);
  db.sessions = [mk('a', '2026-11-30', [12, 12], 4)];
  ['2026-12-06', '2026-12-05', '2026-12-04'].forEach((d) => { db.sleep[d] = 5.5; });
  assert.match(fatigueSignals(db, '2026-12-06')[0], /Sueño/);
});

test('listo para un cuarto día', () => {
  const db = defaults();
  db.settings.startDate = '2026-11-30';
  let n = 0;
  for (let w = 0; w < 4; w++) {
    const mon = addDays('2026-11-30', w * 7);
    for (const di of [0, 2, 5]) db.sessions.push({ id: String(n++), date: addDays(mon, di), energy: 4, exercises: [] });
    for (let d = 0; d < 7; d++) db.sleep[addDays(mon, d)] = 7.5;
  }
  assert.equal(fourthDayReadiness(db, '2026-12-28').ready, true);
  assert.equal(fourthDayReadiness(db, '2026-12-21').ready, false); // sólo 3 semanas
  db.sessions.pop();
  assert.equal(fourthDayReadiness(db, '2026-12-28').ready, false);
});

test('exportaciones CSV e ICS', () => {
  const db = defaults();
  db.sessions = [{ id: '1', date: '2026-11-30', week: 1, routine: 'A', exercises: [{ id: 'remo', load: 12.5, variant: 'pausa; 1 s', sets: [{ reps: 12, rir: '2' }] }] }];
  db.weights = [{ date: '2026-11-30', kg: 64.6 }];
  const c = sessionsCSV(db.sessions, { remo: 'Remo' });
  assert.ok(c.startsWith('﻿fecha;'));
  assert.match(c, /2026-11-30;1;A;no;Remo;12,5;"pausa; 1 s";1;12;2/);
  assert.match(dailyCSV(db), /2026-11-30;64,6;;;;;;A/);
  const ics = calendarICS('2026-11-30', { now: new Date('2026-11-30T00:00:00Z') });
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 36 + 2);
  assert.match(ics, /DTSTART:20261130T062000\r\nDURATION:PT55M\r\nSUMMARY:🏋️ Rutina A · semana 1/);
  assert.match(ics, /DTSTART:20261207T062000\r\nDURATION:PT55M\r\nSUMMARY:🏋️ Rutina B · semana 2/);
});

test('progresión con 4 discos de 5 kg', () => {
  const loads = achievableLoads(parsePlates('4x5'));
  assert.deepEqual([...loads.keys()], [0, 10, 20]);
  const top = { load: 10, plannedSets: 3, sets: [{ reps: 15 }, { reps: 15 }, { reps: 15 }] };
  const a = progressionAdvice(EXERCISES.remo, top, loads);
  assert.equal(a.nextLoad, 20);
  assert.match(a.text, /subí a 20 kg/);
  assert.match(a.text, /volvé a 10 kg/);
  // Desde la barra sola (0 kg) se sugiere directamente 10 kg
  assert.equal(progressionAdvice(EXERCISES.curl, { load: 0, plannedSets: 2, sets: [{ reps: 15 }, { reps: 15 }] }, loads).nextLoad, 10);
});

test('plurales', () => {
  assert.equal(plural(1, 'pesaje', 'pesajes'), '1 pesaje');
  assert.equal(plural(0, 'pesaje', 'pesajes'), '0 pesajes');
});

import { streakInfo, weekCompliance, weightTrend, sessionStats, blockMap } from '../docs/js/logic.js';

test('racha de constancia', () => {
  const db = defaults();
  db.settings.startDate = '2026-11-30';
  const add = (d) => db.sessions.push({ id: d, date: d, exercises: [] });
  ['2026-11-30', '2026-12-02', '2026-12-05', '2026-12-07', '2026-12-09'].forEach(add);
  db.rests['2026-12-12'] = 'walk'; // sábado adaptado por recuperación
  assert.equal(weekCompliance(db, 2).complete, true);
  assert.deepEqual(streakInfo(db, '2026-12-14'), { current: 2, best: 2, thisWeek: 0 });
  // semana 3 incompleta → la racha se corta al pasar a la semana 4
  add('2026-12-14');
  assert.equal(streakInfo(db, '2026-12-21').current, 0);
  assert.equal(streakInfo(db, '2026-12-21').best, 2);
});

test('tendencia del peso, estadísticas y mapa', () => {
  const w = [{ date: '2026-11-20', kg: 64 }, { date: '2026-11-22', kg: 64.2 }, { date: '2026-11-28', kg: 64.4 }, { date: '2026-11-30', kg: 64.6 }];
  const t = weightTrend(w, '2026-11-30');
  assert.equal(t.last7, 64.5);
  assert.equal(t.prev7, 64.1);
  assert.ok(Math.abs(t.delta - 0.4) < 1e-9);
  assert.deepEqual(sessionStats({ durationMin: 40, exercises: [{ load: 10, sets: [{ reps: 12 }, { reps: 10 }] }, { load: 0, sets: [{ reps: 8 }, { reps: 0 }] }] }),
    { sets: 3, reps: 30, volume: 220, minutes: 40 });
  const db = defaults();
  db.settings.startDate = '2026-11-30';
  db.sessions.push({ id: 'x', date: '2026-11-30', reduced: true, exercises: [] });
  const m = blockMap(db, '2026-12-02');
  assert.equal(m.length, 12);
  assert.deepEqual(m[0].map((d) => d.state), ['reduced', 'today', 'future']);
  assert.deepEqual(m[0].map((d) => d.routine), ['A', 'B', 'A']);
  assert.equal(m[1][0].routine, 'B');
});

import { shiftProposal, setScheduleOverrides, scheduledRoutine as sr, dayPlan as dp } from '../docs/js/logic.js';

test('entrenar en un día de descanso reorganiza la semana', () => {
  const db = defaults();
  db.settings.startDate = '2026-11-30';
  setScheduleOverrides({});
  // Martes 1/12 sin entrenar el lunes → mar, jue, sáb
  const p = shiftProposal(db, '2026-12-01');
  assert.deepEqual(p, { week: 1, days: [1, 3, 5] });
  setScheduleOverrides({ 1: p.days });
  assert.deepEqual(['2026-12-01', '2026-12-03', '2026-12-05'].map((d) => sr(db.settings.startDate, d)), ['A', 'B', 'A']);
  assert.equal(sr(db.settings.startDate, '2026-11-30'), null); // el lunes ya no cuenta como perdido
  assert.equal(dp(db.settings.startDate, '2026-12-02'), 'rest');
  assert.equal(sr(db.settings.startDate, '2026-12-07'), 'B'); // la semana 2 sigue normal
  setScheduleOverrides({});
  // Si entrenó ayer, no se propone (hace falta descanso)
  db.sessions.push({ id: 'm', date: '2026-11-30', exercises: [] });
  assert.equal(shiftProposal(db, '2026-12-01'), null);
  // Lunes hecho, miércoles perdido, jueves → lun, jue, sáb
  assert.deepEqual(shiftProposal(db, '2026-12-03'), { week: 1, days: [0, 3, 5] });
  // En un día que ya toca entrenar no hay propuesta
  assert.equal(shiftProposal(db, '2026-12-02'), null);
});

import { techniqueScore, evalHistory, nextEvalStage, evalStageFor, extraSets } from '../docs/js/logic.js';

test('la técnica a mejorar frena la progresión', () => {
  const ex = EXERCISES.dominadas_pronas;
  const top = { plannedSets: 3, sets: [{ reps: 6 }, { reps: 5 }, { reps: 5 }] };
  assert.equal(progressionAdvice(ex, top).level, 'up');
  const a = progressionAdvice(ex, { ...top, technique: 'partial' });
  assert.equal(a.level, 'hold');
  assert.match(a.text, /3 × 5/);
});

test('evaluación técnica', () => {
  assert.equal(techniqueScore({ cues: { 0: 2, 1: 1, 2: 0, 3: 2 } }), 63);
  assert.equal(techniqueScore({ cues: {} }), null);
  assert.equal(evalStageFor(4).name, 'Comparar rendimiento y ejecución');
  assert.equal(evalStageFor(3), null);
  const db = defaults();
  db.sessions = [{ id: 's1', date: '2026-12-01', exercises: [{ id: 'remo', load: 20, sets: [{ reps: 15 }, { reps: 15 }, { reps: 15 }] }] }];
  db.evaluations = [
    { id: 'e2', date: '2026-12-08', week: 2, stageWeek: 2, exercises: { remo: { cues: { 0: 2, 1: 2 }, control: 4, feel: ['Dorsal ancho'] } } },
    { id: 'e1', date: '2026-12-01', week: 1, stageWeek: 1, exercises: { remo: { cues: { 0: 2, 1: 0 }, control: 3 } } },
  ];
  const h = evalHistory(db, 'remo');
  assert.deepEqual(h.map((x) => x.score), [50, 100]);
  assert.deepEqual(h[0].perf, { load: 20, reps: [15, 15, 15] });
  assert.equal(nextEvalStage(db, 1).week, 4);
  assert.equal(nextEvalStage(db, 5).week, 8);
  assert.deepEqual(extraSets({ exercises: [{ id: 'curl', plannedSets: 2, sets: [{}, {}, {}] }, { id: 'remo', plannedSets: 3, sets: [{}] }] }), [{ id: 'curl', done: 3, planned: 2 }]);
});

test('fatiga marcada y molestias generan avisos', () => {
  const db = defaults();
  db.sessions = [{ id: 'a', date: '2026-12-01', fatigue: 'yes', exercises: [{ id: 'remo', load: 20, pain: 'zona lumbar', sets: [{ reps: 12 }] }] }];
  const r = fatigueSignals(db, '2026-12-02');
  assert.ok(r.some((x) => /fatiga excesiva/.test(x)));
  assert.ok(r.some((x) => /Remo inclinado con barra \(zona lumbar\)/.test(x)));
});
