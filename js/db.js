// Хранение данных на телефоне (IndexedDB).
//
// ВАЖНО для обновлений: старые шаги в MIGRATIONS не менять и не удалять.
// Нужна новая структура, значит, добавляем следующий шаг в конец списка.
// Тогда данные любой старой версии аккуратно перейдут в новую.

const DB_NAME = 'podhod-tracker';
export const STORES = ['gyms', 'days', 'exercises', 'workouts', 'meta'];

const MIGRATIONS = [
  // Версия 1
  (db) => {
    for (const name of ['gyms', 'days', 'exercises', 'workouts']) db.createObjectStore(name, { keyPath: 'id' });
    db.createObjectStore('meta', { keyPath: 'key' });
  },
];

let connection = null;

function open() {
  if (connection) return connection;
  connection = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, MIGRATIONS.length);
    request.onupgradeneeded = (event) => {
      for (let v = event.oldVersion; v < MIGRATIONS.length; v++) MIGRATIONS[v](request.result, request.transaction);
    };
    request.onsuccess = () => {
      const db = request.result;
      const forget = () => { connection = null; };
      db.onclose = forget;
      db.onversionchange = () => { db.close(); forget(); };
      resolve(db);
    };
    request.onerror = () => { connection = null; reject(request.error); };
  });
  return connection;
}

async function run(stores, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode, { durability: 'strict' });
    let result;
    let failure = null;
    tx.oncomplete = () => resolve(result);
    tx.onabort = tx.onerror = () => reject(failure || tx.error || new Error('Запись прервана'));
    // Сбой посреди записи отменяет её целиком, и старые данные остаются на месте.
    try { result = work(tx); } catch (error) { failure = error; tx.abort(); }
  });
}

// iPhone иногда закрывает соединение с базой, пока приложение свёрнуто.
// Тогда открываем его заново и повторяем один раз.
async function safely(stores, mode, work) {
  try {
    return await run(stores, mode, work);
  } catch (error) {
    if (error && error.name === 'QuotaExceededError') throw error;
    connection = null;
    return run(stores, mode, work);
  }
}

export const save = (store, record) => {
  const copy = structuredClone(record);
  return safely([store], 'readwrite', (tx) => { tx.objectStore(store).put(copy); });
};

export const remove = (store, id) =>
  safely([store], 'readwrite', (tx) => { tx.objectStore(store).delete(id); });

export async function loadAll() {
  const requests = await safely(STORES, 'readonly', (tx) =>
    Object.fromEntries(STORES.map((name) => [name, tx.objectStore(name).getAll()])));
  return Object.fromEntries(STORES.map((name) => [name, requests[name].result]));
}

/** Заменяет все данные разом: либо записалось всё, либо не изменилось ничего. */
export const replaceAll = (data) =>
  safely(STORES, 'readwrite', (tx) => {
    for (const name of STORES) {
      const store = tx.objectStore(name);
      store.clear();
      for (const record of data[name] || []) store.put(record);
    }
  });
