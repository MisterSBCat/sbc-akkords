const CACHE_NAME = 'sbc-akkords-v3';

const ASSETS_TO_CACHE = [
    './',
    './index.html',
    './manifest.json',
    './css/main.css',
    './css/mobile-android.css',
    './js/storage.js',
    './js/chords.js',
    './js/crypto-loader.js',
    './js/app.js'
];

// 1. Установка и безопасное кеширование (не падает, даже если какого-то файла нет)
self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return Promise.allSettled(
                ASSETS_TO_CACHE.map((url) => cache.add(url).catch(() => null))
            );
        })
    );
});

// 2. Активация и удаление старых версий кеша
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
            );
        }).then(() => self.clients.claim())
    );
});

// 3. Обработка запросов (гарантированно возвращает ответ и не блокирует сайт)
self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;

    // Внешние скрипты с Яндекс Облака не кешируем в SW, отдаём напрямую в сеть
    if (event.request.url.includes('yandexcloud.net')) {
        return;
    }

    // Для HTML-страниц: сначала сеть (чтобы обновления сразу доходили), при сбое — кеш
    if (event.request.mode === 'navigate') {
        event.respondWith(
            fetch(event.request)
                .then((response) => {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
                    return response;
                })
                .catch(() => caches.match('./index.html') || caches.match(event.request))
        );
        return;
    }

    // Для CSS, JS, картинок: сначала сеть, при отсутствии интернета — кеш
    event.respondWith(
        fetch(event.request)
            .then((response) => {
                if (response && response.status === 200 && response.type === 'basic') {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
                }
                return response;
            })
            .catch(() => caches.match(event.request))
    );
});
