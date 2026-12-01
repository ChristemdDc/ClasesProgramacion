// Ilustraciones simples de cada ejercicio (figura de palitos en SVG).
// Coordenadas en un lienzo de 200 × 120; el suelo está en y = 110.

const line = (a, b, cls = 'fig-limb') => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="${cls}"/>`;
const path = (pts, cls = 'fig-limb') => `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" class="${cls}"/>`;
const head = (p, r = 8) => `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" class="fig-head"/>`;
const ground = (x1 = 10, x2 = 190, y = 110) => `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" class="fig-ground"/>`;
const plate = (p, r = 11) => `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" class="fig-plate"/><circle cx="${p[0]}" cy="${p[1]}" r="2.5" class="fig-hub"/>`;
/** Flecha de movimiento: de a a b (con punta en b). */
function arrow(a, b) {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const s = 6;
  const p1 = [b[0] - s * Math.cos(ang - 0.5), b[1] - s * Math.sin(ang - 0.5)];
  const p2 = [b[0] - s * Math.cos(ang + 0.5), b[1] - s * Math.sin(ang + 0.5)];
  return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="fig-arrow"/><polyline points="${p1.join(',')} ${b.join(',')} ${p2.join(',')}" class="fig-arrow"/>`;
}
const doubleArrow = (a, b) => arrow(a, b) + arrow(b, a);
const label = (x, y, t) => `<text x="${x}" y="${y}" class="fig-text">${t}</text>`;

const FIGURES = {
  // Plancha alta: cuerpo recto de la cabeza a los talones; flecha de subida y bajada.
  flexiones: () => ground() +
    head([40, 62]) + line([50, 66], [180, 104]) + path([[54, 68], [54, 88], [54, 108]]) +
    doubleArrow([92, 50], [92, 70]),

  // Colgado de la barra con agarre prono (vista frontal).
  dominadas_pronas: () => `<line x1="45" y1="14" x2="155" y2="14" class="fig-bar"/>` +
    path([[76, 14], [70, 40], [88, 52]]) + path([[124, 14], [130, 40], [112, 52]]) +
    head([100, 38]) + line([100, 47], [100, 84]) + line([88, 52], [112, 52]) +
    path([[100, 84], [94, 100], [96, 116]]) + path([[100, 84], [106, 100], [104, 116]]) +
    arrow([168, 70], [168, 36]) + label(10, 112, 'agarre prono'),

  // Bisagra de cadera, espalda neutra, barra hacia el abdomen bajo.
  remo: () => ground() +
    path([[114, 110], [116, 88], [88, 64]]) + line([88, 64], [134, 40]) + head([144, 33]) +
    path([[132, 42], [112, 48], [120, 64]]) + plate([120, 66], 8) +
    doubleArrow([160, 56], [160, 84]),

  // Bisagra con barra pegada a las piernas, rodillas apenas flexionadas.
  rumano: () => ground() +
    path([[114, 110], [116, 88], [86, 62]]) + line([86, 62], [124, 32]) + head([133, 24]) +
    line([122, 34], [120, 86]) + plate([120, 90], 9) +
    `<path d="M 66 84 A 36 36 0 0 1 70 46" class="fig-arrow"/>` + arrow([68, 52], [70, 45]),

  // De pie, codo pegado al torso, barra sube en arco.
  curl: () => ground() +
    head([100, 16], 7) + line([100, 24], [100, 62]) +
    path([[100, 62], [102, 86], [100, 110]]) + path([[100, 62], [96, 86], [94, 110]]) +
    path([[100, 28], [104, 52], [126, 36]]) + plate([128, 34], 9) +
    `<path d="M 150 76 A 34 34 0 0 0 150 34" class="fig-arrow"/>` + arrow([152, 40], [150, 33]),

  // Pie trasero sobre una superficie firme; bajar con el tronco controlado.
  bulgara: () => ground() + `<rect x="140" y="82" width="44" height="28" rx="4" class="fig-box"/>` +
    path([[78, 110], [86, 82], [112, 76]]) + path([[112, 76], [128, 98], [160, 82]]) +
    line([112, 76], [114, 40]) + head([115, 28]) + path([[114, 44], [112, 70]]) +
    doubleArrow([64, 46], [64, 76]),

  // Paso atrás y bajar controlado; rodilla delantera alineada con el pie.
  zancadas: () => ground() +
    path([[74, 110], [82, 82], [108, 76]]) + path([[108, 76], [126, 104], [150, 110]]) +
    line([108, 76], [109, 40]) + head([110, 28]) + path([[109, 44], [108, 70]]) +
    arrow([150, 60], [180, 60]),

  // V invertida, cabeza hacia el suelo entre las manos.
  pike: () => ground() +
    path([[62, 110], [70, 94], [80, 78]]) + head([66, 90], 7) +
    line([80, 78], [120, 40]) + path([[120, 40], [142, 74], [166, 108]]) +
    doubleArrow([46, 58], [46, 84]),

  // Colgado con brazos estirados: sólo bajan los omóplatos (hombros lejos de las orejas).
  dominadas_escapulares: () => `<line x1="45" y1="14" x2="155" y2="14" class="fig-bar"/>` +
    path([[78, 14], [82, 34], [88, 50]]) + path([[122, 14], [118, 34], [112, 50]]) +
    head([100, 38]) + line([100, 47], [100, 84]) + line([88, 50], [112, 50]) +
    path([[100, 84], [94, 100], [96, 116]]) + path([[100, 84], [106, 100], [104, 116]]) +
    arrow([66, 36], [66, 56]) + arrow([134, 36], [134, 56]) + label(10, 112, 'codos estirados'),

  // Colgado de la barra con agarre supino.
  dominadas_supinas: () => `<line x1="45" y1="14" x2="155" y2="14" class="fig-bar"/>` +
    path([[84, 14], [78, 40], [90, 52]]) + path([[116, 14], [122, 40], [110, 52]]) +
    head([100, 38]) + line([100, 47], [100, 84]) + line([90, 52], [110, 52]) +
    path([[100, 84], [94, 100], [96, 116]]) + path([[100, 84], [106, 100], [104, 116]]) +
    arrow([168, 70], [168, 36]) + label(10, 112, 'agarre supino'),

  // Espalda alta en el suelo, una pierna apoyada y la otra elevada.
  puente: () => ground() +
    head([26, 100], 7) + line([36, 102], [98, 80]) + path([[40, 104], [84, 108]]) +
    path([[98, 80], [124, 70], [128, 110]]) + line([98, 80], [160, 56]) +
    arrow([96, 104], [96, 86]),

  // Sobre un escalón, talón bien arriba; mano en la pared.
  gemelos: () => ground() + `<rect x="74" y="98" width="46" height="12" rx="2" class="fig-box"/>` +
    `<line x1="160" y1="6" x2="160" y2="110" class="fig-ground"/>` +
    head([100, 12], 6) + line([100, 19], [100, 52]) + path([[100, 52], [101, 76], [100, 90], [110, 98]]) +
    path([[100, 52], [94, 72], [86, 80]]) + path([[100, 24], [128, 32], [158, 34]]) +
    doubleArrow([132, 70], [132, 92]),
};

export function exerciseSVG(id) {
  const fig = FIGURES[id];
  if (!fig) return '';
  return `<svg class="fig" viewBox="0 0 200 120" role="img" aria-label="Ilustración del ejercicio">${fig()}</svg>`;
}
