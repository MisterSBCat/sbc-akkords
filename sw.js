const CACHE_NAME = 'sbc-akkords-v3';
const URLS_TO_CACHE = [
  '/sbc-akkords/',
  '/sbc-akkords/index.html'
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
  // Для HTML-страниц (/sbc-akkords/ и index.html) сначала берём свежую версию с сервера,
  // а если нет интернета — отдаём из кеша (нужно для работы APK в офлайне и PWABuilder)
  if (event.request.mode === 'navigate' || event.request.url.endsWith('.html') || event.request.url.endsWith('/sbc-akkords/')) {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, responseClone));
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Для всех остальных файлов — стандартная логика
  event.respondWith(
    caches.match(event.request).then(response => response || fetch(event.request))
  );
});
