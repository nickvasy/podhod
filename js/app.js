// Экраны и нажатия. Расчёты лежат в logic.js, хранение в db.js.
import * as db from './db.js';
import * as L from './logic.js';
import * as B from './backup.js';
import { icon, chalk, plate } from './icons.js';
import * as M from './motion.js';
import { bodyMap } from './body.js';
import { chart, layout, nearest, moveCursor } from './chart.js';

const screen = document.getElementById('screen');
const sheet = document.getElementById('sheet');
const alertBox = document.getElementById('alert');
const fileInput = document.getElementById('backup-file');

const state = {
  gyms: [], days: [], exercises: [], workouts: [],
  meta: {},            // мелочи: последний зал, дата последней копии
  tab: 'train',        // train | history | program
  gymId: null,         // выбранный зал
  dayId: null,         // выбранный день на экране «Тренировка»
  programDayId: null,  // выбранный день на экране «Программа»
  part: 'week',        // раздел истории: week | workouts | progress
  weekShift: 0,        // какая неделя на карте: 0 эта, -1 прошлая
  ordering: false,     // режим изменения порядка
  keypad: null,        // { field, text } пока открыта цифровая клавиатура
  sheet: null,         // открытое окно снизу
  worker: null,        // служба офлайн-работы; в ней же ждёт скачанная новая версия
  updateLater: false,  // «Позже» до следующего запуска
  shownNotice: '',     // какое сообщение сейчас на главном экране
  switchedAt: 0,       // когда в панели появилось другое упражнение
};

// ---------- Помощники ----------

const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const muscleNames = (list) => {
  const text = list.map((m) => L.MUSCLES[m]).join(', ').toLowerCase();
  return text && text[0].toUpperCase() + text.slice(1);
};
const byOrder = (a, b) => a.order - b.order;
const days = () => [...state.days].sort(byOrder);
const gyms = () => state.gyms.filter((g) => !g.archived).sort(byOrder);
const gymName = (id) => state.gyms.find((g) => g.id === id)?.name ?? '';
const exercise = (id) => state.exercises.find((e) => e.id === id);
const activeWorkout = () => state.workouts.find((w) => !w.finishedAt);
const previous = (ex, gymId) => L.previousResult(state.workouts, ex, gymId);
const range = (ex) => (ex.repMin === ex.repMax ? `${ex.repMin}` : `${ex.repMin}–${ex.repMax}`);

const shortDate = (ms) =>
  new Date(ms).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
// Год пишем только у прошлых лет, иначе декабрь разных лет не отличить.
const recordDate = (ms) => shortDate(ms) + (new Date(ms).getFullYear() === new Date().getFullYear() ? '' : ` ${new Date(ms).getFullYear()}`);
const shortDay = (ms) => {
  const weekday = new Date(ms).toLocaleDateString('ru-RU', { weekday: 'short' });
  return `${weekday}, ${recordDate(ms)}`;
};
const longDate = (ms) => {
  const text = new Date(ms).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  return text[0].toUpperCase() + text.slice(1);
};

/** Сохраняет запись. Если не вышло, честно говорит об этом на экране. */
async function persist(store, record) {
  try {
    await db.save(store, record);
    alertBox.hidden = true;
  } catch (error) {
    console.error(error);
    alertBox.textContent = 'Не удалось сохранить. Не закрывай приложение и попробуй изменить число ещё раз';
    alertBox.hidden = false;
  }
}

function setMeta(key, value) {
  state.meta[key] = value;
  return persist('meta', { key, value });
}

function upsert(store, record) {
  const list = state[store];
  const index = list.findIndex((r) => r.id === record.id);
  if (index < 0) list.push(record); else list[index] = record;
  return persist(store, record);
}

// ---------- Отрисовка ----------

/** after: анимация того, что только что изменилось. */
function render(after) {
  const before = M.snapshot(screen);
  const item = screen.querySelector('.panel')?.dataset.item;
  const hadKeys = !!screen.querySelector('.keys');
  const scroll = screen.querySelector('.scroll')?.scrollTop ?? 0;
  const focus = document.activeElement?.dataset?.key;
  const view = screen.dataset.view;
  const workout = activeWorkout();
  const next = workout ? 'workout' : state.tab === 'history' ? `history-${state.part}` : state.tab;
  screen.innerHTML = workout ? workoutScreen(workout) : { train: startScreen, history: historyScreen, program: programScreen }[state.tab]();
  screen.dataset.view = next;
  document.body.dataset.light = workout ? 'workout' : state.tab;
  if (view === next) {
    const area = screen.querySelector('.scroll');
    if (area) area.scrollTop = scroll;
    if (focus) screen.querySelector(`[data-key="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  }
  M.glide(screen, before);
  if (view !== next) {
    enter(next, view);
    if (view) M.animate(screen.querySelector('.tabs [aria-current] .icon'), [{ transform: 'scale(0.7)' }, { transform: 'none' }], M.LIVELY);
  }
  else {
    const panel = screen.querySelector('.panel');
    if (panel && panel.dataset.item !== item) M.reveal(panel.querySelectorAll('.panel-head > div, .tip, .stepper .value'), { x: 24, y: 0, stagger: 40 });
    if (!hadKeys) M.reveal(screen.querySelectorAll('.fields, .keys'), { y: 24, stagger: 40 });
    else if (!screen.querySelector('.keys')) M.reveal(screen.querySelectorAll('.stepper'), { y: -16, stagger: 40 });
  }
  after?.();
}

// ---------- Появление экранов ----------

const ORDER = ['train', 'history-week', 'history-workouts', 'history-progress', 'program'];
const all = (selector, root = screen) => root.querySelectorAll(selector);

function enter(next, view) {
  if (next === 'train') return enterHome(!view);
  if (next === 'workout') {
    M.reveal(all('.top > *'), { y: 16 });
    M.reveal(all('.rows > li'), { y: 20, delay: 60 });
    M.animate(screen.querySelector('.panel'), [{ transform: 'translateY(70%)', opacity: 0 }, { transform: 'none', opacity: 1 }], M.spring(0.5, 0.14), 40);
    return;
  }
  // Новый раздел приезжает с той стороны, где стоит его кнопка.
  const x = ORDER.indexOf(next) > ORDER.indexOf(view) ? 32 : -32;
  M.reveal(all('.top > *'), { x, y: 0 });
  M.reveal(all('.scroll .rows > li, .scroll > .note, .scroll .section, .scroll .inset, .week-nav, .body-map, .levels > li'), { x, y: 0, delay: 40 });
  if (next === 'history-week') fillMuscles();
}

function enterHome(first) {
  const late = first ? 1 : 0;  // при запуске всё чуть неспешнее, при возврате сразу к делу
  const disc = screen.querySelector('.disc');
  M.animate(screen.querySelector('.plate'), [{ opacity: 0, transform: `translate(${first ? 220 : 80}px, 0) scale(${first ? 0.85 : 0.95})` }, { opacity: 1, transform: 'none' }], M.HEAVY, late * 80);
  M.animate(disc, [{ transform: `rotate(${first ? 220 : 80}deg)` }, { transform: 'none' }], M.HEAVY, late * 80);
  M.reveal(all('.hello .date'), { delay: late * 260 });
  M.words(screen.querySelector('.hello h1'), { delay: 40 + late * 300 });
  M.reveal(all('.hello .today, .hello .quiet, .reminder'), { delay: 140 + late * 420, stagger: 70 });
  M.reveal(all('.dock .choice, .dock > button'), { y: 24, delay: 100 + late * 520, stagger: 60 });
  if (first) M.reveal(all('.tabs button'), { y: 12, delay: 700, stagger: 40 });
}

/** Мышцы загораются по очереди, обе половины тела вместе. */
function fillMuscles() {
  for (const half of all('.body-map g')) {
    [...half.querySelectorAll('.level-1, .level-2')].forEach((path, i) =>
      M.animate(path, [{ opacity: 0 }, { opacity: 1 }], M.spring(0.5), 160 + i * 28));
  }
}

const drawChart = () => {
  M.draw(sheet.querySelector('.chart .line'), 160, M.spring(0.8));
  [...all('.chart .dot', sheet)].forEach((dot, i, dots) => M.animate(dot, [{ opacity: 0 }, { opacity: 1 }], M.QUICK, 180 + (i / dots.length) * 420));
};

const tabs = () => `
  <nav class="tabs">
    <button data-do="tab" data-tab="train" ${state.tab === 'train' ? 'aria-current="page"' : ''}>${icon('dumbbell')}Тренировка</button>
    <button data-do="tab" data-tab="history" ${state.tab === 'history' ? 'aria-current="page"' : ''}>${icon('history')}История</button>
    <button data-do="tab" data-tab="program" ${state.tab === 'program' ? 'aria-current="page"' : ''}>${icon('list')}Программа</button>
  </nav>`;

const segmented = (label, items, selected, action) => `
  <div class="segmented" role="group" aria-label="${label}">
    ${items.map((i) => `<button data-do="${action}" data-id="${esc(i.id)}" data-key="${action}-${esc(i.id)}" aria-pressed="${i.id === selected}">${i.id === selected ? `<i class="pill" data-move="${action}"></i>` : ''}${esc(i.name)}</button>`).join('')}
  </div>`;

// Главный экран: приветствие, что сегодня, и только потом кнопки.
const chosenDay = () => state.days.find((d) => d.id === state.dayId) ?? L.nextDay(days(), state.workouts);
const exercisesOf = (day) => (day ? day.exerciseIds.map(exercise).filter(Boolean) : []);

function startScreen() {
  const day = chosenDay();
  const list = exercisesOf(day);
  const name = state.meta.name;
  const exercises = count(list.length, 'упражнение', 'упражнения', 'упражнений');
  state.shownNotice = notice();
  return `
    <div class="home">
      ${plate}
      <div class="hello">
        <p class="date">${longDate(Date.now())}</p>
        <h1>${(name ? `Привет, ${name}` : 'Привет').split(/\s+/).map((w) => `<span>${esc(w)}</span>`).join(' ')}</h1>
        <p class="today">${todayText(day, list)}</p>
        ${name ? '' : '<button class="quiet" data-do="edit-name" data-store="me">Как тебя зовут?</button>'}
      </div>
      ${state.shownNotice}
    </div>
    <div class="dock">
      ${day ? `<div class="${gyms().length > 1 ? 'pair' : ''}">
        ${choice('show-plan', day.name, exercises)}
        ${gyms().length > 1 ? choice('show-gyms', gymName(state.gymId), 'Зал') : ''}</div>` : ''}
      ${list.length ? `<button class="primary" data-do="start" data-id="${esc(day.id)}">Начать тренировку</button>`
        : '<button class="secondary" data-do="tab" data-tab="program">Открыть программу</button>'}
      ${state.days.length ? '' : '<button class="secondary" data-do="load-backup">Загрузить копию</button>'}
    </div>
    ${tabs()}`;
}

const choice = (action, title, text) => `
  <button class="choice" data-do="${action}" data-key="${action}"><span><b>${esc(title)}</b><small>${text}</small></span>${icon('right')}</button>`;

function todayText(day, list) {
  if (!day) return 'Сначала составь программу: дни и упражнения';
  const name = `<b>${esc(day.name)}</b>`;
  if (!list.length) return `В дне ${name} пока нет упражнений`;
  const last = state.workouts.filter((w) => w.finishedAt).sort((a, b) => b.startedAt - a.startedAt)[0];
  if (!last) return `Первая тренировка. Начнём с ${name}`;
  const ago = L.daysAgo(last.startedAt, Date.now());
  if (ago <= 0) return `Сегодня уже есть <b>${esc(last.dayName)}</b>. Дальше ${name}`;
  const when = ['', 'вчера', 'позавчера'][ago] ?? `${count(ago, 'день', 'дня', 'дней')} назад`;
  return `Сегодня ${name}. Прошлая тренировка была ${when}`;
}

// Одно сообщение перед тренировкой, самое важное. Во время тренировки не показывается.
const notice = () => installHint() || reminder() || updateNotice();

// На iPhone у Safari и у приложения с иконки раздельные данные,
// поэтому записывать тренировки во вкладке Safari нельзя.
const onHomeScreen = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
function installHint() {
  if (onHomeScreen || !('standalone' in navigator)) return '';
  return `<section class="reminder" aria-label="Установка"><p>Сначала добавь приложение на экран «Домой» через меню «Поделиться» и открывай с иконки. Записи из Safari туда не перейдут</p></section>`;
}

function updateNotice() {
  // При самой первой установке старой версии ещё нет, предлагать нечего.
  if (!state.worker?.waiting || !navigator.serviceWorker.controller || state.updateLater) return '';
  return `<section class="reminder" aria-label="Обновление"><p>Скачана новая версия. Записи останутся на месте</p>
    <div class="pair"><button class="secondary" data-do="update">Обновить</button><button class="secondary later" data-do="update-later">Позже</button></div></section>`;
}

// Напоминание о копии.
function reminder() {
  const { lastBackupAt, snoozedUntil } = state.meta;
  if (!B.shouldRemind({ workouts: state.workouts, lastBackupAt, snoozedUntil, now: Date.now() })) return '';
  const text = lastBackupAt ? `Последняя копия ${shortDate(lastBackupAt)}, новые тренировки только на телефоне` : 'Копии ещё не было, тренировки только на телефоне';
  return `<section class="reminder" aria-label="Напоминание о копии"><p>${text}</p>
    <div class="pair"><button class="secondary" data-do="save-backup">Сохранить копию</button><button class="secondary later" data-do="snooze">Позже</button></div></section>`;
}

const count = (n, one, few, many) => {
  const a = n % 100, b = n % 10;
  return `${n} ${a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many}`;
};
const summary = (data) => `${count(data.workouts.length, 'тренировка', 'тренировки', 'тренировок')}, ${count(data.exercises.length, 'упражнение', 'упражнения', 'упражнений')}`;

function backupAge() {
  const at = state.meta.lastBackupAt;
  if (!at) return 'Ещё не сохранялась';
  return `Последняя ${shortDate(at)}`;
}

// Экран во время тренировки
function workoutScreen(w) {
  const recorded = w.items.filter(L.isItemDone).length;
  return `
    <header class="top with-action">
      <div><p>${[gymName(w.gymId), `${recorded} из ${w.items.length}`].filter(Boolean).map(esc).join(' · ')}</p><h1>${esc(w.dayName)}</h1></div>
      <button class="quiet" data-do="ask-finish">Завершить</button>
    </header>
    <ul class="scroll rows">
      ${w.items.map((item, i) => workoutRow(w, item, i)).join('')}
      <li><button class="add" data-do="pick" data-purpose="add-today">${icon('plus')}Добавить на сегодня</button></li>
    </ul>
    <section class="panel" data-item="${w.current}-${w.currentSet}" aria-label="Запись подхода">${panel(w)}</section>`;
}

function workoutRow(w, item, index) {
  const ex = exercise(item.exerciseId) ?? item;
  const prev = previous(ex, w.gymId);
  const sets = item.sets.filter((s) => s.done);
  const better = sets.some((s, i) => L.isBetter(s, prev && !prev.otherGym ? prev.sets[i] : null, ex));
  const done = L.isItemDone(item);
  const before = prev && !prev.otherGym ? L.formatSets(prev.sets) : '';
  return `<li><button class="row ${done ? 'done' : ''}" data-do="open-item" data-index="${index}" data-key="item-${index}" ${w.current === index ? 'aria-current="true"' : ''}>
    ${w.current === index ? '<i class="here" data-move="here"></i>' : ''}<span class="mark">${done ? icon('check') : ''}</span>
    <span class="name">${esc(ex.name)}</span>
    <span class="result">${sets.length
      ? `<b ${better ? 'class="better"' : ''}>${L.formatSets(sets)}${better ? chalk + '<span class="hidden">, лучше прошлого раза</span>' : ''}</b>${before ? `<small>было ${before}</small>` : ''}`
      : before || (prev ? 'другой зал' : 'первый раз')}</span>
  </button></li>`;
}

function selection(w) {
  const item = w.items[w.current];
  if (!item) return null;
  const index = Math.min(w.currentSet ?? 0, item.sets.length - 1);
  return { item, index, set: item.sets[index], ex: exercise(item.exerciseId) ?? item };
}

function panel(w) {
  const sel = selection(w);
  if (!sel) {
    return `
      <div class="panel-head"><div><h2>${w.items.length ? 'Все упражнения записаны' : 'Упражнений нет'}</h2>
      <p>${w.items.length ? 'Чтобы исправить, нажми на строку' : 'Добавь упражнение на сегодня'}</p></div></div>
      <button class="primary" data-do="ask-finish">Завершить тренировку</button>`;
  }
  const { item, index, set, ex } = sel;
  const prev = previous(ex, w.gymId);
  const before = !prev
    ? 'Первый раз, введи вес и повторы'
    : `${prev.otherGym ? `${esc(gymName(prev.gymId) || 'Другой зал')}, другой зал` : 'Прошлый раз'} <b>${L.formatSets(prev.sets)}</b> ${shortDate(prev.date)}`;
  return `
    <div class="panel-head">
      <div><h2>${esc(ex.name)}</h2><p>${before}</p></div>
      <button class="square" data-do="item-menu" data-key="item-menu" aria-label="Действия с упражнением">${icon('more')}</button>
    </div>
    ${item.sets.length > 1 ? segmented('Подход', item.sets.map((s, i) => ({ id: String(i), name: `${i + 1}${s.done ? ` · ${L.formatSet(s)}` : ''}` })), String(index), 'open-set') : ''}
    ${hintLine(w, item, index, ex)}
    ${state.keypad ? keypad(set, ex) : steppers(w, set, ex)}
    ${set.done
      ? `<div class="pair"><button class="secondary" data-do="undo-set">Снять отметку</button><button class="secondary" data-do="next-item">Дальше</button></div>`
      : `<button class="primary" data-do="complete" data-key="complete" ${L.canComplete(set, ex) ? '' : 'disabled'}>Готово</button>`}`;
}

// Подсказка: одна строка, её можно скрыть на сегодня. Числа она сама не меняет.
function hintText(tip, ex) {
  const kg = (n) => `<b>${L.formatNumber(n)} кг</b>`;
  const reps = (n) => count(n, 'повтор', 'повтора', 'повторов');
  const keep = tip.weight ? `Оставь ${kg(tip.weight)}, цель ${reps(tip.reps)}` : `Цель ${reps(tip.reps)}`;
  return {
    raise: () => (!ex.assisted ? `Пора прибавить, попробуй ${kg(tip.weight)}`
      : tip.weight ? `Пора убавить помощь, попробуй ${kg(tip.weight)}` : 'Попробуй <b>без помощи</b>, поставь 0 кг'),
    settle: () => `${ex.assisted ? 'С меньшей помощью' : 'После прибавки'} это нормально. ${keep}`,
    repeat: () => keep,
    lighter: () => `Рост остановился. Попробуй ${kg(tip.weight)} на ${tip.from}–${tip.to} повторов до отказа`,
    record: () => `Оставь ${kg(tip.weight)}, до отказа. ${reps(tip.reps)} это новый максимум`,
    back: () => `Максимум вырос. Вернись к ${kg(tip.weight)}`,
    sets: () => `Рост остановился. Попробуй второй подход${tip.weight ? ` или ${kg(tip.weight)}` : ''}`,
    free: () => 'Помощь больше не нужна, пробуй без тренажёра',
  }[tip.kind]();
}

function hintLine(w, item, index, ex) {
  // Во втором подходе и после «Готово» совет о рабочем весе уже не нужен.
  if (item.hintOff || state.keypad || index > 0 || item.sets[index].done) return '';
  const tip = L.hint(state.workouts, ex, w.gymId);
  return tip ? `<div class="tip"><p>${hintText(tip, ex)}</p>
    <button class="square" data-do="hide-hint" aria-label="Скрыть подсказку на сегодня">${icon('close')}</button></div>` : '';
}

const weightText = (set, ex) => (set.weight == null ? (ex.bodyweight ? 'свой' : '—') : L.formatNumber(set.weight));

function steppers(w, set, ex) {
  const step = L.formatNumber(L.weightStep(ex, w.gymId));
  const line = (field, value, unit, minus, plus) => `
    <div class="stepper">
      <button data-do="step" data-field="${field}" data-dir="-1" data-key="${field}-minus" aria-label="${minus}">${icon('minus')}</button>
      <button class="value" data-do="keypad" data-field="${field}" data-key="${field}-value"><span data-show="${field}">${value}</span><small>${unit}</small></button>
      <button data-do="step" data-field="${field}" data-dir="1" data-key="${field}-plus" aria-label="${plus}">${icon('plus')}</button>
    </div>`;
  return line('weight', weightText(set, ex), 'кг', `Меньше на ${step} кг`, `Больше на ${step} кг`)
    + line('reps', set.reps ?? '—', 'повт.', 'Меньше на один повтор', 'Больше на один повтор');
}

function keypad(set, ex) {
  const { field } = state.keypad;
  const tab = (name, value, unit) => `
    <button data-do="keypad" data-field="${name}" data-key="tab-${name}" aria-pressed="${field === name}"><span data-show="${name}">${value}</span><small>${unit}</small></button>`;
  const key = (k) => `<button data-do="key" data-char="${k}" data-key="key-${k}" ${k === ',' && field === 'reps' ? 'disabled' : ''}>${k}</button>`;
  return `
    <div class="fields">${tab('weight', weightText(set, ex), 'кг')}${tab('reps', set.reps ?? '—', 'повт.')}
      <button class="square" data-do="keypad-close" aria-label="Убрать клавиатуру">${icon('close')}</button></div>
    <div class="keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0'].map(key).join('')}
      <button data-do="key" data-char="erase" data-key="key-erase" aria-label="Стереть">${icon('erase')}</button></div>`;
}

/** Обновляет только цифры, чтобы частые нажатия «+» не перерисовывали весь экран. */
function refreshNumbers() {
  const { set, ex } = selection(activeWorkout());
  for (const el of screen.querySelectorAll('[data-show]')) {
    const text = String(el.dataset.show === 'weight' ? weightText(set, ex) : (set.reps ?? '—'));
    if (text === el.textContent) continue;
    const up = (L.parseNumber(text) ?? 0) >= (L.parseNumber(el.textContent) ?? 0);
    el.textContent = text;
    if (!state.keypad) M.roll(el, up ? 1 : -1);
  }
  const button = screen.querySelector('[data-do="complete"]');
  if (button) button.disabled = !L.canComplete(set, ex);
}

// Экран «Программа»
function programScreen() {
  const day = state.days.find((d) => d.id === state.programDayId) ?? days()[0];
  const list = day ? day.exerciseIds.map(exercise).filter(Boolean) : [];
  return `
    <header class="top with-action"><h1>Программа</h1>
      ${list.length > 1 ? `<button class="quiet" data-do="toggle-order">${state.ordering ? 'Готово' : 'Порядок'}</button>` : ''}</header>
    <div class="scroll">
      ${state.days.length > 1 ? `<div class="inset">${segmented('День', days(), day.id, 'program-day')}</div>` : ''}
      ${day ? `
        <ul class="rows">
          ${list.map((ex, i) => state.ordering
            ? `<li class="row" data-move="order-${esc(ex.id)}"><span class="name">${esc(ex.name)}</span>
                <button class="square" data-do="move" data-index="${i}" data-dir="-1" data-key="up-${i}" aria-label="Выше: ${esc(ex.name)}" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button>
                <button class="square" data-do="move" data-index="${i}" data-dir="1" data-key="down-${i}" aria-label="Ниже: ${esc(ex.name)}" ${i === list.length - 1 ? 'disabled' : ''}>${icon('down')}</button></li>`
            : `<li><button class="row" data-do="edit-exercise" data-id="${esc(ex.id)}">
                <span class="name">${esc(ex.name)}<small>${muscleNames(ex.muscles)}</small></span>
                <span class="result">${range(ex)}</span>${icon('right')}</button></li>`).join('')}
          <li><button class="add" data-do="pick" data-purpose="add-to-day" data-id="${esc(day.id)}">${icon('plus')}Добавить упражнение</button></li>
        </ul>` : '<p class="note">Начни с тренировочного дня, например Upper</p>'}
      <h2 class="section">Дни</h2>
      <ul class="rows">
        ${days().map((d) => `<li><button class="row" data-do="edit-name" data-store="days" data-id="${esc(d.id)}"><span class="name">${esc(d.name)}</span>${icon('right')}</button></li>`).join('')}
        <li><button class="add" data-do="edit-name" data-store="days">${icon('plus')}Добавить день</button></li>
      </ul>
      <h2 class="section">Залы</h2>
      <ul class="rows">
        ${gyms().map((g) => `<li><button class="row" data-do="edit-name" data-store="gyms" data-id="${esc(g.id)}"><span class="name">${esc(g.name)}</span>${icon('right')}</button></li>`).join('')}
        <li><button class="add" data-do="edit-name" data-store="gyms">${icon('plus')}Добавить зал</button></li>
      </ul>
      <h2 class="section">О тебе</h2>
      <ul class="rows">
        <li><button class="row" data-do="edit-name" data-store="me"><span class="name">Имя<small>Для приветствия, хранится только на телефоне</small></span><span class="result">${esc(state.meta.name ?? '')}</span>${icon('right')}</button></li>
      </ul>
      <h2 class="section">Копия данных</h2>
      <ul class="rows">
        <li><button class="row" data-do="save-backup"><span class="name">Сохранить копию<small>${backupAge()}</small></span>${icon('save')}</button></li>
        <li><button class="row" data-do="load-backup"><span class="name">Загрузить копию<small>Заменит всё, что сейчас в приложении</small></span>${icon('load')}</button></li>
      </ul>
    </div>
    ${tabs()}`;
}

// Экран «История»: неделя, тренировки, прогресс
function historyScreen() {
  const finished = state.workouts.filter((w) => w.finishedAt).sort((a, b) => b.startedAt - a.startedAt);
  const [title, body] = { week: weekPart, workouts: workoutsPart, progress: progressPart }[state.part](finished);
  return `
    <header class="top"><h1>${title}</h1></header>
    <div class="scroll">${body}</div>
    <div class="dock">${segmented('Раздел', [{ id: 'week', name: 'Неделя' }, { id: 'workouts', name: 'Тренировки' }, { id: 'progress', name: 'Прогресс' }], state.part, 'history-part')}</div>
    ${tabs()}`;
}

function weekName(start) {
  const from = new Date(start);
  const to = new Date(L.weekStart(start, 1) - 1);
  const month = (d) => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  return from.getMonth() === to.getMonth() ? `${from.getDate()}–${month(to)}` : `${month(from)} – ${month(to)}`;
}

function weekPart(finished) {
  const start = L.weekStart(Date.now(), state.weekShift);
  const oldest = finished.length ? L.weekStart(finished[finished.length - 1].startedAt) : start;
  const load = L.weekMuscles(finished, state.exercises, start);
  const names = (fits) => Object.keys(L.MUSCLES).filter((m) => fits(load[m]));
  const line = (level, label, list) => (list.length
    ? `<li><i class="level-${level}"></i><b>${label}</b><span>${muscleNames(list)}</span></li>` : '');
  const title = state.weekShift === 0 ? 'Эта неделя' : state.weekShift === -1 ? 'Прошлая неделя' : 'Неделя';
  return [title, `
    <div class="week-nav">
      <button class="square" data-do="week" data-dir="-1" data-key="week-back" aria-label="Предыдущая неделя" ${start <= oldest ? 'disabled' : ''}>${icon('left')}</button>
      <p>${weekName(start)}</p>
      <button class="square" data-do="week" data-dir="1" data-key="week-next" aria-label="Следующая неделя" ${state.weekShift >= 0 ? 'disabled' : ''}>${icon('right')}</button>
    </div>
    ${bodyMap(load)}
    <ul class="levels">
      ${line(2, '2 раза и больше', names((n) => n >= 2))}
      ${line(1, '1 раз', names((n) => n === 1))}
      ${line(0, 'Не было', names((n) => n === 0))}
    </ul>`];
}

const workoutPlace = (w) => [shortDay(w.startedAt), gymName(w.gymId)].filter(Boolean).join(', ');

function workoutsPart(finished) {
  if (!finished.length) return ['Тренировки', '<p class="note">Здесь появятся завершённые тренировки</p>'];
  return ['Тренировки', `<ul class="rows">${finished.map((w) => `
    <li><button class="row" data-do="open-workout" data-id="${esc(w.id)}"><span class="name">${esc(w.dayName)}<small>${esc(workoutPlace(w))}</small></span>
      <span class="result">${count(w.items.length, 'упражнение', 'упражнения', 'упражнений')}</span>${icon('right')}</button></li>`).join('')}</ul>`];
}

function progressPart(finished) {
  // Сначала упражнения из программы в её порядке, потом остальные, у которых есть записи.
  const order = [...new Set([...days().flatMap((d) => d.exerciseIds), ...state.exercises.map((e) => e.id)])];
  const rows = order.map(exercise).filter(Boolean).map((ex) => ({ ex, last: L.previousResult(finished, ex, null) })).filter((r) => r.last);
  if (!rows.length) return ['Прогресс', '<p class="note">График появится после первых тренировок</p>'];
  return ['Прогресс', `<ul class="rows">${rows.map(({ ex, last }) => `
    <li><button class="row" data-do="open-progress" data-id="${esc(ex.id)}"><span class="name">${esc(ex.name)}</span>
      <span class="result">${L.formatSets(last.sets)}<small>${shortDate(last.date)}</small></span>${icon('right')}</button></li>`).join('')}</ul>`];
}

// ---------- Окна снизу ----------

function openSheet(data) {
  state.sheet = data;
  renderSheet();
  const fresh = !sheet.open;
  if (fresh) {
    sheet.showModal();
    sheet.focus({ preventScroll: true });  // иначе Safari обводит рамкой крестик
    M.sheetIn(sheet);
  }
  sheet.scrollTop = 0;
  M.reveal(all('.sheet-head > div, .stack > *, .rows > li', sheet), { y: 16, x: 0, delay: fresh ? 60 : 0, stagger: 24, limit: 12 });
  if (data.kind === 'progress') drawChart();
  all('.chalk', sheet).forEach((line, i) => M.draw(line, 320 + i * 60));
}

function closeSheet() {
  state.sheet = null;
  M.sheetOut(sheet);
  if (sheet.open) sheet.close();
}

const sheetHead = (title, text = '') => `
  <header class="sheet-head"><div><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}</div>
  <button class="square" data-do="close-sheet" aria-label="Закрыть">${icon('close')}</button></header>`;

function renderSheet() {
  const s = state.sheet;
  if (!s) return;
  const focus = sheet.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  const before = M.snapshot(sheet);
  sheet.className = s.kind;
  sheet.innerHTML = { menu: menuSheet, confirm: confirmSheet, finish: finishSheet, picker: pickerSheet, message: messageSheet, load: loadSheet, workout: workoutSheet, progress: progressSheet, plan: planSheet, gyms: gymsSheet, name: nameSheet, exercise: exerciseSheet }[s.kind](s);
  if (s.kind === 'progress') showPicked();
  if (before.size) M.glide(sheet, before);
  if (focus) sheet.querySelector(`[data-key="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
}

function planSheet() {
  const day = chosenDay();
  const list = exercisesOf(day);
  return `${sheetHead(esc(day.name), count(list.length, 'упражнение', 'упражнения', 'упражнений'))}
    ${state.days.length > 1 ? `<div class="inset">${segmented('День', days(), day.id, 'pick-day')}</div>` : ''}
    <ul class="rows preview">${list.map((ex) => {
      const prev = previous(ex, state.gymId);
      return `<li class="row"><span class="name">${esc(ex.name)}</span>
        <span class="result">${prev?.otherGym ? `<small>${esc(gymName(prev.gymId) || 'другой зал')}</small>` : ''}${prev ? L.formatSets(prev.sets) : 'первый раз'}</span></li>`;
    }).join('')}</ul>`;
}

const gymsSheet = () => `${sheetHead('Где тренируешься')}
  <ul class="rows">${gyms().map((g) => `
    <li><button class="row" data-do="pick-gym" data-id="${esc(g.id)}" aria-pressed="${g.id === state.gymId}"><span class="name">${esc(g.name)}</span>${g.id === state.gymId ? icon('check') : ''}</button></li>`).join('')}</ul>`;

function menuSheet() {
  const { item, ex } = selection(activeWorkout());
  return `${sheetHead(esc(ex.name), 'Изменения только на сегодня')}
    <div class="stack">
      <button class="secondary" data-do="add-set">Добавить подход</button>
      ${item.sets.length > 1 ? '<button class="secondary" data-do="remove-set">Убрать этот подход</button>' : ''}
      <button class="secondary" data-do="pick" data-purpose="replace">Заменить упражнение</button>
      <button class="secondary danger" data-do="remove-item">Убрать упражнение</button>
    </div>`;
}

function workoutSheet(s) {
  const w = state.workouts.find((x) => x.id === s.id);
  const earlier = state.workouts.filter((x) => x.startedAt < w.startedAt);
  return `${sheetHead(esc(w.dayName), esc(workoutPlace(w)))}
    <ul class="rows">${w.items.map((item) => {
      const ex = exercise(item.exerciseId);
      const prev = L.previousResult(earlier, ex ?? { id: item.exerciseId }, w.gymId);
      const better = item.sets.some((set, i) => L.isBetter(set, prev && !prev.otherGym ? prev.sets[i] : null, ex));
      const inside = `<span class="name">${esc(ex?.name ?? item.name)}</span>
        <span class="result"><b ${better ? 'class="better"' : ''}>${L.formatSets(item.sets)}${better ? chalk + '<span class="hidden">, лучше прошлого раза</span>' : ''}</b></span>`;
      return ex
        ? `<li><button class="row" data-do="open-progress" data-id="${esc(ex.id)}" data-gym="${esc(w.gymId ?? '')}">${inside}${icon('right')}</button></li>`
        : `<li class="row">${inside}</li>`;
    }).join('')}</ul>`;
}

const METRICS = {
  max: { title: 'Расчётный максимум на один раз', unit: 'кг' },
  added: { title: 'Дополнительный вес', unit: 'кг' },
  reps: { title: 'Повторы со своим весом', unit: 'повт.' },
  help: { title: 'Помощь тренажёра: чем меньше, тем лучше', unit: 'кг', down: true },
};
const chartWidth = () => Math.min(window.innerWidth, 520) - 32;

function progressSheet(s) {
  const ex = exercise(s.id);
  const places = ex.perGym ? L.gymsWithRecords(state.workouts, ex) : [];
  const { metric, points } = L.progress(state.workouts, ex, s.gymId);
  const { title, unit, down } = METRICS[metric];
  Object.assign(s, { points, down });
  s.picked = Math.min(s.picked ?? Infinity, points.length - 1);
  return `${sheetHead(esc(ex.name), title + (places.length === 1 && gymName(places[0]) ? `, ${esc(gymName(places[0]))}` : ''))}
    <div class="stack">
      ${places.length > 1 ? segmented('Зал', places.map((id) => ({ id: id ?? '', name: gymName(id) || 'Без зала' })), s.gymId ?? '', 'progress-gym') : ''}
      <p class="readout"><b><span data-read="value"></span> <small>${unit}</small></b><span data-read="set"></span></p>
      ${points.length > 1
        ? chart(points, s.picked, chartWidth(), { label: `График: ${title.toLowerCase()}. Все значения есть в списке ниже`, dateText: recordDate, down })
        : '<p class="note">Пока одна запись. Линия появится после следующей тренировки</p>'}
    </div>
    ${points.length > 1 ? `<ul class="rows records">${[...points].reverse().map((p) => `
      <li class="row"><span class="name">${recordDate(p.date)}</span><span class="result">${L.formatSets(p.sets)}</span></li>`).join('')}</ul>` : ''}`;
}

/** Числа выбранной точки над графиком: там их не закрывает палец. */
function showPicked() {
  const { points, picked } = state.sheet;
  const point = points[picked];
  sheet.querySelector('[data-read="value"]').textContent = L.formatNumber(point.value);
  sheet.querySelector('[data-read="set"]').textContent = `${L.formatSet(point.best)}, ${recordDate(point.date)}`;
}

const confirmSheet = (s) => `${sheetHead(esc(s.title), esc(s.text))}
  <div class="stack"><button class="secondary danger" data-do="confirm">${esc(s.label)}</button>
  <button class="secondary" data-do="close-sheet">Отмена</button></div>`;

const messageSheet = (s) => `${sheetHead(esc(s.title), esc(s.text))}
  <div class="stack"><button class="secondary" data-do="close-sheet">Понятно</button></div>`;

function loadSheet(s) {
  const has = state.workouts.length || state.exercises.length;
  return `${sheetHead('Загрузить копию', `Копия от ${shortDate(s.backup.exportedAt)}: ${summary(s.backup.data)}`)}
    <div class="stack">
      ${has ? `<p class="note">Сейчас в приложении: ${summary(state)}. Они удалятся, вернуть их можно будет только из копии</p>
        <button class="secondary" data-do="save-backup" ${s.saved ? 'disabled' : ''}>${s.saved ? 'Текущие сохранены' : 'Сначала сохранить текущие'}</button>` : ''}
      <button class="${has ? 'secondary danger' : 'primary'}" data-do="apply-backup">${has ? 'Заменить данные' : 'Загрузить'}</button>
    </div>`;
}

function finishSheet() {
  const w = activeWorkout();
  const open = w.items.filter((i) => !L.isItemDone(i)).map((i) => esc(exercise(i.exerciseId)?.name ?? i.name));
  if (!w.items.some(L.hasRecords)) {
    return `${sheetHead('Ничего не записано', 'Тренировка не попадёт в историю')}
      <div class="stack"><button class="secondary danger" data-do="discard">Закрыть без записи</button>
      <button class="secondary" data-do="close-sheet">Продолжить тренировку</button></div>`;
  }
  return `${sheetHead('Завершить тренировку', open.length ? `Без отметки «Готово», в историю не попадёт: ${open.join(', ')}` : 'Все упражнения записаны')}
    <div class="stack"><button class="primary" data-do="finish">Завершить</button>
    <button class="secondary danger" data-do="ask-discard">Удалить тренировку</button></div>`;
}

function pickerSheet(s) {
  const list = state.exercises.filter((e) => !s.exclude.includes(e.id)).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  return `${sheetHead(s.purpose === 'replace' ? 'Заменить на сегодня' : 'Добавить упражнение')}
    <ul class="rows">
      <li><button class="add" data-do="new-exercise">${icon('plus')}Новое упражнение</button></li>
      ${list.map((e) => `<li><button class="row" data-do="choose" data-id="${esc(e.id)}"><span class="name">${esc(e.name)}<small>${muscleNames(e.muscles)}</small></span></button></li>`).join('')}
    </ul>`;
}

function nameSheet(s) {
  if (s.store === 'me') {
    return `${sheetHead('Как тебя зовут', 'Имя хранится только на телефоне')}
      <form class="stack" data-form="name">
        <label class="field"><span>Имя</span><input name="name" value="${esc(s.value)}" autocomplete="given-name" autocapitalize="words" maxlength="40"></label>
        <button class="primary">Сохранить</button>
      </form>`;
  }
  const what = s.store === 'days' ? 'день' : 'зал';
  return `${sheetHead(s.id ? `Изменить ${what}` : `Новый ${what}`)}
    <form class="stack" data-form="name">
      <label class="field"><span>Название</span><input name="name" value="${esc(s.value)}" autocomplete="off" maxlength="40" required></label>
      <button class="primary">Сохранить</button>
      ${s.id ? `<button type="button" class="secondary danger" data-do="ask-remove-record">Убрать ${what}</button>` : ''}
    </form>`;
}

function muscleField(d) {
  const text = d.auto
    ? (d.muscles.length ? 'Определено по названию, можно изменить' : (d.name.trim() ? 'Название не узнал, выбери мышцу' : 'Определится по названию'))
    : 'Можно выбрать несколько';
  return `<p class="hint">${text}</p><div class="chips">${Object.entries(L.MUSCLES).map(([id, name]) =>
    `<button type="button" data-do="toggle-muscle" data-id="${id}" data-key="m-${id}" aria-pressed="${d.muscles.includes(id)}">${name}</button>`).join('')}</div>`;
}

const toggleField = (d, field, title, text) => `
  <label class="toggle"><span>${title}<small>${text}</small></span><input type="checkbox" role="switch" name="${field}" data-key="${field}" ${d[field] ? 'checked' : ''}></label>`;

function exerciseSheet(s) {
  const d = s.draft;
  const number = (name, label, value) => `
    <label class="field"><span>${label}</span><input name="${name}" data-key="${name}" value="${esc(value)}" inputmode="decimal" autocomplete="off" maxlength="6"></label>`;
  return `${sheetHead(s.id ? 'Упражнение' : 'Новое упражнение')}
    <form class="stack" data-form="exercise" novalidate>
      <label class="field"><span>Название</span><input name="name" data-key="name" value="${esc(d.name)}" autocomplete="off" maxlength="60"></label>
      <fieldset><legend>Мышцы</legend><div id="muscles">${muscleField(d)}</div></fieldset>
      <div class="pair">${number('repMin', 'Повторы от', d.repMin)}${number('repMax', 'до', d.repMax)}</div>
      <div id="switches">${toggleField(d, 'perGym', 'Тренажёр', 'Вес сравнивается только внутри одного зала')}
      ${toggleField(d, 'bodyweight', 'Можно со своим весом', 'Пишется только утяжеление')}
      ${toggleField(d, 'assisted', 'Гравитрон', 'Вес помогает: чем он меньше, тем лучше')}</div>
      ${number('step', 'Шаг веса, кг', d.step)}
      ${d.perGym ? gyms().map((g) => number(`step:${g.id}`, `Шаг в ${esc(g.name)}, если другой`, d.stepByGym[g.id] ?? '')).join('') : ''}
      <p class="error" id="form-error" role="alert"></p>
      <button class="primary">Сохранить</button>
      ${s.id && s.dayId ? '<button type="button" class="secondary danger" data-do="remove-from-day">Убрать из дня</button>' : ''}
    </form>`;
}

function openExerciseForm({ id = null, dayId = null, then = null }) {
  const ex = id ? exercise(id) : null;
  openSheet({
    kind: 'exercise', id, dayId, then,
    draft: ex
      ? { ...structuredClone(ex), stepByGym: mapValues(ex.stepByGym ?? {}, L.formatNumber), step: L.formatNumber(ex.step), auto: false }
      : { name: '', muscles: [], perGym: false, bodyweight: false, assisted: false, repMin: 6, repMax: 8, step: '2,5', stepByGym: {}, auto: true },
  });
}

const mapValues = (object, fn) => Object.fromEntries(Object.entries(object).map(([k, v]) => [k, fn(v)]));

// ---------- Действия ----------

/** Меняет текущую тренировку и сразу сохраняет её. */
function changeWorkout(change, { redraw = true, after } = {}) {
  const w = activeWorkout();
  if (!w) return;
  change(w);
  persist('workouts', w);
  if (redraw) render(after); else refreshNumbers();
}

function setField(set, ex, field, value) {
  set[field] = value;
  // Стёр число у готового подхода: отметка снимается, чтобы в историю не попала пустота.
  if (set.done && !L.canComplete(set, ex)) set.done = false;
}

function goToNext(w) {
  const item = w.items[w.current];
  const openSet = item ? item.sets.findIndex((s) => !s.done) : -1;
  if (openSet >= 0) { w.currentSet = openSet; return; }
  w.current = L.nextOpenItem(w.items, Math.max(0, w.current));
  w.currentSet = Math.max(0, w.items[w.current]?.sets.findIndex((s) => !s.done) ?? 0);
}

const showCurrentRow = () =>
  screen.querySelector('.row[aria-current]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

function putIntoWorkout(id, purpose) {
  changeWorkout((w) => {
    const item = L.newItem(exercise(id), state.workouts, w.gymId);
    if (purpose === 'replace') w.items[w.current] = item;
    else { w.items.push(item); w.current = w.items.length - 1; }
    w.currentSet = 0;
    state.keypad = null;
  });
  showCurrentRow();
}

function useExercise(id, s) {
  if (s.purpose === 'add-to-day') {
    const day = state.days.find((d) => d.id === s.dayId);
    day.exerciseIds.push(id);
    upsert('days', day);
    render();
  } else putIntoWorkout(id, s.purpose);
}

function selectGym(id) {
  state.gymId = id;
  setMeta('lastGymId', id);
}

const actions = {
  tab: (el) => { state.tab = el.dataset.tab; state.weekShift = 0; state.ordering = false; render(); },
  'history-part': (el) => { state.part = el.dataset.id; render(); },
  week: (el) => {
    const direction = Number(el.dataset.dir);
    state.weekShift = Math.min(0, state.weekShift + direction);
    render(() => {
      M.reveal(all('.top h1, .week-nav p, .body-map figure, .levels > li'), { x: direction * 32, y: 0, stagger: 24 });
      fillMuscles();
    });
  },
  'open-workout': (el) => openSheet({ kind: 'workout', id: el.dataset.id }),
  'open-progress': (el) => {
    const { id, gym } = el.dataset;
    openSheet({ kind: 'progress', id, gymId: gym === undefined ? L.gymsWithRecords(state.workouts, exercise(id))[0] : gym || null });
  },
  'progress-gym': (el) => { Object.assign(state.sheet, { gymId: el.dataset.id || null, picked: undefined }); renderSheet(); drawChart(); M.reveal(all('.readout, .records > li', sheet), { y: 8 }); },
  'show-plan': () => openSheet({ kind: 'plan' }),
  'show-gyms': () => openSheet({ kind: 'gyms' }),
  'pick-gym': (el) => { selectGym(el.dataset.id); closeSheet(); render(); },
  'pick-day': (el) => {
    state.dayId = el.dataset.id;
    render();
    renderSheet();
    M.reveal(all('.rows > li', sheet), { y: 12, stagger: 24 });
  },

  start: (el) => {
    if (activeWorkout()) return;
    const w = L.newWorkout({
      id: L.newId(), day: state.days.find((d) => d.id === el.dataset.id), gymId: state.gymId,
      exercises: state.exercises, workouts: state.workouts, now: Date.now(),
    });
    state.keypad = null;
    state.switchedAt = Date.now();
    upsert('workouts', w);
    render();
  },

  'open-item': (el) => {
    state.keypad = null;
    changeWorkout((w) => {
      w.current = Number(el.dataset.index);
      w.currentSet = Math.max(0, w.items[w.current].sets.findIndex((s) => !s.done));
    });
    showCurrentRow();
  },
  'open-set': (el) => { state.keypad = null; changeWorkout((w) => { w.currentSet = Number(el.dataset.id); }); },

  step: (el) => changeWorkout((w) => {
    const { set, ex } = selection(w);
    const direction = Number(el.dataset.dir);
    if (el.dataset.field === 'weight') setField(set, ex, 'weight', L.stepWeight(set.weight, direction, L.weightStep(ex, w.gymId), ex.bodyweight));
    else setField(set, ex, 'reps', L.stepReps(set.reps, direction, ex.repMin));
  }, { redraw: false }),

  keypad: (el) => { state.keypad = { field: el.dataset.field, text: '' }; render(); },
  'keypad-close': () => { state.keypad = null; render(); },
  key: (el) => {
    const pad = state.keypad;
    const char = el.dataset.char;
    if (char === 'erase') pad.text = pad.text.slice(0, -1);
    else {
      const next = char === ',' && !pad.text ? '0,' : pad.text + char;
      if (!(pad.field === 'weight' ? /^\d{1,4}(,\d{0,2})?$/ : /^\d{1,3}$/).test(next)) return;
      pad.text = next;
    }
    changeWorkout((w) => {
      const { set, ex } = selection(w);
      const value = L.parseNumber(pad.text);
      setField(set, ex, pad.field, pad.field === 'reps' ? value || null : value);
    }, { redraw: false });
    // Пока набираем дробь, показываем запятую: «48,»
    if (pad.text) screen.querySelector(`[data-show="${pad.field}"]`).textContent = pad.text;
  },

  complete: () => {
    // Случайное двойное нажатие не должно записать ещё и следующее упражнение.
    if (Date.now() - state.switchedAt < 600) return;
    state.switchedAt = Date.now();
    state.keypad = null;
    const row = activeWorkout().current;
    changeWorkout((w) => {
      const { set, ex } = selection(w);
      if (!L.canComplete(set, ex)) return;
      set.done = true;
      set.at = Date.now();
      goToNext(w);
    }, {
      after: () => {
        const done = screen.querySelector(`[data-key="item-${row}"]`);
        M.animate(done.querySelector('.mark svg'), [{ opacity: 0, transform: 'scale(0.3) rotate(-24deg)' }, { opacity: 1, transform: 'none' }], M.LIVELY);
        M.animate(done.querySelector('.result b'), [{ opacity: 0, transform: 'scale(0.8)' }, { opacity: 1, transform: 'none' }], M.LIVELY, 60);
        M.draw(done.querySelector('.chalk'), 260);
      },
    });
    showCurrentRow();
  },
  'undo-set': () => { state.keypad = null; changeWorkout((w) => { selection(w).set.done = false; }); },
  'next-item': () => { state.keypad = null; changeWorkout(goToNext); showCurrentRow(); },

  'hide-hint': () => changeWorkout((w) => { selection(w).item.hintOff = true; }),

  'item-menu': () => openSheet({ kind: 'menu' }),
  'add-set': () => {
    closeSheet();
    changeWorkout((w) => {
      const { item, set } = selection(w);
      item.sets.push({ weight: set.weight, reps: set.reps, done: false });
      w.currentSet = item.sets.length - 1;
    });
  },
  'remove-set': () => {
    closeSheet();
    changeWorkout((w) => {
      const { item, index } = selection(w);
      item.sets.splice(index, 1);
      w.currentSet = Math.max(0, index - 1);
    });
  },
  'remove-item': () => {
    const { item, ex } = selection(activeWorkout());
    const removeItem = () => {
      state.keypad = null;
      changeWorkout((w) => {
        w.items.splice(w.current, 1);
        w.current = L.nextOpenItem(w.items, w.current - 1 + w.items.length);
        w.currentSet = 0;
      });
    };
    if (!L.hasRecords(item)) { closeSheet(); removeItem(); return; }
    openSheet({ kind: 'confirm', title: ex.name, text: `Запись ${L.formatSets(item.sets.filter((s) => s.done))} за сегодня удалится`, label: 'Удалить запись', run: removeItem });
  },

  pick: (el) => {
    const { purpose, id: dayId } = el.dataset;
    const { item } = (purpose === 'replace' && selection(activeWorkout())) || {};
    const used = purpose === 'add-to-day'
      ? state.days.find((d) => d.id === dayId).exerciseIds
      : activeWorkout().items.map((i) => i.exerciseId);
    const open = () => openSheet({ kind: 'picker', purpose, dayId, exclude: [...used] });
    if (item && L.hasRecords(item)) {
      openSheet({ kind: 'confirm', title: 'Заменить упражнение', text: `Запись ${L.formatSets(item.sets.filter((s) => s.done))} за сегодня удалится`, label: 'Выбрать замену', run: open, keep: true });
    } else open();
  },
  choose: (el) => { const s = state.sheet; closeSheet(); useExercise(el.dataset.id, s); },
  'new-exercise': () => openExerciseForm({ then: state.sheet }),

  'ask-finish': () => openSheet({ kind: 'finish' }),
  finish: () => {
    closeSheet();
    const w = L.finishWorkout(activeWorkout(), Date.now());
    state.keypad = null;
    state.dayId = null;
    state.tab = 'train';
    upsert('workouts', w);
    render();
  },
  discard: () => {
    closeSheet();
    const w = activeWorkout();
    state.workouts = state.workouts.filter((x) => x !== w);
    state.keypad = null;
    db.remove('workouts', w.id).catch(console.error);
    render();
  },
  'ask-discard': () => openSheet({ kind: 'confirm', title: 'Удалить тренировку', text: 'Все записи за сегодня удалятся, вернуть их нельзя', label: 'Удалить', run: () => actions.discard() }),
  confirm: () => { const { run, keep } = state.sheet; if (!keep) closeSheet(); run(); },
  'close-sheet': () => closeSheet(),

  'save-backup': async () => {
    const now = Date.now();
    const file = new File([B.buildBackup(state, now)], B.backupFileName(now), { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        // На iPhone откроется меню «Поделиться», там есть «Сохранить в Файлы».
        await navigator.share({ files: [file] });
      } else {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file);
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      }
    } catch (error) {
      if (error.name === 'AbortError') return;  // передумал сохранять: копии нет
      console.error(error);
      openSheet({ kind: 'message', title: 'Копия не сохранилась', text: 'Попробуй ещё раз. Данные в приложении на месте' });
      return;
    }
    await setMeta('lastBackupAt', now);
    render();
    if (state.sheet?.kind === 'load') { state.sheet.saved = true; renderSheet(); }
  },
  update: () => {
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    state.worker.waiting?.postMessage('update');
  },
  'update-later': () => { state.updateLater = true; render(); },
  snooze: () => { setMeta('snoozedUntil', Date.now() + 3 * 24 * 60 * 60 * 1000); render(); },
  'load-backup': () => { fileInput.value = ''; fileInput.click(); },
  'apply-backup': async () => {
    const { data, exportedAt } = state.sheet.backup;
    closeSheet();
    data.meta.push({ key: 'lastBackupAt', value: exportedAt });
    // В старых копиях имени нет: оставляем то, что уже введено.
    if (state.meta.name && !data.meta.some((m) => m.key === 'name')) data.meta.push({ key: 'name', value: state.meta.name });
    try {
      await db.replaceAll(data);
      await loadState();
      state.tab = 'train';
      render();
      openSheet({ kind: 'message', title: 'Копия загружена', text: summary(state) });
    } catch (error) {
      console.error(error);
      openSheet({ kind: 'message', title: 'Не удалось загрузить', text: 'Прежние данные остались на месте' });
    }
  },

  'program-day': (el) => { state.programDayId = el.dataset.id; state.ordering = false; render(); },
  'toggle-order': () => { state.ordering = !state.ordering; render(); },
  move: (el) => {
    const day = state.days.find((d) => d.id === state.programDayId) ?? days()[0];
    const ids = day.exerciseIds;
    const from = Number(el.dataset.index);
    const to = from + Number(el.dataset.dir);
    [ids[from], ids[to]] = [ids[to], ids[from]];
    upsert('days', day);
    render();
  },
  'edit-exercise': (el) => openExerciseForm({ id: el.dataset.id, dayId: (state.days.find((d) => d.id === state.programDayId) ?? days()[0]).id }),
  'remove-from-day': () => {
    const { id, dayId } = state.sheet;
    const day = state.days.find((d) => d.id === dayId);
    day.exerciseIds = day.exerciseIds.filter((x) => x !== id);
    closeSheet();
    upsert('days', day);
    render();
  },
  'toggle-muscle': (el) => {
    const d = state.sheet.draft;
    const { id } = el.dataset;
    d.auto = false;
    d.muscles = d.muscles.includes(id) ? d.muscles.filter((m) => m !== id) : [...d.muscles, id];
    renderSheet();
    M.animate(sheet.querySelector(`[data-key="m-${id}"]`), [{ transform: 'scale(0.9)' }, { transform: 'none' }], M.LIVELY);
  },

  'edit-name': (el) => {
    const { store, id } = el.dataset;
    openSheet({ kind: 'name', store, id, value: store === 'me' ? state.meta.name ?? '' : id ? state[store].find((r) => r.id === id).name : '' });
  },
  'ask-remove-record': () => {
    const { store, id, value } = state.sheet;
    openSheet({
      kind: 'confirm', title: `Убрать ${value}`, label: 'Убрать',
      text: 'Прошлые тренировки останутся в истории',
      run: () => {
        if (store === 'gyms') {
          upsert('gyms', { ...state.gyms.find((g) => g.id === id), archived: true });
          if (state.gymId === id) state.gymId = gyms()[0]?.id ?? null;
        } else {
          state.days = state.days.filter((d) => d.id !== id);
          db.remove('days', id).catch(console.error);
        }
        render();
      },
    });
  },
};

const forms = {
  name: (form) => {
    const name = form.elements.name.value.trim();
    const { store, id } = state.sheet;
    if (store === 'me') {
      closeSheet();
      setMeta('name', name);
      render(() => { if (state.tab === 'train') M.words(screen.querySelector('.hello h1'), { delay: 120 }); });
      return;
    }
    if (!name) return;
    const list = state[store];
    const record = id
      ? { ...list.find((r) => r.id === id), name }
      : { id: L.newId(), name, order: list.length ? Math.max(...list.map((r) => r.order)) + 1 : 0, ...(store === 'days' ? { exerciseIds: [] } : {}) };
    closeSheet();
    upsert(store, record);
    if (!id && store === 'days') state.programDayId = record.id;
    if (!id && store === 'gyms' && !state.gymId) selectGym(record.id);
    render();
  },
  exercise: () => {
    const { draft: d, id, dayId, then } = state.sheet;
    const repMin = L.parseNumber(d.repMin), repMax = L.parseNumber(d.repMax), step = L.parseNumber(d.step);
    const whole = (n) => Number.isInteger(n) && n > 0;
    const problem = !d.name.trim() ? 'Напиши название'
      : !d.muscles.length ? 'Выбери хотя бы одну мышцу'
      : !whole(repMin) || !whole(repMax) || repMin > repMax ? 'Проверь повторы: сначала меньшее число, потом большее'
      : !step ? 'Проверь шаг веса, например 2,5' : '';
    if (problem) { sheet.querySelector('#form-error').textContent = problem; return; }
    const stepByGym = Object.fromEntries(Object.entries(d.stepByGym).map(([k, v]) => [k, L.parseNumber(v)]).filter(([, v]) => v));
    const { auto, touched, ...fields } = d;
    const record = { ...fields, id: id ?? L.newId(), name: d.name.trim(), repMin, repMax, step, stepByGym };
    closeSheet();
    upsert('exercises', record);
    if (then) useExercise(record.id, then); else render();
  },
};

// ---------- События ----------

document.addEventListener('click', (event) => {
  if (event.target === sheet) { closeSheet(); return; }  // нажатие мимо окна
  const el = event.target.closest('[data-do]');
  if (el && !el.disabled) actions[el.dataset.do](el);
});

document.addEventListener('submit', (event) => {
  event.preventDefault();
  forms[event.target.dataset.form]?.(event.target);
});

// Событие приходит с задержкой: к этому моменту могло открыться уже другое окно.
sheet.addEventListener('close', () => { if (!sheet.open) state.sheet = null; });

sheet.addEventListener('input', (event) => {
  if (state.sheet?.kind !== 'exercise') return;
  const d = state.sheet.draft;
  const { name, value, checked } = event.target;
  if (['perGym', 'bodyweight', 'assisted'].includes(name)) {
    Object.assign(d, { [name]: checked, touched: true });
    // Помощь и утяжеление одновременно не бывают, а гравитроны в залах разные.
    if (checked && name === 'assisted') Object.assign(d, { bodyweight: false, perGym: true });
    if (checked && name === 'bodyweight') d.assisted = false;
    renderSheet();
    return;
  }
  if (name.startsWith('step:')) { d.stepByGym[name.slice(5)] = value; return; }
  d[name] = value;
  if (name === 'name' && d.auto) {
    const found = L.recognize(value);
    d.muscles = found?.muscles ?? [];
    if (!d.touched) { d.perGym = !!found?.perGym; d.bodyweight = !!found?.bodyweight; d.assisted = !!found?.assisted; }
    renderSheet();
  }
});

// График: нажать на точку или вести по нему пальцем.
for (const type of ['pointerdown', 'pointermove']) {
  sheet.addEventListener(type, (event) => {
    const svg = event.target.closest?.('.chart');
    if (!svg || (type === 'pointermove' && event.pointerType === 'touch' && !event.isPrimary)) return;
    const { spots } = layout(state.sheet.points, svg.width.baseVal.value, state.sheet.down);
    const index = nearest(spots, event.clientX - svg.getBoundingClientRect().left);
    if (index === state.sheet.picked) return;
    state.sheet.picked = index;
    moveCursor(svg, spots[index]);
    showPicked();
  });
}

// Телефон повернули: график нужно нарисовать под новую ширину.
window.addEventListener('resize', () => { if (state.sheet?.kind === 'progress') renderSheet(); });

fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  if (!file) return;
  try {
    openSheet({ kind: 'load', backup: B.readBackup(await file.text()) });
  } catch (error) {
    if (!(error instanceof B.BackupError)) console.error(error);
    openSheet({ kind: 'message', title: 'Файл не подошёл', text: error instanceof B.BackupError ? error.message : 'Не удалось прочитать файл. Твои данные не изменились' });
  }
});

// ---------- Запуск ----------

async function loadState() {
  const { meta, ...data } = await db.loadAll();
  Object.assign(state, data, { meta: Object.fromEntries(meta.map((m) => [m.key, m.value])), dayId: null, programDayId: null, keypad: null });
  const last = [...state.workouts].sort((a, b) => b.startedAt - a.startedAt)[0]?.gymId;
  state.gymId = [state.meta.lastGymId, last, gyms()[0]?.id].find((id) => gyms().some((g) => g.id === id)) ?? null;
}

// Работа без интернета. Новая версия скачивается сама, но включается с разрешения.
async function startOffline() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    // Перерисовываем, только если появилось новое сообщение, и не посреди приветствия.
    const check = () => setTimeout(() => {
      if (!activeWorkout() && !state.sheet && state.tab === 'train' && notice() !== state.shownNotice) {
        render(() => M.reveal(all('.reminder'), { y: 20 }));
      }
    }, Math.max(0, 1800 - performance.now()));
    state.worker = registration;
    check();
    registration.addEventListener('updatefound', () => registration.installing?.addEventListener('statechange', check));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') registration.update().catch(() => {});  // нет сети, и ладно
    });
  } catch (error) {
    console.error(error);
  }
}

async function boot() {
  try {
    await loadState();
    // Просим браузер не удалять данные, когда на телефоне мало места.
    navigator.storage?.persist?.().catch(() => {});
    render();
    showCurrentRow();
  } catch (error) {
    console.error(error);
    alertBox.textContent = 'Не удалось открыть данные. Закрой приложение и открой снова';
    alertBox.hidden = false;
  }
}

boot();
startOffline();
