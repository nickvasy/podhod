// Резервная копия: собрать файл, проверить файл, понять, пора ли напомнить.
// Здесь нет экрана и базы, поэтому всё проверяется автотестами.
import { MUSCLES } from './logic.js';

const APP = 'podhod-tracker';
// Менялась структура данных? Увеличь версию и допиши переход в upgrade().
export const BACKUP_VERSION = 1;
export const REMIND_AFTER_DAYS = 14;
const DAY = 24 * 60 * 60 * 1000;

export function buildBackup({ gyms, days, exercises, workouts, meta }, now) {
  const data = {
    gyms, days, exercises, workouts,
    meta: ['lastGymId', 'name'].filter((key) => meta[key]).map((key) => ({ key, value: meta[key] })),
  };
  return JSON.stringify({ app: APP, version: BACKUP_VERSION, exportedAt: now, data }, null, 1);
}

export function backupFileName(now) {
  const d = new Date(now);
  const two = (n) => String(n).padStart(2, '0');
  return `podhod-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`;
}

/** Ошибка, текст которой можно показать на экране как есть. */
export class BackupError extends Error {}

const damaged = (where) => new BackupError(`Файл повреждён (${where}). Твои данные не изменились`);

// Файлы старых версий приложения приводим к новому виду здесь.
const upgrade = (file) => file.data;

/**
 * Проверяет файл целиком ДО записи. Либо возвращает чистые данные,
 * либо выбрасывает BackupError, и тогда на телефоне ничего не меняется.
 */
export function readBackup(text) {
  let file;
  try { file = JSON.parse(text); } catch { throw new BackupError('Это не файл копии. Твои данные не изменились'); }
  if (!file || file.app !== APP || !file.data) throw new BackupError('Это файл не из этого приложения. Твои данные не изменились');
  if (!Number.isInteger(file.version) || file.version < 1) throw damaged('версия');
  if (file.version > BACKUP_VERSION) throw new BackupError('Файл сделан в более новой версии. Сначала обнови приложение');
  const raw = upgrade(file);

  const text1 = (v, where) => { if (typeof v !== 'string' || !v.trim()) throw damaged(where); return v; };
  const number = (v, where, min = 0) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < min) throw damaged(where); return v; };
  const whole = (v, where, min = 1) => { if (!Number.isInteger(v)) throw damaged(where); return number(v, where, min); };
  const array = (v, where) => { if (!Array.isArray(v)) throw damaged(where); return v; };
  const records = (name, where, read) => {
    const seen = new Set();
    return array(raw[name], where).map((r) => {
      if (!r || typeof r !== 'object') throw damaged(where);
      const id = text1(r.id, where);
      if (seen.has(id)) throw damaged(`${where}: повтор`);
      seen.add(id);
      return { id, ...read(r) };
    });
  };

  const gyms = records('gyms', 'залы', (g) => ({
    name: text1(g.name, 'залы'), order: number(g.order, 'залы'), ...(g.archived ? { archived: true } : {}),
  }));

  const exercises = records('exercises', 'упражнения', (e) => {
    const where = 'упражнения';
    const repMin = whole(e.repMin, where);
    return {
      name: text1(e.name, where),
      muscles: array(e.muscles, where).filter((m) => Object.hasOwn(MUSCLES, m)),
      perGym: !!e.perGym, bodyweight: !!e.bodyweight, ...(e.assisted ? { assisted: true } : {}),
      repMin, repMax: whole(e.repMax, where, repMin),
      step: number(e.step, where, 0.01),
      stepByGym: Object.fromEntries(Object.entries(e.stepByGym ?? {}).map(([k, v]) => [k, number(v, where, 0.01)])),
    };
  });
  const known = new Set(exercises.map((e) => e.id));

  const days = records('days', 'дни', (d) => ({
    name: text1(d.name, 'дни'), order: number(d.order, 'дни'),
    exerciseIds: array(d.exerciseIds, 'дни').filter((id) => known.has(id)),
  }));

  const workouts = records('workouts', 'тренировки', (w) => {
    const where = 'тренировки';
    const active = w.finishedAt === null;
    return {
      dayId: text1(w.dayId, where), dayName: text1(w.dayName, where),
      gymId: w.gymId === null ? null : text1(w.gymId, where),
      startedAt: number(w.startedAt, where),
      finishedAt: active ? null : number(w.finishedAt, where),
      ...(active ? { current: whole(w.current ?? 0, where, -1), currentSet: whole(w.currentSet ?? 0, where, 0) } : {}),
      items: array(w.items, where).map((item) => ({
        exerciseId: text1(item?.exerciseId, where), name: text1(item.name, where),
        sets: array(item.sets, where).map((s) => {
          const done = !!s?.done;
          if (!s || (!active && !done)) throw damaged(where);
          return {
            weight: s.weight === null ? null : number(s.weight, where),
            reps: s.reps === null && !done ? null : whole(s.reps, where),
            done, ...(s.at ? { at: number(s.at, where) } : {}),
          };
        }),
      })),
    };
  });
  if (workouts.some((w) => w.items.some((i) => !i.sets.length))) throw damaged('тренировки');

  const setting = (key) => (Array.isArray(raw.meta) ? raw.meta.find((m) => m?.key === key)?.value : null);
  const lastGym = setting('lastGymId');
  const name = setting('name');
  const exportedAt = number(file.exportedAt, 'дата');
  return {
    exportedAt,
    data: { gyms, days, exercises, workouts, meta: [
      ...(gyms.some((g) => g.id === lastGym) ? [{ key: 'lastGymId', value: lastGym }] : []),
      ...(typeof name === 'string' && name.trim() ? [{ key: 'name', value: name.trim().slice(0, 40) }] : []),
    ] },
  };
}

/**
 * Пора ли напомнить о копии: есть тренировки новее последней копии,
 * и с неё (или с первой тренировки, если копии не было) прошло 14 дней.
 */
export function shouldRemind({ workouts, lastBackupAt, snoozedUntil, now }) {
  if (snoozedUntil && now < snoozedUntil) return false;
  const finished = workouts.map((w) => w.finishedAt).filter(Boolean);
  const unsaved = finished.filter((t) => !lastBackupAt || t > lastBackupAt);
  if (!unsaved.length) return false;
  return now - (lastBackupAt || Math.min(...finished)) >= REMIND_AFTER_DAYS * DAY;
}

