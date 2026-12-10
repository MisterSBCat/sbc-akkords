const CACHE_NAME = 'sbc-akkords-v1.3';
const URLS_TO_CACHE = [
  '/sbc-akkords/',
  '/sbc-akkords/index.html',
  '/sbc-akkords/css/main.css',
  '/sbc-akkords/css/mobile-android.css',
  '/sbc-akkords/js/app.js'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(URLS_TO_CACHE))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  // Внешние базы из Яндекс Облака отдаём напрямую из сети без вмешательства SW
  if (event.request.url.includes('yandexcloud.net')) {
    return;
  }

  // Для HTML, JS и CSS сначала запрашиваем свежую версию с сервера, а при офлайне — берём из кеша
  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (response && response.status === 200) {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, responseClone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
