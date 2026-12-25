// Движение. Всё построено на пружинах, как в библиотеке Motion, но без самой библиотеки:
// пружина заранее считается в кривую, а двигает элементы сам браузер, поэтому кадры не теряются.
// Меняются в основном положение и прозрачность. Нажимать можно сразу, не дожидаясь конца.

const still = matchMedia('(prefers-reduced-motion: reduce)');

/** duration: когда движение на глаз закончено, сек. bounce: 0 без отскока, 1 очень упруго. */
export function spring(duration, bounce = 0) {
  const damping = 1 - bounce;
  const speed = (2 * Math.PI) / (duration * 1.2);
  const at = (t) => {
    if (damping >= 1) return 1 - Math.exp(-speed * t) * (1 + speed * t);
    const wave = speed * Math.sqrt(1 - damping * damping);
    return 1 - Math.exp(-damping * speed * t) * (Math.cos(wave * t) + ((damping * speed) / wave) * Math.sin(wave * t));
  };
  // Конец там, где отклонение больше не вернётся за полпроцента.
  let end = duration;
  for (let t = 0; t < duration * 5; t += 0.01) if (Math.abs(at(t) - 1) > 0.005) end = t + 0.01;
  const steps = Math.max(12, Math.round(end * 40));
  const curve = Array.from({ length: steps + 1 }, (_, i) => (i === steps ? 1 : at((i / steps) * end)).toFixed(4));
  return { duration: end * 1000, easing: `linear(${curve.join(',')})` };
}

export const QUICK = spring(0.22);
export const SOFT = spring(0.42, 0.12);
export const LIVELY = spring(0.45, 0.3);
export const HEAVY = spring(0.9, 0.22);

export function animate(el, frames, type = SOFT, delay = 0) {
  if (!el || still.matches || !el.animate) return null;
  return el.animate(frames, { ...type, delay, fill: 'backwards' });
}

/** Элементы мягко появляются друг за другом. */
export function reveal(els, { x = 0, y = 12, scale = 1, delay = 0, stagger = 28, type = SOFT, limit = 14 } = {}) {
  [...els].slice(0, limit).forEach((el, i) =>
    animate(el, [{ opacity: 0, transform: `translate(${x}px, ${y}px) scale(${scale})` }, { opacity: 1, transform: 'none' }], type, delay + i * stagger));
}

/** Текст проявляется по словам. */
export function words(el, { delay = 0, stagger = 80 } = {}) {
  [...(el?.children ?? [])].forEach((word, i) =>
    animate(word, [{ opacity: 0, transform: 'translateY(18px)', filter: 'blur(8px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], spring(0.6, 0.1), delay + i * stagger));
}

/** Число «прокручивается» в сторону изменения. */
export const roll = (el, direction) =>
  animate(el, [{ opacity: 0.2, transform: `translateY(${direction * 14}px)` }, { opacity: 1, transform: 'none' }], QUICK);

/** Линия рисуется слева направо. */
export const draw = (el, delay = 0, type = spring(0.5)) =>
  animate(el, [{ clipPath: 'inset(-4px 100% -4px 0)' }, { clipPath: 'inset(-4px -4px -4px 0)' }], type, delay);

// ---------- Переезд с места на место ----------
// Экран перерисовывается целиком, поэтому запоминаем, где стояли помеченные data-move
// элементы, и пускаем новые от старого места к новому.

export const snapshot = (root) =>
  new Map([...root.querySelectorAll('[data-move]')].map((el) => [el.dataset.move, el.getBoundingClientRect()]));

export function glide(root, before, type = spring(0.38, 0.16)) {
  if (still.matches) return;
  for (const el of root.querySelectorAll('[data-move]')) {
    const from = before.get(el.dataset.move);
    if (!from?.width) continue;
    const to = el.getBoundingClientRect();
    if (!to.width) continue;
    const dx = from.left - to.left, dy = from.top - to.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    animate(el, [
      { transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width}, ${from.height / to.height})` },
      { transformOrigin: '0 0', transform: 'none' },
    ], type);
  }
}

// ---------- Окно снизу ----------

export function sheetIn(sheet) {
  animate(sheet, [{ transform: 'translateY(100%)' }, { transform: 'none' }], spring(0.42, 0.1));
}

/** Окно закрывается сразу, а вниз уезжает его неживая копия: ждать её не нужно. */
export function sheetOut(sheet) {
  if (still.matches || !sheet.open) return;
  const box = sheet.getBoundingClientRect();
  const shade = document.createElement('div');
  shade.className = 'ghost-shade';
  const ghost = document.createElement('div');
  ghost.className = 'ghost';
  ghost.innerHTML = sheet.innerHTML;
  ghost.scrollTop = sheet.scrollTop;
  Object.assign(ghost.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  for (const el of [shade, ghost]) { el.inert = true; el.setAttribute('aria-hidden', 'true'); document.body.append(el); }
  // Копия нужна только на время движения. Таймер на случай, если приложение свернут посреди него.
  const clear = () => { shade.remove(); ghost.remove(); };
  setTimeout(clear, 600);
  const type = spring(0.3);
  shade.animate([{ opacity: 1 }, { opacity: 0 }], { ...type, fill: 'forwards' });
  ghost.animate([{ transform: 'none' }, { transform: 'translateY(105%)' }], { ...type, fill: 'forwards' }).finished.then(clear, clear);
}
