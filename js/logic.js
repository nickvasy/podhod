// Логика приложения: только расчёты, без экрана и без базы данных.
// Поэтому её легко проверять автотестами (см. tests/logic.test.js).

export const MUSCLES = {
  chest: 'Грудь',
  frontDelts: 'Передние дельты',
  sideDelts: 'Средние дельты',
  rearDelts: 'Задние дельты',
  traps: 'Трапеции',
  lats: 'Широчайшие',
  midBack: 'Середина спины',
  lowerBack: 'Поясница',
  biceps: 'Бицепс',
  triceps: 'Трицепс',
  forearms: 'Предплечья',
  neck: 'Шея',
  abs: 'Пресс',
  glutes: 'Ягодицы',
  quads: 'Квадрицепс',
  hamstrings: 'Бицепс бедра',
  adductors: 'Приводящие',
  abductors: 'Отводящие',
  calves: 'Икры',
};

// Словарь: по каким словам в названии узнаём мышцу.
// Порядок важен: сверху более точные варианты («бицепс бедра» раньше «бицепс»).
// machine: вес зависит от зала. bodyweight: можно делать без отягощения.
// assisted: гравитрон, вес на нём помогает, а не мешает.
const DICTIONARY = [
  [/(гравитрон|gravitron|assisted).*(брусь|отжимани|dip)|(брусь|отжимани|dip).*(гравитрон|gravitron|assisted)/, { muscles: ['chest'], machine: true, assisted: true }],
  [/гравитрон|gravitron|assisted (pull|chin)/, { muscles: ['lats'], machine: true, assisted: true }],
  [/ше[яию]|neck/, { muscles: ['neck'] }],
  [/приводящ|сведени\S* (ног|бед)|adduct/, { muscles: ['adductors'], machine: true }],
  [/отводящ|(отведени|разведени)\S* (ног|бед)|abduct/, { muscles: ['abductors'], machine: true }],
  [/икр|голен|на носки|calf|calves/, { muscles: ['calves'], machine: true }],
  [/бицепс\S* бедр|сгибани\S* ног|leg curl|нордическ/, { muscles: ['hamstrings'], machine: true }],
  [/разгибани\S* ног|leg extension/, { muscles: ['quads'], machine: true }],
  [/sldl|rdl|мертв\S* тяг|румынск|на прямых ногах/, { muscles: ['hamstrings', 'glutes'] }],
  [/гиперэкстенз|поясниц|разгибани\S* спин|back extension/, { muscles: ['lowerBack'], bodyweight: true }],
  [/ягодичн|ягодиц|hip thrust/, { muscles: ['glutes'] }],
  [/гакк|hack|жим\S* ног|leg press/, { muscles: ['quads'], machine: true }],
  [/присед|присяд|выпад|болгарск|squat|lunge/, { muscles: ['quads'] }],
  [/скручивани|пресс|планк|подъ[её]м\S* ног|crunch|\babs\b/, { muscles: ['abs'], machine: true }],
  [/задн\S* дельт|обратн\S* (бабочк|разведени|разводк)|face ?pull|тяг\S* к лицу|rear delt/, { muscles: ['rearDelts'], machine: true }],
  [/мах|средн\S* дельт|(отведени|разведени)\S* (рук )?в сторон|lateral/, { muscles: ['sideDelts'] }],
  [/шраг|трапец|shrug/, { muscles: ['traps'] }],
  [/молот|предплеч|hammer|запяст/, { muscles: ['forearms'] }],
  [/узк\S* хват\S* .*жим|жим\S* .*узк\S* хват|французск|трицепс|разгибани\S* рук|pushdown|triceps/, { muscles: ['triceps'], machine: true }],
  [/брусь|dips?\b/, { muscles: ['chest'], bodyweight: true }],
  [/отжимани/, { muscles: ['chest'], bodyweight: true }],
  [/подтягивани|pull.?ups?|chin.?ups?/, { muscles: ['lats'], bodyweight: true }],
  [/вертикальн\S* тяг|тяг\S* (верхн|сверху|вертикальн)|пуловер|широчайш|pull ?down/, { muscles: ['lats'], machine: true }],
  [/тяг\S* (т|t)[- ]?(гриф|bar)|t[- ]?bar|горизонтальн\S* тяг|тяг\S* (нижн|горизонтальн|к пояс)/, { muscles: ['midBack'], machine: true }],
  [/тяг\S* .*в наклон|\brow\b/, { muscles: ['midBack'] }],
  [/станов\S* тяг|deadlift/, { muscles: ['lowerBack', 'glutes'] }],
  [/бицепс|сгибани\S* рук|скотт|curl|biceps/, { muscles: ['biceps'], machine: true }],
  [/жим\S* (стоя|сидя|над голов|вверх|арнольд)|армейск|overhead press|передн\S* дельт/, { muscles: ['frontDelts'] }],
  [/бабочк|сведени\S*|кроссовер|pec ?deck|fly/, { muscles: ['chest'], machine: true }],
  [/жим\S* (лежа|на наклонн|на груд|гантел|штанг)|разводк|груд|bench/, { muscles: ['chest'] }],
];

/** По названию упражнения определяет мышцы. Если не узнали, возвращает null. */
export function recognize(name) {
  const text = String(name || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  for (const [pattern, info] of DICTIONARY) {
    if (pattern.test(text)) {
      return { muscles: [...info.muscles], perGym: !!info.machine, bodyweight: !!info.bodyweight, assisted: !!info.assisted };
    }
  }
  return null;
}

// ---------- Числа ----------

const round2 = (n) => Math.round(n * 100) / 100;

/** «48,75» или «48.75» → 48.75. Пустое или непонятное → null. */
export function parseNumber(text) {
  const clean = String(text ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(clean)) return null;
  return round2(Number(clean));
}

export const formatNumber = (n) => String(round2(n)).replace('.', ',');

export function formatSet(set) {
  if (set.weight == null) return `свой × ${set.reps}`;
  return `${formatNumber(set.weight)} × ${set.reps}`;
}

export const formatSets = (sets) => sets.map(formatSet).join(', ');

/** Нажатие «−» или «+» у веса. У упражнений со своим весом ниже нуля идёт «свой вес» (null). */
export function stepWeight(weight, direction, step, bodyweight) {
  if (weight == null) return direction > 0 ? step : null;
  const next = round2(weight + direction * step);
  if (next <= 0) return bodyweight ? null : 0;
  return next;
}

export function stepReps(reps, direction, repMin) {
  if (reps == null) return repMin;
  return Math.min(999, Math.max(1, reps + direction));
}

/** Шаг веса: у тренажёров может быть свой в каждом зале. */
export function weightStep(exercise, gymId) {
  const own = exercise.perGym && exercise.stepByGym ? exercise.stepByGym[gymId] : null;
  return own || exercise.step || 2.5;
}

// ---------- Сравнение с прошлым разом ----------

/** Расчётный максимум на один повтор, формула Эпли. */
export const oneRepMax = (weight, reps) => (reps === 1 ? weight : weight * (1 + reps / 30));

/** Насколько тяжело: на гравитроне чем больше вес, тем легче, поэтому он идёт с минусом. */
const load = (set, exercise) => (exercise?.assisted ? -1 : 1) * (set.weight ?? 0);

/** Подход лучше прошлого? */
export function isBetter(current, previous, exercise) {
  if (!current || !previous || !current.reps || !previous.reps) return false;
  const a = load(current, exercise);
  const b = load(previous, exercise);
  if (a >= b && current.reps >= previous.reps) return a > b || current.reps > previous.reps;
  // Больше вес, но меньше повторов (или наоборот). Для своего веса и гравитрона честно
  // сравнить нельзя: приложение не знает вес тела.
  if (exercise?.bodyweight || exercise?.assisted || !a || !b) return false;
  return oneRepMax(a, current.reps) > oneRepMax(b, previous.reps);
}

const doneSets = (item) => item.sets.filter((s) => s.done);

/**
 * Прошлый результат упражнения.
 * Тренажёр: сначала ищем в этом же зале. Если там ещё не было, берём другой зал
 * и ставим пометку otherGym. Свободный вес: просто последний раз.
 */
export function previousResult(workouts, exercise, gymId) {
  const found = workouts
    .filter((w) => w.finishedAt)
    .sort((a, b) => b.startedAt - a.startedAt)
    .map((w) => {
      const item = w.items.find((i) => i.exerciseId === exercise.id && doneSets(i).length);
      return item && { sets: doneSets(item), gymId: w.gymId, date: w.startedAt, otherGym: false };
    })
    .filter(Boolean);
  if (!found.length) return null;
  if (!exercise.perGym) return found[0];
  const here = found.find((r) => r.gymId === gymId);
  return here || { ...found[0], otherGym: true };
}

// ---------- Тренировка ----------

export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Какой день следующий по очереди. */
export function nextDay(days, workouts) {
  if (!days.length) return null;
  const last = workouts.filter((w) => w.finishedAt).sort((a, b) => b.startedAt - a.startedAt)[0];
  const index = last ? days.findIndex((d) => d.id === last.dayId) : -1;
  return days[(index + 1) % days.length];
}

/** Новый подход, заполненный прошлыми числами. */
export function draftSet(previous, index) {
  const source = previous && (previous.sets[index] || previous.sets[previous.sets.length - 1]);
  return { weight: source ? source.weight : null, reps: source ? source.reps : null, done: false };
}

export function newItem(exercise, workouts, gymId) {
  const previous = previousResult(workouts, exercise, gymId);
  return { exerciseId: exercise.id, name: exercise.name, sets: [draftSet(previous, 0)] };
}

export function newWorkout({ id, day, gymId, exercises, workouts, now }) {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  return {
    id,
    dayId: day.id,
    dayName: day.name,
    gymId,
    startedAt: now,
    finishedAt: null,
    current: 0,
    currentSet: 0,
    items: day.exerciseIds.filter((x) => byId.has(x)).map((x) => newItem(byId.get(x), workouts, gymId)),
  };
}

export const isItemDone = (item) => item.sets.length > 0 && item.sets.every((s) => s.done);
export const hasRecords = (item) => item.sets.some((s) => s.done);

/** Следующее невыполненное упражнение после текущего, по кругу. −1, если всё готово. */
export function nextOpenItem(items, from) {
  for (let i = 1; i <= items.length; i++) {
    const index = (from + i) % items.length;
    if (!isItemDone(items[index])) return index;
  }
  return -1;
}

export function canComplete(set, exercise) {
  if (!set.reps) return false;
  return set.weight != null || !!exercise.bodyweight;
}

/** Завершение: в историю попадают только отмеченные подходы. */
export function finishWorkout(workout, now) {
  const { current, currentSet, ...rest } = workout;
  return {
    ...rest,
    finishedAt: now,
    items: workout.items.filter(hasRecords).map(({ hintOff, ...item }) => ({ ...item, sets: doneSets(item) })),
  };
}

// ---------- История: неделя и прогресс ----------

/** Начало недели (понедельник, 00:00 по времени телефона). shift: на сколько недель сдвинуть. */
export function weekStart(ms, shift = 0) {
  const d = new Date(ms);
  // Через setDate, а не вычитанием часов: в недели перевода часов сутки бывают по 23 и 25 часов.
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + shift * 7);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Сколько тренировок за неделю нагрузило каждую мышцу. Два упражнения в один день считаются за раз. */
export function weekMuscles(workouts, exercises, start) {
  const end = weekStart(start, 1);
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const total = Object.fromEntries(Object.keys(MUSCLES).map((m) => [m, 0]));
  for (const w of workouts) {
    if (!w.finishedAt || w.startedAt < start || w.startedAt >= end) continue;
    const worked = new Set(w.items.filter(hasRecords)
      .flatMap((i) => (byId.get(i.exerciseId) ?? recognize(i.name))?.muscles ?? []));
    for (const m of worked) if (m in total) total[m] += 1;
  }
  return total;
}

/** Залы, где есть записи этого упражнения. Первым идёт зал самой свежей записи. */
export function gymsWithRecords(workouts, exercise) {
  const found = workouts
    .filter((w) => w.finishedAt && w.items.some((i) => i.exerciseId === exercise.id && hasRecords(i)))
    .sort((a, b) => b.startedAt - a.startedAt);
  return [...new Set(found.map((w) => w.gymId))];
}

/**
 * Точки графика: лучший подход каждой тренировки, от старых к новым.
 * Что считаем (metric):
 *   max   расчётный максимум на один раз;
 *   added дополнительный вес: вес тела неизвестен, поэтому максимум был бы неверным;
 *   help  помощь гравитрона: чем меньше, тем лучше;
 *   reps  повторы, если упражнение всегда делалось без отягощения.
 * Тренажёры считаются внутри одного зала (gymId).
 */
export function progress(workouts, exercise, gymId) {
  const days = workouts
    .filter((w) => w.finishedAt && (!exercise.perGym || w.gymId === gymId))
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((w) => ({ date: w.startedAt, sets: w.items.filter((i) => i.exerciseId === exercise.id).flatMap(doneSets) }))
    .filter((d) => d.sets.length);
  const weighted = days.some((d) => d.sets.some((s) => s.weight));
  const metric = !weighted ? 'reps' : exercise.assisted ? 'help' : exercise.bodyweight ? 'added' : 'max';
  const value = (s) => (metric === 'reps' ? s.reps : metric !== 'max' ? s.weight ?? 0 : oneRepMax(s.weight ?? 0, s.reps));
  const score = (s) => (metric === 'help' ? -value(s) : value(s));
  const points = days.map(({ date, sets }) => {
    const best = sets.reduce((a, b) => (score(b) > score(a) || (score(b) === score(a) && b.reps > a.reps) ? b : a));
    return { date, sets, best, value: Math.round(value(best) * 10) / 10 };
  });
  return { metric, points };
}

/** Круглые отметки для шкалы, которые целиком охватывают значения. */
export function scaleTicks(min, max) {
  const span = max - min || Math.max(1, Math.abs(max) * 0.1);
  const rough = span / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].find((k) => k * power >= rough) * power);
  const from = Math.max(0, Math.floor(min / step) * step);
  const ticks = [];
  for (let t = from; ticks.length < 2 || ticks[ticks.length - 1] < max; t += step) ticks.push(round2(t));
  return ticks;
}

// ---------- Подсказки ----------

export const STALL = 4;  // столько тренировок подряд без роста считаем застоем

/**
 * Проходит историю упражнения и определяет, на каком оно этапе:
 *   normal  обычная работа;
 *   light   застой: вес пониже, повторов побольше;
 *   sets    и это не помогло: нужен второй подход.
 * Рост: расчётный максимум выше всех прежних. Для своего веса и гравитрона его посчитать нельзя,
 * поэтому там рост, это результат, которого раньше не было ни по весу, ни по повторам.
 */
function trainingPhase(points, exercise) {
  const byMax = !exercise.bodyweight && !exercise.assisted && points.some((p) => p.best.weight);
  const max = (set) => oneRepMax(set.weight ?? 0, set.reps);
  const covers = (a, b) => (a.weight ?? 0) >= (b.weight ?? 0) && a.reps >= b.reps;
  let phase = 'normal', stall = 0, best = null, stuckAt = null, returnTo = null, heavier = false;
  points.forEach(({ best: set }, i) => {
    const grew = i === 0 || (byMax ? max(set) > max(best) : !points.slice(0, i).some((p) => covers(p.best, set)));
    if (returnTo != null && set.weight >= returnTo) returnTo = null;
    if (grew) {
      if (phase === 'light' && set.weight < stuckAt) returnTo = stuckAt;
      best = set; phase = 'normal'; stall = 0; heavier = false;
      return;
    }
    stall += 1;
    if ((set.weight ?? 0) > (best.weight ?? 0)) heavier = true;
    if (stall < STALL) return;
    if (phase === 'normal') {
      // Верх диапазона взят, а больший вес ещё не пробовали: это не застой, пора прибавлять.
      if (set.reps >= exercise.repMax && !heavier) return;
      phase = 'light'; stuckAt = set.weight; returnTo = null; stall = 0;
    } else phase = 'sets';
  });
  return { phase, byMax, stuckAt, returnTo, bestMax: byMax ? max(best) : null };
}

/**
 * Подсказка к упражнению по прошлым тренировкам или null, если сказать нечего.
 * Только советует: числа в тренировке человек меняет сам.
 *   raise   верх диапазона взят, пора на вес weight
 *   settle  меньше диапазона сразу после прибавки: это нормально, цель reps
 *   repeat  тот же вес, цель reps
 *   lighter застой: вес weight на from–to повторов
 *   record  лёгкий вес уже идёт: с reps повторов начинается новый максимум
 *   back    максимум вырос, можно вернуться к weight
 *   sets    второй подход (для своего веса ещё и небольшое отягощение weight)
 *   free    гравитрон уже без помощи: пора делать упражнение без тренажёра
 */
export function hint(workouts, exercise, gymId) {
  const { points } = progress(workouts, exercise, gymId);
  if (!points.length) return null;
  if (!exercise.assisted) return advise(points, exercise, gymId);
  // Гравитрон: считаем помощь отрицательным весом. Тогда «прибавить» само значит «убавить помощь».
  const last = points[points.length - 1].best;
  if (!last.weight && last.reps >= exercise.repMax) return { kind: 'free' };
  const tip = advise(points.map((p) => ({ ...p, best: { ...p.best, weight: load(p.best, exercise) } })), exercise, gymId);
  return tip.weight == null ? tip : { ...tip, weight: Math.max(0, -tip.weight) };
}

function advise(points, exercise, gymId) {
  const { best: last, sets } = points[points.length - 1];
  const before = points[points.length - 2]?.best;
  const step = weightStep(exercise, gymId);
  const { phase, byMax, stuckAt, returnTo, bestMax } = trainingPhase(points, exercise);

  if (returnTo != null) return { kind: 'back', weight: returnTo };

  if (phase === 'light' && byMax) {
    if (last.weight < stuckAt) {
      return { kind: 'record', weight: last.weight, reps: Math.floor(30 * (bestMax / last.weight - 1) + 1e-9) + 1 };
    }
    const from = exercise.repMax + 2, to = exercise.repMax + 4;
    const target = bestMax / (1 + (from + to) / 2 / 30);
    const weight = round2(last.weight - Math.max(1, Math.round((last.weight - target) / step)) * step);
    // На малых весах один шаг уже слишком большой: 7 кг минус 2,5 это минус треть.
    if (weight >= last.weight * 0.8) return { kind: 'lighter', weight, from, to };
  }
  if (phase !== 'normal') {
    const add = exercise.bodyweight && !last.weight ? step : null;
    if (sets.length < 2) return { kind: 'sets', weight: add };
    if (add) return { kind: 'raise', weight: add, reps: last.reps };
  }

  if (last.reps >= exercise.repMax) return { kind: 'raise', weight: round2((last.weight ?? 0) + step), reps: last.reps };
  const raised = before && (last.weight ?? 0) > (before.weight ?? 0);
  return { kind: raised && last.reps < exercise.repMin ? 'settle' : 'repeat', weight: last.weight, reps: last.reps + 1 };
}

/** Сколько календарных дней назад: вчера вечером это 1, даже если прошло два часа. */
export function daysAgo(ms, now) {
  const midnight = (t) => new Date(t).setHours(0, 0, 0, 0);
  return Math.round((midnight(now) - midnight(ms)) / 864e5);
}
