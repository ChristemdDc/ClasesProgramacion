# Plan de la app "Hipertrofia en casa"

App móvil para seguir el *Plan personal de hipertrofia en casa* (12 semanas):
entrenamientos, progresión, peso corporal, alimentación, sueño y revisión semanal.

## 1. Decisiones técnicas

| Decisión | Elección | Motivo |
| --- | --- | --- |
| Tipo de app | **PWA** (Progressive Web App) | Se instala en Android/iOS desde el navegador ("Añadir a pantalla de inicio"), funciona sin conexión y no requiere tiendas ni cuentas de desarrollador. |
| Tecnología | HTML + CSS + JavaScript (módulos ES), sin dependencias | Nada que compilar, fácil de leer y modificar como ejercicio de programación. |
| Datos | `localStorage` del teléfono | Privado: los datos no salen del móvil. Copia de seguridad manual en JSON (exportar/importar). |
| Offline | Service Worker con caché de la app | Se usa en casa sin depender de la red. |
| Publicación | GitHub Pages sirviendo la carpeta `docs/` | Gratis y con HTTPS (requisito para instalar una PWA). |

## 2. Estructura del código

```
docs/                      ← la app (lo que se publica)
  index.html               ← esqueleto + navegación inferior
  manifest.webmanifest     ← nombre, iconos, colores (instalación)
  sw.js                    ← service worker (modo sin conexión)
  css/styles.css           ← estilos (modo claro/oscuro automático)
  icons/                   ← iconos de la app
  js/plan.js               ← el plan en datos: rutinas, ejercicios, técnica, horarios, objetivos
  js/logic.js              ← lógica pura (calendario A/B, etapas, progresión, promedios) — con tests
  js/store.js              ← carga/guardado y migración de datos
  js/charts.js             ← gráficos SVG simples
  js/app.js                ← pantallas e interacción
tests/logic.test.mjs       ← tests de la lógica (node --test)
```

## 3. Funcionalidades (todas implementadas en la v1)

### Hoy (inicio)
- Semana actual (1–12), etapa (Adaptación, Construcción, Progresión, Evaluación) y su enfoque.
- Qué toca hoy según el calendario: Lunes/Miércoles/Sábado con alternancia A-B-A / B-A-B;
  martes y viernes "descanso o caminata suave"; jueves y domingo descanso.
- Estado de la semana (sesiones hechas / pendientes / perdidas). Recordatorio: no recuperar
  sesiones perdidas haciendo dos juntas.
- Registro rápido: peso de la mañana, horas de sueño, vasos de agua.
- Resumen de calorías y proteína del día frente al objetivo.
- Aviso en las semanas de revisión (4, 8, 12).

### Entreno
- **Chequeo de recuperación** antes de empezar (bien / regular / mal). Si es "mal": sesión reducida
  (−1 serie por ejercicio) o cambiar por descanso, como indica la regla de recuperación.
- Calentamiento como lista de verificación.
- Registro por ejercicio: carga (kg de discos, máx. 20 kg), variante, repeticiones y repeticiones en
  reserva (RIR) por serie, notas de técnica/molestias.
- Muestra la última vez que se hizo el ejercicio y una **sugerencia de progresión doble**
  (sumar repeticiones → subir carga o variante más difícil; si ya se usan los 20 kg, progresar con
  pausas o bajadas lentas).
- **Temporizador de descanso** con la duración del plan, vibración y sonido al terminar.
- Pantalla encendida durante la sesión (Wake Lock, si el móvil lo soporta).
- El borrador se guarda constantemente: cerrar la app no pierde la sesión.
- Historial de sesiones, detalle, edición y borrado.

### Progreso
- Gráfico e historial por ejercicio (carga y repeticiones totales).
- Peso: registro, promedio semanal, ritmo de subida y **sugerencia de ajuste calórico**
  (objetivo +0,1–0,25 kg/semana; ±100–150 kcal).
- Tests cada 4 semanas: flexiones y dominadas máximas (con la línea base del plan).
- Medidas corporales opcionales (cintura, pecho, brazo, muslo).

### Comida
- Totales del día vs. objetivo (≈2.400 kcal, 125–135 g de proteína, 65–80 g de grasa).
- Alimentos rápidos con porciones del plan (valores aproximados y editables) + entrada libre +
  alimentos frecuentes propios. Contador de agua.
- Consejos para poco apetito y para antes/después de entrenar.

### Más
- **Revisión semanal**: lista de control del plan con datos calculados automáticamente
  (sesiones, pesajes, días con proteína, sueño medio) + energía, apetito, molestias, logros
  y objetivo. Botón para copiar el resumen con el formato de la plantilla del plan.
- **Guía**: estructura, horario de mañana, calentamiento, técnica de cada ejercicio,
  restricciones de seguridad, plan de 12 semanas, sueño, suplementos y principios.
- **Ajustes**: fecha de inicio, peso de referencia, objetivos nutricionales, exportar/importar
  copia de seguridad, borrar datos.

## 4. Modelo de datos (localStorage, clave `hipertrofia.v1`)

```js
{
  version: 1,
  settings: { startDate, weightRef, kcal, proteinMin, proteinMax, fatMin, fatMax, waterGoal },
  sessions: [{ id, date, routine: 'A'|'B', week, reduced, durationMin, energy, notes,
               exercises: [{ id, load, variant, plannedSets, notes, sets: [{ reps, rir }] }] }],
  draft: null | { ...sesión en curso },
  rests:     { 'YYYY-MM-DD': 'walk' | 'rest' },
  weights:   [{ date, kg }],
  measures:  [{ date, waist, chest, arm, thigh }],
  tests:     [{ date, pushups, pullups }],
  nutrition: { 'YYYY-MM-DD': [{ name, kcal, protein, fat }] },
  water:     { 'YYYY-MM-DD': vasos },
  sleep:     { 'YYYY-MM-DD': horas },
  weekly:    { '<n semana>': { checks, energy, appetite, issues, wins, nextGoal } },
  customFoods: [{ name, kcal, protein, fat }]
}
```

## 5. Mejoras v1.1 (implementadas)

| Mejora | Qué hace |
| --- | --- |
| Inventario de discos | En Ajustes se indican los discos (p. ej. `2x5 4x2,5`). La sugerencia de progresión dice la **siguiente carga exacta** y cada ejercicio con barra muestra cómo armarla ("Por lado: 5 + 2,5 kg") o avisa si esa carga no se puede armar en pares. |
| Récords personales | Al guardar una sesión detecta récords (carga máxima, más reps en una serie o más reps totales con la misma carga) y los muestra en el detalle y en Progreso. |
| Señales de fatiga | Energía ≤2 en las dos últimas sesiones, repeticiones en baja 3 sesiones seguidas con la misma carga o sueño medio <6,5 h → sugiere sesiones reducidas, como indica el plan. |
| ¿Listo para un 4º día? | En la revisión semanal: 4 semanas seguidas con 3/3 sesiones, energía ≥3,5, sueño ≥7 h y sin fatiga. |
| Recordatorios por calendario | Archivo `.ics` con las 36 sesiones (rutina A/B de cada día, alarma 06:20), aviso diario de 21:00 para dormir y revisión semanal del domingo. Funciona con las alarmas del calendario del móvil, sin servidor. |
| Exportar a CSV | Entrenamientos (una fila por serie) y diario (peso, sueño, comida, agua), con `;` y coma decimal para Excel/Sheets en español. |
| Aviso de copia de seguridad | Si hay sesiones y no se exportó una copia en 14 días, lo recuerda en Hoy. |
| Detalles | Plurales correctos, etiquetas de gráficos sin recortes, aviso arriba de la pantalla para no tapar el temporizador. |

## 6. Mejoras v1.2–v1.4 (implementadas)

| Mejora | Qué hace |
| --- | --- |
| Rediseño visual | Tarjeta principal del día, anillos de nutrición, sesión guiada con ejercicio actual resaltado y ejercicios hechos plegados, botones +/− para repeticiones. |
| Tema | Automático, claro u oscuro (Ajustes → Apariencia). |
| Discos 4 × 5 kg | Cargas posibles 0, 10 y 20 kg; carga inicial 20 kg en remo y rumano, 10 kg en curl. |
| Entrenar en un día de descanso | Si hoy no toca y ayer no entrenaste, la app propone entrenar y reorganiza el resto de la semana (p. ej. Mar A · Jue B · Sáb A) dejando un día de descanso entre sesiones. Se puede deshacer. |
| Resumen al terminar | Pantalla de celebración con minutos, series, repeticiones, kg movidos, récords y racha. |
| Descanso a pantalla completa | Cuenta atrás grande con lo que viene después; se puede minimizar. |
| Racha de constancia | Semanas seguidas cumpliendo 3/3 (los descansos por recuperación cuentan como adaptación). |
| Bienvenida | 4 pasos la primera vez: presentación, fecha de inicio y peso, discos y tema, instalación. |
| Mapa de 12 semanas | Cuadrícula en Progreso con sesiones hechas, reducidas, adaptadas y perdidas. |
| Tendencia del peso | Promedio de 7 días, diferencia con la semana anterior y minigráfico en Hoy. |
| Ilustraciones | Figura de cada ejercicio en la guía y durante la sesión. |

## 7. Evaluación técnica (v1.6, a partir del informe de la semana 1)

| Mejora | Qué hace |
| --- | --- |
| Datos técnicos por ejercicio | Músculo principal y secundarios, puntos técnicos verificables, errores frecuentes y ejercicio complementario (dominadas escapulares 2 × 6–8). La técnica de la Rutina A incorpora las correcciones del informe. |
| Registro por ejercicio | En cada sesión: ¿se mantuvo la técnica? (sí / a medias / no), sensación muscular, molestias (dónde), observaciones y próximo objetivo, que aparece como «Objetivo de hoy» en la sesión siguiente. |
| Cierre de sesión | ¿Se completaron todas las series?, intensidad percibida, fatiga excesiva y energía. Aviso si se registraron más series de las planificadas. |
| Técnica antes que progresión | Si se marca la técnica como «a medias» o «no», la sugerencia no sube la dificultad aunque se llegue al máximo de repeticiones. |
| Evaluación técnica | Independiente de las cargas, en las semanas 1, 2, 4, 8 y 12. Cada punto técnico se marca ✓ / a veces / ✗ (puntaje 0–100 %), más control y ritmo (1–5), sensación y correcciones. Comparación por ejercicio de técnica, control y rendimiento. |
| Avisos | Fatiga excesiva marcada o molestias registradas aparecen en Hoy y en Entreno. |

Principio: sentir más un músculo no demuestra que trabaje más; las sensaciones son un dato complementario.

**v1.7:** las **dominadas escapulares (2 × 6–8, opcional)** forman parte de la Rutina A, antes de las dominadas pronas. Se pueden omitir en cada sesión; si se omiten no cuentan como pendientes ni se guardan.

## 8. Mejoras analizadas y no aplicadas

1. **Notificaciones push:** requieren un servidor que las envíe y en iPhone sólo funcionan con la app
   instalada. El calendario `.ics` cubre los recordatorios con alarmas nativas y sin servidor.
2. **Sincronización entre dispositivos:** implica cuentas y guardar datos personales fuera del
   teléfono. Por ahora, la copia JSON permite pasar los datos a otro móvil (exportar → importar).
   Si hiciera falta, la opción más simple sería guardar la copia en Google Drive.
3. **Rutina del 4º día:** el plan no la define. La app indica cuándo estás listo, pero qué ejercicios
   agregar (y qué día, para no entrenar los mismos músculos en días seguidos) es una decisión del plan.

## 9. Cómo publicarla e instalarla

1. En GitHub: *Settings → Pages → Build and deployment → Deploy from a branch*, elegir la rama y
   la carpeta **`/docs`**.
2. Abrir la URL de GitHub Pages en el móvil.
   - **Android (Chrome):** menú ⋮ → *Instalar app* / *Añadir a pantalla de inicio*.
   - **iPhone (Safari):** botón compartir → *Añadir a pantalla de inicio*.
3. Hacer una copia de seguridad (Más → Ajustes → Exportar) de vez en cuando.

Para probarla en el ordenador: `npx serve docs` (o `python3 -m http.server -d docs`) y abrir
`http://localhost:3000` / `:8000`. Tests: `node --test tests/`.
