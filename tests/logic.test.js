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
  'SLDL': ['hamstrings', 'glutes'], 'Приводящие': ['adductors'], 'Отводящие': ['glutes'],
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
eq('свой вес: неоднозначно, не хвалим', L.isBetter(s(20, 6), s(15, 9), true), false);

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

print(`Пройдено: ${passed}, ошибок: ${failed}`);
if (failed) throw new Error('Есть ошибки');
