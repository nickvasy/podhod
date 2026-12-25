// График прогресса: одна линия, точка на каждую тренировку.
// Рисуется в настоящих пикселях, поэтому подписи не сжимаются вместе с графиком.
import { scaleTicks, formatNumber } from './logic.js';

const HEIGHT = 208;
const PAD = { top: 12, right: 12, bottom: 28, left: 44 };

/** Где на рисунке стоит каждая точка. down: рост это уменьшение, поэтому шкала перевёрнута и линия всё равно идёт вверх. */
export function layout(points, width, down = false) {
  const ticks = scaleTicks(Math.min(...points.map((p) => p.value)), Math.max(...points.map((p) => p.value)));
  const low = ticks[0], high = ticks[ticks.length - 1];
  const first = points[0].date, last = points[points.length - 1].date;
  const right = width - PAD.right, bottom = HEIGHT - PAD.bottom;
  const x = (date) => PAD.left + ((date - first) / (last - first || 1)) * (right - PAD.left);
  const y = (value) => {
    const share = (value - low) / (high - low);
    return bottom - (down ? 1 - share : share) * (bottom - PAD.top);
  };
  return { ticks, right, bottom, y, spots: points.map((p) => ({ x: x(p.date), y: y(p.value) })) };
}

/** Ближайшая к пальцу точка: попадать точно в кружок не нужно. */
export const nearest = (spots, x) =>
  spots.reduce((best, s, i) => (Math.abs(s.x - x) < Math.abs(spots[best].x - x) ? i : best), 0);

export function chart(points, selected, width, { label, dateText, down }) {
  const { ticks, right, bottom, y, spots } = layout(points, width, down);
  const n = (v) => v.toFixed(1);
  // Когда тренировок много, кружки слиплись бы: оставляем линию и выбранную точку.
  const roomy = (right - PAD.left) / spots.length >= 14;
  const at = spots[selected];
  return `<svg class="chart" width="${width}" height="${HEIGHT}" viewBox="0 0 ${width} ${HEIGHT}" role="img" aria-label="${label}">
    ${ticks.map((t) => `<path class="grid" d="M${PAD.left} ${n(y(t))}H${right}"/><text x="${PAD.left - 12}" y="${n(y(t) + 4)}" text-anchor="end">${formatNumber(t)}</text>`).join('')}
    <text x="${PAD.left}" y="${HEIGHT - 6}">${dateText(points[0].date)}</text>
    <text x="${right}" y="${HEIGHT - 6}" text-anchor="end">${dateText(points[points.length - 1].date)}</text>
    <path class="cursor" d="M${n(at.x)} ${PAD.top}V${bottom}"/>
    <polyline class="line" points="${spots.map((s) => `${n(s.x)},${n(s.y)}`).join(' ')}"/>
    ${roomy ? spots.map((s) => `<circle class="dot" cx="${n(s.x)}" cy="${n(s.y)}" r="4"/>`).join('') : ''}
    <circle class="dot picked" cx="${n(at.x)}" cy="${n(at.y)}" r="6"/>
  </svg>`;
}

/** Переносит выбор без перерисовки, чтобы можно было вести пальцем по графику. */
export function moveCursor(svg, spot) {
  svg.querySelector('.cursor').setAttribute('d', `M${spot.x.toFixed(1)} ${PAD.top}V${HEIGHT - PAD.bottom}`);
  const dot = svg.querySelector('.picked');
  dot.setAttribute('cx', spot.x.toFixed(1));
  dot.setAttribute('cy', spot.y.toFixed(1));
}
