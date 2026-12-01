// Interfaz de la app: pantallas, navegación y acciones.
import {
  EXERCISES, ROUTINES, WARMUP, PHASES, TOTAL_WEEKS, MORNING_SCHEDULE, SLEEP_SCHEDULE, SLEEP_HABITS,
  RESTRICTIONS, RECOVERY_RULES, PRINCIPLES, SUPPLEMENTS, APPETITE_TIPS, MEALS_EXAMPLE, QUICK_FOODS,
  WEEKLY_CHECKS, BASELINE, MAX_LOAD_KG, EVAL_STAGES, FEEL_NOTE, INTENSITY,
} from './plan.js';
import {
  todayISO, addDays, mondayOf, dayIndex, longDate, shortDate, dayName, weekNumber, weekDates, dayPlan, scheduledRoutine,
  phaseFor, isReviewWeek, lastExerciseLog, progressionAdvice, exerciseHistory, weeklyWeightAverages,
  weightAdvice, dayTotals, weekStats, fmt, parseNum, plural, parsePlates, achievableLoads, detectPRs,
  fatigueSignals, fourthDayReadiness, sessionsCSV, dailyCSV, calendarICS, daysBetween,
  streakInfo, weekCompliance, weightTrend, sessionStats, blockMap, shiftProposal, setScheduleOverrides,
  evalStageFor, nextEvalStage, techniqueScore, evalHistory, extraSets,
} from './logic.js';
import { load, save, defaults, migrate, clearAll, requestPersistence } from './store.js';
import { lineChart, ring, sparkline } from './charts.js';
import { exerciseSVG } from './illustrations.js';

let db = load();
const ui = {
  recovery: null,     // 'bien' | 'regular' | 'mal'
  progressTab: 'ejercicios',
  progressEx: 'flexiones',
  foodDate: null,
  week: null,
  openEx: new Set(), // ejercicios completados que el usuario desplegó
  celebrate: null,    // id de la sesión recién guardada (pantalla de resumen)
  obStep: 0,          // paso de la bienvenida
};
let installPrompt = null; // evento de instalación (Android/Chrome)
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });

// ---------- Utilidades ----------
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => todayISO();
const curWeek = () => weekNumber(db.settings.startDate, today());

function commit() {
  if (!save(db)) toast('⚠️ No se pudo guardar (almacenamiento lleno o bloqueado)');
}
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}
const restText = ([a, b]) => (a === b ? `${a >= 120 ? a / 60 + ' min' : a + ' s'}` : a >= 120 ? `${a / 60}–${b / 60} min` : `${a}–${b} s`);
const repText = (ex) => `${ex.repMin === ex.repMax ? ex.repMin : `${ex.repMin}–${ex.repMax}`}${ex.perSide ? ' por pierna' : ''}`;
const loadText = (load) => (Number(load) > 0 ? `${fmt(load, Number(load) % 1 ? 1 : 0)} kg` : 'peso corporal');

function loadsMap() {
  const plates = parsePlates(db.settings.plates);
  return plates.length >= 2 ? achievableLoads(plates) : null;
}
function plateHint(load) {
  const loads = loadsMap();
  const n = parseNum(load);
  if (!loads || !(n > 0)) return '';
  const side = loads.get(Math.round(n * 100) / 100);
  if (side) return `Por lado: ${side.map((x) => fmt(x, x % 1 ? 1 : 0)).join(' + ')} kg`;
  return `⚠️ ${fmt(n, n % 1 ? 1 : 0)} kg no se arma en pares con tus discos`;
}
function downloadFile(name, content, type) {
  const file = new File([content], name, { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
const exName = (id) => EXERCISES[id]?.name || id;
function prText(pr) {
  if (pr.type === 'load') return `${exName(pr.id)}: carga máxima ${loadText(pr.load)}`;
  if (pr.type === 'reps') return `${exName(pr.id)}: ${pr.reps} reps en una serie con ${loadText(pr.load)}`;
  return `${exName(pr.id)}: ${pr.total} reps totales con ${loadText(pr.load)}`;
}
function fatigueHTML() {
  const reasons = fatigueSignals(db, today());
  if (!reasons.length) return '';
  const items = reasons.map((r) => (typeof r === 'string' ? r : `Repeticiones en baja 3 sesiones seguidas con la misma carga: ${r.dropped.map(exName).join(', ')}.`));
  return `<div class="note warn small"><b>Señales de fatiga</b><ul class="plain">${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    El plan permite reducir temporalmente las series: considerá hacer las próximas sesiones reducidas (−1 serie) y priorizar el sueño.</div>`;
}
function backupReminderHTML() {
  if (db.sessions.length < 3) return '';
  const last = db.settings.lastBackup;
  const days = last ? daysBetween(last, today()) : null;
  if (days !== null && days < 14) return '';
  return `<div class="card"><div class="kicker">Copia de seguridad</div>
    <p class="small">${days === null ? 'Todavía no exportaste ninguna copia.' : `Tu última copia es de hace ${plural(days, 'día', 'días')}.`} Tus datos sólo están en este teléfono.</p>
    <button class="btn sm" data-action="export">⬇️ Exportar ahora</button></div>`;
}

function bar(label, value, min, max, unit) {
  const pct = Math.min(100, (value / max) * 100);
  const ok = value >= min;
  return `<div class="bar-row"><div class="row between"><span>${label}</span>
    <span><b>${fmt(value, 0)}</b> / ${min === max ? fmt(max, 0) : `${fmt(min, 0)}–${fmt(max, 0)}`} ${unit}</span></div>
    <div class="bar ${ok ? 'ok' : ''}"><span style="width:${pct}%"></span></div></div>`;
}

// ---------- Pantalla: Hoy ----------
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
function greeting() {
  const h = new Date().getHours();
  return h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
}
const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 10.4 3.5 2-1 1.7L11 13V7h2z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>',
  minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11h14v2H5z"/></svg>',
};

function heroHTML(d, plan) {
  const doneToday = db.sessions.find((s) => s.date === d);
  if (db.draft) {
    const dr = db.draft;
    const sets = dr.exercises.filter((e) => !e.skipped).flatMap((e) => e.sets);
    const done = sets.filter((s) => s.done).length;
    return `<section class="hero">
      <span class="hero-kicker">Sesión en curso</span>
      <h2 class="hero-title">Rutina ${dr.routine}</h2>
      <p class="hero-sub">${done} de ${sets.length} series hechas · todo queda guardado</p>
      <div class="hero-bar"><span style="width:${sets.length ? (done / sets.length) * 100 : 0}%"></span></div>
      <a class="btn hero-btn" href="#/entreno">${ICON.play} Continuar</a></section>`;
  }
  if (doneToday) {
    return `<section class="hero hero-done">
      <span class="hero-kicker">Entrenamiento completado</span>
      <h2 class="hero-title">Rutina ${doneToday.routine} ✓</h2>
      <p class="hero-sub">Desayuno con proteína y carbohidratos, y a descansar bien esta noche.</p>
      <a class="btn hero-btn" href="#/sesion/${doneToday.id}">Ver resumen</a></section>`;
  }
  if (plan === 'A' || plan === 'B') {
    return `<section class="hero">
      <span class="hero-kicker">Hoy toca</span>
      <h2 class="hero-title">Rutina ${plan}</h2>
      <div class="hero-pills">${ROUTINES[plan].map((id) => `<span class="${EXERCISES[id].optional ? 'opt' : ''}">${esc(EXERCISES[id].name.replace(/ con barra$/, ''))}${EXERCISES[id].optional ? ' (opcional)' : ''}</span>`).join('')}</div>
      <p class="hero-sub">${ICON.clock} 06:20 calentamiento · 06:30–07:15 · salida 09:00</p>
      <a class="btn hero-btn" href="#/entreno">${ICON.play} Empezar entrenamiento</a></section>`;
  }
  if (plan === 'before') {
    return `<section class="hero hero-rest">
      <span class="hero-kicker">Muy pronto</span>
      <h2 class="hero-title">El plan empieza el ${longDate(db.settings.startDate)}</h2>
      <p class="hero-sub">Podés cambiar la fecha en Más → Ajustes.</p></section>`;
  }
  const r = db.rests[d];
  const walk = plan === 'walk';
  return `<section class="hero hero-rest">
    <span class="hero-kicker">Día de recuperación</span>
    <h2 class="hero-title">${walk ? 'Descanso o caminata suave' : 'Descanso'}</h2>
    <p class="hero-sub">El descanso también es parte del entrenamiento.</p>
    <div class="hero-choices">
      <button class="${r === 'walk' ? 'on' : ''}" data-action="rest-mark" data-v="walk">🚶 Caminé</button>
      <button class="${r === 'rest' ? 'on' : ''}" data-action="rest-mark" data-v="rest">😴 Descansé</button>
    </div>
    ${shiftOfferHTML(d)}</section>`;
}

const DAY_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
/** Propuesta para entrenar hoy en un día de descanso, lista para mostrar. */
function todayShift(d = today()) {
  const p = shiftProposal(db, d);
  if (!p) return null;
  const pattern = p.week % 2 === 1 ? ['A', 'B', 'A'] : ['B', 'A', 'B'];
  return {
    ...p,
    routine: pattern[p.days.indexOf(dayIndex(d))],
    plan: p.days.map((di, i) => `${DAY_SHORT[di]} ${pattern[i]}`).join(' · '),
  };
}
function applyShift() {
  const sh = todayShift();
  if (!sh) return false;
  db.schedule[sh.week] = sh.days;
  delete db.rests[today()];
  setScheduleOverrides(db.schedule);
  return true;
}

function shiftOfferHTML(d) {
  const sh = todayShift(d);
  if (!sh) return '';
  const p = sh, plan = sh.plan, todayR = sh.routine;
  return `<div class="hero-offer">
    <p><b>¿Con ganas de entrenar hoy?</b> Tu semana quedaría así: ${plan}${p.days.length < 3 ? ' (una sesión menos esta semana)' : ''}. Siempre con un día de descanso entre sesiones.</p>
    <button class="btn hero-btn" data-action="shift-week">💪 Entrenar hoy · Rutina ${todayR}</button>
  </div>`;
}

function viewHoy() {
  const d = today();
  const w = curWeek();
  const phase = phaseFor(w);
  const plan = dayPlan(db.settings.startDate, d);
  const totals = dayTotals(db.nutrition[d]);
  const s = db.settings;
  const weightToday = db.weights.find((x) => x.date === d);
  const lastNight = db.sleep[d];
  const water = db.water[d] || 0;
  const weekDone = w >= 1 ? weekCompliance(db, w).total : 0;

  const review = isReviewWeek(w)
    ? `<div class="alert"><span class="alert-icon">📊</span><div><b>Semana de revisión</b>
        <p>Medí flexiones y dominadas máximas, compará cargas, peso y medidas.</p>
        <div class="row wrap"><a class="btn sm" href="#/progreso" data-action="goto-tests">Registrar tests</a><a class="btn sm" href="#/semana">Revisión semanal</a></div></div></div>`
    : '';

  return `
    <header class="page-head">
      <div><p class="eyebrow">${greeting()}</p><h1>${cap(longDate(d))}</h1></div>
      ${w >= 1 && w <= TOTAL_WEEKS ? `<a class="week-badge" href="#/semana" aria-label="Semana ${w} de ${TOTAL_WEEKS}"><b>${w}</b><span>/${TOTAL_WEEKS}</span></a>` : ''}
    </header>
    ${heroHTML(d, plan)}
    ${fatigueHTML()}
    ${review}
    ${evalAlertHTML()}
    ${w >= 1 ? `<section class="card">
      <div class="card-title"><div><span class="kicker">${esc(phase.name)}</span><h2>Esta semana</h2></div>
        <span class="pill">${weekDone}/3 sesiones</span></div>
      ${weekDotsHTML(w)}
      ${streakHTML()}
      ${db.schedule[w] ? `<div class="note info small row between"><span>📅 Semana reorganizada: ${db.schedule[w].map((di) => DAY_SHORT[di]).join(' · ')}</span><button class="btn sm ghost" data-action="shift-undo">Deshacer</button></div>` : ''}
      <p class="small muted" style="margin-top:10px">${esc(phase.focus)}</p>
      ${missedNote(w)}
    </section>` : ''}
    <section class="card">
      <div class="card-title"><h2>Nutrición de hoy</h2><a href="#/comida" class="link">Registrar ›</a></div>
      <div class="rings">
        ${ring(totals.kcal, s.kcal, { label: 'Calorías', unit: 'kcal', tone: 'kcal' })}
        ${ring(totals.protein, s.proteinMin, { label: 'Proteína', unit: 'g', tone: 'protein' })}
        ${ring(water, s.waterGoal, { label: 'Agua', unit: 'vasos', tone: 'water' })}
      </div>
      <div class="water-row">
        <span class="small muted">Vaso de 250 ml</span>
        <div class="row"><button class="icon-btn" data-action="water" data-d="-1" aria-label="Quitar vaso">${ICON.minus}</button>
        <button class="icon-btn accent" data-action="water" data-d="1" aria-label="Agregar vaso">${ICON.plus}</button></div>
      </div>
    </section>
    <section class="card">
      <h2>Registro de la mañana</h2>
      ${weightTrendHTML()}
      <div class="grid2">
        <label class="tile-input"><span class="tile-icon">⚖️</span><span class="tile-label">Peso en ayunas</span>
          <span class="tile-field"><input id="q-weight" inputmode="decimal" placeholder="${fmt(s.weightRef)}" value="${weightToday ? fmt(weightToday.kg) : ''}"><em>kg</em></span></label>
        <label class="tile-input"><span class="tile-icon">😴</span><span class="tile-label">Sueño anoche</span>
          <span class="tile-field"><input id="q-sleep" inputmode="decimal" placeholder="7,5" value="${lastNight !== undefined ? fmt(lastNight) : ''}"><em>h</em></span></label>
      </div>
      <button class="btn block" style="margin-top:12px" data-action="quick-save">Guardar</button>
      ${lastNight !== undefined && lastNight < 6 ? '<div class="note warn small">Dormiste poco: si te sentís agotado, reducí una serie por ejercicio o cambiá la sesión por descanso.</div>' : ''}
    </section>
    ${backupReminderHTML()}`;
}

function streakHTML() {
  const st = streakInfo(db, today());
  const msg = st.current >= 2 ? '¡Seguí así!' : st.current === 1 ? 'Primera semana completa' : 'Completá 3/3 para empezar una racha';
  return `<div class="streak">
    <span class="streak-fire ${st.current ? 'on' : ''}">🔥</span>
    <div class="grow"><b>${plural(st.current, 'semana', 'semanas')} seguidas</b><span>${msg}</span></div>
    <div class="streak-best"><b>${st.best}</b><span>mejor</span></div>
  </div>`;
}

function weightTrendHTML() {
  const t = weightTrend(db.weights, today());
  if (t.last7 === null) return '';
  const d = t.delta;
  const dTxt = d === null ? 'Sin datos de la semana anterior' : `${d > 0 ? '+' : ''}${fmt(d, 2)} kg vs. semana anterior`;
  const cls = d === null ? '' : d >= 0.05 ? 'up' : d <= -0.05 ? 'down' : 'flat';
  return `<a class="trend" href="#/progreso" data-action="goto-weight">
    <div><span class="kicker">Promedio 7 días</span><b>${fmt(t.last7, 1)} kg</b><span class="trend-delta ${cls}">${dTxt}</span></div>
    ${sparkline(t.points.map((p) => p.kg))}
  </a>`;
}

function waterStepper(d) {
  const n = db.water[d] || 0;
  return `<div class="water-row"><span><b>${n}</b> / ${db.settings.waterGoal} vasos <span class="small muted">(250 ml)</span></span>
    <div class="row"><button class="icon-btn" data-action="water" data-d="-1" aria-label="Quitar vaso">${ICON.minus}</button>
    <button class="icon-btn accent" data-action="water" data-d="1" aria-label="Agregar vaso">${ICON.plus}</button></div></div>`;
}

function weekDotsHTML(w) {
  const dates = weekDates(db.settings.startDate, w);
  const t = today();
  return `<div class="week-strip">${dates.map((d) => {
    const p = dayPlan(db.settings.startDate, d);
    const sess = db.sessions.find((s) => s.date === d);
    const isTrain = p === 'A' || p === 'B';
    let cls = isTrain ? 'train' : 'off';
    if (sess) cls = 'done';
    else if (isTrain && d < t) cls += ' missed';
    if (d === t) cls += ' today';
    const label = sess ? '✓' : isTrain ? p : db.rests[d] === 'walk' ? '🚶' : '';
    return `<div class="day ${cls}"><span>${dayName(d).slice(0, 1).toUpperCase()}</span><b>${label}</b></div>`;
  }).join('')}</div>`;
}

function missedNote(w) {
  if (w < 1) return '';
  const t = today();
  const missed = weekDates(db.settings.startDate, w).filter((d) => d < t && scheduledRoutine(db.settings.startDate, d) && !db.sessions.some((s) => s.date === d));
  return missed.length ? '<div class="note info small">¿Perdiste una sesión? Seguí con la siguiente prevista: no hagas dos entrenamientos juntos.</div>' : '';
}

// ---------- Pantalla: Entreno ----------
function viewEntreno() {
  if (db.draft) return viewSession();
  const d = today();
  const planned = scheduledRoutine(db.settings.startDate, d);
  const done = db.sessions.find((s) => s.date === d);
  const shift = !planned && !db.sessions.some((s) => s.date === d) ? todayShift(d) : null;
  const suggestion = planned || shift?.routine || nextRoutine();
  const sh = shift ? ' data-shift="1"' : '';
  const other = suggestion === 'A' ? 'B' : 'A';
  const rec = ui.recovery;

  let action = '';
  if (rec === 'mal') {
    action = `<div class="note warn small">Con poco descanso conviene reducir una serie por ejercicio o cambiar la sesión por descanso o caminata suave.</div>
      <div class="stack">
        <button class="btn primary block lg" data-action="start" data-r="${suggestion}" data-reduced="1"${sh}>${ICON.play} Rutina ${suggestion} reducida</button>
        <button class="btn block" data-action="rest-instead">Mejor descanso o caminata</button>
      </div>`;
  } else if (rec) {
    action = `<button class="btn primary block lg" data-action="start" data-r="${suggestion}"${sh}>${ICON.play} Empezar Rutina ${suggestion}</button>
      <button class="btn ghost block" data-action="start" data-r="${other}"${sh}>Hacer Rutina ${other} en su lugar</button>`;
  }

  const recent = [...db.sessions].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 15);
  const routineCard = (r) => `<div class="routine-card ${r === suggestion ? 'on' : ''}">
      <div class="routine-letter">${r}</div>
      <ol>${ROUTINES[r].map((id) => { const e = EXERCISES[id]; return `<li class="${e.optional ? 'opt' : ''}"><span>${e.name}${e.optional ? ' <em>opcional</em>' : ''}</span><small>${e.sets}×${repText(e).replace(' por pierna', '/p')}</small></li>`; }).join('')}</ol>
    </div>`;
  return `
    <header class="page-head"><div><p class="eyebrow">${planned ? 'Hoy toca' : shift ? 'Podés entrenar hoy' : 'Próxima sesión'}</p><h1>Rutina ${suggestion}</h1></div></header>
    ${done ? `<div class="note ok small">Ya registraste la Rutina ${done.routine} hoy. ¡Buen trabajo!</div>` : ''}
    ${fatigueHTML()}
    ${shift ? `<div class="note ok small"><b>Hoy es día de descanso, pero ayer no entrenaste:</b> podés entrenar. Al empezar, tu semana queda ${shift.plan}${shift.days.length < 3 ? ' (una sesión menos)' : ''}, con un día de descanso entre sesiones.</div>`
      : !planned && !done ? '<div class="note info small">Hoy toca descansar. No entrenes dos días seguidos ni sumes un cuarto día hasta llevar varias semanas recuperándote bien.</div>' : ''}
    <section class="card">
      <h2>¿Cómo llegás hoy?</h2>
      <div class="choices">
        ${[['bien', '😀', 'Bien'], ['regular', '😐', 'Regular'], ['mal', '😫', 'Agotado']].map(([k, e, l]) => `<button class="choice ${rec === k ? 'on' : ''}" data-action="recovery" data-v="${k}"><span>${e}</span>${l}</button>`).join('')}
      </div>
      <div class="start-area">${action || '<p class="muted small center">Elegí cómo te sentís para empezar.</p>'}</div>
    </section>
    <section class="card">
      <h2>Rutinas</h2>
      <div class="routines">${routineCard('A')}${routineCard('B')}</div>
    </section>
    <section class="card">
      <h2>Historial</h2>
      ${recent.length ? `<ul class="list">${recent.map((s) => `<li><a class="item" href="#/sesion/${s.id}">
        <span class="hist-letter">${s.routine}</span>
        <span class="grow"><b>Rutina ${s.routine}</b>${s.reduced ? ' <span class="pill sm">reducida</span>' : ''}<br><span class="muted small">${cap(longDate(s.date))} · semana ${s.week}${s.durationMin ? ` · ${s.durationMin} min` : ''}</span></span><span class="chev"></span></a></li>`).join('')}</ul>`
        : emptyState('🏋️', 'Todavía no hay sesiones', 'Tu primera sesión aparecerá acá.')}
    </section>`;
}

function emptyState(icon, title, text) {
  return `<div class="empty"><span>${icon}</span><b>${title}</b><p>${text}</p></div>`;
}

function nextRoutine() {
  // Próxima rutina según el calendario (busca el próximo día de entrenamiento).
  for (let i = 0; i < 7; i++) {
    const r = scheduledRoutine(db.settings.startDate, addDays(today(), i));
    if (r) return r;
  }
  return 'A';
}

function newDraft(routine, reduced, date = today()) {
  return {
    id: uid(), date, routine, reduced, createdAt: Date.now(), startedAt: Date.now(),
    week: weekNumber(db.settings.startDate, date), warmup: WARMUP.map(() => false), notes: '', energy: null,
    exercises: ROUTINES[routine].map((id) => {
      const ex = EXERCISES[id];
      const last = lastExerciseLog(db.sessions, id, date);
      const planned = Math.max(1, ex.sets - (reduced ? 1 : 0));
      return {
        id, plannedSets: planned, load: last ? (last.load || '') : ex.startLoad || '', variant: last?.variant || '', notes: '',
        feel: [], technique: '', painOn: false, pain: '', nextGoal: '', skipped: false,
        sets: Array.from({ length: planned }, () => ({ reps: '', rir: '', done: false })),
      };
    }),
  };
}

function viewSession() {
  const dr = db.draft;
  const warmDone = dr.warmup.filter(Boolean).length;
  const active = dr.exercises.filter((e) => !e.skipped);
  const allSets = active.flatMap((e) => e.sets);
  const setsDone = allSets.filter((s) => s.done).length;
  const exDone = active.filter((e) => e.sets.length && e.sets.every((s) => s.done)).length;
  const exTotal = active.length;
  const current = dr.exercises.findIndex((e) => !e.skipped && !e.sets.every((s) => s.done));

  const cards = dr.exercises.map((e, i) => {
    const ex = EXERCISES[e.id];
    const last = lastExerciseLog(db.sessions, e.id, dr.date, dr.editingId);
    const adv = progressionAdvice(ex, last, ex.loaded ? loadsMap() : null);
    const complete = e.sets.length > 0 && e.sets.every((s) => s.done);
    const open = !complete || ui.openEx.has(i);
    const summary = `${Number(e.load) > 0 ? `${fmt(e.load, Number(e.load) % 1 ? 1 : 0)} kg · ` : ''}${e.sets.map((s) => s.reps || '–').join(' / ')}`;
    const head = `<button class="ex-head" data-action="ex-toggle" data-i="${i}" ${complete ? '' : 'tabindex="-1"'}>
        <span class="ex-num">${complete ? ICON.check : i + 1}</span>
        <span class="grow"><span class="ex-name">${ex.name}${ex.optional ? ' <span class="pill sm">Opcional</span>' : ''}</span>
        <span class="ex-meta">${complete && !open ? summary : `${e.plannedSets} × ${repText(ex)} · descanso ${restText(ex.rest)}`}</span></span>
        ${complete ? `<span class="chev ${open ? 'up' : ''}"></span>` : ''}</button>`;
    if (e.skipped) {
      return `<section class="card ex skipped collapsed" id="ex-${i}"><div class="ex-head"><span class="ex-num">–</span>
        <span class="grow"><span class="ex-name">${ex.name} <span class="pill sm">Opcional</span></span><span class="ex-meta">Omitido hoy</span></span>
        <button class="btn sm ghost" data-action="ex-skip" data-i="${i}">Hacerlo</button></div></section>`;
    }
    if (!open) return `<section class="card ex complete collapsed" id="ex-${i}">${head}</section>`;

    return `<section class="card ex ${complete ? 'complete' : ''} ${i === current ? 'current' : ''}" id="ex-${i}">
      ${head}
      ${last ? `<div class="ex-last"><span class="pill sm">Última vez</span> ${loadText(last.load)}${last.variant ? ` · ${esc(last.variant)}` : ''} · ${last.sets.map((s) => s.reps || '–').join(' / ')}</div>` : ''}
      <div class="muscles"><span class="m-primary">${ex.primary.join(' · ')}</span>${ex.secondary.map((m) => `<span>${esc(m)}</span>`).join('')}</div>
      ${last?.nextGoal ? `<div class="goal">🎯 <b>Objetivo de hoy:</b> ${esc(last.nextGoal)}</div>` : ''}
      <div class="note ${adv.level} small">${esc(adv.text)}</div>
      <div class="grid2">
        <label class="field"><span>${ex.loaded ? 'Carga (kg)' : 'Lastre (kg)'}</span>
          <input inputmode="decimal" data-bind="load" data-i="${i}" value="${esc(e.load)}" placeholder="${ex.loaded ? 'kg' : 'opcional'}">
          ${ex.loaded ? `<span class="hint" id="plates-${i}">${esc(plateHint(e.load))}</span>` : ''}</label>
        <label class="field"><span>Variante</span>
          <input data-bind="variant" data-i="${i}" value="${esc(e.variant)}" placeholder="${ex.loaded ? 'p. ej. bajada 3 s' : 'p. ej. inclinadas'}"></label>
      </div>
      <div class="sets">
        <div class="set-row set-head"><span>Serie</span><span>Reps${ex.perSide ? ' por pierna' : ''}</span><span>Reserva</span><span></span></div>
        ${e.sets.map((st, j) => `<div class="set-row ${st.done ? 'done' : ''}">
          <span class="set-n">${j + 1}</span>
          <div class="reps-step">
            <button data-action="rep-step" data-i="${i}" data-j="${j}" data-d="-1" aria-label="Menos">${ICON.minus}</button>
            <input inputmode="numeric" data-bind="reps" data-i="${i}" data-j="${j}" value="${esc(st.reps)}" placeholder="${last?.sets[j]?.reps || ex.repMin}" aria-label="Repeticiones serie ${j + 1}">
            <button data-action="rep-step" data-i="${i}" data-j="${j}" data-d="1" aria-label="Más">${ICON.plus}</button>
          </div>
          <select data-bind="rir" data-i="${i}" data-j="${j}" aria-label="Repeticiones en reserva serie ${j + 1}">
            ${['', '0', '1', '2', '3', '4+'].map((v) => `<option value="${v}" ${String(st.rir) === v ? 'selected' : ''}>${v === '' ? '–' : v}</option>`).join('')}
          </select>
          <button class="check ${st.done ? 'on' : ''}" data-action="set-done" data-i="${i}" data-j="${j}" aria-label="Marcar serie ${j + 1} como hecha">${ICON.check}</button>
        </div>`).join('')}
      </div>
      <div class="ex-tools">
        ${ex.optional && !e.sets.some((x) => x.done) ? `<button class="btn sm ghost" data-action="ex-skip" data-i="${i}">Omitir hoy</button>` : ''}
        <button class="btn sm ghost" data-action="set-add" data-i="${i}">+ Serie</button>
        ${e.sets.length > 1 ? `<button class="btn sm ghost" data-action="set-remove" data-i="${i}">− Serie</button>` : ''}
        <button class="btn sm ghost" data-action="timer-start" data-sec="${ex.rest[0]}">${ICON.clock} ${restText([ex.rest[0], ex.rest[0]])}</button>
      </div>
      <details><summary>Cómo hacerlo bien</summary>${exerciseSVG(e.id)}<ul class="plain small">${ex.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        <h3>Errores frecuentes</h3><ul class="plain small errors">${ex.errors.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        ${ex.accessory ? `<div class="note info small"><b>Complementario: ${esc(ex.accessory.name)} ${ex.accessory.dose}.</b> ${ex.accessory.tips.map(esc).join(' ')}</div>` : ''}</details>
      ${techBlockHTML(e, i, ex, adv)}
    </section>`;
  }).join('');

  return `
    <div class="session-top">
      <div class="row between"><div><span class="eyebrow">${cap(longDate(dr.date))} · semana ${dr.week}${dr.editingId ? ' · editando' : ''}</span>
        <h1>Rutina ${dr.routine}${dr.reduced ? ' <span class="pill sm">reducida</span>' : ''}</h1></div>
        <span class="session-count"><b>${exDone}</b>/${exTotal}</span></div>
      <div class="progress"><span style="width:${allSets.length ? (setsDone / allSets.length) * 100 : 0}%"></span></div>
    </div>
    <section class="card warmup">
      <details ${warmDone < WARMUP.length && setsDone === 0 ? 'open' : ''}><summary><b>🔥 Calentamiento</b> <span class="pill sm">${warmDone}/${WARMUP.length}</span></summary>
        <div class="warm-list">${WARMUP.map((w, k) => `<label class="warm-item ${dr.warmup[k] ? 'on' : ''}"><input type="checkbox" data-bind="warmup" data-k="${k}" ${dr.warmup[k] ? 'checked' : ''}><span>${esc(w)}</span></label>`).join('')}</div>
        <p class="muted small">Debe preparar, no cansar. Terminá cada serie con 1–3 repeticiones en reserva.</p>
      </details>
    </section>
    ${cards}
    <section class="card">
      <h2>Terminar sesión</h2>
      ${(() => { const notDone = dr.exercises.filter((e) => !e.skipped && !e.sets.every((x) => x.done)).length; return notDone ? `<div class="note warn small">Quedan ${plural(notDone, 'ejercicio', 'ejercicios')} sin todas las series marcadas.</div>` : '<div class="note ok small">✓ Completaste todas las series.</div>'; })()}
      <span class="field-label">Intensidad percibida</span>
      <div class="chips">${INTENSITY.map(([k, l]) => `<button class="chip ${dr.intensity === k ? 'on' : ''}" data-action="sess-int" data-v="${k}">${l}</button>`).join('')}</div>
      <span class="field-label" style="margin-top:12px">¿Fatiga excesiva?</span>
      <div class="chips"><button class="chip ${dr.fatigue === 'no' ? 'on' : ''}" data-action="sess-fat" data-v="no">No</button><button class="chip ${dr.fatigue === 'yes' ? 'on' : ''}" data-action="sess-fat" data-v="yes">Sí</button></div>
      <span class="field-label" style="margin-top:12px">¿Cómo fue tu energía?</span>
      <div class="rating">${[1, 2, 3, 4, 5].map((n) => `<button data-action="energy" data-v="${n}" class="${dr.energy === n ? 'on' : ''}">${['😩', '😕', '😐', '🙂', '💪'][n - 1]}<small>${n}</small></button>`).join('')}</div>
      <label class="field" style="margin-top:12px"><span>Notas de la sesión</span>
        <textarea data-bind="notes" placeholder="Sueño, energía, molestias…">${esc(dr.notes)}</textarea></label>
      <div class="stack" style="margin-top:14px">
        <button class="btn primary block lg" data-action="finish">${ICON.check} Guardar sesión</button>
        <button class="btn ghost danger block" data-action="discard">${dr.editingId ? 'Cancelar edición' : 'Descartar sesión'}</button>
      </div>
    </section>`;
}

/** Texto para la pantalla de descanso: qué viene después. */
function nextSetText(dr) {
  for (const e of dr.exercises.filter((x) => !x.skipped)) {
    const j = e.sets.findIndex((s) => !s.done);
    if (j === -1) continue;
    const ex = EXERCISES[e.id];
    const load = Number(parseNum(e.load)) > 0 ? ` · ${fmt(parseNum(e.load), 0)} kg` : '';
    return `<span class="kicker">A continuación</span><b>${esc(ex.name)}</b><span>Serie ${j + 1} de ${e.sets.length} · ${repText(ex)} reps${load}</span>`;
  }
  return '<span class="kicker">¡Último ejercicio hecho!</span><b>Guardá la sesión</b><span>Bajá hasta «Terminar sesión».</span>';
}

function celebrationHTML(s) {
  const st = sessionStats(s);
  const prs = detectPRs(db.sessions, s);
  const streak = streakInfo(db, today());
  const wk = weekCompliance(db, s.week || 1);
  const confetti = Array.from({ length: 18 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--d:${(i % 6) * 0.12}s;--r:${(i * 53) % 360}deg"></i>`).join('');
  return `<section class="celebrate">
      <div class="confetti" aria-hidden="true">${confetti}</div>
      <span class="celebrate-emoji">${prs.length ? '🏆' : '🎉'}</span>
      <h1>¡Sesión completada!</h1>
      <p>Rutina ${s.routine} · semana ${s.week} · ${wk.total}/3 esta semana</p>
      <div class="stat-grid">
        <div><b>${st.minutes === null ? '—' : st.minutes < 1 ? '<1' : st.minutes}</b><span>minutos</span></div>
        <div><b>${st.sets}</b><span>series</span></div>
        <div><b>${st.reps}</b><span>repeticiones</span></div>
        <div><b>${fmt(st.volume, 0)}</b><span>kg movidos</span></div>
      </div>
      ${prs.length ? `<div class="pr-list">${prs.map((p) => `<div>🏆 ${esc(prText(p))}</div>`).join('')}</div>` : ''}
      ${s.intensity || s.fatigue ? `<p class="celebrate-meta">${s.intensity ? `Intensidad: ${INTENSITY.find((x) => x[0] === s.intensity)?.[1]}` : ''}${s.intensity && s.fatigue ? ' · ' : ''}${s.fatigue ? `Fatiga excesiva: ${s.fatigue === 'yes' ? 'sí' : 'no'}` : ''}</p>` : ''}
      ${streak.current ? `<p class="celebrate-streak">🔥 Racha: ${plural(streak.current, 'semana', 'semanas')} seguidas</p>` : ''}
      <p class="celebrate-tip">Ahora: desayuno con proteína y carbohidratos, y a descansar bien esta noche.</p>
      <a class="btn hero-btn" href="#/hoy">Volver al inicio</a>
    </section>`;
}

const TECH_LABEL = { ok: '✓ técnica', partial: '~ técnica a medias', bad: '✗ técnica a mejorar' };
function exTechLine(e) {
  const parts = [];
  if (e.technique) parts.push(`<span class="pill sm tech-${e.technique}">${TECH_LABEL[e.technique]}</span>`);
  if (e.feel?.length) parts.push(`<span class="small muted">Sentido en: ${e.feel.map(esc).join(', ')}</span>`);
  if (e.pain) parts.push(`<span class="small" style="color:var(--bad)">⚠️ Molestia: ${esc(e.pain)}</span>`);
  if (e.nextGoal) parts.push(`<span class="small">🎯 ${esc(e.nextGoal)}</span>`);
  return parts.length ? `<div class="tech-line">${parts.join('')}</div>` : '';
}
function extraSetsHTML(s) {
  const x = extraSets(s);
  return x.length ? `<div class="note info small">Registraste más series de las planificadas en ${x.map((e) => `${exName(e.id)} (${e.done} de ${e.planned})`).join(', ')}. Está bien si fue a propósito; si no, ajustá la próxima vez para no sumar volumen sin querer.</div>` : '';
}

function techBlockHTML(e, i, ex, adv) {
  const filled = e.technique || (e.feel && e.feel.length) || e.painOn || e.notes || e.nextGoal;
  const allDone = e.sets.length && e.sets.every((x) => x.done);
  const muscles = [...ex.primary, ...ex.secondary];
  const tech = [['ok', '✓ Sí'], ['partial', '~ A medias'], ['bad', '✗ No']];
  return `<details class="tech" ${allDone || filled ? 'open' : ''}><summary>Técnica, sensaciones y objetivo${e.technique ? ` <span class="pill sm tech-${e.technique}">${tech.find((t) => t[0] === e.technique)[1]}</span>` : ''}</summary>
    <span class="field-label">¿Mantuviste la técnica?</span>
    <div class="seg tri">${tech.map(([k, l]) => `<button data-action="ex-tech" data-i="${i}" data-v="${k}" class="${e.technique === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <span class="field-label">¿Dónde lo sentiste?</span>
    <div class="chips">${muscles.map((m, k) => `<button class="chip ${(e.feel || []).includes(m) ? 'on' : ''}" data-action="ex-feel" data-i="${i}" data-m="${k}">${esc(m)}</button>`).join('')}</div>
    <p class="hint">${FEEL_NOTE}</p>
    <span class="field-label" style="margin-top:12px">Molestias o dolor</span>
    <div class="chips"><button class="chip ${!e.painOn ? 'on' : ''}" data-action="ex-pain" data-i="${i}" data-v="0">Ninguna</button><button class="chip ${e.painOn ? 'on' : ''}" data-action="ex-pain" data-i="${i}" data-v="1">Sí</button></div>
    ${e.painOn ? `<input style="margin-top:8px" data-bind="pain" data-i="${i}" value="${esc(e.pain || '')}" placeholder="¿Dónde y cómo? p. ej. hombro derecho, leve">` : ''}
    <label class="field" style="margin-top:12px"><span>Observaciones</span><textarea data-bind="exnotes" data-i="${i}" placeholder="Opcional">${esc(e.notes)}</textarea></label>
    <label class="field" style="margin-top:10px"><span>🎯 Próximo objetivo</span><input data-bind="nextGoal" data-i="${i}" value="${esc(e.nextGoal || '')}" placeholder="p. ej. ${esc(goalPlaceholder(ex, e))}"></label>
  </details>`;
}
function goalPlaceholder(ex, e) {
  const load = parseNum(e.load);
  return `${load > 0 ? `${fmt(load, load % 1 ? 1 : 0)} kg · ` : ''}${e.plannedSets} × ${repText(ex)}${ex.loaded ? '' : ' limpias'}`;
}

function viewSessionDetail(id) {
  const s = db.sessions.find((x) => x.id === id);
  if (!s) return `<a class="back" href="#/entreno">‹ Entreno</a><p>Sesión no encontrada.</p>`;
  const st = sessionStats(s);
  const top = ui.celebrate === s.id ? celebrationHTML(s) : `<a class="back" href="#/entreno">‹ Entreno</a>
    <header class="page-head"><div><p class="eyebrow">${cap(longDate(s.date))}</p><h1>Rutina ${s.routine}</h1></div></header>
    <div class="stat-row"><div><b>${st.sets}</b><span>series</span></div><div><b>${st.reps}</b><span>reps</span></div><div><b>${fmt(st.volume, 0)}</b><span>kg</span></div><div><b>${st.minutes === null ? '—' : st.minutes < 1 ? '<1' : st.minutes}</b><span>min</span></div></div>`;
  return `${top}
    ${extraSetsHTML(s)}
    <p class="subtitle">Semana ${s.week}${s.reduced ? ' · reducida' : ''}${s.durationMin ? ` · ${s.durationMin} min` : ''}${s.energy ? ` · energía ${s.energy}/5` : ''}${s.intensity ? ` · ${INTENSITY.find((x) => x[0] === s.intensity)?.[1].toLowerCase()}` : ''}${s.fatigue === 'yes' ? ' · fatiga excesiva' : ''}</p>
    <div class="card"><table class="t"><thead><tr><th>Ejercicio</th><th>Carga</th><th class="num">Series</th></tr></thead><tbody>
      ${s.exercises.map((e) => `<tr><td>${EXERCISES[e.id].name}${e.variant ? `<br><span class="muted small">${esc(e.variant)}</span>` : ''}${e.notes ? `<br><span class="small">📝 ${esc(e.notes)}</span>` : ''}${exTechLine(e)}</td>
        <td>${loadText(e.load)}</td><td class="num">${e.sets.map((x) => `${x.reps}${x.rir !== '' && x.rir !== undefined ? `<span class="muted small">@${x.rir}</span>` : ''}`).join(' · ') || '—'}</td></tr>`).join('')}
    </tbody></table>
    ${s.notes ? `<p class="small">📝 ${esc(s.notes)}</p>` : ''}</div>
    ${(() => { const prs = detectPRs(db.sessions, s); return prs.length ? `<div class="card"><h2>🏆 Récords</h2><ul class="plain small">${prs.map((p) => `<li>${esc(prText(p))}</li>`).join('')}</ul></div>` : ''; })()}
    <div class="stack">
      <button class="btn block" data-action="edit-session" data-id="${s.id}">Editar</button>
      <button class="btn danger block" data-action="delete-session" data-id="${s.id}">Borrar sesión</button>
    </div>`;
}

// ---------- Pantalla: Progreso ----------
function viewProgreso() {
  const tabs = [['ejercicios', 'Ejercicios'], ['peso', 'Peso'], ['tests', 'Tests'], ['medidas', 'Medidas']];
  const body = { ejercicios: progEjercicios, peso: progPeso, tests: progTests, medidas: progMedidas }[ui.progressTab]();
  return `<header class="page-head"><div><p class="eyebrow">Se mide en semanas, no en días</p><h1>Progreso</h1></div></header>
    ${blockMapHTML()}
    <div class="seg">${tabs.map(([k, l]) => `<button data-action="ptab" data-v="${k}" class="${ui.progressTab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${body}`;
}

function blockMapHTML() {
  const map = blockMap(db, today());
  const cw = curWeek();
  const counts = map.flat().reduce((c, d) => ({ ...c, [d.state]: (c[d.state] || 0) + 1 }), {});
  const cell = (d) => {
    const inner = `<span>${d.state === 'done' || d.state === 'reduced' ? '✓' : d.state === 'adapted' ? '·' : d.routine}</span>`;
    const title = `${cap(longDate(d.date))} · Rutina ${d.routine}`;
    return d.sessionId ? `<a class="bm-cell ${d.state}" href="#/sesion/${d.sessionId}" title="${title}">${inner}</a>` : `<span class="bm-cell ${d.state}" title="${title}">${inner}</span>`;
  };
  const short = { Adaptación: 'Adapt.', Construcción: 'Construcción', Progresión: 'Progresión', Evaluación: 'Eval.' };
  const phaseBands = PHASES.map((p) => `<span style="grid-column:${p.from + 1} / ${p.to + 2}" title="${p.name}">${short[p.name] || p.name}</span>`).join('');
  return `<section class="card">
    <div class="card-title"><h2>Bloque de ${TOTAL_WEEKS} semanas</h2><span class="pill">${(counts.done || 0) + (counts.reduced || 0)}/${TOTAL_WEEKS * 3}</span></div>
    <div class="bm">
      <div class="bm-grid">
        <span></span>${['L', 'M', 'S'].map((x, i) => `<span class="bm-day" title="${['1.ª', '2.ª', '3.ª'][i]} sesión">${i + 1}</span>`).join('')}
        ${map.map((wk, i) => `<div class="bm-week ${i + 1 === cw ? 'now' : ''}"><span class="bm-n">${i + 1}</span>${wk.map(cell).join('')}</div>`).join('')}
      </div>
      <div class="bm-phases">${phaseBands}</div>
    </div>
    <div class="bm-legend"><span><i class="bm-cell done"></i>Hecha</span><span><i class="bm-cell reduced"></i>Reducida</span><span><i class="bm-cell adapted"></i>Descanso</span><span><i class="bm-cell missed"></i>Perdida</span></div>
  </section>`;
}

function progEjercicios() {
  const id = ui.progressEx;
  const ex = EXERCISES[id];
  const hist = exerciseHistory(db.sessions, id);
  const opts = Object.entries(ROUTINES).map(([r, ids]) => `<optgroup label="Rutina ${r}">${ids.map((x) => `<option value="${x}" ${x === id ? 'selected' : ''}>${EXERCISES[x].name}</option>`).join('')}</optgroup>`).join('');
  const goal = `${ex.sets} × ${ex.repMax}${ex.perSide ? ' por pierna' : ''}`;
  const usesLoad = hist.some((h) => h.load > 0);
  const last = lastExerciseLog(db.sessions, id);
  const adv = last ? progressionAdvice(ex, last, ex.loaded ? loadsMap() : null) : null;
  const maxLoad = hist.length ? Math.max(...hist.map((h) => h.load)) : 0;
  const bestSet = hist.length ? Math.max(...hist.filter((h) => h.load === maxLoad).flatMap((h) => h.reps)) : 0;
  const bestTotal = hist.length ? Math.max(...hist.map((h) => h.total)) : 0;
  return `<div class="card">
      <select data-bind="progress-ex" aria-label="Ejercicio">${opts}</select>
      <p class="small muted" style="margin-top:8px">Objetivo antes de aumentar dificultad: <b>${goal}</b>${ex.loaded ? ' con técnica estable' : ' limpias'}.</p>
      ${adv ? `<div class="note ${adv.level} small">${esc(adv.text)}</div>` : ''}
      ${hist.length ? `<div class="grid3" style="margin-top:8px">
        <div><div class="kicker">Sesiones</div><div class="big">${hist.length}</div></div>
        <div><div class="kicker">Mejor serie</div><div class="big">${bestSet}</div><span class="small muted">${loadText(maxLoad)}</span></div>
        <div><div class="kicker">Más reps</div><div class="big">${bestTotal}</div><span class="small muted">totales</span></div></div>` : ''}
    </div>
    ${usesLoad ? `<div class="card"><h2>Carga (kg)</h2>${lineChart(hist.map((h) => ({ label: shortDate(h.date), y: h.load })), { unit: 'kg', decimals: 1 })}</div>` : ''}
    ${(() => {
      const th = evalHistory(db, id);
      const recent = exerciseHistory(db.sessions, id).length ? db.sessions.filter((x) => x.exercises.some((e) => e.id === id && e.technique)).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-6) : [];
      if (!th.length && !recent.length) return '';
      return `<div class="card"><div class="card-title"><h2>Técnica</h2><a class="link" href="#/evaluacion" data-action="eval-pick" data-ex="${id}">Evaluaciones ›</a></div>
        ${th.length ? `<div class="score-row">${th.map((h) => `<div><span class="score-badge ${scoreClass(h.score)}">${h.score ?? '—'}%</span><small>sem. ${h.week}</small></div>`).join('')}</div>` : ''}
        ${recent.length ? `<p class="small muted" style="margin-top:8px">Autoevaluación por sesión: ${recent.map((x) => { const e = x.exercises.find((y) => y.id === id); return `<span class="pill sm tech-${e.technique}">${shortDate(x.date)}</span>`; }).join(' ')}</p>` : ''}
      </div>`;
    })()}
    <div class="card"><h2>Repeticiones totales</h2>${lineChart(hist.map((h) => ({ label: shortDate(h.date), y: h.total })), { unit: 'reps' })}</div>
    <div class="card"><h2>Historial</h2>
      ${hist.length ? `<table class="t"><thead><tr><th>Fecha</th><th>Carga</th><th class="num">Reps</th></tr></thead><tbody>
        ${[...hist].reverse().map((h) => `<tr><td>${shortDate(h.date)}</td><td>${loadText(h.load)}${h.variant ? `<br><span class="muted small">${esc(h.variant)}</span>` : ''}</td><td class="num">${h.reps.join(' · ')}</td></tr>`).join('')}
      </tbody></table>` : '<p class="muted small">Sin registros todavía.</p>'}</div>`;
}

function progPeso() {
  const weeks = weeklyWeightAverages(db.weights);
  const adv = weightAdvice(db.weights, today());
  const recent = [...db.weights].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 14);
  return `<div class="card"><h2>Registrar peso</h2>
      <p class="small muted">3–4 mañanas por semana, después de ir al baño y antes de desayunar.</p>
      <div class="grid2"><label class="field"><span>Fecha</span><input type="date" id="w-date" value="${today()}" max="${today()}"></label>
      <label class="field"><span>Peso (kg)</span><input id="w-kg" inputmode="decimal" placeholder="${fmt(db.settings.weightRef)}"></label></div>
      <button class="btn primary block" style="margin-top:10px" data-action="weight-add">Guardar</button></div>
    <div class="card"><h2>Tendencia</h2><div class="note ${adv.level === 'ok' ? 'ok' : adv.level === 'wait' ? 'info' : 'warn'} small">${esc(adv.text)}</div>
      <p class="small muted">Objetivo: subida lenta de 0,1–0,25 kg por semana usando el promedio semanal.</p>
      ${lineChart(weeks.map((w) => ({ label: shortDate(w.monday), y: w.avg })), { unit: 'kg', decimals: 1 })}</div>
    <div class="card"><h2>Promedios semanales</h2>
      ${weeks.length ? `<table class="t"><thead><tr><th>Semana del</th><th class="num">Pesajes</th><th class="num">Promedio</th></tr></thead><tbody>
      ${[...weeks].reverse().map((w) => `<tr><td>${shortDate(w.monday)}</td><td class="num">${w.n}</td><td class="num"><b>${fmt(w.avg, 2)}</b> kg</td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Sin datos.</p>'}</div>
    <div class="card"><h2>Últimos pesajes</h2>
      ${recent.length ? `<ul class="list">${recent.map((w) => `<li class="row between"><span>${longDate(w.date)}</span><span><b>${fmt(w.kg)}</b> kg <button class="btn sm danger" data-action="weight-del" data-date="${w.date}" aria-label="Borrar">✕</button></span></li>`).join('')}</ul>` : '<p class="muted small">Sin datos.</p>'}</div>`;
}

function progTests() {
  const tests = [...db.tests].sort((a, b) => (a.date < b.date ? -1 : 1));
  return `<div class="card"><h2>Test cada 4 semanas</h2>
      <p class="small muted">Repeticiones máximas limpias. No hagas pruebas máximas todas las semanas. Punto de partida: flexiones ${BASELINE.pushups}, dominadas ${BASELINE.pullups}.</p>
      <div class="grid3"><label class="field"><span>Fecha</span><input type="date" id="t-date" value="${today()}" max="${today()}"></label>
      <label class="field"><span>Flexiones</span><input id="t-push" inputmode="numeric"></label>
      <label class="field"><span>Dominadas</span><input id="t-pull" inputmode="numeric"></label></div>
      <button class="btn primary block" style="margin-top:10px" data-action="test-add">Guardar test</button></div>
    <div class="card"><h2>Flexiones máximas</h2>${lineChart(tests.filter((t) => t.pushups != null).map((t) => ({ label: shortDate(t.date), y: t.pushups })), { unit: 'reps' })}</div>
    <div class="card"><h2>Dominadas máximas</h2>${lineChart(tests.filter((t) => t.pullups != null).map((t) => ({ label: shortDate(t.date), y: t.pullups })), { unit: 'reps' })}</div>
    ${tests.length ? `<div class="card"><table class="t"><thead><tr><th>Fecha</th><th class="num">Flex.</th><th class="num">Dom.</th><th></th></tr></thead><tbody>
      ${[...tests].reverse().map((t) => `<tr><td>${shortDate(t.date)}</td><td class="num">${t.pushups ?? '—'}</td><td class="num">${t.pullups ?? '—'}</td><td class="num"><button class="btn sm danger" data-action="test-del" data-id="${t.id}" aria-label="Borrar">✕</button></td></tr>`).join('')}</tbody></table></div>` : ''}`;
}

const MEASURES = [['waist', 'Cintura'], ['chest', 'Pecho'], ['arm', 'Brazo'], ['thigh', 'Muslo']];
function progMedidas() {
  const list = [...db.measures].sort((a, b) => (a.date < b.date ? -1 : 1));
  return `<div class="card"><h2>Medidas (cm, opcional)</h2>
      <label class="field"><span>Fecha</span><input type="date" id="m-date" value="${today()}" max="${today()}"></label>
      <div class="grid2" style="margin-top:8px">${MEASURES.map(([k, l]) => `<label class="field"><span>${l}</span><input id="m-${k}" inputmode="decimal"></label>`).join('')}</div>
      <button class="btn primary block" style="margin-top:10px" data-action="measure-add">Guardar</button>
      <p class="small muted">Si el peso sube rápido y la cintura aumenta mucho, reducí unas 100–150 kcal.</p></div>
    <div class="card"><h2>Cintura</h2>${lineChart(list.filter((m) => m.waist != null).map((m) => ({ label: shortDate(m.date), y: m.waist })), { unit: 'cm', decimals: 1 })}</div>
    <div class="card"><h2>Brazo</h2>${lineChart(list.filter((m) => m.arm != null).map((m) => ({ label: shortDate(m.date), y: m.arm })), { unit: 'cm', decimals: 1 })}</div>
    ${list.length ? `<div class="card"><table class="t"><thead><tr><th>Fecha</th>${MEASURES.map(([, l]) => `<th class="num">${l}</th>`).join('')}<th></th></tr></thead><tbody>
      ${[...list].reverse().map((m) => `<tr><td>${shortDate(m.date)}</td>${MEASURES.map(([k]) => `<td class="num">${m[k] != null ? fmt(m[k]) : '—'}</td>`).join('')}<td class="num"><button class="btn sm danger" data-action="measure-del" data-id="${m.id}" aria-label="Borrar">✕</button></td></tr>`).join('')}</tbody></table></div>` : ''}`;
}

// ---------- Pantalla: Comida ----------
function viewComida() {
  const d = ui.foodDate || today();
  const entries = db.nutrition[d] || [];
  const t = dayTotals(entries);
  const s = db.settings;
  const foods = [...db.customFoods.map((f) => ({ ...f, custom: true })), ...QUICK_FOODS];
  return `<header class="page-head"><div><p class="eyebrow">≈${s.kcal} kcal · ${s.proteinMin}–${s.proteinMax} g proteína</p><h1>Comida</h1></div></header>
    <div class="row between" style="margin-bottom:12px">
      <button class="btn sm" data-action="food-day" data-d="-1" aria-label="Día anterior">‹</button>
      <b>${d === today() ? 'Hoy · ' : ''}${cap(longDate(d))}</b>
      <button class="btn sm" data-action="food-day" data-d="1" aria-label="Día siguiente" ${d >= today() ? 'disabled' : ''}>›</button>
    </div>
    <div class="card">
      <div class="rings">
        ${ring(t.kcal, s.kcal, { label: 'Calorías', unit: 'kcal', tone: 'kcal' })}
        ${ring(t.protein, s.proteinMin, { label: 'Proteína', unit: 'g', tone: 'protein' })}
        ${ring(t.fat, s.fatMin, { label: 'Grasas', unit: 'g', tone: 'fat' })}
      </div>
      <p class="small muted center" style="margin-top:10px">Faltan <b>${fmt(Math.max(0, s.kcal - t.kcal), 0)} kcal</b> y <b>${fmt(Math.max(0, s.proteinMin - t.protein), 0)} g</b> de proteína. Carbohidratos: el resto. Valores aproximados.</p>
      ${waterStepper(d)}
    </div>
    <div class="card"><h2>Agregar rápido</h2>
      <div class="food-grid">${foods.map((f, i) => `<button data-action="food-quick" data-i="${i}"><span class="food-icon">${f.icon || (f.custom ? '⭐' : '🍽️')}</span><span class="food-name">${esc(f.name)}</span><small>${fmt(f.kcal, 0)} kcal · ${fmt(f.protein, 0)} g prot.</small></button>`).join('')}</div>
    </div>
    <div class="card"><h2>Otro alimento</h2>
      <label class="field"><span>Nombre</span><input id="f-name" placeholder="p. ej. Licuado de banana y avena"></label>
      <div class="grid3" style="margin-top:8px">
        <label class="field"><span>kcal</span><input id="f-kcal" inputmode="decimal"></label>
        <label class="field"><span>Proteína g</span><input id="f-prot" inputmode="decimal"></label>
        <label class="field"><span>Grasa g</span><input id="f-fat" inputmode="decimal"></label></div>
      <label class="checkline"><input type="checkbox" id="f-save"><span>Guardar como frecuente ★</span></label>
      <button class="btn primary block" data-action="food-add">Agregar</button>
    </div>
    <div class="card"><h2>Registrado</h2>
      ${entries.length ? `<ul class="list">${entries.map((e, i) => `<li class="row between"><span class="grow">${esc(e.name)}<br><span class="small muted">${fmt(e.kcal, 0)} kcal · ${fmt(e.protein, 0)} g prot. · ${fmt(e.fat, 0)} g grasa</span></span>
        <button class="btn sm danger" data-action="food-del" data-i="${i}" aria-label="Quitar">✕</button></li>`).join('')}</ul>` : '<p class="muted small">Nada registrado este día.</p>'}
    </div>
    ${db.customFoods.length ? `<div class="card"><details><summary>Gestionar frecuentes ★</summary><ul class="list">${db.customFoods.map((f, i) => `<li class="row between"><span>${esc(f.name)}</span><button class="btn sm danger" data-action="custom-del" data-i="${i}">Quitar</button></li>`).join('')}</ul></details></div>` : ''}
    <div class="card"><details><summary><b>Ejemplo de día del plan</b></summary>
      ${MEALS_EXAMPLE.map(([m, txt]) => `<h3>${m}</h3><p class="small">${txt}</p>`).join('')}</details>
      <details><summary><b>Si hay poco apetito</b></summary><ul class="plain small">${APPETITE_TIPS.map((x) => `<li>${x}</li>`).join('')}</ul></details>
      <details><summary><b>Antes y después de entrenar</b></summary>
        <p class="small"><b>Antes (opcional):</b> una banana, una tostada o un vaso de leche, y agua.</p>
        <p class="small"><b>Después:</b> desayuno con proteína y carbohidratos. Importa el total diario de proteína, no un batido inmediato.</p></details>
    </div>`;
}

// ---------- Pantalla: Más ----------
function viewMas() {
  const items = [
    ['#/semana', '📋', 'Revisión semanal', 'Lista de control y resumen para copiar'],
    ['#/evaluacion', '🎯', 'Evaluación técnica', 'Ejecución y control, semanas 1, 2, 4, 8 y 12'],
    ['#/guia', '📖', 'Guía del plan', 'Técnica, horarios, seguridad, sueño'],
    ['#/ajustes', '⚙️', 'Ajustes', 'Fecha de inicio, objetivos, discos, copias'],
  ];
  return `<header class="page-head"><div><p class="eyebrow">Herramientas</p><h1>Más</h1></div></header>
    <section class="card menu">${items.map(([h, i, t, d]) => `<a class="menu-item" href="${h}"><span class="menu-icon">${i}</span>
      <span class="grow"><b>${t}</b><span>${d}</span></span><span class="chev"></span></a>`).join('')}</section>
    <section class="card"><div class="card-title"><h2>Sueño</h2><span class="pill">objetivo 7–9 h</span></div>${sleepSummary()}</section>`;
}

function sleepSummary() {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(today(), -i));
  const vals = dates.map((d) => db.sleep[d]).filter((v) => typeof v === 'number');
  const a = vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : null;
  const pts = dates.reverse().filter((d) => typeof db.sleep[d] === 'number').map((d) => ({ label: shortDate(d), y: db.sleep[d] }));
  return `<p>Promedio últimos 7 días: <b>${fmt(a)}</b> h <span class="muted small">(objetivo 7–9 h)</span></p>
    ${a !== null && a < 7 ? '<div class="note warn small">Por debajo de 7 h: intentá acostarte entre 21:30 y 22:00.</div>' : ''}
    ${lineChart(pts, { unit: 'h', decimals: 1, height: 120 })}`;
}

function viewSemana() {
  const cw = Math.max(1, curWeek());
  const w = ui.week || cw;
  const st = weekStats(db, w);
  const rec = db.weekly[w] || {};
  const checks = rec.checks || {};
  const auto = {
    sessions: `${st.sessionsDone}/3 sesiones`,
    logged: plural(st.sessionsDone, 'sesión registrada', 'sesiones registradas'),
    protein: `${st.proteinDays}/${st.foodDays} días registrados ≥ ${db.settings.proteinMin} g`,
    kcal: st.avgKcal !== null ? `media ${fmt(st.avgKcal, 0)} kcal` : 'sin datos',
    weighed: plural(st.weighIns, 'pesaje', 'pesajes'),
    sleep: st.avgSleep !== null ? `media ${fmt(st.avgSleep)} h` : 'sin datos',
  };
  const field = (k, label, ph) => `<label class="field" style="margin-top:8px"><span>${label}</span><textarea data-bind="weekly" data-k="${k}" data-w="${w}" placeholder="${ph}">${esc(rec[k] || '')}</textarea></label>`;
  const rating = (k, label) => `<label class="field" style="margin-top:8px"><span>${label}</span></label><div class="rating">${[1, 2, 3, 4, 5].map((n) => `<button data-action="weekly-rate" data-k="${k}" data-w="${w}" data-v="${n}" class="${rec[k] === n ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  return `<a class="back" href="#/mas">‹ Más</a><header class="page-head"><div><h1>Revisión semanal</h1></div></header>
    <div class="row between" style="margin:8px 0 12px">
      <button class="btn sm" data-action="week-nav" data-d="-1" ${w <= 1 ? 'disabled' : ''}>‹</button>
      <b>Semana ${w} · ${shortDate(st.dates[0])}–${shortDate(st.dates[6])}</b>
      <button class="btn sm" data-action="week-nav" data-d="1" ${w >= cw ? 'disabled' : ''}>›</button></div>
    ${isReviewWeek(w) ? '<div class="note warn small"><b>Semana de revisión (cada 4):</b> registrá tests de flexiones y dominadas, medidas y compará cargas.</div>' : ''}
    <div class="card"><div class="grid2">
      <div><div class="kicker">Peso promedio</div><div class="big">${fmt(st.avgWeight, 2)}</div><span class="small muted">kg · ${plural(st.weighIns, 'pesaje', 'pesajes')}</span></div>
      <div><div class="kicker">Sueño promedio</div><div class="big">${fmt(st.avgSleep)}</div><span class="small muted">h · ${plural(st.sleepDays, 'noche', 'noches')}</span></div>
      <div><div class="kicker">Proteína media</div><div class="big">${fmt(st.avgProtein, 0)}</div><span class="small muted">g/día</span></div>
      <div><div class="kicker">Calorías medias</div><div class="big">${fmt(st.avgKcal, 0)}</div><span class="small muted">kcal/día</span></div>
    </div></div>
    <div class="card"><h2>Lista de control</h2>
      ${WEEKLY_CHECKS.map(([k, l]) => `<label class="checkline"><input type="checkbox" data-bind="weekly-check" data-k="${k}" data-w="${w}" ${checks[k] ? 'checked' : ''}><span>${l}${auto[k] ? `<br><span class="small muted">${auto[k]}</span>` : ''}</span></label>`).join('')}
    </div>
    <div class="card"><h2>Cómo fue la semana</h2>
      ${rating('energy', 'Energía general (1–5)')}
      ${rating('appetite', 'Apetito (1–5)')}
      ${field('issues', 'Molestias o dificultades', 'Opcional')}
      ${field('wins', 'Logros de la semana', 'p. ej. 3×12 de flexiones')}
      ${field('nextGoal', 'Objetivo de la próxima semana', 'p. ej. sumar 1 rep en dominadas')}
      <button class="btn primary block" style="margin-top:12px" data-action="weekly-copy" data-w="${w}">Copiar resumen (formato del plan)</button>
    </div>
    ${readinessHTML()}`;
}

function readinessHTML() {
  const r = fourthDayReadiness(db, today());
  const rows = r.checks.map((c) => `<tr><td>Semana ${c.week}</td><td class="num">${c.sessions ? '✓' : '✗'}</td><td class="num">${c.energy ? '✓' : '✗'}</td><td class="num">${c.sleep ? '✓' : '✗'}</td></tr>`).join('');
  return `<div class="card"><h2>¿Listo para un cuarto día?</h2>
    <p class="small muted">Criterio: 4 semanas seguidas con 3/3 sesiones, energía media ≥ 3,5, sueño medio ≥ 7 h y sin señales de fatiga.</p>
    ${r.ready ? '<div class="note ok small"><b>Cumplís los criterios.</b> Podrías sumar un cuarto día; definí antes qué rutina agregar para no recargar los mismos músculos en días seguidos.</div>'
      : `<div class="note info small">Todavía no: ${plural(r.okWeeks, 'semana cumple', 'semanas cumplen')} de las últimas 4${r.fatigue ? ' y hay señales de fatiga' : ''}. Seguí con 3 días.</div>`}
    ${rows ? `<table class="t"><thead><tr><th></th><th class="num">3/3</th><th class="num">Energía</th><th class="num">Sueño</th></tr></thead><tbody>${rows}</tbody></table>` : ''}
  </div>`;
}

function weeklySummaryText(w) {
  const st = weekStats(db, w);
  const rec = db.weekly[w] || {};
  const dayBlock = (idx, name) => {
    const date = st.dates[idx];
    const s = db.sessions.find((x) => x.date === date);
    if (!s) return `${name}:\nRutina: —\nEjercicios / cargas / repeticiones: —\nNotas: ${db.rests[date] === 'walk' ? 'caminata' : ''}`;
    const lines = s.exercises.map((e) => `  ${EXERCISES[e.id].name}: ${loadText(e.load)}${e.variant ? ` (${e.variant})` : ''} — ${e.sets.map((x) => x.reps).join('/')}`).join('\n');
    return `${name}:\nRutina: ${s.routine}${s.reduced ? ' (reducida)' : ''}\nEjercicios / cargas / repeticiones:\n${lines}\nNotas: ${s.notes || ''}`;
  };
  return `SEMANA: ${w} (${shortDate(st.dates[0])} – ${shortDate(st.dates[6])})
Peso promedio: ${fmt(st.avgWeight, 2)} kg
Promedio de horas de sueño: ${fmt(st.avgSleep)}
Energía general (1–5): ${rec.energy ?? ''}
Apetito (1–5): ${rec.appetite ?? ''}

${dayBlock(0, 'LUNES')}

${dayBlock(2, 'MIÉRCOLES')}

${dayBlock(5, 'SÁBADO')}

Proteína diaria aproximada: ${fmt(st.avgProtein, 0)} g
Calorías aproximadas: ${fmt(st.avgKcal, 0)} kcal
Molestias o dificultades: ${rec.issues || ''}
Logros de la semana: ${rec.wins || ''}
Objetivo de la próxima semana: ${rec.nextGoal || ''}`;
}

function viewGuia() {
  const tl = (rows) => `<ul class="timeline">${rows.map(([h, t]) => `<li><b>${h}</b><span>${t}</span></li>`).join('')}</ul>`;
  const sec = (title, body, open = false) => `<div class="card"><details ${open ? 'open' : ''}><summary><b>${title}</b></summary>${body}</details></div>`;
  return `<a class="back" href="#/mas">‹ Más</a><header class="page-head"><div><h1>Guía del plan</h1></div></header><p class="subtitle">Plan personal de hipertrofia en casa · v1.0</p>
    ${sec('Estructura semanal', `<p class="small">3 sesiones: lunes, miércoles y sábado. Martes y viernes: descanso o caminata suave. Jueves y domingo: descanso.</p>
      <table class="t"><thead><tr><th>Semana</th><th>Lun</th><th>Mié</th><th>Sáb</th></tr></thead><tbody>
      <tr><td>Impar (1, 3…)</td><td>A</td><td>B</td><td>A</td></tr><tr><td>Par (2, 4…)</td><td>B</td><td>A</td><td>B</td></tr></tbody></table>
      <h3>Regla de recuperación</h3><ul class="plain small">${RECOVERY_RULES.map((r) => `<li>${r}</li>`).join('')}</ul>`, true)}
    ${sec('Horario de mañana', `${tl(MORNING_SCHEDULE)}<p class="small muted">Si hace falta más tiempo, acortá la sesión antes que retrasar la salida.</p>`)}
    ${sec('Calentamiento', `<ol class="plain small">${WARMUP.map((w) => `<li>${w}</li>`).join('')}</ol>`)}
    ${['A', 'B'].map((r) => sec(`Rutina ${r} · técnica`, ROUTINES[r].map((id) => {
      const e = EXERCISES[id];
      return `<h3>${e.name}${e.optional ? ' <span class="pill sm">Opcional</span>' : ''}</h3>${exerciseSVG(id)}<p class="small muted">${e.sets} × ${repText(e)} · descanso ${restText(e.rest)}</p><ul class="plain small">${e.tips.map((t) => `<li>${t}</li>`).join('')}</ul>`;
    }).join(''))).join('')}
    ${sec('Progresión y esfuerzo', `<ol class="plain small">
      <li>Empezar en la parte baja del rango.</li><li>Mantener la carga hasta completar más repeticiones con buena técnica.</li>
      <li>Al llegar al máximo en todas las series, subir ligeramente la carga.</li><li>Sin más peso: variante más difícil, pausa controlada o bajada más lenta.</li>
      <li>No aumentar repeticiones, carga y series al mismo tiempo.</li></ol>
      <p class="small">Terminar la mayoría de las series con <b>1–3 repeticiones en reserva</b>. No hace falta llegar al fallo; en dominadas, evitarlo.</p>`)}
    ${sec('Seguridad y equipamiento', `<p class="small">Barra liviana, ${MAX_LOAD_KG} kg de discos en total (no por lado), barra de dominadas. Registrar la carga como el peso de los discos.</p><ul class="plain small">${RESTRICTIONS.map((r) => `<li>${r}</li>`).join('')}</ul>`)}
    ${sec('Plan de 12 semanas', `<table class="t"><thead><tr><th>Etapa</th><th>Sem.</th><th>Enfoque</th></tr></thead><tbody>${PHASES.map((p) => `<tr><td>${p.name}</td><td>${p.from}–${p.to}</td><td class="small">${p.focus}</td></tr>`).join('')}</tbody></table>
      <p class="small">Cada 4 semanas: máximo de flexiones y dominadas, cargas de remo y rumano, peso promedio, medidas, energía, sueño y molestias. No es obligatorio aumentar el volumen cada semana.</p>`)}
    ${sec('Sueño', `<p class="small">Objetivo: <b>7–9 horas</b> con despertar a las 06:00.</p>${tl(SLEEP_SCHEDULE)}<h3>Hábitos</h3><ul class="plain small">${SLEEP_HABITS.map((h) => `<li>${h}</li>`).join('')}</ul>
      <p class="small muted">Si la dificultad para dormir es persistente, consultá a un profesional (la TCC-I es tratamiento de primera línea para el insomnio crónico).</p>`)}
    ${sec('Alimentación', `<p class="small">≈${db.settings.kcal} kcal · ${db.settings.proteinMin}–${db.settings.proteinMax} g proteína · ${db.settings.fatMin}–${db.settings.fatMax} g grasa · resto carbohidratos. Son estimaciones: ajustar según el peso promedio.</p>
      <p class="small">Fuentes económicas: huevos, leche y yogur, pollo, carne picada, atún o sardinas, lentejas, porotos y garbanzos, queso y ricota. La proteína en polvo no es obligatoria.</p>`)}
    ${sec('Suplementos (opcionales)', SUPPLEMENTS.map(([n, t]) => `<h3>${n}</h3><p class="small">${t}</p>`).join('') + '<p class="small muted">No reemplazan entrenamiento, alimentación ni descanso.</p>')}
    ${sec('Principios', `<ol class="plain small">${PRINCIPLES.map((p) => `<li>${p}</li>`).join('')}</ol>`)}`;
}

const THEME_COLORS = { light: '#f3f1ed', dark: '#0b0d11' };
function applyTheme() {
  const t = db.settings.theme;
  const root = document.documentElement;
  if (t === 'light' || t === 'dark') root.dataset.theme = t; else delete root.dataset.theme;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    const own = m.media.includes('dark') ? THEME_COLORS.dark : THEME_COLORS.light;
    m.content = t === 'light' || t === 'dark' ? THEME_COLORS[t] : own;
  });
}

function viewAjustes() {
  const s = db.settings;
  const num = (k, label) => `<label class="field"><span>${label}</span><input inputmode="decimal" data-bind="setting" data-k="${k}" value="${fmt(s[k], s[k] % 1 ? 1 : 0)}"></label>`;
  return `<a class="back" href="#/mas">‹ Más</a><header class="page-head"><div><h1>Ajustes</h1></div></header>
    <div class="card"><h2>Apariencia</h2>
      <div class="seg" style="margin:0">${[['auto', 'Automático'], ['light', '☀️ Claro'], ['dark', '🌙 Oscuro']].map(([k, l]) => `<button data-action="theme" data-v="${k}" class="${(s.theme || 'auto') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="small muted" style="margin-top:8px">Automático sigue el tema de tu móvil.</p></div>
    <div class="card"><h2>Plan</h2>
      <label class="field"><span>Fecha de inicio (se usa el lunes de esa semana)</span><input type="date" data-bind="setting-date" value="${s.startDate}"></label>
      <p class="small muted">Semana actual: ${curWeek() || '—'} · ${esc(phaseFor(curWeek()).name)}</p></div>
    <div class="card"><h2>Objetivos</h2>
      <div class="grid2">${num('weightRef', 'Peso de referencia (kg)')}${num('kcal', 'Calorías/día')}${num('proteinMin', 'Proteína mín. (g)')}${num('proteinMax', 'Proteína máx. (g)')}${num('fatMin', 'Grasa mín. (g)')}${num('fatMax', 'Grasa máx. (g)')}${num('waterGoal', 'Vasos de agua')}</div>
      <p class="small muted">Ajustá las calorías de a 100–150 kcal según la tendencia del peso.</p></div>
    <div class="card"><h2>Discos disponibles</h2>
      <label class="field"><span>Cantidad × peso (kg), separados por espacios</span>
        <input data-bind="setting-plates" value="${esc(s.plates)}" placeholder="p. ej. 2x5 4x2,5"></label>
      <p class="small" id="plates-summary">${esc(platesSummary())}</p>
      <p class="small muted">Con esto la app sugiere la siguiente carga exacta y cómo armar la barra (en pares, uno por lado).</p></div>
    <div class="card"><h2>Recordatorios</h2>
      <p class="small muted">Descargá un calendario con las 36 sesiones (rutina A/B de cada día, alarma 06:20), el aviso de las 21:00 para dormir y la revisión semanal del domingo. Abrilo en el móvil para añadirlo a tu calendario.</p>
      <button class="btn block" data-action="calendar">📅 Añadir al calendario (.ics)</button></div>
    <div class="card"><h2>App</h2>
      <div class="stack">
        ${installPrompt ? '<button class="btn primary block" data-action="install">📲 Instalar en el móvil</button>' : ''}
        <button class="btn block" data-action="update-app">🔄 Buscar actualización</button>
        <button class="btn block" data-action="ob-restart">👋 Ver la bienvenida otra vez</button>
      </div></div>
    <div class="card"><h2>Copia de seguridad</h2>
      <p class="small muted">Los datos se guardan sólo en este teléfono. Exportá una copia de vez en cuando.</p>
      <div class="stack">
        <button class="btn block" data-action="export">⬇️ Exportar copia completa (JSON)</button>
        <p class="small muted">${s.lastBackup ? `Última copia: ${longDate(s.lastBackup)}` : 'Todavía no exportaste ninguna copia.'}</p>
        <button class="btn block" data-action="csv-sessions">📊 Entrenamientos (CSV)</button>
        <button class="btn block" data-action="csv-daily">📊 Peso, sueño y comida (CSV)</button>
        <label class="btn block" for="import-file">⬆️ Importar copia</label>
        <input type="file" id="import-file" accept="application/json,.json" hidden data-bind="import">
        <button class="btn danger block" data-action="reset">Borrar todos los datos</button>
      </div></div>
    <p class="center small muted">${plural(db.sessions.length, 'sesión', 'sesiones')} · ${plural(db.weights.length, 'pesaje', 'pesajes')} · v1.7</p>`;
}

function platesSummary() {
  const plates = parsePlates(db.settings.plates);
  if (!plates.length) return 'Sin configurar.';
  const total = plates.reduce((a, b) => a + b, 0);
  const loads = [...achievableLoads(plates).keys()].filter((x) => x > 0);
  return `Total ${fmt(total, total % 1 ? 1 : 0)} kg${total > MAX_LOAD_KG ? ` (el plan indica ${MAX_LOAD_KG} kg)` : ''} · cargas posibles: ${loads.map((x) => fmt(x, x % 1 ? 1 : 0)).join(', ') || '—'} kg`;
}

// ---------- Bienvenida (primera vez) ----------
function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
}
function viewBienvenida() {
  const step = ui.obStep;
  const s = db.settings;
  const thisMon = mondayOf(today());
  const nextMon = addDays(thisMon, 7);
  const dots = `<div class="ob-dots">${[0, 1, 2, 3].map((i) => `<span class="${i === step ? 'on' : i < step ? 'done' : ''}"></span>`).join('')}</div>`;
  const nav = (nextLabel = 'Siguiente') => `<div class="ob-nav">
      ${step > 0 ? '<button class="btn ghost" data-action="ob-back">Atrás</button>' : '<span></span>'}
      <button class="btn primary lg" data-action="${step === 3 ? 'ob-done' : 'ob-next'}">${nextLabel}</button></div>`;
  let body = '';
  if (step === 0) {
    body = `<div class="ob-hero"><img src="icons/icon.svg" alt="" width="88" height="88"><h1>Hipertrofia en casa</h1>
        <p>Tu plan de 12 semanas, en el bolsillo.</p></div>
      <ul class="ob-features">
        <li><span>🏋️</span><div><b>Entrená guiado</b>Series, cargas, descansos y sugerencias para progresar.</div></li>
        <li><span>📈</span><div><b>Mirá tu progreso</b>Récords, gráficos, peso y racha de constancia.</div></li>
        <li><span>🍽️</span><div><b>Comé y dormí bien</b>Proteína, calorías, agua y sueño de un vistazo.</div></li>
        <li><span>🔒</span><div><b>Privado</b>Tus datos quedan sólo en este teléfono.</div></li>
      </ul>${nav('Empezar')}`;
  } else if (step === 1) {
    const opt = (date, label) => `<button class="choice ${s.startDate === date ? 'on' : ''}" data-action="ob-start" data-v="${date}"><span>📅</span>${label}<small>${shortDate(date)}</small></button>`;
    body = `<h1>¿Cuándo empezás?</h1><p class="muted">El plan se organiza por semanas de lunes a domingo. Si hoy es un día de descanso, desde Hoy podés entrenar igual y la semana se reorganiza.</p>
      <div class="choices two">${opt(thisMon, 'Esta semana')}${opt(nextMon, 'La próxima')}</div>
      <label class="tile-input" style="margin-top:14px"><span class="tile-icon">⚖️</span><span class="tile-label">Peso actual</span>
        <span class="tile-field"><input inputmode="decimal" data-bind="setting" data-k="weightRef" value="${fmt(s.weightRef)}"><em>kg</em></span></label>
      ${nav()}`;
  } else if (step === 2) {
    body = `<h1>Tu equipo y estilo</h1>
      <section class="card"><h2>Discos</h2>
        <label class="field"><span>Cantidad × peso (kg)</span><input data-bind="setting-plates" value="${esc(s.plates)}" placeholder="p. ej. 4x5"></label>
        <p class="hint" id="plates-summary">${esc(platesSummary())}</p></section>
      <section class="card"><h2>Apariencia</h2>
        <div class="seg" style="margin:0">${[['auto', 'Auto'], ['light', '☀️ Claro'], ['dark', '🌙 Oscuro']].map(([k, l]) => `<button data-action="theme" data-v="${k}" class="${(s.theme || 'auto') === k ? 'on' : ''}">${l}</button>`).join('')}</div></section>
      ${nav()}`;
  } else {
    const installed = isStandalone();
    body = `<h1>Instalala en tu móvil</h1>
      ${installed ? '<div class="note ok">✓ Ya estás usando la app instalada.</div>' : `
        ${installPrompt ? '<button class="btn primary block lg" data-action="install">📲 Instalar app</button>' : ''}
        <section class="card"><h2>🤖 Android (Chrome)</h2><p class="small">Menú <b>⋮</b> → <b>Instalar app</b> o <b>Añadir a pantalla de inicio</b>.</p></section>
        <section class="card"><h2>🍎 iPhone (Safari)</h2><p class="small">Botón <b>Compartir</b> → <b>Añadir a pantalla de inicio</b>. Abrila siempre desde el icono: ahí quedan tus datos.</p></section>`}
      <p class="muted small">Consejo: exportá una copia de seguridad de vez en cuando desde Más → Ajustes.</p>
      ${nav('Ir a la app')}`;
  }
  return `<div class="ob">${dots}${body}</div>`;
}

// ---------- Evaluación técnica ----------
const CUE_STATES = [[2, '✓', 'Sí'], [1, '~', 'A veces'], [0, '✗', 'No']];
const stageDone = (w) => db.evaluations.find((v) => v.stageWeek === w);
function pendingStage() {
  const w = curWeek();
  return EVAL_STAGES.find((e) => e.week <= w && !stageDone(e.week)) || null;
}
function scoreClass(sc) { return sc === null ? '' : sc >= 80 ? 'good' : sc >= 50 ? 'mid' : 'low'; }

function viewEvaluacion(param) {
  if (param === 'nueva') return viewEvalForm();
  if (param) return viewEvalDetail(param);
  const w = curWeek();
  const ex = ui.evalEx || 'dominadas_pronas';
  const hist = evalHistory(db, ex);
  const stages = EVAL_STAGES.map((st) => {
    const done = stageDone(st.week);
    const state = done ? 'done' : st.week === w ? 'now' : st.week < w ? 'late' : 'next';
    const right = done ? `<a class="btn sm ghost" href="#/evaluacion/${done.id}">Ver</a>`
      : state === 'now' || state === 'late' ? `<button class="btn sm primary" data-action="ev-new" data-stage="${st.week}">Evaluar</button>`
      : `<span class="pill sm">Semana ${st.week}</span>`;
    return `<li class="stage ${state}"><span class="stage-dot">${done ? '✓' : st.week}</span>
      <div class="grow"><b>${st.name}</b><span>${done ? `Hecha el ${shortDate(done.date)}` : state === 'late' ? 'Pendiente: podés hacerla ahora' : esc(st.focus)}</span></div>${right}</li>`;
  }).join('');
  const opts = Object.entries(ROUTINES).map(([r, ids]) => `<optgroup label="Rutina ${r}">${ids.map((x) => `<option value="${x}" ${x === ex ? 'selected' : ''}>${EXERCISES[x].name}</option>`).join('')}</optgroup>`).join('');
  return `<a class="back" href="#/mas">‹ Más</a>
    <header class="page-head"><div><p class="eyebrow">No sólo cuántas: cómo</p><h1>Evaluación técnica</h1></div></header>
    <section class="card"><p class="small">Independiente del registro de cargas: compará si mejoraste la <b>ejecución y el control</b>, no sólo si pasaste de 5 a 7 dominadas.</p>
      <div class="note info small">${FEEL_NOTE}</div></section>
    <section class="card"><h2>Etapas del ciclo</h2><ul class="stages">${stages}</ul>
      <button class="btn block" style="margin-top:10px" data-action="ev-new">+ Evaluación extra</button></section>
    <section class="card"><h2>Comparar un ejercicio</h2>
      <select data-bind="eval-ex" aria-label="Ejercicio">${opts}</select>
      ${hist.length ? `<table class="t" style="margin-top:10px"><thead><tr><th>Sem.</th><th class="num">Técnica</th><th class="num">Control</th><th>Rendimiento</th></tr></thead><tbody>
        ${hist.map((h, k) => {
          const prev = hist[k - 1];
          const d = prev && h.score !== null && prev.score !== null ? h.score - prev.score : null;
          return `<tr><td>${h.week}</td><td class="num"><b class="score ${scoreClass(h.score)}">${h.score ?? '—'}%</b>${d ? `<br><span class="small ${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : ''}${d}</span>` : ''}</td>
            <td class="num">${h.control ? `${h.control}/5` : '—'}</td>
            <td class="small">${h.perf ? `${loadText(h.perf.load)} · ${h.perf.reps.join('/')}` : '—'}${h.feel.length ? `<br><span class="muted">${h.feel.map(esc).join(', ')}</span>` : ''}</td></tr>`;
        }).join('')}</tbody></table>` : emptyState('🎯', 'Sin evaluaciones de este ejercicio', 'Hacé la evaluación inicial para tener un punto de partida.')}
    </section>`;
}

function newEvalDraft(stageWeek) {
  const last = [...db.sessions].sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  return {
    id: uid(), date: today(), week: Math.max(1, curWeek()), stageWeek: stageWeek ?? null,
    routines: [last?.routine || 'A'], exercises: {}, general: '',
  };
}

function viewEvalForm() {
  const dr = db.evalDraft;
  if (!dr) return `<a class="back" href="#/evaluacion">‹ Evaluación técnica</a><p>No hay una evaluación en curso.</p>`;
  const stage = dr.stageWeek ? EVAL_STAGES.find((e) => e.week === dr.stageWeek) : null;
  const ids = ['A', 'B'].filter((r) => dr.routines.includes(r)).flatMap((r) => ROUTINES[r]);
  const cards = ids.map((id) => {
    const ex = EXERCISES[id];
    const ev = dr.exercises[id] || {};
    const sc = techniqueScore(ev);
    const perf = lastExerciseLog(db.sessions, id);
    const prevEval = evalHistory(db, id).slice(-1)[0];
    const muscles = [...ex.primary, ...ex.secondary];
    return `<section class="card ev-card">
      <div class="card-title"><div><h2 style="margin:0">${ex.name}</h2><span class="small muted">${perf ? `Último registro: ${loadText(perf.load)} · ${perf.sets.map((x) => x.reps).join('/')}` : 'Sin registros todavía'}</span></div>
        <span class="score-badge ${scoreClass(sc)}">${sc === null ? '—' : `${sc}%`}</span></div>
      ${prevEval ? `<p class="hint">Evaluación anterior (semana ${prevEval.week}): ${prevEval.score ?? '—'}%${prevEval.control ? ` · control ${prevEval.control}/5` : ''}</p>` : ''}
      <details><summary>Ver técnica</summary>${exerciseSVG(id)}<ul class="plain small errors">${ex.errors.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details>
      <ul class="cues">${ex.cues.map((c, k) => `<li><span>${esc(c)}</span><div class="tri3">${CUE_STATES.map(([v, sym, l]) => `<button data-action="ev-cue" data-ex="${id}" data-k="${k}" data-v="${v}" class="${ev.cues?.[k] === v ? `on s${v}` : ''}" aria-label="${l}">${sym}</button>`).join('')}</div></li>`).join('')}</ul>
      <span class="field-label">Control y ritmo (1–5)</span>
      <div class="rating small-rating">${[1, 2, 3, 4, 5].map((n) => `<button data-action="ev-control" data-ex="${id}" data-v="${n}" class="${ev.control === n ? 'on' : ''}">${n}</button>`).join('')}</div>
      <span class="field-label" style="margin-top:12px">Sensación muscular</span>
      <div class="chips">${muscles.map((m, k) => `<button class="chip ${(ev.feel || []).includes(m) ? 'on' : ''}" data-action="ev-feel" data-ex="${id}" data-m="${k}">${esc(m)}</button>`).join('')}</div>
      <label class="field" style="margin-top:12px"><span>Correcciones y notas</span><textarea data-bind="ev-notes" data-ex="${id}" placeholder="p. ej. revisar activación escapular">${esc(ev.notes || '')}</textarea></label>
    </section>`;
  }).join('');
  return `<a class="back" href="#/evaluacion">‹ Evaluación técnica</a>
    <header class="page-head"><div><p class="eyebrow">Semana ${dr.week}${stage ? ` · ${stage.name}` : ' · evaluación extra'}</p><h1>Evaluar técnica</h1></div></header>
    ${stage ? `<div class="note info small">${esc(stage.focus)}</div>` : ''}
    <section class="card"><p class="small">Marcá cada punto con <b>✓</b> sí, <b>~</b> a veces o <b>✗</b> no. Si podés, grabate de costado con el móvil: la técnica se ve mejor de lo que se siente.</p>
      <span class="field-label">Rutinas a evaluar</span>
      <div class="chips">${['A', 'B'].map((r) => `<button class="chip ${dr.routines.includes(r) ? 'on' : ''}" data-action="ev-routine" data-v="${r}">Rutina ${r}</button>`).join('')}</div></section>
    ${cards}
    <section class="card"><label class="field"><span>Conclusión general</span><textarea data-bind="ev-general" placeholder="Qué mejoró, qué corregir, objetivo hasta la próxima evaluación">${esc(dr.general)}</textarea></label>
      <div class="stack" style="margin-top:12px"><button class="btn primary block lg" data-action="ev-save">Guardar evaluación</button>
      <button class="btn ghost danger block" data-action="ev-discard">Descartar</button></div></section>`;
}

function viewEvalDetail(id) {
  const v = db.evaluations.find((x) => x.id === id);
  if (!v) return `<a class="back" href="#/evaluacion">‹ Evaluación técnica</a><p>Evaluación no encontrada.</p>`;
  const stage = v.stageWeek ? EVAL_STAGES.find((e) => e.week === v.stageWeek) : null;
  const rows = Object.entries(v.exercises).map(([exId, ev]) => {
    const ex = EXERCISES[exId];
    const sc = techniqueScore(ev);
    const prev = evalHistory(db, exId).filter((h) => h.date < v.date || (h.date === v.date && h.id !== v.id)).slice(-1)[0];
    const d = prev && sc !== null && prev.score !== null ? sc - prev.score : null;
    const fix = ex.cues.map((c, k) => [c, ev.cues?.[k]]).filter(([, st]) => st === 0 || st === 1);
    return `<section class="card"><div class="card-title"><h2 style="margin:0">${ex.name}</h2>
        <span class="score-badge ${scoreClass(sc)}">${sc === null ? '—' : `${sc}%`}${d ? `<small>${d > 0 ? '+' : ''}${d}</small>` : ''}</span></div>
      ${ev.control ? `<p class="small">Control y ritmo: <b>${ev.control}/5</b>${prev?.control ? ` (antes ${prev.control}/5)` : ''}</p>` : ''}
      ${fix.length ? `<p class="small"><b>A corregir:</b></p><ul class="plain small">${fix.map(([c, st]) => `<li>${st === 0 ? '✗' : '~'} ${esc(c)}</li>`).join('')}</ul>` : sc !== null ? '<p class="small">✓ Todos los puntos cumplidos.</p>' : ''}
      ${ev.feel?.length ? `<p class="small muted">Sensación: ${ev.feel.map(esc).join(', ')}</p>` : ''}
      ${ev.notes ? `<p class="small">📝 ${esc(ev.notes)}</p>` : ''}</section>`;
  }).join('');
  return `<a class="back" href="#/evaluacion">‹ Evaluación técnica</a>
    <header class="page-head"><div><p class="eyebrow">${cap(longDate(v.date))} · semana ${v.week}</p><h1>${stage ? esc(stage.name) : 'Evaluación extra'}</h1></div></header>
    ${v.general ? `<section class="card"><h2>Conclusión</h2><p class="small">${esc(v.general)}</p></section>` : ''}
    ${rows}
    <button class="btn ghost danger block" data-action="ev-delete" data-id="${v.id}">Borrar evaluación</button>`;
}

function evalAlertHTML() {
  const st = pendingStage();
  if (!st) return '';
  return `<div class="alert"><span class="alert-icon">🎯</span><div><b>Evaluación técnica · ${esc(st.name)}</b>
    <p>${esc(st.focus)}</p><button class="btn sm primary" data-action="ev-new" data-stage="${st.week}">Evaluar ahora</button></div></div>`;
}

// ---------- Router ----------
const routes = {
  hoy: viewHoy, entreno: viewEntreno, progreso: viewProgreso, comida: viewComida, mas: viewMas,
  semana: viewSemana, guia: viewGuia, ajustes: viewAjustes, bienvenida: viewBienvenida, evaluacion: viewEvaluacion,
};
const tabOf = { semana: 'mas', guia: 'mas', ajustes: 'mas', sesion: 'entreno', evaluacion: 'mas' };

let lastRoute = null;
function render({ keepScroll = false } = {}) {
  const hash = location.hash.replace(/^#\/?/, '') || 'hoy';
  let [name, param] = hash.split('/');
  setScheduleOverrides(db.schedule);
  if (!db.settings.onboarded && name !== 'bienvenida') { name = 'bienvenida'; history.replaceState(null, '', '#/bienvenida'); }
  if (name !== 'sesion' || param !== ui.celebrate) ui.celebrate = name === 'sesion' && param === ui.celebrate ? ui.celebrate : null;
  document.body.classList.toggle('onboarding', name === 'bienvenida');
  const y = window.scrollY;
  const view = name === 'sesion' ? () => viewSessionDetail(param) : name === 'evaluacion' ? () => viewEvaluacion(param) : routes[name] || viewHoy;
  const main = $('#view');
  main.innerHTML = view();
  if (name !== lastRoute) {
    main.classList.remove('enter');
    void main.offsetWidth; // reinicia la animación
    main.classList.add('enter');
    lastRoute = name;
  }
  const tab = tabOf[name] || (routes[name] ? name : 'hoy');
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  if (keepScroll) window.scrollTo(0, y);
}
let lastHash = location.hash;
window.addEventListener('hashchange', () => {
  render();
  if (location.hash !== lastHash) window.scrollTo(0, 0);
  lastHash = location.hash;
});

// ---------- Temporizador de descanso ----------
const timer = { end: 0, total: 0, interval: null, audio: null, notified: false };
function timerStart(sec, { next = '', full = true } = {}) {
  timer.total = sec;
  timer.end = Date.now() + sec * 1000;
  timer.notified = false;
  timer.full = full;
  try {
    timer.audio ||= new (window.AudioContext || window.webkitAudioContext)();
    timer.audio.resume?.();
  } catch { /* sin audio */ }
  $('#rest-next').innerHTML = next;
  $('#rest').classList.remove('done');
  $('#timer').classList.remove('done');
  $('#rest-label').textContent = 'Descanso';
  $('#rest-go').textContent = 'Saltar descanso';
  showTimer();
  clearInterval(timer.interval);
  timer.interval = setInterval(timerTick, 250);
  timerTick();
}
function showTimer() {
  $('#rest').hidden = !timer.full;
  $('#timer').hidden = timer.full;
  document.body.classList.toggle('resting', timer.full);
}
function timerTick() {
  const left = Math.round((timer.end - Date.now()) / 1000);
  const abs = Math.abs(left);
  const txt = `${left < 0 ? '+' : ''}${Math.floor(abs / 60)}:${String(abs % 60).padStart(2, '0')}`;
  const frac = Math.max(0, Math.min(1, left / timer.total));
  $('#timer-time').textContent = txt;
  $('#rest-time').textContent = txt;
  $('#timer-bar').style.width = `${(1 - frac) * 100}%`;
  const c = 2 * Math.PI * 88;
  $('#rest-arc').setAttribute('stroke-dasharray', `${(frac * c).toFixed(1)} ${c.toFixed(1)}`);
  if (left <= 0 && !timer.notified) {
    timer.notified = true;
    $('#timer').classList.add('done');
    $('#rest').classList.add('done');
    $('#rest-label').textContent = '¡A por la siguiente!';
    $('#rest-go').textContent = 'Empezar';
    navigator.vibrate?.([300, 120, 300]);
    beep();
  }
  if (left < -600) timerStop();
}
function beep() {
  const ctx = timer.audio;
  if (!ctx) return;
  [0, 0.25].forEach((t) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
    g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.18);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + t);
    o.stop(ctx.currentTime + t + 0.2);
  });
}
function timerStop() {
  clearInterval(timer.interval);
  $('#timer').hidden = true;
  $('#rest').hidden = true;
  document.body.classList.remove('resting');
}

// Pantalla encendida durante la sesión
let wakeLock = null;
async function syncWakeLock() {
  try {
    if (db.draft && !wakeLock && 'wakeLock' in navigator && document.visibilityState === 'visible') {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!db.draft && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch { /* no soportado */ }
}
document.addEventListener('visibilitychange', syncWakeLock);

// ---------- Acciones (clics) ----------
const actions = {
  'ob-next'() { ui.obStep = Math.min(3, ui.obStep + 1); render(); window.scrollTo(0, 0); },
  'ob-back'() { ui.obStep = Math.max(0, ui.obStep - 1); render(); window.scrollTo(0, 0); },
  'ob-start'(el) { db.settings.startDate = el.dataset.v; commit(); render({ keepScroll: true }); },
  'ob-done'() { db.settings.onboarded = true; ui.obStep = 0; commit(); requestPersistence(); location.hash = '#/hoy'; },
  'ob-restart'() { db.settings.onboarded = false; ui.obStep = 0; commit(); location.hash = '#/bienvenida'; },
  async 'update-app'() {
    toast('Buscando actualización…');
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.update();
      if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
    } catch { /* sin conexión */ }
    location.reload();
  },
  async install() {
    if (!installPrompt) return;
    installPrompt.prompt();
    try { await installPrompt.userChoice; } catch { /* cancelado */ }
    installPrompt = null;
    render({ keepScroll: true });
  },
  'shift-week'() {
    if (!applyShift()) return;
    ui.recovery = null;
    commit(); toast('Semana reorganizada ✓'); location.hash = '#/entreno';
  },
  'shift-undo'() {
    const w = curWeek();
    if (!confirm('¿Volver al calendario normal (lunes, miércoles y sábado) esta semana? Las sesiones registradas se mantienen.')) return;
    delete db.schedule[w];
    setScheduleOverrides(db.schedule);
    commit(); render({ keepScroll: true });
  },
  'rest-mark'(el) {
    const d = today();
    db.rests[d] = db.rests[d] === el.dataset.v ? undefined : el.dataset.v;
    if (!db.rests[d]) delete db.rests[d];
    commit(); render({ keepScroll: true });
  },
  'quick-save'() {
    const d = today();
    const kg = parseNum($('#q-weight').value);
    const h = parseNum($('#q-sleep').value);
    if (kg !== null) {
      if (kg < 30 || kg > 200) return toast('Revisá el peso');
      db.weights = db.weights.filter((w) => w.date !== d).concat({ date: d, kg });
    }
    if (h !== null) {
      if (h < 0 || h > 16) return toast('Revisá las horas de sueño');
      db.sleep[d] = h;
    }
    commit(); toast('Guardado ✓'); render({ keepScroll: true });
  },
  water(el) {
    const d = location.hash.startsWith('#/comida') ? ui.foodDate || today() : today();
    db.water[d] = Math.max(0, (db.water[d] || 0) + Number(el.dataset.d));
    commit(); render({ keepScroll: true });
  },
  recovery(el) { ui.recovery = el.dataset.v; render({ keepScroll: true }); },
  start(el) {
    if (el.dataset.shift) applyShift();
    db.draft = newDraft(el.dataset.r, el.dataset.reduced === '1');
    ui.openEx.clear();
    db.draft.recovery = ui.recovery;
    ui.recovery = null;
    commit(); requestPersistence(); syncWakeLock(); render(); window.scrollTo(0, 0);
  },
  'rest-instead'() {
    db.rests[today()] = 'walk';
    ui.recovery = null;
    commit(); toast('Registrado como descanso/caminata'); location.hash = '#/hoy';
  },
  'set-done'(el) {
    const e = db.draft.exercises[el.dataset.i];
    const st = e.sets[el.dataset.j];
    if (!st.done && !(parseNum(st.reps) > 0)) {
      // Si no escribió reps, usa el valor sugerido (placeholder)
      const input = document.querySelector(`input[data-bind="reps"][data-i="${el.dataset.i}"][data-j="${el.dataset.j}"]`);
      const ph = parseNum(input?.placeholder);
      if (ph) st.reps = ph; else return toast('Anotá las repeticiones');
    }
    st.done = !st.done;
    commit();
    const finished = st.done && e.sets.every((x) => x.done);
    if (finished) ui.openEx.delete(Number(el.dataset.i));
    if (st.done) timerStart(EXERCISES[e.id].rest[0], { next: nextSetText(db.draft) });
    navigator.vibrate?.(15);
    render({ keepScroll: true });
    if (finished) document.getElementById(`ex-${Number(el.dataset.i) + 1}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
  'ex-skip'(el) {
    const e = db.draft.exercises[el.dataset.i];
    e.skipped = !e.skipped;
    commit(); render({ keepScroll: true });
  },
  'ex-tech'(el) { const e = db.draft.exercises[el.dataset.i]; e.technique = e.technique === el.dataset.v ? '' : el.dataset.v; commit(); render({ keepScroll: true }); },
  'ex-feel'(el) {
    const e = db.draft.exercises[el.dataset.i];
    const ex = EXERCISES[e.id];
    const m = [...ex.primary, ...ex.secondary][el.dataset.m];
    e.feel = (e.feel || []).includes(m) ? e.feel.filter((x) => x !== m) : [...(e.feel || []), m];
    commit(); render({ keepScroll: true });
  },
  'ex-pain'(el) { db.draft.exercises[el.dataset.i].painOn = el.dataset.v === '1'; commit(); render({ keepScroll: true }); },
  'sess-int'(el) { db.draft.intensity = el.dataset.v; commit(); render({ keepScroll: true }); },
  'sess-fat'(el) { db.draft.fatigue = el.dataset.v; commit(); render({ keepScroll: true }); },
  'ex-toggle'(el) {
    const i = Number(el.dataset.i);
    const e = db.draft.exercises[i];
    if (!e.sets.every((x) => x.done)) return;
    if (ui.openEx.has(i)) ui.openEx.delete(i); else ui.openEx.add(i);
    render({ keepScroll: true });
  },
  'rep-step'(el) {
    const e = db.draft.exercises[el.dataset.i];
    const st = e.sets[el.dataset.j];
    const input = document.querySelector(`input[data-bind="reps"][data-i="${el.dataset.i}"][data-j="${el.dataset.j}"]`);
    const base = parseNum(st.reps) ?? parseNum(input?.placeholder) ?? 0;
    const next = Math.max(0, (parseNum(st.reps) === null ? base : base + Number(el.dataset.d)));
    st.reps = String(next);
    if (input) input.value = st.reps;
    commit();
  },
  'set-add'(el) { db.draft.exercises[el.dataset.i].sets.push({ reps: '', rir: '', done: false }); commit(); render({ keepScroll: true }); },
  'set-remove'(el) { db.draft.exercises[el.dataset.i].sets.pop(); commit(); render({ keepScroll: true }); },
  'timer-start'(el) { timerStart(Number(el.dataset.sec), { next: db.draft ? nextSetText(db.draft) : '' }); },
  'timer-min'() { timer.full = false; showTimer(); },
  'timer-expand'() { timer.full = true; showTimer(); },
  'timer-add'(el) { timer.end += Number(el.dataset.sec) * 1000; timer.total = Math.max(1, timer.total + Number(el.dataset.sec)); if (timer.end > Date.now()) { timer.notified = false; $('#timer').classList.remove('done'); $('#rest').classList.remove('done'); $('#rest-label').textContent = 'Descanso'; $('#rest-go').textContent = 'Saltar descanso'; } timerTick(); },
  'timer-stop'() { timerStop(); },
  energy(el) { db.draft.energy = Number(el.dataset.v); commit(); render({ keepScroll: true }); },
  finish() {
    const dr = db.draft;
    const exercises = dr.exercises.map((e) => ({
      id: e.id, load: parseNum(e.load) ?? 0, variant: e.variant.trim(), notes: e.notes.trim(), plannedSets: e.plannedSets,
      feel: e.feel || [], technique: e.technique || '', pain: e.painOn ? ((e.pain || '').trim() || 'sí') : '', nextGoal: (e.nextGoal || '').trim(),
      sets: e.sets.map((s) => ({ reps: parseNum(s.reps) ?? 0, rir: s.rir })).filter((s) => s.reps > 0),
    }));
    const kept = exercises.filter((e, k) => !(dr.exercises[k].skipped || (EXERCISES[e.id].optional && !e.sets.length)));
    exercises.length = 0;
    exercises.push(...kept);
    if (!exercises.some((e) => e.sets.length)) return toast('Registrá al menos una serie');
    if (!confirm('¿Guardar la sesión?')) return;
    const session = {
      id: dr.editingId || dr.id, date: dr.date, routine: dr.routine, week: dr.week, reduced: dr.reduced,
      createdAt: dr.createdAt, energy: dr.energy, notes: dr.notes.trim(), recovery: dr.recovery || null,
      intensity: dr.intensity || '', fatigue: dr.fatigue || '',
      durationMin: dr.editingId ? dr.durationMin : Math.round((Date.now() - dr.startedAt) / 60000),
      exercises,
    };
    db.sessions = db.sessions.filter((s) => s.id !== session.id).concat(session);
    db.draft = null;
    commit(); timerStop(); syncWakeLock();
    ui.celebrate = session.id;
    navigator.vibrate?.([60, 60, 120]);
    location.hash = `#/sesion/${session.id}`;
  },
  discard() {
    if (!confirm(db.draft.editingId ? '¿Cancelar la edición? Se mantiene la versión guardada.' : '¿Descartar la sesión? Se perderán los datos de hoy.')) return;
    db.draft = null; commit(); timerStop(); syncWakeLock(); render();
  },
  'edit-session'(el) {
    if (db.draft && !confirm('Hay una sesión en curso. ¿Reemplazarla por la edición?')) return;
    const s = db.sessions.find((x) => x.id === el.dataset.id);
    db.draft = {
      ...s, editingId: s.id, startedAt: Date.now(), warmup: WARMUP.map(() => true), energy: s.energy ?? null,
      exercises: s.exercises.map((e) => ({ ...e, load: e.load ? String(e.load) : '', variant: e.variant || '', notes: e.notes || '', feel: e.feel || [], technique: e.technique || '', painOn: !!e.pain, pain: e.pain === 'sí' ? '' : e.pain || '', nextGoal: e.nextGoal || '', sets: e.sets.map((x) => ({ reps: x.reps, rir: x.rir ?? '', done: true })) })),
    };
    commit(); location.hash = '#/entreno';
  },
  'delete-session'(el) {
    if (!confirm('¿Borrar esta sesión?')) return;
    db.sessions = db.sessions.filter((s) => s.id !== el.dataset.id);
    commit(); toast('Sesión borrada'); location.hash = '#/entreno';
  },
  theme(el) { db.settings.theme = el.dataset.v; commit(); applyTheme(); render({ keepScroll: true }); },
  ptab(el) { ui.progressTab = el.dataset.v; render({ keepScroll: true }); },
  'goto-tests'() { ui.progressTab = 'tests'; },
  'goto-weight'() { ui.progressTab = 'peso'; },
  'eval-pick'(el) { ui.evalEx = el.dataset.ex; },
  'ev-new'(el) {
    const stage = el.dataset.stage ? Number(el.dataset.stage) : null;
    if (!db.evalDraft || db.evalDraft.stageWeek !== stage) {
      if (db.evalDraft && Object.keys(db.evalDraft.exercises).length && !confirm('Hay una evaluación sin guardar. ¿Empezar otra?')) { location.hash = '#/evaluacion/nueva'; return; }
      db.evalDraft = newEvalDraft(stage);
    }
    commit(); location.hash = '#/evaluacion/nueva';
  },
  'ev-routine'(el) {
    const r = el.dataset.v, d = db.evalDraft;
    d.routines = d.routines.includes(r) ? d.routines.filter((x) => x !== r) : [...d.routines, r];
    if (!d.routines.length) d.routines = [r];
    commit(); render({ keepScroll: true });
  },
  'ev-cue'(el) {
    const ev = (db.evalDraft.exercises[el.dataset.ex] ||= {});
    ev.cues ||= {};
    const v = Number(el.dataset.v);
    if (ev.cues[el.dataset.k] === v) delete ev.cues[el.dataset.k]; else ev.cues[el.dataset.k] = v;
    commit(); render({ keepScroll: true });
  },
  'ev-control'(el) { const ev = (db.evalDraft.exercises[el.dataset.ex] ||= {}); ev.control = Number(el.dataset.v); commit(); render({ keepScroll: true }); },
  'ev-feel'(el) {
    const ev = (db.evalDraft.exercises[el.dataset.ex] ||= {});
    const ex = EXERCISES[el.dataset.ex];
    const m = [...ex.primary, ...ex.secondary][el.dataset.m];
    ev.feel = (ev.feel || []).includes(m) ? ev.feel.filter((x) => x !== m) : [...(ev.feel || []), m];
    commit(); render({ keepScroll: true });
  },
  'ev-save'() {
    const d = db.evalDraft;
    const exercises = {};
    for (const [id, ev] of Object.entries(d.exercises)) {
      const has = Object.keys(ev.cues || {}).length || ev.control || ev.feel?.length || (ev.notes || '').trim();
      if (has && d.routines.some((r) => ROUTINES[r].includes(id))) exercises[id] = { cues: ev.cues || {}, control: ev.control || null, feel: ev.feel || [], notes: (ev.notes || '').trim() };
    }
    if (!Object.keys(exercises).length) return toast('Evaluá al menos un ejercicio');
    const saved = { id: d.id, date: d.date, week: d.week, stageWeek: d.stageWeek, general: d.general.trim(), exercises };
    db.evaluations = db.evaluations.filter((v) => v.id !== saved.id).concat(saved);
    db.evalDraft = null;
    commit(); toast('Evaluación guardada ✓'); location.hash = `#/evaluacion/${saved.id}`;
  },
  'ev-discard'() {
    if (!confirm('¿Descartar esta evaluación?')) return;
    db.evalDraft = null; commit(); location.hash = '#/evaluacion';
  },
  'ev-delete'(el) {
    if (!confirm('¿Borrar esta evaluación?')) return;
    db.evaluations = db.evaluations.filter((v) => v.id !== el.dataset.id);
    commit(); location.hash = '#/evaluacion';
  },
  'weight-add'() {
    const date = $('#w-date').value, kg = parseNum($('#w-kg').value);
    if (!date || kg === null || kg < 30 || kg > 200) return toast('Revisá fecha y peso');
    db.weights = db.weights.filter((w) => w.date !== date).concat({ date, kg });
    commit(); toast('Peso guardado ✓'); render({ keepScroll: true });
  },
  'weight-del'(el) { db.weights = db.weights.filter((w) => w.date !== el.dataset.date); commit(); render({ keepScroll: true }); },
  'test-add'() {
    const date = $('#t-date').value, p = parseNum($('#t-push').value), q = parseNum($('#t-pull').value);
    if (!date || (p === null && q === null)) return toast('Anotá al menos un valor');
    db.tests.push({ id: uid(), date, pushups: p, pullups: q });
    commit(); toast('Test guardado ✓'); render({ keepScroll: true });
  },
  'test-del'(el) { db.tests = db.tests.filter((t) => t.id !== el.dataset.id); commit(); render({ keepScroll: true }); },
  'measure-add'() {
    const date = $('#m-date').value;
    const m = { id: uid(), date };
    let any = false;
    for (const [k] of MEASURES) { m[k] = parseNum($(`#m-${k}`).value); if (m[k] !== null) any = true; }
    if (!date || !any) return toast('Anotá al menos una medida');
    db.measures.push(m);
    commit(); toast('Medidas guardadas ✓'); render({ keepScroll: true });
  },
  'measure-del'(el) { db.measures = db.measures.filter((m) => m.id !== el.dataset.id); commit(); render({ keepScroll: true }); },
  'food-day'(el) {
    const next = addDays(ui.foodDate || today(), Number(el.dataset.d));
    if (next > today()) return;
    ui.foodDate = next; render({ keepScroll: true });
  },
  'food-quick'(el) {
    const foods = [...db.customFoods, ...QUICK_FOODS];
    const f = foods[el.dataset.i];
    const d = ui.foodDate || today();
    (db.nutrition[d] ||= []).push({ name: f.name, kcal: f.kcal, protein: f.protein, fat: f.fat });
    commit(); toast(`+ ${f.name}`); render({ keepScroll: true });
  },
  'food-add'() {
    const name = $('#f-name').value.trim();
    const f = { name: name || 'Alimento', kcal: parseNum($('#f-kcal').value) ?? 0, protein: parseNum($('#f-prot').value) ?? 0, fat: parseNum($('#f-fat').value) ?? 0 };
    if (!f.kcal && !f.protein) return toast('Anotá calorías o proteína');
    const d = ui.foodDate || today();
    (db.nutrition[d] ||= []).push(f);
    if ($('#f-save').checked && name) db.customFoods = db.customFoods.filter((c) => c.name !== name).concat(f);
    commit(); toast('Agregado ✓'); render({ keepScroll: true });
  },
  'food-del'(el) {
    const d = ui.foodDate || today();
    db.nutrition[d].splice(Number(el.dataset.i), 1);
    if (!db.nutrition[d].length) delete db.nutrition[d];
    commit(); render({ keepScroll: true });
  },
  'custom-del'(el) { db.customFoods.splice(Number(el.dataset.i), 1); commit(); render({ keepScroll: true }); },
  'week-nav'(el) { ui.week = Math.max(1, (ui.week || Math.max(1, curWeek())) + Number(el.dataset.d)); render(); },
  'weekly-rate'(el) {
    const w = el.dataset.w;
    db.weekly[w] = { ...(db.weekly[w] || {}), [el.dataset.k]: Number(el.dataset.v) };
    commit(); render({ keepScroll: true });
  },
  async 'weekly-copy'(el) {
    const text = weeklySummaryText(Number(el.dataset.w));
    try {
      await navigator.clipboard.writeText(text);
      toast('Resumen copiado ✓');
    } catch {
      if (navigator.share) navigator.share({ text }).catch(() => {});
      else prompt('Copiá el resumen:', text);
    }
  },
  async export() {
    const json = JSON.stringify({ ...db, exportedAt: new Date().toISOString() }, null, 2);
    const name = `hipertrofia-backup-${today()}.json`;
    const file = new File([json], name, { type: 'application/json' });
    const done = () => { db.settings.lastBackup = today(); commit(); render({ keepScroll: true }); toast('Copia exportada ✓'); };
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Copia de seguridad' }); return done(); } catch (e) { if (e.name === 'AbortError') return; }
    }
    downloadFile(name, json, 'application/json');
    done();
  },
  'csv-sessions'() {
    const names = Object.fromEntries(Object.entries(EXERCISES).map(([k, v]) => [k, v.name]));
    downloadFile(`entrenamientos-${today()}.csv`, sessionsCSV(db.sessions, names), 'text/csv');
  },
  'csv-daily'() { downloadFile(`diario-${today()}.csv`, dailyCSV(db), 'text/csv'); },
  calendar() {
    downloadFile('hipertrofia-calendario.ics', calendarICS(db.settings.startDate), 'text/calendar');
    toast('Abrí el archivo para añadirlo al calendario');
  },
  reset() {
    if (!confirm('¿Borrar TODOS los datos? Exportá una copia antes si la necesitás.')) return;
    if (!confirm('Confirmá otra vez: esta acción no se puede deshacer.')) return;
    clearAll(); db = defaults(); commit(); toast('Datos borrados'); location.hash = '#/hoy'; render();
  },
};

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const fn = actions[el.dataset.action];
  if (fn) { if (el.tagName === 'BUTTON') ev.preventDefault(); fn(el, ev); }
});

// ---------- Entradas (se guardan sin redibujar para no perder el foco) ----------
function onInput(ev) {
  const el = ev.target;
  const b = el.dataset.bind;
  if (!b) return;
  const dr = db.draft;
  switch (b) {
    case 'load': {
      dr.exercises[el.dataset.i].load = el.value;
      const hint = document.getElementById(`plates-${el.dataset.i}`);
      if (hint) hint.textContent = plateHint(el.value);
      break;
    }
    case 'variant': dr.exercises[el.dataset.i].variant = el.value; break;
    case 'reps': dr.exercises[el.dataset.i].sets[el.dataset.j].reps = el.value.replace(/[^\d]/g, ''); break;
    case 'rir': dr.exercises[el.dataset.i].sets[el.dataset.j].rir = el.value; break;
    case 'exnotes': dr.exercises[el.dataset.i].notes = el.value; break;
    case 'pain': dr.exercises[el.dataset.i].pain = el.value; break;
    case 'ev-notes': (db.evalDraft.exercises[el.dataset.ex] ||= {}).notes = el.value; break;
    case 'ev-general': db.evalDraft.general = el.value; break;
    case 'eval-ex': if (ev.type === 'change') { ui.evalEx = el.value; render({ keepScroll: true }); } return;
    case 'nextGoal': dr.exercises[el.dataset.i].nextGoal = el.value; break;
    case 'notes': dr.notes = el.value; break;
    case 'warmup': dr.warmup[el.dataset.k] = el.checked; if (ev.type === 'change') { commit(); render({ keepScroll: true }); return; } break;
    case 'weekly': db.weekly[el.dataset.w] = { ...(db.weekly[el.dataset.w] || {}), [el.dataset.k]: el.value }; break;
    case 'weekly-check': {
      const w = el.dataset.w;
      const rec = db.weekly[w] || {};
      db.weekly[w] = { ...rec, checks: { ...(rec.checks || {}), [el.dataset.k]: el.checked } };
      break;
    }
    case 'setting': {
      const n = parseNum(el.value);
      if (n !== null && n > 0) db.settings[el.dataset.k] = n;
      break;
    }
    case 'setting-plates': {
      db.settings.plates = el.value;
      const sum = document.getElementById('plates-summary');
      if (sum) sum.textContent = platesSummary();
      break;
    }
    case 'setting-date': if (el.value) { db.settings.startDate = el.value; ui.week = null; } if (ev.type === 'change') { commit(); render({ keepScroll: true }); return; } break;
    case 'progress-ex': if (ev.type === 'change') { ui.progressEx = el.value; render({ keepScroll: true }); } return;
    case 'import': if (ev.type === 'change') importFile(el.files[0]); return;
    default: return;
  }
  commit();
}
document.addEventListener('input', onInput);
document.addEventListener('change', onInput);

async function importFile(file) {
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data || !Array.isArray(data.sessions) || !data.settings) throw new Error('formato');
    if (!confirm(`Importar copia con ${data.sessions.length} sesiones? Reemplaza los datos actuales.`)) return;
    delete data.exportedAt;
    db = migrate(data);
    commit(); applyTheme(); toast('Copia importada ✓'); render();
  } catch {
    toast('El archivo no es una copia válida');
  }
}

// ---------- Inicio ----------
applyTheme();
render();
syncWakeLock();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
