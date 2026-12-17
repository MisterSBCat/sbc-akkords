const CACHE_NAME = 'sbc-akkords-v1.4.12';
const URLS_TO_CACHE = [
  '/sbc-akkords/',
  '/sbc-akkords/index.html',
  '/sbc-akkords/manifest.json',
  '/sbc-akkords/css/main.css',
  '/sbc-akkords/css/mobile-android.css',
  '/sbc-akkords/js/storage.js',
  '/sbc-akkords/js/chords.js',
  '/sbc-akkords/js/crypto-loader.js',
  '/sbc-akkords/js/cloud-db.js',
  '/sbc-akkords/js/navigation-ui.js',
  '/sbc-akkords/js/lists-ui.js',
  '/sbc-akkords/js/song-modal.js',
  '/sbc-akkords/js/app.js',
  '/sbc-akkords/js/guitar_chords_skull.js',
  '/sbc-akkords/js/chord-tooltip.js'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.allSettled(
        URLS_TO_CACHE.map(url =>
          fetch(url, { cache: 'no-store' })
            .then(res => (res.ok ? cache.put(url, res) : null))
            .catch(() => null)
        )
      )
    )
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

  if (event.request.url.includes('yandexcloud.net')) {
    return;
  }

  event.respondWith(
    fetch(event.request, { cache: 'no-store' })
      .then(response => {
        const contentLength = response.headers.get('content-length');
        if (response && response.status === 200 && response.type === 'basic' && contentLength !== '0') {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, responseClone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
