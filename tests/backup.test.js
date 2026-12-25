// Запуск на Mac: jsc -m tests/backup.test.js
import * as B from '../js/backup.js';

let failed = 0, passed = 0;
const ok = (label, value) => { if (value) passed++; else { failed++; print(`ОШИБКА ${label}`); } };
const DAY = 86400000;

const sample = () => ({
  gyms: [{ id: 'A', name: 'Зал А', order: 0 }, { id: 'B', name: 'Зал Б', order: 1, archived: true }],
  days: [{ id: 'U', name: 'Upper', order: 0, exerciseIds: ['x', 'y'] }],
  exercises: [
    { id: 'x', name: 'Жим "лёжа" <b>', muscles: ['chest'], perGym: false, bodyweight: false, repMin: 6, repMax: 8, step: 2.5, stepByGym: {} },
    { id: 'y', name: 'Брусья', muscles: ['chest'], perGym: true, bodyweight: false, assisted: true, repMin: 6, repMax: 8, step: 1.25, stepByGym: { A: 5 } },
  ],
  workouts: [
    { id: 'w1', dayId: 'U', dayName: 'Upper', gymId: 'A', startedAt: 10, finishedAt: 20,
      items: [{ exerciseId: 'x', name: 'Жим', sets: [{ weight: 48.75, reps: 9, done: true, at: 15 }] }, { exerciseId: 'y', name: 'Брусья', sets: [{ weight: null, reps: 12, done: true }] }] },
    { id: 'w2', dayId: 'U', dayName: 'Upper', gymId: null, startedAt: 30, finishedAt: null, current: 0, currentSet: 0,
      items: [{ exerciseId: 'x', name: 'Жим', sets: [{ weight: null, reps: null, done: false }] }] },
  ],
  meta: { lastGymId: 'A', lastBackupAt: 5 },
});

// Полный круг: сохранили, прочитали, сохранили ещё раз. Файлы должны совпасть до последнего символа.
const text = B.buildBackup(sample(), 1000);
const read = B.readBackup(text);
ok('полный круг', B.buildBackup({ ...read.data, meta: { lastGymId: read.data.meta[0].value } }, 1000) === text);
ok('дата копии', read.exportedAt === 1000);
const named = B.readBackup(B.buildBackup({ ...read.data, meta: { name: ' Аня ' } }, 1000)).data.meta;
ok('имя сохраняется в копии', named.length === 1 && named[0].value === 'Аня');
ok('странное имя пропускаем', B.readBackup(B.buildBackup({ ...read.data, meta: { name: { a: 1 } } }, 1000)).data.meta.length === 0);
ok('пустые данные', B.readBackup(B.buildBackup({ gyms: [], days: [], exercises: [], workouts: [], meta: {} }, 1)).data.workouts.length === 0);

// Любой испорченный файл отклоняется понятной ошибкой
const rejects = (label, input) => {
  try { B.readBackup(input); ok(`должен отклонить: ${label}`, false); }
  catch (e) { ok(`${label}: ${e}`, e instanceof B.BackupError); }
};
const broken = (change) => { const f = JSON.parse(text); change(f); return JSON.stringify(f); };
rejects('пустой файл', '');
rejects('оборванный файл', text.slice(0, text.length / 2));
rejects('не наш файл', '{"hello":1}');
rejects('просто null', 'null');
rejects('новая версия', broken((f) => { f.version = 99; }));
rejects('нет раздела', broken((f) => { delete f.data.workouts; }));
rejects('повтор id', broken((f) => { f.data.gyms[1].id = 'A'; }));
rejects('вес строкой', broken((f) => { f.data.workouts[0].items[0].sets[0].weight = '48'; }));
rejects('отрицательный вес', broken((f) => { f.data.workouts[0].items[0].sets[0].weight = -5; }));
rejects('дробные повторы', broken((f) => { f.data.workouts[0].items[0].sets[0].reps = 8.5; }));
rejects('повторы null у готового', broken((f) => { f.data.workouts[0].items[0].sets[0].reps = null; }));
rejects('упражнение без имени', broken((f) => { f.data.exercises[0].name = ' '; }));
rejects('диапазон наоборот', broken((f) => { f.data.exercises[0].repMin = 9; }));
rejects('запись не объект', broken((f) => { f.data.days[0] = null; }));
rejects('подход null', broken((f) => { f.data.workouts[0].items[0].sets[0] = null; }));
rejects('упражнение null', broken((f) => { f.data.workouts[0].items[0] = null; }));
rejects('нет даты', broken((f) => { delete f.exportedAt; }));

const missing = B.readBackup(broken((f) => { f.data.days[0].exerciseIds.push('нет'); f.data.exercises[0].muscles.push('toString'); f.data.gyms[0].junk = 1; }));
ok('ссылка в никуда убрана', missing.data.days[0].exerciseIds.length === 2);
ok('неизвестная мышца убрана', missing.data.exercises[0].muscles.length === 1);
ok('лишнее поле убрано', !('junk' in missing.data.gyms[0]));

// Напоминание
const w = (finishedAt) => ({ finishedAt });
const now = 100 * DAY;
const remind = (o) => B.shouldRemind({ workouts: [], now, ...o });
ok('нет тренировок', !remind({}));
ok('копии не было, 14 дней прошло', remind({ workouts: [w(86 * DAY)] }));
ok('копии не было, прошло мало', !remind({ workouts: [w(87 * DAY)] }));
ok('старая копия и новые тренировки', remind({ workouts: [w(99 * DAY)], lastBackupAt: 80 * DAY }));
ok('старая копия, новых тренировок нет', !remind({ workouts: [w(79 * DAY)], lastBackupAt: 80 * DAY }));
ok('свежая копия', !remind({ workouts: [w(99 * DAY)], lastBackupAt: 90 * DAY }));
ok('отложено', !remind({ workouts: [w(99 * DAY)], lastBackupAt: 80 * DAY, snoozedUntil: now + 1 }));
ok('текущая тренировка не в счёт', !remind({ workouts: [w(null)], lastBackupAt: 80 * DAY }));
ok('имя файла', B.backupFileName(new Date(2027, 0, 5).getTime()) === 'podhod-2027-01-05.json');

print(`Пройдено: ${passed}, ошибок: ${failed}`);
if (failed) throw new Error('Есть ошибки');
