// Запуск на Mac: jsc -m tests/logic.test.js (jsc — движок Safari)
import * as L from '../js/logic.js';

let failed = 0, passed = 0;
function eq(label, actual, expected) {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a === b) { passed++; return; }
  failed++;
  print(`ОШИБКА ${label}\n  получили ${a}\n  ждали    ${b}`);
}
const muscles = (n) => L.recognize(n)?.muscles ?? null;

// Распознавание мышц
const names = {
  'Бабочка': ['chest'], 'Жим лёжа': ['chest'], 'Подтягивания с доп. весом': ['lats'],
  'Тяга Т грифа': ['midBack'], 'Тяга Т-грифа': ['midBack'], 'Махи': ['sideDelts'],
  'Бицепс': ['biceps'], 'Трицепс': ['triceps'], 'Молотки': ['forearms'], 'Брусья': ['chest'],
  'Шея': ['neck'], 'Шея боком': ['neck'], 'Присяд в гакке': ['quads'], 'Присед в гакке': ['quads'],
  'SLDL': ['hamstrings', 'glutes'], 'Приводящие': ['adductors'], 'Отводящие': ['abductors'], 'Разведение ног': ['abductors'],
  'Гравитрон': ['lats'], 'Подтягивания в гравитроне': ['lats'], 'Брусья в гравитроне': ['chest'], 'Гравитрон, брусья': ['chest'],
  'Икроножные': ['calves'], 'Пресс': ['abs'], 'Сгибание ног': ['hamstrings'], 'Бицепс бедра': ['hamstrings'],
  'Разгибание ног': ['quads'], 'Жим ногами': ['quads'], 'Обратная бабочка': ['rearDelts'],
  'Тяга верхнего блока': ['lats'], 'Горизонтальная тяга': ['midBack'], 'Жим стоя': ['frontDelts'],
  'Leg press': ['quads'], 'Bench press': ['chest'], 'Тяга': null, '': null,
};
for (const [n, m] of Object.entries(names)) eq(`мышцы «${n}»`, muscles(n), m);
eq('гакк зависит от зала', L.recognize('Присед в гакке').perGym, true);
eq('жим лёжа общий', L.recognize('Жим лёжа').perGym, false);
eq('SLDL общий', L.recognize('SLDL').perGym, false);
eq('брусья со своим весом', L.recognize('Брусья').bodyweight, true);

// Числа
eq('запятая', L.parseNumber('48,75'), 48.75);
eq('точка', L.parseNumber('48.75'), 48.75);
eq('мусор', L.parseNumber('12кг'), null);
eq('пусто', L.parseNumber(''), null);
eq('формат', L.formatNumber(48.75), '48,75');
eq('шаг вверх', L.stepWeight(48.75, 1, 2.5), 51.25);
eq('без ошибок округления', L.stepWeight(0.3, -1, 0.1), 0.2);
eq('не ниже нуля', L.stepWeight(1, -1, 2.5, false), 0);
eq('до своего веса', L.stepWeight(2.5, -1, 2.5, true), null);
eq('от своего веса', L.stepWeight(null, 1, 2.5, true), 2.5);
eq('повторы с пустого', L.stepReps(null, 1, 6), 6);
eq('повторы не ниже 1', L.stepReps(1, -1, 6), 1);
eq('свой вес текстом', L.formatSet({ weight: null, reps: 9 }), 'свой × 9');

// Лучше прошлого
const s = (weight, reps) => ({ weight, reps });
eq('больше повторов', L.isBetter(s(30, 8), s(30, 7)), true);
eq('так же', L.isBetter(s(30, 8), s(30, 8)), false);
eq('больше вес, меньше повторов, сильнее', L.isBetter(s(32.5, 6), s(30, 8)), true);
eq('больше вес, сильно меньше повторов', L.isBetter(s(32.5, 3), s(30, 8)), false);
eq('свой вес: неоднозначно, не хвалим', L.isBetter(s(20, 6), s(15, 9), { bodyweight: true }), false);

// Два зала
const done = (weight, reps) => ({ weight, reps, done: true });
const w = (id, dayId, gymId, startedAt, exerciseId, set) =>
  ({ id, dayId, gymId, startedAt, finishedAt: startedAt + 1, items: [{ exerciseId, sets: [set] }] });
const machine = { id: 'm', name: 'Гакк', perGym: true, step: 5, stepByGym: { B: 10 } };
const free = { id: 'f', name: 'Жим лёжа', perGym: false, step: 2.5 };
const history = [
  w('1', 'U', 'A', 100, 'm', done(80, 5)), w('2', 'U', 'B', 200, 'm', done(100, 7)),
  w('3', 'L', 'A', 150, 'f', done(60, 8)), w('4', 'L', 'B', 250, 'f', done(65, 6)),
];
eq('тренажёр: свой зал', L.previousResult(history, machine, 'A').sets[0].weight, 80);
eq('тренажёр: новый зал', L.previousResult(history, machine, 'C').otherGym, true);
eq('тренажёр: новый зал, свежий результат', L.previousResult(history, machine, 'C').sets[0].weight, 100);
eq('свободный вес: последний где угодно', L.previousResult(history, free, 'A').sets[0].weight, 65);
eq('не делал', L.previousResult(history, { id: 'x' }, 'A'), null);
eq('шаг в своём зале', L.weightStep(machine, 'B'), 10);
eq('шаг по умолчанию', L.weightStep(machine, 'A'), 5);
eq('незавершённая не считается прошлой',
  L.previousResult([{ ...history[0], finishedAt: null }], machine, 'A'), null);

// Порядок дней
const days = [{ id: 'U', name: 'Upper', exerciseIds: ['m', 'нет', 'f'] }, { id: 'L', name: 'Lower', exerciseIds: [] }];
eq('после Lower идёт Upper', L.nextDay(days, history).id, 'U');
eq('первый раз', L.nextDay(days, []).id, 'U');
eq('нет дней', L.nextDay([], []), null);

// Ход тренировки
const nw = L.newWorkout({ id: 'n', day: days[0], gymId: 'A', exercises: [machine, free], workouts: history, now: 300 });
eq('удалённые упражнения пропущены', nw.items.length, 2);
eq('числа подставлены', nw.items[0].sets, [{ weight: 80, reps: 5, done: false }]);
nw.items[0].sets[0].done = true;
eq('следующее упражнение', L.nextOpenItem(nw.items, 0), 1);
const fin = L.finishWorkout(nw, 400);
eq('в историю только отмеченное', fin.items.map((i) => i.exerciseId), ['m']);
eq('время завершения', fin.finishedAt, 400);
nw.items[1].sets[0].done = true;
eq('всё готово', L.nextOpenItem(nw.items, 1), -1);
eq('без веса нельзя', L.canComplete({ weight: null, reps: 8 }, free), false);
eq('свой вес можно', L.canComplete({ weight: null, reps: 8 }, { bodyweight: true }), true);

// Неделя: понедельник–воскресенье по местному времени
const at = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();
eq('понедельник для воскресенья', L.weekStart(at(2026, 12, 27, 23, 59)), at(2026, 12, 21, 0));
eq('понедельник для понедельника', L.weekStart(at(2026, 12, 21, 0)), at(2026, 12, 21, 0));
eq('прошлая неделя', L.weekStart(at(2026, 12, 25), -1), at(2026, 12, 14, 0));
eq('через Новый год', L.weekStart(at(2026, 12, 30), 1), at(2027, 1, 4, 0));
eq('перевод часов весной', L.weekStart(at(2026, 3, 23), 1), at(2026, 3, 30, 0));
eq('перевод часов осенью', L.weekStart(at(2026, 10, 19), 1), at(2026, 10, 26, 0));

const plan = [
  { id: 'bench', muscles: ['chest'] }, { id: 'dips', muscles: ['chest'], bodyweight: true },
  { id: 'sldl', muscles: ['hamstrings', 'glutes'] }, { id: 'hack', muscles: ['quads'], perGym: true },
];
const day = (startedAt, gymId, ...items) => ({
  id: String(startedAt), dayId: 'U', gymId, startedAt, finishedAt: startedAt + 1,
  items: items.map(([exerciseId, ...sets]) => ({ exerciseId, name: exerciseId, sets })),
});
const monday = at(2026, 12, 21, 0);
const week = [
  day(at(2026, 12, 21, 0), 'A', ['bench', done(80, 7)], ['dips', done(20, 9)]),
  day(at(2026, 12, 27, 23, 30), 'B', ['bench', done(80, 8)], ['sldl', done(150, 9)]),
  day(at(2026, 12, 20, 23, 59), 'A', ['hack', done(180, 9)]),
  day(at(2026, 12, 28, 0), 'A', ['hack', done(180, 9)]),
];
const load = L.weekMuscles(week, plan, monday);
eq('два упражнения в один день считаются за раз', load.chest, 2);
eq('упражнение на две мышцы', [load.hamstrings, load.glutes], [1, 1]);
eq('соседние недели не попали', load.quads, 0);
eq('все мышцы на месте', Object.keys(load).length, Object.keys(L.MUSCLES).length);
eq('незавершённая не считается', L.weekMuscles([{ ...week[0], finishedAt: null }], plan, monday).chest, 0);
eq('неотмеченный подход не считается',
  L.weekMuscles([day(monday, 'A', ['bench', { weight: 80, reps: 7, done: false }])], plan, monday).chest, 0);
eq('упражнения нет в списке: узнаём по названию',
  L.weekMuscles([{ ...week[0], items: [{ exerciseId: '?', name: 'Икры', sets: [done(80, 12)] }] }], plan, monday).calves, 1);

eq('вчера вечером', L.daysAgo(at(2026, 12, 24, 23), at(2026, 12, 25, 1)), 1);
eq('сегодня утром', L.daysAgo(at(2026, 12, 25, 1), at(2026, 12, 25, 23)), 0);
eq('через перевод часов', L.daysAgo(at(2026, 3, 27), at(2026, 3, 30)), 3);

// График
const bench = L.progress([week[1], week[0]], plan[0], null);
eq('порядок от старых к новым', bench.points.map((p) => p.best.reps), [7, 8]);
eq('расчётный максимум', [bench.metric, ...bench.points.map((p) => p.value)], ['max', 98.7, 101.3]);
eq('лучший подход из двух', L.progress([day(1, 'A', ['bench', done(80, 5), done(75, 10)])], plan[0]).points[0].best.weight, 75);
eq('дополнительный вес', L.progress([week[0]], plan[1]).metric, 'added');
eq('при равном весе лучше больше повторов',
  L.progress([day(1, 'A', ['dips', done(20, 6), done(20, 9)])], plan[1]).points[0].best.reps, 9);
const own = L.progress([day(1, 'A', ['dips', done(null, 12)])], plan[1]);
eq('без отягощения считаем повторы', [own.metric, own.points[0].value], ['reps', 12]);
eq('тренажёр: только выбранный зал', L.progress([...week, day(at(2026, 12, 29), 'B', ['hack', done(100, 8)])], plan[3], 'B').points.length, 1);
eq('залы: свежий первым', L.gymsWithRecords([...week, day(at(2026, 12, 29), 'B', ['hack', done(100, 8)])], plan[3]), ['B', 'A']);
eq('нет записей', L.progress([], plan[0]).points, []);

eq('шкала', L.scaleTicks(98.7, 112), [95, 100, 105, 110, 115]);
eq('шкала: одно значение', L.scaleTicks(20, 20).length >= 2, true);
eq('шкала: ноль', L.scaleTicks(0, 0)[0], 0);
eq('шкала не дробит повторы', L.scaleTicks(9, 10), [9, 10]);
eq('шкала без дробей', L.scaleTicks(234, 240.5), [230, 235, 240, 245]);
for (const [a, b] of [[0, 5], [15, 17.5], [26.7, 27.3], [117, 144], [234, 260], [3, 900], [234, 240.5], [66, 91]]) {
  const t = L.scaleTicks(a, b);
  eq(`шкала охватывает ${a}…${b}`, t[0] <= a && t[t.length - 1] >= b && t.length <= 5 && t.every(Number.isInteger), true);
}

// Подсказки. Каждая пара [вес, повторы] это одна тренировка, от старых к новым.
const curl = { id: 'c', name: 'Бицепс', muscles: ['biceps'], perGym: true, repMin: 6, repMax: 8, step: 2.5 };
const pull = { ...curl, id: 'p', perGym: false, bodyweight: true };
const story = (ex, results, gym = 'A') => results.map(([weight, reps, second], i) =>
  day(i + 1, gym, [ex.id, done(weight, reps), ...(second ? [done(weight, second)] : [])]));
const tip = (ex, ...results) => L.hint(story(ex, results), ex, 'A');
const kind = (ex, ...results) => tip(ex, ...results)?.kind ?? null;

eq('подсказка: первый раз', tip(curl), null);
eq('подсказка: верх диапазона', tip(curl, [30, 8]), { kind: 'raise', weight: 32.5, reps: 8 });
eq('подсказка: выше диапазона', tip(curl, [30, 11]), { kind: 'raise', weight: 32.5, reps: 11 });
eq('подсказка: внутри диапазона', tip(curl, [30, 6]), { kind: 'repeat', weight: 30, reps: 7 });
eq('подсказка: 5 после прибавки', tip(curl, [30, 8], [32.5, 5]), { kind: 'settle', weight: 32.5, reps: 6 });
eq('подсказка: 5 без прибавки', tip(curl, [30, 6], [30, 5]), { kind: 'repeat', weight: 30, reps: 6 });
eq('подсказка: 3 раза без роста ещё не застой', kind(curl, [30, 7], [30, 7], [30, 7], [30, 6]), 'repeat');
const stuck = [[30, 7], [30, 7], [30, 6], [30, 7], [30, 7]];
eq('застой: вес меньше, повторов больше', tip(curl, ...stuck), { kind: 'lighter', weight: 27.5, from: 10, to: 12 });
eq('застой: с 8 повторов тоже 27,5', tip(curl, [30, 8], [32.5, 5], [32.5, 5], [30, 7], [30, 7]).weight, 27.5);
eq('застой: лёгкий вес, верх диапазона не повод прибавлять', tip(curl, ...stuck, [27.5, 10]), { kind: 'record', weight: 27.5, reps: 11 });
eq('рекорд в подсказке действительно рекорд', [L.oneRepMax(27.5, 11) > 37, L.oneRepMax(27.5, 10) > 37], [true, false]);
eq('ровно прежний максимум ещё не рекорд', tip(curl, [40, 6], [40, 6], [40, 6], [40, 6], [40, 6], [36, 8]).reps, 11);
eq('максимум вырос: возвращаемся', tip(curl, ...stuck, [27.5, 10], [27.5, 12]), { kind: 'back', weight: 30 });
eq('пока не вернулся, напоминаем', kind(curl, ...stuck, [27.5, 12], [27.5, 11]), 'back');
eq('вернулся: обычная работа', tip(curl, ...stuck, [27.5, 12], [30, 7]), { kind: 'repeat', weight: 30, reps: 8 });
eq('совет не послушал, но вырос', tip(curl, ...stuck, [30, 8]), { kind: 'raise', weight: 32.5, reps: 8 });
const light4 = [[27.5, 10], [27.5, 10], [27.5, 9], [27.5, 10]];
eq('ещё 3 без роста: пока лёгкий вес', kind(curl, ...stuck, ...light4.slice(0, 3)), 'record');
eq('ещё 4 без роста: второй подход', tip(curl, ...stuck, ...light4), { kind: 'sets', weight: null });
eq('второй подход уже есть', kind(curl, ...stuck, ...light4.slice(0, 3), [27.5, 7, 6]), 'repeat');
eq('верх диапазона без попыток прибавить: не застой', kind(curl, [30, 8], [30, 8], [30, 8], [30, 8], [30, 8]), 'raise');
eq('большой вес: снижение по расчёту, а не на один шаг',
  tip({ ...curl, step: 5 }, [180, 7], [180, 7], [180, 7], [180, 7], [180, 7]).weight, 160);
eq('вес не по сетке: шаги от него', tip(curl, [48.75, 7], [48.75, 7], [48.75, 7], [48.75, 7], [48.75, 7]).weight, 43.75);
eq('малый вес: сразу второй подход', kind({ ...curl, repMin: 15, repMax: 20 }, [7, 16], [7, 16], [7, 16], [7, 16], [7, 16]), 'sets');
eq('тренажёр: чужой зал не подсказывает', L.hint(story(curl, [[30, 8]], 'B'), curl, 'A'), null);
eq('тренажёр: застой считается в своём зале',
  L.hint([...story(curl, stuck.slice(0, 3)), ...story(curl, stuck.slice(3), 'B')], curl, 'A').kind, 'repeat');
eq('тренажёр: свой шаг в зале', L.hint(story(curl, [[30, 8]]), { ...curl, stepByGym: { A: 5 } }, 'A').weight, 35);
eq('свой вес: добавить отягощение', tip(pull, [null, 8]), { kind: 'raise', weight: 2.5, reps: 8 });
eq('свой вес: ещё повтор', tip(pull, [null, 6]), { kind: 'repeat', weight: null, reps: 7 });
eq('свой вес: застой', tip(pull, [null, 7], [null, 7], [null, 6], [null, 7], [null, 7]), { kind: 'sets', weight: 2.5 });
eq('свой вес: застой при двух подходах', tip(pull, [null, 7], [null, 7], [null, 6], [null, 7], [null, 7, 6]), { kind: 'raise', weight: 2.5, reps: 7 });
eq('с отягощением: застой', tip(pull, [15, 7], [15, 7], [15, 7], [15, 7], [15, 7]), { kind: 'sets', weight: null });
eq('с отягощением: больше вес это рост', kind(pull, [15, 8], [15, 8], [15, 8], [17.5, 5], [17.5, 6], [17.5, 6]), 'repeat');

// Гравитрон: вес помогает, поэтому всё наоборот
const grav = { ...curl, id: 'g', assisted: true };
eq('гравитрон узнаётся по названию', [L.recognize('Подтягивания в гравитроне').assisted, L.recognize('Подтягивания').assisted], [true, false]);
eq('гравитрон: меньше помощи лучше', [L.isBetter(s(22.5, 8), s(25, 8), grav), L.isBetter(s(27.5, 8), s(25, 8), grav)], [true, false]);
eq('гравитрон: больше повторов лучше', L.isBetter(s(25, 8), s(25, 7), grav), true);
eq('гравитрон: без помощи лучше', L.isBetter(s(0, 8), s(2.5, 8), grav), true);
eq('гравитрон: неоднозначно, не хвалим', [L.isBetter(s(22.5, 6), s(25, 8), grav), L.isBetter(s(30, 12), s(25, 8), grav)], [false, false]);
eq('гравитрон: 8 повторов, помощь убавить', tip(grav, [25, 8]), { kind: 'raise', weight: 22.5, reps: 8 });
eq('гравитрон: внутри диапазона', tip(grav, [25, 6]), { kind: 'repeat', weight: 25, reps: 7 });
eq('гравитрон: 5 после уменьшения помощи', tip(grav, [25, 8], [22.5, 5]), { kind: 'settle', weight: 22.5, reps: 6 });
eq('гравитрон: больше помощи и мало повторов', kind(grav, [25, 8], [27.5, 5]), 'repeat');
eq('гравитрон: ниже нуля не бывает', tip(grav, [2, 8]), { kind: 'raise', weight: 0, reps: 8 });
eq('гравитрон: уже без помощи', [tip(grav, [0, 8]), tip(grav, [0, 6])], [{ kind: 'free' }, { kind: 'repeat', weight: 0, reps: 7 }]);
eq('гравитрон: застой, второй подход', tip(grav, [25, 7], [25, 7], [25, 6], [25, 7], [25, 7]), { kind: 'sets', weight: null });
eq('гравитрон: меньше помощи это рост', kind(grav, [25, 7], [25, 7], [25, 7], [22.5, 6], [22.5, 6], [22.5, 6]), 'repeat');
const helped = L.progress(story(grav, [[25, 8], [30, 8, 8], [22.5, 6]]), grav, 'A');
eq('гравитрон: график помощи', [helped.metric, helped.points.map((p) => p.value)], ['help', [25, 30, 22.5]]);
const two = story(grav, [[25, 8]]); two[0].items[0].sets.push(done(20, 6));
eq('гравитрон: лучший подход с меньшей помощью', L.progress(two, grav, 'A').points[0].value, 20);
eq('незавершённая тренировка не влияет', L.hint(story(curl, [[30, 8]]).map((x) => ({ ...x, finishedAt: null })), curl, 'A'), null);
eq('скрытая подсказка не остаётся в истории',
  'hintOff' in L.finishWorkout({ items: [{ exerciseId: 'c', hintOff: true, sets: [done(30, 8)] }] }, 1).items[0], false);

print(`Пройдено: ${passed}, ошибок: ${failed}`);
if (failed) throw new Error('Есть ошибки');
