// Datos del "Plan personal de hipertrofia en casa" (v1.0).
// Todo lo que la app necesita saber del plan vive aquí, separado de la lógica y la interfaz.

export const MAX_LOAD_KG = 20; // carga total de discos disponible

export const EXERCISES = {
  flexiones: {
    name: 'Flexiones tradicionales', sets: 3, repMin: 8, repMax: 12, rest: [90, 120],
    loaded: false, perSide: false,
    tips: [
      'Manos algo más abiertas que los hombros.',
      'Cuerpo alineado desde la cabeza hasta los talones.',
      'Descender de forma controlada.',
      'Si no llegás a 8 repeticiones limpias, usá la variante con manos elevadas sobre una superficie firme.',
      'Si superás 12 con facilidad, aumentá gradualmente la dificultad.',
    ],
    harder: 'pies elevados, pausa abajo de 2 s o bajada de 3–4 s',
  },
  dominadas_pronas: {
    name: 'Dominadas pronas', sets: 3, repMin: 4, repMax: 5, rest: [120, 180],
    loaded: false, perSide: false,
    tips: [
      'Palmas mirando hacia adelante.',
      'Empezar desde una posición controlada, sin balancearse.',
      'Subir hasta superar la barra con el mentón si la movilidad lo permite.',
      'Bajar de forma controlada.',
      'No hacer todas las series al máximo. Objetivo inicial: 3 series de 4–5.',
    ],
    harder: 'avanzar gradualmente: sumar 1 repetición en una serie por vez (3×6, luego 3×7…) o bajada lenta',
  },
  remo: {
    name: 'Remo inclinado con barra', sets: 3, repMin: 10, repMax: 15, rest: [120, 120],
    loaded: true, startLoad: 20, perSide: false,
    tips: [
      'Flexionar ligeramente las rodillas.',
      'Llevar la cadera hacia atrás y mantener la espalda neutra.',
      'Llevar la barra hacia la zona baja del abdomen.',
      'No impulsarse con la espalda ni encorvarse.',
      'Probar hasta 20 kg si se controla bien la técnica.',
    ],
    harder: 'pausa de 1–2 s arriba o bajada de 3 s',
  },
  rumano: {
    name: 'Peso muerto rumano con barra', sets: 2, repMin: 12, repMax: 15, rest: [120, 120],
    loaded: true, startLoad: 20, perSide: false,
    tips: [
      'Rodillas ligeramente flexionadas.',
      'Llevar la cadera hacia atrás.',
      'Mantener la barra cerca de las piernas y la espalda neutra.',
      'Bajar hasta donde se conserve la postura, sin buscar tocar el suelo.',
      'Comenzar con una carga cómoda, hasta 20 kg si la técnica es correcta.',
    ],
    harder: 'bajada de 3–4 s, pausa abajo o una serie más',
  },
  curl: {
    name: 'Curl de bíceps con barra', sets: 2, repMin: 10, repMax: 15, rest: [60, 90],
    loaded: true, startLoad: 10, perSide: false,
    tips: [
      'Codos cerca del torso.',
      'Evitar balancear la espalda.',
      'Bajar lentamente.',
      'Usar una carga que permita al menos 10 repeticiones estrictas.',
    ],
    harder: 'bajada de 3 s o pausa a mitad de recorrido',
  },
  bulgara: {
    name: 'Sentadilla búlgara', sets: 3, repMin: 8, repMax: 12, rest: [90, 120],
    loaded: false, perSide: true,
    tips: [
      'Apoyar el pie trasero sobre una superficie firme y estable, de altura moderada.',
      'Mantener el tronco controlado y bajar sin perder el equilibrio.',
      'Comenzar sin peso.',
      'Con 3×12 por pierna y buena técnica: sostener la barra de forma segura o usar una mochila bien ajustada con carga.',
      'No improvisar posiciones inestables.',
    ],
    harder: 'sostener la barra con discos de forma segura o mochila con carga',
  },
  zancadas: {
    name: 'Zancadas hacia atrás', sets: 2, repMin: 10, repMax: 10, rest: [90, 90],
    loaded: false, perSide: true,
    tips: [
      'Dar un paso hacia atrás y bajar de forma controlada.',
      'Mantener la rodilla delantera alineada con el pie.',
      'Empezar sin peso; aumentar dificultad antes que sacrificar equilibrio.',
    ],
    harder: 'bajada lenta, pausa abajo o mochila con carga',
  },
  pike: {
    name: 'Flexiones tipo pike', sets: 2, repMin: 6, repMax: 10, rest: [90, 120],
    loaded: false, perSide: false,
    tips: [
      'Caderas elevadas, formando una V invertida.',
      'Flexionar los codos y acercar la cabeza al suelo entre las manos.',
      'Mantener el movimiento dentro de un rango cómodo.',
      'Si molestan hombros o muñecas, reemplazar por flexiones tradicionales o inclinadas.',
    ],
    harder: 'pies elevados sobre una superficie firme o bajada lenta',
  },
  dominadas_supinas: {
    name: 'Dominadas supinas', sets: 2, repMin: 4, repMax: 5, rest: [120, 180],
    loaded: false, perSide: false,
    tips: [
      'Palmas mirando hacia el cuerpo.',
      'Evitar balanceos y no llegar al fallo.',
      'Ya se trabajan dominadas pronas en la rutina A: mantener un volumen moderado.',
    ],
    harder: 'sumar 1 repetición por vez o bajada lenta',
  },
  puente: {
    name: 'Puente de glúteos unilateral', sets: 2, repMin: 12, repMax: 15, rest: [60, 90],
    loaded: false, perSide: true,
    tips: [
      'Apoyar la espalda alta en el suelo.',
      'Empujar con un pie mientras la otra pierna queda elevada.',
      'Subir la cadera sin arquear excesivamente la zona lumbar.',
      'Hacer ambos lados con el mismo número de repeticiones.',
    ],
    harder: 'pausa de 2 s arriba o disco sobre la cadera',
  },
  gemelos: {
    name: 'Elevación de gemelos unilateral', sets: 2, repMin: 15, repMax: 20, rest: [60, 60],
    loaded: false, perSide: true,
    tips: [
      'Subir el talón todo lo posible sin perder equilibrio.',
      'Hacer una pausa breve arriba y bajar lentamente.',
      'Usar una pared como apoyo si hace falta.',
    ],
    harder: 'desde un escalón para más rango, pausa más larga o sostener un disco',
  },
};

export const ROUTINES = {
  A: ['flexiones', 'dominadas_pronas', 'remo', 'rumano', 'curl'],
  B: ['bulgara', 'zancadas', 'pike', 'dominadas_supinas', 'puente', 'gemelos'],
};

export const WARMUP = [
  'Caminar en el lugar o moverse suavemente: 2 min',
  'Círculos de hombros y movilidad de brazos: 10',
  'Movilidad de cadera: 10',
  'Sentadillas sin peso: 10',
  'Bisagra de cadera sin peso: 10',
  'Una serie fácil del primer ejercicio',
];

export const PHASES = [
  { name: 'Adaptación', from: 1, to: 2, focus: 'Aprender técnica, encontrar cargas y no entrenar al límite.' },
  { name: 'Construcción', from: 3, to: 6, focus: 'Aumentar repeticiones manteniendo buena ejecución.' },
  { name: 'Progresión', from: 7, to: 10, focus: 'Incorporar variantes más difíciles cuando corresponda.' },
  { name: 'Evaluación', from: 11, to: 12, focus: 'Comparar rendimiento, medidas, peso y recuperación.' },
];

export const TOTAL_WEEKS = 12;

export const MORNING_SCHEDULE = [
  ['06:00', 'Levantarse'],
  ['06:10', 'Agua y pequeño alimento opcional'],
  ['06:20', 'Calentamiento'],
  ['06:30–07:15', 'Entrenamiento'],
  ['07:15–07:45', 'Desayuno'],
  ['07:45–08:30', 'Ducha y preparación'],
  ['08:30–09:00', 'Margen para terminar y salir'],
  ['09:00', 'Salida de casa'],
];

export const SLEEP_SCHEDULE = [
  ['21:00', 'Empezar a bajar el ritmo'],
  ['21:15–21:30', 'Prepararse para dormir'],
  ['21:30–22:00', 'Acostarse con intención de dormir'],
  ['06:00', 'Despertarse'],
];

export const SLEEP_HABITS = [
  'Mantener una hora de despertar regular.',
  'Buscar luz natural durante la mañana.',
  'Evitar cafeína y mate en las 8 horas previas a dormir.',
  'Reducir pantallas y contenido estimulante antes de acostarse.',
  'Preparar ropa, comida y pertenencias con anticipación.',
  'Dormitorio oscuro, silencioso y fresco.',
  'Si no aparece el sueño, levantarse y hacer algo tranquilo con poca luz; volver con somnolencia.',
  'No usar el entrenamiento como motivo para recortar horas de sueño.',
];

export const RESTRICTIONS = [
  'No hacer press de banca improvisado: no hay banco ni soportes.',
  'No hacer sentadillas con la barra en la espalda: no hay soportes.',
  'No hacer press militar con barra si no se puede llevar a la posición inicial y devolver al suelo con seguridad.',
  'No intentar levantar cargas que no se puedan colocar o retirar con control.',
  'Revisar que los cierres de los discos estén firmes antes de cada serie.',
  'Detener el ejercicio si aparece dolor agudo, mareo o pérdida de control.',
];

export const RECOVERY_RULES = [
  'Si dormiste razonablemente bien y te sentís recuperado, hacé la sesión prevista.',
  'Si dormiste muy poco, estás agotado o el rendimiento cayó claramente, reducí una serie por ejercicio o reemplazá la sesión por descanso/caminata suave.',
  'No recuperes una sesión perdida haciendo dos entrenamientos juntos.',
  'No agregues un cuarto día hasta llevar varias semanas recuperándote bien.',
];

export const PRINCIPLES = [
  'La constancia importa más que entrenar al máximo.',
  'La técnica tiene prioridad sobre la carga.',
  'Las series deben ser exigentes, pero controladas.',
  'El progreso se mide durante semanas, no de un día para otro.',
  'La alimentación debe ser suficiente y sostenible económicamente.',
  'El descanso es parte del entrenamiento.',
  'No hace falta comprar equipamiento para comenzar.',
  'Ajustar el plan según el rendimiento y la recuperación real.',
];

export const SUPPLEMENTS = [
  ['Creatina monohidratada', 'Opcional: 3–5 g diarios, sin fase de carga, a cualquier hora. Mantener buena hidratación. Consultar antes si hay una condición médica.'],
  ['Proteína en polvo', 'Opcional. Solo útil si facilita llegar a la proteína diaria. Puede reemplazarse por alimentos comunes.'],
];

export const APPETITE_TIPS = [
  'Repartir la comida en 3 comidas y 1 colación.',
  'Alimentos de mayor densidad energética: aceite, avena, leche, arroz, papa y pan.',
  'Preparar arroz, huevos, pollo o legumbres con anticipación.',
  'Licuados de leche, banana y avena si es más fácil beber calorías.',
  'No reemplazar sistemáticamente comidas por suplementos.',
];

export const MEALS_EXAMPLE = [
  ['Desayuno (post-entreno)', '3 huevos · 2 tostadas u 80 g de pan · 250 ml de leche · 1 banana'],
  ['Almuerzo', '150 g de pollo cocido · 250 g de arroz cocido · verduras · 1 cda de aceite'],
  ['Merienda', '200 g de yogur natural · 40 g de avena · 1 fruta'],
  ['Cena', '150 g de carne/pollo o legumbres + huevo · 250–300 g de papa o batata · verduras · pan o arroz si faltan calorías'],
];

// Valores aproximados por porción (varían según marca y cocción).
export const QUICK_FOODS = [
  { icon: '🥚', name: 'Huevo (1 u.)', kcal: 72, protein: 6.3, fat: 4.8 },
  { icon: '🍞', name: 'Pan (80 g / 2 tostadas)', kcal: 210, protein: 7, fat: 2.5 },
  { icon: '🥛', name: 'Leche (250 ml)', kcal: 150, protein: 8, fat: 8 },
  { icon: '🍌', name: 'Banana (1 u.)', kcal: 105, protein: 1.3, fat: 0.4 },
  { icon: '🍗', name: 'Pollo cocido (150 g)', kcal: 250, protein: 45, fat: 6 },
  { icon: '🍚', name: 'Arroz cocido (250 g)', kcal: 325, protein: 6.5, fat: 0.7 },
  { icon: '🫒', name: 'Aceite (1 cda)', kcal: 120, protein: 0, fat: 13.5 },
  { icon: '🥣', name: 'Yogur natural (200 g)', kcal: 125, protein: 7, fat: 6.5 },
  { icon: '🌾', name: 'Avena (40 g)', kcal: 150, protein: 5.3, fat: 2.8 },
  { icon: '🍎', name: 'Fruta (1 u.)', kcal: 80, protein: 0.5, fat: 0.3 },
  { icon: '🥩', name: 'Carne picada (150 g cocida)', kcal: 375, protein: 39, fat: 24 },
  { icon: '🥔', name: 'Papa/batata (300 g)', kcal: 240, protein: 6, fat: 0.3 },
  { icon: '🫘', name: 'Lentejas/porotos cocidos (200 g)', kcal: 230, protein: 17, fat: 0.8 },
  { icon: '🐟', name: 'Atún en lata (120 g)', kcal: 140, protein: 30, fat: 1.5 },
  { icon: '🧀', name: 'Queso (30 g)', kcal: 110, protein: 7, fat: 9 },
  { icon: '🥄', name: 'Ricota (100 g)', kcal: 150, protein: 10, fat: 11 },
];

export const WEEKLY_CHECKS = [
  ['sessions', 'Completé las tres sesiones o adapté según mi recuperación'],
  ['logged', 'Registré cargas y repeticiones'],
  ['technique', 'Mantuve técnica controlada'],
  ['protein', 'Alcancé la proteína diaria la mayoría de los días'],
  ['kcal', 'Me acerqué al objetivo calórico'],
  ['weighed', 'Registré mi peso varias mañanas'],
  ['sleep', 'Prioricé 7–9 horas de sueño'],
  ['rest', 'Incluí días de descanso'],
  ['notes', 'Anoté molestias, fatiga o cambios de rendimiento'],
];

export const BASELINE = { pushups: '10–15', pullups: '6–8', squats: '15–20' };

export const DEFAULT_SETTINGS = {
  weightRef: 64.5,
  kcal: 2400,
  proteinMin: 125,
  proteinMax: 135,
  fatMin: 65,
  fatMax: 80,
  waterGoal: 8,
  plates: '4x5',     // inventario de discos: 4 discos de 5 kg
  lastBackup: null,
  theme: 'auto',
  onboarded: false,  // ya vio la bienvenida     // 'auto' | 'light' | 'dark'  // fecha ISO de la última exportación
};
