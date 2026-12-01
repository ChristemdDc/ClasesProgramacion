// Gráfico de líneas mínimo en SVG (sin librerías).
// points: [{ label, y }]. Devuelve un string SVG.
export function lineChart(points, { unit = '', decimals = 0, height = 150 } = {}) {
  if (!points.length) return '<p class="muted small">Todavía no hay datos para graficar.</p>';
  const W = 320, H = height, padL = 34, padR = 10, padT = 12, padB = 22;
  const ys = points.map((p) => p.y);
  let min = Math.min(...ys), max = Math.max(...ys);
  if (min === max) { min -= 1; max += 1; }
  const pad = (max - min) * 0.12;
  min -= pad; max += pad;
  const x = (i) => padL + (points.length === 1 ? (W - padL - padR) / 2 : (i * (W - padL - padR)) / (points.length - 1));
  const y = (v) => padT + (1 - (v - min) / (max - min)) * (H - padT - padB);
  const f = (v) => v.toFixed(decimals).replace('.', ',');

  const ticks = [min + pad, (min + max) / 2, max - pad];
  const grid = ticks.map((t) => `
    <line x1="${padL}" x2="${W - padR}" y1="${y(t)}" y2="${y(t)}" class="c-grid"/>
    <text x="${padL - 5}" y="${y(t) + 3.5}" class="c-tick" text-anchor="end">${f(t)}</text>`).join('');

  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ');
  const dots = points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.y)}" r="3.2" class="c-dot"><title>${p.label}: ${f(p.y)} ${unit}</title></circle>`).join('');

  const labelIdx = points.length <= 4 ? points.map((_, i) => i) : [0, Math.floor((points.length - 1) / 2), points.length - 1];
  const anchor = (i) => (points.length === 1 ? 'middle' : i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle');
  const labels = labelIdx.map((i) => `<text x="${x(i) + (anchor(i) === 'start' ? -4 : anchor(i) === 'end' ? 4 : 0)}" y="${H - 6}" class="c-tick" text-anchor="${anchor(i)}">${points[i].label}</text>`).join('');

  const last = points[points.length - 1];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico, último valor ${f(last.y)} ${unit}">
    ${grid}<path d="${path}" class="c-line"/>${dots}${labels}</svg>`;
}

// Anillo de progreso (donut). tone: clase de color ('kcal' | 'protein' | 'water').
export function ring(value, goal, { label = '', unit = '', tone = 'kcal', size = 96 } = {}) {
  const r = 40, c = 2 * Math.PI * r;
  const pct = goal > 0 ? Math.max(0, Math.min(1, value / goal)) : 0;
  const shown = Math.round(value);
  return `<div class="ring ring-${tone}${pct >= 1 ? ' full' : ''}">
    <svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">
      <circle cx="50" cy="50" r="${r}" class="ring-track"/>
      ${pct > 0 ? `<circle cx="50" cy="50" r="${r}" class="ring-val" stroke-dasharray="${(pct * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 50 50)"/>` : ''}
    </svg>
    <div class="ring-center"><b>${shown}</b><span>${unit}</span></div>
    <div class="ring-label">${label}<small>de ${Math.round(goal)}</small></div>
  </div>`;
}
