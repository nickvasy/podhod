// Работа без интернета и обновления.
// Все файлы приложения лежат в телефоне одним набором с номером версии.
// Новая версия скачивается целиком рядом со старой и включается только после
// нажатия «Обновить» или после полного закрытия приложения.
// Тренировки хранятся отдельно (см. js/db.js), здесь их никто не трогает.

const VERSION = 'd40814e44e'; // номер ставит tools/release.sh
const PREFIX = 'podhod-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './',
  'manifest.webmanifest',
  'css/styles.css',
  'js/app.js',
  'js/backup.js',
  'js/body.js',
  'js/chart.js',
  'js/db.js',
  'js/icons.js',
  'js/logic.js',
  'js/motion.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' берёт файлы с сайта, а не из временной памяти браузера,
  // иначе в набор могли бы попасть файлы от разных версий.
  event.waitUntil(caches.open(CACHE).then((cache) =>
    cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  // Удаляем только свои старые версии: у соседних сайтов на этом адресе могут быть свои.
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', (event) => {
  if (event.data === 'update') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const wanted = request.mode === 'navigate' ? './' : request;
  event.respondWith(caches.open(CACHE)
    .then((cache) => cache.match(wanted, { ignoreSearch: true }))
    .then((saved) => saved || fetch(request)));
});
